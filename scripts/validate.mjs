#!/usr/bin/env node
/* Pre-send validator for dsh-blocks fences in Markdown files.
 *
 *   node scripts/validate.mjs reply.md [more.md ...]
 *   node scripts/validate.mjs -            # read Markdown from stdin
 *   node scripts/validate.mjs reply.md --json
 *
 * Exit code 0 when every fence the client would render as a block parses cleanly;
 * 1 when any such fence would fall back; 2 for usage / file errors.
 * It mirrors both client layers: explicit `dsh-block` fences and the keyless auto
 * layer that upgrades plain fences starting with `type: <known type>`.
 * It validates syntax and limits only — it does not check whether numbers are true.
 */
import { readFileSync } from 'node:fs';
import { parseBlock } from '../src/core.js';
import { shouldAutoDetect, unwrapAutoFence } from '../src/auto.js';
import { ZH } from '../src/locales.js';
import { readSettings } from '../src/settings-api.mjs';

// 与客户端一致：每条回复最多几个块来自「设置 → 图文块」，默认 12。
const maxBlocksPerReply = readSettings().maxBlocksPerReply;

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

/** Parse one Markdown fence opening line into its info string and fence length. */
function fenceOpen(line, minTicks = 3) {
  const match = /^[ \t]{0,3}(`+)[ \t]*([^\r\n]*?)[ \t]*\r?$/.exec(line);
  if (!match) return null;
  const ticks = match[1].length;
  if (ticks < minTicks) return null;
  return { mark: '`', ticks, info: match[2].trim() };
}

function tildeFenceOpen(line) {
  const match = /^[ \t]{0,3}(~{3,})[ \t]*([^\r\n]*?)[ \t]*\r?$/.exec(line);
  if (!match) return null;
  return { mark: '~', ticks: match[1].length, info: match[2].trim() };
}

/** Split a fence info string into the language token and its metadata. */
function fenceMeta(info) {
  const parts = info.split(/\s+/).filter(Boolean);
  return { lang: parts[0] || '', meta: parts.slice(1).join(' ') };
}

/** Find outer fences that contain at least one block candidate, then walk their
 *  inner lines. Handling nested outer fences (````markdown wrapping ```dsh-block)
 *  keeps documentation samples visible without mistaking prose for a block.
 *  An unclosed candidate fence is reported as an error too. */
function findFences(text) {
  const lines = text.split(/\r?\n/);
  const found = [];

  function scan(start, end, baseLine) {
    for (let i = start; i < end; i++) {
      const open = fenceOpen(lines[i]) || tildeFenceOpen(lines[i]);
      if (!open) continue;
      const { lang, meta } = fenceMeta(open.info);
      let j = i + 1;
      for (; j < end; j++) {
        const close = /^[ \t]{0,3}(`+|~{3,})[ \t]*\r?$/.exec(lines[j]);
        if (close && close[1][0] === open.mark && close[1].length >= open.ticks) break;
      }
      const closed = j < end;
      const bodyLines = lines.slice(i + 1, closed ? j : end);
      let inner = -1;
      for (let k = 0; k < bodyLines.length; k++) {
        const innerOpen = fenceOpen(bodyLines[k]) || tildeFenceOpen(bodyLines[k]);
        if (!innerOpen) continue;
        const innerLang = fenceMeta(innerOpen.info).lang;
        if (/^dsh-?blocks?$/i.test(innerLang) || shouldAutoDetect(bodyLines.slice(k + 1).join('\n'), innerLang, '')) {
          inner = k;
          break;
        }
      }
      if (inner >= 0) {
        // Outer fence is a documentation wrapper; scan its content with line numbers intact.
        scan(i + 1 + inner, closed ? j : end, baseLine + i);
      } else {
        const body = bodyLines.join('\n');
        const isExplicit = /^dsh-?blocks?$/i.test(lang) || /(?:^|\s)dsh-?blocks?(?:\s|$|=)/i.test(meta);
        if (isExplicit || shouldAutoDetect(body, lang, meta)) {
          found.push({ line: baseLine + i, code: isExplicit ? body : unwrapAutoFence(body), closed });
        }
      }
      if (closed) i = j;
    }
  }

  scan(0, lines.length, 1);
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
    const blockType = parsed.ok ? parsed.block.type : undefined;
    if (parsed.ok) {
      validInReply += 1;
      if (validInReply > maxBlocksPerReply) {
        const message = reasonText({ code: 'too-many-blocks', params: { max: maxBlocksPerReply } });
        return { file: name, line: fence.line, ok: false, code: 'too-many-blocks', message };
      }
      return { file: name, line: fence.line, ok: true, type: blockType };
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
