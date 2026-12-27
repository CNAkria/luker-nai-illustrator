import {
  DIRECTOR_PRESETS,
  STYLE_CATEGORIES,
  getActiveStyle,
  getAllStyles,
  getCharacterAnchors,
  getContextSafe,
  getCurrentCharacterKey,
  getCurrentCharacterName,
  getSettings,
  resolveStylePreviewUrl,
  setCharacterAnchors,
  updateSettings,
} from './config.js';
import { STYLE_IDS_WITH_TRIALS } from './data/agy_trials_catalog.js';
import { extractCharacterAnchorsViaLlm, fetchAvailableLlmModels } from './director.js';
import { openFloatingViewer } from './floating_viewer.js';
import { refreshActiveProgressBars, syncAllVisibleFloors } from './floor_renderer.js';
import { fetchNaiQuota, getCachedQuota, sanitizeNaiWeightColons } from './nai_client.js';
import { extractStyleCardFromNaiPng } from './zip_png.js';

let overlayEl = null;
let editorOverlayEl = null;
let activeTab = 'control';
let activeStyleCategory = 'all';
let editingCustomStyle = null;
let cachedLlmModels = [];
let galleryOpener = null;

// Built-in external string vault (1837 offline strings) — strictly lazy-loaded on click.
const EXT_VAULT_PAGE_SIZE = 30;
const EXT_VAULT_DEFAULT_SOURCES = [
  { id: 'all', label: '全部串库' },
  { id: 'qtc_comm', label: 'QTC共创广场' },
  { id: 'vault', label: 'PromptVault' },
  { id: 'mengshen', label: '梦神R18' },
  { id: 'qtc_pack45', label: 'QTC4.5精选' },
  { id: 'qtc_pack5', label: 'QTC5.0精选' },
  { id: 'qtc_enter', label: 'QTC法典' },
  { id: 'qtc_comp', label: '构图光影' },
];
let extVaultViewOpen = false;
let extVaultData = null;
let extVaultLoading = false;
let extVaultError = '';
let extVaultQuery = '';
let extVaultEngine = 'all';
let extVaultSource = 'all';
let extVaultPage = 1;
let extVaultSearchIndex = null;

export function getExternalVaultStateForTest() {
  return {
    loaded: Boolean(extVaultData),
    loading: extVaultLoading,
    viewOpen: extVaultViewOpen,
    total: extVaultData?.items?.length || 0,
    query: extVaultQuery,
    engine: extVaultEngine,
    source: extVaultSource,
    page: extVaultPage,
  };
}

export function resetExternalVaultCacheForTest() {
  extVaultViewOpen = false;
  extVaultData = null;
  extVaultLoading = false;
  extVaultError = '';
  extVaultQuery = '';
  extVaultEngine = 'all';
  extVaultSource = 'all';
  extVaultPage = 1;
  extVaultSearchIndex = null;
}

export async function loadExternalStringVault(fetchImpl = globalThis.fetch) {
  if (extVaultData) return extVaultData;
  const url = new URL('./data/external_string_vault.json', import.meta.url);
  const res = await fetchImpl(url);
  if (!res || !res.ok) {
    throw new Error(`读取离线串站库失败 (HTTP ${res?.status ?? 'ERR'})`);
  }
  const data = await res.json();
  if (!data || !Array.isArray(data.items)) {
    throw new Error('离线串站库数据格式无效');
  }
  extVaultData = data;
  extVaultSearchIndex = new WeakMap();
  return extVaultData;
}

function getExtItemSearchText(item) {
  if (extVaultSearchIndex?.has(item)) return extVaultSearchIndex.get(item);
  const text = [item.title, item.prefix, item.note, item.author, item.srcLabel]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();
  extVaultSearchIndex?.set(item, text);
  return text;
}

export function filterExternalVaultItems(data, { query = '', engine = 'all', source = 'all' } = {}) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const terms = String(query || '')
    .trim()
    .toLowerCase()
    .split(/[\s,，]+/)
    .filter(Boolean);
  return items.filter((item) => {
    if (engine !== 'all' && item.engine !== engine) return false;
    if (source !== 'all' && item.src !== source) return false;
    if (terms.length > 0) {
      const hay = getExtItemSearchText(item);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

export function buildStyleCardFromExternalItem(item, vaultData) {
  const engine = item?.engine === 'v5' ? 'v5' : 'v45';
  const model = engine === 'v5' ? 'nai-diffusion-5-full' : 'nai-diffusion-4-5-full';
  const ucTable = Array.isArray(vaultData?.ucTable) ? vaultData.ucTable : [];
  const rawUc = ucTable[item?.ucIdx] || ucTable[0] || '';
  const cleanTitle = String(item?.title || '外接串画风').replace(/[！!]+/g, '').trim() || '外接串画风';
  const cleanAuthor = String(item?.author || '').replace(/[！!]+/g, '').trim();
  const cleanNote = String(item?.note || '').replace(/[！!]+/g, '').trim();
  const srcLabel = String(item?.srcLabel || '外接串库').replace(/[！!]+/g, '').trim();
  const descParts = [`[${srcLabel}]`];
  if (cleanAuthor) descParts.push(`作者: ${cleanAuthor}`);
  if (cleanNote) descParts.push(cleanNote);
  if (descParts.length === 1) descParts.push('导入自内置离线外接串站库');

  return {
    id: `ext_${String(item?.id || Date.now()).replace(/[^A-Za-z0-9_-]+/g, '_')}`,
    name: cleanTitle,
    category: 'custom',
    badge: `${srcLabel} · ${engine === 'v5' ? 'V5' : 'V4.5'}`,
    engine,
    model,
    pairedFallbackId: 'takaki-v45-gloss',
    description: descParts.join(' · '),
    prefixPrompt: sanitizeNaiWeightColons(String(item?.prefix || '').trim()),
    suffixPrompt: 'very aesthetic, masterpiece, no text',
    negativePrompt: sanitizeNaiWeightColons(String(rawUc).trim()),
    params: {
      steps: 28,
      scale: engine === 'v5' ? 5.5 : 6.0,
      cfgRescale: engine === 'v5' ? 0.18 : 0.25,
      sampler: 'k_euler_ancestral',
      scheduler: 'karras',
      variety: false,
    },
  };
}

export function setGalleryOpener(fn) {
  galleryOpener = typeof fn === 'function' ? fn : null;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function showToast(message, type = 'info', durationMs = 2800) {
  if (typeof document === 'undefined') return;
  let root = document.getElementById('lni-toast-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'lni-toast-root';
    root.setAttribute('data-lni-ignore', '1');
    document.body.appendChild(root);
  }
  if (type === 'info') {
    root.querySelectorAll('.lni-toast').forEach((old) => {
      if (old.classList?.contains('is-info')) old.remove();
    });
  }
  const el = document.createElement('div');
  el.className = `lni-toast is-${type}`;
  el.textContent = String(message || '').replace(/[！!]+/g, '');
  root.appendChild(el);
  setTimeout(() => el.remove(), durationMs);
}

function formatQuotaBadgeText(quota) {
  if (!quota || !quota.ok) return '点击测电';
  if (quota.source === 'fairQuota') {
    const v5Part =
      quota.v5AvailablePct != null && Number.isFinite(quota.v5AvailablePct)
        ? `V5 ${quota.v5AvailablePct.toFixed(1)}%`
        : 'V5 --';
    return `${v5Part} · ${Math.round(quota.anlas || 0)} 点`;
  }
  return `Tier ${quota.tier ?? 0} · ${Math.round(quota.anlas || 0)} 点`;
}

function getQuotaPillClass(quota, settings) {
  if (!quota || !quota.ok) return 'lni-quota-pill';
  if (quota.v5AvailablePct != null && quota.v5AvailablePct < Number(settings.v5MinReservePercent || 1.5)) {
    return 'lni-quota-pill is-warn';
  }
  return 'lni-quota-pill is-ok';
}

export function refreshSummaryCard() {
  if (typeof document === 'undefined') return;
  const bar = document.getElementById('lni-settings-drawer');
  if (!bar) return;
  const settings = getSettings();
  const style = getActiveStyle(settings);

  const quickEl = bar.querySelector('[data-lni-sum="quick"]');
  if (quickEl) {
    const stateLabel = settings.enabled ? '已开启' : '已暂停';
    const engineLabel = style.engine === 'v5' ? 'V5' : 'V4.5';
    quickEl.textContent = `${stateLabel} · ${engineLabel}`;
    quickEl.classList.toggle('is-paused', !settings.enabled);
  }
}

export function mountWandMenuEntry() {
  if (typeof document === 'undefined') return;
  const menu = document.getElementById('extensionsMenu');
  if (!menu || document.getElementById('lni-wand-menu-item')) return;

  const item = document.createElement('div');
  item.id = 'lni-wand-menu-item';
  item.className = 'list-group-item flex-container flexGap5 interactable';
  item.setAttribute('role', 'button');
  item.setAttribute('tabindex', '0');
  item.innerHTML = '<i class="fa-solid fa-palette"></i><span>🎨 CN的文生图插件</span>';
  item.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openWorkbenchDrawer();
  });
  menu.appendChild(item);
}

export function mountExtensionSettingsSummary() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('lni-settings-drawer')) {
    refreshSummaryCard();
    return;
  }
  const host =
    document.getElementById('extensions_settings2') ||
    document.getElementById('extensions_settings');
  if (!host) return;

  const bar = document.createElement('div');
  bar.id = 'lni-settings-drawer';
  bar.className = 'lni-ext-quick-bar';
  bar.setAttribute('role', 'button');
  bar.setAttribute('tabindex', '0');
  bar.setAttribute('data-lni-ignore', '1');
  bar.innerHTML = `
    <div class="lni-ext-quick-left">
      <b>🎨 CN的文生图插件</b>
    </div>
    <div class="lni-ext-quick-right">
      <span class="lni-ext-quick-pill" data-lni-sum="quick">已开启 · V5</span>
      <i class="fa-solid fa-sliders lni-ext-quick-icon" aria-hidden="true"></i>
    </div>
  `;

  bar.addEventListener(
    'click',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      openWorkbenchDrawer();
    },
    true
  );
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      openWorkbenchDrawer();
    }
  });

  host.appendChild(bar);
  refreshSummaryCard();
}

