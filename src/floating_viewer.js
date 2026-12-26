const MIN_SCALE = 0.35;
const MAX_SCALE = 7.0;

let backdropEl = null;
let stageEl = null;
let imgEl = null;
let isOpen = false;
let inlineRescueInstalled = false;
let singleTapCloseTimer = null;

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
  pinchStartMidX: 0,
  pinchStartMidY: 0,
  pinchStartTx: 0,
  pinchStartTy: 0,
  dragPointerId: null,
  dragStartX: 0,
  dragStartY: 0,
  dragStartTx: 0,
  dragStartTy: 0,
  backdropDownX: 0,
  backdropDownY: 0,
  lastTapTime: 0,
  lastTapX: 0,
  lastTapY: 0,
  hadMultiTouch: false,
};

function clearSingleTapTimer() {
  if (singleTapCloseTimer) {
    clearTimeout(singleTapCloseTimer);
    singleTapCloseTimer = null;
  }
}

function getViewportSize() {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  return {
    vw: vv?.width || window.innerWidth || 394,
    vh: vv?.height || window.innerHeight || 853,
  };
}

function clampScale(s) {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));
}

function applyTransform(animated = false) {
  if (!stageEl) return;
  stageEl.style.transition = animated ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
  stageEl.style.transform = `translate3d(${state.tx}px, ${state.ty}px, 0) scale(${state.scale}) rotate(${state.rot}deg)`;
}

function fitInitialDimensions() {
  if (!stageEl || !imgEl) return;
  const { vw, vh } = getViewportSize();
  const maxW = vw * 0.92;
  const maxH = vh * 0.86;
  const natW = imgEl.naturalWidth || 832;
  const natH = imgEl.naturalHeight || 1216;
  const ratio = Math.min(maxW / natW, maxH / natH, 1.5);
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
  applyTransform(animated);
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
  state.pinchStartMidX = m.midX;
  state.pinchStartMidY = m.midY;
  state.pinchStartTx = state.tx;
  state.pinchStartTy = state.ty;
  state.dragPointerId = null;
}

function handleStagePointerDown(e) {
  e.preventDefault();
  e.stopPropagation();

  try {
    stageEl.setPointerCapture(e.pointerId);
  } catch {
    // Ignore pointer capture errors on synthetic events.
  }

  state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });

  if (state.pointers.size === 1) {
    state.hadMultiTouch = false;
    state.dragPointerId = e.pointerId;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.dragStartTx = state.tx;
    state.dragStartTy = state.ty;
  } else if (state.pointers.size >= 2) {
    state.hadMultiTouch = true;
    clearSingleTapTimer();
    state.lastTapTime = 0;
    if (state.pointers.size === 2) {
      beginPinch();
    }
  }
}

function handleStagePointerMove(e) {
  if (!state.pointers.has(e.pointerId)) return;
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
    const nextRot = state.pinchStartRot + (m.angle - state.pinchStartAngle);

    const anchorRelX = state.pinchStartMidX - cx - state.pinchStartTx;
    const anchorRelY = state.pinchStartMidY - cy - state.pinchStartTy;

    state.scale = nextScale;
    state.rot = nextRot;
    state.tx = m.midX - cx - anchorRelX * ratio;
    state.ty = m.midY - cy - anchorRelY * ratio;
    applyTransform(false);
  } else if (state.pointers.size === 1 && state.dragPointerId === e.pointerId) {
    if (Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY) >= 10) {
      clearSingleTapTimer();
    }
    state.tx = state.dragStartTx + (e.clientX - state.dragStartX);
    state.ty = state.dragStartTy + (e.clientY - state.dragStartY);
    applyTransform(false);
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
  const targetScale = 2.2;
  const ratio = targetScale / state.scale;
  state.tx = clientX - cx - (clientX - cx - state.tx) * ratio;
  state.ty = clientY - cy - (clientY - cy - state.ty) * ratio;
  state.scale = targetScale;
  applyTransform(true);
}

