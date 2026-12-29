import {
  EXTRA_KEY,
  findStyleById,
  getActiveStyle,
  getAllStyles,
  getContextSafe,
  getSettings,
  getSortedStyles,
  isGalleryFavorited,
  isStylePinned,
  recordStyleUsage,
  toggleGalleryFavorite,
} from './config.js';
import { planFloorShots, purifyAndIndexFloorProse, resolveEffectiveShotCount } from './director.js';
import { openFloatingViewer } from './floating_viewer.js';
import { generateIllustrationWithNai } from './nai_client.js';
import { clearTopStatusSlot, setTopStatusSlot } from './top_status_bus.js';

const MAX_HISTORY = 4;
const busyFloors = new Set();
const busyShots = new Set();
const unblurredShots = new Set();
const expandedCollapsedShots = new Set();
const activeProgressByFloor = new Map();
const floorAbortControllers = new Map();
const floorCancelMeta = new Map();

let callbacks = {
  onOpenDrawer: () => {},
  onOpenGallery: () => {},
  onOpenShotEditor: () => {},
  onBusyChange: () => {},
  onToast: () => {},
};
let chatObserver = null;
let observerTimer = null;
let appendSeqCounter = 0;

function notifyBusyState() {
  callbacks.onBusyChange?.(busyFloors.size > 0 || busyShots.size > 0);
}

export function hasActiveGeneration() {
  return busyFloors.size > 0 || busyShots.size > 0;
}

export function cancelFloorGeneration(mesId, { silent = false } = {}) {
  const idx = Number(mesId);
  const controller = floorAbortControllers.get(idx);
  if (!controller) return false;
  floorCancelMeta.set(idx, { silent: Boolean(silent) });
  try {
    controller.abort();
  } catch {
    // Ignore already-aborted errors.
  }
  return true;
}

export function cancelAllFloorGenerations({ silent = true } = {}) {
  let count = 0;
  for (const idx of Array.from(floorAbortControllers.keys())) {
    if (cancelFloorGeneration(idx, { silent })) {
      count += 1;
    }
  }
  return count;
}

function isAbortErr(err, controller = null) {
  return Boolean(controller?.signal?.aborted || err?.name === 'AbortError');
}

export function resolveStyleForPlannedShot(planned, baseStyle, settings) {
  if (settings?.explicitAutoStyleEnabled === true && planned?.isExplicit === true) {
    const expStyle = findStyleById(settings.explicitStyleId, settings);
    if (expStyle) return expStyle;
  }
  return baseStyle;
}

export function initFloorRenderer(opts = {}) {
  callbacks = { ...callbacks, ...opts };
}

function getMessageAndSwipe(mesId, ctx = getContextSafe()) {
  if (!ctx || !Array.isArray(ctx.chat)) return null;
  const idx = Number(mesId);
  if (!Number.isInteger(idx) || idx < 0 || idx >= ctx.chat.length) return null;
  const msg = ctx.chat[idx];
  if (!msg) return null;
  const swipeId = Number.isInteger(msg.swipe_id) ? msg.swipe_id : 0;
  return { msg, idx, swipeId, swipeKey: String(swipeId) };
}

export function getFloorSwipeRecord(mesId, ctx = getContextSafe()) {
  const info = getMessageAndSwipe(mesId, ctx);
  if (!info) return null;
  const bucket = info.msg.extra?.[EXTRA_KEY];
  if (!bucket || typeof bucket !== 'object') return null;
  const rec = bucket[info.swipeKey];
  if (!rec || !Array.isArray(rec.shots)) return null;
  return rec;
}

export function saveFloorSwipeRecord(mesId, record, ctx = getContextSafe()) {
  const info = getMessageAndSwipe(mesId, ctx);
  if (!info) return false;
  if (!info.msg.extra || typeof info.msg.extra !== 'object') {
    info.msg.extra = {};
  }
  if (!info.msg.extra[EXTRA_KEY] || typeof info.msg.extra[EXTRA_KEY] !== 'object') {
    info.msg.extra[EXTRA_KEY] = {};
  }
  info.msg.extra[EXTRA_KEY][info.swipeKey] = record;
  try {
    if (typeof ctx.saveChatDebounced === 'function') {
      ctx.saveChatDebounced();
    } else if (typeof ctx.saveChat === 'function') {
      ctx.saveChat();
    }
  } catch {
    // Ignore host persistence failures in mocked environments.
  }
  return true;
}

function getFloorElement(mesId) {
  if (typeof document === 'undefined') return null;
  return document.querySelector(`#chat .mes[mesid="${Number(mesId)}"]`);
}