function renderControlTab(settings) {
  const switchRow = (key, title, sub, checked) => `
    <div class="lni-switch-row">
      <div class="lni-switch-label">
        <strong>${escapeHtml(title)}</strong>
        <span>${escapeHtml(sub)}</span>
      </div>
      <label class="lni-toggle">
        <input type="checkbox" data-lni-toggle="${key}" ${checked ? 'checked' : ''} />
        <span class="lni-toggle-track"></span>
      </label>
    </div>
  `;

  const segGroup = (key, currentVal, options, cols) => `
    <div class="lni-seg-group cols-${cols}">
      ${options
        .map(
          (opt) =>
            `<button type="button" class="lni-seg-btn ${String(currentVal) === String(opt.value) ? 'is-active' : ''}" data-lni-seg="${key}" data-value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</button>`
        )
        .join('')}
    </div>
  `;

  return `
    <div class="lni-card">
      <div class="lni-card-title"><span>核心开关</span></div>
      ${switchRow('enabled', '启用灵绘生图', '开启后每条 AI 消息第二排工具栏显示画板按钮', settings.enabled)}
      ${switchRow('autoTrigger', '新回复自动触发', '仅对最新收到的 AI 回复生图，切换历史聊天绝不批量刷老楼层', settings.autoTrigger)}
      ${switchRow('rescueInlineImages', '接管开场白与内嵌图放大', '点击角色卡开场白或正文内嵌插图时弹出无框双指缩放旋转层', settings.rescueInlineImages)}
      ${switchRow('zeroAnlasLock', '0 点数物理熔断锁', '硬锁像素 ≤ 1048576、步数 ≤ 28、单张且关闭高耗参考槽', settings.zeroAnlasLock)}
      ${switchRow('stripNamesakes', '自动剥除同名防串脸', '生成前从英文标签中剥离易撞名角色专名，仅凭外貌标签还原', settings.stripNamesakes)}
    </div>

    <div class="lni-card">
      <div class="lni-card-title"><span>每楼分阶段张数与排版</span></div>
      <div class="lni-field">
        <label>每楼生图张数（2 至 4 张按时间轴多阶段切分）</label>
        ${segGroup(
          'imagesPerFloor',
          settings.imagesPerFloor,
          [
            { value: '1', label: '1 张核心' },
            { value: '2', label: '2 张递进' },
            { value: '3', label: '3 张三幕' },
            { value: '4', label: '4 张四幕' },
          ],
          4
        )}
      </div>
      <div class="lni-field">
        <label>正文穿插排版模式</label>
        ${segGroup(
          'layoutMode',
          settings.layoutMode,
          [
            { value: 'interleaved', label: '按阶段穿插段落下方' },
            { value: 'bottom', label: '楼层底部画廊' },
          ],
          2
        )}
      </div>
      <div class="lni-field">
        <label>插图卡片初始形态</label>
        ${segGroup(
          'cardDisplayMode',
          settings.cardDisplayMode,
          [
            { value: 'expanded', label: '直接展开' },
            { value: 'blur', label: '毛玻璃遮罩' },
            { value: 'collapsed', label: '折叠胶囊' },
          ],
          3
        )}
      </div>
      <div class="lni-field">
        <label>安全免点数画幅方向</label>
        ${segGroup(
          'orientationMode',
          settings.orientationMode,
          [
            { value: 'auto', label: '导演自动' },
            { value: 'portrait', label: '竖图' },
            { value: 'landscape', label: '横图' },
            { value: 'square', label: '方图' },
          ],
          4
        )}
      </div>
      <div class="lni-field">
        <label>插图面板毛玻璃布局</label>
        ${segGroup(
          'cardGlassStyle',
          settings.cardGlassStyle,
          [
            { value: 'frost_a', label: '磨砂 A 清透' },
            { value: 'frost_b', label: '磨砂 B 冰晶' },
            { value: 'frost_c', label: '磨砂 C 分离' },
          ],
          3
        )}
      </div>
      <div class="lni-field">
        <label>生图进度横条位置</label>
        ${segGroup(
          'progressBarMode',
          settings.progressBarMode,
          [
            { value: 'floor_bottom', label: '楼内底部满宽' },
            { value: 'top_popup', label: '酒馆顶部弹出' },
            { value: 'none', label: '不显示' },
          ],
          3
        )}
      </div>
      ${switchRow(
        'showCardEngineToggle',
        '卡片显示「切换模型」按钮',
        '默认关闭；开启后可在单张图右下角直接切 V4.5 / V5 重画',
        settings.showCardEngineToggle
      )}
      ${switchRow(
        'showCardPromptEdit',
        '卡片显示「改词重画」按钮',
        '默认关闭；开启后可在单张图右下角微调提示词重画',
        settings.showCardPromptEdit
      )}
    </div>

    <div class="lni-card">
      <div class="lni-card-title"><span>V5 周常电量与引擎策略</span></div>
      ${segGroup(
        'enginePolicy',
        settings.enginePolicy,
        [
          { value: 'auto_fallback', label: '低电切 V4.5' },
          { value: 'v5_only', label: '仅 V5 熔断' },
          { value: 'v45_only', label: '仅 V4.5 免电' },
        ],
        3
      )}
      <div class="lni-field">
        <label>V5 周常电量保护线（低于该百分比自动切配对 V4.5 或暂停）</label>
        <input class="lni-input" type="number" step="0.1" min="0.2" max="40" data-lni-num="v5MinReservePercent" value="${escapeHtml(settings.v5MinReservePercent)}" />
      </div>
    </div>

    <div class="lni-card">
      <div class="lni-card-title"><span>分镜组装与角色理解增强</span></div>
      <div class="lni-field">
        <label>提示词组装骨架</label>
        ${segGroup(
          'promptAssemblyMode',
          settings.promptAssemblyMode || 'v4_multi_char',
          [
            { value: 'v4_multi_char', label: 'V4 多角色分区' },
            { value: 'agy_five_slot', label: 'AGY 五段加权' },
            { value: 'classic', label: '经典直拼' },
          ],
          3
        )}
      </div>
      ${switchRow(
        'enhanceCharacterAndPurify',
        '世界书外貌补全与写实污染清洗',
        '开启后自动从激活世界书检索出场角色外貌，并拦截导演混入的 photorealistic / 1man 等画风污染词',
        settings.enhanceCharacterAndPurify === true
      )}
    </div>

    <div class="lni-card">
      <div class="lni-card-title"><span>分镜导演模型预设</span></div>
      <div class="lni-preset-grid">
        ${DIRECTOR_PRESETS.map(
          (p) => `
          <button type="button" class="lni-preset-card ${settings.activeDirectorPreset === p.id ? 'is-active' : ''}" data-lni-preset="${escapeHtml(p.id)}">
            <div class="lni-preset-top">
              <span>${escapeHtml(p.label)}</span>
              <span class="lni-mini-badge">${escapeHtml(p.badge)}</span>
            </div>
            <div class="lni-preset-desc">${escapeHtml(p.desc)}</div>
          </button>`
        ).join('')}
      </div>
    </div>
  `;
}

