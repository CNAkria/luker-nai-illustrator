// Lightweight IndexedDB + in-memory LRU thumbnail cache (280px WebP, max 600 entries).
// Safe in both Android WebView/browser and headless Node test environments.

const DB_NAME = 'lni_gallery_thumbs_v1';
const DB_VERSION = 1;
const STORE_NAME = 'thumbs';
const MAX_ENTRIES = 600;
const DEFAULT_THUMB_WIDTH = 280;
const DEFAULT_THUMB_QUALITY = 0.76;

const memCache = new Map();
const idleQueue = [];
const queuedKeys = new Set();
let idlePumpScheduled = false;
let dbPromise = null;

function touchMemEntry(key, dataUrl) {
  if (!key || !dataUrl) return;
  if (memCache.has(key)) {
    memCache.delete(key);
  }
  memCache.set(key, dataUrl);
  while (memCache.size > MAX_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
    else break;
  }
}

function hasIndexedDb() {
  try {
    return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
  } catch {
    return false;
  }
}

function openThumbDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
            store.createIndex('touchedAt', 'touchedAt', { unique: false });
          }
        } catch {
          // Ignore schema upgrade issues.
        }
      };
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function pruneIndexedDbOverflow(db) {
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const countReq = store.count();
    countReq.onsuccess = () => {
      const total = Number(countReq.result || 0);
      const excess = total - MAX_ENTRIES;
      if (excess <= 0) return;
      const idx = store.index('touchedAt');
      let removed = 0;
      const cursorReq = idx.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor || removed >= excess) return;
        store.delete(cursor.primaryKey);
        removed += 1;
        cursor.continue();
      };
    };
  } catch {
    // Ignore background LRU pruning errors.
  }
}

export function getCachedThumbSync(key) {
  const k = String(key || '').trim();
  if (!k) return null;
  const hit = memCache.get(k);
  if (!hit) return null;
  touchMemEntry(k, hit);
  return hit;
}

export async function getCachedThumb(key) {
  const k = String(key || '').trim();
  if (!k) return null;
  const memHit = getCachedThumbSync(k);
  if (memHit) return memHit;

  const db = await openThumbDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(k);
      getReq.onsuccess = () => {
        const rec = getReq.result;
        if (rec && typeof rec.dataUrl === 'string' && rec.dataUrl.startsWith('data:image/')) {
          touchMemEntry(k, rec.dataUrl);
          try {
            store.put({ key: k, dataUrl: rec.dataUrl, touchedAt: Date.now() });
          } catch {
            // Ignore LRU touch write failure.
          }
          resolve(rec.dataUrl);
          return;
        }
        resolve(null);
      };
      getReq.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedThumb(key, dataUrl) {
  const k = String(key || '').trim();
  const url = typeof dataUrl === 'string' ? dataUrl : '';
  if (!k || !url.startsWith('data:image/')) return false;

  touchMemEntry(k, url);

  const db = await openThumbDb();
  if (!db) return true;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const putReq = store.put({ key: k, dataUrl: url, touchedAt: Date.now() });
      putReq.onsuccess = () => {
        pruneIndexedDbOverflow(db);
        resolve(true);
      };
      putReq.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function generateThumbDataUrlFromImg(
  imgEl,
  { width = DEFAULT_THUMB_WIDTH, quality = DEFAULT_THUMB_QUALITY } = {}
) {
  if (!imgEl || typeof document === 'undefined') return '';
  try {
    const natW = Number(imgEl.naturalWidth || 0);
    const natH = Number(imgEl.naturalHeight || 0);
    if (!natW || !natH) return '';
    const scale = Math.min(1, width / natW);
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx2d = canvas.getContext?.('2d');
    if (!ctx2d) return '';
    ctx2d.drawImage(imgEl, 0, 0, targetW, targetH);
    let dataUrl = '';
    try {
      dataUrl = canvas.toDataURL('image/webp', quality);
    } catch {
      dataUrl = '';
    }
    if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
      try {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      } catch {
        dataUrl = '';
      }
    }
    return dataUrl.startsWith('data:image/') ? dataUrl : '';
  } catch {
    return '';
  }
}

export function generateThumbDataUrlFromBytes(
  pngBytes,
  { width = DEFAULT_THUMB_WIDTH, quality = DEFAULT_THUMB_QUALITY } = {}
) {
  if (
    !pngBytes ||
    typeof Blob === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return Promise.resolve('');
  }

  return new Promise((resolve) => {
    let objectUrl = '';
    try {
      const blob = new Blob([pngBytes], { type: 'image/png' });
      objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          resolve(generateThumbDataUrlFromImg(img, { width, quality }));
        } finally {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        }
      };
      img.onerror = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        resolve('');
      };
      img.src = objectUrl;
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve('');
    }
  });
}

function scheduleNextIdlePump() {
  if (idlePumpScheduled || idleQueue.length === 0) return;
  idlePumpScheduled = true;

  const runOne = () => {
    idlePumpScheduled = false;
    const job = idleQueue.shift();
    if (!job) return;
    queuedKeys.delete(job.key);

    if (!memCache.has(job.key) && job.imgEl && job.imgEl.complete && job.imgEl.naturalWidth > 0) {
      const dataUrl = generateThumbDataUrlFromImg(job.imgEl);
      if (dataUrl) {
        void putCachedThumb(job.key, dataUrl);
      }
    }

    if (idleQueue.length > 0) {
      scheduleNextIdlePump();
    }
  };

  if (typeof globalThis.requestIdleCallback === 'function') {
    globalThis.requestIdleCallback(() => runOne(), { timeout: 600 });
  } else {
    setTimeout(runOne, 32);
  }
}

export function enqueueIdleThumbTask(key, imgEl) {
  const k = String(key || '').trim();
  if (!k || !imgEl || memCache.has(k) || queuedKeys.has(k)) return;
  if (idleQueue.length >= 120) return;
  queuedKeys.add(k);
  idleQueue.push({ key: k, imgEl });
  scheduleNextIdlePump();
}

export function getThumbCacheStatsForTest() {
  return {
    memorySize: memCache.size,
    queueLength: idleQueue.length,
    maxEntries: MAX_ENTRIES,
  };
}

export function clearThumbCacheForTest() {
  memCache.clear();
  idleQueue.length = 0;
  queuedKeys.clear();
  idlePumpScheduled = false;
  dbPromise = null;
}
