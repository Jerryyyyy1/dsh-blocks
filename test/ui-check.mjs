/* Component mount check for the dsh-blocks client bundle using real React + jsdom.
 * It catches component/effect regressions; it is not a substitute for checking the live DSH page. */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { JSDOM } from 'jsdom';
import { TextEncoder } from 'node:util';

const pluginDir = dirname(dirname(fileURLToPath(import.meta.url)));

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.TextEncoder = TextEncoder;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
class FakeResizeObserver { observe() {} unobserve() {} disconnect() {} }
dom.window.ResizeObserver = FakeResizeObserver;
globalThis.ResizeObserver = FakeResizeObserver;

// Capture downloads instead of letting jsdom navigate; mock the raster path used by "Export PNG".
const downloads = [];
const exportBlobs = [];
let blobSeq = 0;
dom.window.URL.createObjectURL = (blob) => { exportBlobs.push(blob); blobSeq += 1; return 'blob:mock-' + blobSeq; };
dom.window.URL.revokeObjectURL = () => {};
dom.window.HTMLAnchorElement.prototype.click = function () {
  downloads.push({ href: this.getAttribute('href'), download: this.getAttribute('download') });
};
dom.window.Image = class MockImage {
  set src(value) {
    this._src = value;
    queueMicrotask(() => { if (typeof this.onload === 'function') this.onload(); });
  }
  get src() { return this._src; }
};
dom.window.HTMLCanvasElement.prototype.getContext = function () { return { scale() {}, drawImage() {} }; };
dom.window.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(new dom.window.Blob(['mock-png'], { type: 'image/png' })); };
// The bundle factory is created through window.eval, which in jsdom without runScripts closes over the Node realm.
// Mirror the browser-only helpers it needs into that realm. (A real page has all of them natively.)
globalThis.XMLSerializer = dom.window.XMLSerializer;
globalThis.Image = dom.window.Image;
globalThis.URL.createObjectURL = dom.window.URL.createObjectURL;
globalThis.URL.revokeObjectURL = dom.window.URL.revokeObjectURL;

const errors = [];
const originalError = console.error;
console.error = (...args) => {
  const text = args.map(a => (a && a.stack) ? a.stack : String(a)).join(' ');
  errors.push(text);
};

const React = (await import('react')).default;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');

let loaded;
dom.window.__ModuleLoader__ = { load(def) { loaded = def; } };
dom.window.eval(readFileSync(pluginDir + '/client.js', 'utf8'));
assert.equal(loaded.id, 'dsh-blocks');
const plugin = loaded.factory(name => { if (name === 'react') return React; throw new Error('unexpected require: ' + name); });
assert.ok(Array.isArray(plugin.inject) && plugin.inject.includes('slots'));

const dicts = {};
const registered = [];
let capturedComponent = null;
let capturedOptions = null;
const ctx = {
  effect(fn) { return fn(); },
  locale: {
    register(ns, d) { dicts[ns] = d; return () => {}; },
    bind(ns) {
      return (key, params) => {
        const active = dicts[ns] && dicts[ns].zh ? dicts[ns].zh : {};
        let text = active[key];
        if (text === undefined) text = key;
        if (params) text = text.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
        return text;
      };
    },
  },
  slots: {
    inject(name, cb) {
      assert.ok(['conversation.chat.markdown.fence', 'settings.section', 'settings.section.icon'].includes(name), 'unexpected slot: ' + name);
      return cb();
    },
    register(options, component) {
      registered.push({ options, component });
      if (options.key === 'dsh-block') { capturedOptions = options; capturedComponent = component; }
      return () => {};
    },
  },
};
plugin.apply(ctx);
assert.deepEqual(capturedOptions, { name: 'conversation.chat.markdown.fence', key: 'dsh-block', id: 'dsh-blocks/fence', locale: 'dsh-blocks' });
assert.equal(typeof capturedComponent, 'function');
const autoFence = registered.find(r => r.options.id === 'dsh-blocks/auto');
assert.deepEqual(autoFence && autoFence.options,
  { name: 'conversation.chat.markdown.fence', id: 'dsh-blocks/auto', locale: 'dsh-blocks', order: 100 });
const AutoFenceLayer = autoFence && autoFence.component;
assert.equal(typeof AutoFenceLayer, 'function');
assert.ok(dicts['dsh-blocks'] && dicts['dsh-blocks'].zh && dicts['dsh-blocks'].en);

// Settings section + icon are registered with the same id and a short lazy label.
const settingsSection = registered.find(r => r.options.name === 'settings.section');
const settingsIcon = registered.find(r => r.options.name === 'settings.section.icon');
assert.ok(settingsSection && settingsIcon);
assert.equal(settingsSection.options.id, settingsIcon.options.id);
assert.equal(typeof settingsSection.options.label, 'function');
assert.equal(settingsSection.options.label(), '图文块');
assert.equal(typeof settingsSection.component, 'function');
assert.equal(typeof settingsIcon.component, 'function');

