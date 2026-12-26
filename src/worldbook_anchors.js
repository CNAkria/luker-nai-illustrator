import { getContextSafe } from './config.js';

export const SHEEN_APPEARANCE_BASELINE =
  '希恩: 1boy, tall athletic 19-year-old young man, short black hair, handsome anime bishounen face, lean muscular build, clean-shaven';

const CACHE_TTL_MS = 5 * 60 * 1000;
const worldbookCache = new Map();

const PERSISTENT_TRAIT_RE =
  /身高一米[零一二三四五六七八九十百]+|\d{3}\s*cm|麻花辫|长编发|粗长发辫|黑发辫|编发|发辫|双辫|单辫|侧马尾|双马尾|高马尾|低马尾|马尾|丸子头|盘发|狼尾|短发|长发|卷发|直发|黑发|银发|白发|金发|粉发|红发|蓝发|紫发|棕发|翠色|深肤色|深蜜色|蜜色|小麦色|古铜色|冷白皮|白皙|黑眸|漆黑.{0,6}眼|金瞳|蓝瞳|紫瞳|绿眸|琥珀色|异色瞳|竖瞳|眼镜|细框|黑框|银框|泪痣|雀斑|龙角|猫耳|狐尾|[A-H]罩杯|丰满|修长|高挑|娇小|精瘦|肌肉|冰山|冷感|冷漠|冷冽|高傲|清冷|面无表情|无表情|扑克脸|禁欲|学霸|极道|温柔|羞怯|偏执|傲娇|天然呆/i;

const CURRENT_OUTFIT_RE =
  /身穿|穿着|换上|披着|裹着|衬衫|牛津纺|羊绒衫|高领|卫衣|毛衣|百褶裙|长裙|短裙|西装|制服|校服|乳胶|手套|丁腈手套|假胸|硅胶假乳|浴袍|睡袍|内裤|底裤|胸罩|真空|丝袜|连裤袜|长筒袜|短袜|赤脚|赤足|赤裸|一丝不挂|高跟鞋|短靴|纽扣|领口|袖口/;

const APPEARANCE_SIGNAL_RE =
  /外貌|发色|长发|短发|马尾|双马尾|编发|麻花辫|卷发|直发|银发|白发|黑发|金发|红发|蓝发|紫发|粉发|棕发|瞳色|眼眸|眼瞳|肤色|深肤色|深蜜色|肌肤|身高|身材|体型|胸围|曲线|穿搭|服装|穿着|礼服|长裙|短裙|制服|丝袜|黑丝|白丝|靴|高跟鞋|耳饰|配饰|基本信息|外貌与服装|\b(?:hair|eyes|skin|outfit|dress|body|tall|curvy|breasts|stockings|appearance|braid)\b/i;

const NON_CHARACTER_TITLE_RE =
  /^(?:世界观|规则|地理|地图|城邦|势力总览|历史年表|魔法体系|战力体系|货币|系统规则|导演指令|文风|排版|注意事项|全局设定|时间线|总览)$/i;

const NON_CHARACTER_CONTAINS_RE =
  /(?:规则说明|世界观总览|地理与气候|势力分布|经济与货币|系统提示|文风约束|写作规范|触发词索引)/;

const GENERIC_LATIN_KEY_STOPWORDS = new Set([
  'class',
  'general',
  'student',
  'students',
  'roster',
  'world',
  'kingdom',
  'academy',
  'tokyo',
  'otherworlders',
  'otherworlder',
  'rule',
  'rules',
  'guide',
  'system',
  'setting',
  'settings',
  'overview',
  'history',
  'timeline',
  'magic',
  'currency',
  'empire',
  'city',
  'school',
  'dorm',
  'club',
  'council',
  'guild',
  'church',
  'knight',
  'knights',
  'royal',
  'palace',
  'street',
  'district',
  'island',
  'forest',
  'mountain',
  'ocean',
  'season',
  'chapter',
  'story',
  'prompt',
  'style',
  'character',
  'characters',
  'profile',
  'npc',
]);

const LATIN_PERSON_NAME_RE = /^[A-Z][a-z]{2,22}(?:\s+[A-Z][a-z]{2,22})?$/;

const CJK_NAME_STOPWORDS = new Set([
  '一个', '这个', '那个', '自己', '他们', '她们', '我们', '你们', '什么', '怎么', '没有', '已经',
  '但是', '因为', '所以', '如果', '虽然', '可以', '只是', '还是', '不是', '就是', '然后', '突然',
  '此刻', '此时', '现在', '刚才', '之后', '之前', '里面', '外面', '房间', '卧室', '客厅', '浴室',
  '床单', '镜面', '空气', '呼吸', '目光', '眼神', '声音', '手指', '指尖', '肩膀', '胸口', '腰肢',
]);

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
  return APPEARANCE_SIGNAL_RE.test(content) || PERSISTENT_TRAIT_RE.test(content) || CURRENT_OUTFIT_RE.test(content);
}