function renderCustomStyleEditorForm(draft) {
  return `
    <div class="lni-card" id="lni-custom-style-form">
      <div class="lni-card-title">
        <span>${draft.isNew ? '保存自定义画风卡' : '编辑自定义画风卡'}</span>
        <button type="button" class="lni-cat-pill" id="lni-cancel-style-edit">取消</button>
      </div>
      <div class="lni-field">
        <label>画风名称</label>
        <input class="lni-input" id="lni-cs-name" value="${escapeHtml(draft.name)}" placeholder="输入画风卡名称" />
      </div>
      <div class="lni-field">
        <label>目标引擎</label>
        <select class="lni-select" id="lni-cs-engine">
          <option value="v5" ${draft.engine === 'v5' ? 'selected' : ''}>V5 (nai-diffusion-5-full)</option>
          <option value="v45" ${draft.engine !== 'v5' ? 'selected' : ''}>V4.5 (nai-diffusion-4-5-full)</option>
        </select>
      </div>
      <div class="lni-field">
        <label>画风前缀串（画师、年代、材质、光影词）</label>
        <textarea class="lni-textarea" id="lni-cs-prefix" placeholder="例如 artist:xxx, year 2025, very aesthetic">${escapeHtml(draft.prefixPrompt)}</textarea>
      </div>
      <div class="lni-field">
        <label>画风后缀串（画质收尾与 no text）</label>
        <input class="lni-input" id="lni-cs-suffix" value="${escapeHtml(draft.suffixPrompt)}" placeholder="masterpiece, best quality, no text" />
      </div>
      <div class="lni-field">
        <label>负面提示词 (UC)</label>
        <textarea class="lni-textarea" id="lni-cs-uc">${escapeHtml(draft.negativePrompt)}</textarea>
      </div>
      <div class="lni-btn-row">
        <button type="button" class="lni-btn lni-btn-primary" id="lni-save-custom-style">保存并启用此画风</button>
      </div>
    </div>
  `;
}

function createPngPreviewDataUrl(arrayBuffer) {
  if (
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
      const blob = new Blob([arrayBuffer], { type: 'image/png' });
      objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const natW = img.naturalWidth || 0;
          const natH = img.naturalHeight || 0;
          if (!natW || !natH) {
            resolve('');
            return;
          }
          const scale = Math.min(1, 240 / natW, 352 / natH);
          const targetW = Math.max(1, Math.round(natW * scale));
          const targetH = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx2d = canvas.getContext?.('2d');
          if (!ctx2d) {
            resolve('');
            return;
          }
          ctx2d.drawImage(img, 0, 0, targetW, targetH);
          let dataUrl = '';
          try {
            dataUrl = canvas.toDataURL('image/webp', 0.78);
          } catch {
            dataUrl = '';
          }
          if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          }
          resolve(dataUrl.startsWith('data:image/') ? dataUrl : '');
        } catch {
          resolve('');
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

function renderExtVaultResultsHtml(activeStyleId = '') {
  if (extVaultLoading) {
    return `
      <div class="lni-ext-state-box">
        <div class="lni-ext-skeleton-row"></div>
        <div class="lni-ext-skeleton-row is-short"></div>
        <div class="lni-ext-state-title">正在读取离线串站库...</div>
        <div class="lni-ext-state-sub">仅首次展开按需加载本地缓存，不占用插件启动内存</div>
      </div>
    `;
  }
  if (extVaultError) {
    return `
      <div class="lni-ext-state-box is-error">
        <i class="fa-solid fa-triangle-exclamation lni-ext-state-icon"></i>
        <div class="lni-ext-state-title">离线串站库读取异常</div>
        <div class="lni-ext-state-sub">${escapeHtml(extVaultError)}</div>
        <button type="button" class="lni-btn lni-btn-primary lni-ext-retry-btn" id="lni-ext-retry-btn">
          <i class="fa-solid fa-rotate-right"></i>
          <span>重新加载</span>
        </button>
      </div>
    `;
  }
  if (!extVaultData) {
    return `
      <div class="lni-ext-state-box">
        <div class="lni-ext-state-title">正在准备离线串站库...</div>
      </div>
    `;
  }

  const matched = filterExternalVaultItems(extVaultData, {
    query: extVaultQuery,
    engine: extVaultEngine,
    source: extVaultSource,
  });
  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / EXT_VAULT_PAGE_SIZE));
  if (extVaultPage > totalPages) extVaultPage = totalPages;
  if (extVaultPage < 1) extVaultPage = 1;

  if (total === 0) {
    return `
      <div class="lni-ext-state-box">
        <i class="fa-solid fa-magnifying-glass lni-ext-state-icon"></i>
        <div class="lni-ext-state-title">未匹配到相关画风串，可尝试搜索英文画师名或切换来源分类</div>
        <button type="button" class="lni-btn lni-ext-reset-btn" id="lni-ext-reset-filter-btn">
          <i class="fa-solid fa-filter-circle-xmark"></i>
          <span>重置筛选条件</span>
        </button>
      </div>
    `;
  }

  const start = (extVaultPage - 1) * EXT_VAULT_PAGE_SIZE;
  const slice = matched.slice(start, start + EXT_VAULT_PAGE_SIZE);

  return `
    <div class="lni-ext-list">
      ${slice
        .map((item) => {
          const isV5 = item.engine === 'v5';
          const extStyleId = `ext_${String(item.id || '').replace(/[^A-Za-z0-9_-]+/g, '_')}`;
          const isCurrentActive = Boolean(activeStyleId && activeStyleId === extStyleId);
          const cleanTitle = String(item.title || '未命名画风串').replace(/[！!]+/g, '');
          const cleanNote = String(item.note || '').replace(/[！!]+/g, '').trim();
          const cleanAuthor = String(item.author || '').replace(/[！!]+/g, '').trim();
          const previewRaw = String(item.prefix || '').replace(/\s+/g, ' ').trim();
          const previewText = previewRaw.length > 120 ? `${previewRaw.slice(0, 120)}...` : previewRaw;
          return `
          <div class="lni-ext-card ${isCurrentActive ? 'is-active' : ''}" data-ext-id="${escapeHtml(item.id)}">
            <div class="lni-ext-card-top">
              <div class="lni-ext-card-title-block">
                <div class="lni-ext-card-title">${escapeHtml(cleanTitle)}</div>
                <div class="lni-ext-card-badges">
                  <span class="lni-engine-badge ${isV5 ? 'is-v5' : 'is-v45'}">${isV5 ? 'V5' : 'V4.5'}</span>
                  <span class="lni-ext-src-tag">${escapeHtml(item.srcLabel || '外接串')}</span>
                  ${item.nsfw ? '<span class="lni-ext-nsfw-tag">R18</span>' : ''}
                  ${cleanAuthor ? `<span class="lni-ext-author">${escapeHtml(cleanAuthor)}</span>` : ''}
                </div>
              </div>
            </div>
            ${cleanNote ? `<div class="lni-ext-card-note">${escapeHtml(cleanNote)}</div>` : ''}
            <div class="lni-ext-card-preview">${escapeHtml(previewText)}</div>
            <div class="lni-ext-card-actions">
              <button type="button" class="lni-ext-act-btn is-secondary" data-lni-ext-edit="${escapeHtml(item.id)}">
                <i class="fa-solid fa-pen"></i>
                <span>编辑后存</span>
              </button>
              <button type="button" class="lni-ext-act-btn is-primary" data-lni-ext-apply="${escapeHtml(item.id)}">
                <i class="fa-solid ${isCurrentActive ? 'fa-check' : 'fa-bolt'}"></i>
                <span>${isCurrentActive ? '已启用' : '一键启用'}</span>
              </button>
            </div>
          </div>`;
        })
        .join('')}
    </div>
    <div class="lni-ext-pager">
      <button type="button" class="lni-ext-pager-btn" data-lni-ext-page="prev" ${extVaultPage <= 1 ? 'disabled' : ''}>
        <i class="fa-solid fa-chevron-left"></i>
        <span>上一页</span>
      </button>
      <span class="lni-ext-pager-info">第 ${extVaultPage} / ${totalPages} 页 · 共 ${total} 条</span>
      <button type="button" class="lni-ext-pager-btn" data-lni-ext-page="next" ${extVaultPage >= totalPages ? 'disabled' : ''}>
        <span>下一页</span>
        <i class="fa-solid fa-chevron-right"></i>
      </button>
    </div>
  `;
}

