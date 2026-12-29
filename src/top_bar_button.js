// Lossless in-place takeover of SillyTavern top-bar #advanced-formatting-button ("A" icon).
// Preserves the host button element and #AdvancedFormatting drawer completely intact.

import { getSettings } from './config.js';

const LONG_PRESS_MS = 430;
const MOVE_CANCEL_PX = 10;

let callbacks = {
  onOpenGallery: () => {},
  onOpenWorkbench: () => {},
  getIsBusy: () => false,
};

let attachedToggleEl = null;
let attachedIconEl = null;
let originalIconClasses = [];
let originalToggleTitle = '';
let isReplaced = false;
let bypassNativeClickOnce = false;
let lastBusyState = false;

let pressTimer = null;
let downX = 0;
let downY = 0;
let downTime = 0;
let movedTooFar = false;
let longPressFired = false;
let handledShortTap = false;

function clearPressTimer() {
  if (pressTimer) {
    clearTimeout(pressTimer);
    pressTimer = null;
  }
}

function getTapActionHandlers(settings = getSettings()) {
  const mode = settings?.topBarTapAction || 'gallery_then_workbench';
  if (mode === 'workbench_then_gallery') {
    return {
      primary: () => callbacks.onOpenWorkbench?.(),
      secondary: () => callbacks.onOpenGallery?.({ source: 'chat' }),
      title: '短按打开文生图工作台，长按打开生图图库',
    };
  }
  return {
    primary: () => callbacks.onOpenGallery?.({ source: 'chat' }),
    secondary: () => callbacks.onOpenWorkbench?.(),
    title: '短按打开生图图库，长按打开文生图工作台',
  };
}

function handlePointerDown(e) {
  if (!isReplaced || bypassNativeClickOnce) return;
  if (e.button && e.button !== 0) return;

  clearPressTimer();
  downX = Number(e.clientX || 0);
  downY = Number(e.clientY || 0);
  downTime = Date.now();
  movedTooFar = false;
  longPressFired = false;
  handledShortTap = false;

  pressTimer = setTimeout(() => {
    pressTimer = null;
    if (!isReplaced || movedTooFar) return;
    longPressFired = true;
    const { secondary } = getTapActionHandlers();
    secondary();
  }, LONG_PRESS_MS);
}

function handlePointerMove(e) {
  if (!pressTimer) return;
  const dx = Number(e.clientX || 0) - downX;
  const dy = Number(e.clientY || 0) - downY;
  if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
    movedTooFar = true;
    clearPressTimer();
  }
}

function handlePointerUp(e) {
  if (!isReplaced || bypassNativeClickOnce) return;
  const hadDown = downTime > 0;
  const elapsed = hadDown ? Date.now() - downTime : 0;
  clearPressTimer();
  downTime = 0;

  if (!hadDown || e.type === 'pointercancel') {
    return;
  }
  if (longPressFired || movedTooFar) {
    return;
  }
  if (elapsed < LONG_PRESS_MS) {
    handledShortTap = true;
    const { primary } = getTapActionHandlers();
    primary();
  }
}

function handleCaptureClick(e) {
  if (!isReplaced) return;
  if (bypassNativeClickOnce) {
    return;
  }
  e.preventDefault?.();
  e.stopImmediatePropagation?.();
  e.stopPropagation?.();

  if (longPressFired) {
    longPressFired = false;
    handledShortTap = false;
    return;
  }
  if (handledShortTap) {
    handledShortTap = false;
    return;
  }
  if (movedTooFar) {
    movedTooFar = false;
    return;
  }
  const { primary } = getTapActionHandlers();
  primary();
}

function handleContextMenu(e) {
  if (!isReplaced) return;
  e.preventDefault?.();
  e.stopImmediatePropagation?.();
  e.stopPropagation?.();
}

function findFormattingNodes() {
  if (typeof document === 'undefined') return { hostEl: null, toggleEl: null, iconEl: null };
  const hostEl = document.getElementById('advanced-formatting-button');
  if (!hostEl) return { hostEl: null, toggleEl: null, iconEl: null };
  const toggleEl = hostEl.querySelector('.drawer-toggle');
  const iconEl = toggleEl?.querySelector('.drawer-icon') || hostEl.querySelector('.drawer-icon');
  return { hostEl, toggleEl, iconEl };
}

