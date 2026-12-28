# Changelog

All notable changes to `dsh-blocks`. Dates are local (Asia/Shanghai).

## 0.5.0 — 2026-12-28

### Added

- **DIY settings page** at **Settings → 图文块** (`settings.section` + `settings.section.icon`): ten per-type switches, `theme` (`auto`/`light`/`dark`), `maxBlocksPerReply` (1–24), auto-detection toggle, and toggles for the system-prompt trigger and skill registration. Changes take effect immediately in the client except the last two host-side options (reload the plugin).
- Settings persist in `$DSH_HOME/plugin-settings/dsh-blocks.json` via a same-origin `/api/dsh-blocks/settings` GET/POST route with cross-site rejection and strict validation; `scripts/validate.mjs` now reads the same per-reply cap.

### Tests

- `test/settings.test.mjs` (5 cases) and `test/ui-check.mjs` settings page/live-options checks added; `npm test` 40/40 node tests + 29/29 UI checks, `npm run check` green.

## Unreleased — 2026-12-28

### Fixed

- A `dsh-block` fence without the required `type:` line no longer falls back with `缺少必填字段 type`: `src/core.js:inferBlockType` recovers the type from unambiguous structure for all ten types before strict parsing, and `repairFactShorthand` normalises `- 键: 值` / `- { 键: 值 }` shorthand into `facts` items.
- `parseYaml` now accepts Unicode field keys (e.g. `分支:`, `覆盖率:`). Previously such keys became plain strings, breaking Chinese `facts` payloads.
- `src/auto.js:shouldAutoDetect` upgrades plain fences carrying an unambiguous typeless block payload, matching what `scripts/validate.mjs` checks. Code, diagram, math and ordinary prose fences still pass through untouched.
- Edge cases found in follow-up debugging: quoted shorthand keys (`"分支": main`), a leading UTF-8 BOM, and CRLF payloads now parse cleanly; frontmatter and bare table dividers are no longer misdetected as blocks by `validate.mjs`; empty shorthand values still report `missing-field`, and oversized payloads skip repair work before failing `too-large`.

### Tests

- `test/core.test.mjs` **25/25**, `test/validate.test.mjs` **10/10**, `test/ui-check.mjs` **26/26**, `pnpm run check` green. The real fallback sample (a `title:` + 7 Chinese `items:` payload) now validates and renders as a `facts` block.

## Unreleased — 2026-12-24

### Fixed

- `scripts/validate.mjs` now mirrors the client's L2 auto-detection instead of only explicit `dsh-block` fences: plain (or `text` / `txt` / `plain`) fences whose first line is `type: <known type>` go through the same `shouldAutoDetect` / `unwrapAutoFence` / `parseBlock` path, while code, config, diagram and math fences stay skipped. It also understands CRLF input and four-backtick documentation wrappers around sample fences, and shares the per-reply 12-block cap across both kinds.
- `src/auto.js` no longer excludes `text` / `txt` / `plain` language tags from auto-detection, matching how plain-text code fences are commonly emitted for block payloads.

### Added

- `scripts/sync-check.mjs` — post-push check comparing local `HEAD` with the remote branch via `gh api` and reporting the GitHub Actions status for that commit (`--wait` up to 3 minutes, `--json` for machines). Documented in `docs/OPENSOURCE-WORKFLOW.md`.

### Tests

- `test/core.test.mjs` **21/21** (+ `shouldAutoDetect` and `unwrapAutoFence`), `test/validate.test.mjs` **10/10** (+ auto-detected fences, mixed explicit/plain per-reply cap, nested documentation wrapper), `test/ui-check.mjs` **26/26**, `pnpm run build` → `client.js` 104115 bytes (101.7 KiB), `pnpm run check` green; all 12 example fences in README / guide / spec validate cleanly.

## 0.4.2 — 2026-12-24

### Added

