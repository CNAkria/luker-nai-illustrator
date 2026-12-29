const MIN_SCALE = 0.5;
const MAX_SCALE = 7.0;
const DOUBLE_TAP_SCALE = 2.4;
const ROTATION_DEADZONE_DEG = 7;
const SLIDESHOW_STEPS_MS = [0, 4000, 7000];
const SLIDESHOW_TICK_MS = 200;

let backdropEl = null;
let stageEl = null;
let imgEl = null;
let topbarEl = null;
let dockEl = null;
let progressTrackEl = null;
let progressFillEl = null;

let isOpen = false;
let inlineRescueInstalled = false;
let singleTapHudTimer = null;
let slideshowTimer = null;
let slideshowIntervalMs = 0;
let slideshowElapsedMs = 0;
let hudHidden = false;

let playlist = [];
let currentIndex = 0;
let viewerCallbacks = {
  isFavorited: null,
  onToggleFav: null,
  onInspectPrompt: null,
  onApplyStyle: null,
  onDownload: null,
  onToast: null,
  onIndexChange: null,
};

const preloadCache = new Map();

const state = {
  tx: 0,
  ty: 0,
  scale: 1,
  rot: 0,
  baseWidth: 320,
  baseHeight: 320,
  pointers: new Map(),
  pinchStartDist: 0,
  pinchStartAngle: 0,
  pinchStartScale: 1,
  pinchStartRot: 0,
  pinchRotUnlocked: false,
  pinchRotOffset: 0,
  pinchStartMidX: 0,
  pinchStartMidY: 0,
  pinchStartTx: 0,
  pinchStartTy: 0,
  dragPointerId: null,
  dragStartX: 0,
  dragStartY: 0,
  dragStartTime: 0,
  dragStartTx: 0,
  dragStartTy: 0,
  dragStartOnBackdrop: false,
  gestureMode: 'none', // 'none' | 'pan' | 'swipe-x' | 'swipe-down'
  lastTapTime: 0,
  lastTapX: 0,
  lastTapY: 0,
  hadMultiTouch: false,
};

function clearSingleTapTimer() {
  if (singleTapHudTimer) {
    clearTimeout(singleTapHudTimer);
    singleTapHudTimer = null;
  }
}

function stopSlideshowTimer() {
  if (slideshowTimer) {
    clearInterval(slideshowTimer);
    slideshowTimer = null;
  }
  slideshowElapsedMs = 0;
  updateSlideshowProgressUi();
}

function getViewportSize() {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  return {
    vw: vv?.width || (typeof window !== 'undefined' ? window.innerWidth : 394) || 394,
    vh: vv?.height || (typeof window !== 'undefined' ? window.innerHeight : 853) || 853,
  };
}

function clampScale(s) {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));
}