function normalizeForMatch(str) {
  return String(str || '')
    .replace(/\s+/g, '')
    .replace(/[“”"'‘’`]/g, '')
    .toLowerCase();
}

function getProseBlocks(mesTextEl) {
  if (!mesTextEl) return [];
  return Array.from(mesTextEl.children).filter(
    (el) =>
      /^(P|BLOCKQUOTE|UL|OL|DIV)$/i.test(el.tagName) &&
      !el.hasAttribute('data-lni-ignore') &&
      !el.classList.contains('sw-choice-dock') &&
      (el.textContent || '').trim().length > 0
  );
}

function findAlternateEngineStyle(currentStyleId, settings) {
  const current = findStyleById(currentStyleId, settings) || getActiveStyle(settings);
  if (current.engine === 'v5') {
    return (
      findStyleById(current.pairedFallbackId, settings) ||
      findStyleById('takaki-v45-gloss', settings) ||
      current
    );
  }
  const all = getAllStyles(settings);
  const pairedV5 =
    all.find((s) => s.engine === 'v5' && s.pairedFallbackId === current.id) ||
    findStyleById('takaki-v5-porcelain', settings);
  return pairedV5 || current;
}

function extractImageBasename(pathOrUrl) {
  const clean = String(pathOrUrl || '').split(/[?#]/)[0];
  const idx = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
  const raw = idx >= 0 ? clean.slice(idx + 1) : clean;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function buildFloorViewerPlaylist(mesId, ctx = getContextSafe()) {
  const rec = getFloorSwipeRecord(mesId, ctx);
  const validShots = Array.isArray(rec?.shots) ? rec.shots.filter((s) => s && s.imageUrl) : [];
  return validShots.map((s, idx) => {
    const shotNo = s.shotIndex || idx + 1;
    const stageText = String(s.stageLabel || '').replace(/[！!]+/g, '').trim();
    const titleText = String(s.titleZh || '').replace(/[！!]+/g, '').trim();
    const combinedTitle =
      stageText && titleText && stageText !== titleText
        ? `#${shotNo} ${stageText} · ${titleText}`
        : `#${shotNo} ${titleText || stageText || '插图'}`;
    const basename = extractImageBasename(s.imageUrl) || `luker_f${mesId}_s${shotNo}.png`;
    return {
      shotId: s.id,
      src: s.imageUrl,
      fallbackSrc: '',
      title: combinedTitle,
      subtitle: `#${mesId} 楼 · ${s.engine === 'v5' ? 'V5' : 'V4.5'}`,
      filename: basename,
      favKey: `chat:${basename}`,
      rawAgyItem: null,
    };
  });
}

function triggerOriginalDownload(imageUrl, filename) {
  if (!imageUrl || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = imageUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => link.remove(), 120);
}

function updateFloorButtonVisual(mesEl, mesId) {
  if (!mesEl) return;
  const btn = mesEl.querySelector('.extraMesButtons .lni-floor-btn');
  if (!btn) return;

  const isBusy = busyFloors.has(Number(mesId));
  const rec = getFloorSwipeRecord(mesId);
  const count = rec?.shots?.filter((s) => s.imageUrl)?.length || 0;

  btn.classList.toggle('is-busy', isBusy);
  btn.classList.toggle('has-shots', !isBusy && count > 0);
  btn.classList.toggle('fa-palette', !isBusy);
  btn.classList.toggle('fa-spinner', isBusy);
  btn.classList.toggle('fa-spin', isBusy);
  btn.removeAttribute('data-shot-count');

  if (isBusy) {
    btn.title = '正在分镜并生成本楼插图';
  } else if (count > 0) {
    btn.title = '短按重绘整层楼（长按在本楼追加 4 张新图）';
  } else {
    btn.title = '短按生成本楼插图（长按直接生成 4 张）';
  }
}

export function syncFloorButton(mesEl, mesId) {
  if (!mesEl) return;
  const info = getMessageAndSwipe(mesId);
  if (!info || info.msg.is_user || info.msg.is_system) {
    mesEl.querySelector('.extraMesButtons .lni-floor-btn')?.remove();
    return;
  }

  const bar = mesEl.querySelector('.extraMesButtons');
  if (!bar) return;

  let btn = bar.querySelector('.lni-floor-btn');
  if (!btn) {
    btn = document.createElement('div');
    btn.className = 'mes_button fa-solid fa-palette interactable lni-floor-btn';
    btn.setAttribute('role', 'button');
    btn.setAttribute('tabindex', '0');
    btn.setAttribute('data-lni-ignore', '1');
    btn.setAttribute('data-lni-mesid', String(mesId));

    let pressTimer = null;
    let longPressed = false;
    let downX = 0;
    let downY = 0;

    const clearTimer = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    };

    btn.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      longPressed = false;
      downX = e.clientX;
      downY = e.clientY;
      clearTimer();
      pressTimer = setTimeout(() => {
        longPressed = true;
        pressTimer = null;
        const targetId = Number(btn.getAttribute('data-lni-mesid'));
        try {
          globalThis.navigator?.vibrate?.(14);
        } catch {
          // Ignore vibration failure on unsupported hosts.
        }
        if (busyFloors.has(targetId)) {
          callbacks.onToast?.('该楼层正在生图中，请稍候', 'info');
          return;
        }
        appendShotsForFloor(targetId, 4).catch((err) => {
          callbacks.onToast?.(err?.message || '追加生图失败', 'error');
        });
      }, 480);
    });

    btn.addEventListener('pointermove', (e) => {
      if (!pressTimer) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) {
        clearTimer();
      }
    });

    btn.addEventListener('pointerup', clearTimer);
    btn.addEventListener('pointercancel', clearTimer);
    btn.addEventListener('pointerleave', clearTimer);
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (longPressed) {
        longPressed = false;
        return;
      }
      const targetId = Number(btn.getAttribute('data-lni-mesid'));
      const existing = getFloorSwipeRecord(targetId);
      const hasExisting = Boolean(existing?.shots?.length);
      generateForFloor(targetId, { isRedraw: hasExisting }).catch((err) => {
        callbacks.onToast?.(err?.message || '生图失败', 'error');
      });
    });

    bar.appendChild(btn);
  } else {
    btn.setAttribute('data-lni-mesid', String(mesId));
  }

  updateFloorButtonVisual(mesEl, mesId);
}

