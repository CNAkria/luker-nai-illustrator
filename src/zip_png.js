const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const NUMERIC_TAIL_COLON_RE = /(?:(?<=[A-Za-z_])(-?\d+)|(?<=[A-Za-z0-9_])(-\d+)|(?<=\byear[ _])(\d{4}))::/gi;

export function sanitizeNaiWeightColons(text) {
  const raw = String(text ?? '');
  if (!raw || !raw.includes('::')) return raw;
  return raw.replace(NUMERIC_TAIL_COLON_RE, (match) => `${match.slice(0, -2)} ::`);
}

export function isPngBytes(bytes) {
  if (!bytes || bytes.length < 8) return false;
  for (let i = 0; i < 8; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new Error('无效的二进制输入数据');
}

function readUint16LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes, offset) {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readUint32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

async function decompressStream(bytes, format) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前运行环境不支持 DecompressionStream 解压接口');
  }
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  const writePromise = writer.write(bytes).then(() => writer.close());
  const reader = ds.readable.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await writePromise;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return out;
}

function findEocdOffset(bytes) {
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      return i;
    }
  }
  return -1;
}

function parseCentralDirectoryEntries(bytes, eocdOffset) {
  const cdSize = readUint32LE(bytes, eocdOffset + 12);
  const cdOffset = readUint32LE(bytes, eocdOffset + 16);
  const entries = [];
  const decoder = new TextDecoder('utf-8');
  let pos = cdOffset;
  const end = Math.min(bytes.length, cdOffset + cdSize);

  while (pos + 46 <= end) {
    if (readUint32LE(bytes, pos) !== 0x02014b50) break;
    const compressionMethod = readUint16LE(bytes, pos + 10);
    const compressedSize = readUint32LE(bytes, pos + 20);
    const uncompressedSize = readUint32LE(bytes, pos + 24);
    const fileNameLen = readUint16LE(bytes, pos + 28);
    const extraLen = readUint16LE(bytes, pos + 30);
    const commentLen = readUint16LE(bytes, pos + 32);
    const localHeaderOffset = readUint32LE(bytes, pos + 42);
    const fileName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + fileNameLen));

    entries.push({
      fileName,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    pos += 46 + fileNameLen + extraLen + commentLen;
  }
  return entries;
}

function extractCompressedSliceFromLocalHeader(bytes, entry) {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > bytes.length || readUint32LE(bytes, offset) !== 0x04034b50) {
    throw new Error('ZIP 本地文件头损坏');
  }
  const fileNameLen = readUint16LE(bytes, offset + 26);
  const extraLen = readUint16LE(bytes, offset + 28);
  const dataStart = offset + 30 + fileNameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.length) {
    throw new Error('ZIP 条目数据长度越界');
  }
  return bytes.subarray(dataStart, dataEnd);
}

function parseFallbackLocalHeaderEntry(bytes) {
  const decoder = new TextDecoder('utf-8');
  let pos = 0;
  while (pos + 30 <= bytes.length) {
    if (readUint32LE(bytes, pos) !== 0x04034b50) break;
    const compressionMethod = readUint16LE(bytes, pos + 8);
    const compressedSize = readUint32LE(bytes, pos + 18);
    const uncompressedSize = readUint32LE(bytes, pos + 22);
    const fileNameLen = readUint16LE(bytes, pos + 26);
    const extraLen = readUint16LE(bytes, pos + 28);
    const fileName = decoder.decode(bytes.subarray(pos + 30, pos + 30 + fileNameLen));
    const dataStart = pos + 30 + fileNameLen + extraLen;
    if (!fileName.endsWith('/') && compressedSize > 0 && dataStart + compressedSize <= bytes.length) {
      return {
        fileName,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        slice: bytes.subarray(dataStart, dataStart + compressedSize),
      };
    }
    if (compressedSize === 0) break;
    pos = dataStart + compressedSize;
  }
  return null;
}

