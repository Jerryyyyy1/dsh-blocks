import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parseBlock, parseYaml, parseGFMTable, axisFor, formatNumber, utf8Length, LIMITS,
  repairBlockSource,
  inferBlockType,
} from '../src/core.js';
import { shouldAutoDetect, unwrapAutoFence, AUTO_FENCE_MAX_BYTES } from '../src/auto.js';
import { ZH, EN } from '../src/locales.js';

const lines = arr => arr.join('\n');

const SAMPLES = {
  callout: lines([
    'type: callout', 'tone: success', 'title: 本周发布全部完成', '---',
    '4 次发布、0 次回滚、0 个 P1 故障。耗时最长的 `search-index` 也只用了 22 分钟。',
  ]),
  metrics: lines([
    'type: metrics', 'items:',
    '  - label: 发布次数', '    value: 4', '    unit: 次', '    note: 4 个服务 · 全部成功',
    '  - label: 变更成功率', '    value: 100', '    unit: "%"', '    note: 与上周持平',
    '  - label: 周均发布耗时', '    value: 18', '    unit: 分钟', '    delta: -53%', '    trend: good', '    note: 较 W43',
    '  - label: 遗留阻塞', '    value: 2', '    unit: 项', '    delta: +1', '    trend: warn', '    note: 较上周',
  ]),
  chart: lines([
    'type: chart', 'kind: bar', 'title: 周均发布耗时', 'unit: 分钟', 'data:',
    '  - { label: W43, value: 38 }', '  - { label: W44, value: 35 }', '  - { label: W45, value: 29 }',
    '  - { label: W46, value: 26 }', '  - { label: W47, value: 22 }', '  - { label: W48, value: 18 }',
    'highlight: W48', 'caption: W43 → W48 缩短 53%；W45 起灰度窗口固定为 30 分钟。',
  ]),
  compare: lines([
    'type: compare',
    'left:', '  title: 方案 A · 灰度发布', '  pick: true', '  badge: 推荐', '  points:',
    '    - 先放 10% 流量，观察 30 分钟', '    - 异常时 1 分钟内可回退', '    - 需要多一次人工确认',
    '  foot: "回滚窗口 ≤ 1 分钟"',
    'right:', '  title: 方案 B · 直接全量', '  badge: 不推荐', '  points:',
    '    - 省去一次确认，整体快 30 分钟', '    - 异常时会同时影响全部流量', '    - 回退需要重新走发布流程',
    '  foot: "回滚窗口 10–15 分钟"',
  ]),
  timeline: lines([
    'type: timeline', 'events:',
    '  - { time: "09:00", title: 冻结代码, desc: 只允许回滚类改动合入 }',
    '  - { time: "10:00", title: 灰度 10%, desc: 观察 30 分钟, state: active }',
    '  - { time: "11:00", title: 全量发布 }',
    '  - { time: "14:30", title: 复盘会, desc: 15 分钟，只过三件事 }',
  ]),
  steps: lines([
    'type: steps', 'items:',
    '  - title: 回滚脚本评审', '    desc: 周四上午由值班同学确认，脚本已归档到发布仓库。', '    state: done',
    '  - title: 灰度 10% 流量', '    desc: 10:00 开始，观察 30 分钟，盯错误率与 P95。', '    state: active',
    '  - title: 全量发布', '    desc: 确认无异常后执行，预计 11:00 完成。',
    '  - { title: 验证核心链路, desc: 下单、支付、查询三条链路各跑一次冒烟。 }',
    '  - { title: 更新发布记录, desc: 在发布清单里补上版本号与耗时。 }',
  ]),
  table: lines([
    'type: table', 'caption: 本周发布记录 · 按耗时从短到长', '---',
    '| 服务 | 版本 | 耗时 | 结果 |', '| --- | --- | ---: | --- |',
    '| web-console | `v3.2.1` | 12 分钟 | 成功 |', '| api-gateway | `v2.14.0` | 16 分钟 | 成功 |',
    '| billing-core | `v1.8.3` | 21 分钟 | 成功 |', '| search-index | `v0.9.7` | 22 分钟 | 成功 |',
  ]),
  progress: lines([
    'type: progress', 'title: 迁移进度', 'items:',
    '  - label: 代码迁移', '    value: 80', '    tone: good', '    note: 剩余 2 个模块',
    '  - label: 数据校验', '    value: 45',
    '  - { label: 文档更新, value: 10, tone: warn, note: 还没开始 }',
  ]),
  facts: lines([
    'type: facts', 'title: 环境信息', 'items:',
    '  - { label: 运行时, value: "Node 24.22" }',
    '  - label: 插件版本', '    value: 0.4.0',
    '  - { label: 配置项, value: "`maxItems: 6`" }',
  ]),
  matrix: lines([
    'type: matrix', 'x: { low: 不紧急, high: 紧急 }', 'y: { low: 不重要, high: 重要 }', 'cells:',
    '  - { title: 计划做, points: [学习计划, 定期复盘] }',
    '  - title: 立即做', '    points:', '      - 线上故障',
    '  - { title: 先放着 }',
    '  - { title: 安排人做, points: [例行报表] }',
  ]),
};

