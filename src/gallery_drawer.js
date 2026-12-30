import {
  EXTRA_KEY,
  computeChatScopeTag,
  findStyleById,
  getContextSafe,
  getCurrentCharacterName,
  getCurrentChatId,
  getSettings,
  isGalleryFavorited,
  parseLniImageFilename,
  resetStyleUsageCount,
  sanitizeFolderName,
  toggleGalleryFavorite,
  touchStyleRecent,
  updateSettings,
} from './config.js';
import {
  AGY_TRIALS_FOLDER,
  AGY_TRIALS_TOTAL_COUNT,
  getLoadedAgyTrialsCatalog,
  isAgyTrialsVaultLoaded,
  loadAgyTrialsVault,
  resolveAgyTrialImageUrl,
  resolveAgyTrialRemoteUrl,
} from './data/agy_trials_catalog.js';
import { openFloatingViewer } from './floating_viewer.js';
import { getFloorSwipeRecord, setShotHistoryIndex } from './floor_renderer.js';
import { enqueueIdleThumbTask, getCachedThumb, getCachedThumbSync } from './thumb_cache.js';

const PAGE_SIZE = 36;
const SEARCH_DEBOUNCE_MS = 180;
const FLOOR_ENABLED_SUITES = new Set(['v45_64', 'bench_4m', 'adaze_62']);

const AGY_GROUP_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'favorites', label: '♥ 收藏' },
  { id: 'fetish_366', label: '重口瑟图(366)' },
  { id: 'zero_240', label: '零点40画风(240)' },
  { id: 'blind_32', label: '4N/4C双盲(32)' },
  { id: 'adaze_62', label: '阿达泽实局(62)' },
  { id: 'sigea_vault_646', label: '西吉亚选片(646)' },
  { id: 'v45_64', label: '贝亚双镜(64)' },
  { id: 'bench_4m', label: '四模盲测(256)' },
  { id: 'takaki_init', label: '画风初测(6)' },
];

const AGY_MODEL_FILTERS = [
  { id: 'all', label: '全部模型' },
  { id: '4c', label: '4C' },
  { id: '4n', label: '4N' },
  { id: '4h', label: '4H' },
  { id: '4he', label: 'Helium' },
];

const AGY_THEME_FILTERS = [
  { id: 'all', label: '全部主题' },
  { id: 'T1', label: 'T1 胶衣绿帽' },
  { id: 'T2', label: 'T2 皮裤足交' },
  { id: 'T3', label: 'T3 胶套舔菊' },
];

let galleryOverlayEl = null;
let promptOverlayEl = null;
let activeSource = 'chat'; // 'chat' | 'agy'
let renderedStickyMode = '';
let chatFloorFilter = 'all'; // 'all' | number
let chatStyleFilterId = '';
let chatStyleFilterLabel = '';
let chatScopeMode = 'current'; // 'current' (only this chat) | 'char_disk' (all images in character folder)
let lastOpenedChatScopeKey = '';
let activeTargetMesId = null;

let agyGroupFilter = 'all';
let agyEngineFilter = 'all'; // 'all' | 'v45' | 'v5'
let agyModelFilter = 'all'; // 'all' | '4c' | '4n' | '4h' | '4he'
let agyThemeFilter = 'all'; // 'all' | 'T1' | 'T2' | 'T3'
let agyFloorFilter = 'all'; // 'all' | number
let agyStyleFilterId = '';
let agyStyleFilterLabel = '';
let agySearchQuery = '';
let agyShuffleSeed = 0; // 0 = default order; >0 = deterministic shuffle seed
let agyVisibleCount = PAGE_SIZE;
let agySearchDebounceTimer = null;

let currentAgyRenderedList = [];
let currentChatPlaylist = [];
let currentChatItemsByKey = new Map();
let chatRenderCount = 0;
let chatCleanupConfirmOpen = false;
let chatCleanupBusy = false;

let stickyCollapsed = false;
let stickyManualCollapsed = false;
let lastBodyScrollTop = 0;
let scrollRafId = null;
let stickyToggleLockUntil = 0;
let infiniteObserver = null;

let agyVaultLoading = false;
let agyVaultError = '';
let agySearchIndexCache = new WeakMap();

let chatDiskCacheFolder = '';
let chatDiskFiles = [];
let agySyncProbed = false;
let agySyncProbeOk = false;
let syncedAgyFileSet = new Set();

let callbacks = {
  onOpenWorkbench: () => {},
  onStyleChanged: () => {},
  onOpenShotEditor: () => {},
  onToast: () => {},
};

export function initGalleryDrawer(opts = {}) {
  callbacks = { ...callbacks, ...opts };
}

export function getGalleryStateForTest() {
  return {
    activeSource,
    chatScopeMode,
    chatStyleFilterId,
    chatStyleFilterLabel,
    agyGroupFilter,
    agyEngineFilter,
    agyModelFilter,
    agyThemeFilter,
    agyFloorFilter,
    agyStyleFilterId,
    agyStyleFilterLabel,
    agySearchQuery,
    agyShuffleSeed,
    galleryColumns: getSettings().galleryColumns || 2,
    stickyCollapsed,
    agyVaultLoading,
    agyVaultError,
    vaultLoaded: isAgyTrialsVaultLoaded(),
    renderedCount: currentAgyRenderedList.length,
    chatRenderCount,
  };
}

export function resetGalleryStateForTest() {
  if (agySearchDebounceTimer) {
    clearTimeout(agySearchDebounceTimer);
    agySearchDebounceTimer = null;
  }
  if (scrollRafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(scrollRafId);
  }
  scrollRafId = null;
  stickyToggleLockUntil = 0;
  disconnectInfiniteObserver();
  activeSource = 'chat';
  renderedStickyMode = '';
  chatFloorFilter = 'all';
  chatStyleFilterId = '';
  chatStyleFilterLabel = '';
  chatScopeMode = 'current';
  lastOpenedChatScopeKey = '';
  activeTargetMesId = null;
  agyGroupFilter = 'all';
  agyEngineFilter = 'all';
  agyModelFilter = 'all';
  agyThemeFilter = 'all';
  agyFloorFilter = 'all';
  agyStyleFilterId = '';
  agyStyleFilterLabel = '';
  agySearchQuery = '';
  agyShuffleSeed = 0;
  agyVisibleCount = PAGE_SIZE;
  currentAgyRenderedList = [];
  currentChatPlaylist = [];
  currentChatItemsByKey = new Map();
  chatRenderCount = 0;
  chatCleanupConfirmOpen = false;
  chatCleanupBusy = false;
  stickyCollapsed = false;
  stickyManualCollapsed = false;
  lastBodyScrollTop = 0;
  agyVaultLoading = false;
  agyVaultError = '';
  agySearchIndexCache = new WeakMap();
  chatDiskCacheFolder = '';
  chatDiskFiles = [];
  agySyncProbed = false;
  agySyncProbeOk = false;
  syncedAgyFileSet = new Set();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripExcl(str) {
  return String(str ?? '').replace(/[！!]+/g, '').trim();
}

function extractBasename(pathOrUrl) {
  const clean = String(pathOrUrl || '').split(/[?#]/)[0];
  const idx = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
  const raw = idx >= 0 ? clean.slice(idx + 1) : clean;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function normalizeAgyModelKey(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === '4c' || s === '4ch' || s === '4c_high' || s === 'carbon') return '4c';
  if (s === '4n' || s === '4n_xhigh' || s === 'neon') return '4n';
  if (s === '4h' || s === '4h_xhigh' || s === 'hydrogen') return '4h';
  if (s === '4he' || s === 'helium' || s === 'helium_xhigh') return '4he';
  return s;
}

export function shuffleWithSeed(list, seed) {
  const arr = Array.isArray(list) ? [...list] : [];
  const sNum = Number(seed) >>> 0;
  if (!sNum || arr.length <= 1) return arr;

  // Mulberry32 deterministic PRNG + Fisher-Yates shuffle
  let a = sNum;
  const nextRand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function makeFreshShuffleSeed() {
  return ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) || 1337;
}

export function resolveGalleryCardImageState(
  item,
  { probeOk = agySyncProbeOk, syncedSet = syncedAgyFileSet } = {}
) {
  const localUrl = resolveAgyTrialImageUrl(item);
  const remoteUrl = resolveAgyTrialRemoteUrl(item);
  const hasLocalSync = Boolean(probeOk && item?.filename && syncedSet?.has(item.filename));

  if (probeOk && !hasLocalSync) {
    if (remoteUrl) {
      return {
        imgSrc: remoteUrl,
        fallbackUrl: '',
        showPlaceholder: false,
        usingRemote: true,
      };
    }
    return {
      imgSrc: '',
      fallbackUrl: '',
      showPlaceholder: true,
      usingRemote: false,
    };
  }

  return {
    imgSrc: localUrl || remoteUrl,
    fallbackUrl: localUrl && remoteUrl ? remoteUrl : '',
    showPlaceholder: !localUrl && !remoteUrl,
    usingRemote: !localUrl && Boolean(remoteUrl),
  };
}

export function applyStyleFromInspector(styleId) {
  if (!styleId) return null;
  const matched = findStyleById(styleId, getSettings());
  if (!matched) return null;
  updateSettings({ activeStyleId: matched.id });
  touchStyleRecent(matched.id);
  callbacks.onStyleChanged?.(matched);
  callbacks.onToast?.(`已切换画风为 ${stripExcl(matched.name)}`, 'ok');
  return matched;
}

function triggerDownload(imageUrl, filename) {
  if (!imageUrl || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = imageUrl;
  link.download = filename || extractBasename(imageUrl) || `luker_${Date.now()}.png`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => link.remove(), 120);
}

async function copyTextSafe(text) {
  const content = String(text || '');
  if (!content) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(content);
      return true;
    }
  } catch {
    // Fallback to execCommand below for Android WebView compatibility.
  }
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = content;
    ta.setAttribute('readonly', 'readonly');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
  return false;
}

async function listServerImages(folder, ctx = getContextSafe(), fetchImpl = globalThis.fetch) {
  if (!folder || typeof fetchImpl !== 'function') {
    return { ok: false, files: [] };
  }
  try {
    const headers = {
      'Content-Type': 'application/json',
      ...(ctx?.getRequestHeaders ? ctx.getRequestHeaders() : {}),
    };
    const res = await fetchImpl('/api/images/list', {
      method: 'POST',
      headers,
      body: JSON.stringify({ folder }),
    });
    if (!res?.ok) return { ok: false, files: [] };
    const data = await res.json();
    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.images)
        ? data.images
        : Array.isArray(data?.files)
          ? data.files
          : [];
    const files = rawList
      .map((item) => (typeof item === 'string' ? item : item?.path || item?.name || ''))
      .filter(Boolean);
    return { ok: true, files };
  } catch {
    return { ok: false, files: [] };
  }
}