const samples = {
  callout: ['type: callout', 'tone: success', 'title: 本周发布全部完成', '---', '4 次发布、0 次回滚，耗时最长的 `search-index` 也只用了 22 分钟。'].join('\n'),
  metrics: ['type: metrics', 'items:', '  - label: 发布次数', '    value: 4', '    unit: 次', '  - label: 周均发布耗时', '    value: 18', '    unit: 分钟', '    delta: -53%', '    trend: good', '    note: 较 W43', '  - label: 遗留阻塞', '    value: 2', '    unit: 项', '    delta: +1', '    trend: warn', '    note: 较上周'].join('\n'),
  chart: ['type: chart', 'kind: bar', 'title: 周均发布耗时', 'unit: 分钟', 'data:', '  - { label: W43, value: 38 }', '  - { label: W44, value: 35 }', '  - { label: W45, value: 29 }', '  - { label: W46, value: 26 }', '  - { label: W47, value: 22 }', '  - { label: W48, value: 18 }', 'highlight: W48', 'caption: W43 → W48 缩短 53%。'].join('\n'),
  line: ['type: chart', 'kind: line', 'title: 访问量', 'data:', '  - { label: 周一, value: 12 }', '  - { label: 周二, value: 18 }', '  - { label: 周三, value: 15 }', 'highlight: 周二'].join('\n'),
  compare: ['type: compare', 'left:', '  title: 方案 A · 灰度发布', '  pick: true', '  badge: 推荐', '  points:', '    - 先放 10% 流量', '  foot: "回滚窗口　≤ 1 分钟"', 'right:', '  title: 方案 B · 直接全量', '  badge: 不推荐', '  points:', '    - 省去一次确认'].join('\n'),
  timeline: ['type: timeline', 'events:', '  - { time: "09:00", title: 冻结代码, state: done }', '  - { time: "10:00", title: 灰度 10%, state: active }', '  - { time: "11:00", title: 全量发布 }'].join('\n'),
  steps: ['type: steps', 'items:', '  - title: 回滚脚本评审', '    state: done', '  - title: 灰度 10% 流量', '    state: active', '  - { title: 全量发布 }'].join('\n'),
  table: ['type: table', 'caption: 本周发布记录', '---', '| 服务 | 版本 | 耗时 |', '| --- | --- | ---: |', '| web-console | `v3.2.1` | 12 分钟 |', '| api-gateway | `v2.14.0` | 16 分钟 |'].join('\n'),
  progress: ['type: progress', 'title: 迁移进度', 'items:', '  - label: 代码迁移', '    value: 80', '    tone: good', '    note: 剩余 2 个模块', '  - label: 数据校验', '    value: 45', '  - { label: 文档更新, value: 10, tone: warn }'].join('\n'),
  facts: ['type: facts', 'title: 环境信息', 'items:', '  - { label: 运行时, value: "Node 24.22" }', '  - label: 插件版本', '    value: 0.4.0', '  - { label: 配置项, value: "`maxItems: 6`" }'].join('\n'),
  matrix: ['type: matrix', 'x: { low: 不紧急, high: 紧急 }', 'y: { low: 不重要, high: 重要 }', 'cells:', '  - { title: 计划做, points: [学习计划, 定期复盘] }', '  - title: 立即做', '    points:', '      - 线上故障', '  - { title: 先放着 }', '  - { title: 安排人做, points: [例行报表] }'].join('\n'),
};

function clearErrors() { errors.length = 0; }
function assertNoErrors(label) {
  if (errors.length) {
    originalError(label + ' produced console errors:\n' + errors.join('\n---\n'));
    throw new Error(label + ': console errors');
  }
}

function makeHost(key) {
  const host = document.createElement('div');
  host.setAttribute('data-chat-flow-key', key);
  document.body.appendChild(host);
  return host;
}

async function mount(host, element) {
  const root = createRoot(host);
  await act(async () => { root.render(element); });
  return root;
}

function fence(code, streaming = false) {
  const children = React.createElement('pre', { 'data-host-child': '1' }, React.createElement('code', null, code));
  return React.createElement(capturedComponent, { lang: 'dsh-block', code, streaming, children });
}