function detachListeners() {
  clearPressTimer();
  if (!attachedToggleEl) return;
  attachedToggleEl.removeEventListener?.('pointerdown', handlePointerDown, true);
  attachedToggleEl.removeEventListener?.('pointermove', handlePointerMove, true);
  attachedToggleEl.removeEventListener?.('pointerup', handlePointerUp, true);
  attachedToggleEl.removeEventListener?.('pointercancel', handlePointerUp, true);
  attachedToggleEl.removeEventListener?.('click', handleCaptureClick, true);
  attachedToggleEl.removeEventListener?.('contextmenu', handleContextMenu, true);
}

function restoreOriginalDom() {
  detachListeners();
  if (attachedToggleEl) {
    attachedToggleEl.classList.remove('lni-topbar-replaced');
    if (originalToggleTitle) {
      attachedToggleEl.title = originalToggleTitle;
    } else {
      attachedToggleEl.removeAttribute?.('title');
    }
  }
  if (attachedIconEl) {
    attachedIconEl.classList.remove('fa-images', 'lni-topbar-icon-busy');
    const toRestore = originalIconClasses.length > 0 ? originalIconClasses : ['fa-font'];
    for (const cls of toRestore) {
      attachedIconEl.classList.add(cls);
    }
  }
  isReplaced = false;
  longPressFired = false;
  handledShortTap = false;
  movedTooFar = false;
  downTime = 0;
}

export function initTopBarButton(opts = {}) {
  callbacks = { ...callbacks, ...opts };
  syncTopBarButton();
}

export function syncTopBarBusyState(isBusy) {
  lastBusyState = Boolean(isBusy);
  if (attachedIconEl) {
    attachedIconEl.classList.toggle('lni-topbar-icon-busy', isReplaced && lastBusyState);
  }
}

export function syncTopBarButton(settings = getSettings()) {
  const { toggleEl, iconEl } = findFormattingNodes();
  const shouldReplace = settings?.replaceTopBarFormattingIcon !== false;

  if (!shouldReplace) {
    if (isReplaced) {
      restoreOriginalDom();
    }
    return false;
  }

  if (!toggleEl || !iconEl) {
    return false;
  }

  if (attachedToggleEl !== toggleEl || attachedIconEl !== iconEl) {
    if (isReplaced) {
      restoreOriginalDom();
    }
    attachedToggleEl = toggleEl;
    attachedIconEl = iconEl;
    originalToggleTitle = String(toggleEl.title || '');
    originalIconClasses = iconEl.classList.contains('fa-font') ? ['fa-font'] : ['fa-font'];
  }

  if (!isReplaced) {
    iconEl.classList.remove('fa-font');
    iconEl.classList.add('fa-images');
    toggleEl.classList.add('lni-topbar-replaced');
    toggleEl.addEventListener('pointerdown', handlePointerDown, true);
    toggleEl.addEventListener('pointermove', handlePointerMove, true);
    toggleEl.addEventListener('pointerup', handlePointerUp, true);
    toggleEl.addEventListener('pointercancel', handlePointerUp, true);
    toggleEl.addEventListener('click', handleCaptureClick, true);
    toggleEl.addEventListener('contextmenu', handleContextMenu, true);
    isReplaced = true;
  } else {
    iconEl.classList.remove('fa-font');
    iconEl.classList.add('fa-images');
  }

  const { title } = getTapActionHandlers(settings);
  toggleEl.title = title;
  const busyNow = typeof callbacks.getIsBusy === 'function' ? Boolean(callbacks.getIsBusy()) : lastBusyState;
  syncTopBarBusyState(busyNow);
  return true;
}

export function openNativeFormattingDrawer() {
  const { toggleEl } = findFormattingNodes();
  if (!toggleEl) return false;
  bypassNativeClickOnce = true;
  try {
    if (typeof toggleEl.click === 'function') {
      toggleEl.click();
    } else if (typeof toggleEl.dispatchEvent === 'function') {
      toggleEl.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
    }
    return true;
  } finally {
    bypassNativeClickOnce = false;
  }
}

export function getTopBarButtonStateForTest() {
  return {
    isReplaced,
    hasToggle: Boolean(attachedToggleEl),
    hasIcon: Boolean(attachedIconEl),
    iconClasses: attachedIconEl ? String(attachedIconEl.className || '') : '',
    isBusy: Boolean(attachedIconEl?.classList?.contains('lni-topbar-icon-busy')),
  };
}

export function resetTopBarButtonForTest() {
  restoreOriginalDom();
  attachedToggleEl = null;
  attachedIconEl = null;
  originalIconClasses = [];
  originalToggleTitle = '';
  bypassNativeClickOnce = false;
  lastBusyState = false;
}
