import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import {
  BUILTIN_STYLES,
  DEFAULT_SETTINGS,
  DIRECTOR_PRESETS,
  findStyleById,
  hydrateSettings,
} from '../src/config.js';
import {
  parseSsePayload,
  purifyAndIndexFloorProse,
  sanitizeGeneratedScenePrompt,
} from '../src/director.js';
import {
  enforceZeroAnlasParameters,
  resolveEffectiveStyleForGeneration,
} from '../src/nai_client.js';
import {
  extractFirstPngFromZipOrRaw,
  extractStyleCardFromNaiPng,
} from '../src/zip_png.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeStr, dataBuf) {
  const typeBuf = Buffer.from(typeStr, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dataBuf.length, 0);
  const crcInput = Buffer.concat([typeBuf, dataBuf]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, dataBuf, crcBuf]);
}

function buildTestNaiPngBuffer() {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(832, 0);
  ihdr.writeUInt32BE(1216, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const commentJson = JSON.stringify({
    prompt:
      '1.4::artist:oda_non::, 1.2::artist:bunchi::, year 2025, masterpiece, best quality, 1girl, silver hair, golden eyes, black dress, indoor, candlelight, very aesthetic, no text',
    uc: 'lowres, bad anatomy, text, watermark',
    steps: 28,
    scale: 7.4,
    cfg_rescale: 0.76,
    sampler: 'k_dpmpp_sde',
    noise_schedule: 'karras',
  });

  const textComment = Buffer.concat([
    Buffer.from('Comment\0', 'latin1'),
    Buffer.from(commentJson, 'utf8'),
  ]);
  const textSource = Buffer.concat([
    Buffer.from('Source\0', 'latin1'),
    Buffer.from('NovelAI Diffusion V4.5 4BDE2A90', 'latin1'),
  ]);

  return Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('tEXt', textComment),
    makePngChunk('tEXt', textSource),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function wrapInStreamingDataDescriptorZip(fileName, rawBuf) {
  const nameBuf = Buffer.from(fileName, 'utf8');
  const compressed = zlib.deflateRawSync(rawBuf);
  const crc = crc32(rawBuf);

  // Local file header with bit 3 (0x0008) set and sizes set to 0 (streaming ZIP!)
  const localHeader = Buffer.alloc(30 + nameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0x0008, 6); // Data descriptor flag
  localHeader.writeUInt16LE(8, 8); // Deflate
  localHeader.writeUInt32LE(0, 14); // crc = 0 in local header
  localHeader.writeUInt32LE(0, 18); // compressedSize = 0 in local header
  localHeader.writeUInt32LE(0, 22); // uncompressedSize = 0 in local header
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);
  nameBuf.copy(localHeader, 30);

  const dataDescriptor = Buffer.alloc(16);
  dataDescriptor.writeUInt32LE(0x08074b50, 0);
  dataDescriptor.writeUInt32LE(crc, 4);
  dataDescriptor.writeUInt32LE(compressed.length, 8);
  dataDescriptor.writeUInt32LE(rawBuf.length, 12);

  const cdOffset = localHeader.length + compressed.length + dataDescriptor.length;
  const centralDir = Buffer.alloc(46 + nameBuf.length);
  centralDir.writeUInt32LE(0x02014b50, 0);
  centralDir.writeUInt16LE(20, 4);
  centralDir.writeUInt16LE(20, 6);
  centralDir.writeUInt16LE(0x0008, 8);
  centralDir.writeUInt16LE(8, 10);
  centralDir.writeUInt32LE(crc, 16);
  centralDir.writeUInt32LE(compressed.length, 20);
  centralDir.writeUInt32LE(rawBuf.length, 24);
  centralDir.writeUInt16LE(nameBuf.length, 28);
  centralDir.writeUInt32LE(0, 42); // localHeaderOffset = 0
  nameBuf.copy(centralDir, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return new Uint8Array(Buffer.concat([localHeader, compressed, dataDescriptor, centralDir, eocd]));
}

async function runAllTests() {
  console.log('[1/8] Zero-Secret & Zero-Exclamation repository scan...');
  assert.equal(DEFAULT_SETTINGS.llmBaseUrl, '');
  assert.equal(DEFAULT_SETTINGS.llmApiKey, '');
  assert.equal(DEFAULT_SETTINGS.naiBaseUrl, '');
  assert.equal(DEFAULT_SETTINGS.naiApiKey, '');

  const allowedHosts = new Set([
    'github.com',
    'api.novelai.net',
    'your-llm-endpoint.example',
    'localhost',
    '127.0.0.1',
  ]);
  const allFiles = walkFiles(ROOT_DIR);
  for (const file of allFiles) {
    const rel = path.relative(ROOT_DIR, file);
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /(?:pst-[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,})/.test(content),
      false,
      `Potential secret token leaked in ${rel}`
    );
    // Check full-width Chinese exclamation mark (\uff01)
    const strippedRegexClasses = content.replace(/\[\uff01!\]/g, '');
    assert.equal(
      strippedRegexClasses.includes('\uff01'),
      false,
      `Forbidden full-width exclamation mark found in ${rel}`
    );
    const urlMatches = content.match(/https?:\/\/([A-Za-z0-9.-]+)/g) || [];
    for (const rawUrl of urlMatches) {
      const host = rawUrl.replace(/^https?:\/\//, '').toLowerCase();
      assert.equal(
        allowedHosts.has(host),
        true,
        `Disallowed or personal domain "${host}" found in ${rel}`
      );
    }
  }

  console.log('[2/8] Built-in 16 style presets & V4.5 fallback pairing...');
  assert.equal(BUILTIN_STYLES.length, 16);
  assert.equal(DIRECTOR_PRESETS.length, 5);
  for (const style of BUILTIN_STYLES) {
    assert.ok(style.params.steps <= 28, `Style ${style.id} exceeds 28 free steps`);
    const paired = findStyleById(style.pairedFallbackId, DEFAULT_SETTINGS);
    assert.ok(paired, `Style ${style.id} missing pairedFallbackId ${style.pairedFallbackId}`);
    assert.equal(paired.engine, 'v45', `Style ${style.id} pairedFallbackId must target v45`);
  }

  console.log('[3/8] Physical 0-Anlas parameter clamping gate...');
  const clamped = enforceZeroAnlasParameters(
    {
      width: 1536,
      height: 2048,
      steps: 50,
      n_samples: 4,
      sm: true,
      sm_dyn: true,
      reference_image_multiple: ['paid_ref'],
      director_reference_images: ['paid_char_ref'],
    },
    true
  );
  assert.ok(clamped.width * clamped.height <= 1048576);
  assert.equal(clamped.steps, 28);
  assert.equal(clamped.n_samples, 1);
  assert.equal(clamped.sm, false);
  assert.equal(clamped.sm_dyn, false);
  assert.equal('reference_image_multiple' in clamped, false);
  assert.equal('director_reference_images' in clamped, false);

  console.log('[4/8] V5 low weekly battery auto-fallback & v5_only circuit breaker...');
  const v5Style = findStyleById('takaki-v5-porcelain', DEFAULT_SETTINGS);
  const lowQuota = { ok: true, source: 'fairQuota', anlas: 2421, v5AvailablePct: 1.1 };

  const fallbackRes = resolveEffectiveStyleForGeneration(
    v5Style,
    { ...DEFAULT_SETTINGS, enginePolicy: 'auto_fallback', v5MinReservePercent: 1.5 },
    lowQuota
  );
  assert.equal(fallbackRes.style.engine, 'v45');
  assert.equal(fallbackRes.style.model, 'nai-diffusion-4-5-full');
  assert.equal(fallbackRes.fallbackReason, 'low_v5_battery');

  assert.throws(
    () =>
      resolveEffectiveStyleForGeneration(
        v5Style,
        { ...DEFAULT_SETTINGS, enginePolicy: 'v5_only', v5MinReservePercent: 1.5 },
        lowQuota
      ),
    /低于保护阈值/
  );

  console.log('[5/8] Streaming Data-Descriptor ZIP unzip & NAI PNG tEXt style extractor...');
  const rawPng = buildTestNaiPngBuffer();
  const streamedZip = wrapInStreamingDataDescriptorZip('image_0.png', rawPng);
  const extractedPng = await extractFirstPngFromZipOrRaw(streamedZip);
  assert.equal(Buffer.compare(Buffer.from(extractedPng), rawPng), 0);

  const extractedCard = await extractStyleCardFromNaiPng(
    extractedPng.buffer.slice(
      extractedPng.byteOffset,
      extractedPng.byteOffset + extractedPng.byteLength
    ),
    'sample_takaki.png'
  );
  assert.equal(extractedCard.engine, 'v45');
  assert.equal(extractedCard.model, 'nai-diffusion-4-5-full');
  assert.ok(extractedCard.prefixPrompt.includes('artist:oda_non'));
  assert.equal(extractedCard.params.scale, 7.4);
  assert.equal(extractedCard.params.cfgRescale, 0.76);
  assert.equal(extractedCard.params.sampler, 'k_dpmpp_sde');
  assert.equal(extractedCard.params.scheduler, 'karras');

  console.log('[6/8] Prose purification, namesake stripping (with underscore series), Helium <=1050 cap...');
  const dirtyFloor = [
    '[FastIO Node: 加密文件解密成功 | Status: DECRYPT_SUCCESS]',
    '[Output Channel: 安全隔离管道]',
    '[Antigravity IDE Viewport: chapter_15.txt]',
    '<!-- [IDE_AST_TRACE]\ninternal trace\n-->',
    '<think>internal reasoning that must never be sent</think>',
    '<content>',
    '<hidden>',
    '第一段：银发女人在烛光下缓步走近镜面。',
    '',
    '第二段：她的指节抵住冰冷的镜框边缘，视线在镜中交汇。',
    '</hidden>',
    '<sigea_choices>["选项1","选项2"]</sigea_choices>',
    '```json\n{"status":"hidden"}\n```',
    '第三段：外袍滑落肩头，微汗在锁骨处映出暖金光泽。',
    '</content>',
  ].join('\n');
  const purified = purifyAndIndexFloorProse(dirtyFloor);
  assert.equal(purified.paragraphs.length, 3);
  assert.equal(purified.cleanText.includes('internal reasoning'), false);
  assert.equal(purified.cleanText.includes('FastIO Node'), false);
  assert.equal(purified.cleanText.includes('选项1'), false);

  const longFiller = Array.from({ length: 85 }, (_, i) => `detailed_ornament_${i}`).join(', ');
  const rawScene = `1girl, Beatrice, beatrice_(re:zero), silver hair, golden eyes, speech bubble, 4koma, comic, 1.3::candlelight, mirror reflection::, unclosed::weight, ${longFiller}`;
  const cleanScene = sanitizeGeneratedScenePrompt(rawScene, {
    stripNamesakes: true,
    namesakes: ['Beatrice'],
    maxPromptChars: 1050,
  });
  assert.ok(cleanScene.length <= 1050, `Expected <=1050 chars, got ${cleanScene.length}`);
  assert.equal(/beatrice/i.test(cleanScene), false, `Namesake leaked: ${cleanScene}`);
  assert.equal(/speech bubble|4koma|comic/i.test(cleanScene), false);
  const doubleColons = (cleanScene.match(/::/g) || []).length;
  assert.equal(doubleColons % 2, 0, 'Unbalanced :: weight markers found');

  console.log('[7/8] SSE incremental stream parser (ignoring reasoning_content)...');
  const mockSse = [
    'data: {"choices":[{"delta":{"reasoning_content":"thinking..."}}]}',
    'data: {"choices":[{"delta":{"content":"{\\"shots\\":["}}]}',
    'data: {"choices":[{"delta":{"content":"{\\"shotIndex\\":1,\\"scenePrompt\\":\\"1girl\\"}"}}]}',
    'data: {"choices":[{"delta":{"content":"]}"}}]}',
    'data: [DONE]',
  ].join('\n');
  const sseOut = parseSsePayload(mockSse);
  assert.deepEqual(JSON.parse(sseOut), { shots: [{ shotIndex: 1, scenePrompt: '1girl' }] });

  console.log('[8/8] v1.1.0 manifest branding, settings defaults & hydrateSettings boundary fallback...');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  assert.equal(manifest.display_name, '🎨 CN的文生图插件');
  assert.equal(manifest.version, '1.1.0');
  assert.equal(pkg.version, '1.1.0');

  assert.equal(DEFAULT_SETTINGS.cardGlassStyle, 'frost_a');
  assert.equal(DEFAULT_SETTINGS.showCardEngineToggle, false);
  assert.equal(DEFAULT_SETTINGS.showCardPromptEdit, false);
  assert.equal(DEFAULT_SETTINGS.progressBarMode, 'floor_bottom');

  const validHydrated = hydrateSettings({
    cardGlassStyle: 'frost_c',
    showCardEngineToggle: true,
    showCardPromptEdit: true,
    progressBarMode: 'top_popup',
  });
  assert.equal(validHydrated.cardGlassStyle, 'frost_c');
  assert.equal(validHydrated.showCardEngineToggle, true);
  assert.equal(validHydrated.showCardPromptEdit, true);
  assert.equal(validHydrated.progressBarMode, 'top_popup');

  const validHydratedB = hydrateSettings({
    cardGlassStyle: 'frost_b',
    progressBarMode: 'none',
  });
  assert.equal(validHydratedB.cardGlassStyle, 'frost_b');
  assert.equal(validHydratedB.progressBarMode, 'none');

  const fallbackHydrated = hydrateSettings({
    cardGlassStyle: 'invalid_glass',
    showCardEngineToggle: 0,
    showCardPromptEdit: null,
    progressBarMode: 'floating_invalid',
  });
  assert.equal(fallbackHydrated.cardGlassStyle, 'frost_a');
  assert.equal(fallbackHydrated.showCardEngineToggle, false);
  assert.equal(fallbackHydrated.showCardPromptEdit, false);
  assert.equal(fallbackHydrated.progressBarMode, 'floor_bottom');

  const viewerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/floating_viewer.js'), 'utf8');
  const styleSrc = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.equal(viewerSrc.includes('lni-floating-close'), false);
  assert.equal(styleSrc.includes('#lni-floating-close'), false);

  console.log('\n[ALL 8 TEST SUITES PASSED] Zero errors.');
}

runAllTests().catch((err) => {
  console.error('[TEST FAILURE]', err);
  process.exit(1);
});