function createShotCardElement(mesId, shot, settings) {
  const figure = document.createElement('figure');
  figure.className = 'lni-shot-card';
  figure.setAttribute('data-lni-ignore', '1');
  figure.setAttribute('data-lni-shot-id', shot.id);
  figure.setAttribute('data-glass-style', settings.cardGlassStyle || 'frost_a');

  const shotBusyKey = `${mesId}:${shot.id}`;
  const isShotBusy = busyShots.has(shotBusyKey);
  if (isShotBusy) figure.classList.add('is-shot-busy');

  const displayMode = settings.cardDisplayMode || 'expanded';
  const isCollapsed = displayMode === 'collapsed' && !expandedCollapsedShots.has(shotBusyKey);
  const isBlurred = displayMode === 'blur' && !unblurredShots.has(shotBusyKey);

  if (isCollapsed) {
    figure.classList.add('is-collapsed');
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'lni-collapsed-pill';
    bar.innerHTML = `<span class="lni-stage-tag">#${shot.shotIndex} ${escapeHtml(shot.stageLabel || '插图')}</span><span class="lni-collapsed-title">${escapeHtml(shot.titleZh || '点击展开插图')}</span><span class="lni-engine-badge">${shot.engine === 'v5' ? 'V5' : 'V4.5'}</span>`;
    bar.addEventListener('click', (e) => {
      e.preventDefault();
      expandedCollapsedShots.add(shotBusyKey);
      mountFloorIllustrations(mesId);
    });
    figure.appendChild(bar);
    return figure;
  }

  const mediaWrap = document.createElement('div');
  mediaWrap.className = 'lni-shot-media';
  if (isBlurred) mediaWrap.classList.add('is-blurred');

  const img = document.createElement('img');
  img.className = 'lni-shot-img';
  img.src = shot.imageUrl;
  img.alt = shot.titleZh || shot.stageLabel || '插图';
  img.loading = 'lazy';
  img.decoding = 'async';

  img.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isBlurred) {
      unblurredShots.add(shotBusyKey);
      mountFloorIllustrations(mesId);
      return;
    }
    const items = buildFloorViewerPlaylist(mesId);
    if (items.length >= 1) {
      const startIndex = Math.max(
        0,
        items.findIndex((it) => it.shotId === shot.id || it.src === shot.imageUrl)
      );
      openFloatingViewer({
        items,
        startIndex,
        isFavorited: (it) => isGalleryFavorited(it.favKey),
        onToggleFav: (it) => toggleGalleryFavorite(it.favKey),
        onToast: (msg, type, dur) => callbacks.onToast?.(msg, type, dur),
      });
      return;
    }
    openFloatingViewer(shot.imageUrl, shot.titleZh || shot.stageLabel || '插图预览');
  });
  mediaWrap.appendChild(img);

  if (isBlurred) {
    const mask = document.createElement('div');
    mask.className = 'lni-blur-veil';
    mask.innerHTML = `<span class="lni-blur-pill"><i class="fa-solid fa-eye"></i> #${shot.shotIndex} ${escapeHtml(shot.stageLabel || '轻点查看')}</span>`;
    mask.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      unblurredShots.add(shotBusyKey);
      mountFloorIllustrations(mesId);
    });
    mediaWrap.appendChild(mask);
  }

  if (isShotBusy) {
    const busyMask = document.createElement('div');
    busyMask.className = 'lni-shot-busy-veil';
    busyMask.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>正在重绘中</span>';
    mediaWrap.appendChild(busyMask);
  }

  figure.appendChild(mediaWrap);

  const footer = document.createElement('figcaption');
  footer.className = 'lni-shot-footer';

  const leftStack = document.createElement('div');
  leftStack.className = 'lni-left-stack';

  const leftRow1 = document.createElement('div');
  leftRow1.className = 'lni-left-row1';

  const stageSpan = document.createElement('span');
  stageSpan.className = 'lni-stage-tag';
  stageSpan.textContent = `#${shot.shotIndex} ${shot.stageLabel || '定格'}`;
  leftRow1.appendChild(stageSpan);

  const engineSpan = document.createElement('span');
  engineSpan.className = `lni-engine-badge ${shot.engine === 'v5' ? 'is-v5' : 'is-v45'}`;
  engineSpan.textContent = shot.engine === 'v5' ? 'V5' : 'V4.5';
  if (shot.fallbackReason === 'low_v5_battery') {
    engineSpan.title = 'V5 周常电量低于阈值，已自动切换配对 V4.5 画风';
  }
  leftRow1.appendChild(engineSpan);

  const leftRow2 = document.createElement('div');
  leftRow2.className = 'lni-left-row2';
  leftRow2.textContent = shot.titleZh || shot.stageLabel || '插图定格';

  leftStack.append(leftRow1, leftRow2);

  const actionsRight = document.createElement('div');
  actionsRight.className = 'lni-shot-actions';

  const historyList = Array.isArray(shot.history) ? shot.history : [];
  const total = Math.max(1, historyList.length);
  const activeIdx =
    historyList.length > 0
      ? Math.max(0, Math.min(historyList.length - 1, Number(shot.activeHistoryIndex || 0)))
      : 0;
  const pagerDisabled = total <= 1 || isShotBusy;

  const dualPager = document.createElement('div');
  dualPager.className = 'lni-dual-slot-pager';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'lni-dual-nav';
  prevBtn.title = '上一版本';
  prevBtn.setAttribute('aria-label', '上一版本');
  prevBtn.disabled = pagerDisabled;
  prevBtn.innerHTML = '<i class="fa-solid fa-chevron-left"></i>';
  prevBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    switchShotHistory(mesId, shot.id, -1);
  });

  const countSpan = document.createElement('span');
  countSpan.className = 'lni-dual-count';
  countSpan.textContent = `${activeIdx + 1}/${total}`;

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'lni-dual-nav';
  nextBtn.title = '下一版本';
  nextBtn.setAttribute('aria-label', '下一版本');
  nextBtn.disabled = pagerDisabled;
  nextBtn.innerHTML = '<i class="fa-solid fa-chevron-right"></i>';
  nextBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    switchShotHistory(mesId, shot.id, 1);
  });

  dualPager.append(prevBtn, countSpan, nextBtn);
  actionsRight.appendChild(dualPager);

  const makeActionBtn = (iconClass, title, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lni-shot-action-btn';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.disabled = isShotBusy;
    b.innerHTML = `<i class="${iconClass}"></i>`;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return b;
  };

  actionsRight.appendChild(
    makeActionBtn('fa-solid fa-rotate', '同词重抽', () => {
      redrawSingleShot(mesId, shot.id, { toggleEngine: false }).catch((err) => {
        callbacks.onToast?.(err?.message || '重抽失败', 'error');
      });
    })
  );

  const swapBtn = makeActionBtn('fa-solid fa-swatchbook', '换画风重画', () => {
    const existingMenu = figure.querySelector('.lni-style-swap-menu');
    if (existingMenu) {
      existingMenu.remove();
      return;
    }
    const curSettings = getSettings();
    const candidates = getSortedStyles(curSettings).slice(0, 8);
    const menu = document.createElement('div');
    menu.className = 'lni-style-swap-menu';
    menu.setAttribute('data-lni-ignore', '1');
    const header = document.createElement('div');
    header.className = 'lni-style-swap-head';
    header.textContent = '选择画风直接重绘本张（不重跑导演）';
    menu.appendChild(header);

    const listWrap = document.createElement('div');
    listWrap.className = 'lni-style-swap-list';
    for (const st of candidates) {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = `lni-style-swap-item ${st.id === shot.styleId ? 'is-current' : ''}`;
      const pinMark = isStylePinned(st.id, curSettings) ? '📌 ' : '';
      const engTag = st.engine === 'v5' ? 'V5' : 'V4.5';
      itemBtn.innerHTML = `<span class="lni-style-swap-name">${escapeHtml(pinMark + st.name)}</span><span class="lni-engine-badge ${st.engine === 'v5' ? 'is-v5' : 'is-v45'}">${engTag}</span>`;
      itemBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        menu.remove();
        redrawSingleShot(mesId, shot.id, { overrideStyleId: st.id }).catch((err) => {
          callbacks.onToast?.(err?.message || '换画风重画失败', 'error');
        });
      });
      listWrap.appendChild(itemBtn);
    }
    menu.appendChild(listWrap);
    figure.appendChild(menu);
  });
  swapBtn.classList.add('lni-style-swap-btn');
  actionsRight.appendChild(swapBtn);

  if (settings.showCardEngineToggle === true) {
    actionsRight.appendChild(
      makeActionBtn(
        'fa-solid fa-repeat',
        shot.engine === 'v5' ? '切换 V4.5 重画' : '切换 V5 重画',
        () => {
          redrawSingleShot(mesId, shot.id, { toggleEngine: true }).catch((err) => {
            callbacks.onToast?.(err?.message || '切换引擎重画失败', 'error');
          });
        }
      )
    );
  }

  if (settings.showCardPromptEdit === true) {
    actionsRight.appendChild(
      makeActionBtn('fa-solid fa-pen-to-square', '改词重画', () => {
        callbacks.onOpenShotEditor?.({
          mesId,
          shot,
          onSubmit: async ({ scenePrompt, orientation, multiChar = null, overrideStyleId = null }) => {
            await redrawSingleShot(mesId, shot.id, {
              overridePrompt: multiChar ? null : scenePrompt,
              overrideMultiChar: multiChar,
              overrideOrientation: orientation,
              overrideStyleId,
            });
          },
        });
      })
    );
  }

  actionsRight.appendChild(
    makeActionBtn('fa-solid fa-download', '原图保存', () => {
      const seedPart = shot.seed || Date.now();
      triggerOriginalDownload(shot.imageUrl, `luker_f${mesId}_s${shot.shotIndex}_${seedPart}.png`);
    })
  );

  if (displayMode === 'collapsed') {
    actionsRight.appendChild(
      makeActionBtn('fa-solid fa-chevron-up', '收起插图', () => {
        expandedCollapsedShots.delete(shotBusyKey);
        mountFloorIllustrations(mesId);
      })
    );
  }

  footer.append(leftStack, actionsRight);
  figure.appendChild(footer);
  return figure;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function removeLegacyTopProgressBar() {
  if (typeof document === 'undefined') return;
  document.getElementById('lni-top-progress-bar')?.remove();
}