function getMatchedKeysForEntry(entry, cleanText, lowerText) {
  const keys = getEntryKeys(entry);
  const matched = [];
  for (const k of keys) {
    if (/^[A-Za-z0-9 _-]+$/.test(k)) {
      if (k.length < 3) continue;
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i');
      if (rx.test(lowerText)) matched.push(k);
    } else if (cleanText.includes(k)) {
      matched.push(k);
    }
  }
  return matched;
}

function entryMatchesFloorText(entry, cleanText, lowerText) {
  return getMatchedKeysForEntry(entry, cleanText, lowerText).length > 0;
}

function splitRosterCharacterBlocks(rawContent) {
  const normalized = `\n${String(rawContent || '').replace(/\r\n?/g, '\n')}`;
  const rawChunks = normalized.split(/\n(?=[-*]\s*\*\*[^*\n]{2,48}\*\*)/);
  const blocks = [];
  for (const chunk of rawChunks) {
    const trimmed = chunk.trim();
    const m = trimmed.match(/^[-*]\s*\*\*([^*\n]{2,48})\*\*/);
    if (!m) continue;
    const firstLine = trimmed.split('\n')[0] || '';
    blocks.push({
      label: m[1].trim(),
      firstLine,
      body: trimmed,
    });
  }
  return blocks;
}

function firstLineMatchesKey(firstLine, key) {
  const line = String(firstLine || '');
  const k = String(key || '').trim();
  if (!line || !k) return false;
  if (/^[A-Za-z0-9 _-]+$/.test(k)) {
    if (k.length < 3) return false;
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i').test(line);
  }
  return line.includes(k);
}

function isLikelyPersonLatinName(candidate) {
  const clean = String(candidate || '').trim();
  if (!LATIN_PERSON_NAME_RE.test(clean)) return false;
  const words = clean.toLowerCase().split(/\s+/);
  if (words.every((w) => GENERIC_LATIN_KEY_STOPWORDS.has(w))) return false;
  if (words.length === 1 && GENERIC_LATIN_KEY_STOPWORDS.has(words[0])) return false;
  return true;
}

function extractLatinNamesFromText(text) {
  const out = [];
  const matches = String(text || '').match(/\b[A-Z][a-z]{2,22}(?:\s+[A-Z][a-z]{2,22})?\b/g) || [];
  for (const m of matches) {
    if (isLikelyPersonLatinName(m)) out.push(m.trim());
  }
  return out;
}

function matchRosterSubBlocks(entry, matchedKeys, cleanText, lowerText) {
  const blocks = splitRosterCharacterBlocks(entry?.content || '');
  if (blocks.length < 3) return null;

  let picked = blocks.filter((b) => matchedKeys.some((k) => firstLineMatchesKey(b.firstLine, k)));

  if (picked.length === 0) {
    picked = blocks.filter((b) => {
      const tokens = b.label
        .split(/[\/|｜(（)）·•—\-:：,\s]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2);
      return tokens.some((tok) => {
        if (/^[A-Za-z0-9 _-]+$/.test(tok)) {
          if (tok.length < 3) return false;
          const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i').test(lowerText);
        }
        return cleanText.includes(tok);
      });
    });
  }

  return picked;
}

