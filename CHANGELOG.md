# Changelog

All notable changes to `dsh-blocks`. Dates are local (Asia/Shanghai).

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
