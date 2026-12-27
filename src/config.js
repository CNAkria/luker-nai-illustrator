import { STYLE_CATEGORIES, BUILTIN_STYLES, BUNDLED_PREVIEW_STYLE_IDS } from './data/builtin_styles.js';

export { STYLE_CATEGORIES, BUILTIN_STYLES, BUNDLED_PREVIEW_STYLE_IDS };

export const SETTINGS_KEY = 'luker_nai_illustrator';
export const EXTRA_KEY = 'luker_nai';

export const DIRECTOR_PRESETS = [
  {
    id: '4n_xhigh',
    label: '4N · XHigh',
    badge: '主力推荐',
    model: '抗截断-pg-gemini-4-neon',
    fallbackModel: 'pg-gemini-4-neon',
    reasoningEffort: 'xhigh',
    maxPromptChars: 1800,
    maxFocalSubjects: 3,
    desc: '空间几何、服装阶段连续性与镜面双视角稳定度最佳',
  },
  {
    id: 'helium_xhigh',
    label: 'Helium · XHigh',
    badge: '光影特化',
    model: '抗截断-pg-gemini-helium',
    fallbackModel: 'pg-gemini-helium',
    reasoningEffort: 'xhigh',
    maxPromptChars: 1050,
    maxFocalSubjects: 2,
    desc: '暖调戏剧光影与神态张力突出，内置 1050 字符防崩限幅',
  },
  {
    id: '4h_xhigh',
    label: '4H · XHigh',
    badge: '极速响应',
    model: '抗截断-pg-gemini-4-hydrogen',
    fallbackModel: 'pg-gemini-4-hydrogen',
    reasoningEffort: 'xhigh',
    maxPromptChars: 1500,
    maxFocalSubjects: 2,
    desc: '分镜响应最快，单双人特写构图干净利落',
  },
  {
    id: '4c_high',
    label: '4C · High',
    badge: '叙事考据',
    model: '抗截断-pg-gemini-4-carbon',
    fallbackModel: 'pg-gemini-4-carbon',
    reasoningEffort: 'high',
    maxPromptChars: 1750,
    maxFocalSubjects: 3,
    desc: '长上下文细节考据与多阶段剧情切分细腻',
  },
  {
    id: 'custom',
    label: '自定义模型',
    badge: '自由指定',
    model: '',
    fallbackModel: '',
    reasoningEffort: 'high',
    maxPromptChars: 1650,
    maxFocalSubjects: 3,
    desc: '手动输入或从接口拉取任意模型 ID（如抗截断/假流式前缀模型）',
  },
];

export const ZERO_ANLAS_RESOLUTIONS = {
  portrait: { width: 832, height: 1216, label: '竖构图 832×1216' },
  landscape: { width: 1216, height: 832, label: '横构图 1216×832' },
  square: { width: 1024, height: 1024, label: '方构图 1024×1024' },
  cinema: { width: 1344, height: 768, label: '宽银幕 1344×768' },
};

export const DEFAULT_SETTINGS = {
  schemaVersion: 2,
  enabled: true,
  autoTrigger: true,
  imagesPerFloor: 1,
  layoutMode: 'interleaved',
  cardDisplayMode: 'expanded',
  cardGlassStyle: 'frost_a',
  showCardEngineToggle: false,
  showCardPromptEdit: false,
  progressBarMode: 'floor_bottom',
  rescueInlineImages: true,
  activeDirectorPreset: '4n_xhigh',
  llmMode: 'direct',
  llmBaseUrl: '',
  llmApiKey: '',
  llmCustomModel: '',
  llmReasoningEffort: 'xhigh',
  naiBaseUrl: '',
  naiApiKey: '',
  activeStyleId: 'takaki-v5-porcelain',
  enginePolicy: 'auto_fallback',
  v5MinReservePercent: 1.5,
  zeroAnlasLock: true,
  orientationMode: 'auto',
  stripNamesakes: true,
  promptAssemblyMode: 'v4_multi_char',
  enhanceCharacterAndPurify: true,
  workbenchFullscreen: false,
  galleryColumns: 2,
  galleryFavorites: [],
  customStyles: [],
  characterAnchors: {},
};