function normalizeAngleDelta(deg) {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function isPromptInspectorVisible() {
  if (typeof document === 'undefined') return false;
  const pi = document.getElementById('lni-prompt-inspector-overlay');
  return Boolean(pi && !pi.hidden);
}

function getCurrentItem() {
  if (playlist.length === 0) return null;
  const safeIdx = Math.max(0, Math.min(playlist.length - 1, currentIndex));
  return playlist[safeIdx] || null;
}

function triggerDefaultDownload(url, filename) {
  if (!url || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `luker_${Date.now()}.png`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => link.remove(), 120);
}

function applyTransform(animated = false) {
  if (!stageEl) return;
  stageEl.style.transition = animated ? 'transform 180ms cubic-bezier(0.2, 0, 0, 1)' : 'none';
  stageEl.style.transform = `translate3d(${state.tx}px, ${state.ty}px, 0) scale(${state.scale}) rotate(${state.rot}deg)`;
}

function resetBackdropOpacity() {
  if (!backdropEl) return;
  backdropEl.style.background = '';
}

function fitInitialDimensions() {
  if (!stageEl || !imgEl) return;
  const { vw, vh } = getViewportSize();
  const maxW = vw;
  const maxH = vh;
  const natW = imgEl.naturalWidth || 832;
  const natH = imgEl.naturalHeight || 1216;
  const ratio = Math.min(maxW / natW, maxH / natH, 2.0);
  state.baseWidth = Math.max(120, Math.round(natW * ratio));
  state.baseHeight = Math.max(120, Math.round(natH * ratio));
  stageEl.style.width = `${state.baseWidth}px`;
  stageEl.style.height = `${state.baseHeight}px`;
  state.tx = 0;
  state.ty = 0;
  state.scale = 1;
  state.rot = 0;
  applyTransform(false);
}

function resetView(animated = true) {
  state.tx = 0;
  state.ty = 0;
  state.scale = 1;
  state.rot = 0;
  resetBackdropOpacity();
  applyTransform(animated);
}

function setHudHidden(hidden) {
  hudHidden = Boolean(hidden);
  if (backdropEl) {
    backdropEl.classList.toggle('is-hud-hidden', hudHidden);
  }
}

function updateSlideshowProgressUi() {
  if (!progressTrackEl || !progressFillEl) return;
  if (slideshowIntervalMs <= 0 || playlist.length <= 1) {
    progressTrackEl.hidden = true;
    progressFillEl.style.width = '0%';
    return;
  }
  progressTrackEl.hidden = false;
  const pct = Math.max(0, Math.min(100, (slideshowElapsedMs / slideshowIntervalMs) * 100));
  progressFillEl.style.width = `${pct.toFixed(1)}%`;
}

function updateSlideshowButtonUi() {
  if (!dockEl) return;
  const playBtn = dockEl.querySelector('#lni-fv-play');
  if (!playBtn) return;
  const active = slideshowIntervalMs > 0 && playlist.length > 1;
  playBtn.classList.toggle('is-active', active);
  playBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  const sec = Math.round(slideshowIntervalMs / 1000);
  playBtn.title = active ? `自动轮播中 (${sec}秒)` : '开启自动轮播';
  const iconEl = playBtn.querySelector('i');
  if (iconEl) {
    iconEl.className = active ? 'fa-solid fa-pause' : 'fa-solid fa-play';
  }
  const badgeEl = playBtn.querySelector('.lni-fv-play-badge');
  if (badgeEl) {
    badgeEl.textContent = active ? `${sec}s` : '';
    badgeEl.hidden = !active;
  }
}

function syncFavButtonUi() {
  if (!dockEl) return;
  const favBtn = dockEl.querySelector('#lni-fv-fav');
  if (!favBtn) return;
  const item = getCurrentItem();
  const canFav = Boolean(item?.favKey && typeof viewerCallbacks.onToggleFav === 'function');
  favBtn.hidden = !canFav;
  if (!canFav) return;
  const fav = Boolean(viewerCallbacks.isFavorited?.(item));
  favBtn.classList.toggle('is-fav', fav);
  favBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
  favBtn.title = fav ? '取消收藏' : '加入收藏';
  const iconEl = favBtn.querySelector('i');
  if (iconEl) {
    iconEl.className = fav ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
  }
}

function updateHudMeta() {
  const item = getCurrentItem();
  const total = playlist.length;
  const multi = total > 1;

  if (topbarEl) {
    const counterEl = topbarEl.querySelector('#lni-fv-counter');
    const titleEl = topbarEl.querySelector('#lni-fv-title');
    const subEl = topbarEl.querySelector('#lni-fv-sub');
    if (counterEl) {
      counterEl.hidden = !multi;
      counterEl.textContent = multi ? `${currentIndex + 1} / ${total}` : '';
    }
    if (titleEl) {
      titleEl.textContent = String(item?.title || '插图预览').replace(/[！!]+/g, '');
    }
    if (subEl) {
      const subText = String(item?.subtitle || '').replace(/[！!]+/g, '').trim();
      subEl.textContent = subText;
      subEl.hidden = !subText;
    }
  }

  if (dockEl) {
    const prevBtn = dockEl.querySelector('#lni-fv-prev');
    const nextBtn = dockEl.querySelector('#lni-fv-next');
    const playBtn = dockEl.querySelector('#lni-fv-play');
    const promptBtn = dockEl.querySelector('#lni-fv-prompt');
    const styleBtn = dockEl.querySelector('#lni-fv-apply-style');
    const dlBtn = dockEl.querySelector('#lni-fv-dl');

    if (prevBtn) prevBtn.hidden = !multi;
    if (nextBtn) nextBtn.hidden = !multi;
    if (playBtn) playBtn.hidden = !multi;

    const canPrompt = Boolean(
      typeof viewerCallbacks.onInspectPrompt === 'function' && (item?.rawAgyItem || item?.prompt || item?.chatItem)
    );
    if (promptBtn) promptBtn.hidden = !canPrompt;
    const canApplyStyle = Boolean(typeof viewerCallbacks.onApplyStyle === 'function' && item?.styleId);
    if (styleBtn) styleBtn.hidden = !canApplyStyle;
    if (dlBtn) dlBtn.hidden = !item || (!item.src && !item.fallbackSrc);

    syncFavButtonUi();
    updateSlideshowButtonUi();
  }
}

function preloadSingleUrl(primaryUrl, fallbackUrl = '') {
  if (typeof Image === 'undefined' || (!primaryUrl && !fallbackUrl)) return;
  const key = primaryUrl || fallbackUrl;
  if (preloadCache.has(key)) return;
  if (preloadCache.size > 48) {
    const oldest = preloadCache.keys().next().value;
    if (oldest) preloadCache.delete(oldest);
  }
  const loader = new Image();
  preloadCache.set(key, loader);
  if (fallbackUrl && fallbackUrl !== primaryUrl) {
    loader.onerror = () => {
      loader.onerror = null;
      loader.src = fallbackUrl;
    };
  }
  loader.src = key;
}

function preloadAdjacentItems(idx) {
  const len = playlist.length;
  if (len <= 1) return;
  const offsets = [1, 2, -1];
  for (const off of offsets) {
    const targetIdx = ((idx + off) % len + len) % len;
    if (targetIdx === idx) continue;
    const item = playlist[targetIdx];
    if (item) preloadSingleUrl(item.src, item.fallbackSrc);
  }
}

function showItemAt(nextIndex, { slideDir = 0 } = {}) {
  const len = playlist.length;
  if (len === 0) return;
  const wrapped = ((nextIndex % len) + len) % len;
  currentIndex = wrapped;
  const item = playlist[currentIndex];
  if (!item) return;

  slideshowElapsedMs = 0;
  updateSlideshowProgressUi();

  if (imgEl) {
    imgEl.alt = item.title || '插图预览';
    imgEl.setAttribute('data-fv-fallback-tried', '0');
    const targetSrc = item.src || item.fallbackSrc || '';
    if (imgEl.src !== targetSrc) {
      imgEl.src = targetSrc;
    }
  }

  state.tx = 0;
  state.ty = 0;
  state.scale = 1;
  state.rot = 0;
  resetBackdropOpacity();

  if (stageEl && slideDir !== 0) {
    const { vw } = getViewportSize();
    const enterOffset = slideDir > 0 ? Math.min(120, vw * 0.28) : -Math.min(120, vw * 0.28);
    stageEl.style.transition = 'none';
    stageEl.style.transform = `translate3d(${enterOffset}px, 0, 0) scale(1) rotate(0deg)`;
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => applyTransform(true));
    } else {
      applyTransform(true);
    }
  } else {
    applyTransform(false);
  }

  if (imgEl?.complete && imgEl.naturalWidth > 0) {
    fitInitialDimensions();
  }

  updateHudMeta();
  preloadAdjacentItems(currentIndex);
  viewerCallbacks.onIndexChange?.(currentIndex, item);
}