export function collectChatGalleryGroups(
  ctx = getContextSafe(),
  settings = getSettings(),
  diskFiles = [],
  { scope = chatScopeMode } = {}
) {
  const floorMap = new Map();
  const folder = sanitizeFolderName(getCurrentCharacterName(ctx));
  const curChatTag = computeChatScopeTag(ctx);
  const effectiveScope = scope === 'char_disk' ? 'char_disk' : 'current';

  const ensureFloor = (mesId) => {
    if (!floorMap.has(mesId)) {
      floorMap.set(mesId, {
        mesId,
        items: [],
        seenUrls: new Set(),
        seenNames: new Set(),
      });
    }
    return floorMap.get(mesId);
  };

  const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
  const currentChatNames = new Set();
  for (let mesId = chat.length - 1; mesId >= 0; mesId -= 1) {
    const msg = chat[mesId];
    if (!msg || msg.is_user || msg.is_system) continue;
    const rec = getFloorSwipeRecord(mesId, ctx);
    if (!rec || !Array.isArray(rec.shots) || rec.shots.length === 0) continue;

    for (const shot of rec.shots) {
      if (!shot) continue;
      const historyList = Array.isArray(shot.history) ? shot.history : [];
      const activeIdx =
        historyList.length > 0
          ? Math.max(0, Math.min(historyList.length - 1, Number(shot.activeHistoryIndex || 0)))
          : 0;
      const group = ensureFloor(mesId);

      const pushShotVersion = ({
        imageUrl,
        engine,
        styleId,
        seed,
        isCurrent,
        historyIndex,
        versionBadge,
      }) => {
        if (!imageUrl) return;
        const baseName = extractBasename(imageUrl);
        if (baseName) currentChatNames.add(baseName);
        if (group.seenUrls.has(imageUrl) || (baseName && group.seenNames.has(baseName))) {
          return;
        }
        group.seenUrls.add(imageUrl);
        if (baseName) group.seenNames.add(baseName);
        const styleObj = findStyleById(styleId || shot.styleId, settings);
        const filename = baseName || `luker_f${mesId}_s${shot.shotIndex || 1}.png`;
        group.items.push({
          key: `chat_${mesId}_${shot.id}_${historyIndex ?? 'cur'}`,
          favKey: `chat:${filename}`,
          mesId,
          shotId: shot.id,
          shotIndex: shot.shotIndex || 1,
          imageUrl,
          filename,
          engine: engine === 'v5' ? 'v5' : 'v45',
          styleId: styleObj?.id || styleId || shot.styleId || '',
          styleName: styleObj?.name || '',
          titleZh: stripExcl(shot.titleZh || shot.stageLabel || `第 ${mesId} 楼插图`),
          stageLabel: stripExcl(shot.stageLabel || ''),
          seed: seed || shot.seed || '',
          prompt: shot.fullPrompt || shot.scenePrompt || '',
          scenePrompt: shot.scenePrompt || '',
          negativePrompt: shot.negativePrompt || '',
          cameraAndScene: shot.cameraAndScene || '',
          charCaptions: Array.isArray(shot.charCaptions) ? shot.charCaptions : [],
          sceneNeg: shot.sceneNeg || '',
          orientation: shot.orientation || 'portrait',
          shotRef: shot,
          isCurrent,
          historyIndex,
          isDiskOrphan: false,
          versionBadge,
        });
      };

      if (shot.imageUrl) {
        pushShotVersion({
          imageUrl: shot.imageUrl,
          engine: shot.engine,
          styleId: shot.styleId,
          seed: shot.seed,
          isCurrent: true,
          historyIndex: historyList.length > 0 ? activeIdx : null,
          versionBadge: `#${shot.shotIndex || 1} · 当前`,
        });
      }

      if (historyList.length > 0) {
        const total = historyList.length;
        for (let hIdx = 0; hIdx < total; hIdx += 1) {
          const h = historyList[hIdx];
          if (!h?.imageUrl) continue;
          const isCur = hIdx === activeIdx;
          pushShotVersion({
            imageUrl: h.imageUrl,
            engine: h.engine || shot.engine,
            styleId: h.styleId || shot.styleId,
            seed: h.seed,
            isCurrent: isCur,
            historyIndex: hIdx,
            versionBadge: isCur
              ? `#${shot.shotIndex || 1} · 当前`
              : `#${shot.shotIndex || 1} · 历史${hIdx + 1}/${total}`,
          });
        }
      }
    }
  }

  for (const rawFile of Array.isArray(diskFiles) ? diskFiles : []) {
    const baseName = extractBasename(rawFile);
    const parsed = parseLniImageFilename(baseName);
    if (!parsed) continue;
    const { mesId, shotIndex, chatTag } = parsed;
    if (!Number.isInteger(mesId)) continue;

    // Strict chat isolation in default 'current' scope:
    // - When current chat has a chatTag, ONLY attach disk files explicitly tagged with the SAME chatTag.
    // - Never leak untagged legacy files or files tagged with another chat into the current chat's floors.
    // - When ctx has no chatId (e.g. legacy mock without chatId), allow untagged files only.
    if (effectiveScope === 'current') {
      if (curChatTag) {
        if (chatTag !== curChatTag) continue;
      } else if (chatTag) {
        continue;
      }
    }

    const url = rawFile.startsWith('/') ? rawFile : `/user/images/${folder}/${baseName}`;
    const group = ensureFloor(mesId);
    if (group.seenUrls.has(url) || group.seenNames.has(baseName)) continue;
    group.seenUrls.add(url);
    group.seenNames.add(baseName);

    const isOtherChat = Boolean(curChatTag && chatTag && chatTag !== curChatTag);
    const isLegacyUntagged = Boolean(curChatTag && !chatTag);
    const diskTagLabel = isOtherChat ? '其他聊天' : isLegacyUntagged ? '历史原图' : '磁盘留存';

    group.items.push({
      key: `disk_${mesId}_${baseName}`,
      favKey: `chat:${baseName}`,
      mesId,
      shotId: null,
      shotIndex,
      imageUrl: url,
      filename: baseName,
      engine: 'v45',
      styleId: '',
      styleName: diskTagLabel,
      titleZh: isOtherChat
        ? `#${mesId} 楼（其他聊天留存）`
        : isLegacyUntagged
          ? `#${mesId} 楼（同角色历史原图）`
          : `#${mesId} 楼磁盘留存原图`,
      seed: '',
      isCurrent: false,
      historyIndex: null,
      isDiskOrphan: true,
      isOtherChatDisk: isOtherChat || isLegacyUntagged,
      versionBadge: `#${shotIndex} · ${diskTagLabel}`,
    });
  }

  return Array.from(floorMap.values())
    .filter((g) => g.items.length > 0)
    .sort((a, b) => b.mesId - a.mesId)
    .map(({ mesId, items }) => ({ mesId, items }));
}

function filterChatGroupsByStyle(groups, styleId = chatStyleFilterId) {
  const cleanId = String(styleId || '').trim();
  if (!cleanId) return Array.isArray(groups) ? groups : [];
  return (Array.isArray(groups) ? groups : [])
    .map((g) => ({
      mesId: g.mesId,
      items: (Array.isArray(g.items) ? g.items : []).filter((item) => item.styleId === cleanId),
    }))
    .filter((g) => g.items.length > 0);
}

export function countOtherChatDiskFiles(ctx = getContextSafe(), diskFiles = chatDiskFiles) {
  const curChatTag = computeChatScopeTag(ctx);
  if (!curChatTag || !Array.isArray(diskFiles) || diskFiles.length === 0) return 0;

  const inCurrentChat = new Set();
  const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
  for (const msg of chat) {
    const bucket = msg?.extra?.[EXTRA_KEY];
    if (!bucket || typeof bucket !== 'object') continue;
    for (const swipeRec of Object.values(bucket)) {
      if (!swipeRec || !Array.isArray(swipeRec.shots)) continue;
      for (const shot of swipeRec.shots) {
        if (shot?.imageUrl) inCurrentChat.add(extractBasename(shot.imageUrl));
        for (const h of Array.isArray(shot?.history) ? shot.history : []) {
          if (h?.imageUrl) inCurrentChat.add(extractBasename(h.imageUrl));
        }
      }
    }
  }

  const seen = new Set();
  let count = 0;
  for (const rawFile of diskFiles) {
    const baseName = extractBasename(rawFile);
    if (!baseName || seen.has(baseName)) continue;
    const parsed = parseLniImageFilename(baseName);
    if (!parsed) continue;
    seen.add(baseName);
    if (inCurrentChat.has(baseName)) continue;
    if (parsed.chatTag === curChatTag) continue;
    count += 1;
  }
  return count;
}

export function collectDeletableChatDiskOrphans(
  ctx = getContextSafe(),
  settings = getSettings(),
  diskFiles = chatDiskFiles
) {
  const folder = sanitizeFolderName(getCurrentCharacterName(ctx));
  const curChatTag = computeChatScopeTag(ctx);
  const displayedNames = new Set();
  const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
  for (const msg of chat) {
    const bucket = msg?.extra?.[EXTRA_KEY];
    if (!bucket || typeof bucket !== 'object') continue;
    for (const swipeRec of Object.values(bucket)) {
      if (!swipeRec || !Array.isArray(swipeRec.shots)) continue;
      for (const shot of swipeRec.shots) {
        if (shot?.imageUrl) {
          const base = extractBasename(shot.imageUrl);
          if (base) displayedNames.add(base);
        }
      }
    }
  }

  const favNames = new Set();
  for (const key of Array.isArray(settings?.galleryFavorites) ? settings.galleryFavorites : []) {
    const s = String(key || '');
    if (s.startsWith('chat:')) {
      const name = s.slice(5).trim();
      if (name) favNames.add(name);
    }
  }

  const seen = new Set();
  const deletable = [];
  for (const rawFile of Array.isArray(diskFiles) ? diskFiles : []) {
    const baseName = extractBasename(rawFile);
    const parsed = parseLniImageFilename(baseName);
    if (!parsed) continue;
    // Cross-chat safety lock: when current chat has a chatTag, ONLY delete orphans that explicitly
    // belong to THIS chatTag. Never delete other chats' images or untagged legacy files.
    if (curChatTag) {
      if (parsed.chatTag !== curChatTag) continue;
    } else if (parsed.chatTag) {
      continue;
    }
    if (seen.has(baseName)) continue;
    seen.add(baseName);
    if (displayedNames.has(baseName) || favNames.has(baseName)) continue;
    const filePath = String(rawFile).startsWith('/') ? String(rawFile) : `/user/images/${folder}/${baseName}`;
    deletable.push({ filename: baseName, path: filePath });
  }
  return deletable;
}

export async function deleteChatDiskOrphans(
  orphans,
  { ctx = getContextSafe(), fetchImpl = globalThis.fetch } = {}
) {
  const list = Array.isArray(orphans) ? orphans : [];
  if (list.length === 0 || typeof fetchImpl !== 'function') {
    return { deletedCount: 0, unsupported: false, deletedNames: [] };
  }
  const headers = {
    'Content-Type': 'application/json',
    ...(ctx?.getRequestHeaders ? ctx.getRequestHeaders() : {}),
  };
  const deletedNames = [];
  let unsupported = false;

  for (const item of list) {
    try {
      const res = await fetchImpl('/api/images/delete', {
        method: 'POST',
        headers,
        body: JSON.stringify({ path: item.path }),
      });
      if (res?.ok) {
        deletedNames.push(item.filename);
      } else if (res && [404, 405, 501].includes(res.status)) {
        unsupported = true;
        break;
      }
    } catch {
      unsupported = true;
      break;
    }
  }

  if (deletedNames.length > 0) {
    const removedSet = new Set(deletedNames);
    chatDiskFiles = chatDiskFiles.filter((f) => !removedSet.has(extractBasename(f)));
  }

  return { deletedCount: deletedNames.length, unsupported, deletedNames };
}