export function extractAppearanceSnippetFromEntry(entry, maxChars = 520) {
  const raw = String(entry?.content || '').trim();
  if (!raw) return '';

  const sections = raw.split(/(?=^#{2,4}\s+|^【[^】]+】)/gm).filter((s) => s.trim());
  const picked = [];

  for (const sec of sections) {
    const firstLine = sec.split('\n')[0] || '';
    if (
      /外貌|服装|外貌与服装|形象|服饰|体态|特征|基本信息|性格|气质|反差|日常|appearance|outfit|look|personality/i.test(
        firstLine
      )
    ) {
      picked.push(sec.trim());
    }
  }

  let body = picked.join('\n');
  if (!body) {
    const matchingLines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length > 0 &&
          (APPEARANCE_SIGNAL_RE.test(l) || PERSISTENT_TRAIT_RE.test(l) || CURRENT_OUTFIT_RE.test(l))
      );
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

async function loadAllActiveEntries(ctx = getContextSafe(), fetchImpl = globalThis.fetch) {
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
  return allEntries;
}

export async function collectWorldbookNamesakes({
  cleanText,
  ctx = getContextSafe(),
  fetchImpl = globalThis.fetch,
} = {}) {
  const text = String(cleanText || '').trim();
  if (!text) return [];
  const lowerText = text.toLowerCase();
  const allEntries = await loadAllActiveEntries(ctx, fetchImpl);
  const namesakes = new Set();

  if (/希恩|(?<![A-Za-z0-9])sheen(?![A-Za-z0-9])/i.test(text)) {
    namesakes.add('Sheen');
  }

  for (const entry of allEntries) {
    if (!isCharacterAppearanceEntry(entry)) continue;
    const matchedKeys = getMatchedKeysForEntry(entry, text, lowerText);
    if (matchedKeys.length === 0) continue;

    for (const latin of extractLatinNamesFromText(entry.comment || entry.name || '')) {
      namesakes.add(latin);
    }

    const rawKeys = Array.isArray(entry?.key)
      ? entry.key
      : Array.isArray(entry?.keys)
        ? entry.keys
        : [];
    for (const k of rawKeys) {
      const s = String(k || '').trim();
      if (isLikelyPersonLatinName(s)) {
        namesakes.add(s);
      }
    }

    const rosterBlocks = matchRosterSubBlocks(entry, matchedKeys, text, lowerText);
    if (Array.isArray(rosterBlocks)) {
      for (const b of rosterBlocks) {
        for (const latin of extractLatinNamesFromText(b.firstLine)) {
          namesakes.add(latin);
        }
      }
    }
  }

  return Array.from(namesakes);
}

function stripRawMessageMarkup(rawMes) {
  return String(rawMes || '')
    .replace(/<(think|thinking|thought|talk)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/^[\s\S]*<\/(?:think|thinking|thought)\s*>/i, ' ')
    .replace(/<sigea_[\w-]+[^>]*>[\s\S]*?<\/sigea_[\w-]+>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function extractActiveCharacterNamesForMemory(cleanText, ctx, knownNames = []) {
  const text = String(cleanText || '');
  const lowerText = text.toLowerCase();
  const candidates = new Set();

  const pushIfMentioned = (raw) => {
    const s = String(raw || '').trim();
    if (s.length < 2 || s.length > 24 || CJK_NAME_STOPWORDS.has(s)) return;
    if (/^[A-Za-z0-9 _-]+$/.test(s)) {
      if (s.length < 3 || !isLikelyPersonLatinName(s)) return;
      const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i').test(lowerText)) {
        candidates.add(s);
      }
    } else if (text.includes(s)) {
      candidates.add(s);
    }
  };

  for (const kn of Array.isArray(knownNames) ? knownNames : []) {
    pushIfMentioned(kn);
  }

  const ch = Array.isArray(ctx?.characters) ? ctx.characters[ctx.characterId] : null;
  pushIfMentioned(ch?.name);
  pushIfMentioned(ctx?.name2);
  pushIfMentioned(ctx?.name1);

  // Extract high-frequency CJK names appearing before subject/action particles in current floor
  const freq = new Map();
  const subjectRe = /([\u4e00-\u9fff]{2,4})(?=[的说问道看笑低抬站坐走靠轻冷眉眼手身唇脸语微抬起])/g;
  let m;
  while ((m = subjectRe.exec(text)) !== null) {
    const token = m[1];
    if (CJK_NAME_STOPWORDS.has(token)) continue;
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  const sortedFreq = Array.from(freq.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  for (const [name] of sortedFreq) {
    candidates.add(name);
  }

  for (const latin of extractLatinNamesFromText(text)) {
    candidates.add(latin);
  }

  return Array.from(candidates).slice(0, 12);
}

export function collectChatVisualMemory({
  ctx = getContextSafe(),
  targetMesId = null,
  cleanText = '',
  paragraphs = [],
  recentMessages = [],
  knownNames = [],
} = {}) {
  const text = String(cleanText || '').trim();
  const normalizedParagraphs =
    Array.isArray(paragraphs) && paragraphs.length > 0
      ? paragraphs
      : text
          .split(/\n+/)
          .map((t, i) => ({ index: i + 1, text: t.trim() }))
          .filter((p) => p.text.length > 0);

  const sections = [];

  // 1. Cross-floor persistent anatomy / hair / skin / temperament memory
  let historyMsgs = [];
  if (Array.isArray(ctx?.chat) && ctx.chat.length > 1) {
    const idxNum = Number(targetMesId);
    const endIdx =
      targetMesId !== null && targetMesId !== undefined && Number.isInteger(idxNum) && idxNum > 0
        ? Math.min(ctx.chat.length, idxNum)
        : ctx.chat.length;
    historyMsgs = ctx.chat
      .slice(1, endIdx)
      .filter((m) => m && !m.is_user && !m.is_system && m.mes)
      .slice(-24);
  }
  if (historyMsgs.length === 0 && Array.isArray(recentMessages) && recentMessages.length > 0) {
    historyMsgs = recentMessages
      .filter((m) => m && !m.is_user && !m.is_system && m.mes)
      .slice(-24);
  }

  const activeNames = extractActiveCharacterNamesForMemory(text, ctx, knownNames);
  if (historyMsgs.length > 0 && activeNames.length > 0) {
    const perChar = new Map();
    for (const name of activeNames) perChar.set(name, []);

    for (const msg of historyMsgs) {
      const stripped = stripRawMessageMarkup(msg.mes);
      if (!stripped) continue;
      const sentences = stripped
        .split(/[。\uff01!\?\uff1f\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 6);
      for (const rawSent of sentences) {
        if (!PERSISTENT_TRAIT_RE.test(rawSent)) continue;
        const sent = rawSent.length <= 160 ? rawSent : `${rawSent.slice(0, 159).trimEnd()}…`;
        for (const name of activeNames) {
          const list = perChar.get(name);
          if (!list || list.length >= 3) continue;
          const hasName = /^[A-Za-z0-9 _-]+$/.test(name)
            ? new RegExp(`(?<![A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`, 'i').test(
                sent
              )
            : sent.includes(name);
          if (!hasName) continue;
          if (!list.includes(sent)) {
            list.push(sent);
          }
        }
      }
    }

    const persistentLines = [];
    for (const [name, sents] of perChar.entries()) {
      for (const s of sents) {
        persistentLines.push(`- ${name}: ${s}`);
      }
    }
    if (persistentLines.length > 0) {
      sections.push(
        [
          '【跨楼层角色常驻骨相/发型/肤色/气质线索（严禁沿用旧楼层已换下的服装）】',
          ...persistentLines,
        ].join('\n')
      );
    }
  }

  // 2. Current-floor outfit & appearance verbatim snapshot (highest priority)
  const currentLines = [];
  for (const p of normalizedParagraphs) {
    if (currentLines.length >= 10) break;
    const pText = String(p?.text || '').trim();
    if (!pText) continue;
    if (CURRENT_OUTFIT_RE.test(pText) || PERSISTENT_TRAIT_RE.test(pText)) {
      const clipped = pText.length <= 240 ? pText : `${pText.slice(0, 239).trimEnd()}…`;
      currentLines.push(`- [P${p.index || currentLines.length + 1}] ${clipped}`);
    }
  }
  if (currentLines.length > 0) {
    sections.push(
      ['【本楼当前时刻服装与外貌原文快照（最高优先级）】', ...currentLines].join('\n')
    );
  }

  return sections.join('\n\n').trim();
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

  const allEntries = await loadAllActiveEntries(ctx, fetchImpl);

  const parts = [];
  const seenLabels = new Set();
  let totalLen = 0;
  const maxWbChars = Math.max(400, Number(maxTotalChars) || 2200);

  for (const entry of allEntries) {
    if (totalLen >= maxWbChars) break;
    if (!isCharacterAppearanceEntry(entry)) continue;
    const matchedKeys = getMatchedKeysForEntry(entry, text, lowerText);
    if (matchedKeys.length === 0) continue;

    const rosterBlocks = matchRosterSubBlocks(entry, matchedKeys, text, lowerText);
    if (Array.isArray(rosterBlocks)) {
      for (const sub of rosterBlocks) {
        if (totalLen >= maxWbChars) break;
        const charLabel = sub.label;
        const normSub = charLabel.toLowerCase();
        if (seenLabels.has(normSub)) continue;

        const remaining = maxWbChars - totalLen;
        if (remaining < 60) break;

        const maxSubLen = Math.min(560, remaining - charLabel.length - 8);
        const compact = sub.body
          .replace(/\n{2,}/g, '\n')
          .replace(/[ \t]+/g, ' ')
          .trim();
        const sliced =
          compact.length <= maxSubLen
            ? compact
            : `${compact.slice(0, Math.max(80, maxSubLen - 1)).trimEnd()}…`;
        if (!sliced) continue;

        seenLabels.add(normSub);
        const block = `- ${charLabel}: ${sliced}`;
        parts.push(block);
        totalLen += block.length + 1;
      }
      continue;
    }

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