function stepSlide(dir) {
  if (playlist.length <= 1) return currentIndex;
  const step = dir < 0 ? -1 : 1;
  showItemAt(currentIndex + step, { slideDir: step });
  return currentIndex;
}

function shouldPauseSlideshow() {
  if (!isOpen || playlist.length <= 1) return true;
  if (state.pointers.size > 0) return true;
  if (state.scale > 1.08) return true;
  if (isPromptInspectorVisible()) return true;
  if (typeof document !== 'undefined' && document.hidden) return true;
  return false;
}

function startSlideshowLoop() {
  stopSlideshowTimer();
  if (slideshowIntervalMs <= 0 || playlist.length <= 1) return;
  slideshowTimer = setInterval(() => {
    if (!isOpen || slideshowIntervalMs <= 0) {
      stopSlideshowTimer();
      return;
    }
    if (shouldPauseSlideshow()) return;
    slideshowElapsedMs += SLIDESHOW_TICK_MS;
    if (slideshowElapsedMs >= slideshowIntervalMs) {
      slideshowElapsedMs = 0;
      stepSlide(1);
    }
    updateSlideshowProgressUi();
  }, SLIDESHOW_TICK_MS);
  updateSlideshowProgressUi();
}

function cycleSlideshowMode() {
  if (playlist.length <= 1) {
    slideshowIntervalMs = 0;
    stopSlideshowTimer();
    updateSlideshowButtonUi();
    return 0;
  }
  const curIdx = SLIDESHOW_STEPS_MS.indexOf(slideshowIntervalMs);
  const nextMs = SLIDESHOW_STEPS_MS[(curIdx + 1) % SLIDESHOW_STEPS_MS.length];
  slideshowIntervalMs = nextMs;
  if (nextMs > 0) {
    startSlideshowLoop();
    viewerCallbacks.onToast?.(`已开启自动轮播（每 ${Math.round(nextMs / 1000)} 秒）`, 'info', 1800);
  } else {
    stopSlideshowTimer();
    viewerCallbacks.onToast?.('已关闭自动轮播', 'info', 1500);
  }
  updateSlideshowButtonUi();
  return slideshowIntervalMs;
}