test('all ten bundled samples parse', () => {
  for (const [name, source] of Object.entries(SAMPLES)) {
    const result = parseBlock(source);
    assert.equal(result.ok, true, name + ': ' + JSON.stringify(result));
    assert.equal(result.block.type, name);
  }
});

test('progress accepts 0–100 numbers, tones and notes', () => {
  const b = parseBlock(SAMPLES.progress).block;
  assert.equal(b.items.length, 3);
  assert.equal(b.items[0].value, 80);
  assert.equal(b.items[0].tone, 'good');
  assert.equal(b.items[0].note, '剩余 2 个模块');
  assert.equal(b.items[1].tone, undefined);
  assert.equal(b.title, '迁移进度');
  assert.equal(parseBlock('type: progress\nitems:\n  - { label: a, value: 101 }').code, 'invalid-field');
  assert.equal(parseBlock('type: progress\nitems:\n  - { label: a, value: -1 }').code, 'invalid-field');
  assert.equal(parseBlock('type: progress\nitems:\n  - { label: a, value: "80" }').code, 'invalid-field');
  assert.equal(parseBlock('type: progress\nitems:\n  - { label: a, value: 50, tone: nope }').code, 'invalid-field');
  assert.equal(parseBlock('type: progress\nitems: []').code, 'out-of-range');
  assert.equal(parseBlock('type: progress\nitems:\n  - { label: a, value: 0 }\n  - { label: b, value: 100 }').ok, true);
});

test('facts accepts string and number values and rejects empty values', () => {
  const b = parseBlock(SAMPLES.facts).block;
  assert.equal(b.items.length, 3);
  assert.equal(b.items[0].label, '运行时');
  assert.equal(b.items[1].value, '0.4.0');
  assert.equal(b.items[2].value, '`maxItems: 6`');
  assert.equal(parseBlock('type: facts\nitems:\n  - { label: a, value: 5 }').block.items[0].value, '5');
  assert.equal(parseBlock('type: facts\nitems:\n  - { label: a, value: "" }').code, 'invalid-field');
  assert.equal(parseBlock('type: facts\nitems:\n  - { value: x }').code, 'missing-field');
  assert.equal(parseBlock('type: facts\nitems: []').code, 'out-of-range');
});

test('matrix requires exactly four cells in top-left, top-right, bottom-left, bottom-right order', () => {
  const b = parseBlock(SAMPLES.matrix).block;
  assert.equal(b.cells.length, 4);
  assert.equal(b.cells[0].title, '计划做');
  assert.deepEqual(b.cells[0].points, ['学习计划', '定期复盘']);
  assert.deepEqual(b.cells[2].points, [], 'points are optional');
  assert.deepEqual(b.x, { low: '不紧急', high: '紧急' });
  assert.equal(b.y.high, '重要');
  assert.equal(parseBlock('type: matrix\ncells:\n  - { title: a }\n  - { title: b }\n  - { title: c }').code, 'out-of-range');
  assert.equal(parseBlock(SAMPLES.matrix.replace('  - { title: 先放着 }', '  - { title: 先放着, points: [a, b, c, d] }')).code, 'out-of-range');
  const minimalCells = 'cells:\n  - { title: a }\n  - { title: b }\n  - { title: c }\n  - { title: d }';
  assert.equal(parseBlock('type: matrix\nx: { low: a }\n' + minimalCells).code, 'missing-field');
  assert.equal(parseBlock('type: matrix\n' + minimalCells + '\n  - { title: e }').code, 'out-of-range');
  assert.equal(parseBlock('type: matrix\n' + minimalCells).ok, true);
});

