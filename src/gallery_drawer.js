import {
  findStyleById,
  getContextSafe,
  getCurrentCharacterName,
  getSettings,
  sanitizeFolderName,
} from './config.js';
import {
  AGY_TRIALS_CATALOG,
  AGY_TRIALS_FOLDER,
  resolveAgyTrialImageUrl,
} from './data/agy_trials_catalog.js';
import { openFloatingViewer } from './floating_viewer.js';
import { getFloorSwipeRecord, setShotHistoryIndex } from './floor_renderer.js';

const PAGE_SIZE = 24;

const AGY_GROUP_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'v45_64', label: 'V4.5双镜(64)' },
  { id: '4ch', label: '4CH' },
  { id: '4n', label: '4N' },
  { id: '4h', label: '4H' },
  { id: 'helium', label: 'Helium' },
  { id: 'takaki_init', label: '画风初测(6)' },
];

const AGY_FLOORS = Array.from(
  new Set(
    AGY_TRIALS_CATALOG.map((item) => item.floor).filter((f) => Number.isInteger(f))
  )
).sort((a, b) => a - b);

let galleryOverlayEl = null;
let promptOverlayEl = null;
let activeSource = 'chat'; // 'chat' | 'agy'
let chatFloorFilter = 'all'; // 'all' | number
let activeTargetMesId = null;

let agyGroupFilter = 'all';
let agyEngineFilter = 'all'; // 'all' | 'v45' | 'v5'
let agyFloorFilter = 'all'; // 'all' | number
let agyVisibleCount = PAGE_SIZE;

let chatDiskCacheFolder = '';
let chatDiskFiles = [];
let agySyncProbed = false;
let agySyncProbeOk = false;
let syncedAgyFileSet = new Set();

let callbacks = {
  onOpenWorkbench: () => {},
  onToast: () => {},
};