function handleFavAction() {
  const item = getCurrentItem();
  if (!item?.favKey || typeof viewerCallbacks.onToggleFav !== 'function') return null;
  const res = viewerCallbacks.onToggleFav(item);
  syncFavButtonUi();
  return res;
}

function handlePromptAction() {
  const item = getCurrentItem();
  if (!item || typeof viewerCallbacks.onInspectPrompt !== 'function') return false;
  viewerCallbacks.onInspectPrompt(item);
  return true;
}

function handleApplyStyleAction() {
  const item = getCurrentItem();
  if (!item?.styleId || typeof viewerCallbacks.onApplyStyle !== 'function') return false;
  viewerCallbacks.onApplyStyle(item);
  return true;
}

function handleDownloadAction() {
  const item = getCurrentItem();
  if (!item) return;
  const activeUrl = imgEl?.currentSrc || imgEl?.src || item.src || item.fallbackSrc || '';
  if (typeof viewerCallbacks.onDownload === 'function') {
    viewerCallbacks.onDownload(item, activeUrl);
  } else {
    triggerDefaultDownload(activeUrl, item.filename);
  }
}

function getTwoPointerMetrics() {
  const pts = Array.from(state.pointers.values());
  const dx = pts[1].x - pts[0].x;
  const dy = pts[1].y - pts[0].y;
  return {
    dist: Math.hypot(dx, dy) || 1,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    midX: (pts[0].x + pts[1].x) / 2,
    midY: (pts[0].y + pts[1].y) / 2,
  };
}

function beginPinch() {
  const m = getTwoPointerMetrics();
  state.pinchStartDist = m.dist;
  state.pinchStartAngle = m.angle;
  state.pinchStartScale = state.scale;
  state.pinchStartRot = state.rot;
  state.pinchRotUnlocked = false;
  state.pinchRotOffset = 0;
  state.pinchStartMidX = m.midX;
  state.pinchStartMidY = m.midY;
  state.pinchStartTx = state.tx;
  state.pinchStartTy = state.ty;
  state.dragPointerId = null;
  state.gestureMode = 'none';
}

function isHudTarget(target) {
  return Boolean(target?.closest?.('.lni-fv-topbar, .lni-fv-dock, .lni-fv-progress-track'));
}

function handleViewerPointerDown(e) {
  if (!isOpen || isHudTarget(e.target)) return;
  e.preventDefault();

  try {
    backdropEl?.setPointerCapture?.(e.pointerId);
  } catch {
    // Ignore synthetic pointer capture errors.
  }

  state.pointers.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY,
    startX: e.clientX,
    startY: e.clientY,
  });

  if (state.pointers.size === 1) {
    state.hadMultiTouch = false;
    state.dragPointerId = e.pointerId;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.dragStartTime = Date.now();
    state.dragStartTx = state.tx;
    state.dragStartTy = state.ty;
    state.dragStartOnBackdrop = e.target === backdropEl;
    state.gestureMode = state.scale > 1.05 ? 'pan' : 'none';
  } else if (state.pointers.size >= 2) {
    state.hadMultiTouch = true;
    clearSingleTapTimer();
    state.lastTapTime = 0;
    resetBackdropOpacity();
    if (state.pointers.size === 2) {
      beginPinch();
    }
  }
}

