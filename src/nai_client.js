import {
  ZERO_ANLAS_RESOLUTIONS,
  computeChatScopeTag,
  findStyleById,
  getContextSafe,
  getCurrentCharacterName,
  normalizeBaseUrl,
  sanitizeFolderName,
} from './config.js';
import { pruneContradictoryCharNeg } from './director.js';
import { generateThumbDataUrlFromBytes, putCachedThumb } from './thumb_cache.js';
import {
  extractFirstPngFromZipOrRaw,
  sanitizeNaiWeightColons,
  splitTopLevelTags,
  uint8ToBase64,
} from './zip_png.js';

export { sanitizeNaiWeightColons };

const MULTI_GIRL_UC_EXEMPT_TOKENS = new Set([
  '2girls',
  'multiple girls',
  '3girls',
  '4girls',
  '5girls',
  '6+girls',
  'extra characters',
  'other people',
  'background people',
]);

function cleanSlot(text, stripOuterWeights = false) {
  let out = String(text || '')
    .replace(/[\r\n]+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripOuterWeights) {
    out = out
      .replace(/[+-]?\d+(?:\.\d+)?::/g, '')
      .replace(/::/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return out.replace(/^[,\s]+|[,\s]+$/g, '').trim();
}

function injectRatingIntoPrefix(prefixPrompt, ratingTag) {
  const raw = String(prefixPrompt || '').trim();
  if (!raw) return ratingTag;
  if (/\b(?:nsfw|sensual)\b/i.test(raw)) return raw;
  if (/\byear[ _]2025\b/i.test(raw)) {
    return raw.replace(/(\byear[ _]2025\b)/i, `$1, ${ratingTag}`);
  }
  return `${raw}, ${ratingTag}`;
}

function stripMultiGirlTagsFromUc(ucText) {
  const tokens = splitTopLevelTags(ucText);
  const kept = [];
  for (const tok of tokens) {
    const norm = String(tok || '')
      .toLowerCase()
      .replace(/^[+-]?\d+(?:\.\d+)?::/, '')
      .replace(/::$/, '')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!norm) continue;
    if (MULTI_GIRL_UC_EXEMPT_TOKENS.has(norm)) continue;
    kept.push(tok);
  }
  return kept.join(', ');
}

export function assembleNaiPrompts({
  effectiveStyle,
  scenePrompt = '',
  shot = null,
  settings = {},
  floorText = '',
} = {}) {
  const prefix = String(effectiveStyle?.prefixPrompt || '').trim();
  const suffix = String(effectiveStyle?.suffixPrompt || '').trim();
  const isV4MultiChar =
    settings?.promptAssemblyMode === 'v4_multi_char' &&
    shot &&
    !shot._manualPromptOverride &&
    Boolean(
      shot.cameraAndScene ||
        (Array.isArray(shot.charCaptions) && shot.charCaptions.length > 0)
    );
  const isFiveSlot =
    !isV4MultiChar &&
    settings?.promptAssemblyMode === 'agy_five_slot' &&
    shot &&
    Boolean(shot.camera || shot.characters || shot.action || shot.outfitProps);

  let fullPrompt = '';
  let charCaptions = [];
  let charNegativeCaptions = [];
  let fullUc = String(effectiveStyle?.negativePrompt || '').trim();

  if (isV4MultiChar) {
    const ratingTag = shot.isExplicit ? 'nsfw' : 'sensual';
    const isV5 =
      effectiveStyle?.engine === 'v5' ||
      /diffusion-5/i.test(String(effectiveStyle?.model || ''));
    const camScene = cleanSlot(shot.cameraAndScene || '', false);

    let prefixWithRating = '';
    if (isV5 && /^\s*fur\s+dataset\s*,?\s*/i.test(prefix)) {
      const restPrefix = prefix.replace(/^\s*fur\s+dataset\s*,?\s*/i, '').trim();
      prefixWithRating = ['fur dataset', injectRatingIntoPrefix(restPrefix, ratingTag)]
        .filter(Boolean)
        .join(', ');
    } else {
      prefixWithRating = injectRatingIntoPrefix(prefix, ratingTag);
    }

    fullPrompt = [prefixWithRating, camScene ? `1.22::${camScene}::` : '', suffix]
      .filter(Boolean)
      .join(', ');

    const validChars = (Array.isArray(shot.charCaptions) ? shot.charCaptions : []).filter(
      (c) => c && typeof c.caption === 'string' && c.caption.trim().length > 0
    );
    charCaptions = validChars.map((c) => ({
      char_caption: cleanSlot(c.caption, false),
      centers: [{ x: 0.5, y: 0.5 }],
    }));
    charNegativeCaptions = validChars.map((c) => ({
      char_caption: pruneContradictoryCharNeg(c.caption, cleanSlot(c.neg || '', true)),
      centers: [{ x: 0.5, y: 0.5 }],
    }));

    const allPos = [
      shot.cameraAndScene || '',
      ...validChars.map((c) => c.caption || ''),
      scenePrompt || '',
    ].join(', ');

    if (/\b(?:2girls|3girls|4girls|5girls|6\+girls|multiple[ _]girls|group)\b/i.test(allPos)) {
      fullUc = stripMultiGirlTagsFromUc(fullUc);
    } else if (/\b1girl\b/i.test(allPos)) {
      const extraGirls = [];
      if (!/\b2girls\b/i.test(fullUc)) extraGirls.push('2girls');
      if (!/\bmultiple[ _]girls\b/i.test(fullUc)) extraGirls.push('multiple girls');
      if (extraGirls.length > 0) {
        fullUc = fullUc ? `${fullUc}, ${extraGirls.join(', ')}` : extraGirls.join(', ');
      }
    }

    if (
      /\b(?:fellatio|deepthroat|deep throat|oral sex|penis in mouth)\b/i.test(allPos) &&
      !/\b(?:69|cunnilingus)\b/i.test(allPos)
    ) {
      const antiFlip = [];
      if (!/(?<![0-9])69(?![0-9])/.test(fullUc)) antiFlip.push('69');
      if (!/\bcunnilingus\b/i.test(fullUc)) antiFlip.push('cunnilingus');
      if (antiFlip.length > 0) {
        fullUc = fullUc ? `${fullUc}, ${antiFlip.join(', ')}` : antiFlip.join(', ');
      }
    }

    const antiPip = 'zoom layer, inset, picture-in-picture, cutout, horizontal split, two panels';
    if (!/\bpicture-in-picture\b/i.test(fullUc)) {
      fullUc = fullUc ? `${fullUc}, ${antiPip}` : antiPip;
    }

    const cleanSceneNeg = cleanSlot(shot.sceneNeg || '', true);
    if (cleanSceneNeg) {
      fullUc = fullUc ? `${fullUc}, ${cleanSceneNeg}` : cleanSceneNeg;
    }
  } else if (isFiveSlot) {
    const ratingTag = shot.isExplicit ? 'nsfw' : 'sensual';
    const cam = cleanSlot(shot.camera, true);
    const chars = cleanSlot(shot.characters, true);
    const act = cleanSlot(shot.action, false);
    const props = cleanSlot(shot.outfitProps, true);
    const isV5 =
      effectiveStyle?.engine === 'v5' ||
      /diffusion-5/i.test(String(effectiveStyle?.model || ''));

    if (isV5) {
      const hasFurLead = /^\s*fur\s+dataset\s*,?\s*/i.test(prefix);
      if (hasFurLead) {
        const restPrefix = prefix.replace(/^\s*fur\s+dataset\s*,?\s*/i, '').trim();
        const restPrefixWithRating = injectRatingIntoPrefix(restPrefix, ratingTag);
        fullPrompt = [
          'fur dataset',
          cam ? `2.2::${cam}::` : '',
          restPrefixWithRating,
          chars ? `1.8::${chars}::` : '',
          act,
          props ? `2.2::${props}::` : '',
          suffix,
        ]
          .filter(Boolean)
          .join(', ');
      } else {
        const prefixWithRating = injectRatingIntoPrefix(prefix, ratingTag);
        fullPrompt = [
          cam ? `2.2::${cam}::` : '',
          prefixWithRating,
          chars ? `1.8::${chars}::` : '',
          act,
          props ? `2.2::${props}::` : '',
          suffix,
        ]
          .filter(Boolean)
          .join(', ');
      }
    } else {
      const prefixWithRating = injectRatingIntoPrefix(prefix, ratingTag);
      fullPrompt = [
        cam ? `2.6::${cam}::` : '',
        chars ? `1.8::${chars}::` : '',
        prefixWithRating,
        act,
        props ? `2.2::${props}::` : '',
        suffix,
      ]
        .filter(Boolean)
        .join(', ');
    }

    const subjectText = `${shot?.characters || ''}, ${scenePrompt || ''}`;
    if (/\b(?:2girls|3girls|4girls|multiple[ _]girls)\b/i.test(subjectText)) {
      fullUc = stripMultiGirlTagsFromUc(fullUc);
    }
  } else {
    fullPrompt = [prefix, scenePrompt, suffix]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .join(', ');
  }

  if (settings?.enhanceCharacterAndPurify === true && !/胡/.test(String(floorText || ''))) {
    if (!/\bfacial\s+hair\b/i.test(fullUc)) {
      fullUc = fullUc
        ? `${fullUc}, facial hair, beard, mustache, stubble`
        : 'facial hair, beard, mustache, stubble';
    }
  }

  fullPrompt = sanitizeNaiWeightColons(fullPrompt);
  fullUc = sanitizeNaiWeightColons(fullUc);
  if (charCaptions.length > 0) {
    charCaptions = charCaptions.map((item) => ({
      ...item,
      char_caption: sanitizeNaiWeightColons(item.char_caption),
    }));
  }
  if (charNegativeCaptions.length > 0) {
    charNegativeCaptions = charNegativeCaptions.map((item) => ({
      ...item,
      char_caption: sanitizeNaiWeightColons(item.char_caption),
    }));
  }

  return { fullPrompt, fullUc, charCaptions, charNegativeCaptions };
}

const FORBIDDEN_ANLAS_FIELDS = [
  'reference_image_multiple',
  'reference_information_extracted_multiple',
  'reference_strength_multiple',
  'director_reference_images',
  'director_reference_descriptions',
  'director_reference_information_extracted',
  'director_reference_strength_values',
  'director_reference_secondary_strength_values',
];

const BUNDLED_VIBE_PACK_FILES = Object.freeze({
  'nc-4master-v45': './data/nc_v45_4vibe_pack.json',
});
const MAX_ZERO_ANLAS_CACHED_VIBES = 4;
const HEX64_RE = /^[0-9a-f]{64}$/i;
const PURE_BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

let cachedQuota = null;
let naiQueueTail = Promise.resolve();
const bundledVibePackCache = new Map();

function decodeBase64PrefixBytes(b64Str, maxBytes = 12) {
  const clean = String(b64Str || '').trim();
  if (!clean || !PURE_BASE64_RE.test(clean) || clean.length % 4 === 1) {
    return null;
  }
  const charsNeeded = Math.ceil(maxBytes / 3) * 4;
  const slice = clean.slice(0, Math.min(clean.length, charsNeeded));
  const padded = slice.length % 4 === 0 ? slice : slice + '='.repeat(4 - (slice.length % 4));
  try {
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      return Uint8Array.from(Buffer.from(padded, 'base64'));
    }
    if (typeof atob === 'function') {
      const bin = atob(padded);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    }
  } catch {
    return null;
  }
  return null;
}