export function initGalleryDrawer(opts = {}) {
  callbacks = { ...callbacks, ...opts };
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

export function filterAgyCatalog({
  group = agyGroupFilter,
  engine = agyEngineFilter,
  floor = agyFloorFilter,
} = {}) {
  return AGY_TRIALS_CATALOG.filter((item) => {
    if (group !== 'all') {
      if (group === 'v45_64' && item.suite !== 'v45_64') return false;
      if (group === 'takaki_init' && item.suite !== 'takaki_init') return false;
      if (['4ch', '4n', '4h', 'helium'].includes(group) && item.modelKey !== group) return false;
    }
    if (engine !== 'all' && item.engine !== engine) return false;
    if (floor !== 'all' && item.floor !== Number(floor)) return false;
    return true;
  });
}

function buildUnsyncedPlaceholderHtml(item) {
  const floorTag = item.floor != null ? `F${String(item.floor).padStart(2, '0')}` : '初测';
  const modelTag =
    item.suite === 'bench_4m'
      ? String(item.modelKey || '').toUpperCase()
      : item.suite === 'v45_64'
        ? `双镜 ${item.shot || 'A'}`
        : '画风初测';
  return `
    <div class="lni-gal-placeholder">
      <div class="lni-gal-placeholder-top">
        <span class="lni-gal-ph-chip">${escapeHtml(floorTag)} · ${escapeHtml(modelTag)}</span>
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

function renderAgyStickyBar() {
  return `
    <div class="lni-gal-pill-strip" data-gal-strip="agy-group">
      ${AGY_GROUP_FILTERS.map(
        (g) =>
          `<button type="button" class="lni-gal-pill ${agyGroupFilter === g.id ? 'is-active' : ''}" data-gal-agy-group="${escapeHtml(g.id)}">${escapeHtml(g.label)}</button>`
      ).join('')}
    </div>
    <div class="lni-gal-pill-strip" data-gal-strip="agy-engine-floor">
      <button type="button" class="lni-gal-pill ${agyEngineFilter === 'all' ? 'is-active' : ''}" data-gal-agy-engine="all">全部引擎</button>
      <button type="button" class="lni-gal-pill ${agyEngineFilter === 'v45' ? 'is-active' : ''}" data-gal-agy-engine="v45">V4.5</button>
      <button type="button" class="lni-gal-pill ${agyEngineFilter === 'v5' ? 'is-active' : ''}" data-gal-agy-engine="v5">V5</button>
      <span class="lni-gal-pill-divider" aria-hidden="true"></span>
      <button type="button" class="lni-gal-pill ${agyFloorFilter === 'all' ? 'is-active' : ''}" data-gal-agy-floor="all">全部楼层</button>
      ${AGY_FLOORS.map(
        (f) =>
          `<button type="button" class="lni-gal-pill ${Number(agyFloorFilter) === f ? 'is-active' : ''}" data-gal-agy-floor="${f}">#${String(f).padStart(2, '0')}</button>`
      ).join('')}
    </div>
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
        <div class="lni-gal-empty-sub">轻点任意 AI 楼层第二排工具栏的画板图标即可生成插图，或切换到上方「AGY 试跑」查阅基准画集。</div>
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
  if (filtered.length === 0) {
    return `
      <div class="lni-gal-empty">
        <div class="lni-gal-empty-icon"><i class="fa-solid fa-filter"></i></div>
        <div class="lni-gal-empty-title">当前筛选条件下暂无试跑记录</div>
        <div class="lni-gal-empty-sub">请放宽上方的组别、引擎或楼层筛选条件。</div>
      </div>
    `;
  }

  const slice = filtered.slice(0, agyVisibleCount);
  const remaining = Math.max(0, filtered.length - slice.length);

  return `
    <div class="lni-gal-grid is-agy-grid">
      ${slice
        .map((item) => {
          const url = resolveAgyTrialImageUrl(item.filename);
          const knownUnsynced = agySyncProbeOk && !syncedAgyFileSet.has(item.filename);
          const tlLabel =
            item.suite === 'v45_64'
              ? `F${String(item.floor).padStart(2, '0')} · ${item.shot || 'A'}`
              : item.suite === 'bench_4m'
                ? `F${String(item.floor).padStart(2, '0')} · ${String(item.modelKey || '').toUpperCase()}`
                : '初测';
          return `
          <article class="lni-gal-card" data-agy-id="${escapeHtml(item.id)}">
            <div class="lni-gal-media" data-agy-media-id="${escapeHtml(item.id)}" ${!knownUnsynced ? `data-gal-preview-url="${escapeHtml(url)}" data-gal-preview-title="${escapeHtml(item.titleZh)}"` : ''}>
              ${
                knownUnsynced
                  ? buildUnsyncedPlaceholderHtml(item)
                  : `<img class="lni-gal-thumb" src="${escapeHtml(url)}" alt="${escapeHtml(item.titleZh)}" loading="lazy" decoding="async" data-agy-img-id="${escapeHtml(item.id)}" />
                     <span class="lni-gal-corner-tl">${escapeHtml(tlLabel)}</span>
                     <span class="lni-gal-corner-tr ${item.engine === 'v5' ? 'is-v5' : 'is-v45'}">${item.engine === 'v5' ? 'V5' : 'V4.5'}</span>`
              }
            </div>
            <div class="lni-gal-foot">
              <div class="lni-gal-card-title" title="${escapeHtml(item.titleZh)}">${escapeHtml(item.titleZh)}</div>
              <div class="lni-gal-card-actions">
                <button type="button" class="lni-gal-act-btn is-word" data-agy-prompt-id="${escapeHtml(item.id)}" title="查看与复制提示词" aria-label="查看提示词">词</button>
                ${
                  !knownUnsynced
                    ? `<button type="button" class="lni-gal-act-btn" data-gal-download-url="${escapeHtml(url)}" data-gal-download-name="${escapeHtml(item.filename)}" title="保存原图" aria-label="保存原图"><i class="fa-solid fa-download"></i></button>`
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
  const metaParts = [
    item.suiteLabel || '',
    item.floor != null ? `#${String(item.floor).padStart(2, '0')} 楼` : '',
    item.suite === 'bench_4m' ? String(item.modelKey || '').toUpperCase() : '',
    item.engine === 'v5' ? 'V5' : 'V4.5',
    item.reusedBaseline ? '复用基准原图' : '',
  ].filter(Boolean);

  sheet.innerHTML = `
    <div class="lni-sheet-handle"></div>
    <div class="lni-sheet-header">
      <div class="lni-sheet-title-wrap">
        <div class="lni-sheet-title"><i class="fa-solid fa-code"></i><span>试跑完整提示词</span></div>
        <div class="lni-sheet-sub">${escapeHtml(metaParts.join(' · '))}</div>
      </div>
      <button type="button" id="lni-pi-close" class="lni-icon-close" aria-label="关闭">✕</button>
    </div>
    <div class="lni-sheet-body">
      <div class="lni-card">
        <div class="lni-card-title"><span>${escapeHtml(item.titleZh)}</span></div>
        <div class="lni-gal-pi-file">${escapeHtml(item.filename)}</div>
        <textarea class="lni-textarea lni-gal-pi-textarea" id="lni-pi-prompt" readonly>${escapeHtml(item.prompt || '')}</textarea>
        <div class="lni-btn-row">
          <button type="button" class="lni-btn lni-btn-primary" id="lni-pi-copy">
            <i class="fa-regular fa-copy"></i>
            <span>复制完整提示词</span>
          </button>
        </div>
      </div>
    </div>
  `;

  sheet.querySelector('#lni-pi-close')?.addEventListener('click', () => {
    promptOverlayEl.hidden = true;
  });
  sheet.querySelector('#lni-pi-copy')?.addEventListener('click', async () => {
    const ok = await copyTextSafe(item.prompt || '');
    callbacks.onToast?.(ok ? '已复制完整提示词' : '当前环境无法自动复制，请长按文本框手动复制', ok ? 'ok' : 'warn');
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
        <button type="button" class="lni-gal-source-btn" data-gal-source="agy">AGY 试跑</button>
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
        probeAgySyncedFilesOnce();
      }
      renderGallery({ resetScroll: true });
    });
  });

  document.body.appendChild(galleryOverlayEl);
  return galleryOverlayEl;
}