test('callout body keeps inline code text and tone', () => {
  const r = parseBlock(SAMPLES.callout);
  assert.equal(r.block.tone, 'success');
  assert.equal(r.block.title, '本周发布全部完成');
  assert.match(r.block.body, /`search-index`/);
});

test('metrics values, units, delta and trend are normalised', () => {
  const r = parseBlock(SAMPLES.metrics);
  assert.equal(r.block.items.length, 4);
  assert.deepEqual(r.block.items[0], { label: '发布次数', value: '4', unit: '次', delta: undefined, trend: undefined, note: '4 个服务 · 全部成功' });
  assert.equal(r.block.items[1].unit, '%');
  assert.equal(r.block.items[2].delta, '-53%');
  assert.equal(r.block.items[2].trend, 'good');
});

test('chart highlight resolves by label and unknown highlight is ignored', () => {
  const r = parseBlock(SAMPLES.chart);
  assert.equal(r.block.highlight, 'W48');
  assert.equal(r.block.data.length, 6);
  assert.equal(r.block.data[5].value, 18);
  const other = parseBlock(SAMPLES.chart.replace('highlight: W48', 'highlight: W99'));
  assert.equal(other.ok, true);
  assert.equal(other.block.highlight, undefined);
});

test('compare, timeline and steps normalise states and picks', () => {
  const c = parseBlock(SAMPLES.compare).block;
  assert.equal(c.left.pick, true);
  assert.equal(c.right.pick, false);
  assert.equal(c.left.points.length, 3);
  assert.equal(c.left.foot, '回滚窗口 ≤ 1 分钟');
  const tl = parseBlock(SAMPLES.timeline).block;
  assert.deepEqual(tl.events.map(e => e.state), ['pending', 'active', 'pending', 'pending']);
  assert.equal(tl.events[0].time, '09:00');
  assert.equal(tl.events[2].desc, undefined);
  const st = parseBlock(SAMPLES.steps).block;
  assert.deepEqual(st.items.map(s => s.state), ['done', 'active', 'pending', 'pending', 'pending']);
  assert.equal(st.items[3].title, '验证核心链路');
});

test('the common source field is carried on any block and must be a non-empty string', () => {
  const chart = parseBlock(SAMPLES.chart + '\nsource: 发布系统 · 2026-W43–W48');
  assert.equal(chart.ok, true);
  assert.equal(chart.block.source, '发布系统 · 2026-W43–W48');
  const callout = parseBlock(SAMPLES.callout.replace('title: 本周发布全部完成', 'title: 本周发布全部完成\nsource: "周报.md"'));
  assert.equal(callout.ok, true);
  assert.equal(callout.block.source, '周报.md');
  const table = parseBlock(SAMPLES.table.replace('caption: 本周发布记录 · 按耗时从短到长', 'caption: 本周发布记录 · 按耗时从短到长\nsource: 发布记录表'));
  assert.equal(table.ok, true);
  assert.equal(table.block.source, '发布记录表');
  assert.equal(parseBlock(SAMPLES.chart + '\nsource: 3').code, 'invalid-field');
  assert.equal(parseBlock(SAMPLES.chart + '\nsource: ""').code, 'invalid-field');
  // A bare `source:` is YAML null, i.e. the optional field is simply absent (same as caption:).
  const bare = parseBlock(SAMPLES.chart + '\nsource:');
  assert.equal(bare.ok, true);
  assert.equal(bare.block.source, undefined);
});