function getAgyItemSearchHaystack(item) {
  if (agySearchIndexCache.has(item)) return agySearchIndexCache.get(item);
  const styleObj = item.styleId ? findStyleById(item.styleId, getSettings()) : null;
  const hay = [
    item.titleZh,
    item.characterCn,
    item.styleCode,
    item.styleId,
    styleObj?.name || '',
    item.theme,
    item.suiteLabel,
    item.pairCode,
    item.modelKey,
    item.filename,
    item.prompt,
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();
  agySearchIndexCache.set(item, hay);
  return hay;
}

export function filterAgyCatalog({
  items = getLoadedAgyTrialsCatalog(),
  group = agyGroupFilter,
  engine = agyEngineFilter,
  model = agyModelFilter,
  theme = agyThemeFilter,
  floor = agyFloorFilter,
  styleId = agyStyleFilterId,
  query = agySearchQuery,
  favorites = null,
  shuffleSeed = 0,
} = {}) {
  const list = Array.isArray(items) ? items : [];
  const normModelFilter = model && model !== 'all' ? normalizeAgyModelKey(model) : '';
  const favSet =
    group === 'favorites'
      ? new Set(Array.isArray(favorites) ? favorites : getSettings().galleryFavorites || [])
      : null;
  const terms = String(query || '')
    .trim()
    .toLowerCase()
    .split(/[\s,，]+/)
    .filter(Boolean);

  const filtered = list.filter((item) => {
    if (group && group !== 'all') {
      if (group === 'favorites') {
        if (!favSet.has(item.id)) return false;
      } else if (['4c', '4ch', '4n', '4h', '4he', 'helium'].includes(group)) {
        if (normalizeAgyModelKey(item.modelKey) !== normalizeAgyModelKey(group)) return false;
      } else if (item.suite !== group) {
        return false;
      }
    }
    if (styleId && item.styleId !== styleId) return false;
    if (engine && engine !== 'all' && item.engine !== engine) return false;
    if (normModelFilter && normalizeAgyModelKey(item.modelKey) !== normModelFilter) return false;
    if (theme && theme !== 'all' && item.theme !== theme) return false;
    if (floor !== 'all' && floor !== null && floor !== undefined && item.floor !== Number(floor)) {
      return false;
    }
    if (terms.length > 0) {
      const hay = getAgyItemSearchHaystack(item);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  return shuffleSeed ? shuffleWithSeed(filtered, shuffleSeed) : filtered;
}

function getFloorsForSuite(suiteId) {
  if (!FLOOR_ENABLED_SUITES.has(suiteId)) return [];
  const items = getLoadedAgyTrialsCatalog();
  return Array.from(
    new Set(
      items
        .filter((it) => it.suite === suiteId && Number.isInteger(it.floor))
        .map((it) => it.floor)
    )
  ).sort((a, b) => a - b);
}

function getAgyFavoritesCount() {
  const favs = getSettings().galleryFavorites || [];
  return favs.filter((k) => !String(k).startsWith('chat:')).length;
}

function getActiveFilterCount() {
  if (activeSource === 'chat') {
    let n = 0;
    if (chatFloorFilter !== 'all') n += 1;
    if (chatStyleFilterId) n += 1;
    return n;
  }
  let n = 0;
  if (agyGroupFilter !== 'all') n += 1;
  if (agyEngineFilter !== 'all') n += 1;
  if (agyModelFilter !== 'all') n += 1;
  if (agyThemeFilter !== 'all') n += 1;
  if (agyFloorFilter !== 'all') n += 1;
  if (agyStyleFilterId) n += 1;
  if (agySearchQuery.trim()) n += 1;
  return n;
}

function formatAgyCardCornerTag(item) {
  if (item.suite === 'fetish_366') {
    const t = item.theme || 'R18';
    const sc = item.styleCode || normalizeAgyModelKey(item.modelKey).toUpperCase();
    return sc ? `${t} · ${sc}` : t;
  }
  if (item.suite === 'zero_240') {
    const sc = item.styleCode || '横测';
    const mk = normalizeAgyModelKey(item.modelKey).toUpperCase();
    return mk ? `${sc} · ${mk}` : sc;
  }
  if (item.suite === 'blind_32') {
    const pc = item.pairCode || '双盲';
    const mk = normalizeAgyModelKey(item.modelKey).toUpperCase();
    return mk ? `${pc} · ${mk}` : pc;
  }
  if (item.suite === 'adaze_62') {
    return item.floor != null ? `F${String(item.floor).padStart(2, '0')} · 阿达泽` : '阿达泽';
  }
  if (item.suite === 'sigea_vault_646') {
    return item.characterCn || '选片';
  }
  if (item.suite === 'v45_64') {
    return `F${String(item.floor ?? 0).padStart(2, '0')} · ${item.shot || 'A'}`;
  }
  if (item.suite === 'bench_4m') {
    return `F${String(item.floor ?? 0).padStart(2, '0')} · ${String(item.modelKey || '').toUpperCase()}`;
  }
  return '初测';
}

function buildViewerSubtitleForAgyItem(item) {
  const themeLabel =
    item.theme === 'T1'
      ? 'T1 胶衣绿帽'
      : item.theme === 'T2'
        ? 'T2 皮裤足交'
        : item.theme === 'T3'
          ? 'T3 胶套舔菊'
          : '';
  const mk = normalizeAgyModelKey(item.modelKey);
  const mkLabel = mk === '4he' ? 'Helium' : mk ? mk.toUpperCase() : '';
  return [
    themeLabel || item.suiteLabel || '',
    item.styleCode || '',
    mkLabel,
    item.engine === 'v5' ? 'V5' : 'V4.5',
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildUnsyncedPlaceholderHtml(item) {
  const cornerTag = formatAgyCardCornerTag(item);
  return `
    <div class="lni-gal-placeholder">
      <div class="lni-gal-placeholder-top">
        <span class="lni-gal-ph-chip">${escapeHtml(cornerTag)}</span>
        <span class="lni-engine-badge ${item.engine === 'v5' ? 'is-v5' : 'is-v45'}">${item.engine === 'v5' ? 'V5' : 'V4.5'}</span>
      </div>
      <div class="lni-gal-ph-icon"><i class="fa-regular fa-image"></i></div>
      <div class="lni-gal-ph-title">${escapeHtml(item.titleZh)}</div>
      <div class="lni-gal-ph-hint">待从电脑桥接同步原图</div>
    </div>
  `;
}

function formatShortChatLabel(ctx = getContextSafe()) {
  const full = getCurrentChatId(ctx);
  if (!full) return '';
  const charName = getCurrentCharacterName(ctx);
  let label = full;
  if (charName && label.startsWith(`${charName} - `)) {
    label = label.slice(charName.length + 3);
  }
  return label.length > 24 ? `${label.slice(0, 23)}…` : label;
}

function renderChatStickyBar(groups) {
  const ctx = getContextSafe();
  const settings = getSettings();
  const totalImages = groups.reduce((acc, g) => acc + g.items.length, 0);
  const shortChat = formatShortChatLabel(ctx);
  const scopePrefix =
    chatScopeMode === 'char_disk'
      ? '同角色全部原图'
      : shortChat
        ? `当前聊天 · ${shortChat}`
        : '当前聊天';
  const summary =
    groups.length > 0
      ? `${scopePrefix} · ${totalImages} 张 · ${groups.length} 层`
      : `${scopePrefix} · 暂无生图`;
  const otherChatCount = countOtherChatDiskFiles(ctx, chatDiskFiles);
  const deletableOrphans = collectDeletableChatDiskOrphans(ctx, settings, chatDiskFiles);
  const orphanCount = deletableOrphans.length;

  const scopeStripHtml =
    otherChatCount > 0 || chatScopeMode === 'char_disk'
      ? `<div class="lni-gal-pill-strip" data-gal-strip="chat-scope">
           <button type="button" class="lni-gal-pill ${chatScopeMode === 'current' ? 'is-active' : ''}" data-gal-chat-scope="current">仅当前聊天</button>
           <button type="button" class="lni-gal-pill ${chatScopeMode === 'char_disk' ? 'is-active' : ''}" data-gal-chat-scope="char_disk">同角色全部原图${otherChatCount > 0 ? ` (+${otherChatCount})` : ''}</button>
         </div>`
      : '';

  const cleanupRowHtml =
    orphanCount > 0
      ? chatCleanupConfirmOpen
        ? `<div class="lni-gal-cleanup-confirm">
             <span>确认清理本聊天 ${orphanCount} 张落选废图（不影响已显示、已收藏及其他聊天原图）</span>
             <div class="lni-gal-cleanup-actions">
               <button type="button" class="lni-gal-pill" id="lni-gal-cleanup-cancel" ${chatCleanupBusy ? 'disabled' : ''}>取消</button>
               <button type="button" class="lni-gal-pill is-danger-pill" id="lni-gal-cleanup-confirm" ${chatCleanupBusy ? 'disabled' : ''}>${chatCleanupBusy ? '清理中...' : '确认清理'}</button>
             </div>
           </div>`
        : `<button type="button" class="lni-gal-cleanup-trigger" id="lni-gal-cleanup-open" title="仅清理当前聊天未展示且未收藏的历史废图">
             <i class="fa-regular fa-trash-can"></i>
             <span>清理落选废图 (${orphanCount})</span>
           </button>`
      : '';

  const chatStyleChipHtml = chatStyleFilterId
    ? (() => {
        const rawLabel =
          chatStyleFilterLabel ||
          findStyleById(chatStyleFilterId, settings)?.name ||
          chatStyleFilterId;
        const label = formatStyleFilterChipLabel(rawLabel) || rawLabel;
        return `<div class="lni-gal-chat-style-row">
          <button type="button" class="lni-gal-style-chip" id="lni-gal-clear-chat-style-chip" title="清除画风筛选">
            <span class="lni-gal-style-chip-text">画风：${escapeHtml(label)}</span>
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>`;
      })()
    : '';

  return `
    <div class="lni-gal-chat-sub-row">
      <div class="lni-gal-sub-line" id="lni-gallery-sub-text">${escapeHtml(summary)}</div>
      ${orphanCount > 0 && !chatCleanupConfirmOpen ? cleanupRowHtml : ''}
    </div>
    ${chatStyleChipHtml}
    ${orphanCount > 0 && chatCleanupConfirmOpen ? cleanupRowHtml : ''}
    ${scopeStripHtml}
    <div class="lni-gal-pill-strip" data-gal-strip="chat-floors">
      <button type="button" class="lni-gal-pill ${chatFloorFilter === 'all' ? 'is-active' : ''}" data-gal-chat-floor="all">全部楼层</button>
      ${groups
        .map(
          (g) =>
            `<button type="button" class="lni-gal-pill ${Number(chatFloorFilter) === g.mesId ? 'is-active' : ''}" data-gal-chat-floor="${g.mesId}">#${g.mesId} (${g.items.length})</button>`
        )
        .join('')}
    </div>
  `;
}

export function formatStyleFilterChipLabel(rawLabel) {
  const clean = stripExcl(rawLabel);
  if (!clean) return '';
  const stMatch = clean.match(/^\[(ST\d+)\]\s*(.+)$/i);
  if (stMatch) {
    const code = stMatch[1].toUpperCase();
    const rest = stMatch[2].trim();
    const dotIdx = rest.indexOf('·');
    if (dotIdx >= 0) {
      const afterDot = rest.slice(dotIdx + 1).trim();
      if (afterDot) return `${code} · ${afterDot}`;
    }
    return `${code} · ${rest}`;
  }
  const stripped = clean.replace(/^(?:智库精选|正剧谱系)\s*·\s*/, '').trim();
  return stripped || clean;
}

function renderAgyStyleChipHtml() {
  if (!agyStyleFilterId) return '';
  const rawLabel =
    agyStyleFilterLabel || findStyleById(agyStyleFilterId, getSettings())?.name || agyStyleFilterId;
  const label = formatStyleFilterChipLabel(rawLabel);
  return `
    <button type="button" class="lni-gal-style-chip" id="lni-gal-clear-style-chip" title="清除画风筛选">
      <span class="lni-gal-style-chip-text">${escapeHtml(label)}</span>
      <i class="fa-solid fa-xmark" aria-hidden="true"></i>
    </button>
  `;
}

export function renderAgyPillsHtml(groupOverride = agyGroupFilter) {
  const showThemes = groupOverride === 'fetish_366';
  const showFloors = FLOOR_ENABLED_SUITES.has(groupOverride);
  const suiteFloors = showFloors ? getFloorsForSuite(groupOverride) : [];
  const favCount = getAgyFavoritesCount();

  const themePillsHtml = showThemes
    ? `${AGY_THEME_FILTERS.map(
        (t) =>
          `<button type="button" class="lni-gal-pill ${agyThemeFilter === t.id ? 'is-active' : ''}" data-gal-agy-theme="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`
      ).join('')}<span class="lni-gal-pill-divider" aria-hidden="true"></span>`
    : '';

  const floorPillsHtml =
    showFloors && suiteFloors.length > 0
      ? `<span class="lni-gal-pill-divider" aria-hidden="true"></span>
         <button type="button" class="lni-gal-pill ${agyFloorFilter === 'all' ? 'is-active' : ''}" data-gal-agy-floor="all">全部楼层</button>
         ${suiteFloors
           .map(
             (f) =>
               `<button type="button" class="lni-gal-pill ${Number(agyFloorFilter) === f ? 'is-active' : ''}" data-gal-agy-floor="${f}">#${String(f).padStart(2, '0')}</button>`
           )
           .join('')}`
      : '';

  return `
    <div class="lni-gal-pill-strip" data-gal-strip="agy-group">
      ${AGY_GROUP_FILTERS.map((g) => {
        const text = g.id === 'favorites' && favCount > 0 ? `♥ 收藏(${favCount})` : g.label;
        const extraCls = g.id === 'favorites' ? 'is-fav-pill' : '';
        return `<button type="button" class="lni-gal-pill ${extraCls} ${groupOverride === g.id ? 'is-active' : ''}" data-gal-agy-group="${escapeHtml(g.id)}">${escapeHtml(text)}</button>`;
      }).join('')}
    </div>
    <div class="lni-gal-pill-strip" data-gal-strip="agy-sub">
      ${themePillsHtml}
      <button type="button" class="lni-gal-pill ${agyEngineFilter === 'all' ? 'is-active' : ''}" data-gal-agy-engine="all">全部</button>
      <button type="button" class="lni-gal-pill ${agyEngineFilter === 'v45' ? 'is-active' : ''}" data-gal-agy-engine="v45">V4.5</button>
      <button type="button" class="lni-gal-pill ${agyEngineFilter === 'v5' ? 'is-active' : ''}" data-gal-agy-engine="v5">V5</button>
      <span class="lni-gal-pill-divider" aria-hidden="true"></span>
      ${AGY_MODEL_FILTERS.map(
        (m) =>
          `<button type="button" class="lni-gal-pill ${agyModelFilter === m.id ? 'is-active' : ''}" data-gal-agy-model="${escapeHtml(m.id)}">${escapeHtml(m.label)}</button>`
      ).join('')}
      ${floorPillsHtml}
    </div>
  `;
}

function renderAgyStickyShellHtml() {
  return `
    <div class="lni-gal-sub-line" id="lni-gallery-sub-text">全量画集 · 加载中</div>
    <div class="lni-gal-search-row">
      <div class="lni-gal-search-wrap">
        <i class="fa-solid fa-magnifying-glass lni-gal-search-icon" aria-hidden="true"></i>
        <input
          type="text"
          class="lni-gal-search-input"
          id="lni-gal-search-input"
          value="${escapeHtml(agySearchQuery)}"
          placeholder="搜角色、画风或英文词"
          autocomplete="off"
        />
        <button type="button" class="lni-gal-search-clear" id="lni-gal-search-clear" ${agySearchQuery ? '' : 'hidden'} aria-label="清空搜索">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
      <div class="lni-gal-style-chip-slot" id="lni-gal-style-chip-slot">${renderAgyStyleChipHtml()}</div>
    </div>
    <div class="lni-gal-pills-host" id="lni-gal-pills-host">${renderAgyPillsHtml()}</div>
  `;
}

function renderSingleAgyCardHtml(item, itemIdx, cols, favSet, settings) {
  const imgState = resolveGalleryCardImageState(item);
  const tlLabel = formatAgyCardCornerTag(item);
  const isFav = favSet.has(item.id);
  const matchedStyle = (cols === 1 || cols === 2) && item.styleId ? findStyleById(item.styleId, settings) : null;
  const cachedThumb = !imgState.showPlaceholder && imgState.imgSrc ? getCachedThumbSync(imgState.imgSrc) : null;
  const displaySrc = cachedThumb || imgState.imgSrc;

  return `
    <article class="lni-gal-card" data-agy-id="${escapeHtml(item.id)}" data-gal-list-idx="${itemIdx}">
      <div class="lni-gal-media" data-agy-media-id="${escapeHtml(item.id)}" ${!imgState.showPlaceholder ? `data-gal-preview-idx="${itemIdx}" data-gal-preview-url="${escapeHtml(imgState.imgSrc)}" data-gal-preview-title="${escapeHtml(item.titleZh)}"` : ''}>
        ${
          imgState.showPlaceholder
            ? buildUnsyncedPlaceholderHtml(item)
            : `<img class="lni-gal-thumb" src="${escapeHtml(displaySrc)}" data-gal-orig-src="${escapeHtml(imgState.imgSrc)}" alt="${escapeHtml(item.titleZh)}" loading="lazy" decoding="async" data-agy-img-id="${escapeHtml(item.id)}" ${imgState.fallbackUrl ? `data-agy-fallback-url="${escapeHtml(imgState.fallbackUrl)}"` : ''} />
               <span class="lni-gal-corner-tl">${escapeHtml(tlLabel)}</span>
               <span class="lni-gal-corner-tr ${item.engine === 'v5' ? 'is-v5' : 'is-v45'}">${item.engine === 'v5' ? 'V5' : 'V4.5'}</span>
               ${
                 cols === 3
                   ? `<span class="lni-gal-corner-bl">${escapeHtml(item.characterCn || tlLabel)}</span>
                      <button type="button" class="lni-gal-fav-float ${isFav ? 'is-fav' : ''}" data-gal-fav-key="${escapeHtml(item.id)}" aria-label="${isFav ? '取消收藏' : '加入收藏'}" title="${isFav ? '取消收藏' : '加入收藏'}">
                        <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                      </button>`
                   : ''
               }`
        }
      </div>
      <div class="lni-gal-foot">
        <div class="lni-gal-card-title" title="${escapeHtml(item.titleZh)}">${escapeHtml(item.titleZh)}</div>
        <div class="lni-gal-card-actions">
          <button type="button" class="lni-gal-act-btn is-fav-btn ${isFav ? 'is-fav' : ''}" data-gal-fav-key="${escapeHtml(item.id)}" title="${isFav ? '取消收藏' : '加入收藏'}" aria-label="${isFav ? '取消收藏' : '加入收藏'}">
            <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
          </button>
          <button type="button" class="lni-gal-act-btn is-word" data-agy-prompt-id="${escapeHtml(item.id)}" title="查看与复制提示词" aria-label="查看提示词">词</button>
          ${
            matchedStyle
              ? `<button type="button" class="lni-gal-act-btn is-style-chip" data-agy-apply-style="${escapeHtml(matchedStyle.id)}" title="套用此画风" aria-label="套用此画风">画风</button>`
              : ''
          }
          ${
            !imgState.showPlaceholder
              ? `<button type="button" class="lni-gal-act-btn" data-gal-download-url="${escapeHtml(imgState.imgSrc)}" data-gal-download-name="${escapeHtml(item.filename)}" title="保存原图" aria-label="保存原图"><i class="fa-solid fa-download"></i></button>`
              : ''
          }
        </div>
      </div>
    </article>`;
}

function renderChatGalleryBody(groups) {
  const settings = getSettings();
  const cols = settings.galleryColumns || 2;
  const favSet = new Set(settings.galleryFavorites || []);
  const hasTarget = activeTargetMesId !== null && activeTargetMesId !== undefined && Number.isInteger(Number(activeTargetMesId));
  const targetExists = hasTarget && groups.some((g) => g.mesId === Number(activeTargetMesId));

  currentChatPlaylist = [];
  currentChatItemsByKey = new Map();

  if (groups.length === 0) {
    if (chatStyleFilterId) {
      const styleCount = Number(settings?.styleUsageMeta?.[chatStyleFilterId]?.count || 0);
      return `
        <div class="lni-gal-empty">
          <div class="lni-gal-empty-icon"><i class="fa-regular fa-images"></i></div>
          <div class="lni-gal-empty-title">当前聊天暂无此画风生成的插图</div>
          <div class="lni-gal-empty-sub">该画风累计记录可能来自其他聊天或旧版切换计数</div>
          <div class="lni-gal-empty-actions">
            <button type="button" class="lni-btn lni-btn-primary lni-gal-state-btn" id="lni-gal-chat-clear-style">
              <span>查看本局全部生图</span>
            </button>
            ${
              styleCount > 0
                ? `<button type="button" class="lni-btn lni-gal-state-btn" id="lni-gal-chat-reset-style-count">
                     <span>归零该画风计数</span>
                   </button>`
                : ''
            }
          </div>
        </div>
      `;
    }
    return `
      <div class="lni-gal-empty">
        <div class="lni-gal-empty-icon"><i class="fa-regular fa-images"></i></div>
        <div class="lni-gal-empty-title">本局聊天暂无生图记录</div>
        <div class="lni-gal-empty-sub">轻点任意 AI 楼层第二排工具栏的画板图标即可生成插图，或切换到上方「画集」查阅基准画集。</div>
      </div>
    `;
  }

  const noticeHtml =
    hasTarget && !targetExists && chatFloorFilter === 'all'
      ? `<div class="lni-gal-inline-notice"><i class="fa-solid fa-circle-info"></i><span>#${Number(activeTargetMesId)} 楼暂无生图，以下为本局全部生图</span></div>`
      : '';

  const visibleGroups =
    chatFloorFilter === 'all'
      ? groups
      : groups.filter((g) => g.mesId === Number(chatFloorFilter));

  const html = visibleGroups
    .map((g) => {
      const isTarget = hasTarget && g.mesId === Number(activeTargetMesId);
      return `
      <section id="lni-gal-floor-${g.mesId}" class="lni-gal-floor-group ${isTarget ? 'is-target-floor' : ''}" data-gal-floor-id="${g.mesId}">
        <div class="lni-gal-floor-head">
          <div class="lni-gal-floor-title">
            <span class="lni-gal-floor-badge">#${g.mesId} 楼</span>
            <span class="lni-gal-floor-count">${g.items.length} 张原图</span>
          </div>
          <button type="button" class="lni-gal-jump-link" data-gal-jump="${g.mesId}">
            <i class="fa-solid fa-location-arrow"></i>
            <span>跳至该楼</span>
          </button>
        </div>
        <div class="lni-gal-grid is-cols-${cols}">
          ${g.items
            .map((item) => {
              currentChatItemsByKey.set(item.key, item);
              const chatIdx = currentChatPlaylist.length;
              currentChatPlaylist.push({
                src: item.imageUrl,
                fallbackSrc: '',
                title: item.titleZh,
                subtitle: `#${item.mesId} 楼 · ${item.versionBadge} · ${item.engine === 'v5' ? 'V5' : 'V4.5'}`,
                filename: item.filename,
                favKey: item.favKey,
                styleId: item.styleId || '',
                prompt: item.prompt || '',
                chatItem: item,
                rawAgyItem: null,
              });
              const isFav = favSet.has(item.favKey);
              const cachedThumb = getCachedThumbSync(item.imageUrl);
              const displaySrc = cachedThumb || item.imageUrl;
              return `
            <article class="lni-gal-card ${item.isCurrent ? 'is-current-ver' : ''}" data-gal-item-key="${escapeHtml(item.key)}">
              <div class="lni-gal-media" data-gal-chat-idx="${chatIdx}" data-gal-preview-url="${escapeHtml(item.imageUrl)}" data-gal-preview-title="${escapeHtml(item.titleZh)}">
                <img class="lni-gal-thumb" src="${escapeHtml(displaySrc)}" data-gal-orig-src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.titleZh)}" loading="lazy" decoding="async" />
                <span class="lni-gal-corner-tl ${item.isDiskOrphan ? 'is-disk' : item.isCurrent ? 'is-cur' : ''}">${escapeHtml(item.versionBadge)}</span>
                <span class="lni-gal-corner-tr ${item.engine === 'v5' ? 'is-v5' : 'is-v45'}">${item.isDiskOrphan ? '磁盘' : item.engine === 'v5' ? 'V5' : 'V4.5'}</span>
                ${
                  cols === 3
                    ? `<button type="button" class="lni-gal-fav-float ${isFav ? 'is-fav' : ''}" data-gal-fav-key="${escapeHtml(item.favKey)}" aria-label="${isFav ? '取消收藏' : '加入收藏'}" title="${isFav ? '取消收藏' : '加入收藏'}">
                         <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                       </button>`
                    : ''
                }
              </div>
              <div class="lni-gal-foot">
                <div class="lni-gal-card-title" title="${escapeHtml(item.titleZh)}">${escapeHtml(item.titleZh)}</div>
                <div class="lni-gal-card-actions">
                  <button type="button" class="lni-gal-act-btn is-fav-btn ${isFav ? 'is-fav' : ''}" data-gal-fav-key="${escapeHtml(item.favKey)}" title="${isFav ? '取消收藏' : '加入收藏'}" aria-label="${isFav ? '取消收藏' : '加入收藏'}">
                    <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                  </button>
                  ${
                    !item.isDiskOrphan
                      ? `<button type="button" class="lni-gal-act-btn is-word" data-gal-chat-prompt-key="${escapeHtml(item.key)}" title="查看提示词或改词重画" aria-label="查看提示词">词</button>`
                      : ''
                  }
                  ${
                    !item.isCurrent && !item.isDiskOrphan && item.shotId && Number.isInteger(item.historyIndex)
                      ? `<button type="button" class="lni-gal-act-btn is-accent" data-gal-set-cur="${item.mesId}|${escapeHtml(item.shotId)}|${item.historyIndex}" title="设为当前图" aria-label="设为当前图"><i class="fa-solid fa-check"></i></button>`
                      : ''
                  }
                  <button type="button" class="lni-gal-act-btn" data-gal-jump="${item.mesId}" title="跳至该楼" aria-label="跳至该楼"><i class="fa-solid fa-location-arrow"></i></button>
                  <button type="button" class="lni-gal-act-btn" data-gal-download-url="${escapeHtml(item.imageUrl)}" data-gal-download-name="${escapeHtml(item.filename)}" title="保存原图" aria-label="保存原图"><i class="fa-solid fa-download"></i></button>
                </div>
              </div>
            </article>`;
            })
            .join('')}
        </div>
      </section>`;
    })
    .join('');

  return `${noticeHtml}${html}`;
}

function renderAgyGalleryBody(filtered) {
  const settings = getSettings();
  const cols = settings.galleryColumns || 2;
  const favSet = new Set(settings.galleryFavorites || []);

  if (agyVaultLoading) {
    return `
      <div class="lni-gal-state-box">
        <div class="lni-gal-skeleton-grid">
          <div class="lni-gal-skeleton-card"></div>
          <div class="lni-gal-skeleton-card"></div>
          <div class="lni-gal-skeleton-card"></div>
          <div class="lni-gal-skeleton-card"></div>
        </div>
        <div class="lni-gal-empty-title">正在按需加载 ${AGY_TRIALS_TOTAL_COUNT} 张全量画集索引</div>
        <div class="lni-gal-empty-sub">仅首次进入全量画集时读取本地索引缓存，不影响插件冷启动速度</div>
      </div>
    `;
  }

  if (agyVaultError) {
    return `
      <div class="lni-gal-state-box is-error">
        <div class="lni-gal-empty-icon is-danger"><i class="fa-solid fa-triangle-exclamation"></i></div>
        <div class="lni-gal-empty-title">全量画集索引读取异常</div>
        <div class="lni-gal-empty-sub">${escapeHtml(stripExcl(agyVaultError))}</div>
        <button type="button" class="lni-btn lni-btn-primary lni-gal-state-btn" id="lni-gal-vault-retry">
          <i class="fa-solid fa-rotate-right"></i>
          <span>重新加载</span>
        </button>
      </div>
    `;
  }

  if (!isAgyTrialsVaultLoaded()) {
    return `
      <div class="lni-gal-state-box">
        <div class="lni-gal-empty-title">正在准备全量画集索引</div>
      </div>
    `;
  }

  if (filtered.length === 0) {
    if (agyGroupFilter === 'favorites') {
      const hasExtraFilter = Boolean(
        agyEngineFilter !== 'all' ||
          agyModelFilter !== 'all' ||
          agyStyleFilterId ||
          agySearchQuery.trim()
      );
      return `
        <div class="lni-gal-empty">
          <div class="lni-gal-empty-icon is-fav-empty"><i class="fa-regular fa-heart"></i></div>
          <div class="lni-gal-empty-title">${hasExtraFilter ? '当前筛选下的收藏为空' : '个人收藏夹暂时为空'}</div>
          <div class="lni-gal-empty-sub">点击任意画作上的红心按钮即可收入个人收藏，看图台内也支持单手一键收藏。</div>
          <div class="lni-gal-empty-actions">
            <button type="button" class="lni-btn lni-btn-primary lni-gal-state-btn" id="lni-gal-go-fetish">
              <i class="fa-solid fa-fire"></i>
              <span>浏览重口瑟图(366)</span>
            </button>
            ${
              hasExtraFilter
                ? `<button type="button" class="lni-btn lni-gal-state-btn" id="lni-gal-reset-filters">
                     <span>重置筛选</span>
                   </button>`
                : ''
            }
          </div>
        </div>
      `;
    }
    return `
      <div class="lni-gal-empty">
        <div class="lni-gal-empty-icon"><i class="fa-solid fa-filter"></i></div>
        <div class="lni-gal-empty-title">当前筛选条件下暂无匹配图片</div>
        <div class="lni-gal-empty-sub">可尝试简化搜索词，或一键重置全部筛选条件。</div>
        <button type="button" class="lni-btn lni-gal-state-btn" id="lni-gal-reset-filters">
          <i class="fa-solid fa-filter-circle-xmark"></i>
          <span>重置全部筛选</span>
        </button>
      </div>
    `;
  }

  const slice = filtered.slice(0, agyVisibleCount);
  const remaining = Math.max(0, filtered.length - slice.length);

  return `
    <div class="lni-gal-grid is-agy-grid is-cols-${cols}" id="lni-gal-agy-grid">
      ${slice
        .map((item, idx) => renderSingleAgyCardHtml(item, idx, cols, favSet, settings))
        .join('')}
    </div>
    ${
      remaining > 0
        ? `<div class="lni-gal-load-more-wrap" id="lni-gal-load-more-wrap">
             <button type="button" id="lni-gal-load-more" class="lni-btn lni-gal-load-more">加载更多（剩余 ${remaining} 张）</button>
           </div>`
        : `<div class="lni-gal-end-hint">已展示全部 ${filtered.length} 项匹配记录</div>`
    }
  `;
}

function disconnectInfiniteObserver() {
  if (infiniteObserver) {
    try {
      infiniteObserver.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
    infiniteObserver = null;
  }
}

function loadMoreAgyCardsIncremental() {
  if (!galleryOverlayEl || activeSource !== 'agy') return;
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');
  const gridEl = bodyEl?.querySelector('#lni-gal-agy-grid');
  if (!bodyEl || !gridEl) return;

  const total = currentAgyRenderedList.length;
  if (agyVisibleCount >= total) {
    disconnectInfiniteObserver();
    return;
  }

  const startIdx = agyVisibleCount;
  const nextBatch = currentAgyRenderedList.slice(startIdx, startIdx + PAGE_SIZE);
  if (nextBatch.length === 0) return;

  const settings = getSettings();
  const cols = settings.galleryColumns || 2;
  const favSet = new Set(settings.galleryFavorites || []);

  const prevChildCount = gridEl.children.length;
  const htmlChunk = nextBatch
    .map((item, offset) => renderSingleAgyCardHtml(item, startIdx + offset, cols, favSet, settings))
    .join('');

  if (typeof gridEl.insertAdjacentHTML === 'function') {
    gridEl.insertAdjacentHTML('beforeend', htmlChunk);
    for (let i = prevChildCount; i < gridEl.children.length; i += 1) {
      bindGalleryCardEvents(gridEl.children[i]);
    }
    agyVisibleCount += nextBatch.length;
    const remaining = Math.max(0, total - agyVisibleCount);
    const wrap = bodyEl.querySelector('#lni-gal-load-more-wrap');
    if (remaining > 0) {
      const btn = wrap?.querySelector('#lni-gal-load-more');
      if (btn) btn.textContent = `加载更多（剩余 ${remaining} 张）`;
    } else {
      disconnectInfiniteObserver();
      if (wrap) {
        wrap.outerHTML = `<div class="lni-gal-end-hint">已展示全部 ${total} 项匹配记录</div>`;
      }
    }
  } else {
    agyVisibleCount += nextBatch.length;
    patchAgyResultsOnly({ resetScroll: false });
  }
}

function attachInfiniteScrollObserver() {
  disconnectInfiniteObserver();
  if (typeof IntersectionObserver !== 'function' || !galleryOverlayEl || activeSource !== 'agy') return;
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');
  const sentinel = bodyEl?.querySelector('#lni-gal-load-more');
  if (!bodyEl || !sentinel) return;

  infiniteObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((en) => en.isIntersecting)) {
        loadMoreAgyCardsIncremental();
      }
    },
    { root: bodyEl, rootMargin: '520px 0px' }
  );
  infiniteObserver.observe(sentinel);
}

function setStickyCollapsed(collapsed) {
  stickyCollapsed = Boolean(collapsed);
  const stickyBar = galleryOverlayEl?.querySelector('#lni-gallery-sticky-bar');
  if (stickyBar) {
    stickyBar.classList.toggle('is-collapsed', stickyCollapsed);
  }
  const toggleBtn = galleryOverlayEl?.querySelector('#lni-gal-filter-toggle');
  if (toggleBtn) {
    toggleBtn.classList.toggle('is-active', !stickyCollapsed);
    toggleBtn.setAttribute('aria-expanded', stickyCollapsed ? 'false' : 'true');
  }
}

function syncTopbarControlsUi() {
  if (!galleryOverlayEl) return;
  const settings = getSettings();
  const cols = settings.galleryColumns || 2;

  const colsBtn = galleryOverlayEl.querySelector('#lni-gal-cols-btn');
  if (colsBtn) {
    colsBtn.title = `当前 ${cols} 列，点击切换列数`;
    const span = colsBtn.querySelector('span');
    if (span) span.textContent = `${cols}列`;
  }

  const shuffleBtn = galleryOverlayEl.querySelector('#lni-gal-shuffle-btn');
  if (shuffleBtn) {
    const isAgy = activeSource === 'agy';
    shuffleBtn.hidden = !isAgy;
    shuffleBtn.classList.toggle('is-active', agyShuffleSeed > 0);
    shuffleBtn.setAttribute('aria-pressed', agyShuffleSeed > 0 ? 'true' : 'false');
    shuffleBtn.title = agyShuffleSeed > 0 ? '随机洗牌已开启，点击恢复默认顺序' : '随机洗牌浏览';
  }

  const filterCount = getActiveFilterCount();
  const filterDot = galleryOverlayEl.querySelector('#lni-gal-filter-dot');
  if (filterDot) {
    filterDot.hidden = filterCount === 0;
    filterDot.textContent = filterCount > 0 ? String(filterCount) : '';
  }

  const toggleBtn = galleryOverlayEl.querySelector('#lni-gal-filter-toggle');
  if (toggleBtn) {
    toggleBtn.classList.toggle('is-active', !stickyCollapsed);
    toggleBtn.setAttribute('aria-expanded', stickyCollapsed ? 'false' : 'true');
  }
}

export function syncFavoriteStateInGalleryDom(favKey, isFav) {
  if (!galleryOverlayEl || !favKey) return;
  galleryOverlayEl.querySelectorAll('[data-gal-fav-key]').forEach((btn) => {
    if (btn.getAttribute('data-gal-fav-key') !== favKey) return;
    btn.classList.toggle('is-fav', isFav);
    btn.title = isFav ? '取消收藏' : '加入收藏';
    btn.setAttribute('aria-label', isFav ? '取消收藏' : '加入收藏');
    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = isFav ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
    }
  });

  const favPill = galleryOverlayEl.querySelector('[data-gal-agy-group="favorites"]');
  if (favPill) {
    const count = getAgyFavoritesCount();
    favPill.textContent = count > 0 ? `♥ 收藏(${count})` : '♥ 收藏';
  }
}

function openAgyViewerAtIndex(startIndex) {
  if (currentAgyRenderedList.length === 0) return;
  const playlistItems = currentAgyRenderedList.map((it) => {
    const st = resolveGalleryCardImageState(it);
    return {
      src: st.imgSrc || resolveAgyTrialImageUrl(it),
      fallbackSrc: st.fallbackUrl || resolveAgyTrialRemoteUrl(it),
      title: it.titleZh || it.filename || '插图预览',
      subtitle: buildViewerSubtitleForAgyItem(it),
      filename: it.filename || '',
      favKey: it.id,
      styleId: it.styleId || '',
      rawAgyItem: it,
    };
  });

  openFloatingViewer({
    items: playlistItems,
    startIndex,
    isFavorited: (it) => isGalleryFavorited(it.favKey),
    onToggleFav: (it) => {
      const res = toggleGalleryFavorite(it.favKey);
      syncFavoriteStateInGalleryDom(it.favKey, res.favorited);
      return res;
    },
    onInspectPrompt: (it) => {
      if (it?.rawAgyItem) openPromptInspector(it.rawAgyItem);
    },
    onApplyStyle: (it) => {
      if (it?.styleId) applyStyleFromInspector(it.styleId);
    },
    onDownload: (it, activeUrl) => {
      triggerDownload(activeUrl || it.src || it.fallbackSrc, it.filename);
    },
    onToast: (msg, type, dur) => callbacks.onToast?.(msg, type, dur),
  });
}

function openChatViewerAtIndex(startIndex) {
  if (currentChatPlaylist.length === 0) return;
  openFloatingViewer({
    items: currentChatPlaylist,
    startIndex,
    isFavorited: (it) => isGalleryFavorited(it.favKey),
    onToggleFav: (it) => {
      const res = toggleGalleryFavorite(it.favKey);
      syncFavoriteStateInGalleryDom(it.favKey, res.favorited);
      return res;
    },
    onInspectPrompt: (it) => {
      if (it?.chatItem) openChatShotInspector(it.chatItem);
    },
    onApplyStyle: (it) => {
      if (it?.styleId) applyStyleFromInspector(it.styleId);
    },
    onDownload: (it, activeUrl) => {
      triggerDownload(activeUrl || it.src, it.filename);
    },
    onToast: (msg, type, dur) => callbacks.onToast?.(msg, type, dur),
  });
}

export function openChatShotInspector(item) {
  if (typeof document === 'undefined' || !item) return;
  if (!promptOverlayEl || !document.body.contains(promptOverlayEl)) {
    promptOverlayEl = document.createElement('div');
    promptOverlayEl.id = 'lni-prompt-inspector-overlay';
    promptOverlayEl.setAttribute('data-lni-ignore', '1');
    promptOverlayEl.innerHTML = '<div class="lni-bottom-sheet lni-prompt-sheet"></div>';
    promptOverlayEl.addEventListener('click', (e) => {
      if (e.target === promptOverlayEl) promptOverlayEl.hidden = true;
    });
    document.body.appendChild(promptOverlayEl);
  }

  const sheet = promptOverlayEl.querySelector('.lni-bottom-sheet');
  const matchedStyle = item.styleId ? findStyleById(item.styleId, getSettings()) : null;
  const metaParts = [
    `#${item.mesId} 楼`,
    item.versionBadge || '',
    item.engine === 'v5' ? 'V5' : 'V4.5',
    item.seed ? `Seed ${item.seed}` : '',
    matchedStyle?.name || item.styleName || '',
  ].filter(Boolean);

  const fullPromptText = item.prompt || item.scenePrompt || '';
  const negText = item.negativePrompt || '';

  sheet.innerHTML = `
    <div class="lni-sheet-handle"></div>
    <div class="lni-sheet-header">
      <div class="lni-sheet-title-wrap">
        <div class="lni-sheet-title"><i class="fa-solid fa-code"></i><span>本局分镜提示词与参数</span></div>
        <div class="lni-sheet-sub">${escapeHtml(metaParts.join(' · '))}</div>
      </div>
      <button type="button" id="lni-pi-close" class="lni-icon-close" aria-label="关闭">✕</button>
    </div>
    <div class="lni-sheet-body">
      <div class="lni-card">
        <div class="lni-card-title"><span>${escapeHtml(stripExcl(item.titleZh || ''))}</span></div>
        <div class="lni-gal-pi-file">${escapeHtml(item.filename || '')}</div>
        <div class="lni-field">
          <label>完整正向提示词</label>
          <textarea class="lni-textarea lni-gal-pi-textarea" id="lni-pi-prompt" readonly placeholder="暂无提示词记录">${escapeHtml(fullPromptText)}</textarea>
        </div>
        ${
          negText
            ? `<div class="lni-field">
                 <label>负面提示词 (UC)</label>
                 <textarea class="lni-textarea" id="lni-pi-neg" readonly>${escapeHtml(negText)}</textarea>
               </div>`
            : ''
        }
        <div class="lni-btn-row">
          <button type="button" class="lni-btn lni-btn-primary" id="lni-pi-copy">
            <i class="fa-regular fa-copy"></i>
            <span>复制完整提示词</span>
          </button>
          ${
            item.shotRef && typeof callbacks.onOpenShotEditor === 'function'
              ? `<button type="button" class="lni-btn lni-btn-accent-soft" id="lni-pi-edit-shot">
                   <i class="fa-solid fa-pen-to-square"></i>
                   <span>分区改词重画</span>
                 </button>`
              : ''
          }
          ${
            matchedStyle
              ? `<button type="button" class="lni-btn" id="lni-pi-apply-style" data-style-id="${escapeHtml(matchedStyle.id)}">
                   <i class="fa-solid fa-palette"></i>
                   <span>套用画风</span>
                 </button>`
              : ''
          }
        </div>
      </div>
    </div>
  `;

  sheet.querySelector('#lni-pi-close')?.addEventListener('click', () => {
    promptOverlayEl.hidden = true;
  });
  sheet.querySelector('#lni-pi-copy')?.addEventListener('click', async () => {
    if (!fullPromptText) {
      callbacks.onToast?.('该记录暂无可复制的提示词', 'warn');
      return;
    }
    const ok = await copyTextSafe(fullPromptText);
    callbacks.onToast?.(ok ? '已复制完整提示词' : '当前环境无法自动复制，请长按文本框手动复制', ok ? 'ok' : 'warn');
  });
  sheet.querySelector('#lni-pi-apply-style')?.addEventListener('click', () => {
    if (matchedStyle) {
      applyStyleFromInspector(matchedStyle.id);
    }
  });
  sheet.querySelector('#lni-pi-edit-shot')?.addEventListener('click', () => {
    promptOverlayEl.hidden = true;
    closeGalleryDrawer();
    callbacks.onOpenShotEditor?.({ mesId: item.mesId, shot: item.shotRef });
  });

  promptOverlayEl.hidden = false;
}