function handleViewerPointerMove(e) {
  if (!isOpen || !state.pointers.has(e.pointerId)) return;
  e.preventDefault();
  const prev = state.pointers.get(e.pointerId);
  state.pointers.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });

  if (state.pointers.size === 2) {
    const m = getTwoPointerMetrics();
    const { vw, vh } = getViewportSize();
    const cx = vw / 2;
    const cy = vh / 2;
    const nextScale = clampScale(state.pinchStartScale * (m.dist / state.pinchStartDist));
    const ratio = nextScale / state.pinchStartScale;

    const rawDeltaAngle = normalizeAngleDelta(m.angle - state.pinchStartAngle);
    let nextRot = state.pinchStartRot;
    if (!state.pinchRotUnlocked) {
      if (Math.abs(rawDeltaAngle) > ROTATION_DEADZONE_DEG) {
        state.pinchRotUnlocked = true;
        state.pinchRotOffset = rawDeltaAngle > 0 ? ROTATION_DEADZONE_DEG : -ROTATION_DEADZONE_DEG;
        nextRot = state.pinchStartRot + (rawDeltaAngle - state.pinchRotOffset);
      }
    } else {
      nextRot = state.pinchStartRot + (rawDeltaAngle - state.pinchRotOffset);
    }

    const anchorRelX = state.pinchStartMidX - cx - state.pinchStartTx;
    const anchorRelY = state.pinchStartMidY - cy - state.pinchStartTy;

    state.scale = nextScale;
    state.rot = nextRot;
    state.tx = m.midX - cx - anchorRelX * ratio;
    state.ty = m.midY - cy - anchorRelY * ratio;
    applyTransform(false);
    return;
  }

  if (state.pointers.size === 1 && state.dragPointerId === e.pointerId) {
    const dx = e.clientX - state.dragStartX;
    const dy = e.clientY - state.dragStartY;
    const dist = Math.hypot(dx, dy);
    if (dist >= 10) {
      clearSingleTapTimer();
    }

    if (state.scale > 1.05 || state.gestureMode === 'pan') {
      state.gestureMode = 'pan';
      state.tx = state.dragStartTx + dx;
      state.ty = state.dragStartTy + dy;
      applyTransform(false);
      return;
    }

    if (state.gestureMode === 'none') {
      if (playlist.length > 1 && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.gestureMode = 'swipe-x';
      } else if (dy > 12 && Math.abs(dy) > Math.abs(dx) * 1.3) {
        state.gestureMode = 'swipe-down';
      }
    }

    if (state.gestureMode === 'swipe-x') {
      state.tx = dx;
      state.ty = 0;
      applyTransform(false);
    } else if (state.gestureMode === 'swipe-down') {
      const clampedDy = Math.max(0, dy);
      state.tx = dx * 0.28;
      state.ty = clampedDy;
      state.scale = Math.max(0.84, 1 - clampedDy / 1100);
      if (backdropEl) {
        const bgAlpha = Math.max(0.28, 0.98 - clampedDy / 380);
        backdropEl.style.background = `rgba(5, 5, 8, ${bgAlpha.toFixed(2)})`;
      }
      applyTransform(false);
    }
  }
}

function handleDoubleTapAt(clientX, clientY) {
  if (Math.abs(state.scale - 1) > 0.08 || Math.abs(state.rot) > 2 || Math.hypot(state.tx, state.ty) > 16) {
    resetView(true);
    return;
  }
  const { vw, vh } = getViewportSize();
  const cx = vw / 2;
  const cy = vh / 2;
  const targetScale = DOUBLE_TAP_SCALE;
  const ratio = targetScale / state.scale;
  state.tx = clientX - cx - (clientX - cx - state.tx) * ratio;
  state.ty = clientY - cy - (clientY - cy - state.ty) * ratio;
  state.scale = targetScale;
  applyTransform(true);
}