test('table keeps alignment, inline code and rows', () => {
  const b = parseBlock(SAMPLES.table).block;
  assert.equal(b.caption, '本周发布记录 · 按耗时从短到长');
  assert.deepEqual(b.table.header, ['服务', '版本', '耗时', '结果']);
  assert.deepEqual(b.table.align, ['left', 'left', 'right', 'left']);
  assert.equal(b.table.rows.length, 4);
  assert.equal(b.table.rows[0][1], '`v3.2.1`');
});

test('yaml subset: block sequences, flow maps, quotes, booleans, comments', () => {
  const doc = parseYaml(lines([
    '# comment', 'a: 1', 'b: true', 'c: "x: y, z"', 'd:',
    '  - { label: W43, value: 38 }',
    '  - label: second', '    value: 2.5',
    'e:', '  - one', '  - two',
    'f: "[not a list]"',
    'g:', '  - { 运行时: "Node 24.22" }',
    '  - 分支: feat/windows-x64-runtime (本地仓库，未 push)',
  ]));
  assert.equal(doc.a, 1);
  assert.equal(doc.b, true);
  assert.equal(doc.c, 'x: y, z');
  assert.deepEqual(doc.d, [{ label: 'W43', value: 38 }, { label: 'second', value: 2.5 }]);
  assert.deepEqual(doc.e, ['one', 'two']);
  assert.equal(doc.f, '[not a list]');
  assert.deepEqual(doc.g, [{ '运行时': 'Node 24.22' }, { '分支': 'feat/windows-x64-runtime (本地仓库，未 push)' }]);
});

test('invalid blocks fail with reason codes instead of throwing', () => {
  const cases = [
    ['', 'not-text'],
    ['title: x', 'missing-field'],
    ['type: nope', 'unknown-type'],
    ['type: metrics\nitems: []', 'out-of-range'],
    ['type: chart\ndata:\n  - { label: A, value: nope }\n  - { label: B, value: 1 }', 'invalid-field'],
    ['type: chart\ndata:\n  - { label: A, value: -1 }\n  - { label: B, value: 1 }', 'invalid-field'],
    ['type: chart\ndata:\n  - { label: A, value: 1 }', 'out-of-range'],
    ['type: callout\ntone: success\ntitle: x', 'missing-body'],
    ['type: metrics\nitems:\n  - 3\n  - 4', 'invalid-field'],
    ['type: steps\nitems:\n  - title: a\n  - title: b\n---\nbody', 'body-not-allowed'],
    ['type: metrics\nitems:\n  - label: a\n    value: 1\n    vlaue: typo\n  - label: b\n    value: 2', 'unknown-field'],
    ['type: table\n---\n| a | b |\n| --- | --- |', 'table-format'],
    ['type: table\n---\n| a | b |\n| --- | --- |\n| 1 |', 'table-format'],
    ['type: table\n---\n| a | b |\n| --- | --- |\n| 1 | 2 | 3 |', 'table-format'],
    ['type: callout\ntitle: x\n---\n' + 'a'.repeat(601), 'too-long'],
    ['type: callout\ntitle: x\n---\n' + 'a'.repeat(9000), 'too-large'],
    ['type: callout\ntitle: x\n---\ny', null],
  ];
  for (const [source, code] of cases) {
    const r = parseBlock(source);
    if (code === null) { assert.equal(r.ok, true); continue; }
    assert.equal(r.ok, false, source.slice(0, 40));
    assert.equal(r.code, code, source.slice(0, 60) + ' → ' + JSON.stringify(r));
  }
});

test('empty callout title, invalid tone, invalid states and over-long tails are rejected', () => {
  assert.equal(parseBlock('type: callout\ntitle: ""\n---\nbody').code, 'invalid-field');
  assert.equal(parseBlock('type: callout\ntitle: x\ntone: loud\n---\nbody').code, 'invalid-field');
  assert.equal(parseBlock('type: timeline\nevents:\n  - { title: a, state: nope }\n  - { title: b }').code, 'invalid-field');
  assert.equal(parseBlock('type: metrics\nitems:\n  - { label: a, value: 1, trend: up }\n  - { label: b, value: 2 }').code, 'invalid-field');
});