function isRawImageHeaderBytes(bytes) {
  if (!bytes || bytes.length < 4) return false;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }
  // JPEG: FF D8
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return true;
  }
  // RIFF / WebP: "RIFF"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46
  ) {
    return true;
  }
  return false;
}

export function sanitizeZeroAnlasCachedVibes(rawSlots) {
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) return [];
  const valid = [];
  for (const item of rawSlots) {
    if (valid.length >= MAX_ZERO_ANLAS_CACHED_VIBES) break;
    if (!item || typeof item !== 'object') continue;

    const secretKeyRaw = typeof item.cache_secret_key === 'string' ? item.cache_secret_key.trim() : '';
    if (!HEX64_RE.test(secretKeyRaw)) continue;

    const dataRaw = typeof item.data === 'string' ? item.data.trim() : '';
    if (dataRaw.length < 128) continue;
    if (/^data:/i.test(dataRaw)) continue;
    if (/\s/.test(dataRaw)) continue;

    const prefixBytes = decodeBase64PrefixBytes(dataRaw, 12);
    if (!prefixBytes || prefixBytes.length < 8) continue;
    if (isRawImageHeaderBytes(prefixBytes)) continue;

    if (
      item.strength === null ||
      item.strength === undefined ||
      item.strength === '' ||
      typeof item.strength === 'boolean'
    ) {
      continue;
    }
    const strength = Number(item.strength);
    if (!Number.isFinite(strength) || strength < -2 || strength > 2) continue;

    valid.push({
      cache_secret_key: secretKeyRaw.toLowerCase(),
      data: dataRaw,
      strength,
    });
  }
  return valid;
}