- **Native-level auto invocation (L1 + L2 + L3)**. The goal is that models use structured blocks as naturally as built-in Markdown, without remembering to load a skill or type a language tag:
  - **L1 (always-on system prompt trigger)**: `index.js` registers `ui:dsh-blocks-trigger` in `conversation.systemPrompt.fragments`, a compact always-active section with the ten types, the fence syntax, and a 3-line "when to use" table. Verified by toggling the plugin off/on via `plugin_manager.set_plugin(target: "include:dsh-blocks")` and confirming the fragment disappears and returns in the assembled system prompt.
  - **L2 (keyless wildcard render layer)**: `src/auto.js` + `src/view.js:AutoFenceLayer` register a second `conversation.chat.markdown.fence` option `dsh-blocks/auto` (no `key`, `order: 100`) that wraps the host's renderer as a higher-order component. Plain fences starting with `type: <one of the ten known types>` are mechanically upgraded to blocks at render time, even when the model forgot the `dsh-block` language tag; code/config/diagram/math languages, info strings, payloads over 16 KB, and streaming fences pass through untouched. An accidental nested ```` ```yaml … ``` ```` wrapper is stripped once before parsing; non-matches return the host's own `children` unchanged.
  - **L3 (mechanical repair)**: `src/core.js:repairBlockSource` (called inside `parseBlock`) strips stray `---` separators on non-body types, normalizes `body:` aliases on `callout`, and unwraps nested fences, so common model slips render instead of falling back.
- `guides/SKILL.md` rewritten around the 3-line decision table (callout / metrics / chart / compare / timeline / steps / progress / facts / matrix / table), with a compact field cheat sheet, examples, and a fallback checklist.

### Fixed

- `AutoFenceLayer` no longer double-repairs plain fences (parse once through `parseBlock`, pass the unwrapped source to `BlockFence`) while still unwrapping an accidental nested `yaml` fence.

### Tests

- `test/core.test.mjs` **19/19** (+ `repairBlockSource`), `test/ui-check.mjs` **26/26** (+ auto layer upgrade/passthrough/repair and both registration options), `scripts/validate.mjs` **5/5**, `pnpm run build` → `client.js` 104024 bytes (101.6 KiB), `pnpm run check` green.

## 0.4.1 — 2026-12-23

### Fixed

- Chart controls were hard to find in the live chat: moved the “查看数据 / View data” toggle and the “⋯” overflow menu from a small muted row below the caption into a hairline “ghost button” toolbar at the right of the chart header (next to the unit; wraps below the title in narrow columns). The expanded data table stays below the chart. A fresh chart message shows the toolbar immediately; old messages may keep their previous Markdown DOM until the window is refreshed.
- The header is now always rendered for charts (even without a title or unit) so the toolbar never disappears.

### Added

- `scripts/validate.mjs` — a pre-send / CI validator that scans Markdown for `dsh-block` fences with the same core parser as the client, reports the line and fallback reason, supports `--json` and stdin (`-`), and exits 1 when any fence would fall back. Four tests in `test/validate.test.mjs`; wired into `pnpm test` / `pnpm run validate`.

### Docs

- `design/index.html` now shows all ten block types (added `progress`, `matrix`, `facts` samples + their source snippets and narrow-screen styles); the design check passes 5 states × 2 sizes.
- Real DSH window screenshots added as `docs/preview-blocks.png` and `docs/preview-chart.png`, embedded in both READMEs; real-page Ctrl+R refresh confirmed the chart header toolbar on old and new messages.
- Pilot experiment `experiments/2026-12-23-skill-vs-validator/` (skill-only vs skill + validator, 5 tasks per arm): both arms 100% valid fences — ceiling effect; see `results.md`.
- GitHub Actions CI passed on all three pushed commits (latest `d309ef9`).

### Fixed

- `scripts/validate.mjs` now counts valid fences per document and reports `too-many-blocks` from the 13th onward, matching the client's 12-block per-turn cap; added a 13-block regression test (core+validator tests now 23/23).

### Research