function getExtVaultCountLabel() {
  if (extVaultLoading) return '读取中...';
  if (!extVaultData) return '1837 套';
  const matched = filterExternalVaultItems(extVaultData, {
    query: extVaultQuery,
    engine: extVaultEngine,
    source: extVaultSource,
  });
  return `${matched.length} / ${extVaultData.total || extVaultData.items.length} 套`;
}

function renderExternalVaultView(settings) {
  const sources = Array.isArray(extVaultData?.sources) && extVaultData.sources.length > 0
    ? extVaultData.sources
    : EXT_VAULT_DEFAULT_SOURCES;

  return `
    <div class="lni-ext-top-nav">
      <button type="button" class="lni-ext-back-btn" id="lni-close-ext-vault-btn">
        <i class="fa-solid fa-arrow-left"></i>
        <span>返回已存画风列表</span>
      </button>
      <span class="lni-mini-badge" id="lni-ext-count-badge">${escapeHtml(getExtVaultCountLabel())}</span>
    </div>

    <div class="lni-ext-sticky-bar">
      <div class="lni-ext-search-wrap">
        <i class="fa-solid fa-magnifying-glass lni-ext-search-icon" aria-hidden="true"></i>
        <input
          type="text"
          class="lni-input lni-ext-search-input"
          id="lni-ext-search-input"
          value="${escapeHtml(extVaultQuery)}"
          placeholder="搜索标题、artist:画师、标签或备注 (如 terasu / 水彩 / 厚涂)"
          autocomplete="off"
        />
        <button type="button" class="lni-ext-clear-btn" id="lni-ext-search-clear" ${extVaultQuery ? '' : 'hidden'} aria-label="清空搜索">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="lni-ext-engine-row">
        <button type="button" class="lni-ext-eng-pill ${extVaultEngine === 'all' ? 'is-active' : ''}" data-lni-ext-engine="all">全部引擎</button>
        <button type="button" class="lni-ext-eng-pill ${extVaultEngine === 'v45' ? 'is-active' : ''}" data-lni-ext-engine="v45">V4.5</button>
        <button type="button" class="lni-ext-eng-pill ${extVaultEngine === 'v5' ? 'is-active' : ''}" data-lni-ext-engine="v5">V5</button>
      </div>

      <div class="lni-ext-source-strip" role="tablist" aria-label="串站来源筛选">
        ${sources
          .map(
            (src) =>
              `<button type="button" class="lni-ext-src-pill ${extVaultSource === src.id ? 'is-active' : ''}" data-lni-ext-source="${escapeHtml(src.id)}">${escapeHtml(src.label)}</button>`
          )
          .join('')}
      </div>
    </div>

    <div id="lni-ext-results-region">
      ${renderExtVaultResultsHtml(settings?.activeStyleId || '')}
    </div>
  `;
}

export function formatStyleBadgeForDisplay(badge, engine = '') {
  const raw = String(badge || '').trim();
  if (!raw) return '';
  const engineRe =
    engine === 'v5'
      ? /(?<![A-Za-z0-9])V5(?![A-Za-z0-9.])/gi
      : engine === 'v45'
        ? /(?<![A-Za-z0-9])V4\.5(?![A-Za-z0-9.])/gi
        : /(?<![A-Za-z0-9])V(?:4\.5|5)(?![A-Za-z0-9.])/gi;
  const parts = raw
    .split(/\s*·\s*/)
    .map((seg) => seg.replace(engineRe, '').replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean);
  return parts.join(' · ');
}