export function resetBundledVibePackCacheForTest() {
  bundledVibePackCache.clear();
}

export async function loadBundledVibePack(packId, fetchImpl = globalThis.fetch) {
  const key = String(packId || '').trim();
  const relPath = BUNDLED_VIBE_PACK_FILES[key];
  if (!relPath) return [];
  if (bundledVibePackCache.has(key)) {
    return bundledVibePackCache.get(key);
  }

  const url = new URL(relPath, import.meta.url);
  const isNodeFileUrl =
    url.protocol === 'file:' &&
    typeof process !== 'undefined' &&
    Boolean(process?.versions?.node);

  let parsed = null;
  let fetchErr = null;
  if (typeof fetchImpl === 'function' && !(isNodeFileUrl && fetchImpl === globalThis.fetch)) {
    try {
      const res = await fetchImpl(url);
      if (res && res.ok) {
        parsed = await res.json();
      } else {
        fetchErr = new Error(`读取内置预编码 Vibe 特征包失败 (HTTP ${res?.status ?? 'ERR'})`);
      }
    } catch (err) {
      fetchErr = err;
    }
  }

  if (!parsed && isNodeFileUrl) {
    const { readFile } = await import('node:fs/promises');
    const rawText = await readFile(url, 'utf8');
    parsed = JSON.parse(rawText);
  }

  if (!parsed) {
    throw fetchErr || new Error(`无法加载内置预编码 Vibe 特征包: ${key}`);
  }

  const validSlots = sanitizeZeroAnlasCachedVibes(parsed?.slots);
  bundledVibePackCache.set(key, validSlots);
  return validSlots;
}

