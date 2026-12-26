import { getContextSafe } from './config.js';

export const SHEEN_APPEARANCE_BASELINE =
  '希恩 (Sheen): 1boy, tall athletic 19-year-old young man, short black hair, handsome anime bishounen face, lean muscular build, clean-shaven';

const CACHE_TTL_MS = 5 * 60 * 1000;
const worldbookCache = new Map();

const APPEARANCE_SIGNAL_RE =
  /外貌|发色|长发|短发|马尾|双马尾|编发|卷发|直发|银发|白发|黑发|金发|红发|蓝发|紫发|粉发|棕发|瞳色|眼眸|眼瞳|肤色|肌肤|身高|身材|体型|胸围|曲线|穿搭|服装|穿着|礼服|长裙|短裙|制服|丝袜|黑丝|白丝|靴|高跟鞋|耳饰|配饰|基本信息|外貌与服装|\b(?:hair|eyes|skin|outfit|dress|body|tall|curvy|breasts|stockings|appearance)\b/i;

const NON_CHARACTER_TITLE_RE =
  /^(?:世界观|规则|地理|地图|城邦|势力总览|历史年表|魔法体系|战力体系|货币|系统规则|导演指令|文风|排版|注意事项|全局设定|时间线|总览)$/i;

const NON_CHARACTER_CONTAINS_RE =
  /(?:规则说明|世界观总览|地理与气候|势力分布|经济与货币|系统提示|文风约束|写作规范|触发词索引)/;

export function clearWorldbookAnchorCache() {
  worldbookCache.clear();
}

function normalizeEntriesList(bookData) {
  if (!bookData) return [];
  const rawEntries = bookData.entries || bookData;
  if (Array.isArray(rawEntries)) {
    return rawEntries.filter((e) => e && typeof e === 'object');
  }
  if (rawEntries && typeof rawEntries === 'object') {
    return Object.values(rawEntries).filter((e) => e && typeof e === 'object');
  }
  return [];
}

export function collectActiveWorldbookNames(ctx = getContextSafe()) {
  if (!ctx) return [];
  const names = new Set();
  const push = (val) => {
    if (typeof val === 'string' && val.trim()) {
      names.add(val.trim());
    }
  };

  const ch = Array.isArray(ctx.characters) ? ctx.characters[ctx.characterId] : null;
  if (ch) {
    push(ch?.data?.extensions?.world);
    push(ch?.world_info_id);
  }
  push(ctx.chatMetadata?.world_info);

  if (Array.isArray(ctx.worldInfo)) {
    ctx.worldInfo.forEach(push);
  } else if (Array.isArray(ctx.worldInfo?.globalSelect)) {
    ctx.worldInfo.globalSelect.forEach(push);
  }

  const wiSettings = ctx.extensionSettings?.world_info;
  if (wiSettings && typeof wiSettings === 'object') {
    if (Array.isArray(wiSettings.globalSelect)) {
      wiSettings.globalSelect.forEach(push);
    }
    if (Array.isArray(wiSettings.charLore)) {
      const charAvatar = ch?.avatar || '';
      for (const item of wiSettings.charLore) {
        if (!item || !Array.isArray(item.extraBooks)) continue;
        if (!charAvatar || !item.name || item.name === charAvatar || item.name === ch?.name) {
          item.extraBooks.forEach(push);
        }
      }
    }
  }

  return Array.from(names);
}