function renderStylesTab(settings) {
  if (extVaultViewOpen) {
    return renderExternalVaultView(settings);
  }

  const allStyles = getAllStyles(settings);
  const filtered = allStyles.filter((s) =>
    activeStyleCategory === 'all' ? true : s.category === activeStyleCategory
  );

  return `
    <div class="lni-card">
      <div class="lni-card-title"><span>画风导入与新建</span></div>
      <div class="lni-btn-row lni-style-entry-row">
        <button type="button" class="lni-btn lni-btn-primary" id="lni-import-png-btn">
          <i class="fa-solid fa-file-import"></i>
          <span>从 NAI 原图吸取</span>
        </button>
        <button type="button" class="lni-btn" id="lni-new-style-btn">
          <i class="fa-solid fa-plus"></i>
          <span>新建画风卡</span>
        </button>
        <button type="button" class="lni-btn lni-btn-accent-soft lni-btn-full" id="lni-open-ext-vault-btn">
          <i class="fa-solid fa-book-bookmark"></i>
          <span>内置外接串站库 (1837)</span>
        </button>
        <input type="file" id="lni-png-file-input" accept="image/png" hidden />
      </div>
      <div class="lni-card-hint">支持读取手机相册中的 NovelAI 原图 PNG 元数据，或按需浏览 1837 套离线外接成品画风串。</div>
    </div>

    ${editingCustomStyle ? renderCustomStyleEditorForm(editingCustomStyle) : ''}

    <div class="lni-cat-pills">
      ${STYLE_CATEGORIES.map(
        (c) =>
          `<button type="button" class="lni-cat-pill ${activeStyleCategory === c.id ? 'is-active' : ''}" data-lni-cat="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>`
      ).join('')}
    </div>

    <div class="lni-style-list">
      ${
        filtered.length === 0
          ? '<div class="lni-card"><div class="lni-card-hint">当前分类暂无画风卡，可点击上方从 NAI 原图一键吸取。</div></div>'
          : filtered
              .map((s) => {
                const isActive = settings.activeStyleId === s.id;
                const isCustom = s.category === 'custom';
                const previewUrl = resolveStylePreviewUrl(s);
                const hasTrials = STYLE_IDS_WITH_TRIALS.has(s.id);
                const displayBadge = formatStyleBadgeForDisplay(s.badge, s.engine);
                return `
                <div class="lni-style-item ${isActive ? 'is-active' : ''}" data-lni-select-style="${escapeHtml(s.id)}">
                  <div class="lni-style-thumb-wrap"${previewUrl ? ` data-lni-preview-style="${escapeHtml(s.id)}"` : ''}>
                    ${
                      previewUrl
                        ? `<img class="lni-style-thumb-img" src="${escapeHtml(previewUrl)}" alt="${escapeHtml(s.name)}参考图" loading="lazy" decoding="async" />
                           <button type="button" class="lni-style-zoom-btn" data-lni-preview-style="${escapeHtml(s.id)}" title="放大查看画风参考图" aria-label="放大查看画风参考图">
                             <i class="fa-solid fa-magnifying-glass-plus"></i>
                           </button>`
                        : `<div class="lni-style-thumb-empty">
                             <i class="fa-regular fa-image"></i>
                             <span>无参考图</span>
                           </div>`
                    }
                  </div>
                  <div class="lni-style-main">
                    <div class="lni-style-head">
                      <span class="lni-style-name">${escapeHtml(s.name)}</span>
                      <div class="lni-style-meta">
                        <span class="lni-engine-badge ${s.engine === 'v5' ? 'is-v5' : 'is-v45'}">${s.engine === 'v5' ? 'V5' : 'V4.5'}</span>
                        ${displayBadge ? `<span class="lni-mini-badge">${escapeHtml(displayBadge)}</span>` : ''}
                        ${
                          isCustom
                            ? `<button type="button" class="lni-pager-btn" data-lni-edit-style="${escapeHtml(s.id)}" title="编辑"><i class="fa-solid fa-pen"></i></button>
                               <button type="button" class="lni-pager-btn" data-lni-del-style="${escapeHtml(s.id)}" title="删除"><i class="fa-solid fa-trash"></i></button>`
                            : ''
                        }
                      </div>
                    </div>
                    <div class="lni-style-desc">${escapeHtml(s.description || '')}</div>
                    <div class="lni-style-foot">
                      <div class="lni-style-tags">${escapeHtml((s.prefixPrompt || '').slice(0, 110))}</div>
                      ${
                        hasTrials
                          ? `<button type="button" class="lni-style-trials-btn" data-lni-style-trials="${escapeHtml(s.id)}" data-lni-style-name="${escapeHtml(s.name)}" title="查看该画风试跑实拍图" aria-label="查看该画风试跑图">
                               <i class="fa-regular fa-images"></i>
                               <span>试跑图</span>
                             </button>`
                          : ''
                      }
                    </div>
                  </div>
                </div>`;
              })
              .join('')
      }
    </div>
  `;
}

function renderEndpointsTab(settings) {
  const ctx = getContextSafe();
  const charName = getCurrentCharacterName(ctx);
  const charKey = getCurrentCharacterKey(ctx);
  const anchors = getCharacterAnchors(settings, charKey);

  return `
    <div class="lni-card">
      <div class="lni-card-title">
        <span>当前角色外貌锚点 · ${escapeHtml(charName)}</span>
      </div>
      <div class="lni-card-hint">填写英文 Danbooru 外貌词以固定人物发色、瞳色与身材；填入英文别名后将在发往 NAI 前自动剥除，避免与 Danbooru 异作品同名角色串脸。</div>
      <div class="lni-btn-row">
        <button type="button" class="lni-btn lni-btn-primary" id="lni-extract-anchors-btn">
          <i class="fa-solid fa-wand-magic-sparkles"></i>
          <span>一键从角色卡提炼</span>
        </button>
        <button type="button" class="lni-btn" id="lni-add-anchor-btn">
          <i class="fa-solid fa-plus"></i>
          <span>手动新增</span>
        </button>
      </div>
      <div id="lni-anchors-list" class="lni-style-list">
        ${
          anchors.length === 0
            ? '<div class="lni-card-hint">尚未保存角色锚点。未配置时将自动读取当前角色卡描述作为参考。</div>'
            : anchors
                .map(
                  (a, idx) => `
              <div class="lni-anchor-item" data-anchor-idx="${idx}">
                <div class="lni-anchor-row">
                  <input class="lni-input" data-anchor-field="name" value="${escapeHtml(a.name)}" placeholder="角色名" />
                  <input class="lni-input" data-anchor-field="aliases" value="${escapeHtml((a.aliases || []).join(', '))}" placeholder="防串脸别名 (如 Beatrice)" />
                  <button type="button" class="lni-shot-action-btn" data-anchor-del="${idx}" title="删除"><i class="fa-solid fa-trash"></i></button>
                </div>
                <textarea class="lni-textarea" data-anchor-field="tags" placeholder="纯英文外貌锚点标签，例如 1girl, silver hair, red eyes, long hair">${escapeHtml(a.tags)}</textarea>
              </div>`
                )
                .join('')
        }
      </div>
    </div>

    <div class="lni-card">
      <div class="lni-card-title"><span>分镜导演 LLM 接口</span></div>
      <div class="lni-seg-group cols-2">
        <button type="button" class="lni-seg-btn ${settings.llmMode === 'direct' ? 'is-active' : ''}" data-lni-seg="llmMode" data-value="direct">独立直连 OpenAI 接口</button>
        <button type="button" class="lni-seg-btn ${settings.llmMode === 'tavern' ? 'is-active' : ''}" data-lni-seg="llmMode" data-value="tavern">复用酒馆当前主接口</button>
      </div>
      ${
        settings.llmMode === 'direct'
          ? `
        <div class="lni-field">
          <label>LLM 接口地址 (Base URL)</label>
          <input class="lni-input" data-lni-input="llmBaseUrl" value="${escapeHtml(settings.llmBaseUrl)}" placeholder="https://your-llm-endpoint.example/v1" autocomplete="off" />
        </div>
        <div class="lni-field">
          <label>LLM API Key</label>
          <div class="lni-input-wrap">
            <input class="lni-input" type="password" data-lni-input="llmApiKey" value="${escapeHtml(settings.llmApiKey)}" placeholder="sk-..." autocomplete="off" />
            <button type="button" class="lni-eye-btn" data-lni-eye="llmApiKey" aria-label="显示或隐藏密钥"><i class="fa-solid fa-eye"></i></button>
          </div>
        </div>
        <div class="lni-field">
          <label>思考推理强度 (reasoning_effort)</label>
          <select class="lni-select" data-lni-select="llmReasoningEffort">
            <option value="max" ${settings.llmReasoningEffort === 'max' ? 'selected' : ''}>max</option>
            <option value="xhigh" ${settings.llmReasoningEffort === 'xhigh' ? 'selected' : ''}>xhigh (默认推荐)</option>
            <option value="high" ${settings.llmReasoningEffort === 'high' ? 'selected' : ''}>high</option>
            <option value="medium" ${settings.llmReasoningEffort === 'medium' ? 'selected' : ''}>medium</option>
            <option value="low" ${settings.llmReasoningEffort === 'low' ? 'selected' : ''}>low</option>
            <option value="none" ${settings.llmReasoningEffort === 'none' ? 'selected' : ''}>关闭 (不发送该字段)</option>
          </select>
        </div>
        <div class="lni-field">
          <label>自定义模型 ID（选择「自定义模型」预设时生效）</label>
          <input class="lni-input" list="lni-llm-models-list" data-lni-input="llmCustomModel" value="${escapeHtml(settings.llmCustomModel)}" placeholder="手动填写或点击下方拉取模型列表" />
          <datalist id="lni-llm-models-list">
            ${cachedLlmModels.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('')}
          </datalist>
        </div>
        <div class="lni-btn-row">
          <button type="button" class="lni-btn" id="lni-fetch-models-btn">
            <i class="fa-solid fa-list"></i>
            <span>拉取可用模型列表</span>
          </button>
        </div>
      `
          : '<div class="lni-card-hint">当前已设置为直接复用酒馆后端已连接的聊天补全接口，无需重复填写 LLM Key。</div>'
      }
    </div>

    <div class="lni-card">
      <div class="lni-card-title"><span>NovelAI 生图接口与电量探测</span></div>
      <div class="lni-field">
        <label>NAI 接口地址 (官方或网关地址)</label>
        <input class="lni-input" data-lni-input="naiBaseUrl" value="${escapeHtml(settings.naiBaseUrl)}" placeholder="https://api.novelai.net" autocomplete="off" />
      </div>
      <div class="lni-field">
        <label>NAI API Key（支持官方 pst- 密钥与成员网关密钥）</label>
        <div class="lni-input-wrap">
          <input class="lni-input" type="password" data-lni-input="naiApiKey" value="${escapeHtml(settings.naiApiKey)}" placeholder="pst-..." autocomplete="off" />
          <button type="button" class="lni-eye-btn" data-lni-eye="naiApiKey" aria-label="显示或隐藏密钥"><i class="fa-solid fa-eye"></i></button>
        </div>
      </div>
      <div class="lni-btn-row">
        <button type="button" class="lni-btn lni-btn-primary" id="lni-probe-quota-btn">
          <i class="fa-solid fa-bolt"></i>
          <span>检测配额与 V5 周常电量</span>
        </button>
      </div>
    </div>
  `;
}

export function syncWorkbenchFullscreenState(settings = getSettings()) {
  if (!overlayEl) return;
  const isFs = Boolean(settings?.workbenchFullscreen);
  overlayEl.classList.toggle('is-fullscreen', isFs);
  const sheet = overlayEl.querySelector('.lni-bottom-sheet');
  if (sheet) {
    sheet.classList.toggle('is-fullscreen', isFs);
  }
  const fsBtn = overlayEl.querySelector('#lni-sheet-fullscreen-btn');
  if (fsBtn) {
    fsBtn.classList.toggle('is-active', isFs);
    fsBtn.setAttribute('aria-pressed', isFs ? 'true' : 'false');
    fsBtn.title = isFs ? '退出全屏高度' : '撑满全屏高度';
    fsBtn.innerHTML = `<i class="fa-solid ${isFs ? 'fa-compress' : 'fa-expand'}"></i>`;
  }
}

function updateWorkbenchHeader(settings = getSettings()) {
  if (!overlayEl) return;
  const activeStyle = getActiveStyle(settings);
  const quota = getCachedQuota();

  const subEl = overlayEl.querySelector('#lni-sheet-sub-text');
  if (subEl) {
    subEl.textContent = `${activeStyle.name} · 每楼 ${settings.imagesPerFloor} 张`;
  }

  const quotaPill = overlayEl.querySelector('#lni-header-quota-pill');
  if (quotaPill) {
    quotaPill.className = getQuotaPillClass(quota, settings);
    const labelSpan = quotaPill.querySelector('span');
    if (labelSpan) labelSpan.textContent = formatQuotaBadgeText(quota);
  }

  syncWorkbenchFullscreenState(settings);

  overlayEl.querySelectorAll('.lni-tabs [data-lni-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-lni-tab') === activeTab);
  });
}

function bindBodyEvents(bodyEl) {
  if (!bodyEl) return;

  bodyEl.querySelectorAll('[data-lni-toggle]').forEach((el) => {
    el.addEventListener('change', () => {
      const key = el.getAttribute('data-lni-toggle');
      const next = updateSettings({ [key]: el.checked });
      updateWorkbenchHeader(next);
      refreshSummaryCard();
      syncAllVisibleFloors({ forceRemount: true });
      refreshActiveProgressBars();
    });
  });

  bodyEl.querySelectorAll('[data-lni-seg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-lni-seg');
      const rawVal = btn.getAttribute('data-value');
      const val = key === 'imagesPerFloor' ? Number(rawVal) : rawVal;
      const next = updateSettings({ [key]: val });
      if (key === 'llmMode') {
        renderWorkbenchContent({ resetScroll: false });
      } else {
        bodyEl.querySelectorAll(`[data-lni-seg="${key}"]`).forEach((peer) => {
          peer.classList.toggle('is-active', peer.getAttribute('data-value') === rawVal);
        });
        updateWorkbenchHeader(next);
      }
      refreshSummaryCard();
      syncAllVisibleFloors({ forceRemount: true });
      refreshActiveProgressBars();
    });
  });

  bodyEl.querySelectorAll('[data-lni-num]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.getAttribute('data-lni-num');
      updateSettings({ [key]: Number(input.value) });
    });
  });

  bodyEl.querySelectorAll('[data-lni-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-lni-preset');
      const preset = DIRECTOR_PRESETS.find((p) => p.id === id);
      const next = updateSettings({
        activeDirectorPreset: id,
        llmReasoningEffort: preset?.reasoningEffort || 'high',
      });
      bodyEl.querySelectorAll('[data-lni-preset]').forEach((peer) => {
        peer.classList.toggle('is-active', peer.getAttribute('data-lni-preset') === id);
      });
      const effortSelect = bodyEl.querySelector('[data-lni-select="llmReasoningEffort"]');
      if (effortSelect) {
        effortSelect.value = next.llmReasoningEffort;
      }
      refreshSummaryCard();
      showToast(`已切换分镜导演：${preset?.label || id}`, 'ok');
    });
  });

  bodyEl.querySelectorAll('[data-lni-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeStyleCategory = btn.getAttribute('data-lni-cat');
      renderWorkbenchContent({ resetScroll: false });
    });
  });

  bodyEl.querySelectorAll('[data-lni-preview-style]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = el.getAttribute('data-lni-preview-style');
      const found = getAllStyles(getSettings()).find((s) => s.id === id);
      if (!found) return;
      const previewUrl = resolveStylePreviewUrl(found);
      if (previewUrl) {
        openFloatingViewer(previewUrl, `${found.name} · 画风参考图`);
      }
    });
  });

  bodyEl.querySelectorAll('[data-lni-style-trials]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const styleId = btn.getAttribute('data-lni-style-trials');
      const styleLabel = btn.getAttribute('data-lni-style-name') || '';
      if (!styleId) return;
      closeWorkbenchDrawer();
      galleryOpener?.({ source: 'agy', styleId, styleLabel });
    });
  });

  bodyEl.querySelectorAll('[data-lni-select-style]').forEach((item) => {
    item.addEventListener('click', (e) => {
      if (
        e.target.closest(
          '[data-lni-edit-style], [data-lni-del-style], [data-lni-preview-style], [data-lni-style-trials]'
        )
      ) {
        return;
      }
      const id = item.getAttribute('data-lni-select-style');
      const updated = updateSettings({ activeStyleId: id });
      const chosen = getActiveStyle(updated);
      bodyEl.querySelectorAll('[data-lni-select-style]').forEach((peer) => {
        peer.classList.toggle('is-active', peer.getAttribute('data-lni-select-style') === id);
      });
      updateWorkbenchHeader(updated);
      refreshSummaryCard();
      showToast(`已启用画风：${chosen.name}`, 'ok');
    });
  });

  bodyEl.querySelectorAll('[data-lni-edit-style]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-lni-edit-style');
      const settings = getSettings();
      const found = (settings.customStyles || []).find((s) => s.id === id);
      if (found) {
        editingCustomStyle = { ...found, isNew: false };
        renderWorkbenchContent({ resetScroll: false });
      }
    });
  });

  bodyEl.querySelectorAll('[data-lni-del-style]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-lni-del-style');
      const settings = getSettings();
      const nextCustom = (settings.customStyles || []).filter((s) => s.id !== id);
      const nextActive = settings.activeStyleId === id ? 'takaki-v5-porcelain' : settings.activeStyleId;
      updateSettings({ customStyles: nextCustom, activeStyleId: nextActive });
      renderWorkbenchContent({ resetScroll: false });
      refreshSummaryCard();
      showToast('已移除该自定义画风卡', 'info');
    });
  });

  bodyEl.querySelector('#lni-import-png-btn')?.addEventListener('click', () => {
    bodyEl.querySelector('#lni-png-file-input')?.click();
  });

  const triggerLazyLoadVault = async () => {
    if (extVaultData || extVaultLoading) return;
    extVaultLoading = true;
    extVaultError = '';
    renderWorkbenchContent({ resetScroll: false });
    try {
      await loadExternalStringVault();
    } catch (err) {
      extVaultError = err?.message || '无法读取离线串站库文件';
    } finally {
      extVaultLoading = false;
      if (extVaultViewOpen && activeTab === 'styles') {
        renderWorkbenchContent({ resetScroll: false });
      }
    }
  };

  bodyEl.querySelector('#lni-open-ext-vault-btn')?.addEventListener('click', () => {
    extVaultViewOpen = true;
    extVaultPage = 1;
    renderWorkbenchContent({ resetScroll: true });
    if (!extVaultData && !extVaultLoading) {
      void triggerLazyLoadVault();
    }
  });

  bodyEl.querySelector('#lni-close-ext-vault-btn')?.addEventListener('click', () => {
    extVaultViewOpen = false;
    renderWorkbenchContent({ resetScroll: true });
  });

  const bindExtVaultResultEvents = (regionEl) => {
    if (!regionEl) return;

    regionEl.querySelector('#lni-ext-retry-btn')?.addEventListener('click', () => {
      extVaultError = '';
      void triggerLazyLoadVault();
    });

    regionEl.querySelector('#lni-ext-reset-filter-btn')?.addEventListener('click', () => {
      extVaultQuery = '';
      extVaultEngine = 'all';
      extVaultSource = 'all';
      extVaultPage = 1;
      renderWorkbenchContent({ resetScroll: true });
    });

    regionEl.querySelectorAll('[data-lni-ext-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.getAttribute('data-lni-ext-page');
        extVaultPage += dir === 'prev' ? -1 : 1;
        if (extVaultPage < 1) extVaultPage = 1;
        patchExtVaultResultsDom(bodyEl, { scrollTop: true });
      });
    });

    regionEl.querySelectorAll('[data-lni-ext-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-lni-ext-apply');
        const item = extVaultData?.items?.find((x) => x.id === id);
        if (!item) return;
        const card = buildStyleCardFromExternalItem(item, extVaultData);
        const settings = getSettings();
        const list = [...(settings.customStyles || [])];
        const existIdx = list.findIndex((s) => s.id === card.id);
        if (existIdx >= 0) {
          list[existIdx] = card;
        } else {
          list.unshift(card);
        }
        const updated = updateSettings({ customStyles: list, activeStyleId: card.id });
        updateWorkbenchHeader(updated);
        refreshSummaryCard();
        patchExtVaultResultsDom(bodyEl, { scrollTop: false });
        showToast(`已导入并启用画风：${card.name}`, 'ok');
      });
    });

    regionEl.querySelectorAll('[data-lni-ext-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-lni-ext-edit');
        const item = extVaultData?.items?.find((x) => x.id === id);
        if (!item) return;
        const draft = buildStyleCardFromExternalItem(item, extVaultData);
        editingCustomStyle = { ...draft, isNew: true };
        extVaultViewOpen = false;
        activeStyleCategory = 'custom';
        renderWorkbenchContent({ resetScroll: true });
      });
    });
  };

  const patchExtVaultResultsDom = (hostBody, { scrollTop = false } = {}) => {
    const regionEl = hostBody.querySelector('#lni-ext-results-region');
    if (!regionEl) return;
    regionEl.innerHTML = renderExtVaultResultsHtml(getSettings().activeStyleId || '');
    bindExtVaultResultEvents(regionEl);
    const badge = hostBody.querySelector('#lni-ext-count-badge');
    if (badge) badge.textContent = getExtVaultCountLabel();
    const clearBtn = hostBody.querySelector('#lni-ext-search-clear');
    if (clearBtn) clearBtn.hidden = !extVaultQuery;
    if (scrollTop) hostBody.scrollTop = 0;
  };

  const extResultsRegion = bodyEl.querySelector('#lni-ext-results-region');
  if (extResultsRegion) {
    bindExtVaultResultEvents(extResultsRegion);
  }

  bodyEl.querySelector('#lni-ext-search-input')?.addEventListener('input', (e) => {
    extVaultQuery = String(e.target?.value || '');
    extVaultPage = 1;
    patchExtVaultResultsDom(bodyEl, { scrollTop: false });
  });

  bodyEl.querySelector('#lni-ext-search-clear')?.addEventListener('click', () => {
    extVaultQuery = '';
    extVaultPage = 1;
    const input = bodyEl.querySelector('#lni-ext-search-input');
    if (input) {
      input.value = '';
      input.focus?.();
    }
    patchExtVaultResultsDom(bodyEl, { scrollTop: false });
  });

  bodyEl.querySelectorAll('[data-lni-ext-engine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      extVaultEngine = btn.getAttribute('data-lni-ext-engine') || 'all';
      extVaultPage = 1;
      bodyEl.querySelectorAll('[data-lni-ext-engine]').forEach((peer) => {
        peer.classList.toggle('is-active', peer.getAttribute('data-lni-ext-engine') === extVaultEngine);
      });
      patchExtVaultResultsDom(bodyEl, { scrollTop: true });
    });
  });

  bodyEl.querySelectorAll('[data-lni-ext-source]').forEach((btn) => {
    btn.addEventListener('click', () => {
      extVaultSource = btn.getAttribute('data-lni-ext-source') || 'all';
      extVaultPage = 1;
      bodyEl.querySelectorAll('[data-lni-ext-source]').forEach((peer) => {
        peer.classList.toggle('is-active', peer.getAttribute('data-lni-ext-source') === extVaultSource);
      });
      patchExtVaultResultsDom(bodyEl, { scrollTop: true });
    });
  });

  bodyEl.querySelector('#lni-png-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const card = await extractStyleCardFromNaiPng(buf, file.name);
      const previewDataUrl = await createPngPreviewDataUrl(buf);
      if (previewDataUrl) {
        card.previewDataUrl = previewDataUrl;
      }
      editingCustomStyle = { ...card, isNew: true };
      activeStyleCategory = 'custom';
      renderWorkbenchContent({ resetScroll: false });
      showToast('已从 NAI 原图吸取画风骨架，确认后保存即可启用', 'ok');
    } catch (err) {
      showToast(err?.message || '无法解析所选 PNG 原图元数据', 'error');
    } finally {
      e.target.value = '';
    }
  });

  bodyEl.querySelector('#lni-new-style-btn')?.addEventListener('click', () => {
    editingCustomStyle = {
      isNew: true,
      id: `custom_${Date.now()}`,
      name: '我的自定义画风',
      category: 'custom',
      badge: '自定义',
      engine: 'v45',
      model: 'nai-diffusion-4-5-full',
      pairedFallbackId: 'takaki-v45-gloss',
      description: '手动编写的自定义画风串',
      prefixPrompt: '',
      suffixPrompt: 'masterpiece, best quality, very aesthetic, no text',
      negativePrompt:
        'lowres, bad anatomy, bad hands, text, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality, signature, watermark, blurry',
      params: { steps: 28, scale: 5.0, cfgRescale: 0.2, sampler: 'k_euler_ancestral', scheduler: 'karras', variety: true },
    };
    renderWorkbenchContent({ resetScroll: false });
  });

  bodyEl.querySelector('#lni-cancel-style-edit')?.addEventListener('click', () => {
    editingCustomStyle = null;
    renderWorkbenchContent({ resetScroll: false });
  });

  bodyEl.querySelector('#lni-save-custom-style')?.addEventListener('click', () => {
    if (!editingCustomStyle) return;
    const name = bodyEl.querySelector('#lni-cs-name')?.value?.trim() || '自定义画风';
    const engine = bodyEl.querySelector('#lni-cs-engine')?.value === 'v5' ? 'v5' : 'v45';
    const prefixPrompt = bodyEl.querySelector('#lni-cs-prefix')?.value?.trim() || '';
    const suffixPrompt = bodyEl.querySelector('#lni-cs-suffix')?.value?.trim() || 'no text';
    const negativePrompt = bodyEl.querySelector('#lni-cs-uc')?.value?.trim() || '';

    const finalized = {
      ...editingCustomStyle,
      name,
      engine,
      model: engine === 'v5' ? 'nai-diffusion-5-full' : 'nai-diffusion-4-5-full',
      badge: engine === 'v5' ? '自定义 · V5' : '自定义 · V4.5',
      prefixPrompt: sanitizeNaiWeightColons(prefixPrompt),
      suffixPrompt: sanitizeNaiWeightColons(suffixPrompt),
      negativePrompt: sanitizeNaiWeightColons(negativePrompt),
    };
    delete finalized.isNew;

    const settings = getSettings();
    const list = [...(settings.customStyles || [])];
    const existIdx = list.findIndex((s) => s.id === finalized.id);
    if (existIdx >= 0) {
      list[existIdx] = finalized;
    } else {
      list.unshift(finalized);
    }

    updateSettings({ customStyles: list, activeStyleId: finalized.id });
    editingCustomStyle = null;
    renderWorkbenchContent({ resetScroll: false });
    refreshSummaryCard();
    showToast(`已保存并启用画风：${finalized.name}`, 'ok');
  });

  bodyEl.querySelectorAll('[data-lni-input]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.getAttribute('data-lni-input');
      updateSettings({ [key]: input.value.trim() });
    });
  });

  bodyEl.querySelectorAll('[data-lni-select]').forEach((select) => {
    select.addEventListener('change', () => {
      const key = select.getAttribute('data-lni-select');
      updateSettings({ [key]: select.value });
    });
  });

  bodyEl.querySelectorAll('[data-lni-eye]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-lni-eye');
      const input = bodyEl.querySelector(`[data-lni-input="${key}"]`);
      if (!input) return;
      const isPwd = input.type === 'password';
      input.type = isPwd ? 'text' : 'password';
      btn.innerHTML = `<i class="fa-solid ${isPwd ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
    });
  });

  bodyEl.querySelector('#lni-probe-quota-btn')?.addEventListener('click', async () => {
    await triggerQuotaProbe();
  });

  bodyEl.querySelector('#lni-fetch-models-btn')?.addEventListener('click', async () => {
    const settings = getSettings();
    try {
      const list = await fetchAvailableLlmModels(settings.llmBaseUrl, settings.llmApiKey);
      cachedLlmModels = list;
      renderWorkbenchContent({ resetScroll: false });
      showToast(`已拉取 ${list.length} 个可用模型，可在输入框下拉选择`, 'ok');
    } catch (err) {
      showToast(err?.message || '拉取模型列表失败', 'error');
    }
  });

  bodyEl.querySelector('#lni-extract-anchors-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const settings = getSettings();
      const ctx = getContextSafe();
      const extracted = await extractCharacterAnchorsViaLlm({ settings, ctx });
      setCharacterAnchors(getCurrentCharacterKey(ctx), extracted, settings);
      renderWorkbenchContent({ resetScroll: false });
      showToast(`已提炼并保存 ${extracted.length} 条角色外貌锚点`, 'ok');
    } catch (err) {
      showToast(err?.message || '角色外貌提炼失败', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  bodyEl.querySelector('#lni-add-anchor-btn')?.addEventListener('click', () => {
    const ctx = getContextSafe();
    const charKey = getCurrentCharacterKey(ctx);
    const settings = getSettings();
    const list = getCharacterAnchors(settings, charKey);
    list.push({ name: getCurrentCharacterName(ctx), aliases: [], tags: '', stripNames: true });
    setCharacterAnchors(charKey, list, settings);
    renderWorkbenchContent({ resetScroll: false });
  });

  const persistAnchorsFromDom = () => {
    const ctx = getContextSafe();
    const charKey = getCurrentCharacterKey(ctx);
    const items = [];
    bodyEl.querySelectorAll('#lni-anchors-list .lni-anchor-item').forEach((row) => {
      const name = row.querySelector('[data-anchor-field="name"]')?.value?.trim() || '';
      const aliases = row.querySelector('[data-anchor-field="aliases"]')?.value?.trim() || '';
      const tags = row.querySelector('[data-anchor-field="tags"]')?.value?.trim() || '';
      if (name || tags) {
        items.push({ name, aliases, tags, stripNames: true });
      }
    });
    setCharacterAnchors(charKey, items, getSettings());
  };

  bodyEl.querySelectorAll('#lni-anchors-list [data-anchor-field]').forEach((el) => {
    el.addEventListener('change', persistAnchorsFromDom);
  });

  bodyEl.querySelectorAll('[data-anchor-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-anchor-del'));
      const ctx = getContextSafe();
      const charKey = getCurrentCharacterKey(ctx);
      const settings = getSettings();
      const list = getCharacterAnchors(settings, charKey).filter((_, i) => i !== idx);
      setCharacterAnchors(charKey, list, settings);
      renderWorkbenchContent({ resetScroll: false });
    });
  });
}