export function normalizeNaiBaseUrl(url) {
  let clean = normalizeBaseUrl(url);
  clean = clean.replace(/\/(ai\/generate-image|user\/subscription|api\/me\/quota)$/i, '');
  return clean.replace(/\/+$/, '');
}

export function isValidAsciiKey(key) {
  return typeof key === 'string' && key.length > 0 && /^[!-~]+$/.test(key.trim());
}

export function getCachedQuota() {
  return cachedQuota;
}

export function clearCachedQuota() {
  cachedQuota = null;
}

export async function fetchNaiQuota(naiBaseUrl, naiApiKey, fetchImpl = globalThis.fetch) {
  const base = normalizeNaiBaseUrl(naiBaseUrl);
  const key = String(naiApiKey || '').trim();
  if (!base) {
    throw new Error('尚未填写 NAI 接口地址');
  }
  if (!isValidAsciiKey(key)) {
    throw new Error('NAI API Key 格式无效，请填写可见 ASCII 字符密钥');
  }

  const headers = {
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
  };

  try {
    const res = await fetchImpl(`${base}/api/me/quota`, { method: 'GET', headers });
    if (res.ok) {
      const contentType = res.headers?.get?.('content-type') || '';
      const text = await res.text();
      if (contentType.includes('json') || text.trim().startsWith('{')) {
        const data = JSON.parse(text);
        if (data && data.fairQuota && typeof data.fairQuota === 'object') {
          const fq = data.fairQuota;
          const quota = {
            ok: true,
            source: 'fairQuota',
            anlas: Number(fq.anlasAvailable ?? 0),
            v5AvailablePct: fq.v5Available != null ? Number(fq.v5Available) : null,
            v5CapacityPct: Number(fq.v5Capacity ?? 50),
            tier: fq.tier != null ? Number(fq.tier) : null,
            fetchedAt: Date.now(),
            raw: data,
          };
          cachedQuota = quota;
          return quota;
        }
      }
    }
  } catch {
    // Fall back to official /user/subscription endpoint.
  }

  const subRes = await fetchImpl(`${base}/user/subscription`, { method: 'GET', headers });
  if (!subRes.ok) {
    throw new Error(`配额探测失败 (HTTP ${subRes.status})`);
  }
  const subData = await subRes.json();
  const fixedSteps = Number(subData?.trainingStepsLeft?.fixedTrainingStepsLeft || 0);
  const purchasedSteps = Number(subData?.trainingStepsLeft?.purchasedTrainingSteps || 0);
  const quota = {
    ok: true,
    source: 'official',
    anlas: fixedSteps + purchasedSteps,
    v5AvailablePct: null,
    v5CapacityPct: null,
    tier: Number(subData?.tier || 0),
    fetchedAt: Date.now(),
    raw: subData,
  };
  cachedQuota = quota;
  return quota;
}