function scrollToChatFloor(mesId, { smooth = false } = {}) {
  if (!galleryOverlayEl || mesId === null || mesId === undefined) return;
  const bodyEl = galleryOverlayEl.querySelector('.lni-gallery-body');
  const targetEl = galleryOverlayEl.querySelector(`#lni-gal-floor-${Number(mesId)}`);
  if (!bodyEl || !targetEl) return;

  const doScroll = () => {
    const bodyRect = bodyEl.getBoundingClientRect?.();
    const targetRect = targetEl.getBoundingClientRect?.();
    let dest = 0;
    if (bodyRect && targetRect && Number.isFinite(targetRect.top) && Number.isFinite(bodyRect.top)) {
      dest = Math.max(0, bodyEl.scrollTop + (targetRect.top - bodyRect.top) - 8);
    } else if (typeof targetEl.offsetTop === 'number') {
      dest = Math.max(0, targetEl.offsetTop - 8);
    }
    if (smooth && typeof bodyEl.scrollTo === 'function') {
      bodyEl.scrollTo({ top: dest, behavior: 'smooth' });
    } else {
      bodyEl.scrollTop = dest;
    }
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => doScroll());
  } else {
    doScroll();
  }
}

export function openPromptInspector(item) {
  if (typeof document === 'undefined' || !item) return;
  if (!promptOverlayEl || !document.body.contains(promptOverlayEl)) {
    promptOverlayEl = document.createElement('div');
    promptOverlayEl.id = 'lni-prompt-inspector-overlay';
    promptOverlayEl.setAttribute('data-lni-ignore', '1');
    promptOverlayEl.innerHTML = '<div class="lni-bottom-sheet lni-prompt-sheet"></div>';
    promptOverlayEl.addEventListener('click', (e) => {
      if (e.target === promptOverlayEl) promptOverlayEl.hidden = true;
    });
    document.body.appendChild(promptOverlayEl);
  }

  const sheet = promptOverlayEl.querySelector('.lni-bottom-sheet');
  const matchedStyle = item.styleId ? findStyleById(item.styleId, getSettings()) : null;
  const normModel = normalizeAgyModelKey(item.modelKey);
  const metaParts = [
    item.suiteLabel || '',
    item.characterCn || '',
    item.theme || '',
    item.styleCode || '',
    item.floor != null ? `#${String(item.floor).padStart(2, '0')} 楼` : '',
    normModel ? (normModel === '4he' ? 'Helium' : normModel.toUpperCase()) : '',
    item.engine === 'v5' ? 'V5' : 'V4.5',
    item.seed ? `Seed ${item.seed}` : '',
    item.reusedBaseline ? '复用基准原图' : '',
  ].filter(Boolean);

  const promptText = item.prompt || '';

  sheet.innerHTML = `
    <div class="lni-sheet-handle"></div>
    <div class="lni-sheet-header">
      <div class="lni-sheet-title-wrap">
        <div class="lni-sheet-title"><i class="fa-solid fa-code"></i><span>画集完整提示词</span></div>
        <div class="lni-sheet-sub">${escapeHtml(metaParts.join(' · '))}</div>
      </div>
      <button type="button" id="lni-pi-close" class="lni-icon-close" aria-label="关闭">✕</button>
    </div>
    <div class="lni-sheet-body">
      <div class="lni-card">
        <div class="lni-card-title"><span>${escapeHtml(stripExcl(item.titleZh || ''))}</span></div>
        <div class="lni-gal-pi-file">${escapeHtml(item.filename || '')}</div>
        <textarea class="lni-textarea lni-gal-pi-textarea" id="lni-pi-prompt" readonly placeholder="该选片暂无内嵌提示词元数据">${escapeHtml(promptText)}</textarea>
        <div class="lni-btn-row">
          <button type="button" class="lni-btn lni-btn-primary" id="lni-pi-copy">
            <i class="fa-regular fa-copy"></i>
            <span>复制完整提示词</span>
          </button>
          ${
            matchedStyle
              ? `<button type="button" class="lni-btn lni-btn-accent-soft" id="lni-pi-apply-style" data-style-id="${escapeHtml(matchedStyle.id)}">
                   <i class="fa-solid fa-palette"></i>
                   <span>套用此画风</span>
                 </button>`
              : ''
          }
        </div>
      </div>
    </div>
  `;

  sheet.querySelector('#lni-pi-close')?.addEventListener('click', () => {
    promptOverlayEl.hidden = true;
  });
  sheet.querySelector('#lni-pi-copy')?.addEventListener('click', async () => {
    if (!promptText) {
      callbacks.onToast?.('该选片暂无可复制的提示词', 'warn');
      return;
    }
    const ok = await copyTextSafe(promptText);
    callbacks.onToast?.(ok ? '已复制完整提示词' : '当前环境无法自动复制，请长按文本框手动复制', ok ? 'ok' : 'warn');
  });
  sheet.querySelector('#lni-pi-apply-style')?.addEventListener('click', () => {
    if (matchedStyle) {
      applyStyleFromInspector(matchedStyle.id);
    }
  });

  promptOverlayEl.hidden = false;
}

