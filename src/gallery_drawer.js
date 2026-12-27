import {
  findStyleById,
  getContextSafe,
  getCurrentCharacterName,
  getSettings,
  sanitizeFolderName,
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

const PAGE_SIZE = 24;
const SEARCH_DEBOUNCE_MS = 180;
const FLOOR_ENABLED_SUITES = new Set(['v45_64', 'bench_4m', 'adaze_62']);

const AGY_GROUP_FILTERS = [
  { id: 'all', label: '全部' },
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
let activeTargetMesId = null;

let agyGroupFilter = 'all';
let agyEngineFilter = 'all'; // 'all' | 'v45' | 'v5'
let agyModelFilter = 'all'; // 'all' | '4c' | '4n' | '4h' | '4he'
let agyThemeFilter = 'all'; // 'all' | 'T1' | 'T2' | 'T3'
let agyFloorFilter = 'all'; // 'all' | number
let agyStyleFilterId = '';
let agyStyleFilterLabel = '';
let agySearchQuery = '';
let agyVisibleCount = PAGE_SIZE;
let agySearchDebounceTimer = null;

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
  onToast: () => {},
};

export function initGalleryDrawer(opts = {}) {
  callbacks = { ...callbacks, ...opts };
}

export function getGalleryStateForTest() {
  return {
    activeSource,
    agyGroupFilter,
    agyEngineFilter,
    agyModelFilter,
    agyThemeFilter,
    agyFloorFilter,
    agyStyleFilterId,
    agyStyleFilterLabel,
    agySearchQuery,
    agyVaultLoading,
    agyVaultError,
    vaultLoaded: isAgyTrialsVaultLoaded(),
  };
}

export function resetGalleryStateForTest() {
  if (agySearchDebounceTimer) {
    clearTimeout(agySearchDebounceTimer);
    agySearchDebounceTimer = null;
  }
  activeSource = 'chat';
  renderedStickyMode = '';
  chatFloorFilter = 'all';
  activeTargetMesId = null;
  agyGroupFilter = 'all';
  agyEngineFilter = 'all';
  agyModelFilter = 'all';
  agyThemeFilter = 'all';
  agyFloorFilter = 'all';
  agyStyleFilterId = '';
  agyStyleFilterLabel = '';
  agySearchQuery = '';
  agyVisibleCount = PAGE_SIZE;
  agyVaultLoading = false;
  agyVaultError = '';
  agySearchIndexCache = new WeakMap();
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

export function collectChatGalleryGroups(ctx = getContextSafe(), settings = getSettings(), diskFiles = []) {
  const floorMap = new Map();
  const folder = sanitizeFolderName(getCurrentCharacterName(ctx));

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
        if (group.seenUrls.has(imageUrl) || (baseName && group.seenNames.has(baseName))) {
          return;
        }
        group.seenUrls.add(imageUrl);
        if (baseName) group.seenNames.add(baseName);
        const styleObj = findStyleById(styleId || shot.styleId, settings);
        group.items.push({
          key: `chat_${mesId}_${shot.id}_${historyIndex ?? 'cur'}`,
          mesId,
          shotId: shot.id,
          shotIndex: shot.shotIndex || 1,
          imageUrl,
          filename: baseName || `luker_f${mesId}_s${shot.shotIndex || 1}.png`,
          engine: engine === 'v5' ? 'v5' : 'v45',
          styleName: styleObj?.name || '',
          titleZh: stripExcl(shot.titleZh || shot.stageLabel || `第 ${mesId} 楼插图`),
          seed: seed || shot.seed || '',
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
    const match = baseName.match(/^lni_f(\d+)_s(\d+)_(\d+)_/i);
    if (!match) continue;
    const mesId = Number(match[1]);
    const shotIndex = Number(match[3]) || 1;
    if (!Number.isInteger(mesId)) continue;
    const url = rawFile.startsWith('/') ? rawFile : `/user/images/${folder}/${baseName}`;
    const group = ensureFloor(mesId);
    if (group.seenUrls.has(url) || group.seenNames.has(baseName)) continue;
    group.seenUrls.add(url);
    group.seenNames.add(baseName);
    group.items.push({
      key: `disk_${mesId}_${baseName}`,
      mesId,
      shotId: null,
      shotIndex,
      imageUrl: url,
      filename: baseName,
      engine: 'v45',
      styleName: '磁盘留存',
      titleZh: `#${mesId} 楼磁盘留存原图`,
      seed: '',
      isCurrent: false,
      historyIndex: null,
      isDiskOrphan: true,
      versionBadge: `#${shotIndex} · 磁盘留存`,
    });
  }

  return Array.from(floorMap.values())
    .filter((g) => g.items.length > 0)
    .sort((a, b) => b.mesId - a.mesId)
    .map(({ mesId, items }) => ({ mesId, items }));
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
} = {}) {
  const list = Array.isArray(items) ? items : [];
  const normModelFilter = model && model !== 'all' ? normalizeAgyModelKey(model) : '';
  const terms = String(query || '')
    .trim()
    .toLowerCase()
    .split(/[\s,，]+/)
    .filter(Boolean);

  return list.filter((item) => {
    if (group && group !== 'all') {
      if (['4c', '4ch', '4n', '4h', '4he', 'helium'].includes(group)) {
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

function renderChatStickyBar(groups) {
  return `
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
      ${AGY_GROUP_FILTERS.map(
        (g) =>
          `<button type="button" class="lni-gal-pill ${agyGroupFilter === g.id ? 'is-active' : ''}" data-gal-agy-group="${escapeHtml(g.id)}">${escapeHtml(g.label)}</button>`
      ).join('')}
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

function renderChatGalleryBody(groups) {
  const hasTarget = activeTargetMesId !== null && activeTargetMesId !== undefined && Number.isInteger(Number(activeTargetMesId));
  const targetExists = hasTarget && groups.some((g) => g.mesId === Number(activeTargetMesId));

  if (groups.length === 0) {
    return `
      <div class="lni-gal-empty">
        <div class="lni-gal-empty-icon"><i class="fa-regular fa-images"></i></div>
        <div class="lni-gal-empty-title">本局聊天暂无生图记录</div>
        <div class="lni-gal-empty-sub">轻点任意 AI 楼层第二排工具栏的画板图标即可生成插图，或切换到上方「全量画集」查阅基准画集。</div>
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

  return `
    ${noticeHtml}
    ${visibleGroups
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
          <div class="lni-gal-grid">
            ${g.items
              .map(
                (item) => `
              <article class="lni-gal-card ${item.isCurrent ? 'is-current-ver' : ''}" data-gal-item-key="${escapeHtml(item.key)}">
                <div class="lni-gal-media" data-gal-preview-url="${escapeHtml(item.imageUrl)}" data-gal-preview-title="${escapeHtml(item.titleZh)}">
                  <img class="lni-gal-thumb" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.titleZh)}" loading="lazy" decoding="async" />
                  <span class="lni-gal-corner-tl ${item.isDiskOrphan ? 'is-disk' : item.isCurrent ? 'is-cur' : ''}">${escapeHtml(item.versionBadge)}</span>
                  <span class="lni-gal-corner-tr ${item.engine === 'v5' ? 'is-v5' : 'is-v45'}">${item.isDiskOrphan ? '磁盘' : item.engine === 'v5' ? 'V5' : 'V4.5'}</span>
                </div>
                <div class="lni-gal-foot">
                  <div class="lni-gal-card-title" title="${escapeHtml(item.titleZh)}">${escapeHtml(item.titleZh)}</div>
                  <div class="lni-gal-card-actions">
                    ${
                      !item.isCurrent && !item.isDiskOrphan && item.shotId && Number.isInteger(item.historyIndex)
                        ? `<button type="button" class="lni-gal-act-btn is-accent" data-gal-set-cur="${item.mesId}|${escapeHtml(item.shotId)}|${item.historyIndex}" title="设为当前图" aria-label="设为当前图"><i class="fa-solid fa-check"></i></button>`
                        : ''
                    }
                    <button type="button" class="lni-gal-act-btn" data-gal-jump="${item.mesId}" title="跳至该楼" aria-label="跳至该楼"><i class="fa-solid fa-location-arrow"></i></button>
                    <button type="button" class="lni-gal-act-btn" data-gal-download-url="${escapeHtml(item.imageUrl)}" data-gal-download-name="${escapeHtml(item.filename)}" title="保存原图" aria-label="保存原图"><i class="fa-solid fa-download"></i></button>
                  </div>
                </div>
              </article>`
              )
              .join('')}
          </div>
        </section>`;
      })
      .join('')}
  `;
}

function renderAgyGalleryBody(filtered) {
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
    <div class="lni-gal-grid is-agy-grid">
      ${slice
        .map((item) => {
          const imgState = resolveGalleryCardImageState(item);
          const tlLabel = formatAgyCardCornerTag(item);
          return `
          <article class="lni-gal-card" data-agy-id="${escapeHtml(item.id)}">
            <div class="lni-gal-media" data-agy-media-id="${escapeHtml(item.id)}" ${!imgState.showPlaceholder ? `data-gal-preview-url="${escapeHtml(imgState.imgSrc)}" data-gal-preview-title="${escapeHtml(item.titleZh)}"` : ''}>
              ${
                imgState.showPlaceholder
                  ? buildUnsyncedPlaceholderHtml(item)
                  : `<img class="lni-gal-thumb" src="${escapeHtml(imgState.imgSrc)}" alt="${escapeHtml(item.titleZh)}" loading="lazy" decoding="async" data-agy-img-id="${escapeHtml(item.id)}" ${imgState.fallbackUrl ? `data-agy-fallback-url="${escapeHtml(imgState.fallbackUrl)}"` : ''} />
                     <span class="lni-gal-corner-tl">${escapeHtml(tlLabel)}</span>
                     <span class="lni-gal-corner-tr ${item.engine === 'v5' ? 'is-v5' : 'is-v45'}">${item.engine === 'v5' ? 'V5' : 'V4.5'}</span>`
              }
            </div>
            <div class="lni-gal-foot">
              <div class="lni-gal-card-title" title="${escapeHtml(item.titleZh)}">${escapeHtml(item.titleZh)}</div>
              <div class="lni-gal-card-actions">
                <button type="button" class="lni-gal-act-btn is-word" data-agy-prompt-id="${escapeHtml(item.id)}" title="查看与复制提示词" aria-label="查看提示词">词</button>
                ${
                  !imgState.showPlaceholder
                    ? `<button type="button" class="lni-gal-act-btn" data-gal-download-url="${escapeHtml(imgState.imgSrc)}" data-gal-download-name="${escapeHtml(item.filename)}" title="保存原图" aria-label="保存原图"><i class="fa-solid fa-download"></i></button>`
                    : ''
                }
              </div>
            </div>
          </article>`;
        })
        .join('')}
    </div>
    ${
      remaining > 0
        ? `<div class="lni-gal-load-more-wrap">
             <button type="button" id="lni-gal-load-more" class="lni-btn lni-gal-load-more">加载更多（剩余 ${remaining} 张）</button>
           </div>`
        : `<div class="lni-gal-end-hint">已展示全部 ${filtered.length} 项匹配记录</div>`
    }
  `;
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

function ensureGalleryShell() {
  if (galleryOverlayEl && document.body.contains(galleryOverlayEl)) return galleryOverlayEl;

  galleryOverlayEl = document.createElement('div');
  galleryOverlayEl.id = 'lni-gallery-overlay';
  galleryOverlayEl.setAttribute('data-lni-ignore', '1');
  galleryOverlayEl.hidden = true;
  galleryOverlayEl.innerHTML = `
    <div class="lni-bottom-sheet lni-gallery-sheet">
      <div class="lni-sheet-handle"></div>
      <div class="lni-sheet-header">
        <div class="lni-sheet-title-wrap">
          <div class="lni-sheet-title">
            <i class="fa-solid fa-images"></i>
            <span>生图图库</span>
          </div>
          <div class="lni-sheet-sub" id="lni-gallery-sub-text">加载中</div>
        </div>
        <div class="lni-header-right">
          <button type="button" id="lni-gallery-to-settings" class="lni-header-pill-btn" aria-label="切换到设置工作台">
            <i class="fa-solid fa-sliders"></i>
            <span>设置</span>
          </button>
          <button type="button" id="lni-gallery-close" class="lni-icon-close" aria-label="关闭图库">✕</button>
        </div>
      </div>
      <div class="lni-gal-source-bar">
        <button type="button" class="lni-gal-source-btn" data-gal-source="chat">本局聊天</button>
        <button type="button" class="lni-gal-source-btn" data-gal-source="agy">全量画集</button>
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

  galleryOverlayEl.querySelectorAll('[data-gal-source]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-gal-source');
      if (next === activeSource) return;
      activeSource = next === 'agy' ? 'agy' : 'chat';
      if (activeSource === 'agy') {
        agyVisibleCount = PAGE_SIZE;
        void ensureAgyVaultLoaded();
        probeAgySyncedFilesOnce();
      }
      renderGallery({ resetScroll: true });
    });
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
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-engine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyEngineFilter = btn.getAttribute('data-gal-agy-engine') || 'all';
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyModelFilter = btn.getAttribute('data-gal-agy-model') || 'all';
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyThemeFilter = btn.getAttribute('data-gal-agy-theme') || 'all';
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });

  pillsHost.querySelectorAll('[data-gal-agy-floor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-gal-agy-floor') || 'all';
      agyFloorFilter = val === 'all' ? 'all' : Number(val);
      agyVisibleCount = PAGE_SIZE;
      patchAgyStickySubregionsAndResults({ resetScroll: true });
    });
  });
}

function bindChatStickyEvents(stickyBar) {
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

function bindGalleryBodyEvents(bodyEl) {
  if (!bodyEl) return;

  bodyEl.querySelectorAll('[data-gal-preview-url]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest?.('button')) return;
      const url = el.getAttribute('data-gal-preview-url');
      const title = el.getAttribute('data-gal-preview-title') || '插图预览';
      if (url) openFloatingViewer(url, title);
    });
  });

  bodyEl.querySelectorAll('[data-gal-jump]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mesId = Number(btn.getAttribute('data-gal-jump'));
      closeGalleryDrawer();
      const mesEl = document.querySelector(`#chat .mes[mesid="${mesId}"]`);
      mesEl?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    });
  });

  bodyEl.querySelectorAll('[data-gal-download-url]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerDownload(
        btn.getAttribute('data-gal-download-url'),
        btn.getAttribute('data-gal-download-name')
      );
    });
  });

  bodyEl.querySelectorAll('[data-gal-set-cur]').forEach((btn) => {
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

  bodyEl.querySelectorAll('[data-agy-prompt-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = btn.getAttribute('data-agy-prompt-id');
      const found = getLoadedAgyTrialsCatalog().find((it) => it.id === id);
      if (found) openPromptInspector(found);
    });
  });

  bodyEl.querySelectorAll('img[data-agy-img-id]').forEach((img) => {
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

      media.removeAttribute('data-gal-preview-url');
      media.removeAttribute('data-gal-preview-title');
      media.innerHTML = buildUnsyncedPlaceholderHtml(found);
      const card = media.closest('.lni-gal-card');
      card?.querySelector('[data-gal-download-url]')?.remove();
    });
  });

  bodyEl.querySelector('#lni-gal-load-more')?.addEventListener('click', () => {
    agyVisibleCount += PAGE_SIZE;
    patchAgyResultsOnly({ resetScroll: false });
  });

  bodyEl.querySelector('#lni-gal-vault-retry')?.addEventListener('click', () => {
    agyVaultError = '';
    void ensureAgyVaultLoaded();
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
  subEl.textContent = `全量画集 · 匹配 ${filteredCount} / ${totalCount} 张${syncedHint}`;
}

function patchAgyResultsOnly({ resetScroll = false } = {}) {
  if (!galleryOverlayEl || activeSource !== 'agy') return;
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');
  if (!bodyEl) return;
  const prevScrollTop = bodyEl.scrollTop;
  const filtered = isAgyTrialsVaultLoaded() ? filterAgyCatalog() : [];
  updateAgySubHeader(filtered.length);
  bodyEl.innerHTML = renderAgyGalleryBody(filtered);
  bindGalleryBodyEvents(bodyEl);
  bodyEl.scrollTop = resetScroll ? 0 : prevScrollTop;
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

  patchAgyResultsOnly({ resetScroll });
}

function renderGallery({ resetScroll = false, scrollTargetMesId = null } = {}) {
  if (!galleryOverlayEl) return;
  const ctx = getContextSafe();
  const settings = getSettings();

  galleryOverlayEl.querySelectorAll('[data-gal-source]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-gal-source') === activeSource);
  });

  const subEl = galleryOverlayEl.querySelector('#lni-gallery-sub-text');
  const stickyBar = galleryOverlayEl.querySelector('#lni-gallery-sticky-bar');
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');
  if (!stickyBar || !bodyEl) return;

  const prevScrollTop = bodyEl.scrollTop;

  if (activeSource === 'chat') {
    const groups = collectChatGalleryGroups(ctx, settings, chatDiskFiles);
    const totalImages = groups.reduce((acc, g) => acc + g.items.length, 0);
    if (subEl) {
      subEl.textContent =
        groups.length > 0 ? `本局 ${totalImages} 张 · ${groups.length} 个楼层` : '本局暂无生图';
    }
    stickyBar.innerHTML = renderChatStickyBar(groups);
    renderedStickyMode = 'chat';
    bindChatStickyEvents(stickyBar);
    bodyEl.innerHTML = renderChatGalleryBody(groups);
    bindGalleryBodyEvents(bodyEl);

    if (scrollTargetMesId !== null && scrollTargetMesId !== undefined && chatFloorFilter === 'all') {
      scrollToChatFloor(scrollTargetMesId, { smooth: false });
    } else {
      bodyEl.scrollTop = resetScroll ? 0 : prevScrollTop;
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

async function refreshChatDiskFiles(targetMesIdToAnchor = null) {
  const ctx = getContextSafe();
  const folder = sanitizeFolderName(getCurrentCharacterName(ctx));
  if (!folder) return;
  const res = await listServerImages(folder, ctx);
  if (!res.ok) return;
  chatDiskCacheFolder = folder;
  chatDiskFiles = res.files;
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
  }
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

  const ctx = getContextSafe();
  const curFolder = sanitizeFolderName(getCurrentCharacterName(ctx));
  if (chatDiskCacheFolder !== curFolder) {
    chatDiskCacheFolder = curFolder;
    chatDiskFiles = [];
  }

  galleryOverlayEl.hidden = false;
  renderGallery({
    resetScroll: !hasTarget,
    scrollTargetMesId: hasTarget ? Number(targetMesId) : null,
  });

  if (activeSource === 'chat') {
    refreshChatDiskFiles(hasTarget ? Number(targetMesId) : null);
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
  if (galleryOverlayEl) {
    galleryOverlayEl.hidden = true;
  }
  if (promptOverlayEl) {
    promptOverlayEl.hidden = true;
  }
}