function align64(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(64, Math.round(n / 64) * 64);
}

function mapAspectToSafeResolution(width, height) {
  const ratio = width / Math.max(1, height);
  if (ratio < 0.85) return ZERO_ANLAS_RESOLUTIONS.portrait;
  if (ratio > 1.55) return ZERO_ANLAS_RESOLUTIONS.cinema;
  if (ratio > 1.15) return ZERO_ANLAS_RESOLUTIONS.landscape;
  return ZERO_ANLAS_RESOLUTIONS.square;
}

export function enforceZeroAnlasParameters(params, zeroAnlasLock = true) {
  const next = { ...(params || {}) };
  let width = align64(next.width, 832);
  let height = align64(next.height, 1216);
  let steps = Math.max(1, Math.round(Number(next.steps || 28)));
  let nSamples = Math.max(1, Math.round(Number(next.n_samples || 1)));

  if (zeroAnlasLock !== false) {
    if (width * height > 1048576) {
      const safe = mapAspectToSafeResolution(width, height);
      width = safe.width;
      height = safe.height;
    }
    steps = Math.min(28, steps);
    nSamples = 1;
    next.sm = false;
    next.sm_dyn = false;
    for (const field of FORBIDDEN_ANLAS_FIELDS) {
      delete next[field];
    }
    if (width * height > 1048576 || steps > 28 || nSamples !== 1) {
      throw new Error('0 点数熔断锁校验失败，已阻止可能扣除点数的生图请求');
    }
  }

  next.width = width;
  next.height = height;
  next.steps = steps;
  next.n_samples = nSamples;
  return next;
}