test('table cell splitting respects code spans and escaped pipes', () => {
  const t = parseGFMTable(lines(['| a | b | c |', '| :--- | :---: | ---: |', '| `x | y` | p \\| q | z |']));
  assert.deepEqual(t.header, ['a', 'b', 'c']);
  assert.deepEqual(t.align, ['left', 'center', 'right']);
  assert.deepEqual(t.rows[0], ['`x | y`', 'p | q', 'z']);
});

test('axisFor produces readable ticks for typical and edge series', () => {
  assert.deepEqual(axisFor(38, 4).ticks, [0, 10, 20, 30, 40]);
  assert.deepEqual(axisFor(38, 2).ticks, [0, 20, 40]);
  assert.deepEqual(axisFor(100, 4).ticks, [0, 25, 50, 75, 100]);
  assert.deepEqual(axisFor(0.7, 2).ticks, [0, 0.5, 1]);
  assert.deepEqual(axisFor(0, 4).ticks, [0, 1, 2, 3, 4]);
  assert.deepEqual(axisFor(0, 2).ticks, [0, 2, 4]);
  assert.equal(axisFor(38, 4).yMax, 40);
  // subnormal and near-MAX_VALUE inputs must terminate with finite ticks
  const tiny = axisFor(1e-323, 2);
  assert.equal(tiny.ticks.length, 2);
  assert.ok(Number.isFinite(tiny.yMax) && tiny.yMax > 0);
  const huge = axisFor(Number.MAX_VALUE, 4);
  assert.ok(huge.ticks.length >= 2 && huge.ticks.length <= 65);
  assert.ok(huge.ticks.every(t => Number.isFinite(t)));
  assert.ok(Number.isFinite(huge.yMax));
});

test('formatNumber trims float noise and keeps small values readable', () => {
  assert.equal(formatNumber(40), '40');
  assert.equal(formatNumber(0.30000000000000004), '0.3');
  assert.equal(formatNumber(-0), '0');
  assert.equal(formatNumber(1 / 3), '0.333');
  assert.equal(formatNumber(NaN), '');
});

