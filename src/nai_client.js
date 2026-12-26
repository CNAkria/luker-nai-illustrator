import {
  ZERO_ANLAS_RESOLUTIONS,
  findStyleById,
  getContextSafe,
  getCurrentCharacterName,
  normalizeBaseUrl,
  sanitizeFolderName,
} from './config.js';
import { extractFirstPngFromZipOrRaw, splitTopLevelTags, uint8ToBase64 } from './zip_png.js';

const MULTI_GIRL_UC_EXEMPT_TOKENS = new Set([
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
  const isFiveSlot =
    settings?.promptAssemblyMode === 'agy_five_slot' &&
    shot &&
    Boolean(shot.camera || shot.characters || shot.action || shot.outfitProps);

  let fullPrompt = '';
  if (isFiveSlot) {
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
  } else {
    fullPrompt = [prefix, scenePrompt, suffix]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .join(', ');
  }

  let fullUc = String(effectiveStyle?.negativePrompt || '').trim();
  const subjectText = `${shot?.characters || ''}, ${scenePrompt || ''}`;
  if (
    settings?.promptAssemblyMode === 'agy_five_slot' &&
    /\b(?:2girls|3girls|4girls|multiple[ _]girls)\b/i.test(subjectText)
  ) {
    fullUc = stripMultiGirlTagsFromUc(fullUc);
  }

  if (settings?.enhanceCharacterAndPurify === true && !/胡/.test(String(floorText || ''))) {
    if (!/\bfacial\s+hair\b/i.test(fullUc)) {
      fullUc = fullUc
        ? `${fullUc}, facial hair, beard, mustache, stubble`
        : 'facial hair, beard, mustache, stubble';
    }
  }

  return { fullPrompt, fullUc };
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

let cachedQuota = null;
let naiQueueTail = Promise.resolve();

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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildNaiRequestBody(effectiveStyle, fullPrompt, fullUc, safeParams) {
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
        char_captions: [],
      },
      use_coords: false,
      use_order: true,
    },
    v4_negative_prompt: {
      caption: {
        base_caption: fullUc,
        char_captions: [],
      },
      legacy_uc: false,
    },
  };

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

export async function uploadPngToTavern(pngBytes, filename, ctx = getContextSafe(), fetchImpl = globalThis.fetch) {
  const chName = sanitizeFolderName(getCurrentCharacterName(ctx));
  const base64Png = uint8ToBase64(pngBytes);
  const headers = {
    'Content-Type': 'application/json',
    ...(ctx?.getRequestHeaders ? ctx.getRequestHeaders() : {}),
  };

  try {
    const res = await fetchImpl('/api/images/upload', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        image: base64Png,
        format: 'png',
        ch_name: chName,
        filename,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.path) {
        return { imageUrl: data.path, persisted: true };
      }
    }
  } catch {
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
  ctx = getContextSafe(),
  fetchImpl = globalThis.fetch,
}) {
  return enqueueNaiTask(async () => {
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

    const { fullPrompt, fullUc } = assembleNaiPrompts({
      effectiveStyle,
      scenePrompt,
      shot,
      settings,
      floorText,
    });

    const body = buildNaiRequestBody(effectiveStyle, fullPrompt, fullUc, safeParams);

    const retryDelays = [2500, 5000];
    let lastError = null;
    let rawBuffer = null;

    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      try {
        const res = await fetchImpl(`${base}/ai/generate-image`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Accept: 'application/x-zip-compressed, application/zip, image/png, */*',
          },
          body: JSON.stringify(body),
        });

        if (res.ok) {
          rawBuffer = await res.arrayBuffer();
          break;
        }

        const errText = await res.text().catch(() => '');
        const retryable = [429, 502, 503, 504].includes(res.status);
        lastError = new Error(`NAI 生图接口返回 HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`);
        if (!retryable || attempt === retryDelays.length) {
          throw lastError;
        }
      } catch (err) {
        lastError = err;
        if (attempt === retryDelays.length) throw err;
      }
      await sleep(retryDelays[attempt]);
    }

    if (!rawBuffer) {
      throw lastError || new Error('NAI 未返回图片二进制数据');
    }

    const pngBytes = await extractFirstPngFromZipOrRaw(rawBuffer);
    const uniqueName = `lni_f${mesId}_s${swipeId}_${shotIndex}_${Date.now()}.png`;
    const uploaded = await uploadPngToTavern(pngBytes, uniqueName, ctx, fetchImpl);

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
    };
  });
}