export function resolveEffectiveStyleForGeneration(style, settings, latestQuota = null) {
  if (!style) {
    throw new Error('未找到可用的画风卡');
  }
  const policy = settings?.enginePolicy || 'auto_fallback';
  const reservePct = Number(settings?.v5MinReservePercent ?? 1.5);
  const fallbackCard =
    findStyleById(style.pairedFallbackId, settings) ||
    findStyleById('takaki-v45-gloss', settings);

  if (policy === 'v45_only') {
    if (style.engine === 'v5' && fallbackCard) {
      return { style: fallbackCard, fallbackReason: 'policy_v45_only' };
    }
    return { style, fallbackReason: '' };
  }

  if (style.engine === 'v5') {
    const pct = latestQuota?.v5AvailablePct;
    if (pct !== null && pct !== undefined && Number.isFinite(pct) && pct < reservePct) {
      if (policy === 'v5_only') {
        throw new Error('V5 周常剩余电量已低于保护阈值，已自动暂停以避免扣除点数');
      }
      if (fallbackCard) {
        return { style: fallbackCard, fallbackReason: 'low_v5_battery' };
      }
    }
  }

  return { style, fallbackReason: '' };
}

export function resolveResolutionForShot(orientation, settings) {
  const mode = settings?.orientationMode || 'auto';
  const key = mode !== 'auto' ? mode : orientation || 'portrait';
  return ZERO_ANLAS_RESOLUTIONS[key] || ZERO_ANLAS_RESOLUTIONS.portrait;
}

export function enqueueNaiTask(taskFn) {
  const run = naiQueueTail.then(() => taskFn());
  naiQueueTail = run.catch(() => {});
  return run;
}