const memoryFallbackSettings = cloneSettings(DEFAULT_SETTINGS);

function cloneSettings(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function clampFloat(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeBaseUrl(url) {
  if (typeof url !== 'string') return '';
  return url.trim().replace(/\/+$/, '');
}

export function getContextSafe() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.SillyTavern?.getContext) {
      return globalThis.SillyTavern.getContext();
    }
  } catch {
    return null;
  }
  return null;
}

export function hydrateSettings(raw) {
  const base = cloneSettings(DEFAULT_SETTINGS);
  if (!raw || typeof raw !== 'object') return base;
  const isV1Migration = Number(raw.schemaVersion) === 1;
  const merged = { ...base, ...raw };
  merged.schemaVersion = 2;
  merged.enabled = Boolean(merged.enabled);
  merged.autoTrigger = Boolean(merged.autoTrigger);
  merged.imagesPerFloor = clampInt(merged.imagesPerFloor, 1, 4, 1);
  merged.layoutMode = merged.layoutMode === 'bottom' ? 'bottom' : 'interleaved';
  merged.cardDisplayMode = ['expanded', 'blur', 'collapsed'].includes(merged.cardDisplayMode)
    ? merged.cardDisplayMode
    : 'expanded';
  merged.cardGlassStyle = ['frost_a', 'frost_b', 'frost_c'].includes(merged.cardGlassStyle)
    ? merged.cardGlassStyle
    : 'frost_a';
  merged.showCardEngineToggle = Boolean(merged.showCardEngineToggle);
  merged.showCardPromptEdit = Boolean(merged.showCardPromptEdit);
  merged.progressBarMode = ['floor_bottom', 'top_popup', 'none'].includes(merged.progressBarMode)
    ? merged.progressBarMode
    : 'floor_bottom';
  merged.rescueInlineImages = merged.rescueInlineImages !== false;
  merged.activeDirectorPreset = DIRECTOR_PRESETS.some((p) => p.id === merged.activeDirectorPreset)
    ? merged.activeDirectorPreset
    : '4n_xhigh';
  merged.llmMode = merged.llmMode === 'tavern' ? 'tavern' : 'direct';
  merged.llmBaseUrl = typeof merged.llmBaseUrl === 'string' ? merged.llmBaseUrl.trim() : '';
  merged.llmApiKey = typeof merged.llmApiKey === 'string' ? merged.llmApiKey.trim() : '';
  merged.llmCustomModel = typeof merged.llmCustomModel === 'string' ? merged.llmCustomModel.trim() : '';
  merged.llmReasoningEffort = ['max', 'xhigh', 'high', 'medium', 'low', 'none'].includes(merged.llmReasoningEffort)
    ? merged.llmReasoningEffort
    : 'xhigh';
  merged.naiBaseUrl = typeof merged.naiBaseUrl === 'string' ? merged.naiBaseUrl.trim() : '';
  merged.naiApiKey = typeof merged.naiApiKey === 'string' ? merged.naiApiKey.trim() : '';
  merged.enginePolicy = ['auto_fallback', 'v5_only', 'v45_only'].includes(merged.enginePolicy)
    ? merged.enginePolicy
    : 'auto_fallback';
  merged.v5MinReservePercent = clampFloat(merged.v5MinReservePercent, 0.2, 40, 1.5);
  merged.zeroAnlasLock = merged.zeroAnlasLock !== false;
  merged.orientationMode = ['auto', 'portrait', 'landscape', 'square', 'cinema'].includes(merged.orientationMode)
    ? merged.orientationMode
    : 'auto';
  merged.stripNamesakes = merged.stripNamesakes !== false;
  merged.promptAssemblyMode = ['v4_multi_char', 'agy_five_slot', 'classic'].includes(merged.promptAssemblyMode)
    ? merged.promptAssemblyMode
    : 'v4_multi_char';
  merged.enhanceCharacterAndPurify = Boolean(merged.enhanceCharacterAndPurify);
  merged.workbenchFullscreen = Boolean(merged.workbenchFullscreen);
  merged.galleryColumns = clampInt(merged.galleryColumns, 1, 3, 2);
  if (Array.isArray(merged.galleryFavorites)) {
    const seenFavs = new Set();
    const cleanFavs = [];
    for (const entry of merged.galleryFavorites) {
      const key = typeof entry === 'string' ? entry.trim() : '';
      if (!key || seenFavs.has(key)) continue;
      seenFavs.add(key);
      cleanFavs.push(key);
      if (cleanFavs.length >= 2000) break;
    }
    merged.galleryFavorites = cleanFavs;
  } else {
    merged.galleryFavorites = [];
  }
  if (isV1Migration) {
    merged.promptAssemblyMode = 'v4_multi_char';
    merged.enhanceCharacterAndPurify = true;
  }
  merged.customStyles = Array.isArray(merged.customStyles) ? merged.customStyles.filter((s) => s && s.id) : [];
  merged.characterAnchors =
    merged.characterAnchors && typeof merged.characterAnchors === 'object' && !Array.isArray(merged.characterAnchors)
      ? merged.characterAnchors
      : {};
  const allStyles = [...BUILTIN_STYLES, ...merged.customStyles];
  if (!allStyles.some((s) => s.id === merged.activeStyleId)) {
    merged.activeStyleId = DEFAULT_SETTINGS.activeStyleId;
  }
  return merged;
}

