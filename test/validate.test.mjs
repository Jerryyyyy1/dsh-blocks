import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const cli = join(here, '..', 'scripts', 'validate.mjs');

function run(args, input) {
  return spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });
}

test('validate.mjs passes when every dsh-block fence parses', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-blocks-validate-'));
  try {
    const file = join(dir, 'good.md');
    writeFileSync(file, '# reply\n\n```dsh-block\ntype: callout\ntitle: ok\n---\nhello\n```\n\n```js\nconst notOurs = 1;\n```\n', 'utf8');
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /1 dsh-block fence\(s\), 0 will fall back/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('validate.mjs reports the line and reason for fences that would fall back', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-blocks-validate-'));
  try {
    const file = join(dir, 'bad.md');
    writeFileSync(file, 'intro\n```dsh-block\ntype: callout\ntitle: no body\n```\n\n```dsh-block\ntype: chart\ndata:\n  - label: A\n    value: nope\n  - { label: B, value: 2 }\n```\n', 'utf8');
    const result = run([file]);
    assert.equal(result.status, 1);
    assert.match(result.stdout, new RegExp('bad\\.md:2: missing the body|bad\\.md:2: 缺少 --- 之后的正文'));
    assert.match(result.stdout, new RegExp('bad\\.md:7: .*data\\[0\\]\\.value'));
    assert.match(result.stdout, /2 dsh-block fence\(s\), 2 will fall back/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('validate.mjs reads stdin, emits JSON, and flags an unclosed fence', () => {
  const good = run(['-', '--json'], '```dsh-block\ntype: facts\nitems:\n  - { label: a, value: b }\n```\n');
  assert.equal(good.status, 0, good.stderr);
  const parsed = JSON.parse(good.stdout);
  assert.equal(parsed[0].total, 1);
  assert.equal(parsed[0].ok, 1);
  assert.equal(parsed[0].blocks[0].type, 'facts');

  const bad = run(['-'], '```dsh-block\ntype: callout\ntitle: unfinished\n');
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /fence is not closed/);
});

test('validate.mjs prints usage and exits 2 without inputs', () => {
  const result = run([]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage:/);
});

test('validate.mjs rejects the 13th valid block in a single reply like the client does', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-blocks-validate-'));
  try {
    const file = join(dir, 'cap.md');
    const blocks = Array.from({ length: 13 }, (_, i) => '```dsh-block\ntype: facts\nitems:\n  - { label: k' + i + ', value: v' + i + ' }\n```');
    writeFileSync(file, blocks.join('\n\n') + '\n', 'utf8');
    const result = run([file, '--json']);
    assert.equal(result.status, 1);
    const blocksOut = JSON.parse(result.stdout)[0].blocks;
    assert.equal(blocksOut.length, 13);
    assert.equal(blocksOut.slice(0, 12).filter(b => !b.ok).length, 0);
    assert.equal(blocksOut[12].ok, false);
    assert.equal(blocksOut[12].code, 'too-many-blocks');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('validate.mjs checks plain auto-detected fences and skips code/math fences like the client', () => {
  const source = [
    '# 回复',
    '',
    '```text',
    'type: facts',
    'items:',
    '  - { label: 状态, value: 正常 }',
    '```',
    '',
    '```python',
    'type: callout',
    '---',
    'not a block',
    '```',
    '',
    '```',
    'type: chart',
    'title: 测试用例',
    'data:',
    '  - { label: A, value: 1 }',
    '  - { label: B, value: 2 }',
    '```',
  ].join('\n') + '\n';
  const result = run(['-', '--json'], source);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const blocks = JSON.parse(result.stdout)[0].blocks;
  assert.equal(blocks.length, 2, JSON.stringify(blocks));
  assert.equal(blocks[0].line, 3);
  assert.equal(blocks[0].ok, true);
  assert.equal(blocks[0].type, 'facts');
  assert.equal(blocks[1].line, 15);
  assert.equal(blocks[1].ok, true);
  assert.equal(blocks[1].type, 'chart');
});

test('validate.mjs keeps explicit dsh-block fences and per-reply cap aligned with auto-detected ones', () => {
  const blocks = Array.from({ length: 13 }, (_, i) => [
    '```',
    'type: facts',
    'items:',
    '  - { label: k' + i + ', value: v' + i + ' }',
    '```',
  ].join('\n'));
  blocks[0] = blocks[0].replace('```', '```dsh-block');
  const result = run(['-', '--json'], blocks.join('\n\n') + '\n');
  assert.equal(result.status, 1);
  const out = JSON.parse(result.stdout)[0].blocks;
  assert.equal(out.length, 13);
  assert.equal(out.slice(0, 12).filter(b => !b.ok).length, 0);
  assert.equal(out[12].code, 'too-many-blocks');
});

test('validate.mjs finds samples nested inside an outer documentation fence', () => {
  const source = [
    '````markdown',
    '```dsh-block',
    'type: facts',
    'items:',
    '  - { label: a, value: b }',
    '```',
    '````',
  ].join('\n') + '\n';
  const result = run(['-', '--json'], source);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const blocks = JSON.parse(result.stdout)[0].blocks;
  assert.equal(blocks.length, 1, JSON.stringify(blocks));
  assert.equal(blocks[0].line, 2);
  assert.equal(blocks[0].type, 'facts');
});

test('validate.mjs recovers a facts payload whose type line was omitted', () => {
  const source = [
    '```dsh-block',
    'title: windows x64 托管能力包适配 · 验收摘要',
    'items:',
    ' - 分支: feat/windows-x64-runtime (本地仓库，未 push)',
    ' - 提交: 4d1e931 · 14 个文件, +291 / -102',
    ' - Typecheck: 0 错误',
    '```',
    '',
    '```',
    'title: 验收清单',
    'items:',
    ' - 分支: feat/windows-x64-runtime',
    ' - Typecheck: 0 错误',
    '```',
  ].join('\n') + '\n';
  const result = run(['-', '--json'], source);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const blocks = JSON.parse(result.stdout)[0].blocks;
  assert.equal(blocks.length, 2, JSON.stringify(blocks));
  assert.equal(blocks[0].type, 'facts');
  assert.equal(blocks[1].type, 'facts');
});

test('validate.mjs does not flag frontmatter or bare table dividers as blocks', () => {
  const source = [
    '```',
    '---',
    'title: demo',
    '---',
    '| a | b |',
    '| --- | --- |',
    '| 1 | 2 |',
    '```',
  ].join('\n') + '\n';
  const result = run(['-', '--json'], source);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.equal(JSON.parse(result.stdout)[0].total, 0);
});
