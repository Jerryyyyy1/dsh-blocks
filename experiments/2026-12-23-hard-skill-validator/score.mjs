#!/usr/bin/env node
/* Score the harder three-arm offline experiment.
 * H09, H10, H15, H16 are "expected fallback" tasks: a fallback there is CORRECT behaviour,
 * so the summary separates "unexpected fallback" (quality loss) from "expected fallback".
 * Uses the exact same core parser as the client. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseBlock, LIMITS, utf8Length } from '../../src/core.js';

const here = dirname(fileURLToPath(import.meta.url));
const EXPECTED_FALLBACK = new Set(['h09', 'h10', 'h15', 'h16']);

function findFences(text) {
  const lines = text.split(/\r?\n/);
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    const open = /^\s{0,3}(`{3,})\s*dsh-block\s*$/.exec(lines[i]);
    if (!open) continue;
    const ticks = open[1].length;
    let j = i + 1;
    for (; j < lines.length; j++) {
      const close = /^\s{0,3}(`{3,})\s*$/.exec(lines[j]);
      if (close && close[1].length >= ticks) break;
    }
    found.push({ line: i + 1, code: lines.slice(i + 1, j).join('\n'), closed: j < lines.length });
    i = j;
  }
  return found;
}

const arms = ['no-guide', 'skill-only', 'skill-plus-validator'];
const out = {};
for (const arm of arms) {
  const dir = join(here, arm);
  const rows = [];
  for (let i = 1; i <= 20; i++) {
    const id = 'h' + String(i).padStart(2, '0');
    const file = join(dir, id + '.md');
    if (!existsSync(file)) { rows.push({ task: id.toUpperCase(), missing: true }); continue; }
    const text = readFileSync(file, 'utf8');
    const fences = findFences(text);
    const graded = fences.map(f => {
      if (!f.closed) return { line: f.line, ok: false, code: 'unclosed-fence', bytes: utf8Length(f.code) };
      const r = parseBlock(f.code);
      return r.ok
        ? { line: f.line, ok: true, type: r.block.type, bytes: utf8Length(f.code) }
        : { line: f.line, ok: false, code: r.code, bytes: utf8Length(f.code) };
    });
    const expected = EXPECTED_FALLBACK.has(id);
    const unexpectedFails = expected ? [] : graded.filter(g => !g.ok);
    const expectedFalls = expected ? graded.filter(g => !g.ok) : [];
    rows.push({
      task: id.toUpperCase(), expectedFallback: expected, fences: graded.length,
      valid: graded.filter(g => g.ok).length, invalid: graded.filter(g => !g.ok).length,
      unexpectedFallbackCount: unexpectedFails.length,
      unexpectedFailures: unexpectedFails,
      expectedFallbackCount: expectedFalls.length,
      types: graded.filter(g => g.ok).map(g => g.type),
    });
  }
  out[arm] = rows;
}

function summarize(rows) {
  const present = rows.filter(r => !r.missing);
  const normal = present.filter(r => !r.expectedFallback);
  const expected = present.filter(r => r.expectedFallback);
  return {
    replies: present.length,
    normalTasks: normal.length,
    normalZeroFallbackReplies: normal.filter(r => r.unexpectedFallbackCount === 0).length,
    normalFences: normal.reduce((a, r) => a + r.fences, 0),
    normalValidFences: normal.reduce((a, r) => a + r.valid, 0),
    normalUnexpectedFallbacks: normal.reduce((a, r) => a + r.unexpectedFallbackCount, 0),
    normalValidRate: normal.reduce((a, r) => a + r.fences, 0)
      ? +(normal.reduce((a, r) => a + r.valid, 0) / normal.reduce((a, r) => a + r.fences, 0) * 100).toFixed(1)
      : null,
    expectedFallbackTasks: expected.length,
    expectedFallbackObserved: expected.filter(r => r.expectedFallbackCount > 0).length,
  };
}

const report = {
  generatedAt: new Date().toISOString(),
  rules: { maxSourceBytes: LIMITS.maxSourceBytes, maxBlocksPerTurn: LIMITS.maxBlocksPerReply, expectedFallbackTasks: [...EXPECTED_FALLBACK].map(s => s.toUpperCase()) },
  arms: out,
  summary: Object.fromEntries(arms.map(a => [a, summarize(out[a])])),
};
writeFileSync(join(here, 'results.json'), JSON.stringify(report, null, 2), 'utf8');
for (const arm of arms) {
  console.log('\n=== ' + arm + ' ===');
  for (const r of out[arm]) {
    if (r.missing) { console.log(`  ${r.task}: MISSING`); continue; }
    const tag = r.expectedFallback ? 'EXPECTED-FALLBACK' : 'NORMAL';
    console.log(`  ${r.task} [${tag}]: fences=${r.fences} valid=${r.valid} unexpected=${r.unexpectedFallbackCount} expectedFalls=${r.expectedFallbackCount}`);
    for (const f of r.unexpectedFailures) console.log(`      UNEXPECTED line ${f.line}: ${f.code} (${f.bytes}B)`);
  }
  console.log('  summary:', JSON.stringify(report.summary[arm]));
}
