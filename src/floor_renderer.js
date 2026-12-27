import {
  EXTRA_KEY,
  findStyleById,
  getActiveStyle,
  getAllStyles,
  getContextSafe,
  getSettings,
  isGalleryFavorited,
  toggleGalleryFavorite,
} from './config.js';
import { planFloorShots } from './director.js';
import { openFloatingViewer } from './floating_viewer.js';
import { generateIllustrationWithNai } from './nai_client.js';
import { clearTopStatusSlot, setTopStatusSlot } from './top_status_bus.js';

const MAX_HISTORY = 4;
const busyFloors = new Set();
const busyShots = new Set();
const unblurredShots = new Set();
const expandedCollapsedShots = new Set();
const activeProgressByFloor = new Map();

let callbacks = {
  onOpenDrawer: () => {},
  onOpenGallery: () => {},
  onOpenShotEditor: () => {},
  onToast: () => {},
};
let chatObserver = null;
let observerTimer = null;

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
  } else {
    btn.title = '短按重绘整层楼插图（长按打开生图图库）';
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
        callbacks.onOpenGallery?.({ targetMesId: targetId });
      }, 520);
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
          onSubmit: async ({ scenePrompt, orientation }) => {
            await redrawSingleShot(mesId, shot.id, {
              overridePrompt: scenePrompt,
              overrideOrientation: orientation,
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
    bar.innerHTML = `<div class="lni-progress-left"><i class="fa-solid fa-spinner fa-spin"></i><span class="lni-progress-text">${escapeHtml(info.text)}</span></div><span class="lni-progress-badge">${escapeHtml(info.badge)}</span>`;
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

export function mountFloorIllustrations(mesId) {
  const mesEl = getFloorElement(mesId);
  if (!mesEl) return;
  syncFloorButton(mesEl, mesId);

  const mesTextEl = mesEl.querySelector('.mes_text');
  if (!mesTextEl) return;

  mesTextEl.querySelectorAll('.lni-shot-card, .lni-floor-gallery').forEach((el) => el.remove());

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
    if (bottomInsertBefore) {
      mesTextEl.insertBefore(fallbackGallery, bottomInsertBefore);
    } else {
      mesTextEl.appendChild(fallbackGallery);
    }
    if (activeProgressByFloor.has(Number(mesId))) refreshActiveProgressBars();
    return;
  }

  const lastInsertedAfterBlock = new Map();
  const sorted = [...readyShots].sort((a, b) => (a.shotIndex || 0) - (b.shotIndex || 0));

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

    const card = createShotCardElement(mesId, shot, settings);
    const anchorNode = lastInsertedAfterBlock.get(targetBlock) || targetBlock;
    anchorNode.insertAdjacentElement('afterend', card);
    lastInsertedAfterBlock.set(targetBlock, card);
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

export async function generateForFloor(mesId, { isRedraw = false, customShotCount = null } = {}) {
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
  const shotCount = customShotCount || settings.imagesPerFloor || 1;
  const prevRecord = getFloorSwipeRecord(idx, ctx);
  const mesEl = getFloorElement(idx);

  busyFloors.add(idx);
  updateFloorButtonVisual(mesEl, idx);
  setFloorProgress(idx, `正在由分镜导演规划 ${shotCount} 张画面`, '分镜中');

  try {
    const recentMessages = ctx.chat.slice(Math.max(0, idx - 4), idx);
    const plan = await planFloorShots({
      mesText: info.msg.mes,
      mesId: idx,
      shotCount,
      settings,
      ctx,
      recentMessages,
    });

    const nextRecord = {
      updatedAt: Date.now(),
      directorPreset: plan.directorPreset,
      styleId: activeStyle.id,
      layoutMode: settings.layoutMode,
      shots: [],
    };

    for (let i = 0; i < plan.shots.length; i += 1) {
      const planned = plan.shots[i];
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
        style: activeStyle,
        settings,
        mesId: idx,
        swipeId: info.swipeId,
        shotIndex: planned.shotIndex,
        onProgressNote: (note) => setFloorProgress(idx, note, `${i + 1}/${plan.shots.length}`),
        ctx,
      });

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

    return nextRecord;
  } finally {
    busyFloors.delete(idx);
    clearFloorProgress(idx);
    updateFloorButtonVisual(getFloorElement(idx), idx);
  }
}

export async function redrawSingleShot(
  mesId,
  shotId,
  { toggleEngine = false, overridePrompt = null, overrideOrientation = null } = {}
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
  const effectiveSettings = toggleEngine ? { ...settings, enginePolicy: 'auto_fallback' } : settings;
  const targetStyle = toggleEngine
    ? findAlternateEngineStyle(shot.styleId || settings.activeStyleId, settings)
    : findStyleById(shot.styleId, settings) || getActiveStyle(settings);

  const nextPrompt =
    typeof overridePrompt === 'string' && overridePrompt.trim()
      ? overridePrompt.trim()
      : shot.scenePrompt;
  const nextOrientation = overrideOrientation || shot.orientation || 'portrait';

  busyShots.add(shotKey);
  mountFloorIllustrations(idx);

  try {
    const generated = await generateIllustrationWithNai({
      scenePrompt: nextPrompt,
      shot: overridePrompt ? { ...shot, scenePrompt: nextPrompt, _manualPromptOverride: true } : shot,
      floorText: info.msg.mes,
      orientation: nextOrientation,
      style: targetStyle,
      settings: effectiveSettings,
      mesId: idx,
      swipeId: info.swipeId,
      shotIndex: shot.shotIndex,
      onProgressNote: (note) => callbacks.onToast?.(note, 'info'),
      ctx,
    });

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
    mountFloorIllustrations(idx);
  }
}
