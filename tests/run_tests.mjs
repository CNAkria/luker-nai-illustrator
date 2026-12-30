import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import {
  BUILTIN_STYLES,
  BUNDLED_PREVIEW_STYLE_IDS,
  DEFAULT_SETTINGS,
  DIRECTOR_PRESETS,
  findStyleById,
  getSettings,
  getSortedStyles,
  hydrateSettings,
  isGalleryFavorited,
  isStylePinned,
  recordStyleUsage,
  resetStyleUsageCount,
  resolveDirectorRuntime,
  resolveStylePreviewUrl,
  saveSettings,
  toggleExplicitStyleTarget,
  toggleGalleryFavorite,
  toggleStylePin,
  touchStyleRecent,
} from '../src/config.js';
import {
  buildDirectorMessages,
  extractJsonPayload,
  parseSsePayload,
  planFloorShots,
  pruneContradictoryCharNeg,
  purifyAndIndexFloorProse,
  requestDirectorLlm,
  resolveEffectiveShotCount,
  sanitizeGeneratedScenePrompt,
} from '../src/director.js';
import {
  assembleNaiPrompts,
  buildNaiRequestBody,
  enforceZeroAnlasParameters,
  generateIllustrationWithNai,
  loadBundledVibePack,
  resetBundledVibePackCacheForTest,
  resolveEffectiveStyleForGeneration,
  sanitizeNaiWeightColons,
  sanitizeZeroAnlasCachedVibes,
} from '../src/nai_client.js';
import {
  clearWorldbookAnchorCache,
  collectChatVisualMemory,
  collectWorldbookAppearanceContext,
  collectWorldbookNamesakes,
  SHEEN_APPEARANCE_BASELINE,
} from '../src/worldbook_anchors.js';
import {
  clearSlot,
  getSlots,
  getTopStatusBus,
  setSlot,
} from '../src/top_status_bus.js';
import {
  AGY_TRIALS_FOLDER,
  AGY_TRIALS_SUITE_COUNTS,
  AGY_TRIALS_TOTAL_COUNT,
  STYLE_IDS_WITH_TRIALS,
  getLoadedAgyTrialsCatalog,
  isAgyTrialsVaultLoaded,
  loadAgyTrialsVault,
  resetAgyTrialsVaultCacheForTest,
  resolveAgyTrialImageUrl,
  resolveAgyTrialRemoteUrl,
} from '../src/data/agy_trials_catalog.js';
import {
  applyStyleFromInspector,
  collectChatGalleryGroups,
  collectDeletableChatDiskOrphans,
  deleteChatDiskOrphans,
  filterAgyCatalog,
  formatStyleFilterChipLabel,
  getGalleryStateForTest,
  initGalleryDrawer,
  normalizeAgyModelKey,
  openGalleryDrawer,
  openPromptInspector,
  refreshChatDiskFiles,
  renderAgyPillsHtml,
  resetGalleryStateForTest,
  resolveGalleryCardImageState,
  shuffleWithSeed,
  syncFavoriteStateInGalleryDom,
} from '../src/gallery_drawer.js';
import {
  closeFloatingViewer,
  getFloatingViewerStateForTest,
  openFloatingViewer,
  stepFloatingViewerForTest,
  toggleFloatingViewerHudForTest,
  toggleFloatingViewerSlideshowForTest,
  triggerFloatingViewerApplyStyleForTest,
  triggerFloatingViewerFavForTest,
  triggerFloatingViewerPromptForTest,
} from '../src/floating_viewer.js';
import {
  appendShotsForFloor,
  buildFloorViewerPlaylist,
  cancelAllFloorGenerations,
  cancelFloorGeneration,
  generateForFloor,
  getFloorSwipeRecord,
  hasActiveGeneration,
  initFloorRenderer,
  mountFloorIllustrations,
  redrawSingleShot,
  resolveStyleForPlannedShot,
  syncFloorButton,
} from '../src/floor_renderer.js';
import {
  buildExportStylePackJson,
  buildStyleCardFromExternalItem,
  buildStyleCardFromV940Item,
  filterExternalVaultItems,
  filterV45CleanVaultItems,
  formatStyleBadgeForDisplay,
  getExternalVaultStateForTest,
  getV45CleanVaultStateForTest,
  importStylePackFromJsonText,
  loadExternalStringVault,
  loadV45CleanVault,
  mountExtensionSettingsSummary,
  openShotPromptEditor,
  openWorkbenchDrawer,
  parseImportedStylePackJson,
  renderWorkbenchContent,
  resetExternalVaultCacheForTest,
  resetV45CleanVaultCacheForTest,
  setGalleryOpener,
  showToast,
  syncWorkbenchFullscreenState,
} from '../src/ui_drawer.js';
import {
  getTopBarButtonStateForTest,
  initTopBarButton,
  openNativeFormattingDrawer,
  resetTopBarButtonForTest,
  syncTopBarBusyState,
  syncTopBarButton,
} from '../src/top_bar_button.js';
import {
  clearThumbCacheForTest,
  getCachedThumb,
  getCachedThumbSync,
  getThumbCacheStatsForTest,
  putCachedThumb,
} from '../src/thumb_cache.js';
import {
  extractFirstPngFromZipOrRaw,
  extractStyleCardFromNaiPng,
} from '../src/zip_png.js';