export async function extractFirstPngFromZipOrRaw(input) {
  const bytes = toUint8Array(input);
  if (isPngBytes(bytes)) {
    return bytes;
  }
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('返回数据既不是有效 PNG 也不是有效 ZIP 归档');
  }

  let compressionMethod = 0;
  let compressedSlice = null;

  const eocdOffset = findEocdOffset(bytes);
  if (eocdOffset >= 0) {
    const entries = parseCentralDirectoryEntries(bytes, eocdOffset);
    const picked =
      entries.find((e) => !e.fileName.endsWith('/') && /\.png$/i.test(e.fileName)) ||
      entries.find((e) => !e.fileName.endsWith('/') && e.compressedSize > 0);
    if (!picked) {
      throw new Error('ZIP 中央目录中未找到有效图片条目');
    }
    compressionMethod = picked.compressionMethod;
    compressedSlice = extractCompressedSliceFromLocalHeader(bytes, picked);
  } else {
    const fallback = parseFallbackLocalHeaderEntry(bytes);
    if (!fallback) {
      throw new Error('ZIP 结构不完整，无法提取图片数据');
    }
    compressionMethod = fallback.compressionMethod;
    compressedSlice = fallback.slice;
  }

  let output;
  if (compressionMethod === 0) {
    output = compressedSlice.slice();
  } else if (compressionMethod === 8) {
    output = await decompressStream(compressedSlice, 'deflate-raw');
  } else {
    throw new Error(`不支持的 ZIP 压缩方式: ${compressionMethod}`);
  }

  if (!isPngBytes(output)) {
    throw new Error('解压后的首条文件不是合法 PNG 图片');
  }
  return output;
}

export function uint8ToBase64(bytes) {
  const arr = toUint8Array(bytes);
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('base64');
  }
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < arr.length; i += chunkSize) {
    const slice = arr.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, slice);
  }
  return btoa(binary);
}

function decodeLatin1(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function findZeroByte(bytes, start) {
  for (let i = start; i < bytes.length; i += 1) {
    if (bytes[i] === 0) return i;
  }
  return -1;
}

export async function readPngTextChunks(input) {
  const bytes = toUint8Array(input);
  if (!isPngBytes(bytes)) {
    throw new Error('所选文件不是有效的 PNG 原图');
  }
  const utf8Decoder = new TextDecoder('utf-8');
  const metadata = {};
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const type = decodeLatin1(bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) break;
    const data = bytes.subarray(dataStart, dataEnd);

    if (type === 'tEXt') {
      const nul = findZeroByte(data, 0);
      if (nul > 0) {
        const key = decodeLatin1(data.subarray(0, nul));
        const valBytes = data.subarray(nul + 1);
        let value = '';
        try {
          value = utf8Decoder.decode(valBytes);
        } catch {
          value = decodeLatin1(valBytes);
        }
        metadata[key] = value;
      }
    } else if (type === 'iTXt') {
      const nul1 = findZeroByte(data, 0);
      if (nul1 > 0 && nul1 + 3 <= data.length) {
        const key = decodeLatin1(data.subarray(0, nul1));
        const compFlag = data[nul1 + 1];
        const compMethod = data[nul1 + 2];
        const nul2 = findZeroByte(data, nul1 + 3);
        const nul3 = nul2 >= 0 ? findZeroByte(data, nul2 + 1) : -1;
        if (nul3 >= 0) {
          const textBytes = data.subarray(nul3 + 1);
          if (compFlag === 1 && compMethod === 0) {
            try {
              const inflated = await decompressStream(textBytes, 'deflate');
              metadata[key] = utf8Decoder.decode(inflated);
            } catch {
              // Ignore corrupted compressed iTXt chunk.
            }
          } else {
            metadata[key] = utf8Decoder.decode(textBytes);
          }
        }
      }
    } else if (type === 'zTXt') {
      const nul = findZeroByte(data, 0);
      if (nul > 0 && nul + 2 <= data.length && data[nul + 1] === 0) {
        const key = decodeLatin1(data.subarray(0, nul));
        try {
          const inflated = await decompressStream(data.subarray(nul + 2), 'deflate');
          metadata[key] = utf8Decoder.decode(inflated);
        } catch {
          // Ignore corrupted zTXt chunk.
        }
      }
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  return metadata;
}

export function splitTopLevelTags(promptStr) {
  const text = String(promptStr || '').trim();
  if (!text) return [];
  const tokens = [];
  let current = '';
  let inWeightBlock = false;

  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === ':' && text[i + 1] === ':') {
      inWeightBlock = !inWeightBlock;
      current += '::';
      i += 1;
      continue;
    }
    if (text[i] === ',' && !inWeightBlock) {
      const trimmed = current.trim();
      if (trimmed) tokens.push(trimmed);
      current = '';
      continue;
    }
    current += text[i];
  }
  const tail = current.trim();
  if (tail) tokens.push(tail);
  return tokens;
}