for (const [name, code] of Object.entries(samples)) {
  clearErrors();
  const host = makeHost('m-' + name);
  const root = await mount(host, fence(code));
  const rootEl = host.querySelector('.dshb');
  assert.ok(rootEl, name + ': .dshb root');
  assert.equal(rootEl.getAttribute('data-dshb'), name === 'line' ? 'chart' : name);
  assert.equal(host.querySelectorAll('.dshb-fallback-note').length, 0, name + ': unexpected fallback');
  assert.equal(host.querySelectorAll('style').length, 1, name + ': one style element');
  assert.equal(host.querySelectorAll('.dshb-data-toggle').length, (name === 'chart' || name === 'line') ? 1 : 0, name + ': data toggle only on charts');
  assert.equal(host.querySelectorAll('.dshb-more-btn').length, (name === 'chart' || name === 'line') ? 1 : 0, name + ': overflow menu only on charts');
  const style = host.querySelector('style').textContent;
  assert.ok(style.includes('.dshb .blk-callout') && style.includes('@container dshb'), name + ': scoped CSS present');
  assert.ok(style.includes('body[data-ds-dark-theme] .dshb') && style.includes('body:not([data-ds-dark-theme]) .dshb'), name + ': dark theme works on body and html');
  if (name === 'chart') {
    assert.equal(host.querySelectorAll('.chart-svg').length, 1);
    assert.equal(host.querySelectorAll('.chart-svg .bar').length, 6);
    assert.equal(host.querySelectorAll('.chart-svg .bar.hi').length, 1);
    assert.equal(host.querySelectorAll('.chart-svg .bar title').length, 6);
    assert.ok(host.querySelector('.chart-svg .bar title').textContent.includes('W43') && host.querySelector('.chart-svg .bar title').textContent.includes('38'));
    assert.equal(host.querySelector('.chart-svg').getAttribute('viewBox'), '0 0 640 232');
    const svg = host.querySelector('.chart-svg');
    assert.ok(svg.getAttribute('aria-label').startsWith('柱状图：周均发布耗时。'));
    assert.ok(host.textContent.includes('单位：分钟'));
    const toggle = host.querySelector('.dshb-data-toggle');
    assert.ok(host.querySelector('.chart-head .dshb-chart-tools .dshb-data-toggle'), 'data toggle sits in the chart header, not below the caption');
    assert.ok(host.querySelector('.chart-head .dshb-chart-tools .dshb-more-btn'), 'overflow button sits in the chart header');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(host.querySelectorAll('.dshb-chart-data').length, 0);
    await act(async () => { toggle.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
    assert.equal(host.querySelector('.dshb-data-toggle').getAttribute('aria-expanded'), 'true');
    assert.equal(host.querySelectorAll('.dshb-chart-data tbody tr').length, 6);
    assert.ok(host.querySelector('.dshb-chart-data').textContent.includes('W48'));
    assert.ok(host.querySelector('.dshb-chart-data').textContent.includes('18 分钟'));
    await act(async () => { host.querySelector('.dshb-data-toggle').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
    assert.equal(host.querySelectorAll('.dshb-chart-data').length, 0);
  }
  if (name === 'line') {
    assert.equal(host.querySelectorAll('.chart-svg polyline.line').length, 1);
    assert.equal(host.querySelectorAll('.chart-svg circle.dot').length, 3);
    assert.equal(host.querySelectorAll('.chart-svg circle.dot.hi').length, 1);
    assert.equal(host.querySelectorAll('.chart-svg circle.dot title').length, 3);
    assert.ok(host.querySelector('.chart-svg').getAttribute('aria-label').startsWith('折线图：'));
  }
  if (name === 'metrics') {
    assert.equal(host.querySelectorAll('.metric').length, 3);
    assert.equal(host.querySelectorAll('.metric-value').length, 3);
    assert.equal(host.querySelector('.blk-metrics').getAttribute('style').includes('--cols: 3'), true);
    assert.equal(host.querySelector('.blk-metrics').getAttribute('data-count'), '3');
    assert.equal(host.querySelectorAll('.metric-note[data-trend="good"] .arrow').length, 1);
    assert.equal(host.querySelector('.metric-note[data-trend="good"] .dshb-sr-only').textContent, '下降');
  }
  if (name === 'compare') {
    assert.equal(host.querySelectorAll('.cmp-col').length, 2);
    assert.equal(host.querySelector('.cmp-col').getAttribute('data-pick'), 'true');
    assert.equal(host.querySelectorAll('.cmp-badge[data-tone="good"]').length, 1);
    assert.equal(host.querySelectorAll('.cmp-foot b').length, 1);
  }
  if (name === 'timeline') {
    assert.equal(host.querySelectorAll('.tl-event').length, 3);
    assert.equal(host.querySelector('.blk-timeline').getAttribute('style').includes('--count: 3'), true);
    assert.equal(host.querySelector('.blk-timeline').classList.contains('is-dense'), false);
  }
  if (name === 'steps') {
    assert.equal(host.querySelectorAll('.step').length, 3);
    assert.equal(host.querySelectorAll('.step[data-state="done"] .step-mark svg').length, 1);
    assert.equal(host.querySelectorAll('.step[data-state="active"] .step-mark').length, 1);
  }
  if (name === 'table') {
    assert.equal(host.querySelectorAll('th').length, 3);
    assert.equal(host.querySelectorAll('tbody tr').length, 2);
    assert.equal(host.querySelectorAll('th.num').length, 1);
    assert.equal(host.querySelector('.tbl-scroll').getAttribute('tabindex'), '0');
    assert.equal(host.querySelector('.tbl-scroll').getAttribute('role'), 'region');
    assert.equal(host.querySelectorAll('code').length, 2);
  }
  if (name === 'progress') {
    assert.equal(host.querySelector('.blk-heading').textContent, '迁移进度');
    assert.equal(host.querySelectorAll('.prg').length, 3);
    const bars = [...host.querySelectorAll('.prg [role="progressbar"]')];
    assert.equal(bars.length, 3);
    assert.equal(bars[0].getAttribute('aria-valuenow'), '80');
    assert.equal(bars[0].getAttribute('aria-valuemin'), '0');
    assert.equal(bars[0].getAttribute('aria-valuemax'), '100');
    assert.equal(bars[0].getAttribute('aria-label'), '代码迁移');
    assert.equal(bars[0].querySelector('.prg-fill').getAttribute('style').includes('width: 80%'), true);
    assert.equal(host.querySelectorAll('.prg[data-tone="good"] .prg-fill').length, 1);
    assert.equal(host.querySelectorAll('.prg[data-tone="warn"] .prg-fill').length, 1);
    assert.equal(host.querySelector('.prg-note').textContent, '剩余 2 个模块');
  }
  if (name === 'facts') {
    assert.equal(host.querySelector('.blk-heading').textContent, '环境信息');
    assert.equal(host.querySelectorAll('.fact').length, 3);
    assert.equal(host.querySelectorAll('dt').length, 3);
    assert.equal(host.querySelectorAll('dd').length, 3);
    assert.equal(host.querySelectorAll('.fact')[0].querySelector('dd').textContent, 'Node 24.22');
    assert.equal(host.querySelectorAll('.fact')[1].querySelector('dd').textContent, '0.4.0');
    assert.equal(host.querySelectorAll('.fact')[2].querySelector('dd code').textContent, 'maxItems: 6');
  }
  if (name === 'matrix') {
    assert.equal(host.querySelector('.blk-heading'), null, 'matrix without title has no heading');
    assert.equal(host.querySelectorAll('.mx-cell').length, 4);
    assert.equal(host.querySelectorAll('.mx-cell-title')[0].textContent, '计划做');
    assert.equal(host.querySelectorAll('.mx-cell')[1].querySelectorAll('.mx-points li').length, 1);
    assert.equal(host.querySelectorAll('.mx-cell')[2].querySelectorAll('.mx-points').length, 0);
    assert.equal(host.querySelectorAll('.mx-axis').length, 2);
    assert.ok(host.querySelector('.mx-axis-row').textContent.includes('纵向：不重要 → 重要'));
    assert.ok(host.querySelector('.mx-axis-row').textContent.includes('横向：不紧急 → 紧急'));
    assert.equal(host.querySelector('.blk-matrix').getAttribute('role'), 'group');
  }
  assertNoErrors(name);
  await act(async () => { root.unmount(); });
  host.remove();
  console.log('ok', name);
}

// streaming: children are shown untouched, never parsed
{
  clearErrors();
  const host = makeHost('m-stream');
  const root = await mount(host, fence('type: callout\ntitle: 半截', true));
  assert.equal(host.querySelector('.dshb').getAttribute('data-dshb'), 'streaming');
  assert.equal(host.querySelectorAll('[data-host-child]').length, 1);
  assert.equal(host.querySelectorAll('.blk-callout').length, 0);
  await act(async () => { root.unmount(); });
  host.remove();
  console.log('ok streaming');
}

// invalid -> fallback note + host code block, no throw
{
  clearErrors();
  const host = makeHost('m-bad');
  const root = await mount(host, fence('type: chart\ndata:\n  - { label: A, value: nope }\n  - { label: B, value: 2 }'));
  assert.equal(host.querySelector('.dshb').getAttribute('data-dshb'), 'fallback');
  assert.match(host.querySelector('.dshb-fallback-note').textContent, /^此块未渲染：/);
  assert.match(host.querySelector('.dshb-fallback-note').textContent, /data\[0\]\.value/);
  assert.equal(host.querySelectorAll('[data-host-child]').length, 1);
  await act(async () => { root.unmount(); });
  host.remove();
  console.log('ok fallback');
}

// more than 12 blocks in one reply: 13th falls back, other replies are independent
{
  clearErrors();
  const host = makeHost('m-many');
  const root = createRoot(host);
  const kids = [];
  for (let i = 0; i < 13; i++) kids.push(React.createElement(React.Fragment, { key: i }, fence('type: callout\ntitle: 块 ' + i + '\n---\n内容 ' + i)));
  await act(async () => { root.render(React.createElement(React.Fragment, null, ...kids)); });
  const roots = host.querySelectorAll('.dshb');
  assert.equal(roots.length, 13);
  assert.equal(host.querySelectorAll('.dshb[data-dshb="callout"]').length, 12, 'first 12 render');
  assert.equal(host.querySelectorAll('.dshb[data-dshb="fallback"]').length, 1, '13th falls back');
  assert.match(host.querySelector('.dshb[data-dshb="fallback"] .dshb-fallback-note').textContent, /最多渲染 12 个块/);
  const host2 = makeHost('m-other');
  const root2 = await mount(host2, fence('type: callout\ntitle: 另一条回复\n---\n仍然渲染'));
  assert.equal(host2.querySelectorAll('.dshb[data-dshb="callout"]').length, 1, 'second reply has its own budget');
  await act(async () => { root.unmount(); root2.unmount(); });
  host.remove(); host2.remove();
  console.log('ok reply cap');
}

// several flow nodes of one assistant turn share the per-turn budget
{
  clearErrors();
  const turnHost = document.createElement('div');
  turnHost.setAttribute('data-chat-turn', '7');
  document.body.appendChild(turnHost);
  const step1 = document.createElement('div');
  step1.setAttribute('data-chat-flow-key', 'turn7-step1');
  const step2 = document.createElement('div');
  step2.setAttribute('data-chat-flow-key', 'turn7-step2');
  turnHost.append(step1, step2);
  const root = createRoot(turnHost);
  const nodes = [];
  for (let s = 1; s <= 2; s++) {
    for (let i = 0; i < 7; i++) nodes.push(fence('type: callout\ntitle: 回合 7 · 段 ' + s + ' · 块 ' + i + '\n---\n内容'));
  }
  await act(async () => { root.render(React.createElement(React.Fragment, null, ...nodes)); });
  assert.equal(turnHost.querySelectorAll('.dshb[data-dshb="callout"]').length, 12, 'twelve blocks across the turn');
  assert.equal(turnHost.querySelectorAll('.dshb[data-dshb="fallback"]').length, 2, 'the rest of the turn falls back');
  await act(async () => { root.unmount(); });
  turnHost.remove();
  console.log('ok turn budget');
}

// table hint appears only when scrollWidth exceeds clientWidth
{
  clearErrors();
  const proto = dom.window.HTMLElement.prototype;
  Object.defineProperty(proto, 'scrollWidth', { configurable: true, get() { return this.classList && this.classList.contains('tbl-scroll') ? 500 : 0; } });
  Object.defineProperty(proto, 'clientWidth', { configurable: true, get() { return this.classList && this.classList.contains('tbl-scroll') ? 300 : 0; } });
  const host = makeHost('m-table-overflow');
  const root = await mount(host, fence(samples.table));
  assert.equal(host.querySelectorAll('.tbl-hint').length, 1, 'hint when overflowing');
  await act(async () => { root.unmount(); });
  host.remove();
  const host2 = makeHost('m-table-nohint');
  const root2 = await mount(host2, fence(samples.table.replace('caption: 本周发布记录', 'caption: 本周发布记录\nhint: false')));
  assert.equal(host2.querySelectorAll('.tbl-hint').length, 0, 'hint:false suppresses the hint');
  await act(async () => { root2.unmount(); });
  host2.remove();
  console.log('ok table hint');
}

// ── edge data ──
{
  clearErrors();
  const items = [];
  for (let i = 0; i < 6; i++) {
    items.push('  - label: 这是一个很长很长很长的指标名称用来测试截断 ' + i);
    items.push('    value: ' + (i === 0 ? '12345678901' : i === 1 ? 1.5 : i * 10));
    items.push('    unit: 万元');
    items.push('    note: 很长的说明文字重复重复重复重复');
  }
  const code = ['type: metrics', 'title: 六个指标', 'items:', ...items].join('\n');
  const host = makeHost('m-metrics6');
  const root = await mount(host, fence(code));
  assert.equal(host.querySelectorAll('.metric').length, 6);
  assert.equal(host.querySelector('.blk-heading').textContent, '六个指标');
  const values = [...host.querySelectorAll('.metric-value')];
  assert.equal(values[0].getAttribute('data-long'), 'true');
  assert.ok(values[0].getAttribute('title').includes('12345678901'));
  assert.equal(values[1].textContent.includes('1.5'), true);
  assertNoErrors('metrics6');
  await act(async () => { root.unmount(); }); host.remove();
  console.log('ok metrics edge');
}
{
  clearErrors();
  const rows = [];
  for (let i = 0; i < 24; i++) rows.push('  - { label: 一个很长的分类名称' + i + ', value: ' + (i * 3 % 17) + ' }');
  const code = ['type: chart', 'title: 二十四个点', 'data:', ...rows, 'highlight: 一个很长的分类名称13', 'caption: 长序列'].join('\n');
  const host = makeHost('m-chart24');
  const root = await mount(host, fence(code));
  // i=0 (0) and i=17 (51 % 17 = 0) have zero height and correctly draw no bar path.
  assert.equal(host.querySelectorAll('.chart-svg .bar').length, 22);
  assert.equal(host.querySelectorAll('.chart-svg .bar.hi').length, 1);
  const xl = [...host.querySelectorAll('.chart-svg .xl')];
  assert.ok(xl.length < 24 && xl.length >= 8, 'x labels are thinned: ' + xl.length);
  assert.ok(xl.some(t => t.querySelector('title')), 'long labels carry a title tooltip');
  assert.equal(host.querySelectorAll('.chart-svg .val').length, 1, 'only the highlight value label');
  assertNoErrors('chart24');
  await act(async () => { root.unmount(); }); host.remove();
  console.log('ok chart edge (24 points)');
}
{
  clearErrors();
  const zero = ['type: chart', 'data:', '  - { label: A, value: 0 }', '  - { label: B, value: 0 }', 'highlight: A'].join('\n');
  const host = makeHost('m-zero');
  const root = await mount(host, fence(zero));
  assert.equal(host.querySelectorAll('.chart-svg .bar').length, 0, 'zero bars have no path');
  assert.ok(host.querySelectorAll('.chart-svg .ax').length >= 2);
  assert.equal(host.querySelectorAll('.chart-svg .val.hi').length, 1);
  assertNoErrors('zero chart');
  await act(async () => { root.unmount(); }); host.remove();
  console.log('ok chart edge (all zero)');
}
{
  clearErrors();
  const evs = [];
  for (let i = 0; i < 12; i++) evs.push('  - { time: "' + String(8 + (i % 6)).padStart(2, '0') + ':00", title: 很长的里程碑名称' + i + ', desc: 一段较长的说明文字用于测试换行与溢出情况。' + i + ', state: ' + (i === 0 ? 'done' : i === 1 ? 'active' : 'pending') + ' }');
  const code = ['type: timeline', 'events:', ...evs].join('\n');
  const host = makeHost('m-timeline12');
  const root = await mount(host, fence(code));
  assert.equal(host.querySelectorAll('.tl-event').length, 12);
  assert.ok(host.querySelector('.blk-timeline').getAttribute('style').includes('--count: 12'));
  assert.equal(host.querySelector('.blk-timeline').classList.contains('is-dense'), true);
  assertNoErrors('timeline12');
  await act(async () => { root.unmount(); }); host.remove();
  console.log('ok timeline edge (12 events)');
}
{
  clearErrors();
  const st = [];
  for (let i = 0; i < 12; i++) st.push('  - { title: 步骤标题 ' + i + ', desc: 步骤说明文字 ' + i + ' }');
  const code = ['type: steps', 'items:', ...st].join('\n');
  const host = makeHost('m-steps12');
  const root = await mount(host, fence(code));
  assert.equal(host.querySelectorAll('.step').length, 12);
  assert.equal(host.querySelectorAll('.step-mark').length, 12);
  assertNoErrors('steps12');
  await act(async () => { root.unmount(); }); host.remove();
  console.log('ok steps edge (12 items)');
}
{
  clearErrors();
  const code = ['type: table', 'caption: 九列', '---', '| ' + Array.from({ length: 9 }, (_, i) => '列' + i).join(' | ') + ' |',
    '| ' + Array.from({ length: 9 }, () => '---').join(' | ') + ' |',
    '| ' + Array.from({ length: 9 }, (_, i) => '较长的数据' + i).join(' | ') + ' |'].join('\n');
  const host = makeHost('m-table9');
  const root = await mount(host, fence(code));
  assert.equal(host.querySelectorAll('th').length, 9);
  assert.equal(host.querySelectorAll('tbody td').length, 9);
  assertNoErrors('table9');
  await act(async () => { root.unmount(); }); host.remove();
  console.log('ok table edge (9 columns)');
}

// chart viewBox follows the measured CSS width, keeping 12px labels at 12px (no fixed 640/330 scaling)
{
  clearErrors();
  const proto = dom.window.HTMLElement.prototype;
  const original = proto.getBoundingClientRect;
  try {
    for (const [virtualWidth, expected] of [[200, '0 0 260 210'], [400, '0 0 400 210'], [560, '0 0 560 210'], [561, '0 0 561 232'], [600, '0 0 600 232']]) {
      proto.getBoundingClientRect = function () {
        if (this.classList && this.classList.contains('blk-chart')) {
          return { width: virtualWidth, height: 232, top: 0, left: 0, right: virtualWidth, bottom: 232, x: 0, y: 0, toJSON() { return {}; } };
        }
        return original.call(this);
      };
      const host = makeHost('m-chart-width-' + virtualWidth);
      const root = await mount(host, fence(samples.chart));
      assert.equal(host.querySelectorAll('.chart-svg').length, 1);
      assert.equal(host.querySelector('.chart-svg').getAttribute('viewBox'), expected, 'measured width ' + virtualWidth);
      await act(async () => { root.unmount(); });
      host.remove();
    }
  } finally {
    proto.getBoundingClientRect = original;
  }
  console.log('ok chart measured width');
}

// source footer (v0.2) renders beneath any block and is absent when not authored
{
  clearErrors();
  const withSource = samples.metrics + '\nsource: 发布系统 · 2026-W43–W48';
  const host = makeHost('m-source');
  const root = await mount(host, fence(withSource));
  assert.equal(host.querySelectorAll('.blk-source').length, 1);
  assert.equal(host.querySelector('.blk-source').textContent, '来源：发布系统 · 2026-W43–W48');
  await act(async () => { root.unmount(); }); host.remove();
  const host2 = makeHost('m-nosource');
  const root2 = await mount(host2, fence(samples.metrics));
  assert.equal(host2.querySelectorAll('.blk-source').length, 0);
  await act(async () => { root2.unmount(); }); host2.remove();
  console.log('ok source footer');
}

// chart export menu: click/ArrowDown opens with focus on the first item, Escape/outside click closes,
// choosing an item closes the menu and dispatches a download; the exported SVG is self-contained XML.
{
  clearErrors();
  downloads.length = 0;
  exportBlobs.length = 0;
  blobSeq = 0;
  const host = makeHost('m-export');
  const root = await mount(host, fence(samples.chart));
  const more = () => host.querySelector('.dshb-more-btn');
  assert.equal(more().getAttribute('aria-haspopup'), 'menu');
  assert.equal(more().getAttribute('aria-expanded'), 'false');
  assert.equal(host.querySelectorAll('.dshb-menu').length, 0);

  await act(async () => { more().dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.equal(more().getAttribute('aria-expanded'), 'true');
  const opened = [...host.querySelectorAll('[role="menuitem"]')];
  assert.equal(opened.length, 2);
  assert.equal(opened[0].textContent, '导出 SVG');
  assert.equal(opened[1].textContent, '导出 PNG');
  assert.equal(document.activeElement, opened[0], 'first menu item receives focus');

  await act(async () => { opened[0].dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  assert.equal(host.querySelectorAll('.dshb-menu').length, 0);
  assert.equal(more().getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, more(), 'Escape returns focus to the trigger');

  await act(async () => { more().dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
  assert.equal(host.querySelectorAll('.dshb-menu').length, 1);
  assert.equal(document.activeElement, host.querySelectorAll('[role="menuitem"]')[0]);
  await act(async () => { document.body.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true })); });
  assert.equal(host.querySelectorAll('.dshb-menu').length, 0, 'outside mousedown closes the menu');

  await act(async () => { more().dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  await act(async () => {
    host.querySelectorAll('[role="menuitem"]')[0].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  assert.equal(host.querySelectorAll('.dshb-menu').length, 0, 'choosing an item closes the menu');
  assert.equal(more().getAttribute('aria-expanded'), 'false');
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].download, 'dsh-blocks-周均发布耗时.svg');
  assert.ok(exportBlobs.length >= 1);
  const svgText = await exportBlobs[0].text();
  assert.match(svgText, /<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.ok(svgText.includes('viewBox="0 0 640 232"'));
  assert.ok(svgText.includes('width="640"') && svgText.includes('height="232"'));
  assert.match(svgText, /<rect[^>]+width="640"[^>]+height="232"[^>]+fill=/);
  const parsed = new dom.window.DOMParser().parseFromString(svgText, 'image/svg+xml');
  assert.equal(parsed.querySelector('parsererror'), null, 'exported SVG must be well-formed XML');
  assert.equal(parsed.documentElement.localName, 'svg');
  assert.ok(parsed.documentElement.getAttribute('viewBox') === '0 0 640 232');
  assert.equal(parsed.querySelectorAll('rect').length >= 1, true);
  assert.equal(host.querySelector('.dshb-export-status').textContent, '已导出');

  const before = downloads.length;
  await act(async () => { more().dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  await act(async () => {
    host.querySelectorAll('[role="menuitem"]')[1].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  assert.equal(downloads.length, before + 1);
  assert.equal(downloads[downloads.length - 1].download, 'dsh-blocks-周均发布耗时.png');
  assert.equal(host.querySelector('.dshb-export-status').textContent, '已导出');
  assertNoErrors('chart export');
  await act(async () => { root.unmount(); });
  host.remove();
  console.log('ok chart export');
}

function autoLayer(owner, children) {
  return React.createElement(AutoFenceLayer, { owner, children });
}

async function testAutoLayer() {
  clearErrors();
  const hostChild = React.createElement('pre', { 'data-host-child': '1' },
    React.createElement('code', null, 'plain host output'));
  const plain = makeHost('auto-plain');
  const rootPlain = await mount(plain, autoLayer({ lang: '', code: 'just some prose', streaming: false }, hostChild));
  assert.equal(plain.querySelectorAll('.dshb').length, 0, 'ordinary prose stays untouched');
  assert.equal(plain.querySelectorAll('[data-host-child]').length, 1, 'host child is kept');
  assertNoErrors('auto plain');
  await act(async () => { rootPlain.unmount(); });
  plain.remove();

  const code = makeHost('auto-code');
  const rootCode = await mount(code, autoLayer({ lang: 'js', code: 'type: metrics\nitems: []\n', streaming: false }, hostChild));
  assert.equal(code.querySelectorAll('.dshb').length, 0, 'code fences are never intercepted');
  assert.equal(code.querySelectorAll('[data-host-child]').length, 1);
  assertNoErrors('auto code');
  await act(async () => { rootCode.unmount(); });
  code.remove();

  const math = makeHost('auto-math');
  const rootMath = await mount(math, autoLayer({ lang: 'math', code: samples.metrics, streaming: false }, hostChild));
  assert.equal(math.querySelectorAll('.dshb').length, 0, 'math fences pass through');
  assert.equal(math.querySelectorAll('[data-host-child]').length, 1);
  assertNoErrors('auto math');
  await act(async () => { rootMath.unmount(); });
  math.remove();

  const stream = makeHost('auto-stream');
  const rootStream = await mount(stream, autoLayer({ lang: '', code: samples.metrics, streaming: true }, hostChild));
  assert.equal(stream.querySelectorAll('.dshb').length, 0, 'streaming fences stay raw');
  assertNoErrors('auto stream');
  await act(async () => { rootStream.unmount(); });
  stream.remove();

  const upgraded = makeHost('auto-upgrade');
  const rootUpgraded = await mount(upgraded, autoLayer({ lang: '', code: samples.metrics, streaming: false }, hostChild));
  assert.equal(upgraded.querySelectorAll('.dshb').length, 1, 'structurally valid plain fence upgrades');
  assert.equal(upgraded.querySelector('.dshb').getAttribute('data-dshb'), 'metrics');
  assert.equal(upgraded.querySelectorAll('.dshb-fallback-note').length, 0);
  assertNoErrors('auto upgrade');
  await act(async () => { rootUpgraded.unmount(); });
  upgraded.remove();

  const wrapped = makeHost('auto-wrapped');
  const wrappedCode = '```yaml\n' + samples.callout + '\n```';
  const rootWrapped = await mount(wrapped, autoLayer({ lang: '', code: wrappedCode, streaming: false }, hostChild));
  assert.equal(wrapped.querySelectorAll('.dshb').length, 1, 'accidentally nested yaml fence unwraps');
  assert.equal(wrapped.querySelector('.dshb').getAttribute('data-dshb'), 'callout');
  assertNoErrors('auto wrapped');
  await act(async () => { rootWrapped.unmount(); });
  wrapped.remove();

  const invalid = makeHost('auto-invalid');
  const rootInvalid = await mount(invalid,
    autoLayer({ lang: '', code: 'type: metrics\nitems:\n  - label: only-one\n    value: 1\n', streaming: false }, hostChild));
  assert.equal(invalid.querySelectorAll('.dshb').length, 0, 'invalid block falls back to host rendering');
  assert.equal(invalid.querySelectorAll('[data-host-child]').length, 1);
  assertNoErrors('auto invalid');
  await act(async () => { rootInvalid.unmount(); });
  invalid.remove();

  const untyped = makeHost('auto-untyped');
  const untypedCode = 'title: 验收摘要\nitems:\n - 分支: feat/windows-x64-runtime\n - Typecheck: 0 错误';
  const rootUntyped = await mount(untyped, autoLayer({ lang: '', code: untypedCode, streaming: false }, hostChild));
  assert.equal(untyped.querySelectorAll('.dshb').length, 1, 'typeless facts payload upgrades');
  assert.equal(untyped.querySelector('.dshb').getAttribute('data-dshb'), 'facts');
  assert.equal(untyped.querySelectorAll('.fact').length, 2);
  assert.equal(untyped.querySelectorAll('.dshb-fallback-note').length, 0);
  assertNoErrors('auto untyped');
  await act(async () => { rootUntyped.unmount(); });
  untyped.remove();

  const explicitUntyped = makeHost('explicit-untyped');
  const rootExplicitUntyped = await mount(explicitUntyped, fence(untypedCode));
  assert.equal(explicitUntyped.querySelector('.dshb').getAttribute('data-dshb'), 'facts', 'explicit fence without type recovers');
  assert.equal(explicitUntyped.querySelectorAll('.fact').length, 2);
  assertNoErrors('explicit untyped');
  await act(async () => { rootExplicitUntyped.unmount(); });
  explicitUntyped.remove();
  console.log('ok auto layer');
}

await testAutoLayer();

async function testSettings() {
  const SettingsPage = settingsSection.component;
  const host = makeHost('settings-page');
  const rootSettings = await mount(host, React.createElement(SettingsPage));
  assert.ok(host.textContent.includes('图文块'), 'settings page renders its title');
  assert.ok(host.textContent.includes('启用的块类型'), 'settings page lists block types');
  assert.ok(host.querySelectorAll('input[type="checkbox"]').length >= 12, 'ten block switches plus toggles');
  assertNoErrors('settings page');
  await act(async () => { rootSettings.unmount(); });
  host.remove();

  window.__DSH_BLOCKS_SETTINGS__ = {
    enabledBlocks: ['metrics'], theme: 'dark', maxBlocksPerReply: 1, autoDetect: false,
    injectTrigger: true, installSkill: true,
  };
  window.dispatchEvent(new window.CustomEvent('dsh-blocks:settings', { detail: window.__DSH_BLOCKS_SETTINGS__ }));
  const off = makeHost('settings-off');
  const rootOff = await mount(off, fence(samples.callout));
  assert.equal(off.querySelector('.dshb').getAttribute('data-dshb-theme'), 'dark');
  assert.equal(off.querySelector('.dshb').getAttribute('data-dshb'), 'fallback');
  assert.ok(off.textContent.includes('已在'), 'disabled block shows a Chinese hint');
  assertNoErrors('settings disabled block');
  await act(async () => { rootOff.unmount(); });
  off.remove();

  const autoOff = makeHost('settings-auto-off');
  const plainChild = React.createElement('div', { 'data-host-child': '1' }, 'plain');
  const rootAutoOff = await mount(autoOff,
    autoLayer({ lang: '', code: 'type: metrics\nitems:\n  - label: a\n    value: 1\n', streaming: false }, plainChild));
  assert.equal(autoOff.querySelectorAll('.dshb').length, 0, 'autoDetect=false leaves plain fences alone');
  assert.equal(autoOff.querySelectorAll('[data-host-child]').length, 1);
  assertNoErrors('settings auto off');
  await act(async () => { rootAutoOff.unmount(); });
  autoOff.remove();

  delete window.__DSH_BLOCKS_SETTINGS__;
  window.dispatchEvent(new window.CustomEvent('dsh-blocks:settings', { detail: null }));
  console.log('ok settings page and live options');
}

await testSettings();
console.log('UI CHECK PASSED');