function applyBodyScrollUpdate() {
  scrollRafId = null;
  if (!galleryOverlayEl || galleryOverlayEl.hidden) return;
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');
  if (!bodyEl) return;
  const searchInput = galleryOverlayEl.querySelector('#lni-gal-search-input');
  if (searchInput && typeof document !== 'undefined' && document.activeElement === searchInput) {
    lastBodyScrollTop = bodyEl.scrollTop;
    return;
  }

  const curTop = bodyEl.scrollTop;
  const now = Date.now();
  if (now < stickyToggleLockUntil) {
    lastBodyScrollTop = curTop;
    return;
  }

  const delta = curTop - lastBodyScrollTop;
  if (curTop <= 12) {
    if (!stickyManualCollapsed && stickyCollapsed) {
      stickyToggleLockUntil = now + 220;
      setStickyCollapsed(false);
    }
  } else if (curTop > 96 && delta > 36) {
    if (!stickyCollapsed) {
      stickyToggleLockUntil = now + 220;
      setStickyCollapsed(true);
    }
  } else if (delta < -36) {
    stickyManualCollapsed = false;
    if (stickyCollapsed) {
      stickyToggleLockUntil = now + 220;
      setStickyCollapsed(false);
    }
  }

  lastBodyScrollTop = curTop;
}