async function triggerQuotaProbe() {
  const settings = getSettings();
  try {
    const quota = await fetchNaiQuota(settings.naiBaseUrl, settings.naiApiKey);
    updateWorkbenchHeader(settings);
    refreshSummaryCard();
    showToast(`配额检测成功：${formatQuotaBadgeText(quota)}`, 'ok');
  } catch (err) {
    showToast(err?.message || 'NAI 配额检测失败', 'error');
  }
}

function ensureWorkbenchShell() {
  if (overlayEl && document.body.contains(overlayEl)) return overlayEl;

  overlayEl = document.createElement('div');
  overlayEl.id = 'lni-sheet-overlay';
  overlayEl.setAttribute('data-lni-ignore', '1');
  overlayEl.hidden = true;
  overlayEl.innerHTML = `
    <div class="lni-bottom-sheet">
      <div class="lni-sheet-handle"></div>
      <div class="lni-sheet-header">
        <div class="lni-sheet-title-wrap">
          <div class="lni-sheet-title">
            <i class="fa-solid fa-palette"></i>
            <span>CN的文生图插件</span>
          </div>
          <div class="lni-sheet-sub" id="lni-sheet-sub-text"></div>
        </div>
        <div class="lni-header-right">
          <button type="button" id="lni-header-gallery-btn" class="lni-header-pill-btn" aria-label="打开生图图库">
            <i class="fa-solid fa-images"></i>
            <span>图库</span>
          </button>
          <button type="button" id="lni-header-quota-pill" class="lni-quota-pill">
            <i class="fa-solid fa-bolt"></i>
            <span>点击测电</span>
          </button>
          <button type="button" id="lni-sheet-fullscreen-btn" class="lni-icon-btn" aria-label="切换全屏高度" title="撑满全屏高度">
            <i class="fa-solid fa-expand"></i>
          </button>
          <button type="button" id="lni-sheet-close" class="lni-icon-close" aria-label="关闭工作台">✕</button>
        </div>
      </div>
      <div class="lni-tabs">
        <button type="button" class="lni-tab-btn" data-lni-tab="control">总控与排版</button>
        <button type="button" class="lni-tab-btn" data-lni-tab="styles">画风串库</button>
        <button type="button" class="lni-tab-btn" data-lni-tab="endpoints">角色与接口</button>
      </div>
      <div class="lni-sheet-body"></div>
    </div>
  `;

  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl) closeWorkbenchDrawer();
  });

  overlayEl.querySelectorAll('.lni-tabs [data-lni-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.getAttribute('data-lni-tab');
      if (!nextTab || nextTab === activeTab) return;
      activeTab = nextTab;
      renderWorkbenchContent({ resetScroll: true });
    });
  });

  overlayEl.querySelector('#lni-header-gallery-btn')?.addEventListener('click', () => {
    closeWorkbenchDrawer();
    galleryOpener?.({ source: 'chat' });
  });

  overlayEl.querySelector('#lni-header-quota-pill')?.addEventListener('click', async () => {
    await triggerQuotaProbe();
  });

  overlayEl.querySelector('#lni-sheet-fullscreen-btn')?.addEventListener('click', () => {
    const cur = Boolean(getSettings().workbenchFullscreen);
    const next = updateSettings({ workbenchFullscreen: !cur });
    syncWorkbenchFullscreenState(next);
  });

  overlayEl.querySelector('#lni-sheet-close')?.addEventListener('click', closeWorkbenchDrawer);

  document.body.appendChild(overlayEl);
  return overlayEl;
}