function bindGalleryDynamicEvents() {
  if (!galleryOverlayEl) return;
  const stickyBar = galleryOverlayEl.querySelector('#lni-gallery-sticky-bar');
  const bodyEl = galleryOverlayEl.querySelector('#lni-gallery-body');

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

  stickyBar?.querySelectorAll('[data-gal-agy-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyGroupFilter = btn.getAttribute('data-gal-agy-group') || 'all';
      agyVisibleCount = PAGE_SIZE;
      renderGallery({ resetScroll: true });
    });
  });

  stickyBar?.querySelectorAll('[data-gal-agy-engine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      agyEngineFilter = btn.getAttribute('data-gal-agy-engine') || 'all';
      agyVisibleCount = PAGE_SIZE;
      renderGallery({ resetScroll: true });
    });
  });

  stickyBar?.querySelectorAll('[data-gal-agy-floor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-gal-agy-floor') || 'all';
      agyFloorFilter = val === 'all' ? 'all' : Number(val);
      agyVisibleCount = PAGE_SIZE;
      renderGallery({ resetScroll: true });
    });
  });

  bodyEl?.querySelectorAll('[data-gal-preview-url]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      const url = el.getAttribute('data-gal-preview-url');
      const title = el.getAttribute('data-gal-preview-title') || '插图预览';
      if (url) openFloatingViewer(url, title);
    });
  });

  bodyEl?.querySelectorAll('[data-gal-jump]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mesId = Number(btn.getAttribute('data-gal-jump'));
      closeGalleryDrawer();
      const mesEl = document.querySelector(`#chat .mes[mesid="${mesId}"]`);
      mesEl?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    });
  });

  bodyEl?.querySelectorAll('[data-gal-download-url]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerDownload(
        btn.getAttribute('data-gal-download-url'),
        btn.getAttribute('data-gal-download-name')
      );
    });
  });

  bodyEl?.querySelectorAll('[data-gal-set-cur]').forEach((btn) => {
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

  bodyEl?.querySelectorAll('[data-agy-prompt-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = btn.getAttribute('data-agy-prompt-id');
      const found = AGY_TRIALS_CATALOG.find((it) => it.id === id);
      if (found) openPromptInspector(found);
    });
  });

  bodyEl?.querySelectorAll('img[data-agy-img-id]').forEach((img) => {
    img.addEventListener('error', () => {
      const id = img.getAttribute('data-agy-img-id');
      const found = AGY_TRIALS_CATALOG.find((it) => it.id === id);
      const media = img.closest('.lni-gal-media');
      if (!found || !media) return;
      media.removeAttribute('data-gal-preview-url');
      media.removeAttribute('data-gal-preview-title');
      media.innerHTML = buildUnsyncedPlaceholderHtml(found);
      const card = media.closest('.lni-gal-card');
      card?.querySelector('[data-gal-download-url]')?.remove();
    });
  });

  bodyEl?.querySelector('#lni-gal-load-more')?.addEventListener('click', () => {
    agyVisibleCount += PAGE_SIZE;
    renderGallery({ resetScroll: false });
  });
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
    bodyEl.innerHTML = renderChatGalleryBody(groups);
  } else {
    const filtered = filterAgyCatalog();
    if (subEl) {
      const syncedHint = agySyncProbeOk ? ` · 手机已同步 ${syncedAgyFileSet.size} 张` : '';
      subEl.textContent = `AGY 试跑归档 · 匹配 ${filtered.length}/${AGY_TRIALS_CATALOG.length}${syncedHint}`;
    }
    stickyBar.innerHTML = renderAgyStickyBar();
    bodyEl.innerHTML = renderAgyGalleryBody(filtered);
  }

  bindGalleryDynamicEvents();

  if (scrollTargetMesId !== null && scrollTargetMesId !== undefined && activeSource === 'chat' && chatFloorFilter === 'all') {
    scrollToChatFloor(scrollTargetMesId, { smooth: false });
  } else {
    bodyEl.scrollTop = resetScroll ? 0 : prevScrollTop;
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
      renderGallery({ resetScroll: false });
    }
  } else {
    agySyncProbeOk = false;
  }
}

export function openGalleryDrawer({ targetMesId = null, source = null } = {}) {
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
    probeAgySyncedFilesOnce();
  }
}

export function closeGalleryDrawer() {
  if (galleryOverlayEl) {
    galleryOverlayEl.hidden = true;
  }
  if (promptOverlayEl) {
    promptOverlayEl.hidden = true;
  }
}