function handleBodyScroll() {
  if (scrollRafId) return;
  if (typeof requestAnimationFrame === 'function') {
    scrollRafId = requestAnimationFrame(applyBodyScrollUpdate);
  } else {
    applyBodyScrollUpdate();
  }
}

function ensureGalleryShell() {
  if (galleryOverlayEl && document.body.contains(galleryOverlayEl)) return galleryOverlayEl;

  galleryOverlayEl = document.createElement('div');
  galleryOverlayEl.id = 'lni-gallery-overlay';
  galleryOverlayEl.setAttribute('data-lni-ignore', '1');
  galleryOverlayEl.hidden = true;
  galleryOverlayEl.innerHTML = `
    <div class="lni-bottom-sheet lni-gallery-sheet">
      <div class="lni-sheet-handle lni-gal-desktop-handle"></div>
      <div class="lni-gal-topbar">
        <div class="lni-gal-seg-switch" role="tablist" aria-label="图库来源切换">
          <button type="button" class="lni-gal-source-btn" data-gal-source="chat">本局</button>
          <button type="button" class="lni-gal-source-btn" data-gal-source="agy">画集</button>
        </div>
        <div class="lni-gal-topbar-actions">
          <button type="button" id="lni-gal-cols-btn" class="lni-gal-top-btn is-cols-btn" aria-label="切换画廊列数" title="切换画廊列数">
            <i class="fa-solid fa-table-cells-large"></i>
            <span>2列</span>
          </button>
          <button type="button" id="lni-gal-shuffle-btn" class="lni-gal-top-btn" aria-label="随机洗牌浏览" title="随机洗牌浏览">
            <i class="fa-solid fa-shuffle"></i>
          </button>
          <button type="button" id="lni-gal-filter-toggle" class="lni-gal-top-btn is-filter-btn" aria-label="展开或收起筛选栏" title="展开或收起筛选栏">
            <i class="fa-solid fa-sliders"></i>
            <span class="lni-gal-filter-dot" id="lni-gal-filter-dot" hidden></span>
          </button>
          <button type="button" id="lni-gallery-to-settings" class="lni-gal-top-btn" aria-label="切换到设置工作台" title="打开工作台设置">
            <i class="fa-solid fa-gear"></i>
          </button>
          <button type="button" id="lni-gallery-close" class="lni-gal-top-btn is-close-btn" aria-label="关闭图库" title="关闭图库">✕</button>
        </div>
      </div>
      <div class="lni-gal-sticky-bar" id="lni-gallery-sticky-bar"></div>
      <div class="lni-gallery-body" id="lni-gallery-body"></div>
    </div>
  `;

  galleryOverlayEl.addEventListener('click', (e) => {
    if (e.target === galleryOverlayEl) closeGalleryDrawer();
  });

  galleryOverlayEl.querySelector('#lni-gallery-close')?.addEventListener('click', closeGalleryDrawer);
  galleryOverlayEl.querySelector('#lni-gallery-to-settings')?.addEventListener('click', () => {
    closeGalleryDrawer();
    callbacks.onOpenWorkbench?.();
  });

  galleryOverlayEl.querySelector('#lni-gal-cols-btn')?.addEventListener('click', () => {
    const cur = getSettings().galleryColumns || 2;
    const next = cur === 2 ? 1 : cur === 1 ? 3 : 2;
    updateSettings({ galleryColumns: next });
    syncTopbarControlsUi();
    if (activeSource === 'agy') {
      patchAgyResultsOnly({ resetScroll: false });
    } else {
      renderGallery({ resetScroll: false });
    }
    const label = next === 1 ? '1列大图直刷' : next === 3 ? '3列速览墙' : '2列画册';
    callbacks.onToast?.(`已切换为 ${label}`, 'info', 1400);
  });

  galleryOverlayEl.querySelector('#lni-gal-shuffle-btn')?.addEventListener('click', () => {
    if (agyShuffleSeed > 0) {
      agyShuffleSeed = 0;
      callbacks.onToast?.('已恢复默认排序', 'info', 1400);
    } else {
      agyShuffleSeed = makeFreshShuffleSeed();
      callbacks.onToast?.('已开启随机洗牌浏览', 'info', 1400);
    }
    agyVisibleCount = PAGE_SIZE;
    syncTopbarControlsUi();
    patchAgyResultsOnly({ resetScroll: true });
  });

  galleryOverlayEl.querySelector('#lni-gal-filter-toggle')?.addEventListener('click', () => {
    if (stickyCollapsed) {
      stickyManualCollapsed = false;
      setStickyCollapsed(false);
    } else {
      stickyManualCollapsed = true;
      setStickyCollapsed(true);
    }
  });

  galleryOverlayEl.querySelectorAll('[data-gal-source]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-gal-source');
      if (next === activeSource) return;
      activeSource = next === 'agy' ? 'agy' : 'chat';
      stickyManualCollapsed = false;
      setStickyCollapsed(false);
      if (activeSource === 'agy') {
        agyVisibleCount = PAGE_SIZE;
        void ensureAgyVaultLoaded();
        probeAgySyncedFilesOnce();
      }
      renderGallery({ resetScroll: true });
    });
  });

  galleryOverlayEl.querySelector('#lni-gallery-body')?.addEventListener('scroll', handleBodyScroll, {
    passive: true,
  });

  document.body.appendChild(galleryOverlayEl);
  return galleryOverlayEl;
}