export function renderWorkbenchContent({ resetScroll = false } = {}) {
  if (!overlayEl) return;
  const settings = getSettings();
  updateWorkbenchHeader(settings);

  const bodyHtml =
    activeTab === 'styles'
      ? renderStylesTab(settings)
      : activeTab === 'endpoints'
        ? renderEndpointsTab(settings)
        : renderControlTab(settings);

  const bodyEl = overlayEl.querySelector('.lni-sheet-body');
  if (!bodyEl) return;
  const prevScrollTop = bodyEl.scrollTop;
  bodyEl.innerHTML = bodyHtml;
  bindBodyEvents(bodyEl);
  bodyEl.scrollTop = resetScroll ? 0 : prevScrollTop;
}

export function openWorkbenchDrawer(tab = null) {
  if (typeof document === 'undefined') return;
  const wasClosed = !overlayEl || overlayEl.hidden;
  const tabChanged = Boolean(tab && tab !== activeTab);
  if (tab) activeTab = tab;

  ensureWorkbenchShell();
  overlayEl.hidden = false;
  renderWorkbenchContent({ resetScroll: tabChanged || (wasClosed && Boolean(tab)) });
}

export function closeWorkbenchDrawer() {
  if (!overlayEl) return;
  overlayEl.hidden = true;
  editingCustomStyle = null;
  extVaultViewOpen = false;
  refreshSummaryCard();
}