test('locales have identical key sets and cover every literal t() key in view.js', () => {
  assert.deepEqual(Object.keys(ZH).sort(), Object.keys(EN).sort());
  const view = readFileSync(fileURLToPath(new URL('../src/view.js', import.meta.url)), 'utf8');
  const used = new Set();
  for (const m of view.matchAll(/\bt\(\s*'([a-zA-Z0-9_.-]+)'/g)) used.add(m[1]);
  for (const key of used) assert.ok(key in ZH, 'missing dictionary key: ' + key);
  for (const key of ['trend.up', 'trend.down', 'reason.unknown-field', 'reason.too-many-blocks', 'source.label', 'chart.dataShow', 'chart.dataHide', 'chart.dataTitle', 'chart.dataColLabel', 'chart.dataColValue', 'list.colon']) {
    assert.ok(key in ZH && key in EN, key);
  }
});

test('the design samples stay inside limits and large inputs are cut by code-point-safe limits', () => {
  for (const source of Object.values(SAMPLES)) assert.ok(utf8Length(source) <= LIMITS.maxSourceBytes);
  assert.equal(LIMITS.maxBlocksPerReply, 12);
});

test('repairBlockSource fixes common model slips without touching valid blocks', () => {
  for (const source of Object.values(SAMPLES)) {
    assert.equal(repairBlockSource(source), source);
    assert.equal(parseBlock(source).ok, true);
  }

  const straySep = 'type: facts\nitems:\n  - { label: 运行时, value: 0.4.0 }\n---\n';
  const fixed = parseBlock(straySep);
  assert.equal(fixed.ok, true, JSON.stringify(fixed));
  assert.equal(fixed.block.items.length, 1);

  const inlineSep = 'type: steps\ntitle: 上线流程 ---\nitems:\n  - { title: 评审 }\n  - { title: 上线 }';
  const fixed2 = parseBlock(inlineSep);
  assert.equal(fixed2.ok, true, JSON.stringify(fixed2));
  assert.equal(fixed2.block.items.length, 2);

  const calloutBody = 'type: callout\ntitle: 结论\nbody: 一切正常\n---';
  const fixed3 = parseBlock(calloutBody);
  assert.equal(fixed3.ok, true, JSON.stringify(fixed3));
  assert.equal(fixed3.block.body, '一切正常');
});

test('shouldAutoDetect upgrades plain type fences but leaves code, math and prose alone', () => {
  const block = 'type: callout\ntitle: 结论\n---\n一切正常';
  assert.equal(shouldAutoDetect(block), true);
  assert.equal(shouldAutoDetect('\n' + block), true);
  assert.equal(shouldAutoDetect(block, '', 'title=示例'), true);
  for (const lang of ['', 'text', 'txt', 'plain']) {
    assert.equal(shouldAutoDetect(block, lang), true, lang);
  }
  assert.equal(shouldAutoDetect('type: unknown\nfoo: bar'), false);
  assert.equal(shouldAutoDetect('hello\ntype: callout\n---\nhi'), false);
  for (const lang of ['', 'text', 'plain']) {
    assert.equal(shouldAutoDetect('const x = 1;', lang), false);
  }
  for (const lang of ['js', 'yaml', 'json', 'python', 'sql', 'mermaid', 'math', 'latex']) {
    assert.equal(shouldAutoDetect(block, lang), false, lang);
  }
  assert.equal(shouldAutoDetect(block, 'js title=x'), false);
  assert.equal(shouldAutoDetect(block, 'x'.repeat(21)), false);
  assert.equal(shouldAutoDetect('type: facts\nitems:\n  - { label: a, value: ' + 'x'.repeat(AUTO_FENCE_MAX_BYTES) + ' }'), false);
});

test('unwrapAutoFence strips one accidental nested fence and leaves normal bodies untouched', () => {
  const wrapped = '\n```yaml\ntype: facts\nitems:\n  - { label: a, value: b }\n```\n';
  assert.equal(unwrapAutoFence(wrapped), 'type: facts\nitems:\n  - { label: a, value: b }');
  const plain = 'type: facts\nitems:\n  - { label: a, value: b }';
  assert.equal(unwrapAutoFence(plain), plain);
  assert.equal(shouldAutoDetect(wrapped, ''), true);
});

test('inferBlockType recovers a missing type line from unambiguous structures', () => {
  const untyped = Object.fromEntries(Object.entries(SAMPLES).map(([name, source]) => [name, source.replace(/^type: \w+\n/, '')]));
  for (const [name, source] of Object.entries(untyped)) {
    assert.equal(inferBlockType(source), name, name);
    const parsed = parseBlock(source);
    assert.equal(parsed.ok, true, name + ': ' + JSON.stringify(parsed));
    assert.equal(parsed.block.type, name);
    assert.equal(repairBlockSource(repairBlockSource(source)), repairBlockSource(source), name + ': idempotent');
  }
  assert.equal(inferBlockType('title: x'), undefined, 'bare title is ambiguous');
  assert.equal(parseBlock('title: x').code, 'missing-field', 'strict error stays intact');
  assert.equal(inferBlockType('type: nope\nfoo: bar'), undefined);
});

test('facts shorthand with Chinese keys renders without a type line (real fallback case)', () => {
  const source = lines([
    'title: windows x64 托管能力包适配 · 验收摘要',
    'items:',
    ' - 分支: feat/windows-x64-runtime (本地仓库，未 push)',
    ' - 提交: 4d1e931 · 14 个文件, +291 / -102',
    ' - Typecheck: 0 错误',
    ' - Oxlint: 0 warnings / 0 errors (129 文件, 788 规则)',
    ' - Vitest: 54 文件, 1632 passed / 1 skipped (1633)',
    ' - 覆盖率: 100% 语句 / 行 / 函数, 99.79% 分支',
    ' - 真机离线冒烟: core ready, managed-venv · Python 3.14.11',
  ]);
  const parsed = parseBlock(source);
  assert.equal(parsed.ok, true, JSON.stringify(parsed));
  assert.equal(parsed.block.type, 'facts');
  assert.equal(parsed.block.title, 'windows x64 托管能力包适配 · 验收摘要');
  assert.equal(parsed.block.items.length, 7);
  assert.deepEqual(parsed.block.items[0], { label: '分支', value: 'feat/windows-x64-runtime (本地仓库，未 push)' });
  assert.equal(parsed.block.items[4].label, 'Vitest');
  assert.equal(parsed.block.items[6].label, '真机离线冒烟');
  assert.equal(parseBlock('type: facts\nitems:\n  - { label: a, value: 5 }').ok, true);
});

test('facts terse k/v shorthand is repaired while real schema typos still fail', () => {
  const source = lines([
    'type: facts', 'title: 逐项核对结果', 'items:',
    '  - k: 补丁与装配清单', '    v: 28 个补丁条目无重复',
    '  - k: 运行时', '    v: 两个运行时目录都在',
  ]);
  const parsed = parseBlock(source);
  assert.equal(parsed.ok, true, JSON.stringify(parsed));
  assert.equal(parsed.block.type, 'facts');
  assert.equal(parsed.block.items.length, 2);
  assert.deepEqual(parsed.block.items[0], { label: '补丁与装配清单', value: '28 个补丁条目无重复' });
  assert.equal(repairBlockSource(repairBlockSource(source)), repairBlockSource(source), 'idempotent');
  assert.equal(parseBlock('type: metrics\nitems:\n  - label: a\n    value: 1\n    vlaue: typo\n  - label: b\n    value: 2').code, 'unknown-field');
});

test('shouldAutoDetect also upgrades typeless structured payloads but skips prose and code', () => {
  assert.equal(shouldAutoDetect('title: 结论\nitems:\n  - 分支: main\n  - 提交: abc'), true);
  assert.equal(shouldAutoDetect('items:\n  - label: 发布次数\n    value: 4\n  - label: 耗时\n    value: 18'), true);
  assert.equal(shouldAutoDetect('title: 结论\n---\n正常'), false, 'plain prose with --- is not a callout');
  assert.equal(shouldAutoDetect('---\ntitle: demo\n---\n| a | b |\n| --- | --- |\n| 1 | 2 |'), false, 'frontmatter is not a block');
  assert.equal(shouldAutoDetect('---\n| --- | --- |\n| 1 | 2 |'), false, 'bare divider is not a block');
  assert.equal(shouldAutoDetect('title: 示例\nitems:\n  - 分支: main\n  - 提交: abc', 'yaml'), false);
  assert.equal(shouldAutoDetect('title: 示例\nitems:\n  - 分支: main\n  - 提交: abc', 'js'), false);
  assert.equal(shouldAutoDetect('title: 验收\nitems:\n - 分支:\n - 提交: abc'), true, 'empty value still counts as a pair');
});

test('quoted keys, BOM and oversized payloads stay safe', () => {
  const quoted = 'title: 验收\nitems:\n - "分支": main\n - \'提交\': abc';
  const parsed = parseBlock(quoted);
  assert.equal(parsed.ok, true, JSON.stringify(parsed));
  assert.equal(parsed.block.type, 'facts');
  assert.deepEqual(parsed.block.items[0], { label: '分支', value: 'main' });
  assert.equal(parseBlock('type: facts\nitems:\n  - { "分支": main }').block.items[0].label, '分支');
  assert.equal(parseBlock('\ufeff' + quoted).ok, true, 'leading BOM is stripped');
  assert.equal(parseBlock('title: big\nitems:\n - 键: ' + 'x'.repeat(30000)).code, 'too-large');
  const empty = parseBlock('title: 验收\nitems:\n - 分支:\n - 提交: abc');
  assert.equal(empty.code, 'missing-field', 'empty shorthand value is still reported');
  assert.equal(empty.params.field, 'items[0].value');
  for (const source of [quoted, '\ufeff' + quoted, 'title: 验收\nitems:\n - 分支: main\n - 提交: abc']) {
    const once = repairBlockSource(source);
    assert.equal(repairBlockSource(once), once, 'repair is idempotent');
  }
});
