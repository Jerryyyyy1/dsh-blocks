/* dsh-blocks auto layer: optional HOC upgrade of ordinary Markdown fences.
 * No React and no DOM here so the same detection code runs in node tests and client.js. */

export const AUTO_FENCE_MAX_BYTES = 16384;

const BLOCK_HEAD = /^[ \t]*type:[ \t]*["']?(callout|metrics|chart|compare|timeline|steps|progress|facts|matrix|table)["']?[ \t]*(?:#.*)?$/;

const CODE_SIGNALS = [
  // programming languages / shell / config (plain / txt / text are intentionally
  // allowed: unlabeled or plain-text fences are how many models emit blocks)
  /^(?:js|javascript|jsx|ts|typescript|tsx|py|python|sh|bash|zsh|powershell|ps1|cmd|bat|shell|html|css|scss|less|json|jsonc|yaml|yml|toml|ini|xml|sql|go|rust|rs|java|kt|kotlin|swift|c|cpp|c\+\+|csharp|cs|php|rb|ruby|lua|r|scala|dart|elixir|hs|haskell|clj|clojure|dockerfile|docker|makefile|make|cmake|gradle|nginx|apache|diff|patch|gitignore|env|dotenv|graphql|gql|proto|solidity|vue|svelte|astro|markdown|md|log|csv)$/i,
  // fences with info string like "js title=..." or "python {1,3}"
  /^(?:js|javascript|jsx|ts|typescript|tsx|py|python|sh|bash|html|css|json|yaml|yml|sql|go|rust|java|cpp|diff|patch)\b/i,
  // data / diagram / math fences that are intentionally not dsh-blocks
  /^(?:mermaid|plantuml|dot|graphviz|svg|math|latex|tex|katex|ascii|drawio|csv|tsv)$/i,
];

function isCodeLang(lang) {
  const s = String(lang == null ? '' : lang).trim();
  if (!s) return false;
  return CODE_SIGNALS.some(re => re.test(s));
}

function isBlockLang(lang) {
  const s = String(lang == null ? '' : lang).trim().toLowerCase();
  return s === 'dsh-block' || s === 'dsh-blocks' || s === 'dshb' || s === 'dsh_blocks';
}

const PAYLOAD_HEAD = /^[ \t]*(?:title|caption|items|data|events|cells|left|right|x|y|kind|tone|hint|source)[ \t]*:/;

/** Conservative check for a structured block whose `type:` line was omitted.
 *  Requires a block header key plus at least one unmistakable payload shape, so
 *  arbitrary prose or YAML snippets still pass through the host untouched. */
function looksLikeBlockPayload(s) {
  const lines = s.replace(/\r\n?/g, '\n').split('\n');
  const firstIdx = lines.findIndex(line => line.trim() && !line.trim().startsWith('#'));
  if (firstIdx < 0) return false;
  const first = lines[firstIdx];
  // A leading `---` is frontmatter or a bare table divider, not a block header.
  if (!PAYLOAD_HEAD.test(first)) return false;
  const body = lines.slice(firstIdx).join('\n');
  if (/^[ \t]*\|[ \t]*:?-{1,}:?[ \t]*\|/m.test(body)) return true;
  if (/^[ \t]*left[ \t]*:/m.test(body) && /^[ \t]*right[ \t]*:/m.test(body)) return true;
  if (/^[ \t]*-[ \t]*\{[^}]*\bvalue[ \t]*:/m.test(body)) return true;
  if (/^[ \t]*-[ \t]+(?:label|title)[ \t]*:/m.test(body)) return true;
  const pairs = body.match(/^[ \t]*-[ \t]+[^:\s][^:]*:[ \t]*/gm) || [];
  return pairs.length >= 2;
}

function utf8Length(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).length;
  let bytes = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** Decide whether a plain fence should be offered to the dsh-block parser.
 *  Returns true for dsh-block* fences, unlabeled/text blocks whose very first
 *  non-empty line looks like `type: <known block type>`, or unambiguous block
 *  payloads whose `type:` line was omitted.
 *  Other language fences and prose never change. */
export function shouldAutoDetect(code, lang, meta) {
  const s = String(code == null ? '' : code);
  const l = String(lang == null ? '' : lang).trim();
  const m = String(meta == null ? '' : meta).trim();
  if (isBlockLang(l)) return true;
  if (m && /dsh-?blocks?/i.test(m)) return true;
  if (isCodeLang(l)) return false;
  if (l && l.length > 20) return false;
  if (utf8Length(s) > AUTO_FENCE_MAX_BYTES) return false;
  const body = unwrapAutoFence(s);
  const first = body.replace(/^\r?\n/, '').split(/\r?\n/, 1)[0] || '';
  return BLOCK_HEAD.test(first) || looksLikeBlockPayload(body);
}

/** Strip fenced-code wrappers accidentally left inside a `type: ...` body.
 *  Only applied to auto-detected blocks, where the model may emit a nested
 *  ```yaml / ``` fence around the block payload. */
export function unwrapAutoFence(code) {
  const lines = String(code == null ? '' : code).replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length < 3) return code;
  if (!/^[ \t]*```[ \t]*[\w-]*[ \t]*$/.test(lines[0])) return code;
  if (lines[lines.length - 1].trim() !== '```') return code;
  return lines.slice(1, -1).join('\n');
}
