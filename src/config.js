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
    id: 'creative_4n_xhigh',
    label: '4N · 创意大片',
    badge: '多层大透视',
    model: '抗截断-pg-gemini-4-neon',
    fallbackModel: 'pg-gemini-4-neon',
    reasoningEffort: 'xhigh',
    maxPromptChars: 1650,
    maxFocalSubjects: 3,
    desc: '三层前景虚化纵深、极端仰俯大透视与镜面双视角大片构图',
    creativeDirective:
      '你是 4N · XHigh 空间几何创意导演。你的核心任务是打破四平八稳的居中站桩构图，把每一道创意引子升维成具有强烈纵深层次的电影定格画面：① 强制构造『前景虚化遮挡物（雨滴玻璃/门框暗影/烛台/垂帘）➔ 中景高张力核心人物动态/交合几何 ➔ 远景环境冷暖空气透视』三层空间；② 大胆运用极端低机位仰拍大透视（foreshortening）、高俯角压迫、斜角（Dutch angle）或镜面/水面反射双视角；③ 多角色场景严格按 characters 数组物理隔离每个人的骨相、服装穿脱阶段与动作受力点，确保零串色零错位。',
  },
  {
    id: 'creative_4h_xhigh',
    label: '4H · 动态爆发',
    badge: '体块冲击',
    model: '抗截断-pg-gemini-4-hydrogen',
    fallbackModel: 'pg-gemini-4-hydrogen',
    reasoningEffort: 'xhigh',
    maxPromptChars: 1450,
    maxFocalSubjects: 3,
    desc: '捕捉 0.5 秒动作爆发、动态气流、体块挤压与眼神反差',
    creativeDirective:
      '你是 4H · XHigh 动态张力创意导演。你的核心任务是捕捉最具感官冲击力的『0.5 秒动作爆发或防备崩塌瞬间』：① 非瑟图大片聚焦战后散热、急刹甩水、掀帘回眸、卸甲松弛的动态气流与肌肉紧绷感；瑟图聚焦体块挤压形变（skindentation）、汗珠飞溅、衣物卡在半脱临界点的物理拉扯与眼神极性反差；② 严格执行多角色人数点名锁：单人必写 1girl, solo；双人必拆 2 个 characters 分区；三人场景必拆满 3 个独立 characters 分区，严禁漏人或合并角色；③ 用词凌厉干脆，总英文字符锁在 450~1400 高响应区间。',
  },
  {
    id: 'creative_helium_xhigh',
    label: 'Helium · 戏剧光影',
    badge: '双色温对撞',
    model: '抗截断-pg-gemini-helium',
    fallbackModel: 'pg-gemini-helium',
    reasoningEffort: 'xhigh',
    maxPromptChars: 1050,
    maxFocalSubjects: 2,
    desc: '双色温对撞光源与微距材质高光，千字黄金防崩限幅',
    creativeDirective:
      '你是 Helium · XHigh 戏剧光影与感官氛围创意导演。你的核心任务是在 <= 1040 字符的黄金防崩限幅内打出最高视觉浓度：① 每一幕必须设计明确的『双色温对撞光源』（如冷青霓虹撞暖琥珀壁灯、刺眼闪电撞深绯暗室、破云金光撞幽蓝冷影）与材质高光微距（水雾、油亮汗泽、丝绸/乳胶/透肉黑丝折光）；② 删除一切冗余连接词，全部使用高权重命中率的精炼 Danbooru 视觉锚点 + 1.35::核心创意动作/材质焦点::；③ cameraAndScene + 所有 characters[*].caption 合并长度必须严格控制在 450~1030 字符以内，绝不超过 1050 上限。',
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
  autoTriggerFirstMes: false,
  imagesPerFloor: 1,
  imagesPerFloorMode: 'fixed',
  autoMaxImagesPerFloor: 6,
  layoutMode: 'interleaved',
  cardDisplayMode: 'expanded',
  cardGlassStyle: 'frost_a',
  showCardEngineToggle: false,
  showCardPromptEdit: false,
  showFloorAppendBar: false,
  progressBarMode: 'floor_bottom',
  rescueInlineImages: true,
  replaceTopBarFormattingIcon: true,
  topBarTapAction: 'gallery_then_workbench',
  activeDirectorPreset: '4n_xhigh',
  llmMode: 'direct',
  llmBaseUrl: '',
  llmApiKey: '',
  llmCustomModel: '',
  llmReasoningEffort: 'xhigh',
  naiBaseUrl: '',
  naiApiKey: '',
  activeStyleId: 'takaki-v5-porcelain',
  pinnedStyleIds: [],
  styleUsageMeta: {},
  explicitAutoStyleEnabled: false,
  explicitStyleId: 'ba01-ratatatat74-v45',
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
  merged.autoTriggerFirstMes = Boolean(merged.autoTriggerFirstMes);
  merged.imagesPerFloor = clampInt(merged.imagesPerFloor, 1, 8, 1);
  merged.imagesPerFloorMode = merged.imagesPerFloorMode === 'auto' ? 'auto' : 'fixed';
  merged.autoMaxImagesPerFloor = clampInt(merged.autoMaxImagesPerFloor, 2, 8, 6);
  merged.layoutMode = merged.layoutMode === 'bottom' ? 'bottom' : 'interleaved';
  merged.cardDisplayMode = ['expanded', 'blur', 'collapsed'].includes(merged.cardDisplayMode)
    ? merged.cardDisplayMode
    : 'expanded';
  merged.cardGlassStyle = ['frost_a', 'frost_b', 'frost_c'].includes(merged.cardGlassStyle)
    ? merged.cardGlassStyle
    : 'frost_a';
  merged.showCardEngineToggle = Boolean(merged.showCardEngineToggle);
  merged.showCardPromptEdit = Boolean(merged.showCardPromptEdit);
  merged.showFloorAppendBar = Boolean(merged.showFloorAppendBar);
  merged.progressBarMode = ['floor_bottom', 'top_popup', 'none'].includes(merged.progressBarMode)
    ? merged.progressBarMode
    : 'floor_bottom';
  merged.rescueInlineImages = merged.rescueInlineImages !== false;
  merged.replaceTopBarFormattingIcon = merged.replaceTopBarFormattingIcon !== false;
  merged.topBarTapAction =
    merged.topBarTapAction === 'workbench_then_gallery'
      ? 'workbench_then_gallery'
      : 'gallery_then_workbench';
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
  if (Array.isArray(merged.pinnedStyleIds)) {
    const seenPins = new Set();
    const cleanPins = [];
    for (const entry of merged.pinnedStyleIds) {
      const id = typeof entry === 'string' ? entry.trim() : '';
      if (!id || seenPins.has(id)) continue;
      seenPins.add(id);
      cleanPins.push(id);
      if (cleanPins.length >= 200) break;
    }
    merged.pinnedStyleIds = cleanPins;
  } else {
    merged.pinnedStyleIds = [];
  }
  const cleanUsage = {};
  if (merged.styleUsageMeta && typeof merged.styleUsageMeta === 'object' && !Array.isArray(merged.styleUsageMeta)) {
    for (const [k, v] of Object.entries(merged.styleUsageMeta)) {
      const id = String(k || '').trim();
      if (!id || !v || typeof v !== 'object') continue;
      const lastUsedAt = Number(v.lastUsedAt);
      const count = Number(v.count);
      if (Number.isFinite(lastUsedAt) && lastUsedAt > 0 && Number.isFinite(count) && count >= 0) {
        cleanUsage[id] = { lastUsedAt: Math.round(lastUsedAt), count: Math.round(count) };
      }
    }
  }
  merged.styleUsageMeta = cleanUsage;
  merged.explicitAutoStyleEnabled = Boolean(merged.explicitAutoStyleEnabled);
  const allStyles = [...BUILTIN_STYLES, ...merged.customStyles];
  if (!allStyles.some((s) => s.id === merged.activeStyleId)) {
    merged.activeStyleId = DEFAULT_SETTINGS.activeStyleId;
  }
  if (!allStyles.some((s) => s.id === merged.explicitStyleId)) {
    merged.explicitStyleId = allStyles.some((s) => s.id === DEFAULT_SETTINGS.explicitStyleId)
      ? DEFAULT_SETTINGS.explicitStyleId
      : BUILTIN_STYLES[0].id;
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
    creativeDirective: preset.creativeDirective || '',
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

export function isStylePinned(styleId, settings = getSettings()) {
  const id = String(styleId || '').trim();
  if (!id) return false;
  const pins = Array.isArray(settings?.pinnedStyleIds) ? settings.pinnedStyleIds : [];
  return pins.includes(id);
}

export function toggleStylePin(styleId) {
  const id = String(styleId || '').trim();
  if (!id) return { pinned: false, pinnedStyleIds: getSettings().pinnedStyleIds || [] };
  const settings = getSettings();
  const pins = Array.isArray(settings.pinnedStyleIds) ? [...settings.pinnedStyleIds] : [];
  const idx = pins.indexOf(id);
  let pinned = false;
  if (idx >= 0) {
    pins.splice(idx, 1);
    pinned = false;
  } else {
    pins.unshift(id);
    if (pins.length > 200) pins.length = 200;
    pinned = true;
  }
  const next = updateSettings({ pinnedStyleIds: pins });
  return { pinned, pinnedStyleIds: next.pinnedStyleIds };
}

export function toggleExplicitStyleTarget(styleId) {
  const id = String(styleId || '').trim();
  if (!id) return null;
  const settings = getSettings();
  const chosen = findStyleById(id, settings);
  if (!chosen) return null;
  if (Boolean(settings.explicitAutoStyleEnabled) && settings.explicitStyleId === chosen.id) {
    const next = updateSettings({ explicitAutoStyleEnabled: false });
    return { active: false, style: chosen, settings: next };
  }
  const next = updateSettings({ explicitStyleId: chosen.id, explicitAutoStyleEnabled: true });
  return { active: true, style: chosen, settings: next };
}

export function touchStyleRecent(styleId, nowTs = Date.now()) {
  const id = String(styleId || '').trim();
  if (!id) return null;
  const settings = getSettings();
  const prevMeta = settings.styleUsageMeta && typeof settings.styleUsageMeta === 'object' ? settings.styleUsageMeta : {};
  const prev = prevMeta[id] || { lastUsedAt: 0, count: 0 };
  const prevCount = Number(prev.count);
  const entry = {
    lastUsedAt: Math.max(Number(nowTs) || Date.now(), Number(prev.lastUsedAt || 0) + 1),
    count: Number.isFinite(prevCount) ? Math.max(0, Math.round(prevCount)) : 0,
  };
  const nextMeta = { ...prevMeta, [id]: entry };
  updateSettings({ styleUsageMeta: nextMeta });
  return entry;
}

export function recordStyleUsage(styleId, nowTs = Date.now()) {
  const id = String(styleId || '').trim();
  if (!id) return null;
  const settings = getSettings();
  const prevMeta = settings.styleUsageMeta && typeof settings.styleUsageMeta === 'object' ? settings.styleUsageMeta : {};
  const prev = prevMeta[id] || { lastUsedAt: 0, count: 0 };
  const entry = {
    lastUsedAt: Math.max(Number(nowTs) || Date.now(), Number(prev.lastUsedAt || 0) + 1),
    count: Number(prev.count || 0) + 1,
  };
  const nextMeta = { ...prevMeta, [id]: entry };
  updateSettings({ styleUsageMeta: nextMeta });
  return entry;
}

export function resetStyleUsageCount(styleId) {
  const id = String(styleId || '').trim();
  if (!id) return null;
  const settings = getSettings();
  const prevMeta = settings.styleUsageMeta && typeof settings.styleUsageMeta === 'object' ? settings.styleUsageMeta : {};
  const prev = prevMeta[id];
  const nextMeta = { ...prevMeta };
  const prevLast = Number(prev?.lastUsedAt || 0);
  let entry = null;
  if (Number.isFinite(prevLast) && prevLast > 0) {
    entry = { lastUsedAt: Math.round(prevLast), count: 0 };
    nextMeta[id] = entry;
  } else {
    delete nextMeta[id];
  }
  updateSettings({ styleUsageMeta: nextMeta });
  return entry;
}

export function getSortedStyles(settings = getSettings(), { category = 'all', engine = 'all', query = '' } = {}) {
  const all = getAllStyles(settings);
  const pins = Array.isArray(settings?.pinnedStyleIds) ? settings.pinnedStyleIds : [];
  const pinOrderMap = new Map(pins.map((id, i) => [id, i]));
  const usageMap = settings?.styleUsageMeta && typeof settings.styleUsageMeta === 'object' ? settings.styleUsageMeta : {};

  const terms = String(query || '')
    .trim()
    .toLowerCase()
    .split(/[\s,，]+/)
    .filter(Boolean);

  const indexed = all.map((style, origIdx) => ({ style, origIdx }));
  const filtered = indexed.filter(({ style }) => {
    if (category === 'pinned_recent') {
      const isPin = pinOrderMap.has(style.id);
      const used = Number(usageMap[style.id]?.lastUsedAt || 0) > 0 || Number(usageMap[style.id]?.count || 0) > 0;
      if (!isPin && !used) return false;
    } else if (category && category !== 'all') {
      if (style.category !== category) return false;
    }
    if (engine && engine !== 'all' && style.engine !== engine) {
      return false;
    }
    if (terms.length > 0) {
      const hay = [style.name, style.badge, style.description, style.prefixPrompt, style.id]
        .filter(Boolean)
        .join('\n')
        .toLowerCase();
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const pinA = pinOrderMap.has(a.style.id) ? pinOrderMap.get(a.style.id) : -1;
    const pinB = pinOrderMap.has(b.style.id) ? pinOrderMap.get(b.style.id) : -1;
    if (pinA >= 0 && pinB >= 0) return pinA - pinB;
    if (pinA >= 0) return -1;
    if (pinB >= 0) return 1;

    const uA = Number(usageMap[a.style.id]?.lastUsedAt || 0);
    const uB = Number(usageMap[b.style.id]?.lastUsedAt || 0);
    if (uA > 0 && uB > 0) {
      if (uB !== uA) return uB - uA;
      const cA = Number(usageMap[a.style.id]?.count || 0);
      const cB = Number(usageMap[b.style.id]?.count || 0);
      if (cB !== cA) return cB - cA;
      return a.origIdx - b.origIdx;
    }
    if (uA > 0) return -1;
    if (uB > 0) return 1;
    return a.origIdx - b.origIdx;
  });

  return filtered.map((x) => x.style);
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

export function getCurrentChatId(ctx = getContextSafe()) {
  if (!ctx) return '';
  const raw =
    (typeof ctx.getCurrentChatId === 'function' ? ctx.getCurrentChatId() : '') ||
    ctx.chatId ||
    '';
  return String(raw || '')
    .replace(/\.jsonl$/i, '')
    .trim();
}

export function computeChatScopeTag(ctx = getContextSafe()) {
  const chatId = getCurrentChatId(ctx);
  if (!chatId) return '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < chatId.length; i += 1) {
    hash ^= chatId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `c${hash.toString(16).padStart(8, '0')}`;
}

export function parseLniImageFilename(baseName) {
  const clean = String(baseName || '').trim();
  const tagged = clean.match(/^lni_(c[0-9a-f]{8})_f(\d+)_s(\d+)_(\d+)_/i);
  if (tagged) {
    return {
      chatTag: tagged[1].toLowerCase(),
      mesId: Number(tagged[2]),
      swipeId: Number(tagged[3]),
      shotIndex: Number(tagged[4]) || 1,
    };
  }
  const legacy = clean.match(/^lni_f(\d+)_s(\d+)_(\d+)_/i);
  if (legacy) {
    return {
      chatTag: '',
      mesId: Number(legacy[1]),
      swipeId: Number(legacy[2]),
      shotIndex: Number(legacy[3]) || 1,
    };
  }
  return null;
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