function handleStagePointerUp(e) {
  const info = state.pointers.get(e.pointerId);
  const wasSingle = state.pointers.size === 1;
  const isCancel = e.type === 'pointercancel';
  state.pointers.delete(e.pointerId);

  if (!isCancel && wasSingle && info && !state.hadMultiTouch) {
    const moveDist = Math.hypot(e.clientX - info.startX, e.clientY - info.startY);
    if (moveDist < 10) {
      const now = Date.now();
      const dt = now - state.lastTapTime;
      const tapDist = Math.hypot(e.clientX - state.lastTapX, e.clientY - state.lastTapY);
      if (dt < 230 && tapDist < 18) {
        clearSingleTapTimer();
        state.lastTapTime = 0;
        handleDoubleTapAt(e.clientX, e.clientY);
      } else {
        clearSingleTapTimer();
        state.lastTapTime = now;
        state.lastTapX = e.clientX;
        state.lastTapY = e.clientY;
        singleTapCloseTimer = setTimeout(() => {
          singleTapCloseTimer = null;
          closeFloatingViewer();
        }, 235);
      }
    }
  }

  if (state.pointers.size === 1) {
    const [remainingId, remainingPt] = state.pointers.entries().next().value;
    state.dragPointerId = remainingId;
    state.dragStartX = remainingPt.x;
    state.dragStartY = remainingPt.y;
    state.dragStartTx = state.tx;
    state.dragStartTy = state.ty;
  } else if (state.pointers.size === 0) {
    state.dragPointerId = null;
    state.hadMultiTouch = false;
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
  if (isOpen && e.key === 'Escape') {
    e.preventDefault();
    closeFloatingViewer();
  }
}

function ensureViewerDom() {
  if (backdropEl && document.body.contains(backdropEl)) return;

  backdropEl = document.createElement('div');
  backdropEl.id = 'lni-floating-backdrop';
  backdropEl.setAttribute('data-lni-ignore', '1');
  backdropEl.hidden = true;

  stageEl = document.createElement('div');
  stageEl.id = 'lni-floating-stage';

  imgEl = document.createElement('img');
  imgEl.id = 'lni-floating-img';
  imgEl.draggable = false;
  imgEl.alt = '插图预览';

  stageEl.appendChild(imgEl);
  backdropEl.appendChild(stageEl);
  document.body.appendChild(backdropEl);

  backdropEl.addEventListener('pointerdown', (e) => {
    if (e.target === backdropEl) {
      state.backdropDownX = e.clientX;
      state.backdropDownY = e.clientY;
    }
  });

  backdropEl.addEventListener('pointerup', (e) => {
    if (e.target === backdropEl) {
      const dist = Math.hypot(e.clientX - state.backdropDownX, e.clientY - state.backdropDownY);
      if (dist < 8) {
        closeFloatingViewer();
      }
    }
  });

  stageEl.addEventListener('pointerdown', handleStagePointerDown);
  stageEl.addEventListener('pointermove', handleStagePointerMove);
  stageEl.addEventListener('pointerup', handleStagePointerUp);
  stageEl.addEventListener('pointercancel', handleStagePointerUp);
  backdropEl.addEventListener('wheel', handleWheel, { passive: false });
  stageEl.addEventListener('contextmenu', (e) => e.preventDefault());
  imgEl.addEventListener('load', fitInitialDimensions);

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', () => {
    if (isOpen) fitInitialDimensions();
  });
}

export function openFloatingViewer(src, alt = '插图预览') {
  if (!src || typeof document === 'undefined') return;
  ensureViewerDom();
  clearSingleTapTimer();
  state.pointers.clear();
  state.dragPointerId = null;
  state.lastTapTime = 0;
  state.hadMultiTouch = false;

  imgEl.alt = alt || '插图预览';
  if (imgEl.src !== src) {
    imgEl.src = src;
  }
  backdropEl.hidden = false;
  isOpen = true;
  if (imgEl.complete && imgEl.naturalWidth > 0) {
    fitInitialDimensions();
  } else {
    resetView(false);
  }
}

export function closeFloatingViewer() {
  clearSingleTapTimer();
  if (!backdropEl) return;
  isOpen = false;
  state.pointers.clear();
  state.dragPointerId = null;
  state.lastTapTime = 0;
  state.hadMultiTouch = false;
  backdropEl.hidden = true;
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