export function getSettings() {
  const ctx = getContextSafe();
  if (ctx?.extensionSettings) {
    const existing = ctx.extensionSettings[SETTINGS_KEY];
    const hydrated = hydrateSettings(existing);
    ctx.extensionSettings[SETTINGS_KEY] = hydrated;
    return hydrated;
  }
  return hydrateSettings(memoryFallbackSettings);
}

export function saveSettings(nextSettings) {
  const hydrated = hydrateSettings(nextSettings);
  const ctx = getContextSafe();
  if (ctx?.extensionSettings) {
    ctx.extensionSettings[SETTINGS_KEY] = hydrated;
    try {
      ctx.saveSettingsDebounced?.();
    } catch {
      // Ignore persistence errors outside full host runtime.
    }
  } else {
    Object.assign(memoryFallbackSettings, hydrated);
  }
  return hydrated;
}

export function updateSettings(patch) {
  const current = getSettings();
  return saveSettings({ ...current, ...patch });
}

export function getDirectorPreset(presetId) {
  return DIRECTOR_PRESETS.find((p) => p.id === presetId) || DIRECTOR_PRESETS[0];
}

export function resolveDirectorRuntime(settings = getSettings()) {
  const preset = getDirectorPreset(settings.activeDirectorPreset);
  const model =
    preset.id === 'custom'
      ? (settings.llmCustomModel || '').trim()
      : (settings.llmCustomModel && preset.id === 'custom' ? settings.llmCustomModel : preset.model);
  return {
    preset,
    model,
    fallbackModel: preset.id === 'custom' ? '' : preset.fallbackModel || '',
    reasoningEffort: settings.llmReasoningEffort || preset.reasoningEffort || 'high',
    maxPromptChars: preset.maxPromptChars || 1650,
    maxFocalSubjects: preset.maxFocalSubjects || 3,
  };
}

export function getAllStyles(settings = getSettings()) {
  const custom = Array.isArray(settings?.customStyles) ? settings.customStyles : [];
  return [...BUILTIN_STYLES, ...custom];
}

export function findStyleById(styleId, settings = getSettings()) {
  const all = getAllStyles(settings);
  return all.find((s) => s.id === styleId) || null;
}