const STYLE_QUALITY_KEYWORDS = new Set([
  'masterpiece',
  'best quality',
  'highres',
  'absurdres',
  'very aesthetic',
  'amazing quality',
  '8k',
  'detailed',
  'huge_complexity',
  'huge complexity',
  'masterwork',
  'official art',
  'illustration',
  'digital illustration',
  'painterly',
  'brush strokes',
  'cel shading',
  'cel_shading',
  'flat_color',
  'flat color',
  'lineart',
  'no_lineart',
  'no lineart',
  '3d',
  'blender_(medium)',
  'semi-realistic',
  'realistic',
  'photorealistic',
  'glossy skin',
  'realistic_skin_texture',
  'realistic skin texture',
  'pores',
  'depth_of_field',
  'depth of field',
  'high_contrast',
  'high contrast',
  'soft_lighting',
  'soft lighting',
  'perfect_anatomy',
  'perfect anatomy',
  'delicate_facial_features',
  'delicate facial features',
  'beautiful_face',
  'beautiful face',
  'beautiful eyes',
  'rich deep colors',
  'artist collaboration',
  'fur dataset',
  'newest',
  'no text',
  'very_aesthetic',
]);

const SUFFIX_QUALITY_KEYWORDS = new Set([
  'masterpiece',
  'best quality',
  'very aesthetic',
  'amazing quality',
  'highres',
  'absurdres',
  'no text',
  'newest',
  'detailed',
]);