- Harder three-arm offline experiment (`experiments/2026-12-23-hard-skill-validator/`, 20 tasks × 3 arms): normal-task fence validity 14.7% (no guide) / 97.1% (skill only) / 100% (skill + validator), 28 extra validator runs for one avoided fallback. Conclusion: keep the skill, keep the CLI, do not ship a resident DSH validator tool yet.

## 0.4.0 — 2026-12-23

### Added

- Three new block types (now ten in total):
  - `progress` — 1–6 progress rows (`label`, `value` 0–100, optional `tone` / `note`), thin bars, `progressbar` semantics.
  - `facts` — 1–10 key/value rows (`label`, `value`), light `<dl>` with hairline separators.
  - `matrix` — a 2×2 grid of exactly four cells in TL/TR/BL/BR order, optional ≤ 3 points per cell and optional `x` / `y` axis ends.
- Repository test setup: `devDependencies` (React 19, jsdom) and scripts `build` / `test` / `check`; the component mount check now lives in `test/ui-check.mjs` and resolves its own paths.
- Open-source materials: MIT `LICENSE`, Chinese + English README, `CONTRIBUTING.md`, this changelog, `.gitignore`, and a GitHub Actions CI workflow.

### Changed

- `guides/SKILL.md` documents the ten types, selection table, examples and limits.
- Plugin metadata (`locale/*.json`, `package.json`) advertises ten types and MIT licensing.
- Build output grew to about 95 KB (`client.js`) with the three new blocks and their styles.

## 0.3.0 — 2026-12-23

### Added

- Chart export: `导出 SVG` and `导出 PNG` in an overflow “⋯” menu on every chart.
  - Exported SVG clones the live SVG, inlines computed fill/stroke/type properties and adds a surface-colored background rectangle; self-contained and well-formed XML.
  - PNG rasterizes through `Image` and a 2× `<canvas>`.
  - Accessible menu: `aria-haspopup="menu"`, `aria-expanded`, `role="menu"` / `menuitem`, focus moved to the first item, arrow/Home/End navigation, Escape closes and returns focus, outside click or Tab closes, busy state and `role="status"` result text.
- Fixed a duplicate `xmlns` attribute when serializing the cloned chart SVG.

## 0.2.0 — 2026-12-23

### Added

- Chart “View data” disclosure: exact-value table with `aria-expanded`, `role="region"`, keyboard focus.
- Native `<title>` tooltips on bars and line points; minimum 2px height for tiny positive bars.
- Common optional `source` field across all block types (rendered as a small “Source: …” footer).
- Details: `text-wrap: pretty`, thin scrollbars with `scrollbar-color`, focus-visible rings on controls, reduced-motion transitions off.

### Fixed

- Axis generation for subnormal magnitudes no longer loops forever, and near-`Number.MAX_VALUE` inputs fall back to a finite single interval.
- Dark-theme tokens now match `data-ds-dark-theme` on `<body>` (host behavior) as well as `<html>`.
- Six metrics switch to three columns at 561–780px; timelines with seven or more events stack at 561–820px.
- Screen readers now hear “up” / “down” for metric deltas instead of only the unsigned number.
- Chart SVG uses a measured `viewBox` width, so label text no longer scales below 12px or doubles across the 560px breakpoint.
- Unknown-field errors are reported explicitly instead of silently ignored.

## 0.1.0 — 2026-12-23

### Added

- First installable version: seven block types (`callout`, `metrics`, `chart`, `compare`, `timeline`, `steps`, `table`), a self-written YAML-subset parser with strict validation, streaming fallback to the host code block, and failure fallback with a reason line.
- Theme tokens, container-query reflow, light/dark support, `zh`/`en` client dictionaries, accessibility roles, per-turn 12-block cap, 8 KB / item caps.
- DSH client integration through the `conversation.chat.markdown.fence` slot (key `dsh-block`); Host half registering the `dsh-blocks` runtime skill.
- Zero-dependency build (`scripts/build.mjs`) and Node tests for the parser/geometry helpers.
