#!/usr/bin/env node
/* Pre-send validator for dsh-block fences in Markdown files.
 *
 *   node scripts/validate.mjs reply.md [more.md ...]
 *   node scripts/validate.mjs -            # read Markdown from stdin
 *   node scripts/validate.mjs reply.md --json
 *
 * Exit code 0 when every dsh-block fence parses with the same core the client uses;
 * 1 when any fence would fall back; 2 for usage / file errors.
 * It validates syntax and limits only — it does not check whether numbers are true.
 */
import { readFileSync } from 'node:fs';
import { parseBlock, LIMITS } from '../src/core.js';
import { ZH } from '../src/locales.js';

const args = process.argv.slice(2);
const json = args.includes('--json');
const inputs = args.filter(arg => arg !== '--json');

if (inputs.length === 0) {
  console.error('usage: node scripts/validate.mjs <file.md | -> [more.md ...] [--json]');
  process.exit(2);
}

function reasonText(info) {
  const key = 'reason.' + (info.code || 'generic');
  let template = ZH[key] || ZH['reason.generic'];
  for (const [name, value] of Object.entries(info.params || {})) {
    template = template.replace('{' + name + '}', String(value));
  }
  return template;
}

/** Find top-level ```dsh-block fences; an unclosed fence is reported as an error too. */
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
    const code = lines.slice(i + 1, j).join('\n');
    found.push({ line: i + 1, code, closed: j < lines.length });
    i = j;
  }
  return found;
}

let anyFailure = false;
const reports = [];

for (const name of inputs) {
  let text;
  try {
    text = readFileSync(name === '-' ? 0 : name, 'utf8');
  } catch (error) {
    console.error('cannot read ' + (name === '-' ? 'stdin' : name) + ': ' + error.message);
    process.exit(2);
  }
  const fences = findFences(text);
  let validInReply = 0;
  const blocks = fences.map(fence => {
    if (!fence.closed) {
      return { file: name, line: fence.line, ok: false, code: 'unclosed-fence', message: 'fence is not closed' };
    }
    const parsed = parseBlock(fence.code);
    if (parsed.ok) {
      validInReply += 1;
      if (validInReply > LIMITS.maxBlocksPerReply) {
        const message = reasonText({ code: 'too-many-blocks', params: { max: LIMITS.maxBlocksPerReply } });
        return { file: name, line: fence.line, ok: false, code: 'too-many-blocks', message };
      }
      return { file: name, line: fence.line, ok: true, type: parsed.block.type };
    }
    return { file: name, line: fence.line, ok: false, code: parsed.code, message: reasonText(parsed) };
  });
  const failed = blocks.filter(block => !block.ok);
  if (failed.length) anyFailure = true;
  reports.push({ file: name, total: blocks.length, ok: blocks.length - failed.length, failed: failed.length, blocks });
  if (!json) {
    for (const block of failed) console.log(`${block.file}:${block.line}: ${block.message}`);
    console.log(`${name}: ${blocks.length} dsh-block fence(s), ${failed.length} will fall back`);
  }
}

if (json) console.log(JSON.stringify(reports, null, 2));
process.exit(anyFailure ? 1 : 0);
