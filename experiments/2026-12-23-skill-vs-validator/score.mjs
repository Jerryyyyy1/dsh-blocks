#!/usr/bin/env node
/* Score the 2026-12-23 skill-only vs skill+validator pilot.
 * Reads p1..p5.md from both arms, extracts top-level ```dsh-block fences with the same scanner
 * as scripts/validate.mjs, and grades every fence with src/core.js parseBlock. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseBlock } from '../../src/core.js';

const here = dirname(fileURLToPath(import.meta.url));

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

const arms = ['skill-only', 'skill-plus-validator'];
const out = {};
for (const arm of arms) {
  const dir = join(here, arm);
  const rows = [];
  for (let i = 1; i <= 5; i++) {
    const file = join(dir, `p${i}.md`);
    if (!existsSync(file)) { rows.push({ task: 'P' + i, missing: true }); continue; }
    const text = readFileSync(file, 'utf8');
    const fences = findFences(text);
    const graded = fences.map(f => {
      if (!f.closed) return { line: f.line, ok: false, code: 'unclosed-fence' };
      const r = parseBlock(f.code);
      return r.ok ? { line: f.line, ok: true, type: r.block.type } : { line: f.line, ok: false, code: r.code };
    });
    rows.push({
      task: 'P' + i, fences: fences.length, valid: graded.filter(g => g.ok).length,
      invalid: graded.filter(g => !g.ok).length, types: graded.filter(g => g.ok).map(g => g.type),
      failures: graded.filter(g => !g.ok), zeroFallbackReply: graded.every(g => g.ok),
    });
  }
  out[arm] = rows;
}

function summarize(rows) {
  const present = rows.filter(r => !r.missing);
  const total = present.reduce((a, r) => a + r.fences, 0);
  const valid = present.reduce((a, r) => a + r.valid, 0);
  const invalid = present.reduce((a, r) => a + r.invalid, 0);
  return {
    replies: present.length, repliesWithZeroFallback: present.filter(r => r.zeroFallbackReply).length,
    fences: total, valid, invalid, validRate: total ? +(valid / total * 100).toFixed(1) : null,
  };
}

const report = { arms: out, summary: Object.fromEntries(arms.map(a => [a, summarize(out[a])])) };
writeFileSync(join(here, 'results.json'), JSON.stringify(report, null, 2), 'utf8');
for (const arm of arms) {
  console.log(`\n${arm}`);
  for (const r of out[arm]) {
    if (r.missing) { console.log(`  ${r.task}: missing`); continue; }
    console.log(`  ${r.task}: fences=${r.fences} valid=${r.valid} invalid=${r.invalid} types=[${r.types.join(', ')}] zeroFallback=${r.zeroFallbackReply}`);
    for (const f of r.failures) console.log(`      FAIL line ${f.line}: ${f.code}`);
  }
  console.log('  summary:', JSON.stringify(report.summary[arm]));
}