function handleViewerPointerUp(e) {
  if (!state.pointers.has(e.pointerId)) return;
  const info = state.pointers.get(e.pointerId);
  const wasSingle = state.pointers.size === 1;
  const isCancel = e.type === 'pointercancel';
  const mode = state.gestureMode;
  state.pointers.delete(e.pointerId);

  if (wasSingle && info && !state.hadMultiTouch) {
    const dx = e.clientX - info.startX;
    const dy = e.clientY - info.startY;
    const moveDist = Math.hypot(dx, dy);
    const dtMs = Math.max(1, Date.now() - state.dragStartTime);
    const vx = Math.abs(dx) / dtMs;

    if (mode === 'swipe-x') {
      if (!isCancel && playlist.length > 1 && (Math.abs(dx) > 44 || vx > 0.35)) {
        stepSlide(dx < 0 ? 1 : -1);
      } else {
        resetView(true);
      }
    } else if (mode === 'swipe-down') {
      resetBackdropOpacity();
      if (!isCancel && dy > 85 && Math.abs(dy) > Math.abs(dx) * 1.3) {
        closeFloatingViewer();
      } else {
        resetView(true);
      }
    } else if (!isCancel && moveDist < 10) {
      const now = Date.now();
      const tapDt = now - state.lastTapTime;
      const tapDist = Math.hypot(e.clientX - state.lastTapX, e.clientY - state.lastTapY);
      if (tapDt < 220 && tapDist < 22) {
        clearSingleTapTimer();
        state.lastTapTime = 0;
        handleDoubleTapAt(e.clientX, e.clientY);
      } else {
        clearSingleTapTimer();
        state.lastTapTime = now;
        state.lastTapX = e.clientX;
        state.lastTapY = e.clientY;
        singleTapHudTimer = setTimeout(() => {
          singleTapHudTimer = null;
          setHudHidden(!hudHidden);
        }, 220);
      }
    }
  }

  if (state.pointers.size === 1) {
    const [remainingId, remainingPt] = state.pointers.entries().next().value;
    state.dragPointerId = remainingId;
    state.dragStartX = remainingPt.x;
    state.dragStartY = remainingPt.y;
    state.dragStartTime = Date.now();
    state.dragStartTx = state.tx;
    state.dragStartTy = state.ty;
    state.gestureMode = state.scale > 1.05 ? 'pan' : 'none';
  } else if (state.pointers.size === 0) {
    state.dragPointerId = null;
    state.hadMultiTouch = false;
    state.gestureMode = 'none';
  }
}

function handleWheel(e) {
  if (!isOpen) return;
  e.preventDefault();
  const { vw, vh } = getViewportSize();
  const cx = vw / 2;
  const cy = vh / 2;
  const factor = e.deltaY < 0 ? 1.14 : 0.88;
  const nextScale = clampScale(state.scale * factor);
  const ratio = nextScale / state.scale;
  state.tx = e.clientX - cx - (e.clientX - cx - state.tx) * ratio;
  state.ty = e.clientY - cy - (e.clientY - cy - state.ty) * ratio;
  state.scale = nextScale;
  applyTransform(false);
}

function handleKeyDown(e) {
  if (!isOpen) return;
  if (e.key === 'Escape') {
    if (isPromptInspectorVisible()) {
      e.preventDefault();
      const pi = document.getElementById('lni-prompt-inspector-overlay');
      if (pi) pi.hidden = true;
      return;
    }
    e.preventDefault();
    closeFloatingViewer();
  } else if (e.key === 'ArrowRight' && playlist.length > 1 && !isPromptInspectorVisible()) {
    e.preventDefault();
    stepSlide(1);
  } else if (e.key === 'ArrowLeft' && playlist.length > 1 && !isPromptInspectorVisible()) {
    e.preventDefault();
    stepSlide(-1);
  }
}