function removeAllFloorProgressBars() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('#chat .mes .lni-floor-progress').forEach((el) => el.remove());
}

export function refreshActiveProgressBars() {
  removeLegacyTopProgressBar();
  const settings = getSettings();
  const mode = settings.progressBarMode || 'floor_bottom';

  if (mode === 'none' || activeProgressByFloor.size === 0) {
    removeAllFloorProgressBars();
    clearTopStatusSlot('nai');
    return;
  }

  if (mode === 'top_popup') {
    removeAllFloorProgressBars();
    const entries = Array.from(activeProgressByFloor.entries());
    const [mesId, info] = entries[entries.length - 1];
    const badge = String(info?.badge || '处理中');
    setTopStatusSlot('nai', {
      order: 1,
      theme: 'amber',
      fullText: `#${mesId} 楼 · ${info.text}`,
      mediumText: `#${mesId} 生图`,
      compactText: badge === '分镜中' ? `#${mesId}生图 分镜` : `#${mesId}生图 ${badge}`,
      badge,
      onCancel: () => cancelFloorGeneration(mesId, { silent: false }),
    });
    return;
  }

  clearTopStatusSlot('nai');
  if (typeof document === 'undefined') return;
  document.querySelectorAll('#chat .mes[mesid]').forEach((el) => {
    const id = Number(el.getAttribute('mesid'));
    if (!activeProgressByFloor.has(id)) {
      el.querySelectorAll('.lni-floor-progress').forEach((p) => p.remove());
    }
  });

  for (const [mesId, info] of activeProgressByFloor.entries()) {
    const mesEl = getFloorElement(mesId);
    const mesText = mesEl?.querySelector('.mes_text');
    if (!mesText) continue;
    let bar = mesText.querySelector('.lni-floor-progress');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'lni-floor-progress';
      bar.setAttribute('data-lni-ignore', '1');
    }
    const choiceDock = mesText.querySelector('.sw-choice-dock');
    if (choiceDock) {
      if (bar.nextElementSibling !== choiceDock) {
        mesText.insertBefore(bar, choiceDock);
      }
    } else if (mesText.lastElementChild !== bar) {
      mesText.appendChild(bar);
    }
    bar.innerHTML = `<div class="lni-progress-left"><i class="fa-solid fa-spinner fa-spin"></i><span class="lni-progress-text">${escapeHtml(info.text)}</span></div><div class="lni-progress-right"><span class="lni-progress-badge">${escapeHtml(info.badge)}</span><button type="button" class="lni-progress-stop-btn" data-lni-stop-floor="${mesId}" title="停止后续排队并保留已生成插图"><i class="fa-solid fa-stop"></i><span>停止</span></button></div>`;
    bar.querySelector('.lni-progress-stop-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      cancelFloorGeneration(mesId, { silent: false });
    });
  }
}

function setFloorProgress(mesId, text, badge = '处理中') {
  activeProgressByFloor.set(Number(mesId), { text, badge });
  refreshActiveProgressBars();
}

function clearFloorProgress(mesId) {
  activeProgressByFloor.delete(Number(mesId));
  refreshActiveProgressBars();
}

