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