function ensureViewerDom() {
  if (backdropEl && document.body.contains(backdropEl)) return;

  backdropEl = document.createElement('div');
  backdropEl.id = 'lni-floating-backdrop';
  backdropEl.setAttribute('data-lni-ignore', '1');
  backdropEl.hidden = true;

  topbarEl = document.createElement('div');
  topbarEl.className = 'lni-fv-topbar';

  const metaWrap = document.createElement('div');
  metaWrap.className = 'lni-fv-meta';

  const counterEl = document.createElement('span');
  counterEl.id = 'lni-fv-counter';
  counterEl.className = 'lni-fv-counter';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'lni-fv-title-wrap';

  const titleEl = document.createElement('div');
  titleEl.id = 'lni-fv-title';
  titleEl.className = 'lni-fv-title';

  const subEl = document.createElement('div');
  subEl.id = 'lni-fv-sub';
  subEl.className = 'lni-fv-sub';

  titleWrap.appendChild(titleEl);
  titleWrap.appendChild(subEl);
  metaWrap.appendChild(counterEl);
  metaWrap.appendChild(titleWrap);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'lni-fv-close';
  closeBtn.className = 'lni-fv-close-btn';
  closeBtn.setAttribute('aria-label', '关闭看图台');
  closeBtn.textContent = '✕';

  topbarEl.appendChild(metaWrap);
  topbarEl.appendChild(closeBtn);

  progressTrackEl = document.createElement('div');
  progressTrackEl.className = 'lni-fv-progress-track';
  progressTrackEl.hidden = true;
  progressFillEl = document.createElement('div');
  progressFillEl.id = 'lni-fv-progress-fill';
  progressFillEl.className = 'lni-fv-progress-fill';
  progressTrackEl.appendChild(progressFillEl);

  stageEl = document.createElement('div');
  stageEl.id = 'lni-floating-stage';

  imgEl = document.createElement('img');
  imgEl.id = 'lni-floating-img';
  imgEl.draggable = false;
  imgEl.alt = '插图预览';
  stageEl.appendChild(imgEl);

  dockEl = document.createElement('div');
  dockEl.className = 'lni-fv-dock';

  const makeDockBtn = (id, label, iconClass, extraClass = '') => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = `lni-fv-dock-btn ${extraClass}`.trim();
    btn.setAttribute('aria-label', label);
    btn.title = label;
    if (iconClass) {
      const i = document.createElement('i');
      i.className = iconClass;
      btn.appendChild(i);
    }
    return btn;
  };

  const prevBtn = makeDockBtn('lni-fv-prev', '上一张', 'fa-solid fa-chevron-left');
  const favBtn = makeDockBtn('lni-fv-fav', '加入收藏', 'fa-regular fa-heart', 'is-fav-btn');
  const playBtn = makeDockBtn('lni-fv-play', '开启自动轮播', 'fa-solid fa-play', 'is-play-btn');
  const playBadge = document.createElement('span');
  playBadge.className = 'lni-fv-play-badge';
  playBadge.hidden = true;
  playBtn.appendChild(playBadge);

  const promptBtn = makeDockBtn('lni-fv-prompt', '查看提示词与参数', '', 'is-word-btn');
  promptBtn.textContent = '词';

  const styleBtn = makeDockBtn('lni-fv-apply-style', '套用画风', 'fa-solid fa-palette', 'is-style-btn');

  const dlBtn = makeDockBtn('lni-fv-dl', '保存原图', 'fa-solid fa-download');
  const nextBtn = makeDockBtn('lni-fv-next', '下一张', 'fa-solid fa-chevron-right', 'is-next-btn');

  dockEl.appendChild(prevBtn);
  dockEl.appendChild(favBtn);
  dockEl.appendChild(playBtn);
  dockEl.appendChild(promptBtn);
  dockEl.appendChild(styleBtn);
  dockEl.appendChild(dlBtn);
  dockEl.appendChild(nextBtn);

  backdropEl.appendChild(stageEl);
  backdropEl.appendChild(topbarEl);
  backdropEl.appendChild(progressTrackEl);
  backdropEl.appendChild(dockEl);
  document.body.appendChild(backdropEl);

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeFloatingViewer();
  });
  prevBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stepSlide(-1);
  });
  nextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stepSlide(1);
  });
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handleFavAction();
  });
  playBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleSlideshowMode();
  });
  promptBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handlePromptAction();
  });
  styleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handleApplyStyleAction();
  });
  dlBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handleDownloadAction();
  });

  backdropEl.addEventListener('pointerdown', handleViewerPointerDown);
  backdropEl.addEventListener('pointermove', handleViewerPointerMove);
  backdropEl.addEventListener('pointerup', handleViewerPointerUp);
  backdropEl.addEventListener('pointercancel', handleViewerPointerUp);
  backdropEl.addEventListener('wheel', handleWheel, { passive: false });
  stageEl.addEventListener('contextmenu', (e) => e.preventDefault());

  imgEl.addEventListener('load', fitInitialDimensions);
  imgEl.addEventListener('error', () => {
    const item = getCurrentItem();
    if (!item?.fallbackSrc) return;
    if (imgEl.getAttribute('data-fv-fallback-tried') === '1') return;
    imgEl.setAttribute('data-fv-fallback-tried', '1');
    imgEl.src = item.fallbackSrc;
  });

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', () => {
    if (isOpen) fitInitialDimensions();
  });
}