export function getActiveStyle(settings = getSettings()) {
  return findStyleById(settings.activeStyleId, settings) || BUILTIN_STYLES[0];
}

export function resolveStylePreviewUrl(style) {
  if (!style || typeof style !== 'object') return '';
  if (typeof style.previewDataUrl === 'string' && style.previewDataUrl.startsWith('data:image/')) {
    return style.previewDataUrl;
  }
  if (typeof style.previewUrl === 'string' && style.previewUrl.trim()) {
    return style.previewUrl.trim();
  }
  if (BUNDLED_PREVIEW_STYLE_IDS.has(style.id)) {
    const u = new URL('../assets/style-previews/' + style.id + '.webp', import.meta.url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.pathname : u.href;
  }
  return '';
}

export function sanitizeFolderName(name) {
  const cleaned = String(name || 'luker_nai')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || 'luker_nai';
}

export function getCurrentCharacterKey(ctx = getContextSafe()) {
  if (!ctx) return 'default_chat';
  if (ctx.groupId) return `group_${sanitizeFolderName(ctx.groupId)}`;
  const ch = Array.isArray(ctx.characters) ? ctx.characters[ctx.characterId] : null;
  if (ch?.avatar) return `char_${sanitizeFolderName(String(ch.avatar).replace(/\.[^.]+$/, ''))}`;
  if (ch?.name) return `char_${sanitizeFolderName(ch.name)}`;
  if (ctx.name2) return `char_${sanitizeFolderName(ctx.name2)}`;
  return 'default_chat';
}

export function getCurrentCharacterName(ctx = getContextSafe()) {
  if (!ctx) return 'default';
  const ch = Array.isArray(ctx.characters) ? ctx.characters[ctx.characterId] : null;
  return ch?.name || ctx.name2 || 'default';
}

export function normalizeAnchorEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const name = String(entry.name || '').trim();
  const tags = String(entry.tags || '').trim();
  if (!name && !tags) return null;
  const aliases = Array.isArray(entry.aliases)
    ? entry.aliases.map((a) => String(a || '').trim()).filter(Boolean)
    : String(entry.aliases || '')
        .split(/[,，、;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
  return {
    name: name || '未命名角色',
    aliases,
    tags,
    stripNames: entry.stripNames !== false,
  };
}

export function getCharacterAnchors(settings = getSettings(), charKey = getCurrentCharacterKey()) {
  const list = settings?.characterAnchors?.[charKey];
  if (!Array.isArray(list)) return [];
  return list.map(normalizeAnchorEntry).filter(Boolean);
}

export function setCharacterAnchors(charKey, anchors, settings = getSettings()) {
  const normalized = (Array.isArray(anchors) ? anchors : []).map(normalizeAnchorEntry).filter(Boolean);
  const nextMap = { ...(settings.characterAnchors || {}), [charKey]: normalized };
  return updateSettings({ characterAnchors: nextMap });
}

export function isGalleryFavorited(favKey, settings = getSettings()) {
  const key = typeof favKey === 'string' ? favKey.trim() : '';
  if (!key) return false;
  const list = Array.isArray(settings?.galleryFavorites) ? settings.galleryFavorites : [];
  return list.includes(key);
}

export function toggleGalleryFavorite(favKey) {
  const key = typeof favKey === 'string' ? favKey.trim() : '';
  if (!key) return { favorited: false, favorites: getSettings().galleryFavorites || [] };
  const settings = getSettings();
  const list = Array.isArray(settings.galleryFavorites) ? [...settings.galleryFavorites] : [];
  const idx = list.indexOf(key);
  let favorited = false;
  if (idx >= 0) {
    list.splice(idx, 1);
    favorited = false;
  } else {
    list.unshift(key);
    if (list.length > 2000) list.length = 2000;
    favorited = true;
  }
  const next = updateSettings({ galleryFavorites: list });
  return { favorited, favorites: next.galleryFavorites };
}