function normalizeTagForMatch(tag) {
  return String(tag || '')
    .toLowerCase()
    .replace(/^[+-]?\d+(?:\.\d+)?::/, '')
    .replace(/::$/, '')
    .replace(/^[{[\]()]+|[{[\]()]+$/g, '')
    .trim();
}

function isYearTag(clean) {
  return /^year\s+20\d{2}$/.test(clean) || /^20\d{2}$/.test(clean);
}

function isStyleOrQualityToken(token) {
  const lower = String(token || '').toLowerCase();
  if (lower.includes('artist:')) return true;
  if (lower.includes('::')) {
    const innerParts = lower
      .replace(/^[+-]?\d+(?:\.\d+)?::/, '')
      .replace(/::$/, '')
      .split(',')
      .map((s) => normalizeTagForMatch(s))
      .filter(Boolean);
    if (innerParts.length > 0 && innerParts.every((p) => p.includes('artist:') || isYearTag(p) || STYLE_QUALITY_KEYWORDS.has(p))) {
      return true;
    }
  }
  const clean = normalizeTagForMatch(token);
  if (!clean) return false;
  if (isYearTag(clean)) return true;
  if (STYLE_QUALITY_KEYWORDS.has(clean)) return true;
  return false;
}

function isSubjectStopToken(token) {
  const clean = normalizeTagForMatch(token);
  return /^(?:\d+(?:girl|girls|boy|boys|other)|solo|multiple girls|couple|man|woman|girl|boy)\b/.test(clean);
}

function detectEngineFromSource(sourceStr) {
  const lower = String(sourceStr || '').toLowerCase();
  if (lower.includes('v4.5') || lower.includes('4.5') || lower.includes('4-5')) {
    return { engine: 'v45', model: 'nai-diffusion-4-5-full' };
  }
  if (lower.includes('v5') || lower.includes('diffusion 5') || lower.includes('5-full')) {
    return { engine: 'v5', model: 'nai-diffusion-5-full' };
  }
  return { engine: 'v45', model: 'nai-diffusion-4-5-full' };
}

export async function extractStyleCardFromNaiPng(arrayBuffer, fileName = '') {
  const chunks = await readPngTextChunks(arrayBuffer);
  if (!chunks.Comment && !chunks.Description) {
    throw new Error('该 PNG 图片不包含 NovelAI 元数据（Comment / Description）');
  }

  let parsed = {};
  if (chunks.Comment) {
    try {
      parsed = JSON.parse(chunks.Comment);
    } catch {
      parsed = { prompt: chunks.Comment };
    }
  }

  const rawPrompt = String(
    parsed.v4_prompt?.caption?.base_caption ||
      parsed.prompt ||
      chunks.Description ||
      ''
  ).trim();

  const negativePrompt = String(
    parsed.v4_negative_prompt?.caption?.base_caption ||
      parsed.uc ||
      'lowres, bad anatomy, bad hands, text, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality, signature, watermark, blurry'
  ).trim();

  const { engine, model } = detectEngineFromSource(chunks.Source || parsed.source || '');

  const tokens = splitTopLevelTags(rawPrompt);
  const prefixTokens = [];
  const suffixTokens = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (isStyleOrQualityToken(token)) {
      const clean = normalizeTagForMatch(token);
      if (i >= Math.floor(tokens.length * 0.65) && SUFFIX_QUALITY_KEYWORDS.has(clean)) {
        suffixTokens.push(token);
      } else {
        prefixTokens.push(token);
      }
    }
  }

  if (prefixTokens.length === 0 && tokens.length > 0) {
    for (const token of tokens.slice(0, 6)) {
      if (isSubjectStopToken(token)) break;
      prefixTokens.push(token);
    }
  }

  const hasNoText = suffixTokens.some((t) => normalizeTagForMatch(t) === 'no text');
  if (!hasNoText) {
    suffixTokens.push('no text');
  }

  const baseTitle = String(fileName || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 26);

  const steps = Math.min(28, Math.max(1, Math.round(Number(parsed.steps || 28))));
  const scale = Number.isFinite(Number(parsed.scale)) ? Number(parsed.scale) : 5.0;
  const cfgRescale = Number.isFinite(Number(parsed.cfg_rescale)) ? Number(parsed.cfg_rescale) : 0.2;
  const sampler = String(parsed.sampler || 'k_euler_ancestral');
  const scheduler = String(parsed.noise_schedule || 'karras');
  const variety = parsed.skip_cfg_above_sigma != null ? true : Boolean(parsed.variety);

  return {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: baseTitle || `原图吸取画风 (${engine === 'v5' ? 'V5' : 'V4.5'})`,
    category: 'custom',
    badge: engine === 'v5' ? '原图 · V5' : '原图 · V4.5',
    engine,
    model,
    pairedFallbackId: 'takaki-v45-gloss',
    description: `提取自 ${fileName || 'NAI 原图'}，已自动保留画师画质骨架`,
    prefixPrompt: sanitizeNaiWeightColons(prefixTokens.join(', ')),
    suffixPrompt: sanitizeNaiWeightColons(suffixTokens.join(', ')),
    negativePrompt: sanitizeNaiWeightColons(negativePrompt),
    rawPrompt,
    params: {
      steps,
      scale,
      cfgRescale,
      sampler,
      scheduler,
      variety,
    },
  };
}