export function openShotPromptEditor({ shot, onSubmit }) {
  if (typeof document === 'undefined' || !shot) return;
  if (!editorOverlayEl || !document.body.contains(editorOverlayEl)) {
    editorOverlayEl = document.createElement('div');
    editorOverlayEl.id = 'lni-editor-overlay';
    editorOverlayEl.setAttribute('data-lni-ignore', '1');
    editorOverlayEl.innerHTML = '<div class="lni-bottom-sheet"></div>';
    editorOverlayEl.addEventListener('click', (e) => {
      if (e.target === editorOverlayEl) editorOverlayEl.hidden = true;
    });
    document.body.appendChild(editorOverlayEl);
  }

  const sheet = editorOverlayEl.querySelector('.lni-bottom-sheet');
  sheet.innerHTML = `
    <div class="lni-sheet-handle"></div>
    <div class="lni-sheet-header">
      <div class="lni-sheet-title-wrap">
        <div class="lni-sheet-title"><i class="fa-solid fa-pen-to-square"></i><span>微调第 ${shot.shotIndex} 张画面标签</span></div>
        <div class="lni-sheet-sub">${escapeHtml(shot.stageLabel || '')}</div>
      </div>
      <button type="button" id="lni-editor-close" class="lni-icon-close" aria-label="关闭">✕</button>
    </div>
    <div class="lni-sheet-body">
      <div class="lni-field">
        <label>构图画幅</label>
        <select class="lni-select" id="lni-editor-orientation">
          <option value="portrait" ${shot.orientation === 'portrait' ? 'selected' : ''}>竖构图 832×1216</option>
          <option value="landscape" ${shot.orientation === 'landscape' ? 'selected' : ''}>横构图 1216×832</option>
          <option value="square" ${shot.orientation === 'square' ? 'selected' : ''}>方构图 1024×1024</option>
          <option value="cinema" ${shot.orientation === 'cinema' ? 'selected' : ''}>宽银幕 1344×768</option>
        </select>
      </div>
      <div class="lni-field">
        <label>英文 Danbooru 场景标签（不含外层画风串）</label>
        <textarea class="lni-textarea" id="lni-editor-prompt" style="min-height: 150px">${escapeHtml(shot.scenePrompt || '')}</textarea>
      </div>
      <div class="lni-btn-row">
        <button type="button" class="lni-btn" id="lni-editor-cancel">取消</button>
        <button type="button" class="lni-btn lni-btn-primary" id="lni-editor-submit">按新标签重画</button>
      </div>
    </div>
  `;

  const close = () => {
    editorOverlayEl.hidden = true;
  };
  sheet.querySelector('#lni-editor-close')?.addEventListener('click', close);
  sheet.querySelector('#lni-editor-cancel')?.addEventListener('click', close);
  sheet.querySelector('#lni-editor-submit')?.addEventListener('click', async () => {
    const nextPrompt = sheet.querySelector('#lni-editor-prompt')?.value?.trim() || '';
    const nextOrientation = sheet.querySelector('#lni-editor-orientation')?.value || 'portrait';
    if (!nextPrompt) {
      showToast('场景标签不能为空', 'warn');
      return;
    }
    close();
    try {
      await onSubmit?.({ scenePrompt: nextPrompt, orientation: nextOrientation });
    } catch (err) {
      showToast(err?.message || '改词重画失败', 'error');
    }
  });

  editorOverlayEl.hidden = false;
}
