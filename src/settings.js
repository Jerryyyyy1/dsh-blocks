/* dsh-blocks 设置页（客户端）：独立同源配置路由 + 左侧「设置」分区。
 * 本文件由 scripts/build.mjs 拼进 client.js，不能出现 import/export 语句（export 由脚本剥离）。 */
export const BLOCK_SETTINGS_URL = '/api/dsh-blocks/settings';
export const BLOCK_SETTINGS_EVENT = 'dsh-blocks:settings';
export const BLOCK_SECTION_ID = 'dsh-blocks.settings';

export const BLOCK_TYPES = ['callout', 'metrics', 'chart', 'compare', 'timeline', 'steps', 'progress', 'facts', 'matrix', 'table'];
export const BLOCK_TYPE_LABELS = {
  callout: '重点提示', metrics: '关键数字', chart: '趋势图表', compare: '对比',
  timeline: '时间线', steps: '步骤', progress: '进度', facts: '键值事实',
  matrix: '四象限', table: '增强表格',
};
export const BLOCK_DEFAULT_SETTINGS = {
  enabledBlocks: BLOCK_TYPES.slice(),
  theme: 'auto',
  maxBlocksPerReply: 12,
  autoDetect: true,
  injectTrigger: true,
  installSkill: true,
};

export function blockSettings() {
  const live = typeof window !== 'undefined' ? window.__DSH_BLOCKS_SETTINGS__ : null;
  return live && typeof live === 'object' ? { ...BLOCK_DEFAULT_SETTINGS, ...live } : { ...BLOCK_DEFAULT_SETTINGS, enabledBlocks: BLOCK_TYPES.slice() };
}

export function blockApplySettings(values) {
  if (typeof window !== 'undefined') {
    window.__DSH_BLOCKS_SETTINGS__ = { ...BLOCK_DEFAULT_SETTINGS, ...values };
    try { window.dispatchEvent(new CustomEvent(BLOCK_SETTINGS_EVENT, { detail: window.__DSH_BLOCKS_SETTINGS__ })); } catch (ignored) {}
  }
  return blockSettings();
}

export async function blockLoadSettings() {
  try {
    const res = await fetch(BLOCK_SETTINGS_URL, { credentials: 'same-origin', cache: 'no-store' });
    const data = await res.json();
    if (data && data.ok && data.values) return blockApplySettings(data.values);
  } catch (ignored) {}
  return blockSettings();
}

export async function blockSaveSettings(patch) {
  try {
    const res = await fetch(BLOCK_SETTINGS_URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ patch }),
    });
    const data = await res.json();
    if (data && data.ok && data.values) return { ok: true, values: blockApplySettings(data.values), rejected: [] };
    return { ok: false, values: blockSettings(), rejected: data?.rejected || ['保存失败。'] };
  } catch (error) {
    return { ok: false, values: blockSettings(), rejected: [String(error?.message || error)] };
  }
}

export const BLOCK_SETTINGS_CSS = `
.db-settings{display:flex;flex-direction:column;gap:14px;max-width:760px;color:var(--dsw-fg,var(--text-color,#222));font-size:13px;line-height:1.6}
.db-settings h2{margin:0;font-size:17px;font-weight:600}
.db-settings .db-intro{margin:0;opacity:.72;font-size:12px}
.db-card{border:1px solid var(--dsw-border,rgba(128,128,128,.22));border-radius:10px;padding:12px 14px;background:var(--dsw-bg-secondary,rgba(127,127,127,.05))}
.db-card h3{margin:0 0 8px;font-size:13px;font-weight:600}
.db-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid var(--dsw-border,rgba(128,128,128,.14))}
.db-row:first-of-type{border-top:0}
.db-row small{display:block;opacity:.6;font-size:11px;line-height:1.4}
.db-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 12px}
.db-check{display:flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}
.db-check input,.db-row input[type=checkbox]{accent-color:var(--dsw-accent,#4c8bf5)}
.db-row select,.db-row input[type=number]{min-width:110px;padding:4px 8px;border:1px solid var(--dsw-border,rgba(128,128,128,.3));border-radius:6px;background:var(--dsw-bg,transparent);color:inherit;font:inherit}
.db-row input[type=number]{width:76px;min-width:76px;text-align:right}
.db-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.db-btn{padding:6px 14px;border:1px solid var(--dsw-border,rgba(128,128,128,.3));border-radius:7px;background:var(--dsw-bg,transparent);color:inherit;cursor:pointer;font:inherit}
.db-btn.primary{background:var(--dsw-accent,#4c8bf5);border-color:transparent;color:#fff}
.db-btn:disabled{opacity:.5;cursor:default}
.db-msg{font-size:12px;opacity:.8}
.db-msg.error{color:#d9534f;opacity:1}
.db-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;font-size:11px;font-weight:700;border-radius:4px;background:var(--dsw-accent,#4c8bf5);color:#fff}
`;