async function fetchWorldbookEntries(bookName, ctx = getContextSafe(), fetchImpl = globalThis.fetch) {
  const key = String(bookName || '').trim();
  if (!key) return [];

  const now = Date.now();
  const cached = worldbookCache.get(key);
  if (cached && now - cached.ts < CACHE_TTL_MS) {
    return cached.entries;
  }

  if (ctx && typeof ctx.loadWorldInfo === 'function') {
    try {
      const loaded = await ctx.loadWorldInfo(key);
      const entries = normalizeEntriesList(loaded);
      if (entries.length > 0) {
        worldbookCache.set(key, { ts: now, entries });
        return entries;
      }
    } catch {
      // Fall through to HTTP endpoint.
    }
  }

  if (typeof fetchImpl === 'function') {
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(ctx?.getRequestHeaders ? ctx.getRequestHeaders() : {}),
      };
      const res = await fetchImpl('/api/worldinfo/get', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: key }),
      });
      if (res?.ok) {
        const data = await res.json();
        const entries = normalizeEntriesList(data);
        worldbookCache.set(key, { ts: now, entries });
        return entries;
      }
    } catch {
      // Silent fallback when endpoint is unavailable.
    }
  }

  worldbookCache.set(key, { ts: now, entries: [] });
  return [];
}

function getEntryKeys(entry) {
  const keys = [];
  const push = (val) => {
    const s = String(val || '').trim();
    if (s.length >= 2) keys.push(s);
  };
  const rawKeys = Array.isArray(entry?.key)
    ? entry.key
    : Array.isArray(entry?.keys)
      ? entry.keys
      : [];
  for (const k of rawKeys) push(k);

  const comment = String(entry?.comment || entry?.name || '').trim();
  if (comment) {
    const left = comment.includes('|') ? comment.split('|')[0].trim() : comment;
    const base = left
      .replace(/\s*(?:\[\d+\/\d+\]|（\d+\/\d+）|\(\d+\/\d+\)|上篇|中篇|下篇)\s*/g, '')
      .trim();
    if (base.length >= 2 && base.length <= 24) push(base);
  }
  return Array.from(new Set(keys));
}

function isCharacterAppearanceEntry(entry) {
  if (!entry || entry.disable === true || entry.enabled === false) return false;
  const content = String(entry.content || '').trim();
  if (content.length < 24) return false;
  const title = String(entry.comment || entry.name || '').trim();
  const baseTitle = (title.includes('|') ? title.split('|')[0] : title).trim();
  if (NON_CHARACTER_TITLE_RE.test(baseTitle) || NON_CHARACTER_CONTAINS_RE.test(title)) {
    return false;
  }
  return APPEARANCE_SIGNAL_RE.test(content);
}

function entryMatchesFloorText(entry, cleanText, lowerText) {
  const keys = getEntryKeys(entry);
  for (const k of keys) {
    if (/^[A-Za-z0-9 _-]+$/.test(k)) {
      if (k.length < 3) continue;
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i');
      if (rx.test(lowerText)) return true;
    } else if (cleanText.includes(k)) {
      return true;
    }
  }
  return false;
}