function createAbortError(message = '已中止生图任务') {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

function isAbortError(err, signal = null) {
  return Boolean(signal?.aborted || err?.name === 'AbortError');
}

function sleep(ms, signal = null) {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

export function buildNaiRequestBody(
  effectiveStyle,
  fullPrompt,
  fullUc,
  safeParams,
  charCaptions = [],
  charNegativeCaptions = [],
  resolvedCachedVibes = null
) {
  const isV5 =
    effectiveStyle.engine === 'v5' ||
    /diffusion-5/i.test(String(effectiveStyle.model || ''));
  const params = {
    params_version: isV5 ? 4 : 3,
    width: safeParams.width,
    height: safeParams.height,
    scale: Number(effectiveStyle.params?.scale ?? 5.0),
    sampler: String(effectiveStyle.params?.sampler || 'k_euler_ancestral'),
    steps: safeParams.steps,
    n_samples: safeParams.n_samples,
    ucPreset: 4,
    qualityToggle: false,
    sm: false,
    sm_dyn: false,
    dynamic_thresholding: false,
    controlnet_strength: 1,
    legacy: false,
    add_original_image: true,
    cfg_rescale: Number(effectiveStyle.params?.cfgRescale ?? 0.2),
    noise_schedule: String(effectiveStyle.params?.scheduler || 'karras'),
    legacy_v3_extend: false,
    seed: safeParams.seed,
    negative_prompt: fullUc,
    prefer_brownian: true,
    v4_prompt: {
      caption: {
        base_caption: fullPrompt,
        char_captions: Array.isArray(charCaptions) ? charCaptions : [],
      },
      use_coords: false,
      use_order: true,
    },
    v4_negative_prompt: {
      caption: {
        base_caption: fullUc,
        char_captions: Array.isArray(charNegativeCaptions) ? charNegativeCaptions : [],
      },
      legacy_uc: false,
    },
  };

  if (!isV5) {
    const validVibes = sanitizeZeroAnlasCachedVibes(
      resolvedCachedVibes || effectiveStyle?.cachedVibes
    );
    if (validVibes.length > 0) {
      params.reference_image_multiple_cached = validVibes.map((v) => ({
        cache_secret_key: v.cache_secret_key,
        data: v.data,
      }));
      params.reference_strength_multiple = validVibes.map((v) => v.strength);
      params.normalize_reference_strength_multiple = false;
    }
  }

  if (effectiveStyle.params?.variety) {
    params.skip_cfg_above_sigma = 19;
  }

  return {
    input: fullPrompt,
    model: effectiveStyle.model,
    action: 'generate',
    parameters: params,
  };
}

export async function uploadPngToTavern(
  pngBytes,
  filename,
  ctx = getContextSafe(),
  fetchImpl = globalThis.fetch,
  signal = null
) {
  if (signal?.aborted) throw createAbortError();
  const chName = sanitizeFolderName(getCurrentCharacterName(ctx));
  const base64Png = uint8ToBase64(pngBytes);
  const headers = {
    'Content-Type': 'application/json',
    ...(ctx?.getRequestHeaders ? ctx.getRequestHeaders() : {}),
  };

  try {
    const reqInit = {
      method: 'POST',
      headers,
      body: JSON.stringify({
        image: base64Png,
        format: 'png',
        ch_name: chName,
        filename,
      }),
    };
    if (signal) reqInit.signal = signal;
    const res = await fetchImpl('/api/images/upload', reqInit);
    if (res.ok) {
      const data = await res.json();
      if (data?.path) {
        return { imageUrl: data.path, persisted: true };
      }
    }
  } catch (err) {
    if (isAbortError(err, signal)) throw createAbortError();
    // Fallback to ephemeral ObjectURL when running outside SillyTavern backend.
  }

  if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = new Blob([pngBytes], { type: 'image/png' });
    return { imageUrl: URL.createObjectURL(blob), persisted: false };
  }
  throw new Error('图片上传接口不可用且当前环境无法生成预览链接');
}

export async function generateIllustrationWithNai({
  scenePrompt,
  shot = null,
  floorText = '',
  orientation = 'portrait',
  style,
  settings,
  seed,
  mesId = 0,
  swipeId = 0,
  shotIndex = 1,
  onProgressNote = null,
  signal = null,
  ctx = getContextSafe(),
  fetchImpl = globalThis.fetch,
}) {
  if (signal?.aborted) {
    throw createAbortError();
  }
  return enqueueNaiTask(async () => {
    if (signal?.aborted) {
      throw createAbortError();
    }
    const base = normalizeNaiBaseUrl(settings?.naiBaseUrl);
    const key = String(settings?.naiApiKey || '').trim();
    if (!base) {
      throw new Error('请先在灵绘工作台「角色与接口」中填写 NAI 接口地址');
    }
    if (!isValidAsciiKey(key)) {
      throw new Error('请先在灵绘工作台「角色与接口」中填写有效的 NAI API Key');
    }

    let quota = cachedQuota;
    if (style?.engine === 'v5' && settings?.enginePolicy !== 'v45_only') {
      const stale = !quota || Date.now() - (quota.fetchedAt || 0) > 45000;
      const low = quota?.v5AvailablePct != null && quota.v5AvailablePct < 4.0;
      if (stale || low) {
        try {
          quota = await fetchNaiQuota(base, key, fetchImpl);
        } catch {
          // Proceed with cached quota if transient probe fails.
        }
      }
    }

    if (signal?.aborted) {
      throw createAbortError();
    }

    const { style: effectiveStyle, fallbackReason } = resolveEffectiveStyleForGeneration(
      style,
      settings,
      quota
    );

    const resolution = resolveResolutionForShot(orientation, settings);
    const actualSeed =
      Number.isInteger(seed) && seed > 0
        ? seed
        : Math.floor(Math.random() * 2147483647) + 1;

    const safeParams = enforceZeroAnlasParameters(
      {
        width: resolution.width,
        height: resolution.height,
        steps: effectiveStyle.params?.steps ?? 28,
        n_samples: 1,
        sm: false,
        sm_dyn: false,
        seed: actualSeed,
      },
      settings?.zeroAnlasLock !== false
    );

    const { fullPrompt, fullUc, charCaptions, charNegativeCaptions } = assembleNaiPrompts({
      effectiveStyle,
      scenePrompt,
      shot,
      settings,
      floorText,
    });

    const isV5Effective =
      effectiveStyle.engine === 'v5' ||
      /diffusion-5/i.test(String(effectiveStyle.model || ''));
    let resolvedCachedVibes = null;
    if (!isV5Effective) {
      if (Array.isArray(effectiveStyle.cachedVibes) && effectiveStyle.cachedVibes.length > 0) {
        resolvedCachedVibes = sanitizeZeroAnlasCachedVibes(effectiveStyle.cachedVibes);
      } else if (typeof effectiveStyle.vibePackId === 'string' && effectiveStyle.vibePackId.trim()) {
        resolvedCachedVibes = await loadBundledVibePack(
          effectiveStyle.vibePackId.trim(),
          fetchImpl
        );
      }
    }

    const body = buildNaiRequestBody(
      effectiveStyle,
      fullPrompt,
      fullUc,
      safeParams,
      charCaptions,
      charNegativeCaptions,
      resolvedCachedVibes
    );

    const retryDelays = [2500, 5000];
    const quotaWaitMs = Math.max(0, Number(settings?._quotaWaitMs ?? 62000));
    let quotaWaitsUsed = 0;
    let normalRetriesUsed = 0;
    let lastError = null;
    let rawBuffer = null;

    while (true) {
      if (signal?.aborted) {
        throw createAbortError();
      }
      let res;
      try {
        const reqInit = {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Accept: 'application/x-zip-compressed, application/zip, image/png, */*',
          },
          body: JSON.stringify(body),
        };
        if (signal) reqInit.signal = signal;
        res = await fetchImpl(`${base}/ai/generate-image`, reqInit);
      } catch (err) {
        if (isAbortError(err, signal)) throw createAbortError();
        lastError = err;
        if (normalRetriesUsed >= retryDelays.length) throw err;
        await sleep(retryDelays[normalRetriesUsed], signal);
        normalRetriesUsed += 1;
        continue;
      }

      if (res.ok) {
        rawBuffer = await res.arrayBuffer();
        break;
      }

      const errText = await res.text().catch(() => '');
      if (
        res.status === 503 &&
        /QUOTA_VERIFICATION_WAIT|60\s*秒/i.test(errText) &&
        quotaWaitsUsed < 2
      ) {
        quotaWaitsUsed += 1;
        onProgressNote?.('官方额度核验等待中，约 60 秒后自动继续');
        await sleep(quotaWaitMs, signal);
        continue;
      }

      const retryable = [429, 502, 503, 504].includes(res.status);
      lastError = new Error(
        `NAI 生图接口返回 HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`
      );
      if (!retryable || normalRetriesUsed >= retryDelays.length) {
        throw lastError;
      }
      await sleep(retryDelays[normalRetriesUsed], signal);
      normalRetriesUsed += 1;
    }

    if (signal?.aborted) {
      throw createAbortError();
    }

    if (!rawBuffer) {
      throw lastError || new Error('NAI 未返回图片二进制数据');
    }

    const pngBytes = await extractFirstPngFromZipOrRaw(rawBuffer);
    const chatTag = computeChatScopeTag(ctx);
    const uniqueName = chatTag
      ? `lni_${chatTag}_f${mesId}_s${swipeId}_${shotIndex}_${Date.now()}.png`
      : `lni_f${mesId}_s${swipeId}_${shotIndex}_${Date.now()}.png`;
    const uploaded = await uploadPngToTavern(pngBytes, uniqueName, ctx, fetchImpl, signal);

    if (uploaded.imageUrl) {
      void generateThumbDataUrlFromBytes(pngBytes)
        .then((thumbUrl) => {
          if (thumbUrl) return putCachedThumb(uploaded.imageUrl, thumbUrl);
          return false;
        })
        .catch(() => {});
    }

    if (effectiveStyle.engine === 'v5') {
      fetchNaiQuota(base, key, fetchImpl).catch(() => {});
    }

    return {
      imageUrl: uploaded.imageUrl,
      persisted: uploaded.persisted,
      width: safeParams.width,
      height: safeParams.height,
      engine: effectiveStyle.engine,
      model: effectiveStyle.model,
      styleId: effectiveStyle.id,
      fallbackReason,
      seed: actualSeed,
      fullPrompt,
      negativePrompt: fullUc,
      charCaptions,
      charNegativeCaptions,
    };
  });
}