export function openFloatingViewer(srcOrOpts, alt = '插图预览') {
  if (!srcOrOpts || typeof document === 'undefined') return;
  ensureViewerDom();
  clearSingleTapTimer();
  stopSlideshowTimer();
  slideshowIntervalMs = 0;

  state.pointers.clear();
  state.dragPointerId = null;
  state.lastTapTime = 0;
  state.hadMultiTouch = false;
  state.gestureMode = 'none';

  if (typeof srcOrOpts === 'string') {
    playlist = [
      {
        src: srcOrOpts,
        fallbackSrc: '',
        title: alt || '插图预览',
        subtitle: '',
        filename: '',
        favKey: '',
        rawAgyItem: null,
      },
    ];
    currentIndex = 0;
    viewerCallbacks = {
      isFavorited: null,
      onToggleFav: null,
      onInspectPrompt: null,
      onApplyStyle: null,
      onDownload: null,
      onToast: null,
      onIndexChange: null,
    };
  } else if (typeof srcOrOpts === 'object') {
    const rawItems = Array.isArray(srcOrOpts.items) ? srcOrOpts.items : [];
    playlist = rawItems.filter((it) => it && (it.src || it.fallbackSrc));
    if (playlist.length === 0) return;
    const rawStart = Number(srcOrOpts.startIndex);
    currentIndex = Number.isInteger(rawStart)
      ? Math.max(0, Math.min(playlist.length - 1, rawStart))
      : 0;
    viewerCallbacks = {
      isFavorited: typeof srcOrOpts.isFavorited === 'function' ? srcOrOpts.isFavorited : null,
      onToggleFav: typeof srcOrOpts.onToggleFav === 'function' ? srcOrOpts.onToggleFav : null,
      onInspectPrompt: typeof srcOrOpts.onInspectPrompt === 'function' ? srcOrOpts.onInspectPrompt : null,
      onApplyStyle: typeof srcOrOpts.onApplyStyle === 'function' ? srcOrOpts.onApplyStyle : null,
      onDownload: typeof srcOrOpts.onDownload === 'function' ? srcOrOpts.onDownload : null,
      onToast: typeof srcOrOpts.onToast === 'function' ? srcOrOpts.onToast : null,
      onIndexChange: typeof srcOrOpts.onIndexChange === 'function' ? srcOrOpts.onIndexChange : null,
    };
  } else {
    return;
  }

  setHudHidden(false);
  backdropEl.hidden = false;
  isOpen = true;
  showItemAt(currentIndex, { slideDir: 0 });
}

export function closeFloatingViewer() {
  clearSingleTapTimer();
  slideshowIntervalMs = 0;
  stopSlideshowTimer();
  if (!backdropEl) {
    isOpen = false;
    return;
  }
  isOpen = false;
  state.pointers.clear();
  state.dragPointerId = null;
  state.lastTapTime = 0;
  state.hadMultiTouch = false;
  state.gestureMode = 'none';
  resetBackdropOpacity();
  setHudHidden(false);
  backdropEl.hidden = true;
  updateSlideshowButtonUi();
}

export function getFloatingViewerStateForTest() {
  return {
    isOpen,
    currentIndex,
    total: playlist.length,
    hudHidden,
    slideshowIntervalMs,
    slideshowTimerActive: Boolean(slideshowTimer),
    scale: state.scale,
    currentItem: getCurrentItem(),
  };
}

export function stepFloatingViewerForTest(dir = 1) {
  return stepSlide(dir);
}

export function toggleFloatingViewerSlideshowForTest() {
  return cycleSlideshowMode();
}

export function toggleFloatingViewerHudForTest() {
  setHudHidden(!hudHidden);
  return hudHidden;
}

export function triggerFloatingViewerFavForTest() {
  return handleFavAction();
}

export function triggerFloatingViewerPromptForTest() {
  return handlePromptAction();
}

export function triggerFloatingViewerApplyStyleForTest() {
  return handleApplyStyleAction();
}

export function installInlineImageRescue(getSettingsFn) {
  if (inlineRescueInstalled || typeof document === 'undefined') return;
  inlineRescueInstalled = true;

  document.addEventListener(
    'click',
    (e) => {
      const settings = typeof getSettingsFn === 'function' ? getSettingsFn() : null;
      if (settings && settings.rescueInlineImages === false) return;
      const target = e.target;
      if (!target || target.tagName !== 'IMG') return;
      if (!target.closest('#chat .mes_text')) return;
      if (target.closest('.lni-shot-card')) return;
      if (target.closest('.avatar, .mes_avatar, .sw-comment-card')) return;
      if (target.classList.contains('mes_img') || target.closest('.mes_img_container')) return;

      const rect = target.getBoundingClientRect();
      const natW = target.naturalWidth || 0;
      const natH = target.naturalHeight || 0;
      if (rect.width < 96 && rect.height < 96 && natW < 96 && natH < 96) {
        return;
      }

      const src = target.currentSrc || target.src;
      if (!src) return;
      e.preventDefault();
      e.stopPropagation();
      openFloatingViewer(src, target.alt || '插图预览');
    },
    true
  );
}
