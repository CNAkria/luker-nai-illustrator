// Lazy loader and lightweight metadata for the 1,672-image trial & vault gallery.
// Full prompt/catalog entries live in ./agy_trials_vault.json and are fetched strictly on demand.
// Contains zero binary PNG files, zero API keys, zero personal URLs, and zero local disk paths.

export const AGY_TRIALS_FOLDER = 'luker_agy_trials';
export const AGY_TRIALS_TOTAL_COUNT = 1672;

export const AGY_TRIALS_SUITE_COUNTS = Object.freeze({
  fetish_366: 366,
  zero_240: 240,
  blind_32: 32,
  adaze_62: 62,
  sigea_vault_646: 646,
  v45_64: 64,
  bench_4m: 256,
  takaki_init: 6,
});

export const STYLE_IDS_WITH_TRIALS = new Set([
  'takaki-v5-porcelain',
  'takaki-v45-gloss',
  'st01-lucifer4-v45-skin2d',
  'st02-sxd-pghk-v45-lush',
  'st03-giver-cool2d-v45',
  'st04-guangguai-soft3d-v45',
  'st05-lucifer1-cheruru-v45',
  'st06-xiaoer4-100layer-v5',
  'st07-oxygen-chenshufen-v5',
  'st08-yz-semiimpasto-v5',
  'st10-takaki-oily3d-v45',
  'st11-takaki-hirune-v45',
  'st12-giver-25d-v45',
  'st13-xiaoer3-mature-v5',
  'st14-aurora-ancient-v5',
  'st15-chiba-krjp-v5',
  'st16-ptn-noir-mature-v5',
  'st17-suozhang-mignon-v45',
  'st18-mengshen-ciloranko-v45',
  'st19-qtc-azurlane-glam-v45',
  'st20-qtc-1999-artnouveau-v45',
  'st21-qtc-aoiogata-street-v45',
  'st22-qtc-dino-liduke-pbr-v45',
  'st23-n5pack-suzumi-bokeh-v5',
  'st24-suozhang-hyulla-v5',
  'st25-aitag-binggong-noir-v5',
  'st26-iflove-krenz-entei-v5',
  'st27-chalklight-editorial-v45',
  'st28-chalklight-veil-v5',
  'st30-yoshida-parchment-v45',
  'st31-kawajiri-90sova-v45',
  'st32-trigger-sushio-kinetic-v45',
  'st33-elden-darkoil-nixeu-v5',
  'st34-terasu-latex-mirror-v45',
  'st35-sigea-s3-boost-v45',
  'st36-sigea-s3-boost-v5',
  'st37-sigea-s1-dusk-v45',
  'st38-sigea-quinn-cyan-v5',
  'st39-sigea-uday-clean-v45',
  'st40-sigea-stormpeak-epic-v45',
]);

let cachedVault = null;
let pendingVaultPromise = null;

export function resolveAgyTrialRemoteUrl(item) {
  if (!item || typeof item !== 'object') return '';
  const raw = typeof item.remoteUrl === 'string' ? item.remoteUrl.trim() : '';
  return /^https?:\/\//i.test(raw) ? raw : '';
}

export function resolveAgyTrialImageUrl(itemOrFilename) {
  if (itemOrFilename && typeof itemOrFilename === 'object') {
    const clean = String(itemOrFilename.filename || '').replace(/^.*[\\/]/, '').trim();
    if (clean) return `/user/images/${AGY_TRIALS_FOLDER}/${clean}`;
    return resolveAgyTrialRemoteUrl(itemOrFilename);
  }
  const clean = String(itemOrFilename || '').replace(/^.*[\\/]/, '').trim();
  return clean ? `/user/images/${AGY_TRIALS_FOLDER}/${clean}` : '';
}

export function isAgyTrialsVaultLoaded() {
  return Boolean(cachedVault && Array.isArray(cachedVault.items));
}

export function getLoadedAgyTrialsVault() {
  return cachedVault;
}

export function getLoadedAgyTrialsCatalog() {
  return Array.isArray(cachedVault?.items) ? cachedVault.items : [];
}

export async function loadAgyTrialsVault(fetchImpl = globalThis.fetch) {
  if (cachedVault && Array.isArray(cachedVault.items)) {
    return cachedVault;
  }
  if (pendingVaultPromise && fetchImpl === globalThis.fetch) {
    return pendingVaultPromise;
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('当前环境缺少 fetch 接口，无法按需读取图库索引');
  }

  const runFetch = async () => {
    const url = new URL('./agy_trials_vault.json', import.meta.url);
    const res = await fetchImpl(url);
    if (!res || !res.ok) {
      throw new Error(`读取全量画集索引失败 (HTTP ${res?.status ?? 'ERR'})`);
    }
    const data = await res.json();
    if (!data || !Array.isArray(data.items)) {
      throw new Error('全量画集索引格式无效');
    }
    cachedVault = data;
    return cachedVault;
  };

  const promise = runFetch().finally(() => {
    if (pendingVaultPromise === promise) {
      pendingVaultPromise = null;
    }
  });

  if (fetchImpl === globalThis.fetch) {
    pendingVaultPromise = promise;
  }
  return promise;
}

export function resetAgyTrialsVaultCacheForTest() {
  cachedVault = null;
  pendingVaultPromise = null;
}
