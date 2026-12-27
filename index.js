import { getContextSafe, getSettings } from './src/config.js';
import { purifyAndIndexFloorProse } from './src/director.js';
import { installInlineImageRescue } from './src/floating_viewer.js';
import {
  generateForFloor,
  getFloorSwipeRecord,
  initFloorRenderer,
  mountFloorIllustrations,
  startFloorRedrawObserver,
  syncAllVisibleFloors,
} from './src/floor_renderer.js';
import {
  mountExtensionSettingsSummary,
  mountWandMenuEntry,
  openShotPromptEditor,
  openWorkbenchDrawer,
  refreshSummaryCard,
  setGalleryOpener,
  showToast,
} from './src/ui_drawer.js';
import { initGalleryDrawer, openGalleryDrawer } from './src/gallery_drawer.js';

const freshGeneratedMesIds = new Set();

function handleMessageReceived(mesId) {
  const ctx = getContextSafe();
  const id = Number(mesId);
  if (!ctx || !Array.isArray(ctx.chat) || !Number.isInteger(id)) return;
  const msg = ctx.chat[id];
  if (!msg || msg.is_user || msg.is_system) return;
  freshGeneratedMesIds.add(id);
}

function handleCharacterMessageRendered(mesId) {
  const id = Number(mesId);
  if (!Number.isInteger(id)) return;

  mountFloorIllustrations(id);

  const settings = getSettings();
  if (!settings.enabled || !settings.autoTrigger) {
    freshGeneratedMesIds.delete(id);
    return;
  }
  if (!freshGeneratedMesIds.has(id)) {
    return;
  }
  freshGeneratedMesIds.delete(id);

  const ctx = getContextSafe();
  const msg = ctx?.chat?.[id];
  if (!msg || msg.is_user || msg.is_system) return;

  const existing = getFloorSwipeRecord(id, ctx);
  if (existing?.shots?.length > 0) return;

  const purified = purifyAndIndexFloorProse(msg.mes || '');
  if (purified.paragraphs.length === 0) return;

  generateForFloor(id, { isRedraw: false }).catch((err) => {
    showToast(err?.message || '自动生图失败', 'error');
  });
}

function scheduleVisibleSync() {
  setTimeout(() => {
    mountWandMenuEntry();
    mountExtensionSettingsSummary();
    syncAllVisibleFloors();
  }, 80);
}

function registerTavernEvents(ctx) {
  const { eventSource, event_types } = ctx || {};
  if (!eventSource || !event_types) return;

  if (event_types.MESSAGE_RECEIVED) {
    eventSource.on(event_types.MESSAGE_RECEIVED, handleMessageReceived);
  }
  if (event_types.CHARACTER_MESSAGE_RENDERED) {
    eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, handleCharacterMessageRendered);
  }
  if (event_types.CHAT_CHANGED) {
    eventSource.on(event_types.CHAT_CHANGED, () => {
      freshGeneratedMesIds.clear();
      refreshSummaryCard();
      scheduleVisibleSync();
    });
  }
  const syncEvents = [
    event_types.MESSAGE_SWIPED,
    event_types.MESSAGE_UPDATED,
    event_types.MORE_MESSAGES_LOADED,
    event_types.MESSAGE_DELETED,
  ].filter(Boolean);

  for (const ev of syncEvents) {
    eventSource.on(ev, scheduleVisibleSync);
  }
}

function bootstrap() {
  if (typeof window === 'undefined') return;
  if (window.__LUKER_NAI_INITIALIZED__) return;
  window.__LUKER_NAI_INITIALIZED__ = true;

  getSettings();

  initGalleryDrawer({
    onOpenWorkbench: () => openWorkbenchDrawer(),
    onStyleChanged: () => refreshSummaryCard(),
    onToast: (msg, type, dur) => showToast(msg, type, dur),
  });
  setGalleryOpener((opts) => openGalleryDrawer(opts));

  initFloorRenderer({
    onOpenDrawer: () => openWorkbenchDrawer(),
    onOpenGallery: (opts) => openGalleryDrawer(opts),
    onOpenShotEditor: (opts) => openShotPromptEditor(opts),
    onToast: (msg, type, dur) => showToast(msg, type, dur),
  });

  installInlineImageRescue(getSettings);
  mountWandMenuEntry();
  mountExtensionSettingsSummary();
  startFloorRedrawObserver();
  syncAllVisibleFloors();

  const ctx = getContextSafe();
  if (ctx) {
    registerTavernEvents(ctx);
  } else {
    const retry = setInterval(() => {
      const lateCtx = getContextSafe();
      if (lateCtx) {
        clearInterval(retry);
        registerTavernEvents(lateCtx);
        mountWandMenuEntry();
        mountExtensionSettingsSummary();
        syncAllVisibleFloors();
      }
    }, 300);
    setTimeout(() => clearInterval(retry), 15000);
  }
}

if (typeof globalThis !== 'undefined' && typeof globalThis.jQuery === 'function') {
  globalThis.jQuery(() => bootstrap());
} else if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
}