export function createBlockSettingsPage(React) {
  const { useEffect, useState } = React;
  const h = React.createElement;
  return function BlockSettingsPage() {
    const [draft, setDraft] = useState(() => blockSettings());
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
      let alive = true;
      blockLoadSettings().then((values) => { if (alive) setDraft(values); });
      const onChange = (event) => { if (alive && event?.detail) setDraft({ ...BLOCK_DEFAULT_SETTINGS, ...event.detail }); };
      window.addEventListener(BLOCK_SETTINGS_EVENT, onChange);
      return () => { alive = false; window.removeEventListener(BLOCK_SETTINGS_EVENT, onChange); };
    }, []);

    const patch = (key, value) => { setDraft((prev) => ({ ...prev, [key]: value })); setStatus(''); setError(''); };
    const toggleType = (type) => {
      setDraft((prev) => {
        const enabled = prev.enabledBlocks.includes(type)
          ? prev.enabledBlocks.filter((x) => x !== type)
          : [...prev.enabledBlocks, type];
        return { ...prev, enabledBlocks: enabled };
      });
      setStatus(''); setError('');
    };
    const save = async () => {
      setBusy(true); setStatus(''); setError('');
      const result = await blockSaveSettings({
        enabledBlocks: draft.enabledBlocks,
        theme: draft.theme,
        maxBlocksPerReply: Number(draft.maxBlocksPerReply),
        autoDetect: draft.autoDetect,
        injectTrigger: draft.injectTrigger,
        installSkill: draft.installSkill,
      });
      setBusy(false);
      if (result.ok) { setDraft(result.values); setStatus('已保存'); }
      else { setError(result.rejected.join('；')); }
    };
    const reset = async () => {
      setBusy(true); setStatus(''); setError('');
      const defaults = { ...BLOCK_DEFAULT_SETTINGS, enabledBlocks: BLOCK_TYPES.slice() };
      const result = await blockSaveSettings(defaults);
      setBusy(false);
      if (result.ok) { setDraft(result.values); setStatus('已恢复默认'); }
      else { setError(result.rejected.join('；')); }
    };

    const switchRow = (label, hint, key) => h('label', { className: 'db-row' },
      h('span', null, label, hint ? h('small', null, hint) : null),
      h('input', { type: 'checkbox', checked: Boolean(draft[key]), onChange: (e) => patch(key, e.target.checked) }));

    return h('div', { className: 'db-settings' },
      h('h2', null, '图文块'),
      h('p', { className: 'db-intro' }, '控制十种结构化展示块与回复里的生成提示。显示类选项立即生效；主机端提示与技能在插件重新加载后生效。'),
      h('div', { className: 'db-card' },
        h('h3', null, '启用的块类型'),
        h('div', { className: 'db-grid' }, BLOCK_TYPES.map((type) => h('label', { className: 'db-check', key: type },
          h('input', { type: 'checkbox', checked: draft.enabledBlocks.includes(type), onChange: () => toggleType(type) }),
          h('span', null, BLOCK_TYPE_LABELS[type]))))),
      h('div', { className: 'db-card' },
        h('h3', null, '显示与识别'),
        h('label', { className: 'db-row' },
          h('span', null, '卡片配色'),
          h('select', { value: draft.theme, onChange: (e) => patch('theme', e.target.value) },
            h('option', { value: 'auto' }, '跟随主题'), h('option', { value: 'light' }, '浅色'), h('option', { value: 'dark' }, '深色'))),
        h('label', { className: 'db-row' },
          h('span', null, '每条回复最多块数', h('small', null, '1–24，超出时回退为普通文本')),
          h('input', { type: 'number', min: 1, max: 24, value: draft.maxBlocksPerReply, onChange: (e) => patch('maxBlocksPerReply', e.target.value) })),
        switchRow('自动识别普通围栏', '没有写 dsh-block 的结构化围栏也当卡片渲染', 'autoDetect')),
      h('div', { className: 'db-card' },
        h('h3', null, '模型提示（重载插件后生效）'),
        switchRow('注入回复格式说明', '让模型默认用结构化块回答合适的结论', 'injectTrigger'),
        switchRow('安装生成指南技能', '提供完整字段说明的 dsh-blocks 技能', 'installSkill')),
      h('div', { className: 'db-actions' },
        h('button', { className: 'db-btn primary', onClick: save, disabled: busy }, busy ? '保存中…' : '保存'),
        h('button', { className: 'db-btn', onClick: reset, disabled: busy }, '恢复默认'),
        status ? h('span', { className: 'db-msg', role: 'status' }, status) : null,
        error ? h('span', { className: 'db-msg error', role: 'alert' }, error) : null));
  };
}

export function registerBlockSettingsSection(ctx, React) {
  if (!ctx || !ctx.slots || typeof ctx.slots.inject !== 'function' || typeof ctx.slots.register !== 'function') return;
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: BLOCK_SECTION_ID,
    order: 52,
    label: () => '图文块',
    locale: 'dsh-blocks',
  }, createBlockSettingsPage(React)));
  ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
    name: 'settings.section.icon',
    id: BLOCK_SECTION_ID,
    order: 52,
    label: () => '图文块',
    locale: 'dsh-blocks',
  }, () => React.createElement('span', { className: 'db-icon', 'aria-hidden': 'true' }, '块')));
}