function createAppendShotBar(mesId) {
  const wrap = document.createElement('div');
  wrap.className = 'lni-append-bar';
  wrap.setAttribute('data-lni-ignore', '1');
  const isBusy = busyFloors.has(Number(mesId));
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lni-append-shot-btn';
  btn.setAttribute('data-lni-append-floor', String(mesId));
  btn.title = '保留本楼已有插图并追加绘制 1 张新分镜';
  btn.disabled = isBusy;
  btn.hidden = isBusy;
  btn.innerHTML = '<i class="fa-solid fa-plus"></i><span>本楼追加 1 张分镜</span>';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    appendShotsForFloor(mesId, 1).catch((err) => {
      callbacks.onToast?.(err?.message || '追加补画失败', 'error');
    });
  });
  wrap.appendChild(btn);
  return wrap;
}

export function mountFloorIllustrations(mesId) {
  const mesEl = getFloorElement(mesId);
  if (!mesEl) return;
  syncFloorButton(mesEl, mesId);

  const mesTextEl = mesEl.querySelector('.mes_text');
  if (!mesTextEl) return;

  mesTextEl
    .querySelectorAll('.lni-shot-card, .lni-floor-gallery, .lni-para-carousel, .lni-append-bar')
    .forEach((el) => el.remove());

  const record = getFloorSwipeRecord(mesId);
  const readyShots = (record?.shots || []).filter((s) => s && s.imageUrl);
  if (readyShots.length === 0) return;

  const settings = getSettings();
  const layoutMode = settings.layoutMode || record.layoutMode || 'interleaved';
  const bottomInsertBefore =
    mesTextEl.querySelector('.lni-floor-progress') || mesTextEl.querySelector('.sw-choice-dock');

  if (layoutMode === 'bottom') {
    const gallery = document.createElement('div');
    gallery.className = 'lni-floor-gallery';
    gallery.setAttribute('data-lni-ignore', '1');
    for (const shot of readyShots) {
      gallery.appendChild(createShotCardElement(mesId, shot, settings));
    }
    if (settings.showFloorAppendBar === true) {
      gallery.appendChild(createAppendShotBar(mesId));
    }
    if (bottomInsertBefore) {
      mesTextEl.insertBefore(gallery, bottomInsertBefore);
    } else {
      mesTextEl.appendChild(gallery);
    }
    if (activeProgressByFloor.has(Number(mesId))) refreshActiveProgressBars();
    return;
  }

  const blocks = getProseBlocks(mesTextEl);
  if (blocks.length === 0) {
    const fallbackGallery = document.createElement('div');
    fallbackGallery.className = 'lni-floor-gallery';
    fallbackGallery.setAttribute('data-lni-ignore', '1');
    for (const shot of readyShots) {
      fallbackGallery.appendChild(createShotCardElement(mesId, shot, settings));
    }
    if (settings.showFloorAppendBar === true) {
      fallbackGallery.appendChild(createAppendShotBar(mesId));
    }
    if (bottomInsertBefore) {
      mesTextEl.insertBefore(fallbackGallery, bottomInsertBefore);
    } else {
      mesTextEl.appendChild(fallbackGallery);
    }
    if (activeProgressByFloor.has(Number(mesId))) refreshActiveProgressBars();
    return;
  }

  const sorted = [...readyShots].sort((a, b) => (a.shotIndex || 0) - (b.shotIndex || 0));
  const shotsByBlock = new Map();

  for (const shot of sorted) {
    let targetBlock = null;
    const anchorNorm = normalizeForMatch(shot.anchorText);
    if (anchorNorm.length >= 4) {
      targetBlock = blocks.find((b) => normalizeForMatch(b.textContent).includes(anchorNorm)) || null;
    }
    if (!targetBlock) {
      const idx = Math.max(0, Math.min(blocks.length - 1, Number(shot.paragraphIndex || 1) - 1));
      targetBlock = blocks[idx];
    }
    if (!shotsByBlock.has(targetBlock)) {
      shotsByBlock.set(targetBlock, []);
    }
    shotsByBlock.get(targetBlock).push(shot);
  }

  let lastMountedNode = null;
  for (const [targetBlock, groupShots] of shotsByBlock.entries()) {
    if (groupShots.length >= 2) {
      const carousel = document.createElement('div');
      carousel.className = 'lni-para-carousel';
      carousel.setAttribute('data-lni-ignore', '1');
      for (const shot of groupShots) {
        carousel.appendChild(createShotCardElement(mesId, shot, settings));
      }
      targetBlock.insertAdjacentElement('afterend', carousel);
      lastMountedNode = carousel;
    } else {
      const card = createShotCardElement(mesId, groupShots[0], settings);
      targetBlock.insertAdjacentElement('afterend', card);
      lastMountedNode = card;
    }
  }

  if (lastMountedNode && settings.showFloorAppendBar === true) {
    lastMountedNode.insertAdjacentElement('afterend', createAppendShotBar(mesId));
  }
  if (activeProgressByFloor.has(Number(mesId))) refreshActiveProgressBars();
}

export function syncAllVisibleFloors({ forceRemount = false } = {}) {
  if (typeof document === 'undefined') return;
  const nodes = document.querySelectorAll('#chat .mes[mesid]');
  nodes.forEach((mesEl) => {
    const mesId = Number(mesEl.getAttribute('mesid'));
    if (!Number.isInteger(mesId)) return;
    syncFloorButton(mesEl, mesId);
    const rec = getFloorSwipeRecord(mesId);
    const expectedCount = (rec?.shots || []).filter((s) => s?.imageUrl).length;
    const currentCount = mesEl.querySelectorAll('.lni-shot-card').length;
    if ((forceRemount && expectedCount > 0) || expectedCount !== currentCount) {
      mountFloorIllustrations(mesId);
    }
  });
  refreshActiveProgressBars();
}

export function startFloorRedrawObserver() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const chatEl = document.getElementById('chat');
  if (!chatEl) return;

  if (chatObserver) {
    chatObserver.disconnect();
  }

  chatObserver = new MutationObserver((mutations) => {
    const hasRelevantChange = mutations.some((m) => {
      const target = m.target;
      if (target instanceof Element && target.closest('[data-lni-ignore]')) {
        return false;
      }
      return true;
    });
    if (!hasRelevantChange) return;

    if (observerTimer) clearTimeout(observerTimer);
    observerTimer = setTimeout(() => {
      observerTimer = null;
      syncAllVisibleFloors();
    }, 120);
  });

  chatObserver.observe(chatEl, { childList: true, subtree: true });
}