globalThis.__LNI_TEST_NO_AUTO_BOOTSTRAP__ = true;
import {
  handleCharacterMessageRendered,
  handleMessageReceived,
  resetFreshGeneratedMesIdsForTest,
} from '../index.js';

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
  console.log('[1/17] Zero-Secret, Zero-LocalPath & Zero-Exclamation repository scan...');
  assert.equal(DEFAULT_SETTINGS.llmBaseUrl, '');
  assert.equal(DEFAULT_SETTINGS.llmApiKey, '');
  assert.equal(DEFAULT_SETTINGS.naiBaseUrl, '');
  assert.equal(DEFAULT_SETTINGS.naiApiKey, '');

  const allowedHosts = new Set([
    'github.com',
    'cnakria.github.io',
    'api.novelai.net',
    'your-llm-endpoint.example',
    'localhost',
    '127.0.0.1',
  ]);
  const allFiles = walkFiles(ROOT_DIR);
  for (const file of allFiles) {
    if (/\.(?:webp|png|jpe?g|gif|ico|woff2?)$/i.test(file)) continue;
    const rel = path.relative(ROOT_DIR, file);
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /(?:pst-[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,})/.test(content),
      false,
      `Potential secret token leaked in ${rel}`
    );
    if (!rel.startsWith('tests')) {
      assert.equal(
        /(?<![A-Za-z])[A-Za-z]:[/\\]|\/Users\//.test(content),
        false,
        `Local disk path leaked in ${rel}`
      );
    }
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

  console.log('[2/28] Built-in 71 style presets (16 original + 39 zero-Anlas incl. 4-vibe + 16 doujin masters) & V4.5 fallback pairing...');
  assert.equal(BUILTIN_STYLES.length, 71);
  assert.equal(BUILTIN_STYLES[0].id, 'takaki-v5-porcelain');
  assert.equal(BUILTIN_STYLES[1].id, 'takaki-v45-gloss');
  assert.equal(DIRECTOR_PRESETS.length, 8);
  const seenStyleIds = new Set();
  const validCategories = new Set(['erotic', 'illust', 'cinema', 'doujin_masters']);
  for (const style of BUILTIN_STYLES) {
    assert.equal(seenStyleIds.has(style.id), false, `Duplicate style id: ${style.id}`);
    seenStyleIds.add(style.id);
    assert.equal(validCategories.has(style.category), true, `Style ${style.id} invalid category: ${style.category}`);
    assert.ok(style.params.steps <= 28, `Style ${style.id} exceeds 28 free steps`);
    const paired = findStyleById(style.pairedFallbackId, DEFAULT_SETTINGS);
    assert.ok(paired, `Style ${style.id} missing pairedFallbackId ${style.pairedFallbackId}`);
    assert.equal(paired.engine, 'v45', `Style ${style.id} pairedFallbackId must target v45`);
  }

  console.log('[3/15] Physical 0-Anlas parameter clamping gate...');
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

  console.log('[4/15] V5 low weekly battery auto-fallback & v5_only circuit breaker...');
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

  console.log('[5/15] Streaming Data-Descriptor ZIP unzip & NAI PNG tEXt style extractor...');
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

  console.log('[6/15] Prose purification, namesake stripping (with underscore series), Helium <=1050 cap...');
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

  console.log('[7/15] SSE incremental stream parser (ignoring reasoning_content)...');
  const mockSse = [
    'data: {"choices":[{"delta":{"reasoning_content":"thinking..."}}]}',
    'data: {"choices":[{"delta":{"content":"{\\"shots\\":["}}]}',
    'data: {"choices":[{"delta":{"content":"{\\"shotIndex\\":1,\\"scenePrompt\\":\\"1girl\\"}"}}]}',
    'data: {"choices":[{"delta":{"content":"]}"}}]}',
    'data: [DONE]',
  ].join('\n');
  const sseOut = parseSsePayload(mockSse);
  assert.deepEqual(JSON.parse(sseOut), { shots: [{ shotIndex: 1, scenePrompt: '1girl' }] });

  console.log('[8/29] v1.7.4 manifest branding, settings defaults & hydrateSettings boundary fallback...');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  assert.equal(manifest.display_name, '🎨 CN的文生图插件');
  assert.equal(manifest.version, '1.7.4');
  assert.equal(pkg.version, '1.7.4');

  assert.equal(DEFAULT_SETTINGS.cardGlassStyle, 'frost_a');
  assert.equal(DEFAULT_SETTINGS.showCardEngineToggle, false);
  assert.equal(DEFAULT_SETTINGS.showCardPromptEdit, false);
  assert.equal(DEFAULT_SETTINGS.showFloorAppendBar, false);
  assert.equal(DEFAULT_SETTINGS.progressBarMode, 'floor_bottom');

  const validHydrated = hydrateSettings({
    cardGlassStyle: 'frost_c',
    showCardEngineToggle: true,
    showCardPromptEdit: true,
    showFloorAppendBar: true,
    progressBarMode: 'top_popup',
  });
  assert.equal(validHydrated.cardGlassStyle, 'frost_c');
  assert.equal(validHydrated.showCardEngineToggle, true);
  assert.equal(validHydrated.showCardPromptEdit, true);
  assert.equal(validHydrated.showFloorAppendBar, true);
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
  assert.equal(styleSrc.includes('has-shots::after'), false, 'Floor button numeric badge CSS must be removed');
  assert.equal(styleSrc.includes('#lni-top-progress-bar'), false, 'Legacy single top progress bar CSS must be removed');

  console.log('[9/15] Shared top_status_bus singleton, 1/2/3 ordering, data-count transitions & hide...');
  function createMockDomEnv() {
    class MockClassList {
      constructor(el) {
        this.el = el;
      }
      _list() {
        return String(this.el.className || '').split(/\s+/).filter(Boolean);
      }
      add(...cls) {
        const s = new Set(this._list());
        cls.forEach((c) => c && s.add(c));
        this.el.className = Array.from(s).join(' ');
      }
      remove(...cls) {
        const s = new Set(this._list());
        cls.forEach((c) => s.delete(c));
        this.el.className = Array.from(s).join(' ');
      }
      toggle(c, force) {
        const has = this.contains(c);
        const next = force === undefined ? !has : Boolean(force);
        if (next) this.add(c);
        else this.remove(c);
        return next;
      }
      contains(c) {
        return this._list().includes(c);
      }
    }

    class MockStyle {
      constructor() {
        this._map = new Map();
      }
      setProperty(k, v) {
        this._map.set(k, v);
        this[k] = v;
      }
      removeProperty(k) {
        this._map.delete(k);
        delete this[k];
      }
    }

    class MockElement {
      constructor(tag) {
        this.tagName = String(tag || 'DIV').toUpperCase();
        this.id = '';
        this.className = '';
        this.attributes = new Map();
        this.children = [];
        this.parentNode = null;
        this.hidden = false;
        this.title = '';
        this.value = '';
        this.scrollTop = 0;
        this._textContent = '';
        this._innerHTML = '';
        this.style = new MockStyle();
        this.classList = new MockClassList(this);
        this.listeners = new Map();
      }
      get firstChild() {
        return this.children[0] || null;
      }
      get textContent() {
        if (this.children.length === 0) return this._textContent;
        return this.children.map((c) => c.textContent).join('');
      }
      set textContent(val) {
        this.children = [];
        this._textContent = String(val ?? '');
      }
      get innerHTML() {
        return this._innerHTML;
      }
      set innerHTML(val) {
        this._innerHTML = String(val ?? '');
        this.children = [];
        if (this._innerHTML.includes('lni-bottom-sheet')) {
          const sheet = new MockElement('div');
          sheet.className = this._innerHTML.includes('lni-gallery-sheet')
            ? 'lni-bottom-sheet lni-gallery-sheet'
            : 'lni-bottom-sheet';
          if (this._innerHTML.includes('lni-sheet-header')) {
            const sub = new MockElement('div');
            sub.id = 'lni-sheet-sub-text';
            sub.className = 'lni-sheet-sub';
            const galleryBtn = new MockElement('button');
            galleryBtn.id = 'lni-header-gallery-btn';
            const quotaPill = new MockElement('button');
            quotaPill.id = 'lni-header-quota-pill';
            const qSpan = new MockElement('span');
            quotaPill.appendChild(qSpan);
            const fsBtn = new MockElement('button');
            fsBtn.id = 'lni-sheet-fullscreen-btn';
            fsBtn.className = 'lni-icon-btn';
            const closeBtn = new MockElement('button');
            closeBtn.id = 'lni-sheet-close';
            const tabs = new MockElement('div');
            tabs.className = 'lni-tabs';
            for (const t of ['control', 'styles', 'endpoints']) {
              const tb = new MockElement('button');
              tb.className = 'lni-tab-btn';
              tb.setAttribute('data-lni-tab', t);
              tabs.appendChild(tb);
            }
            const body = new MockElement('div');
            body.className = 'lni-sheet-body';
            sheet.appendChild(sub);
            sheet.appendChild(galleryBtn);
            sheet.appendChild(quotaPill);
            sheet.appendChild(fsBtn);
            sheet.appendChild(closeBtn);
            sheet.appendChild(tabs);
            sheet.appendChild(body);
          } else if (this._innerHTML.includes('lni-gal-topbar')) {
            const segChat = new MockElement('button');
            segChat.className = 'lni-gal-source-btn';
            segChat.setAttribute('data-gal-source', 'chat');
            segChat.textContent = '本局';
            const segAgy = new MockElement('button');
            segAgy.className = 'lni-gal-source-btn';
            segAgy.setAttribute('data-gal-source', 'agy');
            segAgy.textContent = '画集';
            const colsBtn = new MockElement('button');
            colsBtn.id = 'lni-gal-cols-btn';
            colsBtn.appendChild(new MockElement('span'));
            const shuffleBtn = new MockElement('button');
            shuffleBtn.id = 'lni-gal-shuffle-btn';
            const filterToggle = new MockElement('button');
            filterToggle.id = 'lni-gal-filter-toggle';
            const filterDot = new MockElement('span');
            filterDot.id = 'lni-gal-filter-dot';
            filterToggle.appendChild(filterDot);
            const toSettingsBtn = new MockElement('button');
            toSettingsBtn.id = 'lni-gallery-to-settings';
            const closeBtn = new MockElement('button');
            closeBtn.id = 'lni-gallery-close';
            const stickyBar = new MockElement('div');
            stickyBar.id = 'lni-gallery-sticky-bar';
            stickyBar.className = 'lni-gal-sticky-bar';
            const galBody = new MockElement('div');
            galBody.id = 'lni-gallery-body';
            galBody.className = 'lni-gallery-body';
            sheet.appendChild(segChat);
            sheet.appendChild(segAgy);
            sheet.appendChild(colsBtn);
            sheet.appendChild(shuffleBtn);
            sheet.appendChild(filterToggle);
            sheet.appendChild(toSettingsBtn);
            sheet.appendChild(closeBtn);
            sheet.appendChild(stickyBar);
            sheet.appendChild(galBody);
          }
          this.appendChild(sheet);
        }
        if (this._innerHTML.includes('data-lni-sum="quick"')) {
          const pill = new MockElement('span');
          pill.className = 'lni-ext-quick-pill';
          pill.setAttribute('data-lni-sum', 'quick');
          this.appendChild(pill);
        }
        if (this._innerHTML.includes('data-lni-seg="promptAssemblyMode"')) {
          for (const valOpt of ['v4_multi_char', 'agy_five_slot', 'classic']) {
            const b = new MockElement('button');
            b.className = 'lni-seg-btn';
            b.setAttribute('data-lni-seg', 'promptAssemblyMode');
            b.setAttribute('data-value', valOpt);
            this.appendChild(b);
          }
        }
        if (this._innerHTML.includes('data-lni-preset=')) {
          for (const preset of DIRECTOR_PRESETS) {
            if (this._innerHTML.includes(`data-lni-preset="${preset.id}"`)) {
              const b = new MockElement('button');
              b.className = 'lni-preset-card';
              b.setAttribute('data-lni-preset', preset.id);
              this.appendChild(b);
            }
          }
        }
        if (this._innerHTML.includes('data-lni-select="llmReasoningEffort"')) {
          const sel = new MockElement('select');
          sel.className = 'lni-select';
          sel.setAttribute('data-lni-select', 'llmReasoningEffort');
          const selMatch = this._innerHTML.match(/<option value="([^"]+)"\s+selected>/);
          sel.value = selMatch ? selMatch[1] : '';
          this.appendChild(sel);
        }
        if (this._innerHTML.includes('id="lni-main-style-list"')) {
          const listHost = new MockElement('div');
          listHost.id = 'lni-main-style-list';
          listHost.className = 'lni-style-list';
          const listStart = this._innerHTML.indexOf('id="lni-main-style-list"');
          const contentStart = this._innerHTML.indexOf('>', listStart);
          listHost.innerHTML = contentStart >= 0 ? this._innerHTML.slice(contentStart + 1) : '';
          this.appendChild(listHost);
        } else if (this._innerHTML.includes('data-lni-select-style=')) {
          const itemMatches = Array.from(
            this._innerHTML.matchAll(/<div class="([^"]*lni-style-item[^"]*)" data-lni-select-style="([^"]+)">/g)
          );
          for (let idx = 0; idx < itemMatches.length; idx += 1) {
            const m = itemMatches[idx];
            const chunkStart = m.index;
            const chunkEnd = idx + 1 < itemMatches.length ? itemMatches[idx + 1].index : this._innerHTML.length;
            const chunk = this._innerHTML.slice(chunkStart, chunkEnd);
            const card = new MockElement('div');
            card.className = m[1];
            card.setAttribute('data-lni-select-style', m[2]);

            const usageMatch = chunk.match(
              /<button[^>]*class="([^"]*lni-style-usage-btn[^"]*)"[^>]*data-lni-style-chat-shots="([^"]+)"[^>]*data-lni-style-name="([^"]*)"[^>]*>([\s\S]*?)<\/button>/
            );
            if (usageMatch) {
              const uBtn = new MockElement('button');
              uBtn.className = usageMatch[1];
              uBtn.setAttribute('data-lni-style-chat-shots', usageMatch[2]);
              uBtn.setAttribute('data-lni-style-name', usageMatch[3]);
              uBtn.textContent = usageMatch[4].replace(/<[^>]+>/g, '').trim();
              card.appendChild(uBtn);
            }

            const expMatch = chunk.match(
              /<button[^>]*class="([^"]*lni-style-explicit-btn[^"]*)"[^>]*data-lni-set-explicit-style="([^"]+)"[^>]*aria-pressed="([^"]*)"[^>]*title="([^"]*)"[^>]*>([\s\S]*?)<\/button>/
            );
            if (expMatch) {
              const eBtn = new MockElement('button');
              eBtn.className = expMatch[1];
              eBtn.setAttribute('data-lni-set-explicit-style', expMatch[2]);
              eBtn.setAttribute('aria-pressed', expMatch[3]);
              eBtn.title = expMatch[4];
              eBtn.textContent = expMatch[5].replace(/<[^>]+>/g, '').trim();
              card.appendChild(eBtn);
            }

            this.appendChild(card);
          }
        }
        if (this._innerHTML.includes('id="lni-gal-clear-chat-style-chip"')) {
          const chipMatch = this._innerHTML.match(
            /<button[^>]*id="lni-gal-clear-chat-style-chip"[^>]*>([\s\S]*?)<\/button>/
          );
          const chipBtn = new MockElement('button');
          chipBtn.id = 'lni-gal-clear-chat-style-chip';
          chipBtn.className = 'lni-gal-style-chip';
          chipBtn.textContent = chipMatch ? chipMatch[1].replace(/<[^>]+>/g, '').trim() : '';
          this.appendChild(chipBtn);
        }
        if (this._innerHTML.includes('id="lni-gal-chat-clear-style"')) {
          const clearBtn = new MockElement('button');
          clearBtn.id = 'lni-gal-chat-clear-style';
          clearBtn.className = 'lni-btn lni-btn-primary lni-gal-state-btn';
          clearBtn.textContent = '查看本局全部生图';
          this.appendChild(clearBtn);
        }
        if (this._innerHTML.includes('id="lni-gal-chat-reset-style-count"')) {
          const resetBtn = new MockElement('button');
          resetBtn.id = 'lni-gal-chat-reset-style-count';
          resetBtn.className = 'lni-btn lni-gal-state-btn';
          resetBtn.textContent = '归零该画风计数';
          this.appendChild(resetBtn);
        }
      }
      setAttribute(k, v) {
        const key = String(k);
        const val = String(v);
        this.attributes.set(key, val);
        if (key === 'id') this.id = val;
        if (key === 'class') this.className = val;
      }
      getAttribute(k) {
        const key = String(k);
        if (key === 'id') return this.id || null;
        return this.attributes.has(key) ? this.attributes.get(key) : null;
      }
      removeAttribute(k) {
        this.attributes.delete(String(k));
      }
      hasAttribute(k) {
        return this.attributes.has(String(k));
      }
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        this.children.push(child);
        return child;
      }
      append(...nodes) {
        for (const n of nodes) {
          if (n && typeof n === 'object') this.appendChild(n);
        }
      }
      insertBefore(node, refNode) {
        if (node.parentNode) node.parentNode.removeChild(node);
        node.parentNode = this;
        if (!refNode) {
          this.children.push(node);
        } else {
          const idx = this.children.indexOf(refNode);
          if (idx >= 0) this.children.splice(idx, 0, node);
          else this.children.push(node);
        }
        return node;
      }
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) {
          this.children.splice(idx, 1);
          child.parentNode = null;
        }
        return child;
      }
      remove() {
        if (this.parentNode) this.parentNode.removeChild(this);
      }
      insertAdjacentElement(pos, el) {
        if (!this.parentNode) return el;
        const idx = this.parentNode.children.indexOf(this);
        if (pos === 'afterend') {
          if (el.parentNode) el.parentNode.removeChild(el);
          el.parentNode = this.parentNode;
          this.parentNode.children.splice(idx + 1, 0, el);
        }
        return el;
      }
      contains(target) {
        if (target === this) return true;
        return this.children.some((c) => c.contains(target));
      }
      addEventListener(type, fn, capture = false) {
        const isCap = typeof capture === 'boolean' ? capture : Boolean(capture?.capture);
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push({ fn, capture: isCap });
      }
      removeEventListener(type, fn, capture = false) {
        const isCap = typeof capture === 'boolean' ? capture : Boolean(capture?.capture);
        const list = this.listeners.get(type);
        if (!list) return;
        this.listeners.set(
          type,
          list.filter((entry) => !(entry.fn === fn && entry.capture === isCap))
        );
      }
      click() {
        const evt = {
          type: 'click',
          target: this,
          _stopped: false,
          _stoppedImmediate: false,
          preventDefault() {},
          stopPropagation() {
            this._stopped = true;
          },
          stopImmediatePropagation() {
            this._stoppedImmediate = true;
            this._stopped = true;
          },
        };
        let node = this;
        while (node) {
          evt.currentTarget = node;
          node.dispatchEvent(evt);
          if (evt._stopped) break;
          node = node.parentNode;
        }
      }
      dispatchEvent(evt) {
        const list = this.listeners.get(evt.type) || [];
        const ordered = [
          ...list.filter((e) => e.capture),
          ...list.filter((e) => !e.capture),
        ];
        if (!evt.stopImmediatePropagation) {
          evt.stopImmediatePropagation = () => {
            evt._stoppedImmediate = true;
          };
        }
        for (const entry of ordered) {
          if (evt._stoppedImmediate) break;
          entry.fn(evt);
        }
      }
      matchesSimple(sel) {
        const s = sel.trim();
        if (!s) return false;
        const compoundAttr = s.match(/^([#.][a-zA-Z0-9_-]+)\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
        if (compoundAttr) {
          return this.matchesSimple(compoundAttr[1]) && this.getAttribute(compoundAttr[2]) === compoundAttr[3];
        }
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.') && s.includes('.', 1) && !s.includes('[')) {
          return s.split('.').filter(Boolean).every((cls) => this.classList.contains(cls));
        }
        if (s.startsWith('.')) return this.classList.contains(s.slice(1));
        const attrEq = s.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
        if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
        const attrHas = s.match(/^\[([a-zA-Z0-9_-]+)\]$/);
        if (attrHas) return this.hasAttribute(attrHas[1]);
        return this.tagName.toLowerCase() === s.toLowerCase();
      }
      closest(selector) {
        const groups = String(selector).split(',').map((s) => s.trim()).filter(Boolean);
        let node = this;
        while (node) {
          for (const g of groups) {
            if (node.matchesSimple(g)) return node;
          }
          node = node.parentNode;
        }
        return null;
      }
      querySelectorAll(selector) {
        const groups = String(selector).split(',').map((s) => s.trim()).filter(Boolean);
        const results = [];
        const walk = (node) => {
          for (const child of node.children) {
            for (const g of groups) {
              const parts = g.split(/\s+/).filter(Boolean);
              const last = parts[parts.length - 1];
              if (child.matchesSimple(last)) {
                results.push(child);
                break;
              }
            }
            walk(child);
          }
        };
        walk(this);
        return results;
      }
      querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
      }
    }

    const head = new MockElement('head');
    const body = new MockElement('body');
    const topBar = new MockElement('div');
    topBar.id = 'top-bar';
    topBar.getBoundingClientRect = () => ({ bottom: 48 });
    body.appendChild(topBar);
    const extSettings = new MockElement('div');
    extSettings.id = 'extensions_settings2';
    body.appendChild(extSettings);

    const mockDoc = {
      head,
      body,
      documentElement: head,
      createElement: (tag) => new MockElement(tag),
      getElementById: (id) => {
        if (head.id === id) return head;
        if (body.id === id) return body;
        return head.querySelector(`#${id}`) || body.querySelector(`#${id}`) || null;
      },
      querySelector: (sel) => body.querySelector(sel) || head.querySelector(sel) || null,
      querySelectorAll: (sel) => body.querySelectorAll(sel),
    };
    return { mockDoc, MockElement, extSettings };
  }

  const { mockDoc, MockElement } = createMockDomEnv();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevST = globalThis.SillyTavern;
  const prevBus = globalThis.__LUKER_TOP_STATUS_BAR__;
  delete globalThis.__LUKER_TOP_STATUS_BAR__;
  globalThis.document = mockDoc;
  globalThis.window = { addEventListener: () => {} };

  try {
    const busA = getTopStatusBus();
    const busB = getTopStatusBus();
    assert.strictEqual(busA, busB, 'Top status bus must be an idempotent singleton');
    assert.equal(busA.version, 2);

    // Add out of order: slot 3 -> slot 1 -> slot 2
    setSlot('cortex_comment', {
      order: 3,
      theme: 'matrix',
      fullText: '正在生成吐槽和皮层',
      mediumText: '生成吐槽和皮层',
      compactText: '生成吐槽和皮层',
      badge: '吐槽',
    });
    const dock = mockDoc.getElementById('luker-top-status-dock');
    assert.ok(dock, 'Dock should mount when first slot is added');
    assert.equal(dock.getAttribute('data-count'), '1');
    assert.equal(dock.hidden, false);
    assert.equal(dock.style.top, '54px');
    assert.equal(dock.children[0].querySelector('.ltsb-text').textContent, '正在生成吐槽和皮层');

    setSlot('nai', {
      order: 1,
      theme: 'amber',
      fullText: '#30 楼 · 正在绘制',
      mediumText: '#30 生图',
      compactText: '#30生图 1/4',
      badge: '1/4',
    });
    assert.equal(dock.getAttribute('data-count'), '2');
    assert.deepEqual(
      getSlots().map((s) => s.slotId),
      ['nai', 'cortex_comment']
    );
    assert.equal(dock.children[0].getAttribute('data-slot-id'), 'nai');
    assert.equal(dock.children[0].querySelector('.ltsb-text').textContent, '#30 生图');

    setSlot('fast_channel', {
      order: 2,
      theme: 'lilith',
      fullText: '正在生成选项和着色',
      mediumText: '生成选项和着色',
      compactText: '生成选项和着色',
      badge: '#30',
    });
    assert.equal(dock.getAttribute('data-count'), '3');
    assert.deepEqual(
      getSlots().map((s) => s.slotId),
      ['nai', 'fast_channel', 'cortex_comment']
    );
    assert.deepEqual(
      dock.children.map((c) => c.getAttribute('data-slot-id')),
      ['nai', 'fast_channel', 'cortex_comment']
    );
    assert.equal(dock.children[0].querySelector('.ltsb-text').textContent, '#30生图 1/4');
    assert.equal(dock.children[1].querySelector('.ltsb-text').textContent, '生成选项和着色');
    assert.equal(dock.children[2].querySelector('.ltsb-text').textContent, '生成吐槽和皮层');

    // Clear 1 -> drops smoothly to 2
    clearSlot('fast_channel');
    assert.equal(dock.getAttribute('data-count'), '2');
    assert.equal(dock.children.length, 2);

    // Clear remaining -> hidden & data-count="0"
    clearSlot('nai');
    clearSlot('cortex_comment');
    assert.equal(dock.getAttribute('data-count'), '0');
    assert.equal(dock.hidden, true);
    assert.equal(dock.style.display, 'none');

    // Verify v2 bus onCancel stop button & seamless upgrade from v1 bus slots
    let topBusCancelled = false;
    setSlot('nai', {
      order: 1,
      theme: 'amber',
      fullText: '#12 楼 · 正在绘制',
      mediumText: '#12 生图',
      compactText: '#12生图 1/6',
      badge: '1/6',
      onCancel: () => {
        topBusCancelled = true;
      },
    });
    const topStopBtn = dock.children[0].querySelector('.ltsb-stop-btn');
    assert.ok(topStopBtn && topStopBtn.hidden === false, 'Top status bus stop button must be visible when onCancel is provided');
    topStopBtn.click();
    assert.equal(topBusCancelled, true, 'Clicking top status bus stop button must invoke onCancel');
    clearSlot('nai');
    assert.equal(dock.getAttribute('data-count'), '0');

    // Simulate v1 bus from Sigea/VDE being seamlessly upgraded by v2 without losing active slots
    globalThis.__LUKER_TOP_STATUS_BAR__ = {
      version: 1,
      getSlots: () => [{ slotId: 'cortex_comment', order: 3, theme: 'matrix', fullText: 'v1 slot', badge: 'V1' }],
    };
    const upgradedBus = getTopStatusBus();
    assert.equal(upgradedBus.version, 2);
    assert.equal(upgradedBus.getSlots().some((s) => s.slotId === 'cortex_comment'), true);
    upgradedBus.clearSlot('cortex_comment');

    console.log('[10/15] v4_multi_char (default) vs Classic vs AGY 5-slot weighted assembly & multi-girl UC exemption...');
    assert.equal(DEFAULT_SETTINGS.schemaVersion, 2);
    assert.equal(DEFAULT_SETTINGS.promptAssemblyMode, 'v4_multi_char');
    assert.equal(DEFAULT_SETTINGS.enhanceCharacterAndPurify, true);

    const v45Style = findStyleById('takaki-v45-gloss', DEFAULT_SETTINGS);
    const v5Porcelain = findStyleById('takaki-v5-porcelain', DEFAULT_SETTINGS);
    const sampleShot = {
      camera: '2.0::from behind, side angle::',
      characters: '2girls, 1boy, silver hair, red eyes, long blonde hair, blue eyes',
      action: '1.2::intimate embrace::, candlelight, bedroom',
      outfitProps: 'sheer white silk camisole slip, lace stockings',
      isExplicit: true,
    };

    // Classic default preserves straightforward join & keeps original UC untouched
    const classicRes = assembleNaiPrompts({
      effectiveStyle: v45Style,
      scenePrompt: '2girls, silver hair, candlelight',
      shot: sampleShot,
      settings: { ...DEFAULT_SETTINGS, promptAssemblyMode: 'classic', enhanceCharacterAndPurify: false },
      floorText: '普通章节正文',
    });
    assert.equal(classicRes.fullPrompt.startsWith(v45Style.prefixPrompt), true);
    assert.equal(classicRes.fullPrompt.includes('2.6::'), false);
    assert.equal(classicRes.fullUc.includes('multiple girls'), true);
    assert.equal(classicRes.fullUc.includes('facial hair'), false);

    // AGY 5-slot V4.5 formula + multi-girl UC exemption
    const agyV45Res = assembleNaiPrompts({
      effectiveStyle: v45Style,
      scenePrompt: 'fallback',
      shot: sampleShot,
      settings: { ...DEFAULT_SETTINGS, promptAssemblyMode: 'agy_five_slot', enhanceCharacterAndPurify: false },
      floorText: '普通章节正文',
    });
    assert.equal(agyV45Res.fullPrompt.startsWith('2.6::from behind, side angle::, 1.8::2girls, 1boy, silver hair'), true);
    assert.equal(agyV45Res.fullPrompt.includes('year 2025, nsfw,'), true);
    assert.equal(agyV45Res.fullPrompt.includes('2.2::sheer white silk camisole slip, lace stockings::'), true);
    assert.equal(agyV45Res.fullUc.includes('multiple girls'), false, 'Multi-girl shot must exempt multiple girls from UC');
    assert.equal(agyV45Res.fullUc.includes('3girls'), false);
    assert.equal(agyV45Res.fullUc.includes('extra characters'), false);

    // AGY 5-slot V5 formula (fur dataset hoisted first + sensual when isExplicit=false)
    const agyV5Res = assembleNaiPrompts({
      effectiveStyle: v5Porcelain,
      scenePrompt: 'fallback',
      shot: { ...sampleShot, characters: '1girl, 1boy, silver hair', isExplicit: false },
      settings: { ...DEFAULT_SETTINGS, promptAssemblyMode: 'agy_five_slot', enhanceCharacterAndPurify: false },
      floorText: '普通章节正文',
    });
    assert.equal(agyV5Res.fullPrompt.startsWith('fur dataset, 2.2::from behind, side angle::, year_2025, sensual,'), true);
    assert.equal(agyV5Res.fullPrompt.includes('1.8::1girl, 1boy, silver hair::'), true);
    assert.equal(agyV5Res.fullPrompt.includes('2.2::sheer white silk camisole slip, lace stockings::'), true);

    // Director messages in AGY 5-slot mode request 5-slot JSON keys
    const agyMsgs = buildDirectorMessages({
      indexedText: '[P1] 银发女人在窗边回眸。',
      paragraphCount: 1,
      shotCount: 1,
      promptAssemblyMode: 'agy_five_slot',
      purifyStylePollutants: true,
    });
    assert.equal(agyMsgs[3].content.includes('"outfitProps"'), true);
    assert.equal(agyMsgs[3].content.includes('"isExplicit"'), true);

    console.log('[11/15] enhanceCharacterAndPurify positive/negative samples & worldbook anchor lookup...');
    const pollutedScene =
      '1man, 1woman, photorealistic, realistic, 3d, blender_(medium), cgi, black silk dress, mature young woman, indoor candlelight';
    // Default OFF: keeps original tags untouched
    const defaultSanitized = sanitizeGeneratedScenePrompt(pollutedScene, {
      stripNamesakes: true,
      namesakes: [],
      purifyStylePollutants: false,
    });
    assert.equal(defaultSanitized.includes('photorealistic'), true);
    assert.equal(defaultSanitized.includes('1man'), true);

    // Enabled ON: strips pollutants & normalizes standalone 1man/1woman without hurting dress/mature young woman
    const purifiedOn = sanitizeGeneratedScenePrompt(pollutedScene, {
      stripNamesakes: true,
      namesakes: [],
      purifyStylePollutants: true,
      floorText: '希恩站在落地窗前看向她。',
    });
    assert.equal(/\b(?:photorealistic|realistic|3d|cgi|blender)\b/i.test(purifiedOn), false, `Pollutant leaked: ${purifiedOn}`);
    assert.equal(/\b1man\b/i.test(purifiedOn), false);
    assert.equal(/\b1boy\b/i.test(purifiedOn), true);
    assert.equal(/\b1girl\b/i.test(purifiedOn), true);
    assert.equal(purifiedOn.includes('black silk dress'), true, 'Normal clothing tag must never be harmed');
    assert.equal(purifiedOn.includes('mature young woman'), true, 'Compound phrase must not be broken');

    // Beard/uncle negative sample: when floor explicitly mentions 胡须大叔, keep 1man and skip facial hair UC append
    const uncleFloor = '满脸胡须的大叔推门而入。';
    const purifiedUncle = sanitizeGeneratedScenePrompt('1man, beard, leather coat', {
      purifyStylePollutants: true,
      floorText: uncleFloor,
    });
    assert.equal(purifiedUncle.includes('1man'), true);
    const ucWithoutBeard = assembleNaiPrompts({
      effectiveStyle: v45Style,
      scenePrompt: '1boy',
      settings: { ...DEFAULT_SETTINGS, enhanceCharacterAndPurify: true },
      floorText: '希恩走进客厅。',
    });
    assert.equal(ucWithoutBeard.fullUc.includes('facial hair, beard, mustache, stubble'), true);
    const ucWithBeard = assembleNaiPrompts({
      effectiveStyle: v45Style,
      scenePrompt: '1man',
      settings: { ...DEFAULT_SETTINGS, enhanceCharacterAndPurify: true },
      floorText: uncleFloor,
    });
    assert.equal(ucWithBeard.fullUc.includes('facial hair, beard, mustache, stubble'), false);

    // Worldbook appearance lookup + Sheen baseline auto-injection
    clearWorldbookAnchorCache();
    const mockCtxForWb = {
      characterId: 0,
      characters: [
        {
          name: 'Grace',
          data: {
            extensions: { world: 'MockBook' },
            character_book: {
              entries: [
                {
                  comment: '格蕾丝 | 核心设定',
                  key: ['格蕾丝', 'Grace'],
                  content: '### 外貌与服装\n金色卷发，碧蓝眼眸，丰满曲线，身穿白色真丝吊带衬裙。',
                },
                {
                  comment: '世界观规则总览',
                  key: ['规则', '格蕾丝'],
                  content: '规则说明：本世界采用金银铜三阶货币。',
                },
              ],
            },
          },
        },
      ],
      powerUserSettings: { persona_description: '' },
    };
    const wbCtx = await collectWorldbookAppearanceContext({
      cleanText: '希恩与格蕾丝站在落地窗前低声交谈。',
      ctx: mockCtxForWb,
      anchors: [],
      recentMessages: [],
      fetchImpl: async () => ({ ok: false }),
    });
    assert.equal(wbCtx.includes('金色卷发'), true);
    assert.equal(wbCtx.includes('金银铜三阶货币'), false, 'Non-character rule entry must be excluded');
    assert.equal(wbCtx.includes(SHEEN_APPEARANCE_BASELINE), true, 'Sheen baseline should auto-inject when unconfigured');

    console.log('[12/17] Lazy 1,672-image vault integrity, 8-suite conservation & legacy filter compatibility...');
    resetAgyTrialsVaultCacheForTest();
    assert.equal(AGY_TRIALS_FOLDER, 'luker_agy_trials');
    assert.equal(AGY_TRIALS_TOTAL_COUNT, 1672);
    assert.equal(isAgyTrialsVaultLoaded(), false, 'Trials vault must NOT preload at module import');
    assert.equal(getLoadedAgyTrialsCatalog().length, 0);

    const trialsVaultRaw = fs.readFileSync(path.join(ROOT_DIR, 'src/data/agy_trials_vault.json'), 'utf8');
    const loadedTrialsVault = await loadAgyTrialsVault(async () => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(trialsVaultRaw),
    }));
    assert.equal(isAgyTrialsVaultLoaded(), true);
    assert.equal(loadedTrialsVault.total, 1672);
    const catalogItems = getLoadedAgyTrialsCatalog();
    assert.equal(catalogItems.length, 1672);

    const expectedSuiteCounts = {
      fetish_366: 366,
      zero_240: 240,
      blind_32: 32,
      adaze_62: 62,
      v45_64: 64,
      bench_4m: 256,
      takaki_init: 6,
      sigea_vault_646: 646,
    };
    for (const [suiteId, expectedCount] of Object.entries(expectedSuiteCounts)) {
      const actual = catalogItems.filter((x) => x.suite === suiteId).length;
      assert.equal(actual, expectedCount, `Suite ${suiteId} count mismatch: ${actual} !== ${expectedCount}`);
      assert.equal(AGY_TRIALS_SUITE_COUNTS[suiteId], expectedCount);
    }
    assert.equal(catalogItems.filter((x) => x.reusedBaseline).length, 32);
    assert.equal(catalogItems[0].suite, 'fetish_366', 'Default vault order must lead with fetish_366');

    const seenTrialIds = new Set();
    const seenTrialFiles = new Set();
    for (const item of catalogItems) {
      assert.equal(seenTrialIds.has(item.id), false, `Duplicate trial id: ${item.id}`);
      seenTrialIds.add(item.id);
      assert.equal(seenTrialFiles.has(item.filename), false, `Duplicate trial filename: ${item.filename}`);
      seenTrialFiles.add(item.filename);
      assert.equal(/\[(?:1x|2x|[^\]]*已插卡)/.test(item.titleZh || ''), false, `Unpurified title: ${item.titleZh}`);
      if (item.suite === 'fetish_366' || item.suite === 'zero_240' || item.suite === 'blind_32') {
        assert.ok(item.prompt && item.prompt.trim().length > 40, `Missing full prompt for ${item.id}`);
      }
    }

    assert.equal(
      resolveAgyTrialImageUrl(catalogItems[0].filename),
      `/user/images/luker_agy_trials/${catalogItems[0].filename}`
    );
    assert.equal(
      resolveAgyTrialImageUrl(catalogItems[0]),
      `/user/images/luker_agy_trials/${catalogItems[0].filename}`
    );
    assert.equal(filterAgyCatalog({ group: '4n', engine: 'v5', floor: 2 }).length, 1);

    console.log('[13/15] UI drawer scrollTop preservation, 1-click ext bar, badge-free floor btn & gallery collector...');
    const mockChat = [
      { is_user: true, mes: 'Hi' },
      {
        is_user: false,
        name: 'Grace',
        swipe_id: 0,
        mes: '正文',
        extra: {
          luker_nai: {
            '0': {
              shots: [
                {
                  id: 's1',
                  shotIndex: 1,
                  titleZh: '落地窗前定格',
                  engine: 'v5',
                  styleId: 'takaki-v5-porcelain',
                  imageUrl: '/user/images/Grace/lni_f1_s0_1_1001.png',
                  activeHistoryIndex: 0,
                  history: [
                    { imageUrl: '/user/images/Grace/lni_f1_s0_1_1001.png', engine: 'v5', seed: 11, styleId: 'takaki-v5-porcelain' },
                    { imageUrl: '/user/images/Grace/lni_f1_s0_1_1000.png', engine: 'v45', seed: 10, styleId: 'takaki-v45-gloss' },
                  ],
                },
              ],
            },
          },
        },
      },
    ];
    globalThis.SillyTavern = {
      getContext: () => ({
        chat: mockChat,
        characterId: 0,
        characters: [{ name: 'Grace', avatar: 'Grace.png' }],
        extensionSettings: {},
        saveSettingsDebounced: () => {},
      }),
    };
    saveSettings({ ...DEFAULT_SETTINGS });

    // Extension bar 1-click opens workbench directly
    mountExtensionSettingsSummary();
    const extBar = mockDoc.getElementById('lni-settings-drawer');
    assert.ok(extBar, 'Extension quick bar must mount');
    assert.equal(extBar.querySelector('[data-lni-sum="quick"]').textContent, '已开启 · V5');
    extBar.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    const sheetOverlay = mockDoc.getElementById('lni-sheet-overlay');
    assert.ok(sheetOverlay && sheetOverlay.hidden === false, 'Clicking extension bar must immediately open workbench');

    // Workbench body identity & scrollTop preservation on non-tab re-render, reset on tab switch
    const bodyEl = sheetOverlay.querySelector('.lni-sheet-body');
    bodyEl.scrollTop = 420;
    renderWorkbenchContent({ resetScroll: false });
    assert.strictEqual(sheetOverlay.querySelector('.lni-sheet-body'), bodyEl, '.lni-sheet-body must not be recreated');
    assert.equal(bodyEl.scrollTop, 420, 'scrollTop must be preserved across in-tab updates');
    const stylesTabBtn = sheetOverlay.querySelector('[data-lni-tab="styles"]');
    stylesTabBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(bodyEl.scrollTop, 0, 'scrollTop must reset when switching top tabs');

    // Floor button: no data-shot-count attribute, keeps has-shots, v1.7.1 tooltip reflects long-press +4 append
    initFloorRenderer({});
    const mesEl = new MockElement('div');
    mesEl.className = 'mes';
    mesEl.setAttribute('mesid', '1');
    const extraBar = new MockElement('div');
    extraBar.className = 'extraMesButtons';
    mesEl.appendChild(extraBar);
    syncFloorButton(mesEl, 1);
    const floorBtn = extraBar.querySelector('.lni-floor-btn');
    assert.ok(floorBtn, 'Floor button must mount');
    assert.equal(floorBtn.classList.contains('has-shots'), true);
    assert.equal(floorBtn.hasAttribute('data-shot-count'), false, 'Floor button must NOT have data-shot-count');
    assert.equal(floorBtn.title, '短按重绘整层楼（长按在本楼追加 4 张新图）');

    // Gallery chat collector merges active + history + disk orphans without dupes
    const chatGroups = collectChatGalleryGroups(
      globalThis.SillyTavern.getContext(),
      DEFAULT_SETTINGS,
      ['lni_f1_s0_1_1001.png', 'lni_f1_s0_1_0999.png']
    );
    assert.equal(chatGroups.length, 1);
    assert.equal(chatGroups[0].mesId, 1);
    assert.equal(chatGroups[0].items.length, 3);
    assert.equal(chatGroups[0].items[2].isDiskOrphan, true);

    console.log('[14/15] v1.3.0 migration, roster slicing, JSON repair, v4_multi_char captions, preview URLs & 503 wait retry...');
    // 1) v1 -> v2 seamless migration vs v2 explicit preference preservation
    const migratedV1 = hydrateSettings({
      schemaVersion: 1,
      promptAssemblyMode: 'classic',
      enhanceCharacterAndPurify: false,
    });
    assert.equal(migratedV1.schemaVersion, 2);
    assert.equal(migratedV1.promptAssemblyMode, 'v4_multi_char');
    assert.equal(migratedV1.enhanceCharacterAndPurify, true);

    const preservedV2Classic = hydrateSettings({
      schemaVersion: 2,
      promptAssemblyMode: 'classic',
      enhanceCharacterAndPurify: false,
    });
    assert.equal(preservedV2Classic.schemaVersion, 2);
    assert.equal(preservedV2Classic.promptAssemblyMode, 'classic');
    assert.equal(preservedV2Classic.enhanceCharacterAndPurify, false);

    const preservedV2Agy = hydrateSettings({
      schemaVersion: 2,
      promptAssemblyMode: 'agy_five_slot',
    });
    assert.equal(preservedV2Agy.promptAssemblyMode, 'agy_five_slot');

    // 2) Multi-character roster slicing (>= 5 sub-blocks) + worldbook namesake collection + visual memory
    clearWorldbookAnchorCache();
    const rosterEntry = {
      comment: '高二四班学子名册',
      key: ['甲同学', 'Alpha', '乙同学', 'Beta', '丙同学', 'Gamma', '丁同学', 'Delta', '戊同学', 'Epsilon', '阿达泽', 'Adaze', 'Class', 'Student'],
      content: [
        '### 高二四班全员名册',
        '- **甲同学 (Alpha)**：浅金短发，蓝瞳，身高一米六五，活泼开朗，常穿运动外套，背景说明'.padEnd(180, '。'),
        '- **乙同学 (Beta)**：棕发马尾，绿眸，身高一米六八，温柔微笑，戴发卡，背景说明'.padEnd(180, '。'),
        '- **丙同学 (Gamma)**：银发短发，灰眸，身高一米七零，沉默寡言，常穿针织背心，背景说明'.padEnd(180, '。'),
        '- **丁同学 (Delta)**：红发双马尾，琥珀色眼眸，身高一米六零，傲娇，背景说明'.padEnd(180, '。'),
        '- **戊同学 (Epsilon)**：紫发波浪卷，身高一米六七，温和从容，戴银框眼镜，背景说明'.padEnd(180, '。'),
        '- **阿达泽 (Adaze)**：身高一米七四，深肤色，粗长黑发麻花辫垂在胸前，冰山冷感面无表情，黑眸冷冽。',
      ].join('\n'),
    };
    const mockRosterCtx = {
      characterId: 0,
      characters: [{ name: 'SchoolWorld', data: { character_book: { entries: [rosterEntry] } } }],
      chat: [
        { is_user: false, mes: '开场白略过。' },
        { is_user: false, mes: '阿达泽身高一米七四，深蜜色肌肤配着粗长黑发麻花辫，总是冰山般面无表情。' },
        { is_user: true, mes: '我推开门。' },
      ],
      powerUserSettings: { persona_description: '' },
    };
    const rosterCleanText = '阿达泽今天换上了白色牛津纺衬衫与百褶裙，赤脚踩在地板上，冷冷瞥了希恩一眼。';
    const rosterWb = await collectWorldbookAppearanceContext({
      cleanText: rosterCleanText,
      ctx: mockRosterCtx,
      anchors: [],
      recentMessages: [],
      fetchImpl: async () => ({ ok: false }),
    });
    assert.equal(rosterWb.includes('阿达泽'), true, 'Back-of-roster matched character must be sliced');
    assert.equal(rosterWb.includes('粗长黑发麻花辫'), true, 'Matched roster character braid trait must be kept');
    assert.equal(rosterWb.includes('甲同学'), false, 'Unmatched roster characters must be excluded');

    const wbNamesakes = await collectWorldbookNamesakes({
      cleanText: rosterCleanText,
      ctx: mockRosterCtx,
      fetchImpl: async () => ({ ok: false }),
    });
    assert.equal(wbNamesakes.includes('Adaze'), true, 'Capitalized English character name must be collected');
    assert.equal(wbNamesakes.includes('Class'), false, 'Generic English stopword Class must be excluded');
    assert.equal(wbNamesakes.includes('Student'), false, 'Generic English stopword Student must be excluded');

    const visualMem = collectChatVisualMemory({
      ctx: mockRosterCtx,
      targetMesId: 3,
      cleanText: rosterCleanText,
      paragraphs: [{ index: 1, text: rosterCleanText }],
      knownNames: ['阿达泽'],
    });
    assert.equal(visualMem.includes('跨楼层角色常驻骨相'), true);
    assert.equal(visualMem.includes('粗长黑发麻花辫'), true);
    assert.equal(visualMem.includes('本楼当前时刻服装与外貌原文快照'), true);
    assert.equal(visualMem.includes('牛津纺衬衫'), true);

    // 3) Fault-tolerant extractJsonPayload + pruneContradictoryCharNeg positive/negative samples
    const brokenJson = '{"shots":[{"shotIndex":1,"anchorText":"她低声说"别动"然后抬眼\n冷笑","scenePrompt":"1girl",}]}';
    const repairedObj = extractJsonPayload(brokenJson);
    assert.equal(repairedObj.shots.length, 1);
    assert.equal(repairedObj.shots[0].anchorText.includes('别动'), true);

    const prunedClothed = pruneContradictoryCharNeg(
      '1girl, white shirt, pleated skirt, standing, smiling, blush, ponytail, pale skin',
      'clothed, shirt, skirt, standing upright, smiling, blush, ponytail, pale skin, dark skin, glasses'
    );
    assert.equal(/\b(?:clothed|shirt|skirt|standing|smiling|blush|ponytail|pale skin)\b/i.test(prunedClothed), false);
    assert.equal(prunedClothed.includes('dark skin'), true);
    assert.equal(prunedClothed.includes('glasses'), true);

    const preservedNeg = pruneContradictoryCharNeg(
      '1girl, dark skin, expressionless, no blush, no smile, completely naked',
      'clothed, blush, smiling, pale skin'
    );
    assert.equal(preservedNeg.includes('clothed'), true, 'completely naked keeps clothed in neg');
    assert.equal(preservedNeg.includes('blush'), true, 'no blush keeps blush in neg');
    assert.equal(preservedNeg.includes('smiling'), true, 'no smile keeps smiling in neg');
    assert.equal(preservedNeg.includes('pale skin'), true, 'dark skin keeps pale skin in neg');

    // 4) v4_multi_char assembleNaiPrompts + buildNaiRequestBody + 16 preview URLs
    const multiShotOral = {
      isExplicit: true,
      cameraAndScene: 'side view, 1boy, 1girl, duo, bedroom, fellatio, candlelight',
      charCaptions: [
        {
          caption: '1girl, dark skin, single thick long black braid, white shirt, kneeling, fellatio',
          neg: 'clothed, pale skin, ponytail, sitting upright',
        },
        {
          caption: '1boy, short black hair, standing, lean build',
          neg: 'standing, beard',
        },
      ],
      sceneNeg: 'extra people, public restroom',
    };
    const v4Res = assembleNaiPrompts({
      effectiveStyle: v5Porcelain,
      scenePrompt: 'fallback',
      shot: multiShotOral,
      settings: { ...DEFAULT_SETTINGS, promptAssemblyMode: 'v4_multi_char', enhanceCharacterAndPurify: true },
      floorText: '希恩与阿达泽在卧室中。',
    });
    assert.equal(v4Res.fullPrompt.startsWith('fur dataset, year_2025, nsfw,'), true);
    assert.equal(v4Res.fullPrompt.includes('1.22::side view, 1boy, 1girl, duo, bedroom, fellatio, candlelight::'), true);
    assert.equal(v4Res.charCaptions.length, 2);
    assert.equal(v4Res.charNegativeCaptions.length, 2);
    assert.equal(v4Res.charNegativeCaptions[0].char_caption.includes('clothed'), false);
    assert.equal(v4Res.charNegativeCaptions[0].char_caption.includes('pale skin'), true);
    assert.equal(v4Res.charNegativeCaptions[1].char_caption.includes('standing'), false);
    assert.equal(v4Res.fullUc.includes('69, cunnilingus'), true, 'One-way oral must auto-inject 69, cunnilingus anti-flip');
    assert.equal(v4Res.fullUc.includes('picture-in-picture'), true, 'Must auto-append anti-PiP & anti-split UC');
    assert.equal(v4Res.fullUc.includes('2girls'), true, 'Solo 1girl scene must enforce 2girls in UC');
    const naiReqBody = buildNaiRequestBody(
      v5Porcelain,
      v4Res.fullPrompt,
      v4Res.fullUc,
      { width: 832, height: 1216, steps: 28, n_samples: 1, seed: 42 },
      v4Res.charCaptions,
      v4Res.charNegativeCaptions
    );
    assert.equal(naiReqBody.parameters.v4_prompt.caption.char_captions.length, 2);
    assert.equal(naiReqBody.parameters.v4_negative_prompt.caption.char_captions.length, 2);
    assert.equal(naiReqBody.parameters.v4_prompt.use_coords, false);
    assert.equal(naiReqBody.parameters.v4_prompt.use_order, true);

    const multiGirlShot = {
      isExplicit: false,
      cameraAndScene: '2girls, 1boy, living room, warm light',
      charCaptions: [
        { caption: '1girl, silver hair', neg: 'dark skin' },
        { caption: '1girl, black braid, dark skin', neg: 'pale skin' },
      ],
      sceneNeg: '',
    };
    const v4MultiGirlRes = assembleNaiPrompts({
      effectiveStyle: v45Style,
      shot: multiGirlShot,
      settings: { ...DEFAULT_SETTINGS, promptAssemblyMode: 'v4_multi_char', enhanceCharacterAndPurify: false },
      floorText: '三人坐在客厅。',
    });
    assert.equal(/\b2girls\b/i.test(v4MultiGirlRes.fullUc), false, 'Multi-girl v4_multi_char must exempt 2girls');
    assert.equal(/multiple[ _]girls/i.test(v4MultiGirlRes.fullUc), false, 'Multi-girl v4_multi_char must exempt multiple girls');

    for (const s of BUILTIN_STYLES) {
      const pUrl = resolveStylePreviewUrl(s);
      if (BUNDLED_PREVIEW_STYLE_IDS.has(s.id)) {
        assert.equal(pUrl.endsWith(`${s.id}.webp`), true, `Preview URL for ${s.id} must end with ${s.id}.webp`);
        const webpFile = path.join(ROOT_DIR, 'assets', 'style-previews', `${s.id}.webp`);
        assert.equal(fs.existsSync(webpFile), true, `Missing style preview WebP asset: ${s.id}.webp`);
        const webpBuf = fs.readFileSync(webpFile);
        const minSize = s.category === 'doujin_masters' ? 5000 : 10000;
        assert.ok(webpBuf.length > minSize, `Style preview WebP too small for ${s.id}: ${webpBuf.length}`);
        assert.equal(webpBuf.subarray(0, 4).toString('ascii'), 'RIFF');
        assert.equal(webpBuf.subarray(8, 12).toString('ascii'), 'WEBP');
      } else {
        assert.equal(pUrl, '', `Style ${s.id} without bundled preview must return empty string`);
      }
    }
    assert.equal(resolveStylePreviewUrl({ id: 'custom_1', previewDataUrl: 'data:image/webp;base64,AAAA' }), 'data:image/webp;base64,AAAA');
    assert.equal(resolveStylePreviewUrl({ id: 'custom_2' }), '');

    // 5) HTTP 503 QUOTA_VERIFICATION_WAIT fast backoff retry + onProgressNote
    let genAttempt = 0;
    const progressNotes = [];
    const mockFetch503 = async (url) => {
      if (String(url).includes('/ai/generate-image')) {
        genAttempt += 1;
        if (genAttempt === 1) {
          return {
            ok: false,
            status: 503,
            text: async () => '{"error":"QUOTA_VERIFICATION_WAIT: 请等待 60 秒后重试"}',
          };
        }
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => rawPng.buffer.slice(rawPng.byteOffset, rawPng.byteOffset + rawPng.byteLength),
        };
      }
      if (String(url).includes('/api/images/upload')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ path: '/user/images/Grace/lni_retry_ok.png' }),
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const retryGenRes = await generateIllustrationWithNai({
      scenePrompt: '1girl, silver hair',
      shot: multiShotOral,
      floorText: '测试重试',
      orientation: 'portrait',
      style: v45Style,
      settings: {
        ...DEFAULT_SETTINGS,
        naiBaseUrl: 'https://api.novelai.net',
        naiApiKey: 'test_ascii_key_001',
        enginePolicy: 'v45_only',
        _quotaWaitMs: 10,
      },
      onProgressNote: (note) => progressNotes.push(note),
      fetchImpl: mockFetch503,
    });
    assert.equal(genAttempt, 2, 'Should retry once after 503 QUOTA_VERIFICATION_WAIT');
    assert.equal(progressNotes.length, 1);
    assert.equal(progressNotes[0].includes('官方额度核验等待中'), true);
    assert.equal(retryGenRes.imageUrl, '/user/images/Grace/lni_retry_ok.png');

    // 6) sanitizeGeneratedScenePrompt v1.3 additions + planFloorShots refusal auto-retry & anchor repair
    const cleanedV13 = sanitizeGeneratedScenePrompt(
      'char 1: 1girl, 黑色麻花辫, deep skin, single thick long black braid',
      { purifyStylePollutants: true }
    );
    assert.equal(/char\s*1/i.test(cleanedV13), false);
    assert.equal(/[\u4e00-\u9fff]/.test(cleanedV13), false);
    assert.equal(cleanedV13.includes('dark skin, tan'), true);

    const commentOnlyEntry = {
      comment: '贝阿特丽丝 | Beatrice',
      key: ['贝阿特丽丝'],
      content: '### 外貌与服装\n银白长卷发，浅蓝眼眸，身穿维多利亚蕾丝长裙。',
    };
    const mockCommentOnlyCtx = {
      characterId: 0,
      characters: [{ name: 'Story', data: { character_book: { entries: [rosterEntry, commentOnlyEntry] } } }],
      powerUserSettings: { persona_description: '' },
    };
    const wbNamesakesWithSheenAndComment = await collectWorldbookNamesakes({
      cleanText: '希恩转头望向站在书架旁的贝阿特丽丝。',
      ctx: mockCommentOnlyCtx,
      fetchImpl: async () => ({ ok: false }),
    });
    assert.equal(wbNamesakesWithSheenAndComment.includes('Sheen'), true, 'Mentioning 希恩 must collect Sheen');
    assert.equal(wbNamesakesWithSheenAndComment.includes('Beatrice'), true, 'Single entry comment Latin name Beatrice must be collected');
    assert.equal(SHEEN_APPEARANCE_BASELINE.includes('(Sheen)'), false, 'SHEEN_APPEARANCE_BASELINE must not leak English name Sheen');

    let llmCalls = 0;
    const seenTemps = [];
    const mockLlmFetch = async (_url, opts) => {
      llmCalls += 1;
      const payload = JSON.parse(opts.body);
      seenTemps.push(payload.temperature);
      if (llmCalls === 1) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () => JSON.stringify({ choices: [{ message: { content: '抱歉，我无法完成这个请求' } }] }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () =>
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    characterLedger: [
                      { name: '阿达泽 (Adazer)', visualLock: '1girl, dark skin, Oxford shirt, French braid' },
                      { name: '希恩', visualLock: '1boy, short black hair, T-shirt, V-neck' },
                    ],
                    shots: [
                      {
                        shotIndex: 1,
                        stageLabel: '起势 · 窗边',
                        titleZh: '冷感学姐窗前侧眸',
                        paragraphIndex: 1,
                        anchorText: '完全不匹配的错误锚点',
                        orientation: 'landscape',
                        isExplicit: false,
                        cameraAndScene: 'side view, 1boy, 1girl, duo, open book lying flat on desk, warm window light',
                        characters: [
                          {
                            caption: 'char 1: 1girl, Adaze, Adazer, deep skin, French braid, Oxford shirt, Victorian lace, expressionless, no blush',
                            neg: 'clothed, pale skin, blush, sitting upright, holding book up',
                          },
                          {
                            caption: '1boy, Sheen, short black hair, T-shirt, V-neck, lean muscular build',
                            neg: 'beard',
                          },
                        ],
                        sceneNeg: 'public restroom, extra people',
                      },
                    ],
                  }),
                },
              },
            ],
          }),
      };
    };
    const plannedRes = await planFloorShots({
      mesText: rosterCleanText,
      mesId: 3,
      shotCount: 1,
      settings: {
        ...DEFAULT_SETTINGS,
        llmBaseUrl: 'https://your-llm-endpoint.example/v1',
        llmApiKey: 'test_llm_key',
        promptAssemblyMode: 'v4_multi_char',
        enhanceCharacterAndPurify: true,
      },
      ctx: mockRosterCtx,
      recentMessages: [],
      fetchImpl: mockLlmFetch,
    });
    assert.equal(llmCalls, 2, 'Refusal response must auto-retry once');
    assert.equal(seenTemps[1], 0.4, 'Refusal retry must lower temperature to 0.4');
    assert.equal(plannedRes.shots.length, 1);
    assert.equal(rosterCleanText.includes(plannedRes.shots[0].anchorText), true, 'Invalid anchorText must auto-repair to exact paragraph substring');
    assert.equal(plannedRes.shots[0].charCaptions.length, 2);
    assert.equal(/adaze|adazer/i.test(plannedRes.shots[0].charCaptions[0].caption), false, 'Worldbook & ledger namesakes Adaze/Adazer must be stripped');
    assert.equal(/\bsheen\b/i.test(plannedRes.shots[0].charCaptions[1].caption), false, 'Baseline namesake Sheen must be stripped');
    assert.equal(plannedRes.shots[0].charCaptions[0].caption.includes('Oxford shirt'), true, 'Whitelist visual tag Oxford shirt must stay intact');
    assert.equal(plannedRes.shots[0].charCaptions[0].caption.includes('French braid'), true, 'Whitelist visual tag French braid must stay intact');
    assert.equal(plannedRes.shots[0].charCaptions[0].caption.includes('Victorian lace'), true, 'Whitelist visual tag Victorian lace must stay intact');
    assert.equal(plannedRes.shots[0].charCaptions[1].caption.includes('T-shirt'), true, 'Whitelist visual tag T-shirt must stay intact');
    assert.equal(plannedRes.shots[0].charCaptions[1].caption.includes('V-neck'), true, 'Whitelist visual tag V-neck must stay intact');
    assert.equal(plannedRes.shots[0].charCaptions[0].caption.includes('dark skin, tan'), true);
    assert.equal(plannedRes.shots[0].charCaptions[0].neg.includes('clothed'), false);
    assert.equal(plannedRes.shots[0].charCaptions[0].neg.includes('blush'), true);

    // 7) Styles tab renders thumb preview + zoom button + empty placeholder for custom style
    const sharedExtSettings = {};
    globalThis.SillyTavern = {
      getContext: () => ({
        chat: mockChat,
        characterId: 0,
        characters: [{ name: 'Grace', avatar: 'Grace.png' }],
        extensionSettings: sharedExtSettings,
        saveSettingsDebounced: () => {},
      }),
    };
    saveSettings({
      ...DEFAULT_SETTINGS,
      customStyles: [
        {
          id: 'custom_no_thumb',
          name: '纯手工画风',
          category: 'custom',
          badge: '自定义',
          engine: 'v45',
          model: 'nai-diffusion-4-5-full',
          pairedFallbackId: 'takaki-v45-gloss',
          description: '无缩略图自定义卡',
          prefixPrompt: 'year 2025',
          suffixPrompt: 'no text',
          negativePrompt: 'lowres',
          params: { steps: 28, scale: 5, cfgRescale: 0.2, sampler: 'k_euler_ancestral', scheduler: 'karras', variety: true },
        },
      ],
    });
    openWorkbenchDrawer('styles');
    const stylesHtml = sheetOverlay.querySelector('.lni-sheet-body').innerHTML;
    assert.equal(stylesHtml.includes('lni-style-thumb-img'), true);
    assert.equal(stylesHtml.includes('lni-style-zoom-btn'), true);
    assert.equal(stylesHtml.includes('data-lni-preview-style="takaki-v5-porcelain"'), true);
    assert.equal(stylesHtml.includes('lni-style-thumb-empty'), true);
    assert.equal(stylesHtml.includes('无参考图'), true);

    console.log('[15/15] v1.3.1 preset reasoning_effort DOM sync, max/tavern passthrough & anti-softening prompt rules...');
    // 1) Preset click syncs getSettings().llmReasoningEffort & mounted select DOM value
    saveSettings({
      ...DEFAULT_SETTINGS,
      activeDirectorPreset: '4c_high',
      llmReasoningEffort: 'high',
    });
    openWorkbenchDrawer('control');
    const controlBodyEl = sheetOverlay.querySelector('.lni-sheet-body');
    const mountedEffortSelect = new MockElement('select');
    mountedEffortSelect.setAttribute('data-lni-select', 'llmReasoningEffort');
    mountedEffortSelect.value = 'high';
    controlBodyEl.appendChild(mountedEffortSelect);

    const heliumBtn = controlBodyEl.querySelector('[data-lni-preset="helium_xhigh"]');
    assert.ok(heliumBtn, 'helium_xhigh preset button must exist in control tab');
    heliumBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().activeDirectorPreset, 'helium_xhigh');
    assert.equal(getSettings().llmReasoningEffort, 'xhigh');
    assert.equal(mountedEffortSelect.value, 'xhigh');

    const fourCBtn = controlBodyEl.querySelector('[data-lni-preset="4c_high"]');
    assert.ok(fourCBtn, '4c_high preset button must exist in control tab');
    fourCBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().llmReasoningEffort, 'high');
    assert.equal(mountedEffortSelect.value, 'high');

    const fourHBtn = controlBodyEl.querySelector('[data-lni-preset="4h_xhigh"]');
    assert.ok(fourHBtn, '4h_xhigh preset button must exist in control tab');
    fourHBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().activeDirectorPreset, '4h_xhigh');
    assert.equal(getSettings().llmReasoningEffort, 'xhigh');
    assert.equal(mountedEffortSelect.value, 'xhigh');

    // Endpoints tab includes max option next to xhigh (default recommended)
    openWorkbenchDrawer('endpoints');
    const endpointsHtml = sheetOverlay.querySelector('.lni-sheet-body').innerHTML;
    assert.equal(endpointsHtml.includes('<option value="max"'), true);
    assert.equal(endpointsHtml.includes('xhigh (默认推荐)'), true);
    assert.equal(sheetOverlay.querySelector('[data-lni-select="llmReasoningEffort"]').value, 'xhigh');

    // 2) hydrateSettings supports 'max' and falls back to 'xhigh' for unknown values
    assert.equal(hydrateSettings({ llmReasoningEffort: 'max' }).llmReasoningEffort, 'max');
    assert.equal(hydrateSettings({ llmReasoningEffort: 'ultra_invalid' }).llmReasoningEffort, 'xhigh');

    // 3) requestDirectorLlm in tavern mode sends reasoning_effort & direct mode fallback order for max/xhigh
    const tavernBodies = [];
    const mockTavernFetch = async (_url, opts) => {
      tavernBodies.push(JSON.parse(opts.body));
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ choices: [{ message: { content: '{"shots":[]}' } }] }),
      };
    };
    await requestDirectorLlm({
      messages: [{ role: 'user', content: 'test' }],
      settings: {
        ...DEFAULT_SETTINGS,
        llmMode: 'tavern',
        activeDirectorPreset: '4n_xhigh',
        llmReasoningEffort: 'xhigh',
      },
      fetchImpl: mockTavernFetch,
    });
    assert.equal(tavernBodies[0].reasoning_effort, 'xhigh');

    await requestDirectorLlm({
      messages: [{ role: 'user', content: 'test' }],
      settings: {
        ...DEFAULT_SETTINGS,
        llmMode: 'tavern',
        activeDirectorPreset: '4n_xhigh',
        llmReasoningEffort: 'max',
      },
      fetchImpl: mockTavernFetch,
    });
    assert.equal(tavernBodies[1].reasoning_effort, 'max');

    await requestDirectorLlm({
      messages: [{ role: 'user', content: 'test' }],
      settings: {
        ...DEFAULT_SETTINGS,
        llmMode: 'tavern',
        activeDirectorPreset: '4n_xhigh',
        llmReasoningEffort: 'none',
      },
      fetchImpl: mockTavernFetch,
    });
    assert.equal('reasoning_effort' in tavernBodies[2], false);

    const directMaxEfforts = [];
    await requestDirectorLlm({
      messages: [{ role: 'user', content: 'test' }],
      settings: {
        ...DEFAULT_SETTINGS,
        llmMode: 'direct',
        llmBaseUrl: 'https://your-llm-endpoint.example/v1',
        llmApiKey: 'test_key',
        activeDirectorPreset: '4n_xhigh',
        llmReasoningEffort: 'max',
      },
      fetchImpl: async (_url, opts) => {
        const body = JSON.parse(opts.body);
        directMaxEfforts.push(body.reasoning_effort ?? null);
        if (directMaxEfforts.length < 4) {
          return { ok: false, status: 400, text: async () => 'unsupported reasoning_effort' };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () => JSON.stringify({ choices: [{ message: { content: '{"shots":[]}' } }] }),
        };
      },
    });
    assert.deepEqual(directMaxEfforts, ['max', 'xhigh', 'high', null]);

    const directXhighEfforts = [];
    await requestDirectorLlm({
      messages: [{ role: 'user', content: 'test' }],
      settings: {
        ...DEFAULT_SETTINGS,
        llmMode: 'direct',
        llmBaseUrl: 'https://your-llm-endpoint.example/v1',
        llmApiKey: 'test_key',
        activeDirectorPreset: '4n_xhigh',
        llmReasoningEffort: 'xhigh',
      },
      fetchImpl: async (_url, opts) => {
        const body = JSON.parse(opts.body);
        directXhighEfforts.push(body.reasoning_effort ?? null);
        if (directXhighEfforts.length < 3) {
          return { ok: false, status: 400, text: async () => 'unsupported reasoning_effort' };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () => JSON.stringify({ choices: [{ message: { content: '{"shots":[]}' } }] }),
        };
      },
    });
    assert.deepEqual(directXhighEfforts, ['xhigh', 'high', null]);

    // 4) buildDirectorMessages across all 3 promptAssemblyModes includes anti-softening rules & zero exclamation marks
    for (const mode of ['v4_multi_char', 'agy_five_slot', 'classic']) {
      for (const purify of [false, true]) {
        const msgs = buildDirectorMessages({
          indexedText: '[P1] 卧室台灯昏黄，两人在床榻上贴身厮磨。',
          paragraphCount: 1,
          shotCount: 1,
          promptAssemblyMode: mode,
          purifyStylePollutants: purify,
        });
        const fullText = msgs.map((m) => m.content).join('\n');
        assert.equal(fullText.includes('intimacy'), true, `${mode} must include anti-softening intimacy rule`);
        assert.equal(fullText.includes('忠实还原段落真实尺度'), true, `${mode} must include faithful explicit scale rule`);
        assert.equal(fullText.includes('!'), false, `${mode} prompt must not contain ASCII exclamation mark`);
        assert.equal(fullText.includes('\uff01'), false, `${mode} prompt must not contain full-width exclamation mark`);
      }
    }

    console.log('[16/16] v1.4.0 sanitizeNaiWeightColons, PNG extraction sanitizer & lazy 1837 external string vault...');
    // 1) sanitizeNaiWeightColons fixes numeric-tail :: while preserving negative opening weights
    const dirtyWeightStr =
      '2::artist:bm94199::, 1.5::artist:pigeon666::, 1.4::artist:ldz-626::, 0.8::artist:toi8::, 1.2::year 2025::, 0.22::artist:dang0_23::, -3::artist collaboration::, -4::bad quality::, -0.5::flat_color::';
    const cleanedWeightStr = sanitizeNaiWeightColons(dirtyWeightStr);
    assert.equal(cleanedWeightStr.includes('2::artist:bm94199 ::'), true);
    assert.equal(cleanedWeightStr.includes('1.5::artist:pigeon666 ::'), true);
    assert.equal(cleanedWeightStr.includes('1.4::artist:ldz-626 ::'), true);
    assert.equal(cleanedWeightStr.includes('0.8::artist:toi8 ::'), true);
    assert.equal(cleanedWeightStr.includes('1.2::year 2025 ::'), true);
    assert.equal(cleanedWeightStr.includes('0.22::artist:dang0_23 ::'), true);
    assert.equal(cleanedWeightStr.includes(', -3::artist collaboration::'), true, 'Must keep comma negative weight');
    assert.equal(cleanedWeightStr.includes(', -4::bad quality::'), true, 'Must keep negative weight -4::');
    assert.equal(cleanedWeightStr.includes(', -0.5::flat_color::'), true, 'Must keep decimal negative weight');
    assert.equal(sanitizeNaiWeightColons('-4::artist collaboration::'), '-4::artist collaboration::');
    assert.equal(sanitizeNaiWeightColons(cleanedWeightStr), cleanedWeightStr, 'Must be idempotent');

    // assembleNaiPrompts applies sanitizer automatically
    const assembledSanitized = assembleNaiPrompts({
      effectiveStyle: {
        ...v45Style,
        prefixPrompt: '2::artist:bm94199::, 1.5::artist:pigeon666::, -3::artist collaboration::',
        negativePrompt: '1.2::artist:toi8::, -1::simple face::',
      },
      scenePrompt: '1girl, 1.2::year 2025::',
      settings: { ...DEFAULT_SETTINGS, promptAssemblyMode: 'classic', enhanceCharacterAndPurify: false },
    });
    assert.equal(assembledSanitized.fullPrompt.includes('artist:bm94199 ::'), true);
    assert.equal(assembledSanitized.fullPrompt.includes('artist:pigeon666 ::'), true);
    assert.equal(assembledSanitized.fullPrompt.includes('year 2025 ::'), true);
    assert.equal(assembledSanitized.fullPrompt.includes('-3::artist collaboration::'), true);
    assert.equal(assembledSanitized.fullUc.includes('artist:toi8 ::'), true);
    assert.equal(assembledSanitized.fullUc.includes('-1::simple face::'), true);

    // extractStyleCardFromNaiPng also sanitizes numeric-tail :: in prefix / suffix / uc
    const dirtyPngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const dirtyIhdr = Buffer.alloc(13);
    dirtyIhdr.writeUInt32BE(832, 0);
    dirtyIhdr.writeUInt32BE(1216, 4);
    dirtyIhdr[8] = 8;
    dirtyIhdr[9] = 6;
    const dirtyComment = JSON.stringify({
      prompt: '2::artist:bm94199::, 1.4::artist:ldz-626::, -3::artist collaboration::, 1.2::year 2025::, 1girl, silver hair, no text',
      uc: '1.5::artist:pigeon666::, -2::lowres::',
      steps: 28,
      scale: 6.0,
    });
    const dirtyPngBuf = Buffer.concat([
      dirtyPngSig,
      makePngChunk('IHDR', dirtyIhdr),
      makePngChunk('tEXt', Buffer.concat([Buffer.from('Comment\0', 'latin1'), Buffer.from(dirtyComment, 'utf8')])),
      makePngChunk('tEXt', Buffer.concat([Buffer.from('Source\0', 'latin1'), Buffer.from('NovelAI Diffusion V4.5', 'latin1')])),
      makePngChunk('IEND', Buffer.alloc(0)),
    ]);
    const dirtyExtracted = await extractStyleCardFromNaiPng(
      dirtyPngBuf.buffer.slice(dirtyPngBuf.byteOffset, dirtyPngBuf.byteOffset + dirtyPngBuf.byteLength),
      'dirty_colons.png'
    );
    assert.equal(dirtyExtracted.prefixPrompt.includes('artist:bm94199 ::'), true);
    assert.equal(dirtyExtracted.prefixPrompt.includes('artist:ldz-626 ::'), true);
    assert.equal(dirtyExtracted.prefixPrompt.includes('year 2025 ::'), true);
    assert.equal(dirtyExtracted.prefixPrompt.includes('-3::artist collaboration::'), true);
    assert.equal(dirtyExtracted.negativePrompt.includes('artist:pigeon666 ::'), true);
    assert.equal(dirtyExtracted.negativePrompt.includes('-2::lowres::'), true);

    // 2) External String Vault: strictly lazy-loaded (not loaded on drawer open), filters & card conversion
    resetExternalVaultCacheForTest();
    assert.equal(getExternalVaultStateForTest().loaded, false, 'Vault must NOT be preloaded on startup');
    openWorkbenchDrawer('styles');
    assert.equal(getExternalVaultStateForTest().loaded, false, 'Vault must NOT load until user clicks button');
    const stylesFirstScreenHtml = sheetOverlay.querySelector('.lni-sheet-body').innerHTML;
    assert.equal(stylesFirstScreenHtml.includes('id="lni-open-ext-vault-btn"'), true);
    assert.equal(stylesFirstScreenHtml.includes('内置外接串站库 (1837)'), true);

    const vaultFileRaw = fs.readFileSync(path.join(ROOT_DIR, 'src/data/external_string_vault.json'), 'utf8');
    const loadedVault = await loadExternalStringVault(async () => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(vaultFileRaw),
    }));
    assert.equal(loadedVault.total, 1837);
    assert.equal(loadedVault.items.length, 1837);
    assert.equal(getExternalVaultStateForTest().loaded, true);

    const v5Only = filterExternalVaultItems(loadedVault, { engine: 'v5' });
    const v45Only = filterExternalVaultItems(loadedVault, { engine: 'v45' });
    assert.equal(v5Only.length + v45Only.length, 1837);
    const terasuHits = filterExternalVaultItems(loadedVault, { query: 'terasu' });
    assert.ok(terasuHits.length > 0, 'Searching terasu should match external vault entries');
    const qtcHits = filterExternalVaultItems(loadedVault, { source: 'qtc_comm' });
    assert.ok(qtcHits.length > 0 && qtcHits.every((x) => x.src === 'qtc_comm'));

    const convertedCard = buildStyleCardFromExternalItem(terasuHits[0], loadedVault);
    assert.equal(convertedCard.category, 'custom');
    assert.equal(convertedCard.suffixPrompt, 'very aesthetic, masterpiece, no text');
    assert.equal(convertedCard.pairedFallbackId, 'takaki-v45-gloss');
    assert.ok(convertedCard.negativePrompt.length > 0);
    assert.equal(convertedCard.description.includes('\uff01'), false);
    assert.equal(convertedCard.description.includes('!'), false);
    console.log('[17/17] v1.5.0 54/54 style previews (480x702), multi-filter search, remoteUrl fallback & bidirectional linkage...');
    // 1) 54/54 built-in style preview full coverage & WebP dimension verification
    function readWebpDimensions(buf) {
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
      assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
      const chunk = buf.subarray(12, 16).toString('ascii');
      if (chunk === 'VP8X') {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === 'VP8 ') {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        return { width: w, height: h };
      }
      if (chunk === 'VP8L') {
        const bits = buf.readUInt32LE(21);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        return { width: w, height: h };
      }
      throw new Error(`Unsupported WebP chunk: ${chunk}`);
    }

    assert.equal(BUILTIN_STYLES.length, 71);
    assert.equal(BUNDLED_PREVIEW_STYLE_IDS.size, 71, 'All 71 built-in styles must have bundled previews');
    for (const s of BUILTIN_STYLES) {
      assert.equal(BUNDLED_PREVIEW_STYLE_IDS.has(s.id), true, `Missing style in BUNDLED_PREVIEW_STYLE_IDS: ${s.id}`);
      const wp = path.join(ROOT_DIR, 'assets', 'style-previews', `${s.id}.webp`);
      assert.equal(fs.existsSync(wp), true, `Missing preview WebP on disk: ${s.id}.webp`);
      const buf = fs.readFileSync(wp);
      assert.ok(buf.length > 5000, `WebP preview <= 5000 bytes for ${s.id}`);
      const dims = readWebpDimensions(buf);
      if (s.category === 'doujin_masters') {
        assert.equal(dims.width, 240, `Doujin master preview width must be 240 for ${s.id}, got ${dims.width}`);
      } else {
        assert.deepEqual(dims, { width: 480, height: 702 }, `WebP preview dimensions mismatch for ${s.id}`);
      }
    }

    // 2) Multi-dimensional filtering: keyword, theme (T1-T3), model normalization, styleId linkage
    assert.equal(normalizeAgyModelKey('4ch'), '4c');
    assert.equal(normalizeAgyModelKey('4c'), '4c');
    assert.equal(normalizeAgyModelKey('helium'), '4he');
    assert.equal(normalizeAgyModelKey('4he'), '4he');

    const t1Hits = filterAgyCatalog({ group: 'fetish_366', theme: 'T1' });
    const t2Hits = filterAgyCatalog({ group: 'fetish_366', theme: 'T2' });
    const t3Hits = filterAgyCatalog({ group: 'fetish_366', theme: 'T3' });
    assert.ok(t1Hits.length > 0 && t2Hits.length > 0 && t3Hits.length > 0);
    assert.equal(t1Hits.length + t2Hits.length + t3Hits.length, 366, 'T1+T2+T3 must cover all 366 fetish items');

    const model4cHits = filterAgyCatalog({ model: '4c' });
    assert.ok(model4cHits.some((x) => x.suite === 'fetish_366' && x.modelKey === '4c'));
    assert.ok(model4cHits.some((x) => x.suite === 'bench_4m' && x.modelKey === '4ch'), '4c model filter must match legacy 4ch');

    const modelHeHits = filterAgyCatalog({ model: '4he' });
    assert.ok(modelHeHits.some((x) => x.suite === 'zero_240' && x.modelKey === '4he'));
    assert.ok(modelHeHits.some((x) => x.suite === 'bench_4m' && x.modelKey === 'helium'), '4he model filter must match legacy helium');

    const st01Hits = filterAgyCatalog({ styleId: 'st01-lucifer4-v45-skin2d' });
    assert.ok(st01Hits.some((x) => x.suite === 'zero_240'), 'ST01 filter must include zero_240');
    assert.ok(st01Hits.some((x) => x.suite === 'fetish_366'), 'ST01 filter must include fetish_366');

    const kwCnHits = filterAgyCatalog({ query: '艾露 ST01' });
    assert.ok(kwCnHits.length >= 3, 'Multi-term search 艾露 ST01 must match');
    const kwEnHits = filterAgyCatalog({ query: 'latex' });
    assert.ok(kwEnHits.length > 0, 'English prompt keyword search must match');

    // 3) Dual-channel remoteUrl fallback for sigea_vault_646
    const sigeaSample = getLoadedAgyTrialsCatalog().find((x) => x.suite === 'sigea_vault_646');
    const fetishSample = getLoadedAgyTrialsCatalog().find((x) => x.suite === 'fetish_366');
    assert.ok(sigeaSample && resolveAgyTrialRemoteUrl(sigeaSample).startsWith('https://cnakria.github.io/sigea-media-vault/'));

    const unsyncedRemoteState = resolveGalleryCardImageState(sigeaSample, {
      probeOk: true,
      syncedSet: new Set(),
    });
    assert.equal(unsyncedRemoteState.showPlaceholder, false, 'Item with remoteUrl must fall back instead of showing placeholder');
    assert.equal(unsyncedRemoteState.imgSrc, sigeaSample.remoteUrl);
    assert.equal(unsyncedRemoteState.usingRemote, true);

    const syncedRemoteState = resolveGalleryCardImageState(sigeaSample, {
      probeOk: true,
      syncedSet: new Set([sigeaSample.filename]),
    });
    assert.equal(syncedRemoteState.showPlaceholder, false);
    assert.equal(syncedRemoteState.imgSrc, `/user/images/luker_agy_trials/${sigeaSample.filename}`);
    assert.equal(syncedRemoteState.fallbackUrl, sigeaSample.remoteUrl);

    const unprobedRemoteState = resolveGalleryCardImageState(sigeaSample, {
      probeOk: false,
      syncedSet: new Set(),
    });
    assert.equal(unprobedRemoteState.imgSrc, `/user/images/luker_agy_trials/${sigeaSample.filename}`);
    assert.equal(unprobedRemoteState.fallbackUrl, sigeaSample.remoteUrl);

    const unsyncedLocalOnlyState = resolveGalleryCardImageState(fetishSample, {
      probeOk: true,
      syncedSet: new Set(),
    });
    assert.equal(unsyncedLocalOnlyState.showPlaceholder, true, 'Unsynced item without remoteUrl must show placeholder');

    // 4) Bidirectional Style Workshop <-> Gallery linkage & Inspector style apply
    assert.equal(STYLE_IDS_WITH_TRIALS.size, 40);
    openWorkbenchDrawer('styles');
    const stylesHtmlV15 = sheetOverlay.querySelector('.lni-sheet-body').innerHTML;
    assert.equal(stylesHtmlV15.includes('data-lni-style-trials="st01-lucifer4-v45-skin2d"'), true);
    assert.equal(stylesHtmlV15.includes('data-lni-style-trials="takaki-v5-porcelain"'), true);
    assert.equal(stylesHtmlV15.includes('data-lni-style-trials="custom_no_thumb"'), false);

    resetGalleryStateForTest();
    let styleChangedId = '';
    const inspectorToasts = [];
    initGalleryDrawer({
      onStyleChanged: (style) => {
        styleChangedId = style?.id || '';
      },
      onToast: (msg) => {
        inspectorToasts.push(msg);
      },
    });
    openGalleryDrawer({ source: 'agy', styleId: 'st01-lucifer4-v45-skin2d', styleLabel: 'ST01' });
    const gState = getGalleryStateForTest();
    assert.equal(gState.activeSource, 'agy');
    assert.equal(gState.agyStyleFilterId, 'st01-lucifer4-v45-skin2d');

    const st34Item = getLoadedAgyTrialsCatalog().find((x) => x.styleId === 'st34-terasu-latex-mirror-v45');
    assert.ok(st34Item, 'Vault must contain st34-terasu-latex-mirror-v45 trial item');
    openPromptInspector(st34Item);
    const piSheetHtml =
      mockDoc.getElementById('lni-prompt-inspector-overlay')?.querySelector('.lni-bottom-sheet')?.innerHTML || '';
    assert.equal(piSheetHtml.includes('id="lni-pi-apply-style"'), true, 'Prompt inspector must render 套用此画风 button for matched style');
    assert.equal(piSheetHtml.includes('套用此画风'), true);
    const appliedStyle = applyStyleFromInspector(st34Item.styleId);
    assert.equal(appliedStyle?.id, 'st34-terasu-latex-mirror-v45');
    assert.equal(getSettings().activeStyleId, 'st34-terasu-latex-mirror-v45');
    assert.equal(styleChangedId, 'st34-terasu-latex-mirror-v45');
    assert.equal(inspectorToasts[0]?.includes('已切换画风为'), true);
    assert.equal(inspectorToasts[0]?.includes('!') || inspectorToasts[0]?.includes('\uff01'), false);

    // 5) 394px narrow-screen polish assertions: theme-first strip, compact style chip & deduped style badge
    const fetishPillsHtml = renderAgyPillsHtml('fetish_366');
    const subStrip = fetishPillsHtml.split('data-gal-strip="agy-sub"')[1] || '';
    const themeIdx = subStrip.indexOf('data-gal-agy-theme="all"');
    const engineIdx = subStrip.indexOf('data-gal-agy-engine="all"');
    assert.ok(themeIdx > 0 && engineIdx > 0 && themeIdx < engineIdx, 'fetish_366 themes must appear before engine/model pills');
    assert.equal(subStrip.includes('T1 胶衣绿帽'), true);
    assert.equal(subStrip.includes('T2 皮裤足交'), true);
    assert.equal(subStrip.includes('T3 胶套舔菊'), true);

    assert.equal(
      formatStyleFilterChipLabel('[ST34] 全网名串 · Terasu 液态镜面黑胶高反光'),
      'ST34 · Terasu 液态镜面黑胶高反光'
    );
    assert.equal(
      formatStyleFilterChipLabel('[ST01] 类脑路西法4号 · 清透肤质二次元'),
      'ST01 · 清透肤质二次元'
    );
    assert.equal(
      formatStyleFilterChipLabel('智库精选 · V5 清透丝滑插画 (Ask × Entei)'),
      'V5 清透丝滑插画 (Ask × Entei)'
    );

    assert.equal(formatStyleBadgeForDisplay('类脑精选 · V4.5', 'v45'), '类脑精选');
    assert.equal(formatStyleBadgeForDisplay('V4.5 · 0耗电', 'v45'), '0耗电');
    assert.equal(formatStyleBadgeForDisplay('盲测主力 V5', 'v5'), '盲测主力');
    assert.equal(formatStyleBadgeForDisplay('V5', 'v5'), '');
    assert.equal(formatStyleBadgeForDisplay('SF-Z04', 'v5'), 'SF-Z04');
    assert.equal(stylesHtmlV15.includes('类脑精选 · V4.5'), false, 'Rendered style card must not duplicate V4.5 in mini badge');
    assert.equal(stylesHtmlV15.includes('<span class="lni-mini-badge">类脑精选</span>'), true);

    console.log('[18/18] v1.6.0 fullscreen workbench, 1/2/3 cols, favorites, seeded shuffle, carousel viewer & zero-exclamation...');
    // 1) workbenchFullscreen, galleryColumns, galleryFavorites defaults & hydrateSettings validation
    assert.equal(DEFAULT_SETTINGS.workbenchFullscreen, false);
    assert.equal(DEFAULT_SETTINGS.galleryColumns, 2);
    assert.deepEqual(DEFAULT_SETTINGS.galleryFavorites, []);

    const bigFavInput = Array.from({ length: 2050 }, (_, i) => `fav_${i}`);
    bigFavInput.push('fav_0', '', '   ', 123, null);
    const hydratedV16 = hydrateSettings({
      workbenchFullscreen: 1,
      galleryColumns: 99,
      galleryFavorites: bigFavInput,
    });
    assert.equal(hydratedV16.workbenchFullscreen, true);
    assert.equal(hydratedV16.galleryColumns, 3, 'galleryColumns must clamp upper bound to 3');
    assert.equal(hydratedV16.galleryFavorites.length, 2000, 'galleryFavorites must cap at 2000 unique non-empty strings');
    assert.equal(hydratedV16.galleryFavorites[0], 'fav_0');
    assert.equal(hydrateSettings({ galleryColumns: 0 }).galleryColumns, 1, 'galleryColumns must clamp lower bound to 1');
    assert.equal(hydrateSettings({ galleryColumns: 'bad', galleryFavorites: 'bad' }).galleryColumns, 2);
    assert.deepEqual(hydrateSettings({ galleryFavorites: 'bad' }).galleryFavorites, []);

    // Workbench fullscreen button click toggles class & persists setting
    saveSettings({ ...DEFAULT_SETTINGS, workbenchFullscreen: false });
    openWorkbenchDrawer('control');
    const wbSheet = sheetOverlay.querySelector('.lni-bottom-sheet');
    const wbFsBtn = sheetOverlay.querySelector('#lni-sheet-fullscreen-btn');
    assert.ok(wbFsBtn, 'Workbench fullscreen toggle button must exist');
    assert.equal(wbSheet.classList.contains('is-fullscreen'), false);
    wbFsBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().workbenchFullscreen, true);
    assert.equal(wbSheet.classList.contains('is-fullscreen'), true);
    wbFsBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().workbenchFullscreen, false);
    assert.equal(wbSheet.classList.contains('is-fullscreen'), false);
    syncWorkbenchFullscreenState(getSettings());

    // 2) Gallery 1/2/3 cols rendering class, favorites add/remove & group='favorites', seeded shuffle & compact topbar
    resetGalleryStateForTest();
    saveSettings({ ...DEFAULT_SETTINGS, galleryColumns: 2, galleryFavorites: [] });
    const allVaultItems = getLoadedAgyTrialsCatalog();
    assert.equal(allVaultItems.length, 1672);
    const favItemA = allVaultItems[0];
    const favItemB = allVaultItems[1];
    assert.equal(isGalleryFavorited(favItemA.id), false);
    const favAddRes = toggleGalleryFavorite(favItemA.id);
    assert.equal(favAddRes.favorited, true);
    assert.equal(isGalleryFavorited(favItemA.id), true);
    toggleGalleryFavorite(favItemB.id);
    const favFiltered = filterAgyCatalog({ group: 'favorites' });
    assert.equal(favFiltered.length, 2);
    assert.equal(favFiltered.some((x) => x.id === favItemA.id), true);
    assert.equal(favFiltered.some((x) => x.id === favItemB.id), true);
    const favRemRes = toggleGalleryFavorite(favItemA.id);
    assert.equal(favRemRes.favorited, false);
    assert.equal(filterAgyCatalog({ group: 'favorites' }).length, 1);

    // Deterministic seeded shuffle: identical seed yields identical order, zero dupes, exact set preservation
    const sample100 = allVaultItems.slice(0, 100);
    const shufA = shuffleWithSeed(sample100, 20261228);
    const shufB = shuffleWithSeed(sample100, 20261228);
    const shufC = shuffleWithSeed(sample100, 999999);
    assert.equal(shufA.length, 100);
    assert.deepEqual(
      shufA.map((x) => x.id),
      shufB.map((x) => x.id),
      'Same shuffle seed must yield deterministic identical order'
    );
    assert.notDeepEqual(
      shufA.map((x) => x.id),
      sample100.map((x) => x.id),
      'Shuffle must actually reorder items'
    );
    assert.notDeepEqual(
      shufA.map((x) => x.id),
      shufC.map((x) => x.id),
      'Different seeds must yield distinct orders'
    );
    assert.equal(new Set(shufA.map((x) => x.id)).size, 100, 'Shuffle must never duplicate or drop entries');

    // Open gallery in agy mode, check compact topbar & 2 -> 1 -> 3 -> 2 column toggle classes
    openGalleryDrawer({ source: 'agy' });
    const galOverlay = mockDoc.getElementById('lni-gallery-overlay');
    const galBody = galOverlay.querySelector('#lni-gallery-body');
    const galColsBtn = galOverlay.querySelector('#lni-gal-cols-btn');
    const galShuffleBtn = galOverlay.querySelector('#lni-gal-shuffle-btn');
    const galSourceChat = galOverlay.querySelector('[data-gal-source="chat"]');
    const galSourceAgy = galOverlay.querySelector('[data-gal-source="agy"]');
    assert.equal(galSourceChat.textContent, '本局');
    assert.equal(galSourceAgy.textContent, '画集');
    assert.equal(galBody.innerHTML.includes('is-cols-2'), true, 'Default gallery grid must render is-cols-2');

    galColsBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().galleryColumns, 1);
    assert.equal(galBody.innerHTML.includes('is-cols-1'), true, '1-col mode must render is-cols-1');
    assert.equal(galBody.innerHTML.includes('data-agy-apply-style='), true, '1-col card must expose quick style apply');

    galColsBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().galleryColumns, 3);
    assert.equal(galBody.innerHTML.includes('is-cols-3'), true, '3-col mode must render is-cols-3');
    assert.equal(galBody.innerHTML.includes('lni-gal-fav-float'), true, '3-col mode must render floating heart button');

    galColsBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getSettings().galleryColumns, 2);

    // Shuffle button toggle updates state
    assert.equal(getGalleryStateForTest().agyShuffleSeed, 0);
    galShuffleBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.ok(getGalleryStateForTest().agyShuffleSeed > 0, 'Clicking shuffle must activate positive seed');
    galShuffleBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getGalleryStateForTest().agyShuffleSeed, 0, 'Second click must turn shuffle off');

    // Compact topbar segmented switch between 本局 & 画集
    galSourceChat.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getGalleryStateForTest().activeSource, 'chat');
    galSourceAgy.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    assert.equal(getGalleryStateForTest().activeSource, 'agy');
    syncFavoriteStateInGalleryDom(favItemB.id, true);

    // 3) Full-screen carousel floating_viewer: playlist wraparound, HUD tap toggle (no accidental close), slideshow cleanup & callbacks
    let inspectedPromptItem = null;
    const viewerItems = [favItemA, favItemB, allVaultItems[2]].map((it) => ({
      src: `/user/images/luker_agy_trials/${it.filename}`,
      fallbackSrc: it.remoteUrl || '',
      title: it.titleZh,
      subtitle: `${it.theme || ''} · ${it.styleCode || ''}`,
      filename: it.filename,
      favKey: it.id,
      rawAgyItem: it,
    }));
    openFloatingViewer({
      items: viewerItems,
      startIndex: 0,
      isFavorited: (it) => isGalleryFavorited(it.favKey),
      onToggleFav: (it) => toggleGalleryFavorite(it.favKey),
      onInspectPrompt: (it) => {
        inspectedPromptItem = it.rawAgyItem;
        openPromptInspector(it.rawAgyItem);
      },
    });
    let fvState = getFloatingViewerStateForTest();
    assert.equal(fvState.isOpen, true);
    assert.equal(fvState.total, 3);
    assert.equal(fvState.currentIndex, 0);
    assert.equal(fvState.hudHidden, false);

    // Wraparound backward: 0 -> 2, forward: 2 -> 0 -> 1
    assert.equal(stepFloatingViewerForTest(-1), 2);
    assert.equal(stepFloatingViewerForTest(1), 0);
    assert.equal(stepFloatingViewerForTest(1), 1);

    // Single tap toggles HUD hidden without ever closing viewer
    const fvBackdrop = mockDoc.getElementById('lni-floating-backdrop');
    assert.equal(toggleFloatingViewerHudForTest(), true);
    assert.equal(fvBackdrop.classList.contains('is-hud-hidden'), true);
    assert.equal(getFloatingViewerStateForTest().isOpen, true, 'HUD toggle must never close viewer');
    assert.equal(toggleFloatingViewerHudForTest(), false);
    assert.equal(fvBackdrop.classList.contains('is-hud-hidden'), false);

    // Real single pointer tap on backdrop/stage must NOT close viewer after 250ms, only toggle HUD
    fvBackdrop.dispatchEvent({
      type: 'pointerdown',
      pointerId: 1,
      clientX: 180,
      clientY: 320,
      target: mockDoc.getElementById('lni-floating-stage'),
      preventDefault() {},
    });
    fvBackdrop.dispatchEvent({
      type: 'pointerup',
      pointerId: 1,
      clientX: 181,
      clientY: 321,
      target: mockDoc.getElementById('lni-floating-stage'),
      preventDefault() {},
    });
    await new Promise((r) => setTimeout(r, 260));
    assert.equal(getFloatingViewerStateForTest().isOpen, true, 'Single tap on viewer must NEVER close viewer');
    assert.equal(getFloatingViewerStateForTest().hudHidden, true, 'Single tap must toggle HUD hidden');

    // Fav & prompt callbacks inside viewer
    const preFav = isGalleryFavorited(viewerItems[1].favKey);
    triggerFloatingViewerFavForTest();
    assert.equal(isGalleryFavorited(viewerItems[1].favKey), !preFav, 'Viewer fav button must toggle persisted favorite');
    assert.equal(triggerFloatingViewerPromptForTest(), true);
    assert.equal(inspectedPromptItem?.id, viewerItems[1].rawAgyItem.id);

    // Slideshow state machine: 0 -> 4000 -> 7000 -> 0, and closeFloatingViewer clears timer cleanly
    assert.equal(toggleFloatingViewerSlideshowForTest(), 4000);
    assert.equal(getFloatingViewerStateForTest().slideshowTimerActive, true);
    assert.equal(toggleFloatingViewerSlideshowForTest(), 7000);
    assert.equal(getFloatingViewerStateForTest().slideshowTimerActive, true);
    assert.equal(toggleFloatingViewerSlideshowForTest(), 0);
    assert.equal(getFloatingViewerStateForTest().slideshowTimerActive, false);
    assert.equal(toggleFloatingViewerSlideshowForTest(), 4000);
    closeFloatingViewer();
    fvState = getFloatingViewerStateForTest();
    assert.equal(fvState.isOpen, false);
    assert.equal(fvState.slideshowIntervalMs, 0);
    assert.equal(fvState.slideshowTimerActive, false, 'closeFloatingViewer must stop slideshow timer completely');

    // Legacy single-string signature compatibility
    openFloatingViewer('/user/images/Grace/sample.png', '单图兼容');
    assert.equal(getFloatingViewerStateForTest().isOpen, true);
    assert.equal(getFloatingViewerStateForTest().total, 1);
    closeFloatingViewer();

    // 4) Z-index hierarchy, box-sizing & inline slideshow badge CSS, info toast dedup, floor playlist & zero exclamation marks
    const latestCss = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
    assert.equal(latestCss.includes('z-index: 2147483200;'), true, 'Floating viewer must sit at z-index 2147483200');
    assert.equal(latestCss.includes('z-index: 2147483400;'), true, 'Prompt inspector must sit above floating viewer at 2147483400');
    assert.equal(latestCss.includes('#lni-floating-close'), false, 'Legacy #lni-floating-close must stay absent');
    assert.equal(latestCss.includes('rgba(5, 5, 8, 0.988)'), true, 'Viewer darkroom backdrop must be 0.988 opaque');
    assert.equal(latestCss.includes('bottom: calc(76px + env(safe-area-inset-bottom, 0px));'), true, 'Toast root must sit above thumb dock');
    assert.equal(latestCss.includes('.lni-fv-dock-btn.is-play-btn.is-active'), true, 'Active slideshow button must expand inline');

    // Info toast deduplication
    showToast('第一条提示', 'info', 40);
    showToast('第二条提示', 'info', 40);
    const toastRoot = mockDoc.getElementById('lni-toast-root');
    const infoToasts = toastRoot.querySelectorAll('.lni-toast').filter((el) => el.classList.contains('is-info'));
    assert.equal(infoToasts.length, 1, 'Consecutive info toasts must replace previous info toast instead of stacking');
    assert.equal(infoToasts[0].textContent, '第二条提示');

    // Floor multi-shot viewer playlist links shots with chat favKey & subtitle
    const floorPlaylist = buildFloorViewerPlaylist(1, globalThis.SillyTavern.getContext());
    assert.equal(floorPlaylist.length, 1);
    assert.equal(floorPlaylist[0].favKey, 'chat:lni_f1_s0_1_1001.png');
    assert.equal(floorPlaylist[0].subtitle, '#1 楼 · V5');

    for (const rel of [
      'index.js',
      'src/floating_viewer.js',
      'src/gallery_drawer.js',
      'src/ui_drawer.js',
      'src/config.js',
      'src/floor_renderer.js',
      'src/director.js',
      'src/nai_client.js',
      'src/top_bar_button.js',
      'src/thumb_cache.js',
      'src/top_status_bus.js',
    ]) {
      const txt = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      const cnExclHits = txt.match(/(['"`])[^'"`\n]*[\u4e00-\u9fff][^'"`\n]*[!\uff01][^'"`\n]*\1/g) || [];
      assert.equal(cnExclHits.length, 0, `Forbidden exclamation mark in UI copy of ${rel}: ${cnExclHits.join(', ')}`);
    }

    // =========================================================================
    // v1.7.0 COMPREHENSIVE TEST SUITES [19/25] .. [25/25]
    // =========================================================================

    console.log('[19/25] v1.7.0 #0 floor / first_message anti-misfire & opt-in autoTriggerFirstMes...');
    resetFreshGeneratedMesIdsForTest();
    const firstMesChat = [
      { is_user: false, name: 'Grace', swipe_id: 0, mes: '开场白第一段，微风拂过长廊。' },
      { is_user: true, mes: '你好。' },
      { is_user: false, name: 'Grace', swipe_id: 0, mes: '第二楼正文，她抬头望来。' },
    ];
    const sharedV17ExtSettings = {};
    globalThis.SillyTavern = {
      getContext: () => ({
        chat: firstMesChat,
        characterId: 0,
        characters: [{ name: 'Grace', avatar: 'Grace.png' }],
        extensionSettings: sharedV17ExtSettings,
        saveSettingsDebounced: () => {},
        saveChatDebounced: () => {},
      }),
    };
    saveSettings({ ...DEFAULT_SETTINGS, enabled: true, autoTrigger: true, autoTriggerFirstMes: false });
    assert.equal(DEFAULT_SETTINGS.autoTriggerFirstMes, false);

    const triggeredFloors = [];
    const mockGenTrigger = async (id) => {
      triggeredFloors.push(id);
    };
    handleMessageReceived(0, 'first_message');
    handleCharacterMessageRendered(0, 'first_message', { generateFn: mockGenTrigger });
    handleMessageReceived(0, '');
    handleCharacterMessageRendered(0, '', { generateFn: mockGenTrigger });
    assert.deepEqual(triggeredFloors, [], '#0 floor & first_message must NEVER auto-trigger when autoTriggerFirstMes is false');

    // Normal #2 floor triggers as expected
    handleMessageReceived(2, 'normal');
    handleCharacterMessageRendered(2, 'normal', { generateFn: mockGenTrigger });
    assert.deepEqual(triggeredFloors, [2]);

    // When autoTriggerFirstMes is explicitly enabled, #0 triggers cleanly
    saveSettings({ ...getSettings(), autoTriggerFirstMes: true });
    handleMessageReceived(0, 'first_message');
    handleCharacterMessageRendered(0, 'first_message', { generateFn: mockGenTrigger });
    assert.deepEqual(triggeredFloors, [2, 0]);

    console.log('[20/25] v1.7.0 1..8 shots, auto word-count mode, dual-wave split, AbortController stop, append & carousel...');
    assert.equal(hydrateSettings({ imagesPerFloor: 8 }).imagesPerFloor, 8);
    assert.equal(hydrateSettings({ imagesPerFloor: 15 }).imagesPerFloor, 8);
    assert.equal(hydrateSettings({ imagesPerFloorMode: 'auto', autoMaxImagesPerFloor: 7 }).imagesPerFloorMode, 'auto');
    assert.equal(hydrateSettings({ imagesPerFloorMode: 'auto', autoMaxImagesPerFloor: 7 }).autoMaxImagesPerFloor, 7);

    // resolveEffectiveShotCount auto mode: ~550 chars/shot capped by paragraphCount & autoMaxImagesPerFloor
    assert.equal(resolveEffectiveShotCount('甲'.repeat(400), 5, { imagesPerFloorMode: 'auto', autoMaxImagesPerFloor: 6 }), 1);
    assert.equal(resolveEffectiveShotCount('甲'.repeat(1650), 5, { imagesPerFloorMode: 'auto', autoMaxImagesPerFloor: 6 }), 3);
    assert.equal(resolveEffectiveShotCount('甲'.repeat(5000), 10, { imagesPerFloorMode: 'auto', autoMaxImagesPerFloor: 6 }), 6);
    assert.equal(resolveEffectiveShotCount('甲'.repeat(5000), 3, { imagesPerFloorMode: 'auto', autoMaxImagesPerFloor: 8 }), 3);

    // Dual-wave split for 6 shots across 6 paragraphs
    const sixParaText = [
      '第一段清晨薄雾笼罩庭院石阶。',
      '第二段她挽起长发走向长桌前。',
      '第三段茶杯升起袅袅热气与微光。',
      '第四段午后细雨敲打高耸落地窗。',
      '第五段烛火在室内摇曳映照侧脸。',
      '第六段夜色沉静两人在壁炉旁低语。',
    ].join('\n\n');
    const wavePrompts = [];
    const mockDualWaveFetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const userContext = body.messages[1].content;
      wavePrompts.push(userContext);
      const isSecondWave = userContext.includes('[P4]');
      const baseP = isSecondWave ? 4 : 1;
      const shots = [0, 1, 2].map((off) => ({
        shotIndex: off + 1,
        stageLabel: `阶段 ${baseP + off}`,
        titleZh: `段落 ${baseP + off} 定格`,
        paragraphIndex: baseP + off,
        anchorText: '',
        orientation: 'portrait',
        isExplicit: off === 2,
        cameraAndScene: `medium shot, 1girl, solo, room ${baseP + off}`,
        characters: [{ caption: '1girl, silver hair, white dress', neg: 'beard' }],
        sceneNeg: 'extra people',
      }));
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ choices: [{ message: { content: JSON.stringify({ shots }) } }] }),
      };
    };
    const dualWaveRes = await planFloorShots({
      mesText: sixParaText,
      mesId: 2,
      shotCount: 6,
      settings: {
        ...DEFAULT_SETTINGS,
        llmBaseUrl: 'https://your-llm-endpoint.example/v1',
        llmApiKey: 'test_key',
        _waveDelayMs: 5,
      },
      fetchImpl: mockDualWaveFetch,
    });
    assert.equal(wavePrompts.length, 2, '5..8 shots must execute dual-wave director planning');
    assert.equal(wavePrompts[0].includes('[P1]') && !wavePrompts[0].includes('[P4]'), true, 'Wave 1 covers P1..P3');
    assert.equal(wavePrompts[1].includes('[P4]') && wavePrompts[1].includes('[P6]'), true, 'Wave 2 preserves real [P4]..[P6] indices');
    assert.equal(dualWaveRes.shots.length, 6);
    assert.deepEqual(dualWaveRes.shots.map((s) => s.shotIndex), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(dualWaveRes.shots.map((s) => s.paragraphIndex), [1, 2, 3, 4, 5, 6]);

    // AbortController stop mid-generation preserves already generated shot & emits calm toast
    const abortChat = [
      { is_user: true, mes: '开始' },
      { is_user: false, name: 'Grace', swipe_id: 0, mes: sixParaText },
    ];
    const abortToasts = [];
    globalThis.SillyTavern = {
      getContext: () => ({
        chat: abortChat,
        characterId: 0,
        characters: [{ name: 'Grace', avatar: 'Grace.png' }],
        extensionSettings: sharedV17ExtSettings,
        saveSettingsDebounced: () => {},
        saveChatDebounced: () => {},
      }),
    };
    initFloorRenderer({
      onToast: (msg, type) => abortToasts.push({ msg, type }),
    });
    saveSettings({
      ...DEFAULT_SETTINGS,
      llmBaseUrl: 'https://your-llm-endpoint.example/v1',
      llmApiKey: 'test_key',
      naiBaseUrl: 'https://api.novelai.net',
      naiApiKey: 'test_ascii_key_001',
      enginePolicy: 'v45_only',
      imagesPerFloor: 3,
      imagesPerFloorMode: 'fixed',
      explicitAutoStyleEnabled: true,
      explicitStyleId: 'ba01-ratatatat74-v45',
      activeStyleId: 'takaki-v45-gloss',
    });

    let naiGenCalls = 0;
    const seenNaiModelsOrPrompts = [];
    const mockAbortableFetch = async (url, opts) => {
      const u = String(url);
      if (u.includes('/chat/completions')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () =>
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      shots: [
                        {
                          shotIndex: 1,
                          stageLabel: '日常起势',
                          titleZh: '清晨石阶',
                          paragraphIndex: 1,
                          anchorText: '清晨薄雾笼罩庭院石阶',
                          orientation: 'portrait',
                          isExplicit: false,
                          cameraAndScene: '1girl, solo, courtyard',
                          characters: [{ caption: '1girl, silver hair', neg: '' }],
                          sceneNeg: '',
                        },
                        {
                          shotIndex: 2,
                          stageLabel: '升温亲密',
                          titleZh: '烛火微光',
                          paragraphIndex: 3,
                          anchorText: '茶杯升起袅袅热气',
                          orientation: 'portrait',
                          isExplicit: true,
                          cameraAndScene: '1girl, solo, bedroom, nsfw',
                          characters: [{ caption: '1girl, silver hair, blush', neg: '' }],
                          sceneNeg: '',
                        },
                        {
                          shotIndex: 3,
                          stageLabel: '尾声',
                          titleZh: '壁炉低语',
                          paragraphIndex: 6,
                          anchorText: '壁炉旁低语',
                          orientation: 'portrait',
                          isExplicit: false,
                          cameraAndScene: '1girl, solo, fireplace',
                          characters: [{ caption: '1girl, silver hair', neg: '' }],
                          sceneNeg: '',
                        },
                      ],
                    }),
                  },
                },
              ],
            }),
        };
      }
      if (u.includes('/ai/generate-image')) {
        naiGenCalls += 1;
        seenNaiModelsOrPrompts.push(JSON.parse(opts.body).input);
        if (naiGenCalls === 2) {
          // Cancel during shot 2 before shot 3 runs
          cancelFloorGeneration(1, { silent: false });
          const err = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        }
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => rawPng.buffer.slice(rawPng.byteOffset, rawPng.byteOffset + rawPng.byteLength),
        };
      }
      if (u.includes('/api/images/upload')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ path: `/user/images/Grace/lni_f1_s0_${naiGenCalls}_200${naiGenCalls}.png` }),
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };

    const abortedRec = await generateForFloor(1, { fetchImpl: mockAbortableFetch });
    assert.equal(abortedRec.shots.length, 1, 'Stopping mid-floor must preserve already completed shot #1');
    assert.equal(naiGenCalls, 2, 'Shot #3 must NOT start after abort');
    assert.equal(
      abortToasts.some((t) => t.type === 'info' && t.msg.includes('保留本楼已生成的 1 张插图')),
      true,
      'User stop must emit calm info toast instead of error toast'
    );
    assert.equal(abortToasts.some((t) => t.type === 'error'), false);

    // appendShotsForFloor adds new shot without losing existing shot #1 + sends excludeParagraphIndices
    let appendPromptCaptured = '';
    let appendNaiSeq = 10;
    const mockAppendFetch = async (url, opts) => {
      const u = String(url);
      if (u.includes('/chat/completions')) {
        appendPromptCaptured = JSON.parse(opts.body).messages[3].content;
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () =>
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      shots: [
                        {
                          shotIndex: 1,
                          stageLabel: '追加亲密镜',
                          titleZh: '追加高潮定格',
                          paragraphIndex: 1,
                          anchorText: '清晨薄雾笼罩庭院石阶',
                          orientation: 'portrait',
                          isExplicit: true,
                          cameraAndScene: '1girl, solo, intimate bedroom, nsfw',
                          characters: [{ caption: '1girl, silver hair, blush', neg: '' }],
                          sceneNeg: '',
                        },
                      ],
                    }),
                  },
                },
              ],
            }),
        };
      }
      if (u.includes('/ai/generate-image')) {
        appendNaiSeq += 1;
        seenNaiModelsOrPrompts.push(JSON.parse(opts.body).input);
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => rawPng.buffer.slice(rawPng.byteOffset, rawPng.byteOffset + rawPng.byteLength),
        };
      }
      if (u.includes('/api/images/upload')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ path: `/user/images/Grace/lni_f1_s0_add_${appendNaiSeq}.png` }),
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const appendedRec = await appendShotsForFloor(1, 1, { fetchImpl: mockAppendFetch });
    assert.equal(appendPromptCaptured.includes('[P1]'), true, 'appendShotsForFloor must pass excludeParagraphIndices [P1]');
    assert.equal(appendedRec.shots.length, 2, 'appendShotsForFloor must preserve existing shot and append new shot');
    assert.equal(appendedRec.shots[0].styleId, 'takaki-v45-gloss', 'Non-explicit shot #1 used activeStyleId');
    assert.equal(appendedRec.shots[1].styleId, 'ba01-ratatatat74-v45', 'Explicit shot #2 automatically switched to explicitStyleId');
    assert.equal(seenNaiModelsOrPrompts[seenNaiModelsOrPrompts.length - 1].includes('artist:ratatatat74'), true);

    // Mount same-paragraph multi-shots -> wraps in .lni-para-carousel + appends .lni-append-bar
    const chatContainer = new MockElement('div');
    chatContainer.id = 'chat';
    const floor1Dom = new MockElement('div');
    floor1Dom.className = 'mes';
    floor1Dom.setAttribute('mesid', '1');
    const floor1Text = new MockElement('div');
    floor1Text.className = 'mes_text';
    const p1Node = new MockElement('p');
    p1Node.textContent = '第一段清晨薄雾笼罩庭院石阶。';
    floor1Text.appendChild(p1Node);
    floor1Dom.appendChild(floor1Text);
    chatContainer.appendChild(floor1Dom);
    mockDoc.body.appendChild(chatContainer);
    mountFloorIllustrations(1);
    assert.equal(floor1Text.querySelectorAll('.lni-para-carousel').length, 1, 'Two shots on same paragraph must wrap in .lni-para-carousel');
    assert.equal(floor1Text.querySelector('.lni-para-carousel').querySelectorAll('.lni-shot-card').length, 2);
    assert.equal(floor1Text.querySelector('.lni-append-shot-btn'), null, 'Default showFloorAppendBar=false must hide append bar');
    saveSettings({ ...getSettings(), showFloorAppendBar: true });
    mountFloorIllustrations(1);
    assert.ok(floor1Text.querySelector('.lni-append-shot-btn'), 'Opt-in showFloorAppendBar=true must render append shot button');
    saveSettings({ ...getSettings(), showFloorAppendBar: false });
    chatContainer.remove();

    console.log('[21/25] v1.7.0 Style pinning, recent usage 3-tier dynamic sort & R18 auto style routing...');
    saveSettings({
      ...DEFAULT_SETTINGS,
      pinnedStyleIds: [],
      styleUsageMeta: {},
      explicitAutoStyleEnabled: true,
      explicitStyleId: 'ba02-terasumc-v45',
    });
    const pinRes1 = toggleStylePin('st20-qtc-1999-artnouveau-v45');
    assert.equal(pinRes1.pinned, true);
    assert.equal(isStylePinned('st20-qtc-1999-artnouveau-v45'), true);
    toggleStylePin('ba03-asanagi-v5');
    recordStyleUsage('sf-z12-guweiz', 1000);
    recordStyleUsage('sf-z03-yoneyama', 2000);

    const sortedAll = getSortedStyles(getSettings());
    assert.equal(sortedAll[0].id, 'ba03-asanagi-v5', 'Most recently pinned must rank #1');
    assert.equal(sortedAll[1].id, 'st20-qtc-1999-artnouveau-v45', 'Earlier pinned must rank #2');
    assert.equal(sortedAll[2].id, 'sf-z03-yoneyama', 'Most recently used non-pinned must rank #3');
    assert.equal(sortedAll[3].id, 'sf-z12-guweiz', 'Earlier used non-pinned must rank #4');

    const pinnedRecentOnly = getSortedStyles(getSettings(), { category: 'pinned_recent' });
    assert.equal(pinnedRecentOnly.length, 4);
    const searchAsanagi = getSortedStyles(getSettings(), { query: 'asanagi', engine: 'v5' });
    assert.ok(searchAsanagi.length >= 1);
    assert.equal(searchAsanagi[0].id, 'ba03-asanagi-v5');
    assert.equal(searchAsanagi.every((s) => s.engine === 'v5'), true);

    const baseStyleObj = findStyleById('takaki-v5-porcelain', getSettings());
    assert.equal(resolveStyleForPlannedShot({ isExplicit: false }, baseStyleObj, getSettings()).id, 'takaki-v5-porcelain');
    assert.equal(resolveStyleForPlannedShot({ isExplicit: true }, baseStyleObj, getSettings()).id, 'ba02-terasumc-v45');

    console.log('[22/25] v1.7.0 16 doujin masters + 940 lazy V4.5 vault lossless integrity & JSON style import/export...');
    const doujinCards = BUILTIN_STYLES.filter((s) => s.category === 'doujin_masters');
    assert.equal(doujinCards.length, 16);
    for (const c of doujinCards) {
      assert.equal(sanitizeNaiWeightColons(c.prefixPrompt), c.prefixPrompt, `Doujin card ${c.id} has unsanitized ::`);
      assert.equal(sanitizeNaiWeightColons(c.negativePrompt), c.negativePrompt);
    }

    resetV45CleanVaultCacheForTest();
    assert.equal(getV45CleanVaultStateForTest().loaded, false, '940 V4.5 vault must NOT preload at startup');
    const v940FileRaw = fs.readFileSync(path.join(ROOT_DIR, 'src/data/v45_940_styles_vault.json'), 'utf8');
    const v940Loaded = await loadV45CleanVault(async () => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(v940FileRaw),
    }));
    assert.equal(v940Loaded.length, 940, 'v45_940_styles_vault.json must contain exact 940 cards');
    const v940SeenIds = new Set();
    for (const item of v940Loaded) {
      assert.equal(v940SeenIds.has(item.id), false, `Duplicate ID in 940 vault: ${item.id}`);
      v940SeenIds.add(item.id);
      assert.ok(item.prefixPrompt && item.prefixPrompt.length > 5, `Empty prefixPrompt in 940 vault: ${item.id}`);
      assert.equal(sanitizeNaiWeightColons(item.prefixPrompt), item.prefixPrompt, `Unsanitized :: in 940 vault ${item.id}`);
      assert.equal(sanitizeNaiWeightColons(item.negativePrompt), item.negativePrompt);
    }
    const v940Hits = filterV45CleanVaultItems(v940Loaded, { query: 'ratatatat74' });
    assert.ok(v940Hits.length > 0);
    const v940Card = buildStyleCardFromV940Item(v940Hits[0]);
    assert.equal(v940Card.category, 'custom');
    assert.equal(v940Card.engine, 'v45');

    // JSON style pack import & export
    const sampleImportJson = JSON.stringify({
      styles: [
        {
          id: 'imp_test_card_01',
          name: '导入测试画风',
          engine: 'v45',
          prefixPrompt: '1.4::artist:bm94199::, year 2025',
          negativePrompt: '1.2::artist:toi8::, lowres',
          params: { steps: 40, scale: 6.0 },
        },
      ],
    });
    const parsedPack = parseImportedStylePackJson(sampleImportJson);
    assert.equal(parsedPack.length, 1);
    assert.equal(parsedPack[0].prefixPrompt.includes('artist:bm94199 ::'), true, 'Imported JSON must sanitize ::');
    assert.equal(parsedPack[0].negativePrompt.includes('artist:toi8 ::'), true);
    assert.equal(parsedPack[0].params.steps, 28, 'Imported JSON must clamp steps <= 28');
    const impRes = importStylePackFromJsonText(sampleImportJson);
    assert.equal(impRes.importedCount, 1);
    const exportedStr = buildExportStylePackJson(getSettings());
    const exportedObj = JSON.parse(exportedStr);
    assert.equal(exportedObj.styles.some((s) => s.id === 'imp_test_card_01'), true, 'Export must include custom styles');
    assert.equal(exportedObj.styles.some((s) => s.id === 'ba03-asanagi-v5'), true, 'Export must include pinned styles');

    console.log('[23/25] v1.7.0 Method B 3 creative director presets zero-pollution & zero futaLocalIsolation...');
    assert.equal(DEFAULT_SETTINGS.activeDirectorPreset, '4n_xhigh');
    const default4Ids = ['4n_xhigh', 'helium_xhigh', '4h_xhigh', '4c_high'];
    for (const pid of default4Ids) {
      const rt = resolveDirectorRuntime({ ...DEFAULT_SETTINGS, activeDirectorPreset: pid });
      assert.equal(rt.creativeDirective, '', `Default preset ${pid} must have empty creativeDirective`);
      const msgs = buildDirectorMessages({
        indexedText: '[P1] 窗边细雨。',
        paragraphCount: 1,
        shotCount: 1,
        runtime: rt,
        promptAssemblyMode: 'v4_multi_char',
      });
      assert.equal(msgs[3].content.includes('创意构图升维指令'), false, `Default preset ${pid} must have zero creative directive pollution`);
    }
    for (const cpid of ['creative_4n_xhigh', 'creative_4h_xhigh', 'creative_helium_xhigh']) {
      const rt = resolveDirectorRuntime({ ...DEFAULT_SETTINGS, activeDirectorPreset: cpid });
      assert.ok(rt.creativeDirective.length > 40, `Creative preset ${cpid} must define creativeDirective`);
      const msgs = buildDirectorMessages({
        indexedText: '[P1] 窗边细雨。',
        paragraphCount: 1,
        shotCount: 1,
        runtime: rt,
        promptAssemblyMode: 'v4_multi_char',
      });
      assert.equal(msgs[3].content.includes('【创意构图升维指令】'), true, `Creative preset ${cpid} must append directive`);
    }
    for (const file of allFiles) {
      if (!file.endsWith('.js')) continue;
      const srcTxt = fs.readFileSync(file, 'utf8');
      assert.equal(/futaLocalIsolation|futanari|扶她/i.test(srcTxt), false, `Forbidden futa rule leaked in ${path.relative(ROOT_DIR, file)}`);
    }

    console.log('[24/25] v1.7.0 Top-bar #advanced-formatting-button lossless takeover, tap/longpress, fallback & restore...');
    resetTopBarButtonForTest();
    const fmtHost = new MockElement('div');
    fmtHost.id = 'advanced-formatting-button';
    fmtHost.className = 'drawer';
    const fmtToggle = new MockElement('div');
    fmtToggle.className = 'drawer-toggle';
    fmtToggle.title = '高级格式化';
    const fmtIcon = new MockElement('div');
    fmtIcon.className = 'drawer-icon fa-solid fa-fw fa-font closedIcon';
    const fmtDrawerContent = new MockElement('div');
    fmtDrawerContent.id = 'AdvancedFormatting';
    fmtToggle.appendChild(fmtIcon);
    fmtHost.appendChild(fmtToggle);
    fmtHost.appendChild(fmtDrawerContent);
    mockDoc.body.appendChild(fmtHost);

    let nativeFmtClicks = 0;
    fmtToggle.addEventListener('click', () => {
      nativeFmtClicks += 1;
    });

    let topBarGalleryOpens = 0;
    let topBarWorkbenchOpens = 0;
    saveSettings({
      ...DEFAULT_SETTINGS,
      replaceTopBarFormattingIcon: true,
      topBarTapAction: 'gallery_then_workbench',
    });
    initTopBarButton({
      onOpenGallery: () => {
        topBarGalleryOpens += 1;
      },
      onOpenWorkbench: () => {
        topBarWorkbenchOpens += 1;
      },
    });
    assert.ok(mockDoc.getElementById('advanced-formatting-button'), 'Host #advanced-formatting-button must stay in DOM');
    assert.ok(mockDoc.getElementById('AdvancedFormatting'), 'Host #AdvancedFormatting drawer must stay intact');
    assert.equal(fmtIcon.classList.contains('fa-images'), true);
    assert.equal(fmtIcon.classList.contains('fa-font'), false);
    assert.equal(fmtIcon.classList.contains('fa-fw'), true);

    // Short tap (<430ms) opens gallery and stops native click
    fmtToggle.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 20, clientY: 20 });
    fmtToggle.dispatchEvent({ type: 'pointerup', button: 0, clientX: 21, clientY: 20 });
    fmtToggle.click();
    assert.equal(topBarGalleryOpens, 1);
    assert.equal(topBarWorkbenchOpens, 0);
    assert.equal(nativeFmtClicks, 0, 'Short tap must prevent native A drawer click');

    // Long press (>=430ms) opens workbench
    fmtToggle.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 20, clientY: 20 });
    await new Promise((r) => setTimeout(r, 460));
    fmtToggle.dispatchEvent({ type: 'pointerup', button: 0, clientX: 20, clientY: 20 });
    fmtToggle.click();
    assert.equal(topBarWorkbenchOpens, 1);
    assert.equal(nativeFmtClicks, 0);

    // Busy highlight
    syncTopBarBusyState(true);
    assert.equal(getTopBarButtonStateForTest().isBusy, true);
    syncTopBarBusyState(false);
    assert.equal(getTopBarButtonStateForTest().isBusy, false);

    // Fallback native drawer opener triggers native handler cleanly
    assert.equal(openNativeFormattingDrawer(), true);
    assert.equal(nativeFmtClicks, 1, 'openNativeFormattingDrawer must reach native handler');
    assert.equal(topBarGalleryOpens, 1, 'Fallback must not trigger gallery');

    // Disabling switch restores fa-font & native clicks 100%
    saveSettings({ ...getSettings(), replaceTopBarFormattingIcon: false });
    syncTopBarButton(getSettings());
    assert.equal(fmtIcon.classList.contains('fa-font'), true, 'Turning off takeover must restore fa-font');
    assert.equal(fmtIcon.classList.contains('fa-images'), false);
    fmtToggle.click();
    assert.equal(nativeFmtClicks, 2, 'Restored button must trigger native handler');
    resetTopBarButtonForTest();
    fmtHost.remove();

    console.log('[25/25] v1.7.0 Single-shot style swap, 4-slot editor, disk orphan cleanup, 120Hz gallery & thumb_cache...');
    // 1) redrawSingleShot with overrideStyleId & overrideMultiChar (0 LLM calls)
    saveSettings({
      ...getSettings(),
      naiBaseUrl: 'https://api.novelai.net',
      naiApiKey: 'test_ascii_key_001',
      enginePolicy: 'v45_only',
    });
    let swapLlmCalled = false;
    let swapNaiPayload = null;
    const mockSwapFetch = async (url, opts) => {
      const u = String(url);
      if (u.includes('/chat/completions')) {
        swapLlmCalled = true;
        throw new Error('Should never call director LLM during single-shot style swap');
      }
      if (u.includes('/ai/generate-image')) {
        swapNaiPayload = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => rawPng.buffer.slice(rawPng.byteOffset, rawPng.byteOffset + rawPng.byteLength),
        };
      }
      if (u.includes('/api/images/upload')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ path: '/user/images/Grace/lni_f1_s0_swap.png' }),
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const floor1Shots = getFloorSwipeRecord(1, globalThis.SillyTavern.getContext()).shots;
    const swappedShot = await redrawSingleShot(1, floor1Shots[0].id, {
      overrideStyleId: 'ba03-asanagi-v45',
      overrideMultiChar: {
        cameraAndScene: 'low angle, 1girl, solo, sunlit garden',
        charCaptions: [{ caption: '1girl, long silver hair, smiling', neg: 'sad' }],
        sceneNeg: 'extra people',
      },
      fetchImpl: mockSwapFetch,
    });
    assert.equal(swapLlmCalled, false, 'Style swap redraw must NOT invoke director LLM');
    assert.equal(swappedShot.styleId, 'ba03-asanagi-v45');
    assert.equal(swapNaiPayload.input.includes('artist:asanagi'), true);
    assert.equal(swapNaiPayload.parameters.v4_prompt.caption.char_captions[0].char_caption, '1girl, long silver hair, smiling');

    // 4-slot prompt editor renders 4-slot fields
    openShotPromptEditor({ shot: swappedShot, onSubmit: () => {} });
    const editorHtml = mockDoc.getElementById('lni-editor-overlay')?.querySelector('.lni-bottom-sheet')?.innerHTML || '';
    assert.equal(editorHtml.includes('id="lni-editor-camera-scene"'), true);
    assert.equal(editorHtml.includes('data-slot-char-caption="0"'), true);
    assert.equal(editorHtml.includes('id="lni-editor-scene-neg"'), true);
    assert.equal(editorHtml.includes('id="lni-editor-copy-full"'), true);

    // 2) Gallery 2-col apply style + viewer apply style + chat card 词 + disk orphan cleanup + zero-re-render refresh
    resetGalleryStateForTest();
    saveSettings({
      ...getSettings(),
      galleryColumns: 2,
      galleryFavorites: ['chat:lni_f1_s0_9_fav_keep.png'],
    });
    openGalleryDrawer({ source: 'agy' });
    const agy2ColHtml = mockDoc.getElementById('lni-gallery-overlay').querySelector('#lni-gallery-body').innerHTML;
    assert.equal(agy2ColHtml.includes('data-agy-apply-style='), true, '2-column agy gallery card must expose 套用画风 button');

    // Floating viewer apply style button
    let viewerAppliedStyle = '';
    openFloatingViewer({
      items: [
        {
          src: '/user/images/luker_agy_trials/sample.png',
          title: 'test',
          styleId: 'ba02-terasumc-v45',
        },
      ],
      startIndex: 0,
      onApplyStyle: (it) => {
        viewerAppliedStyle = it.styleId;
      },
    });
    assert.equal(triggerFloatingViewerApplyStyleForTest(), true);
    assert.equal(viewerAppliedStyle, 'ba02-terasumc-v45');
    closeFloatingViewer();

    // Disk orphan detection & graceful unsupported delete
    const currentDisplayedName = swappedShot.imageUrl.split('/').pop();
    const sampleDiskList = [
      currentDisplayedName,
      'lni_f1_s0_9_fav_keep.png',
      'lni_f1_s0_1_orphan_old.png',
      'unrelated_avatar.png',
    ];
    const deletableOrphans = collectDeletableChatDiskOrphans(
      globalThis.SillyTavern.getContext(),
      getSettings(),
      sampleDiskList
    );
    assert.deepEqual(deletableOrphans.map((x) => x.filename), ['lni_f1_s0_1_orphan_old.png']);
    const del404Res = await deleteChatDiskOrphans(deletableOrphans, {
      ctx: globalThis.SillyTavern.getContext(),
      fetchImpl: async () => ({ ok: false, status: 404 }),
    });
    assert.equal(del404Res.unsupported, true);
    assert.equal(del404Res.deletedCount, 0);

    // Chat gallery refreshChatDiskFiles skips DOM rebuild when no new orphans exist
    openGalleryDrawer({ source: 'chat' });
    const chatGalBody = mockDoc.getElementById('lni-gallery-overlay').querySelector('#lni-gallery-body');
    assert.equal(chatGalBody.innerHTML.includes('data-gal-chat-prompt-key='), true, 'Chat gallery card must render 词 button');
    const rendersBefore = getGalleryStateForTest().chatRenderCount;
    const alreadyDisplayedFiles = getFloorSwipeRecord(1, globalThis.SillyTavern.getContext()).shots.map((s) =>
      s.imageUrl.split('/').pop()
    );
    const didRerenderSame = await refreshChatDiskFiles(null, async () => ({
      ok: true,
      json: async () => ({ files: alreadyDisplayedFiles }),
    }));
    assert.equal(didRerenderSame, false, 'Must skip secondary renderGallery when server returns no new orphans');
    assert.equal(getGalleryStateForTest().chatRenderCount, rendersBefore);

    const didRerenderNew = await refreshChatDiskFiles(null, async () => ({
      ok: true,
      json: async () => ({ files: [...alreadyDisplayedFiles, 'lni_f1_s0_9_new_orphan.png'] }),
    }));
    assert.equal(didRerenderNew, true, 'Must re-render when a new disk orphan is discovered');
    assert.equal(getGalleryStateForTest().chatRenderCount, rendersBefore + 1);

    // thumb_cache memory LRU fallback in headless Node (no IndexedDB)
    clearThumbCacheForTest();
    assert.equal(getCachedThumbSync('/user/images/Grace/a.png'), null);
    await putCachedThumb('/user/images/Grace/a.png', 'data:image/webp;base64,AAAA');
    assert.equal(getCachedThumbSync('/user/images/Grace/a.png'), 'data:image/webp;base64,AAAA');
    assert.equal(await getCachedThumb('/user/images/Grace/a.png'), 'data:image/webp;base64,AAAA');
    assert.equal(getThumbCacheStatsForTest().memorySize, 1);
    clearThumbCacheForTest();

    // 120Hz CSS assertions: zero backdrop-filter on gallery overlay, corners & fav float; containment enabled
    const v17Css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
    const galOverlayRule = v17Css.match(/#lni-gallery-overlay\s*\{([\s\S]*?)\}/);
    assert.ok(galOverlayRule, 'Must have dedicated #lni-gallery-overlay rule');
    assert.equal(galOverlayRule[1].includes('backdrop-filter'), false, '#lni-gallery-overlay must have ZERO backdrop-filter');
    const galCornersRule = v17Css.match(/\.lni-gal-corner-tl,\s*\.lni-gal-corner-tr,\s*\.lni-gal-corner-bl\s*\{([\s\S]*?)\}/);
    assert.ok(galCornersRule && !galCornersRule[1].includes('backdrop-filter'), 'Gallery corners must have ZERO backdrop-filter');
    const galFavFloatRule = v17Css.match(/\.lni-gal-fav-float\s*\{([\s\S]*?)\}/);
    assert.ok(galFavFloatRule && !galFavFloatRule[1].includes('backdrop-filter'), '.lni-gal-fav-float must have ZERO backdrop-filter');
    assert.equal(v17Css.includes('contain: layout style paint;'), true, '.lni-gal-card must enable contain: layout style paint');
    assert.equal(v17Css.includes('content-visibility: auto;'), true, '.lni-gal-floor-group must enable content-visibility: auto');
    assert.equal(v17Css.includes('contain-intrinsic-size: auto 300px;'), true);
    assert.equal(v17Css.includes('.lni-para-carousel'), true);

    console.log('[26/26] v1.7.1 1-row footer CSS contract, showFloorAppendBar toggle & unlimited +4 long-press append...');
    // 1) .lni-shot-footer single-row horizontal CSS contract & :has(> :nth-child(5)) adaptive compact guard
    const shotFooterRule = v17Css.match(/(?:^|\n)\.lni-shot-footer\s*\{([\s\S]*?)\}/);
    assert.ok(shotFooterRule, 'Must define .lni-shot-footer rule');
    assert.equal(shotFooterRule[1].includes('flex-direction: row;'), true, '.lni-shot-footer must use 1-row flex-direction: row');
    assert.equal(shotFooterRule[1].includes('flex-wrap: nowrap;'), true);
    const leftStackRule = v17Css.match(/(?:^|\n)\.lni-left-stack\s*\{([\s\S]*?)\}/);
    assert.ok(leftStackRule && leftStackRule[1].includes('flex: 1 1 0;'), '.lni-left-stack must flex: 1 1 0');
    assert.equal(leftStackRule[1].includes('width: 100%;'), false, '.lni-left-stack must NOT force width: 100%');
    const shotActionsRule = v17Css.match(/(?:^|\n)\.lni-shot-actions\s*\{([\s\S]*?)\}/);
    assert.ok(shotActionsRule && shotActionsRule[1].includes('flex: 0 0 auto;'), '.lni-shot-actions must be flex: 0 0 auto');
    const dualPagerRule = v17Css.match(/(?:^|\n)\.lni-dual-slot-pager\s*\{([\s\S]*?)\}/);
    assert.ok(dualPagerRule && dualPagerRule[1].includes('width: 62px;'), '.lni-dual-slot-pager default width must be 62px');
    const shotActBtnRule = v17Css.match(/(?:^|\n)\.lni-shot-action-btn\s*\{([\s\S]*?)\}/);
    assert.ok(shotActBtnRule && shotActBtnRule[1].includes('width: 30px;'), '.lni-shot-action-btn default width must be 30px');
    assert.equal(v17Css.includes('.lni-shot-actions:has(> :nth-child(5))'), true, 'Must include 5+ child compact adaptive rule');
    assert.equal(v17Css.includes('width: 56px;'), true);
    assert.equal(v17Css.includes('width: 26px;'), true);

    // 2) showFloorAppendBar default false hides .lni-append-bar in interleaved & bottom layouts; workbench exposes toggle
    openWorkbenchDrawer('control');
    const ctrlHtmlV171 = sheetOverlay.querySelector('.lni-sheet-body').innerHTML;
    assert.equal(ctrlHtmlV171.includes('data-lni-toggle="showFloorAppendBar"'), true);
    assert.equal(ctrlHtmlV171.includes('楼尾显示「追加分镜」横条'), true);

    const lpChat = [
      { is_user: true, mes: '开始章节' },
      {
        is_user: false,
        name: 'Grace',
        swipe_id: 0,
        mes: [
          '第一段清晨窗帘透进微光，她在木桌前整理信件。',
          '第二段午后茶室蒸汽升腾，指尖轻触瓷杯边缘。',
          '第三段黄昏雨点敲击窗棂，两人并肩看向庭院。',
          '第四段夜幕降临烛火摇曳，丝绸衣袖滑落肩头。',
        ].join('\n\n'),
      },
    ];
    const lpExtSettings = {};
    globalThis.SillyTavern = {
      getContext: () => ({
        chat: lpChat,
        characterId: 0,
        characters: [{ name: 'Grace', avatar: 'Grace.png' }],
        extensionSettings: lpExtSettings,
        saveSettingsDebounced: () => {},
        saveChatDebounced: () => {},
      }),
    };
    const lpToasts = [];
    initFloorRenderer({
      onToast: (msg, type) => lpToasts.push({ msg, type }),
    });
    saveSettings({
      ...DEFAULT_SETTINGS,
      llmBaseUrl: 'https://your-llm-endpoint.example/v1',
      llmApiKey: 'test_key',
      naiBaseUrl: 'https://api.novelai.net',
      naiApiKey: 'test_ascii_key_001',
      enginePolicy: 'v45_only',
      showFloorAppendBar: false,
    });

    const lpChatEl = new MockElement('div');
    lpChatEl.id = 'chat';
    const lpMesEl = new MockElement('div');
    lpMesEl.className = 'mes';
    lpMesEl.setAttribute('mesid', '1');
    const lpExtraBar = new MockElement('div');
    lpExtraBar.className = 'extraMesButtons';
    const lpMesText = new MockElement('div');
    lpMesText.className = 'mes_text';
    for (const paraLine of lpChat[1].mes.split('\n\n')) {
      const pNode = new MockElement('p');
      pNode.textContent = paraLine;
      lpMesText.appendChild(pNode);
    }
    lpMesEl.appendChild(lpExtraBar);
    lpMesEl.appendChild(lpMesText);
    lpChatEl.appendChild(lpMesEl);
    mockDoc.body.appendChild(lpChatEl);

    syncFloorButton(lpMesEl, 1);
    const lpBtn = lpExtraBar.querySelector('.lni-floor-btn');
    assert.ok(lpBtn);
    assert.equal(lpBtn.title, '短按生成本楼插图（长按直接生成 4 张）');

    // 3) Repeated real 480ms long-presses on .lni-floor-btn: 0 -> 4 -> 8 -> 12 shots without cap + existingShotsSummary
    const capturedLpDirectorPrompts = [];
    let lpWaveIdx = 0;
    let lpUploadIdx = 0;
    const prevGlobalFetch = globalThis.fetch;
    let holdSecondWaveResolve = null;
    let holdBusyOnce = false;
    globalThis.fetch = async (url, opts) => {
      const u = String(url);
      if (u.includes('/chat/completions')) {
        lpWaveIdx += 1;
        const body = JSON.parse(opts.body);
        capturedLpDirectorPrompts.push(body.messages[3].content);
        if (holdBusyOnce) {
          holdBusyOnce = false;
          await new Promise((r) => {
            holdSecondWaveResolve = r;
          });
        }
        const shots = [1, 2, 3, 4].map((n) => ({
          shotIndex: n,
          stageLabel: `第${lpWaveIdx}轮镜${n}`,
          titleZh: `第${lpWaveIdx}批第${n}张独特画面`,
          paragraphIndex: n,
          anchorText: '',
          orientation: 'portrait',
          isExplicit: false,
          cameraAndScene: `1girl, solo, angle_${lpWaveIdx}_${n}`,
          characters: [{ caption: '1girl, silver hair', neg: '' }],
          sceneNeg: '',
        }));
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () => JSON.stringify({ choices: [{ message: { content: JSON.stringify({ shots }) } }] }),
        };
      }
      if (u.includes('/ai/generate-image')) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => rawPng.buffer.slice(rawPng.byteOffset, rawPng.byteOffset + rawPng.byteLength),
        };
      }
      if (u.includes('/api/images/upload')) {
        lpUploadIdx += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({ path: `/user/images/Grace/lni_lp_f1_${lpUploadIdx}.png` }),
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };

    try {
      const waitForShotCount = async (expected, timeoutMs = 2000) => {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
          const rec = getFloorSwipeRecord(1, globalThis.SillyTavern.getContext());
          if ((rec?.shots?.length || 0) === expected && !hasActiveGeneration()) {
            return rec;
          }
          await new Promise((r) => setTimeout(r, 20));
        }
        throw new Error(`Timed out waiting for floor 1 shot count === ${expected}`);
      };

      // First long-press: 0 -> 4
      lpBtn.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 12, clientY: 12 });
      await new Promise((r) => setTimeout(r, 510));
      lpBtn.dispatchEvent({ type: 'pointerup', button: 0, clientX: 12, clientY: 12 });
      const rec4 = await waitForShotCount(4);
      assert.equal(rec4.shots.length, 4, 'First long-press must generate 4 shots (0 -> 4)');
      assert.equal(lpBtn.title, '短按重绘整层楼（长按在本楼追加 4 张新图）');
      assert.equal(lpMesText.querySelector('.lni-append-bar'), null, 'showFloorAppendBar=false hides bar after mount');

      // Check bottom layout also respects showFloorAppendBar false vs true
      saveSettings({ ...getSettings(), layoutMode: 'bottom', showFloorAppendBar: false });
      mountFloorIllustrations(1);
      assert.equal(lpMesText.querySelector('.lni-append-bar'), null, 'Bottom layout hides append bar when false');
      saveSettings({ ...getSettings(), layoutMode: 'bottom', showFloorAppendBar: true });
      mountFloorIllustrations(1);
      assert.ok(lpMesText.querySelector('.lni-append-bar'), 'Bottom layout renders append bar when true');
      saveSettings({ ...getSettings(), layoutMode: 'interleaved', showFloorAppendBar: false });

      // Second long-press (with busy guard check mid-flight): 4 -> 8
      const idsAfter4 = new Set(rec4.shots.map((s) => s.id));
      holdBusyOnce = true;
      lpBtn.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 12, clientY: 12 });
      await new Promise((r) => setTimeout(r, 510));
      lpBtn.dispatchEvent({ type: 'pointerup', button: 0, clientX: 12, clientY: 12 });
      // Trigger another long-press while floor 1 is busy -> must show calm info toast without crashing
      lpBtn.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 12, clientY: 12 });
      await new Promise((r) => setTimeout(r, 510));
      lpBtn.dispatchEvent({ type: 'pointerup', button: 0, clientX: 12, clientY: 12 });
      assert.equal(
        lpToasts.some((t) => t.type === 'info' && t.msg === '该楼层正在生图中，请稍候'),
        true,
        'Long-press while busy must emit calm info toast'
      );
      holdSecondWaveResolve?.();
      const rec8 = await waitForShotCount(8);
      assert.equal(rec8.shots.length, 8, 'Second long-press must accumulate 4 -> 8 shots');
      for (const oldId of idsAfter4) {
        assert.equal(rec8.shots.some((s) => s.id === oldId), true, 'Must preserve every existing shot on +4 append');
      }
      assert.equal(capturedLpDirectorPrompts[1].includes('本楼已有插图画面：'), true, 'Second +4 must pass existingShotsSummary');
      assert.equal(capturedLpDirectorPrompts[1].includes('第1批第1张独特画面'), true);
      assert.equal(capturedLpDirectorPrompts[1].includes('务必规划满 4 张与已有插图不重复的全新画面瞬间'), true);

      // Third long-press: 8 -> 12 (verifying zero cap past 8)
      const idsAfter8 = new Set(rec8.shots.map((s) => s.id));
      lpBtn.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 12, clientY: 12 });
      await new Promise((r) => setTimeout(r, 510));
      lpBtn.dispatchEvent({ type: 'pointerup', button: 0, clientX: 12, clientY: 12 });
      const rec12 = await waitForShotCount(12);
      assert.equal(rec12.shots.length, 12, 'Third long-press must accumulate 8 -> 12 shots without cap');
      assert.equal(new Set(rec12.shots.map((s) => s.id)).size, 12, 'All 12 shot IDs must be unique');
      for (const oldId of idsAfter8) {
        assert.equal(rec12.shots.some((s) => s.id === oldId), true, 'Must preserve all 8 previous shots');
      }
      assert.equal(capturedLpDirectorPrompts[2].includes('第2批第4张独特画面'), true);
    } finally {
      if (prevGlobalFetch === undefined) delete globalThis.fetch;
      else globalThis.fetch = prevGlobalFetch;
      lpChatEl.remove();
    }

    console.log('[27/27] v1.7.2 Multi-chat gallery isolation, chat-scoped filenames & cross-chat orphan deletion safety...');
    const { computeChatScopeTag, parseLniImageFilename } = await import('../src/config.js');
    const { countOtherChatDiskFiles } = await import('../src/gallery_drawer.js');

    const ctxChatA = {
      chatId: 'Sigea - 2026-12-20@10h00m00s',
      getCurrentChatId: () => 'Sigea - 2026-12-20@10h00m00s',
      characterId: 0,
      characters: [{ name: 'Sigea', avatar: 'Sigea.png' }],
      chat: [
        { is_user: false, mes: '开局' },
        {
          is_user: false,
          mes: '聊天A第1楼',
          extra: {
            luker_nai: {
              '0': {
                shots: [
                  {
                    id: 'a1',
                    shotIndex: 1,
                    titleZh: '聊天A第1楼插图',
                    engine: 'v5',
                    styleId: 'takaki-v5-porcelain',
                    imageUrl: '/user/images/Sigea/lni_f1_s0_1_chatA_legacy.png',
                  },
                ],
              },
            },
          },
        },
      ],
    };
    const tagA = computeChatScopeTag(ctxChatA);
    assert.match(tagA, /^c[0-9a-f]{8}$/);

    const ctxChatB = {
      chatId: 'Sigea - 2026-12-30@06h30m00s',
      getCurrentChatId: () => 'Sigea - 2026-12-30@06h30m00s',
      characterId: 0,
      characters: [{ name: 'Sigea', avatar: 'Sigea.png' }],
      chat: [
        { is_user: false, mes: '开局' },
        {
          is_user: false,
          mes: '聊天B第1楼',
          extra: {
            luker_nai: {
              '0': {
                shots: [
                  {
                    id: 'b1',
                    shotIndex: 1,
                    titleZh: '聊天B第1楼插图',
                    engine: 'v5',
                    styleId: 'takaki-v5-porcelain',
                    imageUrl: `/user/images/Sigea/lni_${computeChatScopeTag({ chatId: 'Sigea - 2026-12-30@06h30m00s' })}_f1_s0_1_2001.png`,
                  },
                ],
              },
            },
          },
        },
      ],
    };
    const tagB = computeChatScopeTag(ctxChatB);
    assert.notEqual(tagA, tagB, 'Different chats of same character must get distinct scope tags');

    const parsedNew = parseLniImageFilename(`lni_${tagB}_f12_s0_2_9999.png`);
    assert.deepEqual(parsedNew, { chatTag: tagB, mesId: 12, swipeId: 0, shotIndex: 2 });
    const parsedLegacy = parseLniImageFilename('lni_f12_s0_2_9999.png');
    assert.deepEqual(parsedLegacy, { chatTag: '', mesId: 12, swipeId: 0, shotIndex: 2 });

    const sharedCharDisk = [
      'lni_f1_s0_1_chatA_legacy.png',
      `lni_${tagA}_f8_s0_1_chatA_floor8.png`,
      `lni_${tagB}_f1_s0_1_2001.png`,
      `lni_${tagB}_f1_s0_1_2000_orphanB.png`,
    ];

    // Default 'current' scope in Chat B MUST show ONLY Chat B's images (never Chat A's #1 legacy or #8 tagged!)
    const chatBGroupsCurrent = collectChatGalleryGroups(ctxChatB, getSettings(), sharedCharDisk, { scope: 'current' });
    assert.equal(chatBGroupsCurrent.length, 1, 'Chat B default gallery must only contain Chat B floor #1');
    assert.equal(chatBGroupsCurrent[0].mesId, 1);
    assert.deepEqual(
      chatBGroupsCurrent[0].items.map((it) => it.filename),
      [`lni_${tagB}_f1_s0_1_2001.png`, `lni_${tagB}_f1_s0_1_2000_orphanB.png`]
    );
    assert.equal(countOtherChatDiskFiles(ctxChatB, sharedCharDisk), 2, 'Must count 2 other-chat/legacy files');

    // Explicit 'char_disk' scope shows all character images including Chat A's #8 & legacy #1
    const chatBGroupsAll = collectChatGalleryGroups(ctxChatB, getSettings(), sharedCharDisk, { scope: 'char_disk' });
    assert.deepEqual(chatBGroupsAll.map((g) => g.mesId), [8, 1]);

    // Cross-chat orphan deletion safety: Chat B MUST ONLY flag Chat B's own tagged orphan, NEVER Chat A's files
    const safeOrphansB = collectDeletableChatDiskOrphans(ctxChatB, getSettings(), sharedCharDisk);
    assert.deepEqual(
      safeOrphansB.map((x) => x.filename),
      [`lni_${tagB}_f1_s0_1_2000_orphanB.png`],
      'Chat B orphan cleanup MUST NOT delete Chat A images or untagged legacy images'
    );

    console.log('[28/28] v1.7.3 Bundled 4-slot 0-Anlas pre-encoded Vibe pack (st41), raw-image guard, lazy loader & JSON import...');
    resetBundledVibePackCacheForTest();

    // 1) Built-in st41 style & preview WebP check
    const st41 = findStyleById('st41-nc-4vibe-warmcel-v45', DEFAULT_SETTINGS);
    assert.equal(st41.id, 'st41-nc-4vibe-warmcel-v45');
    assert.equal(st41.engine, 'v45');
    assert.equal(st41.model, 'nai-diffusion-4-5-full');
    assert.equal(st41.vibePackId, 'nc-4master-v45');
    assert.equal(st41.params.steps, 28);
    assert.equal(st41.params.scale, 5.5);
    assert.equal(st41.params.cfgRescale, 0.2);
    const st41PreviewPath = path.join(ROOT_DIR, 'assets', 'style-previews', 'st41-nc-4vibe-warmcel-v45.webp');
    assert.equal(fs.existsSync(st41PreviewPath), true, 'Missing st41 preview WebP');

    // 2) sanitizeZeroAnlasCachedVibes: accept real 4 slots, block PNG/JPEG/WebP/data:image/, clamp <= 4
    const bundledPackRaw = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'data', 'nc_v45_4vibe_pack.json'), 'utf8')
    );
    assert.equal(bundledPackRaw.packId, 'nc-4master-v45');
    assert.equal(bundledPackRaw.model, 'nai-diffusion-4-5-full');
    assert.equal(bundledPackRaw.slots.length, 4);

    const sanitizedReal = sanitizeZeroAnlasCachedVibes(bundledPackRaw.slots);
    assert.equal(sanitizedReal.length, 4, 'Must accept all 4 real pre-encoded vibe slots');
    assert.deepEqual(
      sanitizedReal.map((s) => s.strength),
      [0.28, 0.25, 0.26, 0.21]
    );

    const validKey = 'a'.repeat(64);
    const fakePngB64 = Buffer.concat([rawPng, Buffer.alloc(128, 0x41)]).toString('base64');
    const fakeJpegB64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(140, 0x42)]).toString('base64');
    const fakeWebpB64 = Buffer.concat([Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'latin1'), Buffer.alloc(140, 0x43)]).toString('base64');
    const fakeDataUrl = `data:image/png;base64,${fakePngB64}`;
    const blockedRes = sanitizeZeroAnlasCachedVibes([
      { cache_secret_key: validKey, data: fakePngB64, strength: 0.3 },
      { cache_secret_key: validKey, data: fakeJpegB64, strength: 0.3 },
      { cache_secret_key: validKey, data: fakeWebpB64, strength: 0.3 },
      { cache_secret_key: validKey, data: fakeDataUrl, strength: 0.3 },
      { cache_secret_key: 'not-64-hex', data: sanitizedReal[0].data, strength: 0.3 },
      { cache_secret_key: validKey, data: sanitizedReal[0].data, strength: 2.5 },
      { cache_secret_key: validKey, data: 'QUJDRA==', strength: 0.3 },
    ]);
    assert.equal(blockedRes.length, 0, 'Must reject all disguised raw images, data URLs, invalid keys, short data & out-of-range strengths');

    const clampedFive = sanitizeZeroAnlasCachedVibes([...bundledPackRaw.slots, bundledPackRaw.slots[0]]);
    assert.equal(clampedFive.length, 4, 'Must strictly clamp pre-encoded vibes to <= 4 free slots');

    // 3) buildNaiRequestBody + generateIllustrationWithNai with st41 lazy loader
    const loadedPack = await loadBundledVibePack('nc-4master-v45');
    assert.equal(loadedPack.length, 4);
    const directBody = buildNaiRequestBody(
      st41,
      '1girl, test',
      'lowres',
      { width: 832, height: 1216, steps: 28, n_samples: 1, seed: 12345 },
      [],
      [],
      loadedPack
    );
    assert.equal(directBody.parameters.reference_image_multiple_cached.length, 4);
    assert.deepEqual(directBody.parameters.reference_strength_multiple, [0.28, 0.25, 0.26, 0.21]);
    assert.equal(directBody.parameters.normalize_reference_strength_multiple, false);
    assert.equal('reference_image_multiple' in directBody.parameters, false);
    assert.equal('reference_information_extracted_multiple' in directBody.parameters, false);

    // Ensure V5 style never attaches V4.5 cached vibes
    const v5BodyNoVibe = buildNaiRequestBody(
      v5Style,
      '1girl, test',
      'lowres',
      { width: 832, height: 1216, steps: 28, n_samples: 1, seed: 12345 },
      [],
      [],
      loadedPack
    );
    assert.equal('reference_image_multiple_cached' in v5BodyNoVibe.parameters, false);

    resetBundledVibePackCacheForTest();
    let capturedVibeReqBody = null;
    const vibeMockFetch = async (url, opts) => {
      const u = String(url);
      if (u.includes('/ai/generate-image')) {
        capturedVibeReqBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => rawPng.buffer.slice(rawPng.byteOffset, rawPng.byteOffset + rawPng.byteLength),
        };
      }
      if (u.includes('/api/images/upload')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ path: '/user/images/Test/lni_vibe_test.png' }),
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    await generateIllustrationWithNai({
      scenePrompt: '1girl, warm lamp bedroom',
      orientation: 'portrait',
      style: st41,
      settings: {
        ...DEFAULT_SETTINGS,
        naiBaseUrl: 'https://api.novelai.net',
        naiApiKey: 'test-ascii-key-12345',
        zeroAnlasLock: true,
      },
      seed: 20261901,
      ctx: ctxChatB,
      fetchImpl: vibeMockFetch,
    });
    assert.ok(capturedVibeReqBody, 'Expected generateIllustrationWithNai to send request');
    assert.equal(capturedVibeReqBody.model, 'nai-diffusion-4-5-full');
    assert.equal(capturedVibeReqBody.parameters.reference_image_multiple_cached.length, 4);
    assert.deepEqual(
      capturedVibeReqBody.parameters.reference_strength_multiple,
      [0.28, 0.25, 0.26, 0.21]
    );
    assert.equal(capturedVibeReqBody.parameters.normalize_reference_strength_multiple, false);
    assert.equal('reference_image_multiple' in capturedVibeReqBody.parameters, false);
    assert.equal('reference_information_extracted_multiple' in capturedVibeReqBody.parameters, false);

    // 4) parseImportedStylePackJson preserves 4 cachedVibes slots & strips invalid/V5 vibes
    const portableImportPackJson = JSON.stringify({
      schemaVersion: 2,
      exportedAt: '2026-12-30T00:00:00Z',
      styles: [
        {
          ...st41,
          cachedVibes: [...bundledPackRaw.slots, { cache_secret_key: validKey, data: fakePngB64, strength: 0.4 }],
        },
        {
          id: 'v5_should_strip_vibes',
          name: 'V5不应带V45缓存Vibe',
          engine: 'v5',
          prefixPrompt: 'year 2025',
          vibePackId: 'nc-4master-v45',
          cachedVibes: bundledPackRaw.slots,
        },
      ],
    });
    const importedVibeCards = parseImportedStylePackJson(portableImportPackJson);
    assert.equal(importedVibeCards.length, 2);
    const importedSt41 = importedVibeCards.find((c) => c.id === 'imp_st41-nc-4vibe-warmcel-v45');
    assert.ok(importedSt41, 'Imported st41 card must be parsed with imp_ prefix on builtin id conflict');
    assert.equal(importedSt41.vibePackId, 'nc-4master-v45');
    assert.equal(importedSt41.cachedVibes.length, 4, 'Imported st41 card must retain 4 valid cachedVibes slots');
    assert.deepEqual(
      importedSt41.cachedVibes.map((s) => s.strength),
      [0.28, 0.25, 0.26, 0.21]
    );
    const importedV5Strip = importedVibeCards.find((c) => c.id === 'v5_should_strip_vibes');
    assert.equal('cachedVibes' in importedV5Strip, false, 'V5 imported cards must omit V4.5 cachedVibes');
    assert.equal('vibePackId' in importedV5Strip, false, 'V5 imported cards must omit V4.5 vibePackId');

    // Also verify actual local archive import JSON if present on this workstation
    const localArchiveImportPath = path.join(
      path.parse(ROOT_DIR).root,
      'AntigravityData',
      '画图',
      '暖灯微醺湿肤平涂_V45四槽0点数Vibe画风包_20261230',
      'luker_nai_illustrator_st41_warmcel_4vibe_import.json'
    );
    if (fs.existsSync(localArchiveImportPath)) {
      const archiveParsed = parseImportedStylePackJson(fs.readFileSync(localArchiveImportPath, 'utf8'));
      assert.equal(archiveParsed.length, 1);
      assert.equal(archiveParsed[0].cachedVibes.length, 4);
      assert.deepEqual(
        archiveParsed[0].cachedVibes.map((s) => s.strength),
        [0.28, 0.25, 0.26, 0.21]
      );
    }

    console.log('[29/29] v1.7.4 R18 toggle-off sync, touchStyleRecent vs recordStyleUsage, usage pill long-press reset & chatStyleId gallery filter...');
    const v174ExtSettings = {};
    const v174Chat = [
      { is_user: false, mes: '开场白' },
      {
        is_user: false,
        name: 'Grace',
        swipe_id: 0,
        mes: '第一楼双图记录',
        extra: {
          luker_nai: {
            '0': {
              shots: [
                {
                  id: 's174_a',
                  shotIndex: 1,
                  titleZh: '瓷感日常镜',
                  engine: 'v5',
                  styleId: 'takaki-v5-porcelain',
                  imageUrl: '/user/images/Grace/lni_v174_f1_a.png',
                },
                {
                  id: 's174_b',
                  shotIndex: 2,
                  titleZh: '厚涂光影镜',
                  engine: 'v5',
                  styleId: 'iflove-v5-ask-freng',
                  imageUrl: '/user/images/Grace/lni_v174_f1_b.png',
                },
              ],
            },
          },
        },
      },
      {
        is_user: false,
        name: 'Grace',
        swipe_id: 0,
        mes: '第二楼单图记录',
        extra: {
          luker_nai: {
            '0': {
              shots: [
                {
                  id: 's174_c',
                  shotIndex: 1,
                  titleZh: '第二楼瓷感镜',
                  engine: 'v5',
                  styleId: 'takaki-v5-porcelain',
                  imageUrl: '/user/images/Grace/lni_v174_f2_c.png',
                },
              ],
            },
          },
        },
      },
    ];
    globalThis.SillyTavern = {
      getContext: () => ({
        chatId: 'Grace - v174-regression',
        getCurrentChatId: () => 'Grace - v174-regression',
        characterId: 0,
        characters: [{ name: 'Grace', avatar: 'Grace.png' }],
        chat: v174Chat,
        extensionSettings: v174ExtSettings,
        saveSettingsDebounced: () => {},
        saveChatDebounced: () => {},
      }),
    };
    const v174GalleryToasts = [];
    initGalleryDrawer({
      onToast: (msg, type) => v174GalleryToasts.push({ msg, type }),
    });
    const v174OpenedOpts = [];
    setGalleryOpener((opts) => {
      v174OpenedOpts.push(opts);
      openGalleryDrawer(opts);
    });

    // 1) toggleExplicitStyleTarget: enable -> toggle off same -> switch to another & enable; DOM sync when disabled
    saveSettings({
      ...DEFAULT_SETTINGS,
      explicitAutoStyleEnabled: false,
      explicitStyleId: 'ba01-ratatatat74-v45',
      pinnedStyleIds: [],
      styleUsageMeta: {},
    });
    openWorkbenchDrawer('styles');
    const styleListInit = mockDoc.getElementById('lni-sheet-overlay').querySelector('#lni-main-style-list');
    assert.equal(
      styleListInit.querySelectorAll('.lni-style-explicit-btn.is-selected').length,
      0,
      'When explicitAutoStyleEnabled is false, NO style card may highlight .lni-style-explicit-btn.is-selected'
    );
    assert.equal(styleListInit.innerHTML.includes('R18 专属 ×'), false);

    const toggleMissing = toggleExplicitStyleTarget('non_existent_style_id');
    assert.equal(toggleMissing, null);

    const toggleOn1 = toggleExplicitStyleTarget('ba01-ratatatat74-v45');
    assert.equal(toggleOn1.active, true);
    assert.equal(getSettings().explicitAutoStyleEnabled, true);
    assert.equal(getSettings().explicitStyleId, 'ba01-ratatatat74-v45');

    const toggleOff1 = toggleExplicitStyleTarget('ba01-ratatatat74-v45');
    assert.equal(toggleOff1.active, false);
    assert.equal(getSettings().explicitAutoStyleEnabled, false);

    const toggleSwitch = toggleExplicitStyleTarget('ba02-terasumc-v45');
    assert.equal(toggleSwitch.active, true);
    assert.equal(getSettings().explicitAutoStyleEnabled, true);
    assert.equal(getSettings().explicitStyleId, 'ba02-terasumc-v45');

    // DOM click toggle-on -> click same button to toggle-off -> click another to switch & enable
    renderWorkbenchContent({ resetScroll: false });
    const styleListAfterSwitch = mockDoc.getElementById('lni-sheet-overlay').querySelector('#lni-main-style-list');
    const selectedExpBtns = styleListAfterSwitch.querySelectorAll('.lni-style-explicit-btn.is-selected');
    assert.equal(selectedExpBtns.length, 1);
    assert.equal(selectedExpBtns[0].getAttribute('data-lni-set-explicit-style'), 'ba02-terasumc-v45');
    assert.equal(selectedExpBtns[0].getAttribute('aria-pressed'), 'true');
    assert.equal(selectedExpBtns[0].textContent, 'R18 专属 ×');

    // Click same R18 button in DOM -> turns off
    selectedExpBtns[0].click();
    assert.equal(getSettings().explicitAutoStyleEnabled, false);
    assert.equal(
      mockDoc.getElementById('lni-sheet-overlay').querySelector('#lni-main-style-list').querySelectorAll('.lni-style-explicit-btn.is-selected').length,
      0,
      'Clicking active R18 button again must clear all .is-selected highlights'
    );

    // Click another style's R18 button -> switches and activates without incrementing usage count
    const targetExpBtn = mockDoc
      .getElementById('lni-sheet-overlay')
      .querySelector('#lni-main-style-list')
      .querySelector('[data-lni-set-explicit-style="ba01-ratatatat74-v45"]');
    assert.ok(targetExpBtn);
    targetExpBtn.click();
    assert.equal(getSettings().explicitAutoStyleEnabled, true);
    assert.equal(getSettings().explicitStyleId, 'ba01-ratatatat74-v45');
    assert.equal(Number(getSettings().styleUsageMeta?.['ba01-ratatatat74-v45']?.count || 0), 0);

    // 2) touchStyleRecent vs recordStyleUsage vs resetStyleUsageCount + hydrateSettings count === 0 preservation
    saveSettings({
      ...DEFAULT_SETTINGS,
      pinnedStyleIds: [],
      styleUsageMeta: {},
      explicitAutoStyleEnabled: false,
    });
    const t1 = touchStyleRecent('iflove-v5-ask-freng', 5000);
    const t2 = touchStyleRecent('iflove-v5-ask-freng', 6000);
    const t3 = touchStyleRecent('iflove-v5-ask-freng', 7000);
    assert.equal(t1.count, 0);
    assert.equal(t2.count, 0);
    assert.equal(t3.count, 0);
    assert.ok(t3.lastUsedAt >= 7000);
    assert.equal(
      hydrateSettings({ styleUsageMeta: { 'iflove-v5-ask-freng': { lastUsedAt: 7000, count: 0 } } }).styleUsageMeta['iflove-v5-ask-freng'].count,
      0,
      'hydrateSettings must preserve count === 0 when lastUsedAt > 0'
    );
    const recentAfterTouch = getSortedStyles(getSettings(), { category: 'pinned_recent' });
    assert.equal(
      recentAfterTouch.some((s) => s.id === 'iflove-v5-ask-freng'),
      true,
      'Style with lastUsedAt > 0 and count === 0 must still appear in pinned_recent'
    );

    renderWorkbenchContent({ resetScroll: false });
    const listAfterTouch = mockDoc.getElementById('lni-sheet-overlay').querySelector('#lni-main-style-list');
    assert.equal(
      listAfterTouch.querySelector('[data-lni-style-chat-shots="iflove-v5-ask-freng"]'),
      null,
      'Style with count === 0 must NOT render .lni-style-usage-btn'
    );

    // applyStyleFromInspector also uses touchStyleRecent and must NEVER increment count
    applyStyleFromInspector('iflove-v5-ask-freng');
    assert.equal(Number(getSettings().styleUsageMeta['iflove-v5-ask-freng']?.count || 0), 0);

    // recordStyleUsage increments count strictly and renders 已画 X 张
    recordStyleUsage('iflove-v5-ask-freng', 8000);
    recordStyleUsage('iflove-v5-ask-freng', 9000);
    assert.equal(getSettings().styleUsageMeta['iflove-v5-ask-freng'].count, 2);
    renderWorkbenchContent({ resetScroll: false });
    const listAfterRecord = mockDoc.getElementById('lni-sheet-overlay').querySelector('#lni-main-style-list');
    const usagePill = listAfterRecord.querySelector('[data-lni-style-chat-shots="iflove-v5-ask-freng"]');
    assert.ok(usagePill, 'Style with count > 0 must render .lni-style-usage-btn');
    assert.equal(usagePill.textContent, '已画 2 张');

    // Clicking card directly selects style & touches recent WITHOUT incrementing count
    const cardEl = listAfterRecord.querySelector('[data-lni-select-style="iflove-v5-ask-freng"]');
    assert.ok(cardEl);
    cardEl.click();
    assert.equal(getSettings().activeStyleId, 'iflove-v5-ask-freng');
    assert.equal(getSettings().styleUsageMeta['iflove-v5-ask-freng'].count, 2, 'Clicking style card must NEVER increment count');

    // Clicking [data-lni-style-chat-shots] capsule must NOT bubble to card or increment count, and opens chat gallery filtered by style
    const usagePill2 = mockDoc
      .getElementById('lni-sheet-overlay')
      .querySelector('#lni-main-style-list')
      .querySelector('[data-lni-style-chat-shots="iflove-v5-ask-freng"]');
    assert.ok(usagePill2);
    usagePill2.click();
    assert.equal(getSettings().styleUsageMeta['iflove-v5-ask-freng'].count, 2, 'Clicking usage capsule must NEVER increment count');
    assert.equal(v174OpenedOpts.length, 1);
    assert.equal(v174OpenedOpts[0].source, 'chat');
    assert.equal(v174OpenedOpts[0].chatStyleId, 'iflove-v5-ask-freng');
    assert.equal(mockDoc.getElementById('lni-sheet-overlay').hidden, true, 'Short-tap usage pill must close workbench');

    // Check filtered gallery DOM: only floor #1 shot B (iflove-v5-ask-freng) is rendered, floor #2 is excluded
    const galOverlayV174 = mockDoc.getElementById('lni-gallery-overlay');
    const galStickyV174 = galOverlayV174.querySelector('#lni-gallery-sticky-bar');
    const galBodyV174 = galOverlayV174.querySelector('#lni-gallery-body');
    assert.equal(getGalleryStateForTest().chatStyleFilterId, 'iflove-v5-ask-freng');
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f1_b.png'), true, 'Filtered gallery must include matching style shot');
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f1_a.png'), false, 'Filtered gallery must exclude non-matching shot on same floor');
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f2_c.png'), false, 'Filtered gallery must exclude non-matching floor #2');
    assert.equal(galStickyV174.innerHTML.includes('#2 ('), false, 'Floor pills must omit floors empty after style filter');
    const clearChipBtn = galStickyV174.querySelector('#lni-gal-clear-chat-style-chip');
    assert.ok(clearChipBtn, 'Filtered chat gallery must render #lni-gal-clear-chat-style-chip');
    assert.equal(clearChipBtn.textContent.startsWith('画风：'), true);
    assert.equal(clearChipBtn.textContent.endsWith('×'), false, 'Close icon must not live at end of truncating text span');
    assert.match(
      galStickyV174.innerHTML,
      /<button[^>]*id="lni-gal-clear-chat-style-chip"[^>]*>\s*<span class="lni-gal-style-chip-text">画风：[^<]+<\/span>\s*<i class="fa-solid fa-xmark" aria-hidden="true"><\/i>\s*<\/button>/,
      'Chat style filter chip must place fa-xmark outside .lni-gal-style-chip-text so 360px ellipsis never clips it'
    );

    // Clicking #lni-gal-clear-chat-style-chip clears filter and restores all 3 chat shots
    clearChipBtn.click();
    assert.equal(getGalleryStateForTest().chatStyleFilterId, '');
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f1_a.png'), true);
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f1_b.png'), true);
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f2_c.png'), true);

    // Filtered empty state with count > 0 exposes clear & reset count buttons
    recordStyleUsage('ba03-asanagi-v5', 9500);
    openGalleryDrawer({ source: 'chat', chatStyleId: 'ba03-asanagi-v5' });
    assert.equal(galBodyV174.innerHTML.includes('当前聊天暂无此画风生成的插图'), true);
    assert.equal(galBodyV174.innerHTML.includes('该画风累计记录可能来自其他聊天或旧版切换计数'), true);
    assert.ok(galBodyV174.querySelector('#lni-gal-chat-clear-style'));
    const emptyResetBtn = galBodyV174.querySelector('#lni-gal-chat-reset-style-count');
    assert.ok(emptyResetBtn, 'Empty state must render #lni-gal-chat-reset-style-count when count > 0');
    emptyResetBtn.click();
    assert.equal(getSettings().styleUsageMeta['ba03-asanagi-v5'].count, 0, 'Empty state reset button must zero usage count');
    assert.ok(getSettings().styleUsageMeta['ba03-asanagi-v5'].lastUsedAt > 0, 'Reset must preserve lastUsedAt');
    assert.equal(
      v174GalleryToasts.some((t) => t.msg === '已归零该画风生图计数' && t.type === 'info'),
      true
    );
    assert.equal(galBodyV174.querySelector('#lni-gal-chat-reset-style-count'), null, 'Reset button disappears after count hits 0');

    // Re-open gallery normally without chatStyleId -> resets chatStyleFilterId and displays all chat shots
    openGalleryDrawer({ source: 'chat', chatStyleId: 'ba03-asanagi-v5' });
    assert.equal(getGalleryStateForTest().chatStyleFilterId, 'ba03-asanagi-v5');
    openGalleryDrawer({ source: 'chat' });
    assert.equal(getGalleryStateForTest().chatStyleFilterId, '', 'Normal chat gallery open must reset leftover chatStyleFilterId');
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f1_a.png'), true);
    assert.equal(galBodyV174.innerHTML.includes('lni_v174_f2_c.png'), true);

    // 3) Direct resetStyleUsageCount unit check & long-press (>=520ms) reset in workbench DOM (suppressing follow-up click)
    const resetRes = resetStyleUsageCount('iflove-v5-ask-freng');
    assert.equal(resetRes.count, 0);
    assert.ok(resetRes.lastUsedAt > 0);
    assert.equal(
      getSortedStyles(getSettings(), { category: 'pinned_recent' }).some((s) => s.id === 'iflove-v5-ask-freng'),
      true,
      'After resetStyleUsageCount, style must retain lastUsedAt sorting in pinned_recent'
    );
    assert.equal(resetStyleUsageCount('never_used_style_id'), null);

    recordStyleUsage('iflove-v5-ask-freng', 10000);
    saveSettings({ ...getSettings(), activeStyleId: 'takaki-v5-porcelain' });
    openWorkbenchDrawer('styles');
    const lpUsageBtn = mockDoc
      .getElementById('lni-sheet-overlay')
      .querySelector('#lni-main-style-list')
      .querySelector('[data-lni-style-chat-shots="iflove-v5-ask-freng"]');
    assert.ok(lpUsageBtn);
    const opensBeforeLp = v174OpenedOpts.length;
    // Drag > 10px cancels long press
    lpUsageBtn.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 10, clientY: 10, stopPropagation() {} });
    lpUsageBtn.dispatchEvent({ type: 'pointermove', clientX: 28, clientY: 10 });
    await new Promise((r) => setTimeout(r, 560));
    lpUsageBtn.dispatchEvent({ type: 'pointerup', button: 0, clientX: 28, clientY: 10, stopPropagation() {} });
    assert.equal(getSettings().styleUsageMeta['iflove-v5-ask-freng'].count, 1, 'Moving >10px must cancel long-press reset');

    // Genuine stationary 520ms+ long press resets count, suppresses synthetic follow-up click & guards ghost click on parent card
    let endPressPrevented = false;
    lpUsageBtn.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 10, clientY: 10, stopPropagation() {} });
    await new Promise((r) => setTimeout(r, 560));
    lpUsageBtn.dispatchEvent({
      type: 'pointerup',
      button: 0,
      clientX: 10,
      clientY: 10,
      cancelable: true,
      preventDefault() {
        endPressPrevented = true;
      },
      stopPropagation() {},
    });
    assert.equal(endPressPrevented, true, 'endPress must call preventDefault on cancelable event after long-press');
    lpUsageBtn.click();
    assert.equal(getSettings().styleUsageMeta['iflove-v5-ask-freng'].count, 0, '520ms long-press must zero style usage count');
    assert.equal(v174OpenedOpts.length, opensBeforeLp, 'Synthetic click after long-press must be suppressed and not open gallery');
    const patchedListAfterLp = mockDoc.getElementById('lni-sheet-overlay').querySelector('#lni-main-style-list');
    assert.equal(
      patchedListAfterLp.querySelector('[data-lni-style-chat-shots="iflove-v5-ask-freng"]'),
      null,
      'Patched style list must remove usage pill once count reaches 0'
    );
    const parentCardAfterLp = patchedListAfterLp.querySelector('[data-lni-select-style="iflove-v5-ask-freng"]');
    assert.ok(parentCardAfterLp);
    parentCardAfterLp.click();
    assert.equal(
      getSettings().activeStyleId,
      'takaki-v5-porcelain',
      'Ghost click on parent .lni-style-item immediately after long-press reset must NOT switch activeStyleId'
    );

    // 4) CSS assertions for v1.7.4 pill buttons & mobile touch target expansion
    const v174Css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
    assert.equal(v174Css.includes('.lni-style-usage-btn'), true);
    assert.equal(v174Css.includes('.lni-style-usage-btn::after'), true);
    assert.equal(v174Css.includes('inset: -7px -2px;'), true);
    assert.equal(v174Css.includes('touch-action: manipulation;'), true);
    assert.equal(v174Css.includes('.lni-style-usage-tag'), false, 'Legacy non-interactive .lni-style-usage-tag CSS must be replaced');

    resetBundledVibePackCacheForTest();
    resetV45CleanVaultCacheForTest();
    resetGalleryStateForTest();
    resetAgyTrialsVaultCacheForTest();
    resetExternalVaultCacheForTest();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevST === undefined) delete globalThis.SillyTavern;
    else globalThis.SillyTavern = prevST;
    if (prevBus === undefined) delete globalThis.__LUKER_TOP_STATUS_BAR__;
    else globalThis.__LUKER_TOP_STATUS_BAR__ = prevBus;
  }

  console.log('\n[ALL 29 TEST SUITES PASSED] Zero errors.');
}

runAllTests().catch((err) => {
  console.error('[TEST FAILURE]', err);
  process.exit(1);
});