export function extractAppearanceSnippetFromEntry(entry, maxChars = 520) {
  const raw = String(entry?.content || '').trim();
  if (!raw) return '';

  const sections = raw.split(/(?=^#{2,4}\s+|^【[^】]+】)/gm).filter((s) => s.trim());
  const picked = [];

  for (const sec of sections) {
    const firstLine = sec.split('\n')[0] || '';
    if (/外貌|服装|外貌与服装|形象|服饰|体态|特征|基本信息|appearance|outfit|look/i.test(firstLine)) {
      picked.push(sec.trim());
    }
  }

  let body = picked.join('\n');
  if (!body) {
    const matchingLines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && APPEARANCE_SIGNAL_RE.test(l));
    body = matchingLines.join('\n');
  }
  if (!body) return '';

  const compact = body
    .replace(/\n{2,}/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (compact.length <= maxChars) return compact;
  return `${compact.slice(0, Math.max(80, maxChars - 1)).trimEnd()}…`;
}

function hasSheenAppearanceConfigured(ctx, anchors = []) {
  const personaDesc = String(ctx?.powerUserSettings?.persona_description || '');
  if (personaDesc.trim().length > 0 && APPEARANCE_SIGNAL_RE.test(personaDesc)) {
    return true;
  }
  for (const a of Array.isArray(anchors) ? anchors : []) {
    const names = [a?.name, ...(Array.isArray(a?.aliases) ? a.aliases : [])].join(' ');
    if ((/希恩|\bsheen\b/i.test(names)) && String(a?.tags || '').trim().length > 0) {
      return true;
    }
  }
  return false;
}

function extractRecentAppearanceNotes(recentMessages = [], maxChars = 480) {
  if (!Array.isArray(recentMessages) || recentMessages.length === 0) return '';
  const slice = recentMessages.slice(-4);
  const notes = [];
  let total = 0;

  for (const msg of slice) {
    const text = String(msg?.mes || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const sentences = text.split(/[。\uff01?\uff1f\n]+/).map((s) => s.trim()).filter(Boolean);
    for (const s of sentences) {
      if (s.length < 8 || s.length > 140) continue;
      if (!APPEARANCE_SIGNAL_RE.test(s)) continue;
      if (total + s.length + 3 > maxChars) break;
      notes.push(s);
      total += s.length + 3;
    }
    if (total >= maxChars) break;
  }

  return notes.length > 0 ? `近期正文外貌与穿着线索：${notes.join('；')}` : '';
}

export async function collectWorldbookAppearanceContext({
  cleanText,
  ctx = getContextSafe(),
  anchors = [],
  recentMessages = [],
  maxTotalChars = 2200,
  fetchImpl = globalThis.fetch,
} = {}) {
  const text = String(cleanText || '').trim();
  if (!text) return '';
  const lowerText = text.toLowerCase();

  const allEntries = [];
  const ch = Array.isArray(ctx?.characters) ? ctx.characters[ctx.characterId] : null;
  if (ch?.data?.character_book?.entries) {
    allEntries.push(...normalizeEntriesList(ch.data.character_book));
  }

  const bookNames = collectActiveWorldbookNames(ctx);
  for (const bookName of bookNames) {
    const entries = await fetchWorldbookEntries(bookName, ctx, fetchImpl);
    allEntries.push(...entries);
  }

  const parts = [];
  const seenLabels = new Set();
  let totalLen = 0;
  const maxWbChars = Math.max(400, Number(maxTotalChars) || 2200);

  for (const entry of allEntries) {
    if (totalLen >= maxWbChars) break;
    if (!isCharacterAppearanceEntry(entry)) continue;
    if (!entryMatchesFloorText(entry, text, lowerText)) continue;

    const rawTitle = String(entry.comment || entry.name || getEntryKeys(entry)[0] || '角色').trim();
    const label = (rawTitle.includes('|') ? rawTitle.split('|')[0] : rawTitle)
      .replace(/\s*(?:\[\d+\/\d+\]|（\d+\/\d+）|\(\d+\/\d+\)|上篇|中篇|下篇)\s*/g, '')
      .trim();
    const normLabel = label.toLowerCase();
    if (seenLabels.has(normLabel)) continue;

    const remaining = maxWbChars - totalLen;
    if (remaining < 60) break;

    const snippet = extractAppearanceSnippetFromEntry(entry, Math.min(540, remaining - label.length - 8));
    if (!snippet) continue;

    seenLabels.add(normLabel);
    const block = `- ${label}: ${snippet}`;
    parts.push(block);
    totalLen += block.length + 1;
  }

  const mentionsSheen = /希恩|(?<![A-Za-z0-9])sheen(?![A-Za-z0-9])/i.test(text);
  if (mentionsSheen && !hasSheenAppearanceConfigured(ctx, anchors)) {
    const sheenLine = `- ${SHEEN_APPEARANCE_BASELINE}`;
    if (totalLen + sheenLine.length + 1 <= maxWbChars) {
      parts.push(sheenLine);
      totalLen += sheenLine.length + 1;
    }
  }

  const remainingForRecent = maxWbChars - totalLen;
  if (remainingForRecent >= 80) {
    const recentNotes = extractRecentAppearanceNotes(recentMessages, Math.min(480, remainingForRecent - 4));
    if (recentNotes) {
      parts.push(`- ${recentNotes}`);
    }
  }

  return parts.join('\n').slice(0, maxWbChars).trim();
}