export function setShotHistoryIndex(mesId, shotId, historyIndex) {
  const ctx = getContextSafe();
  const record = getFloorSwipeRecord(mesId, ctx);
  if (!record) return false;
  const shot = record.shots.find((s) => s.id === shotId);
  if (!shot || !Array.isArray(shot.history) || shot.history.length === 0) return false;

  const targetIdx = Number(historyIndex);
  if (!Number.isInteger(targetIdx) || targetIdx < 0 || targetIdx >= shot.history.length) return false;
  const item = shot.history[targetIdx];
  if (!item) return false;

  shot.activeHistoryIndex = targetIdx;
  shot.imageUrl = item.imageUrl;
  shot.engine = item.engine;
  shot.seed = item.seed;
  shot.styleId = item.styleId;
  record.updatedAt = Date.now();

  saveFloorSwipeRecord(mesId, record, ctx);
  mountFloorIllustrations(mesId);
  return true;
}

export function switchShotHistory(mesId, shotId, delta) {
  const ctx = getContextSafe();
  const record = getFloorSwipeRecord(mesId, ctx);
  if (!record) return;
  const shot = record.shots.find((s) => s.id === shotId);
  if (!shot || !Array.isArray(shot.history) || shot.history.length < 2) return;

  const total = shot.history.length;
  const current = Number(shot.activeHistoryIndex || 0);
  const nextIdx = (current + delta + total) % total;
  setShotHistoryIndex(mesId, shotId, nextIdx);
}

export async function generateForFloor(
  mesId,
  { isRedraw = false, customShotCount = null, fetchImpl = globalThis.fetch } = {}
) {
  const idx = Number(mesId);
  if (busyFloors.has(idx)) {
    callbacks.onToast?.('该楼层正在生图中，请稍候', 'info');
    return null;
  }

  const ctx = getContextSafe();
  const info = getMessageAndSwipe(idx, ctx);
  if (!info || info.msg.is_user || info.msg.is_system) return null;

  const settings = getSettings();
  const activeStyle = getActiveStyle(settings);
  const { cleanText, paragraphs } = purifyAndIndexFloorProse(info.msg.mes);
  const shotCount = resolveEffectiveShotCount(cleanText, paragraphs.length, settings, customShotCount);
  const prevRecord = getFloorSwipeRecord(idx, ctx);
  const mesEl = getFloorElement(idx);

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  if (controller) {
    floorAbortControllers.set(idx, controller);
  }
  floorCancelMeta.delete(idx);

  busyFloors.add(idx);
  notifyBusyState();
  updateFloorButtonVisual(mesEl, idx);
  setFloorProgress(idx, `正在由分镜导演规划 ${shotCount} 张画面`, '分镜中');

  const nextRecord = {
    updatedAt: Date.now(),
    directorPreset: settings.activeDirectorPreset,
    styleId: activeStyle.id,
    layoutMode: settings.layoutMode,
    shots: [],
  };

  try {
    const recentMessages = ctx.chat.slice(Math.max(0, idx - 4), idx);
    const plan = await planFloorShots({
      mesText: info.msg.mes,
      mesId: idx,
      shotCount,
      settings,
      ctx,
      recentMessages,
      signal: controller?.signal || null,
      fetchImpl,
    });

    nextRecord.directorPreset = plan.directorPreset;

    for (let i = 0; i < plan.shots.length; i += 1) {
      if (controller?.signal?.aborted) break;
      const planned = plan.shots[i];
      const shotStyle = resolveStyleForPlannedShot(planned, activeStyle, settings);
      setFloorProgress(
        idx,
        `正在绘制 · ${planned.stageLabel || '插图定格'}`,
        `${i + 1}/${plan.shots.length}`
      );

      const generated = await generateIllustrationWithNai({
        scenePrompt: planned.scenePrompt,
        shot: planned,
        floorText: info.msg.mes,
        orientation: planned.orientation,
        style: shotStyle,
        settings,
        mesId: idx,
        swipeId: info.swipeId,
        shotIndex: planned.shotIndex,
        onProgressNote: (note) => setFloorProgress(idx, note, `${i + 1}/${plan.shots.length}`),
        signal: controller?.signal || null,
        ctx,
        fetchImpl,
      });

      recordStyleUsage(generated.styleId || shotStyle.id);

      const historyEntry = {
        imageUrl: generated.imageUrl,
        engine: generated.engine,
        seed: generated.seed,
        styleId: generated.styleId,
        createdAt: Date.now(),
      };

      const prevShot = isRedraw ? prevRecord?.shots?.[i] : null;
      const mergedHistory = [
        historyEntry,
        ...(Array.isArray(prevShot?.history) ? prevShot.history : []),
      ].slice(0, MAX_HISTORY);

      nextRecord.shots.push({
        ...planned,
        width: generated.width,
        height: generated.height,
        engine: generated.engine,
        model: generated.model,
        styleId: generated.styleId,
        fallbackReason: generated.fallbackReason,
        fullPrompt: generated.fullPrompt,
        negativePrompt: generated.negativePrompt,
        seed: generated.seed,
        imageUrl: generated.imageUrl,
        history: mergedHistory,
        activeHistoryIndex: 0,
      });
      nextRecord.updatedAt = Date.now();

      saveFloorSwipeRecord(idx, nextRecord, ctx);
      mountFloorIllustrations(idx);

      if (generated.fallbackReason === 'low_v5_battery') {
        callbacks.onToast?.('V5 电量低于保护线，已自动切至配对 V4.5 画风', 'warn');
      }
    }

    if (controller?.signal?.aborted) {
      const cancelMeta = floorCancelMeta.get(idx);
      if (!cancelMeta?.silent) {
        callbacks.onToast?.(`已停止后续生图，保留本楼已生成的 ${nextRecord.shots.length} 张插图`, 'info');
      }
    }

    return nextRecord;
  } catch (err) {
    if (isAbortErr(err, controller)) {
      const cancelMeta = floorCancelMeta.get(idx);
      if (!cancelMeta?.silent) {
        callbacks.onToast?.(`已停止后续生图，保留本楼已生成的 ${nextRecord.shots.length} 张插图`, 'info');
      }
      return nextRecord;
    }
    throw err;
  } finally {
    floorAbortControllers.delete(idx);
    floorCancelMeta.delete(idx);
    busyFloors.delete(idx);
    notifyBusyState();
    clearFloorProgress(idx);
    updateFloorButtonVisual(getFloorElement(idx), idx);
    mountFloorIllustrations(idx);
  }
}

