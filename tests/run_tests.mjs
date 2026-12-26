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
  saveSettings,
} from '../src/config.js';
import {
  buildDirectorMessages,
  parseSsePayload,
  purifyAndIndexFloorProse,
  sanitizeGeneratedScenePrompt,
} from '../src/director.js';
import {
  assembleNaiPrompts,
  enforceZeroAnlasParameters,
  resolveEffectiveStyleForGeneration,
} from '../src/nai_client.js';
import {
  clearWorldbookAnchorCache,
  collectWorldbookAppearanceContext,
  SHEEN_APPEARANCE_BASELINE,
} from '../src/worldbook_anchors.js';
import {
  clearSlot,
  getSlots,
  getTopStatusBus,
  setSlot,
} from '../src/top_status_bus.js';
import {
  AGY_TRIALS_CATALOG,
  AGY_TRIALS_FOLDER,
  resolveAgyTrialImageUrl,
} from '../src/data/agy_trials_catalog.js';
import {
  collectChatGalleryGroups,
  filterAgyCatalog,
} from '../src/gallery_drawer.js';
import {
  initFloorRenderer,
  syncFloorButton,
} from '../src/floor_renderer.js';
import {
  mountExtensionSettingsSummary,
  openWorkbenchDrawer,
  renderWorkbenchContent,
} from '../src/ui_drawer.js';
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

  console.log('[8/8] v1.2.0 manifest branding, settings defaults & hydrateSettings boundary fallback...');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  assert.equal(manifest.display_name, '🎨 CN的文生图插件');
  assert.equal(manifest.version, '1.2.0');
  assert.equal(pkg.version, '1.2.0');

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
  assert.equal(styleSrc.includes('has-shots::after'), false, 'Floor button numeric badge CSS must be removed');
  assert.equal(styleSrc.includes('#lni-top-progress-bar'), false, 'Legacy single top progress bar CSS must be removed');

  console.log('[9/13] Shared top_status_bus singleton, 1/2/3 ordering, data-count transitions & hide...');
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
          sheet.className = 'lni-bottom-sheet';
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
            sheet.appendChild(closeBtn);
            sheet.appendChild(tabs);
            sheet.appendChild(body);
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
          for (const valOpt of ['classic', 'agy_five_slot']) {
            const b = new MockElement('button');
            b.className = 'lni-seg-btn';
            b.setAttribute('data-lni-seg', 'promptAssemblyMode');
            b.setAttribute('data-value', valOpt);
            this.appendChild(b);
          }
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
      contains(target) {
        if (target === this) return true;
        return this.children.some((c) => c.contains(target));
      }
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      }
      dispatchEvent(evt) {
        const list = this.listeners.get(evt.type) || [];
        for (const fn of list) {
          fn(evt);
        }
      }
      matchesSimple(sel) {
        const s = sel.trim();
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.')) return this.classList.contains(s.slice(1));
        const attrEq = s.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
        if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
        const attrHas = s.match(/^\[([a-zA-Z0-9_-]+)\]$/);
        if (attrHas) return this.hasAttribute(attrHas[1]);
        return false;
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
    assert.equal(busA.version, 1);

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

    // Verify all 3 repos ship byte-identical top_status_bus.js
    const busNai = fs.readFileSync(path.join(ROOT_DIR, 'src/top_status_bus.js'), 'utf8');
    const busSigea = fs.readFileSync(path.resolve(ROOT_DIR, '../Sigea-world/modules/top_status_bus.js'), 'utf8');
    const busVde = fs.readFileSync(path.resolve(ROOT_DIR, '../Vanessa-Desire-Engine/modules/top_status_bus.js'), 'utf8');
    assert.equal(busNai, busSigea, 'Sigea-world top_status_bus.js must match byte-for-byte');
    assert.equal(busNai, busVde, 'Vanessa-Desire-Engine top_status_bus.js must match byte-for-byte');

    console.log('[10/13] Classic (default) vs AGY 5-slot weighted assembly & multi-girl UC exemption...');
    assert.equal(DEFAULT_SETTINGS.promptAssemblyMode, 'classic');
    assert.equal(DEFAULT_SETTINGS.enhanceCharacterAndPurify, false);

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

    console.log('[11/13] enhanceCharacterAndPurify positive/negative samples & worldbook anchor lookup...');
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

    console.log('[12/13] AGY trials catalog integrity & filtering...');
    assert.equal(AGY_TRIALS_FOLDER, 'luker_agy_trials');
    assert.equal(AGY_TRIALS_CATALOG.length, 326);
    assert.equal(AGY_TRIALS_CATALOG.filter((x) => x.suite === 'v45_64').length, 64);
    assert.equal(AGY_TRIALS_CATALOG.filter((x) => x.suite === 'bench_4m').length, 256);
    assert.equal(AGY_TRIALS_CATALOG.filter((x) => x.suite === 'takaki_init').length, 6);
    assert.equal(AGY_TRIALS_CATALOG.filter((x) => x.reusedBaseline).length, 32);
    const catalogSerialized = JSON.stringify(AGY_TRIALS_CATALOG);
    assert.equal(/C:\\\\|C:\/|\/Users\/|pst-[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{16,}/.test(catalogSerialized), false);
    assert.equal(catalogSerialized.includes('\uff01'), false);
    assert.equal(
      resolveAgyTrialImageUrl(AGY_TRIALS_CATALOG[0].filename),
      `/user/images/luker_agy_trials/${AGY_TRIALS_CATALOG[0].filename}`
    );
    assert.equal(filterAgyCatalog({ group: '4n', engine: 'v5', floor: 2 }).length, 1);

    console.log('[13/13] UI drawer scrollTop preservation, 1-click ext bar, badge-free floor btn & gallery collector...');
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

    // Floor button: no data-shot-count attribute, keeps has-shots, long press calls onOpenGallery
    let openedGalleryTarget = null;
    initFloorRenderer({
      onOpenGallery: (opts) => {
        openedGalleryTarget = opts;
      },
    });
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
    assert.equal(floorBtn.title, '短按重绘整层楼插图（长按打开生图图库）');

    // Trigger 520ms long press -> opens gallery targeted to floor 1
    floorBtn.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 10, clientY: 10 });
    await new Promise((r) => setTimeout(r, 560));
    assert.deepEqual(openedGalleryTarget, { targetMesId: 1 });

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

  console.log('\n[ALL 13 TEST SUITES PASSED] Zero errors.');
}

runAllTests().catch((err) => {
  console.error('[TEST FAILURE]', err);
  process.exit(1);
});
