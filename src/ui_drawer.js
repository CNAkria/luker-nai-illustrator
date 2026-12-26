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
  setCharacterAnchors,
  updateSettings,
} from './config.js';
import { extractCharacterAnchorsViaLlm, fetchAvailableLlmModels } from './director.js';
import { refreshActiveProgressBars, syncAllVisibleFloors } from './floor_renderer.js';
import { fetchNaiQuota, getCachedQuota } from './nai_client.js';
import { extractStyleCardFromNaiPng } from './zip_png.js';

let overlayEl = null;
let editorOverlayEl = null;
let activeTab = 'control';
let activeStyleCategory = 'all';
let editingCustomStyle = null;
let cachedLlmModels = [];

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
  const box = document.getElementById('lni-ext-summary-box');
  if (!box) return;
  const settings = getSettings();
  const style = getActiveStyle(settings);
  const quota = getCachedQuota();

  const statusEl = box.querySelector('[data-lni-sum="status"]');
  const styleEl = box.querySelector('[data-lni-sum="style"]');
  const quotaEl = box.querySelector('[data-lni-sum="quota"]');

  if (statusEl) {
    statusEl.textContent = settings.enabled
      ? settings.autoTrigger
        ? `已开启 · 每楼 ${settings.imagesPerFloor} 张自动`
        : `已开启 · 每楼 ${settings.imagesPerFloor} 张手动`
      : '已暂停';
  }
  if (styleEl) {
    styleEl.textContent = `${style.name} (${style.engine === 'v5' ? 'V5' : 'V4.5'})`;
  }
  if (quotaEl) {
    quotaEl.textContent = formatQuotaBadgeText(quota);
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

  const wrapper = document.createElement('div');
  wrapper.id = 'lni-settings-drawer';
  wrapper.className = 'inline-drawer';
  wrapper.innerHTML = `
    <div class="inline-drawer-toggle inline-drawer-header">
      <b>🎨 CN的文生图插件</b>
      <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content">
      <div id="lni-ext-summary-box" class="lni-ext-summary">
        <div class="lni-ext-summary-row">
          <span>运行状态</span>
          <span class="lni-ext-summary-val" data-lni-sum="status">加载中</span>
        </div>
        <div class="lni-ext-summary-row">
          <span>当前画风</span>
          <span class="lni-ext-summary-val" data-lni-sum="style">--</span>
        </div>
        <div class="lni-ext-summary-row">
          <span>实时电量</span>
          <span class="lni-ext-summary-val" data-lni-sum="quota">点击测电</span>
        </div>
        <button type="button" id="lni-open-from-ext" class="lni-btn lni-btn-primary">
          <i class="fa-solid fa-sliders"></i>
          <span>打开文生图工作台</span>
        </button>
      </div>
    </div>
  `;

  host.appendChild(wrapper);
  wrapper.querySelector('#lni-open-from-ext')?.addEventListener('click', () => {
    openWorkbenchDrawer();
  });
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

function renderStylesTab(settings) {
  const allStyles = getAllStyles(settings);
  const filtered = allStyles.filter((s) =>
    activeStyleCategory === 'all' ? true : s.category === activeStyleCategory
  );

  return `
    <div class="lni-card">
      <div class="lni-card-title"><span>画风导入与新建</span></div>
      <div class="lni-btn-row">
        <button type="button" class="lni-btn lni-btn-primary" id="lni-import-png-btn">
          <i class="fa-solid fa-file-import"></i>
          <span>从 NAI 原图吸取画风</span>
        </button>
        <button type="button" class="lni-btn" id="lni-new-style-btn">
          <i class="fa-solid fa-plus"></i>
          <span>新建画风卡</span>
        </button>
        <input type="file" id="lni-png-file-input" accept="image/png" hidden />
      </div>
      <div class="lni-card-hint">支持直接读取手机相册中的 NovelAI 原图 PNG 元数据，自动剥离具体人物剧情词，只吸取画师骨架与采样参数。</div>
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
                return `
                <div class="lni-style-item ${isActive ? 'is-active' : ''}" data-lni-select-style="${escapeHtml(s.id)}">
                  <div class="lni-style-head">
                    <span class="lni-style-name">${escapeHtml(s.name)}</span>
                    <div class="lni-style-meta">
                      <span class="lni-engine-badge ${s.engine === 'v5' ? 'is-v5' : 'is-v45'}">${s.engine === 'v5' ? 'V5' : 'V4.5'}</span>
                      <span class="lni-mini-badge">${escapeHtml(s.badge || '')}</span>
                      ${
                        isCustom
                          ? `<button type="button" class="lni-pager-btn" data-lni-edit-style="${escapeHtml(s.id)}" title="编辑"><i class="fa-solid fa-pen"></i></button>
                             <button type="button" class="lni-pager-btn" data-lni-del-style="${escapeHtml(s.id)}" title="删除"><i class="fa-solid fa-trash"></i></button>`
                          : ''
                      }
                    </div>
                  </div>
                  <div class="lni-style-desc">${escapeHtml(s.description || '')}</div>
                  <div class="lni-style-tags">${escapeHtml((s.prefixPrompt || '').slice(0, 110))}</div>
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

function bindSheetEvents(sheet) {
  sheet.querySelectorAll('[data-lni-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.getAttribute('data-lni-tab');
      renderWorkbenchContent();
    });
  });

  sheet.querySelector('#lni-sheet-close')?.addEventListener('click', closeWorkbenchDrawer);

  sheet.querySelector('#lni-header-quota-pill')?.addEventListener('click', async () => {
    await triggerQuotaProbe();
  });

  sheet.querySelectorAll('[data-lni-toggle]').forEach((el) => {
    el.addEventListener('change', () => {
      const key = el.getAttribute('data-lni-toggle');
      updateSettings({ [key]: el.checked });
      refreshSummaryCard();
      syncAllVisibleFloors({ forceRemount: true });
      refreshActiveProgressBars();
    });
  });

  sheet.querySelectorAll('[data-lni-seg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-lni-seg');
      const rawVal = btn.getAttribute('data-value');
      const val = key === 'imagesPerFloor' ? Number(rawVal) : rawVal;
      updateSettings({ [key]: val });
      renderWorkbenchContent();
      refreshSummaryCard();
      syncAllVisibleFloors({ forceRemount: true });
      refreshActiveProgressBars();
    });
  });

  sheet.querySelectorAll('[data-lni-num]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.getAttribute('data-lni-num');
      updateSettings({ [key]: Number(input.value) });
    });
  });

  sheet.querySelectorAll('[data-lni-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-lni-preset');
      const preset = DIRECTOR_PRESETS.find((p) => p.id === id);
      updateSettings({
        activeDirectorPreset: id,
        llmReasoningEffort: preset?.reasoningEffort || 'high',
      });
      renderWorkbenchContent();
      showToast(`已切换分镜导演：${preset?.label || id}`, 'ok');
    });
  });

  sheet.querySelectorAll('[data-lni-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeStyleCategory = btn.getAttribute('data-lni-cat');
      renderWorkbenchContent();
    });
  });

  sheet.querySelectorAll('[data-lni-select-style]').forEach((item) => {
    item.addEventListener('click', (e) => {
      if (e.target.closest('[data-lni-edit-style], [data-lni-del-style]')) return;
      const id = item.getAttribute('data-lni-select-style');
      const updated = updateSettings({ activeStyleId: id });
      const chosen = getActiveStyle(updated);
      renderWorkbenchContent();
      refreshSummaryCard();
      showToast(`已启用画风：${chosen.name}`, 'ok');
    });
  });

  sheet.querySelectorAll('[data-lni-edit-style]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-lni-edit-style');
      const settings = getSettings();
      const found = (settings.customStyles || []).find((s) => s.id === id);
      if (found) {
        editingCustomStyle = { ...found, isNew: false };
        renderWorkbenchContent();
      }
    });
  });

  sheet.querySelectorAll('[data-lni-del-style]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-lni-del-style');
      const settings = getSettings();
      const nextCustom = (settings.customStyles || []).filter((s) => s.id !== id);
      const nextActive = settings.activeStyleId === id ? 'takaki-v5-porcelain' : settings.activeStyleId;
      updateSettings({ customStyles: nextCustom, activeStyleId: nextActive });
      renderWorkbenchContent();
      refreshSummaryCard();
      showToast('已移除该自定义画风卡', 'info');
    });
  });

  sheet.querySelector('#lni-import-png-btn')?.addEventListener('click', () => {
    sheet.querySelector('#lni-png-file-input')?.click();
  });

  sheet.querySelector('#lni-png-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const card = await extractStyleCardFromNaiPng(buf, file.name);
      editingCustomStyle = { ...card, isNew: true };
      activeStyleCategory = 'custom';
      renderWorkbenchContent();
      showToast('已从 NAI 原图吸取画风骨架，确认后保存即可启用', 'ok');
    } catch (err) {
      showToast(err?.message || '无法解析所选 PNG 原图元数据', 'error');
    } finally {
      e.target.value = '';
    }
  });

  sheet.querySelector('#lni-new-style-btn')?.addEventListener('click', () => {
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
    renderWorkbenchContent();
  });

  sheet.querySelector('#lni-cancel-style-edit')?.addEventListener('click', () => {
    editingCustomStyle = null;
    renderWorkbenchContent();
  });

  sheet.querySelector('#lni-save-custom-style')?.addEventListener('click', () => {
    if (!editingCustomStyle) return;
    const name = sheet.querySelector('#lni-cs-name')?.value?.trim() || '自定义画风';
    const engine = sheet.querySelector('#lni-cs-engine')?.value === 'v5' ? 'v5' : 'v45';
    const prefixPrompt = sheet.querySelector('#lni-cs-prefix')?.value?.trim() || '';
    const suffixPrompt = sheet.querySelector('#lni-cs-suffix')?.value?.trim() || 'no text';
    const negativePrompt = sheet.querySelector('#lni-cs-uc')?.value?.trim() || '';

    const finalized = {
      ...editingCustomStyle,
      name,
      engine,
      model: engine === 'v5' ? 'nai-diffusion-5-full' : 'nai-diffusion-4-5-full',
      badge: engine === 'v5' ? '自定义 · V5' : '自定义 · V4.5',
      prefixPrompt,
      suffixPrompt,
      negativePrompt,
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
    renderWorkbenchContent();
    refreshSummaryCard();
    showToast(`已保存并启用画风：${finalized.name}`, 'ok');
  });

  sheet.querySelectorAll('[data-lni-input]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.getAttribute('data-lni-input');
      updateSettings({ [key]: input.value.trim() });
    });
  });

  sheet.querySelectorAll('[data-lni-select]').forEach((select) => {
    select.addEventListener('change', () => {
      const key = select.getAttribute('data-lni-select');
      updateSettings({ [key]: select.value });
    });
  });

  sheet.querySelectorAll('[data-lni-eye]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-lni-eye');
      const input = sheet.querySelector(`[data-lni-input="${key}"]`);
      if (!input) return;
      const isPwd = input.type === 'password';
      input.type = isPwd ? 'text' : 'password';
      btn.innerHTML = `<i class="fa-solid ${isPwd ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
    });
  });

  sheet.querySelector('#lni-probe-quota-btn')?.addEventListener('click', async () => {
    await triggerQuotaProbe();
  });

  sheet.querySelector('#lni-fetch-models-btn')?.addEventListener('click', async () => {
    const settings = getSettings();
    try {
      const list = await fetchAvailableLlmModels(settings.llmBaseUrl, settings.llmApiKey);
      cachedLlmModels = list;
      renderWorkbenchContent();
      showToast(`已拉取 ${list.length} 个可用模型，可在输入框下拉选择`, 'ok');
    } catch (err) {
      showToast(err?.message || '拉取模型列表失败', 'error');
    }
  });

  sheet.querySelector('#lni-extract-anchors-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const settings = getSettings();
      const ctx = getContextSafe();
      const extracted = await extractCharacterAnchorsViaLlm({ settings, ctx });
      setCharacterAnchors(getCurrentCharacterKey(ctx), extracted, settings);
      renderWorkbenchContent();
      showToast(`已提炼并保存 ${extracted.length} 条角色外貌锚点`, 'ok');
    } catch (err) {
      showToast(err?.message || '角色外貌提炼失败', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  sheet.querySelector('#lni-add-anchor-btn')?.addEventListener('click', () => {
    const ctx = getContextSafe();
    const charKey = getCurrentCharacterKey(ctx);
    const settings = getSettings();
    const list = getCharacterAnchors(settings, charKey);
    list.push({ name: getCurrentCharacterName(ctx), aliases: [], tags: '', stripNames: true });
    setCharacterAnchors(charKey, list, settings);
    renderWorkbenchContent();
  });

  const persistAnchorsFromDom = () => {
    const ctx = getContextSafe();
    const charKey = getCurrentCharacterKey(ctx);
    const items = [];
    sheet.querySelectorAll('#lni-anchors-list .lni-anchor-item').forEach((row) => {
      const name = row.querySelector('[data-anchor-field="name"]')?.value?.trim() || '';
      const aliases = row.querySelector('[data-anchor-field="aliases"]')?.value?.trim() || '';
      const tags = row.querySelector('[data-anchor-field="tags"]')?.value?.trim() || '';
      if (name || tags) {
        items.push({ name, aliases, tags, stripNames: true });
      }
    });
    setCharacterAnchors(charKey, items, getSettings());
  };

  sheet.querySelectorAll('#lni-anchors-list [data-anchor-field]').forEach((el) => {
    el.addEventListener('change', persistAnchorsFromDom);
  });

  sheet.querySelectorAll('[data-anchor-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-anchor-del'));
      const ctx = getContextSafe();
      const charKey = getCurrentCharacterKey(ctx);
      const settings = getSettings();
      const list = getCharacterAnchors(settings, charKey).filter((_, i) => i !== idx);
      setCharacterAnchors(charKey, list, settings);
      renderWorkbenchContent();
    });
  });
}

async function triggerQuotaProbe() {
  const settings = getSettings();
  try {
    const quota = await fetchNaiQuota(settings.naiBaseUrl, settings.naiApiKey);
    renderWorkbenchContent();
    refreshSummaryCard();
    showToast(`配额检测成功：${formatQuotaBadgeText(quota)}`, 'ok');
  } catch (err) {
    showToast(err?.message || 'NAI 配额检测失败', 'error');
  }
}

function renderWorkbenchContent() {
  if (!overlayEl) return;
  const settings = getSettings();
  const activeStyle = getActiveStyle(settings);
  const quota = getCachedQuota();

  const bodyHtml =
    activeTab === 'styles'
      ? renderStylesTab(settings)
      : activeTab === 'endpoints'
        ? renderEndpointsTab(settings)
        : renderControlTab(settings);

  const sheet = overlayEl.querySelector('.lni-bottom-sheet');
  sheet.innerHTML = `
    <div class="lni-sheet-handle"></div>
    <div class="lni-sheet-header">
      <div class="lni-sheet-title-wrap">
        <div class="lni-sheet-title">
          <i class="fa-solid fa-palette"></i>
          <span>🎨 CN的文生图插件</span>
        </div>
        <div class="lni-sheet-sub">${escapeHtml(activeStyle.name)} · 每楼 ${settings.imagesPerFloor} 张</div>
      </div>
      <div class="lni-header-right">
        <button type="button" id="lni-header-quota-pill" class="${getQuotaPillClass(quota, settings)}">
          <i class="fa-solid fa-bolt"></i>
          <span>${escapeHtml(formatQuotaBadgeText(quota))}</span>
        </button>
        <button type="button" id="lni-sheet-close" class="lni-icon-close" aria-label="关闭工作台">✕</button>
      </div>
    </div>
    <div class="lni-tabs">
      <button type="button" class="lni-tab-btn ${activeTab === 'control' ? 'is-active' : ''}" data-lni-tab="control">总控与排版</button>
      <button type="button" class="lni-tab-btn ${activeTab === 'styles' ? 'is-active' : ''}" data-lni-tab="styles">画风串库</button>
      <button type="button" class="lni-tab-btn ${activeTab === 'endpoints' ? 'is-active' : ''}" data-lni-tab="endpoints">角色与接口</button>
    </div>
    <div class="lni-sheet-body">${bodyHtml}</div>
  `;

  bindSheetEvents(sheet);
}

export function openWorkbenchDrawer(tab = null) {
  if (typeof document === 'undefined') return;
  if (tab) activeTab = tab;

  if (!overlayEl || !document.body.contains(overlayEl)) {
    overlayEl = document.createElement('div');
    overlayEl.id = 'lni-sheet-overlay';
    overlayEl.setAttribute('data-lni-ignore', '1');
    overlayEl.innerHTML = '<div class="lni-bottom-sheet"></div>';
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) closeWorkbenchDrawer();
    });
    document.body.appendChild(overlayEl);
  }

  overlayEl.hidden = false;
  renderWorkbenchContent();
}

export function closeWorkbenchDrawer() {
  if (!overlayEl) return;
  overlayEl.hidden = true;
  editingCustomStyle = null;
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