function bindAgySearchBarEvents(stickyBar) {
  if (!stickyBar) return;
  const searchInput = stickyBar.querySelector('#lni-gal-search-input');
  const clearBtn = stickyBar.querySelector('#lni-gal-search-clear');

  searchInput?.addEventListener('input', (e) => {
    agySearchQuery = String(e.target?.value || '');
    agyVisibleCount = PAGE_SIZE;
    if (clearBtn) clearBtn.hidden = !agySearchQuery;
    if (agySearchDebounceTimer) clearTimeout(agySearchDebounceTimer);
    agySearchDebounceTimer = setTimeout(() => {
      agySearchDebounceTimer = null;
      syncTopbarControlsUi();
      patchAgyResultsOnly({ resetScroll: true });
    }, SEARCH_DEBOUNCE_MS);
  });

  clearBtn?.addEventListener('click', () => {
    if (agySearchDebounceTimer) {
      clearTimeout(agySearchDebounceTimer);
      agySearchDebounceTimer = null;
    }
    agySearchQuery = '';
    agyVisibleCount = PAGE_SIZE;
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus?.();
    }
    clearBtn.hidden = true;
    syncTopbarControlsUi();
    patchAgyResultsOnly({ resetScroll: true });
  });
}

function bindAgyStyleChipEvent(stickyBar) {
  stickyBar?.querySelector('#lni-gal-clear-style-chip')?.addEventListener('click', () => {
    agyStyleFilterId = '';
    agyStyleFilterLabel = '';
    agyVisibleCount = PAGE_SIZE;
    patchAgyStickySubregionsAndResults({ resetScroll: true });
  });
}

function bindAgyPillsEvents(pillsHost) {
  if (!pillsHost) return;

  pillsHost.querySelectorAll('[data-gal-agy-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextGroup = btn.getAttribute('data-gal-agy-group') || 'all';
      agyGroupFilter = nextGroup;
      if (nextGroup !== 'fetish_366') agyThemeFilter = 'all';
      if (!FLOOR_ENABLED_SUITES.has(nextGroup)) agyFloorFilter = 'all';
      if (agyShuffleSeed > 0) agyShuffleSeed = makeFreshShuffleSeed();
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-engine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyEngineFilter = btn.getAttribute('data-gal-agy-engine') || 'all';
      if (agyShuffleSeed > 0) agyShuffleSeed = makeFreshShuffleSeed();
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyModelFilter = btn.getAttribute('data-gal-agy-model') || 'all';
      if (agyShuffleSeed > 0) agyShuffleSeed = makeFreshShuffleSeed();
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyThemeFilter = btn.getAttribute('data-gal-agy-theme') || 'all';
      if (agyShuffleSeed > 0) agyShuffleSeed = makeFreshShuffleSeed();
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-floor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-gal-agy-floor') || 'all';
      agyFloorFilter = val === 'all' ? 'all' : Number(val);
      if (agyShuffleSeed > 0) agyShuffleSeed = makeFreshShuffleSeed();
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });
}

function bindChatStickyEvents(stickyBar) {
  stickyBar?.querySelector('#lni-gal-clear-chat-style-chip')?.addEventListener('click', () => {
    chatStyleFilterId = '';
    chatStyleFilterLabel = '';
    chatFloorFilter = 'all';
    renderGallery({ resetScroll: true });
  });

  stickyBar?.querySelector('#lni-gal-cleanup-open')?.addEventListener('click', () => {
    chatCleanupConfirmOpen = true;
    renderGallery({ resetScroll: false });
  });

  stickyBar?.querySelector('#lni-gal-cleanup-cancel')?.addEventListener('click', () => {
    chatCleanupConfirmOpen = false;
    renderGallery({ resetScroll: false });
  });

  stickyBar?.querySelector('#lni-gal-cleanup-confirm')?.addEventListener('click', async () => {
    if (chatCleanupBusy) return;
    const orphans = collectDeletableChatDiskOrphans(getContextSafe(), getSettings(), chatDiskFiles);
    if (orphans.length === 0) {
      chatCleanupConfirmOpen = false;
      renderGallery({ resetScroll: false });
      return;
    }
    chatCleanupBusy = true;
    renderGallery({ resetScroll: false });
    try {
      const res = await deleteChatDiskOrphans(orphans);
      chatCleanupConfirmOpen = false;
      if (res.unsupported && res.deletedCount === 0) {
        callbacks.onToast?.('当前宿主暂不支持直接删图接口，已保留本地文件', 'info');
      } else if (res.deletedCount > 0) {
        callbacks.onToast?.(`已清理 ${res.deletedCount} 张落选废图`, 'ok');
      } else {
        callbacks.onToast?.('未清理到可删除的废图文件', 'info');
      }
    } finally {
      chatCleanupBusy = false;
      renderGallery({ resetScroll: false });
    }
  });

  stickyBar?.querySelectorAll('[data-gal-chat-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextScope = btn.getAttribute('data-gal-chat-scope') === 'char_disk' ? 'char_disk' : 'current';
      if (nextScope === chatScopeMode) return;
      chatScopeMode = nextScope;
      chatFloorFilter = 'all';
      renderGallery({ resetScroll: true });
    });
  });

  stickyBar?.querySelectorAll('[data-gal-chat-floor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = btn.getAttribute('data-gal-chat-floor');
      if (raw === 'all') {
        chatFloorFilter = 'all';
        renderGallery({ resetScroll: false });
        return;
      }
      const floorNum = Number(raw);
      if (Number(chatFloorFilter) === floorNum) {
        chatFloorFilter = 'all';
        activeTargetMesId = floorNum;
        renderGallery({ resetScroll: false, scrollTargetMesId: floorNum });
      } else {
        chatFloorFilter = floorNum;
        activeTargetMesId = floorNum;
        renderGallery({ resetScroll: true });
      }
    });
  });
}

function bindGalleryCardEvents(rootEl) {
  if (!rootEl) return;

  rootEl.querySelectorAll('[data-gal-preview-idx]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest?.('button')) return;
      const idx = Number(el.getAttribute('data-gal-preview-idx'));
      if (Number.isInteger(idx)) openAgyViewerAtIndex(idx);
    });
  });

  rootEl.querySelectorAll('[data-gal-chat-idx]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest?.('button')) return;
      const idx = Number(el.getAttribute('data-gal-chat-idx'));
      if (Number.isInteger(idx)) openChatViewerAtIndex(idx);
    });
  });

  rootEl.querySelectorAll('[data-gal-fav-key]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const favKey = btn.getAttribute('data-gal-fav-key');
      if (!favKey) return;
      const res = toggleGalleryFavorite(favKey);
      syncFavoriteStateInGalleryDom(favKey, res.favorited);
    });
  });

  rootEl.querySelectorAll('[data-agy-apply-style]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const sid = btn.getAttribute('data-agy-apply-style');
      if (sid) applyStyleFromInspector(sid);
    });
  });

  rootEl.querySelectorAll('[data-gal-jump]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mesId = Number(btn.getAttribute('data-gal-jump'));
      closeGalleryDrawer();
      const mesEl = document.querySelector(`#chat .mes[mesid="${mesId}"]`);
      mesEl?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    });
  });

  rootEl.querySelectorAll('[data-gal-download-url]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerDownload(
        btn.getAttribute('data-gal-download-url'),
        btn.getAttribute('data-gal-download-name')
      );
    });
  });

  rootEl.querySelectorAll('[data-gal-set-cur]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const [mesIdStr, shotId, histIdxStr] = String(btn.getAttribute('data-gal-set-cur') || '').split('|');
      const ok = setShotHistoryIndex(Number(mesIdStr), shotId, Number(histIdxStr));
      if (ok) {
        renderGallery({ resetScroll: false });
        callbacks.onToast?.('已设为该分镜当前显示图', 'ok');
      }
    });
  });

  rootEl.querySelectorAll('[data-agy-prompt-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = btn.getAttribute('data-agy-prompt-id');
      const found = getLoadedAgyTrialsCatalog().find((it) => it.id === id);
      if (found) openPromptInspector(found);
    });
  });

  rootEl.querySelectorAll('[data-gal-chat-prompt-key]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = btn.getAttribute('data-gal-chat-prompt-key');
      const found = key ? currentChatItemsByKey.get(key) : null;
      if (found) openChatShotInspector(found);
    });
  });

  rootEl.querySelectorAll('img[data-gal-orig-src]').forEach((img) => {
    const origSrc = img.getAttribute('data-gal-orig-src') || '';
    if (!origSrc) return;
    if (!String(img.src || '').startsWith('data:image/')) {
      void getCachedThumb(origSrc).then((cached) => {
        if (cached && img.getAttribute('data-gal-orig-src') === origSrc) {
          img.src = cached;
        }
      });
      img.addEventListener(
        'load',
        () => {
          if (!String(img.src || '').startsWith('data:image/')) {
            enqueueIdleThumbTask(origSrc, img);
          }
        },
        { once: true }
      );
    }
  });

  rootEl.querySelectorAll('img[data-agy-img-id]').forEach((img) => {
    img.addEventListener('error', () => {
      const id = img.getAttribute('data-agy-img-id');
      const found = getLoadedAgyTrialsCatalog().find((it) => it.id === id);
      const media = img.closest('.lni-gal-media');
      if (!found || !media) return;

      const fallbackUrl = img.getAttribute('data-agy-fallback-url') || '';
      const alreadyTried = img.getAttribute('data-agy-fallback-tried') === '1';
      if (fallbackUrl && !alreadyTried) {
        img.setAttribute('data-agy-fallback-tried', '1');
        img.src = fallbackUrl;
        media.setAttribute('data-gal-preview-url', fallbackUrl);
        const card = media.closest('.lni-gal-card');
        const dlBtn = card?.querySelector('[data-gal-download-url]');
        if (dlBtn) dlBtn.setAttribute('data-gal-download-url', fallbackUrl);
        return;
      }

      media.removeAttribute('data-gal-preview-idx');
      media.removeAttribute('data-gal-preview-url');
      media.removeAttribute('data-gal-preview-title');
      media.innerHTML = buildUnsyncedPlaceholderHtml(found);
      const card = media.closest('.lni-gal-card');
      card?.querySelector('[data-gal-download-url]')?.remove();
    });
  });
}

function bindGalleryBodyEvents(bodyEl) {
  if (!bodyEl) return;
  bindGalleryCardEvents(bodyEl);

  bodyEl.querySelector('#lni-gal-chat-clear-style')?.addEventListener('click', () => {
    chatStyleFilterId = '';
    chatStyleFilterLabel = '';
    chatFloorFilter = 'all';
    renderGallery({ resetScroll: true });
  });

  bodyEl.querySelector('#lni-gal-chat-reset-style-count')?.addEventListener('click', () => {
    if (!chatStyleFilterId) return;
    resetStyleUsageCount(chatStyleFilterId);
    callbacks.onToast?.('已归零该画风生图计数', 'info');
    renderGallery({ resetScroll: false });
  });

  bodyEl.querySelector('#lni-gal-load-more')?.addEventListener('click', () => {
    loadMoreAgyCardsIncremental();
  });

  bodyEl.querySelector('#lni-gal-vault-retry')?.addEventListener('click', () => {
    agyVaultError = '';
    void ensureAgyVaultLoaded();
  });

  bodyEl.querySelector('#lni-gal-go-fetish')?.addEventListener('click', () => {
    agyGroupFilter = 'fetish_366';
    agyEngineFilter = 'all';
    agyModelFilter = 'all';
    agyThemeFilter = 'all';
    agyFloorFilter = 'all';
    agyStyleFilterId = '';
    agyStyleFilterLabel = '';
    agySearchQuery = '';
    agyVisibleCount = PAGE_SIZE;
    patchAgyStickySubregionsAndResults({ resetScroll: true });
  });

  bodyEl.querySelector('#lni-gal-reset-filters')?.addEventListener('click', () => {
    agyGroupFilter = 'all';
    agyEngineFilter = 'all';
    agyModelFilter = 'all';
    agyThemeFilter = 'all';
    agyFloorFilter = 'all';
    agyStyleFilterId = '';
    agyStyleFilterLabel = '';
    agySearchQuery = '';
    agyVisibleCount = PAGE_SIZE;
    const searchInput = galleryOverlayEl?.querySelector('#lni-gal-search-input');
    if (searchInput) searchInput.value = '';
    const clearBtn = galleryOverlayEl?.querySelector('#lni-gal-search-clear');
    if (clearBtn) clearBtn.hidden = true;
    patchAgyStickySubregionsAndResults({ resetScroll: true });
  });
}