export async function appendShotsForFloor(
  mesId,
  addCount = 1,
  { fetchImpl = globalThis.fetch } = {}
) {
  const idx = Number(mesId);
  if (busyFloors.has(idx)) {
    callbacks.onToast?.('该楼层正在生图中，请稍候', 'info');
    return null;
  }

  const ctx = getContextSafe();
  const info = getMessageAndSwipe(idx, ctx);
  if (!info || info.msg.is_user || info.msg.is_system) return null;

  const settings = getSettings();
  const activeStyle = getActiveStyle(settings);
  const prevRecord = getFloorSwipeRecord(idx, ctx);
  const existingShots = Array.isArray(prevRecord?.shots) ? [...prevRecord.shots] : [];
  const countToAdd = Math.max(1, Math.min(8, Math.round(Number(addCount || 1))));
  const excludeParagraphIndices = Array.from(
    new Set(
      existingShots
        .map((s) => Number(s?.paragraphIndex))
        .filter((n) => Number.isInteger(n) && n >= 1)
    )
  );
  const existingShotsSummary = existingShots
    .slice(-12)
    .map((s) => {
      const pIdx = Number.isInteger(Number(s?.paragraphIndex)) && Number(s?.paragraphIndex) >= 1 ? Number(s.paragraphIndex) : 1;
      const stage = String(s?.stageLabel || '').trim();
      const title = String(s?.titleZh || '').trim();
      return `[P${pIdx}] ${stage} ${title}`.replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  if (controller) {
    floorAbortControllers.set(idx, controller);
  }
  floorCancelMeta.delete(idx);

  busyFloors.add(idx);
  notifyBusyState();
  updateFloorButtonVisual(getFloorElement(idx), idx);
  setFloorProgress(idx, `正在追加规划 ${countToAdd} 张新分镜`, '分镜中');

  const workingShots = [...existingShots];
  const nextRecord = {
    updatedAt: Date.now(),
    directorPreset: prevRecord?.directorPreset || settings.activeDirectorPreset,
    styleId: prevRecord?.styleId || activeStyle.id,
    layoutMode: settings.layoutMode || prevRecord?.layoutMode || 'interleaved',
    shots: workingShots,
  };

  try {
    const recentMessages = ctx.chat.slice(Math.max(0, idx - 4), idx);
    const plan = await planFloorShots({
      mesText: info.msg.mes,
      mesId: idx,
      shotCount: countToAdd,
      excludeParagraphIndices,
      existingShotsSummary,
      settings,
      ctx,
      recentMessages,
      signal: controller?.signal || null,
      fetchImpl,
    });

    nextRecord.directorPreset = plan.directorPreset;
    const stamp = Date.now().toString(36);
    appendSeqCounter += 1;
    const batchSeq = appendSeqCounter;

    for (let i = 0; i < plan.shots.length; i += 1) {
      if (controller?.signal?.aborted) break;
      const planned = plan.shots[i];
      const shotStyle = resolveStyleForPlannedShot(planned, activeStyle, settings);
      setFloorProgress(
        idx,
        `正在追加绘制 · ${planned.stageLabel || '新分镜'}`,
        `${i + 1}/${plan.shots.length}`
      );

      const generated = await generateIllustrationWithNai({
        scenePrompt: planned.scenePrompt,
        shot: planned,
        floorText: info.msg.mes,
        orientation: planned.orientation,
        style: shotStyle,
        settings,
        mesId: idx,
        swipeId: info.swipeId,
        shotIndex: workingShots.length + 1,
        onProgressNote: (note) => setFloorProgress(idx, note, `${i + 1}/${plan.shots.length}`),
        signal: controller?.signal || null,
        ctx,
        fetchImpl,
      });

      recordStyleUsage(generated.styleId || shotStyle.id);

      const historyEntry = {
        imageUrl: generated.imageUrl,
        engine: generated.engine,
        seed: generated.seed,
        styleId: generated.styleId,
        createdAt: Date.now(),
      };

      const appendedShot = {
        ...planned,
        id: `shot_add_${stamp}_${batchSeq}_${i}_${workingShots.length + 1}`,
        width: generated.width,
        height: generated.height,
        engine: generated.engine,
        model: generated.model,
        styleId: generated.styleId,
        fallbackReason: generated.fallbackReason,
        fullPrompt: generated.fullPrompt,
        negativePrompt: generated.negativePrompt,
        seed: generated.seed,
        imageUrl: generated.imageUrl,
        history: [historyEntry],
        activeHistoryIndex: 0,
      };

      workingShots.push(appendedShot);
      const indexed = workingShots.map((s, orderIdx) => ({ s, orderIdx }));
      indexed.sort(
        (a, b) =>
          (Number(a.s.paragraphIndex || 0) - Number(b.s.paragraphIndex || 0)) ||
          (a.orderIdx - b.orderIdx)
      );
      nextRecord.shots = indexed.map((entry, nIdx) => ({
        ...entry.s,
        shotIndex: nIdx + 1,
      }));
      workingShots.length = 0;
      workingShots.push(...nextRecord.shots);
      nextRecord.updatedAt = Date.now();

      saveFloorSwipeRecord(idx, nextRecord, ctx);
      mountFloorIllustrations(idx);
    }

    if (controller?.signal?.aborted) {
      const cancelMeta = floorCancelMeta.get(idx);
      if (!cancelMeta?.silent) {
        callbacks.onToast?.(`已停止后续生图，保留本楼已生成的 ${nextRecord.shots.length} 张插图`, 'info');
      }
    } else {
      callbacks.onToast?.(`本楼已追加完成，当前共 ${nextRecord.shots.length} 张插图`, 'ok');
    }
    return nextRecord;
  } catch (err) {
    if (isAbortErr(err, controller)) {
      const cancelMeta = floorCancelMeta.get(idx);
      if (!cancelMeta?.silent) {
        callbacks.onToast?.(`已停止后续生图，保留本楼已生成的 ${nextRecord.shots.length} 张插图`, 'info');
      }
      return nextRecord;
    }
    throw err;
  } finally {
    floorAbortControllers.delete(idx);
    floorCancelMeta.delete(idx);
    busyFloors.delete(idx);
    notifyBusyState();
    clearFloorProgress(idx);
    updateFloorButtonVisual(getFloorElement(idx), idx);
    mountFloorIllustrations(idx);
  }
}

export async function redrawSingleShot(
  mesId,
  shotId,
  {
    toggleEngine = false,
    overrideStyleId = null,
    overridePrompt = null,
    overrideOrientation = null,
    overrideMultiChar = null,
    fetchImpl = globalThis.fetch,
  } = {}
) {
  const idx = Number(mesId);
  const shotKey = `${idx}:${shotId}`;
  if (busyShots.has(shotKey)) return null;

  const ctx = getContextSafe();
  const info = getMessageAndSwipe(idx, ctx);
  const record = getFloorSwipeRecord(idx, ctx);
  if (!info || !record) return null;

  const shot = record.shots.find((s) => s.id === shotId);
  if (!shot) return null;

  const settings = getSettings();
  const effectiveSettings =
    toggleEngine || overrideStyleId ? { ...settings, enginePolicy: 'auto_fallback' } : settings;
  const targetStyle = overrideStyleId
    ? findStyleById(overrideStyleId, settings) || getActiveStyle(settings)
    : toggleEngine
      ? findAlternateEngineStyle(shot.styleId || settings.activeStyleId, settings)
      : findStyleById(shot.styleId, settings) || getActiveStyle(settings);

  const hasMultiCharOverride = Boolean(
    overrideMultiChar &&
      typeof overrideMultiChar === 'object' &&
      (typeof overrideMultiChar.cameraAndScene === 'string' || Array.isArray(overrideMultiChar.charCaptions))
  );

  let effectiveShot = shot;
  let nextPrompt =
    typeof overridePrompt === 'string' && overridePrompt.trim()
      ? overridePrompt.trim()
      : shot.scenePrompt;

  if (hasMultiCharOverride) {
    const nextCameraAndScene = String(overrideMultiChar.cameraAndScene ?? shot.cameraAndScene ?? '').trim();
    const nextCharCaptions = Array.isArray(overrideMultiChar.charCaptions)
      ? overrideMultiChar.charCaptions
          .map((c) => ({
            caption: String(c?.caption || '').trim(),
            neg: String(c?.neg || '').trim(),
          }))
          .filter((c) => c.caption.length > 0)
      : Array.isArray(shot.charCaptions)
        ? shot.charCaptions
        : [];
    const nextSceneNeg = String(overrideMultiChar.sceneNeg ?? shot.sceneNeg ?? '').trim();
    nextPrompt = [nextCameraAndScene, ...nextCharCaptions.map((c) => c.caption)].filter(Boolean).join(', ') || shot.scenePrompt;
    effectiveShot = {
      ...shot,
      cameraAndScene: nextCameraAndScene,
      charCaptions: nextCharCaptions,
      sceneNeg: nextSceneNeg,
      scenePrompt: nextPrompt,
      _manualPromptOverride: false,
    };
  } else if (overridePrompt) {
    effectiveShot = { ...shot, scenePrompt: nextPrompt, _manualPromptOverride: true };
  }

  const nextOrientation = overrideOrientation || shot.orientation || 'portrait';

  busyShots.add(shotKey);
  notifyBusyState();
  mountFloorIllustrations(idx);

  try {
    const generated = await generateIllustrationWithNai({
      scenePrompt: nextPrompt,
      shot: effectiveShot,
      floorText: info.msg.mes,
      orientation: nextOrientation,
      style: targetStyle,
      settings: effectiveSettings,
      mesId: idx,
      swipeId: info.swipeId,
      shotIndex: shot.shotIndex,
      onProgressNote: (note) => callbacks.onToast?.(note, 'info'),
      ctx,
      fetchImpl,
    });

    recordStyleUsage(generated.styleId || targetStyle.id);

    const newEntry = {
      imageUrl: generated.imageUrl,
      engine: generated.engine,
      seed: generated.seed,
      styleId: generated.styleId,
      createdAt: Date.now(),
    };

    const existingHistory = Array.isArray(shot.history) ? shot.history : [];
    shot.history = [newEntry, ...existingHistory].slice(0, MAX_HISTORY);
    shot.activeHistoryIndex = 0;
    shot.scenePrompt = nextPrompt;
    if (hasMultiCharOverride) {
      shot.cameraAndScene = effectiveShot.cameraAndScene;
      shot.charCaptions = effectiveShot.charCaptions;
      shot.sceneNeg = effectiveShot.sceneNeg;
    }
    shot.orientation = nextOrientation;
    shot.width = generated.width;
    shot.height = generated.height;
    shot.engine = generated.engine;
    shot.model = generated.model;
    shot.styleId = generated.styleId;
    shot.fallbackReason = generated.fallbackReason;
    shot.fullPrompt = generated.fullPrompt;
    shot.negativePrompt = generated.negativePrompt;
    shot.seed = generated.seed;
    shot.imageUrl = generated.imageUrl;
    record.updatedAt = Date.now();

    saveFloorSwipeRecord(idx, record, ctx);
    callbacks.onToast?.(`第 ${shot.shotIndex} 张已重绘完成 (${generated.engine === 'v5' ? 'V5' : 'V4.5'})`, 'ok');
    return shot;
  } finally {
    busyShots.delete(shotKey);
    notifyBusyState();
    mountFloorIllustrations(idx);
  }
}