function updateAgySubHeader(filteredCount) {
  const subEl = galleryOverlayEl?.querySelector('#lni-gallery-sub-text');
  if (!subEl) return;
  if (agyVaultLoading) {
    subEl.textContent = `全量画集 · 正在加载 ${AGY_TRIALS_TOTAL_COUNT} 张索引`;
    return;
  }
  if (agyVaultError) {
    subEl.textContent = '全量画集 · 索引加载异常';
    return;
  }
  const totalCount = getLoadedAgyTrialsCatalog().length || AGY_TRIALS_TOTAL_COUNT;
  const syncedHint = agySyncProbeOk ? ` · 本地 ${syncedAgyFileSet.size} 张` : '';
  const shuffleHint = agyShuffleSeed > 0 ? ' · 随机排序' : '';
  subEl.textContent = `全量画集 · 匹配 ${filteredCount} / ${totalCount} 张${syncedHint}${shuffleHint}`;
}

function patchAgyResultsOnly({ resetScroll = false } = {}) {
  if (!galleryOverlayEl || activeSource !== 'agy') return;
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');
  if (!bodyEl) return;
  const prevScrollTop = bodyEl.scrollTop;
  const filtered = isAgyTrialsVaultLoaded()
    ? filterAgyCatalog({ shuffleSeed: agyShuffleSeed })
    : [];
  currentAgyRenderedList = filtered;
  updateAgySubHeader(filtered.length);
  bodyEl.innerHTML = renderAgyGalleryBody(filtered);
  bindGalleryBodyEvents(bodyEl);
  attachInfiniteScrollObserver();
  bodyEl.scrollTop = resetScroll ? 0 : prevScrollTop;
  if (resetScroll) lastBodyScrollTop = 0;
}

function patchAgyStickySubregionsAndResults({ resetScroll = false } = {}) {
  if (!galleryOverlayEl || activeSource !== 'agy') return;
  const stickyBar = galleryOverlayEl.querySelector('#lni-gallery-sticky-bar');
  if (!stickyBar) return;

  if (renderedStickyMode !== 'agy' || !stickyBar.querySelector('#lni-gal-search-input')) {
    stickyBar.innerHTML = renderAgyStickyShellHtml();
    renderedStickyMode = 'agy';
    bindAgySearchBarEvents(stickyBar);
    bindAgyStyleChipEvent(stickyBar);
    bindAgyPillsEvents(stickyBar.querySelector('#lni-gal-pills-host'));
  } else {
    const chipSlot = stickyBar.querySelector('#lni-gal-style-chip-slot');
    if (chipSlot) {
      chipSlot.innerHTML = renderAgyStyleChipHtml();
      bindAgyStyleChipEvent(stickyBar);
    }
    const pillsHost = stickyBar.querySelector('#lni-gal-pills-host');
    if (pillsHost) {
      pillsHost.innerHTML = renderAgyPillsHtml();
      bindAgyPillsEvents(pillsHost);
    }
    const searchInput = stickyBar.querySelector('#lni-gal-search-input');
    if (searchInput && searchInput.value !== agySearchQuery) {
      searchInput.value = agySearchQuery;
    }
    const clearBtn = stickyBar.querySelector('#lni-gal-search-clear');
    if (clearBtn) clearBtn.hidden = !agySearchQuery;
  }

  syncTopbarControlsUi();
  patchAgyResultsOnly({ resetScroll });
}

function renderGallery({ resetScroll = false, scrollTargetMesId = null } = {}) {
  if (!galleryOverlayEl) return;
  const ctx = getContextSafe();
  const settings = getSettings();

  galleryOverlayEl.querySelectorAll('[data-gal-source]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-gal-source') === activeSource);
  });

  const stickyBar = galleryOverlayEl.querySelector('#lni-gallery-sticky-bar');
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');
  if (!stickyBar || !bodyEl) return;

  const prevScrollTop = bodyEl.scrollTop;

  if (activeSource === 'chat') {
    chatRenderCount += 1;
    disconnectInfiniteObserver();
    const allGroups = collectChatGalleryGroups(ctx, settings, chatDiskFiles);
    const groups = filterChatGroupsByStyle(allGroups, chatStyleFilterId);
    stickyBar.innerHTML = renderChatStickyBar(groups);
    renderedStickyMode = 'chat';
    bindChatStickyEvents(stickyBar);
    bodyEl.innerHTML = renderChatGalleryBody(groups);
    bindGalleryBodyEvents(bodyEl);
    syncTopbarControlsUi();

    if (scrollTargetMesId !== null && scrollTargetMesId !== undefined && chatFloorFilter === 'all') {
      scrollToChatFloor(scrollTargetMesId, { smooth: false });
    } else {
      bodyEl.scrollTop = resetScroll ? 0 : prevScrollTop;
      if (resetScroll) lastBodyScrollTop = 0;
    }
  } else {
    patchAgyStickySubregionsAndResults({ resetScroll });
  }
}

async function ensureAgyVaultLoaded(fetchImpl = globalThis.fetch) {
  if (isAgyTrialsVaultLoaded() || agyVaultLoading) return;
  agyVaultLoading = true;
  agyVaultError = '';
  if (galleryOverlayEl && !galleryOverlayEl.hidden && activeSource === 'agy') {
    patchAgyResultsOnly({ resetScroll: false });
  }
  try {
    await loadAgyTrialsVault(fetchImpl);
    agySearchIndexCache = new WeakMap();
  } catch (err) {
    agyVaultError = err?.message || '读取全量画集索引失败';
  } finally {
    agyVaultLoading = false;
    if (galleryOverlayEl && !galleryOverlayEl.hidden && activeSource === 'agy') {
      patchAgyStickySubregionsAndResults({ resetScroll: false });
    }
  }
}

export async function refreshChatDiskFiles(
  targetMesIdToAnchor = null,
  fetchImpl = globalThis.fetch
) {
  const ctx = getContextSafe();
  const settings = getSettings();
  const folder = sanitizeFolderName(getCurrentCharacterName(ctx));
  if (!folder) return false;
  const res = await listServerImages(folder, ctx, fetchImpl);
  if (!res.ok) return false;

  const prevGroups = collectChatGalleryGroups(ctx, settings, chatDiskFiles);
  const prevNames = new Set();
  for (const g of prevGroups) {
    for (const it of g.items) {
      if (it.filename) prevNames.add(it.filename);
    }
  }
  const prevOrphanCount = collectDeletableChatDiskOrphans(ctx, settings, chatDiskFiles).length;
  const prevOtherCount = countOtherChatDiskFiles(ctx, chatDiskFiles);

  chatDiskCacheFolder = folder;
  chatDiskFiles = res.files;

  const nextGroups = collectChatGalleryGroups(ctx, settings, chatDiskFiles);
  let hasNewOrphan = false;
  for (const g of nextGroups) {
    for (const it of g.items) {
      if (it.filename && !prevNames.has(it.filename)) {
        hasNewOrphan = true;
        break;
      }
    }
    if (hasNewOrphan) break;
  }
  const nextOrphanCount = collectDeletableChatDiskOrphans(ctx, settings, chatDiskFiles).length;
  const nextOtherCount = countOtherChatDiskFiles(ctx, chatDiskFiles);

  if (!hasNewOrphan && nextOrphanCount === prevOrphanCount && nextOtherCount === prevOtherCount) {
    return false;
  }

  if (galleryOverlayEl && !galleryOverlayEl.hidden && activeSource === 'chat') {
    const shouldScrollTarget =
      targetMesIdToAnchor !== null &&
      targetMesIdToAnchor !== undefined &&
      chatFloorFilter === 'all' &&
      !galleryOverlayEl.querySelector(`#lni-gal-floor-${Number(targetMesIdToAnchor)}`);
    renderGallery({
      resetScroll: false,
      scrollTargetMesId: shouldScrollTarget ? targetMesIdToAnchor : null,
    });
    return true;
  }
  return false;
}

async function probeAgySyncedFilesOnce() {
  if (agySyncProbed) return;
  agySyncProbed = true;
  const res = await listServerImages(AGY_TRIALS_FOLDER, getContextSafe());
  if (res.ok) {
    agySyncProbeOk = true;
    syncedAgyFileSet = new Set(res.files.map(extractBasename).filter(Boolean));
    if (galleryOverlayEl && !galleryOverlayEl.hidden && activeSource === 'agy') {
      patchAgyResultsOnly({ resetScroll: false });
    }
  } else {
    agySyncProbeOk = false;
  }
}

export function openGalleryDrawer({
  targetMesId = null,
  source = null,
  styleId = undefined,
  styleLabel = '',
  chatStyleId = undefined,
} = {}) {
  if (typeof document === 'undefined') return;
  ensureGalleryShell();

  const hasTarget = targetMesId !== null && targetMesId !== undefined && Number.isInteger(Number(targetMesId));
  if (hasTarget) {
    activeSource = 'chat';
    chatFloorFilter = 'all';
    activeTargetMesId = Number(targetMesId);
  } else {
    activeTargetMesId = null;
    if (source === 'agy' || source === 'chat') {
      activeSource = source;
    }
    if (activeSource === 'chat') {
      chatFloorFilter = 'all';
    }
  }

  if (styleId !== undefined) {
    const cleanStyleId = String(styleId || '').trim();
    agyStyleFilterId = cleanStyleId;
    agyStyleFilterLabel = cleanStyleId
      ? stripExcl(styleLabel || findStyleById(cleanStyleId, getSettings())?.name || cleanStyleId)
      : '';
    if (cleanStyleId) {
      activeSource = 'agy';
      agyGroupFilter = 'all';
      agyEngineFilter = 'all';
      agyModelFilter = 'all';
      agyThemeFilter = 'all';
      agyFloorFilter = 'all';
      agySearchQuery = '';
      agyVisibleCount = PAGE_SIZE;
    }
  }

  if (chatStyleId !== undefined) {
    const cleanChatStyleId = String(chatStyleId || '').trim();
    chatStyleFilterId = cleanChatStyleId;
    chatStyleFilterLabel = cleanChatStyleId
      ? stripExcl(styleLabel || findStyleById(cleanChatStyleId, getSettings())?.name || cleanChatStyleId)
      : '';
    if (cleanChatStyleId) {
      activeSource = 'chat';
      activeTargetMesId = null;
      chatFloorFilter = 'all';
    }
  } else if (activeSource === 'chat') {
    chatStyleFilterId = '';
    chatStyleFilterLabel = '';
  }

  stickyManualCollapsed = false;
  setStickyCollapsed(false);
  lastBodyScrollTop = 0;

  const ctx = getContextSafe();
  const curFolder = sanitizeFolderName(getCurrentCharacterName(ctx));
  const curScopeKey = `${curFolder}::${getCurrentChatId(ctx)}`;
  if (chatDiskCacheFolder !== curFolder) {
    chatDiskCacheFolder = curFolder;
    chatDiskFiles = [];
  }
  if (lastOpenedChatScopeKey !== curScopeKey) {
    lastOpenedChatScopeKey = curScopeKey;
    chatScopeMode = 'current';
    chatFloorFilter = 'all';
    chatCleanupConfirmOpen = false;
  }

  const effectiveTargetMesId = activeTargetMesId !== null ? activeTargetMesId : null;
  galleryOverlayEl.hidden = false;
  renderGallery({
    resetScroll: effectiveTargetMesId === null,
    scrollTargetMesId: effectiveTargetMesId,
  });

  if (activeSource === 'chat') {
    refreshChatDiskFiles(effectiveTargetMesId);
  } else {
    agyVisibleCount = PAGE_SIZE;
    void ensureAgyVaultLoaded();
    probeAgySyncedFilesOnce();
  }
}

export function closeGalleryDrawer() {
  if (agySearchDebounceTimer) {
    clearTimeout(agySearchDebounceTimer);
    agySearchDebounceTimer = null;
  }
  disconnectInfiniteObserver();
  if (galleryOverlayEl) {
    galleryOverlayEl.hidden = true;
  }
  if (promptOverlayEl) {
    promptOverlayEl.hidden = true;
  }
}
