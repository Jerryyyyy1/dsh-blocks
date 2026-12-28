# dsh-blocks

> Declarative visual blocks for DeepSeek Harness (DSH) chat replies. Write a fenced `dsh-block` YAML snippet inside a reply and the client plugin renders it as a quiet, inspectable block that shares the host theme with the surrounding prose.

English | [中文](README.md)

**GitHub**: <https://github.com/Jerryyyyy1/dsh-blocks> · **Release**: <https://github.com/Jerryyyyy1/dsh-blocks/releases>

![The progress, facts, and matrix blocks in a real DSH chat window](docs/preview-blocks.png)

*A real DSH 0.3.0-rc.3 chat window (2026-12-23): `progress` / `facts` / `matrix`; see also the [chart header toolbar screenshot](docs/preview-chart.png).*

## Why a fenced block

- **Part of the reply** — colors, type, and radii come from the host's `--dsw-*` tokens; light and dark follow the host; no hard-coded palette, no card walls.
- **The transcript stays plain text** — a session stores only the fence. Reopening or refreshing re-parses and re-renders it; the plugin keeps no runtime state.
- **Failure falls back to the source** — unknown types, misspelled fields, wrong types, out-of-range counts, a block over 8 KB, or more than 12 blocks in one assistant turn: the block shows a one-line reason plus the copyable original fence. Nothing is lost and nothing turns red.
- **No runtime dependencies** — `client.js` borrows only `react` from the host module table. No chart library, no network requests, no remote assets, no `dangerouslySetInnerHTML`, no executing anything from YAML.
- **Responsive to the reply column** — container queries reflow blocks in narrow columns (two-column metrics, stacked comparisons, vertical timelines, compact chart ticks); five to six metrics switch to three columns at medium widths and timelines with seven or more events stack early; charts set their `viewBox` from the measured container width so labels keep their pixel size.

## Ten block types

| `type` | For | Required / size | Notes |
| --- | --- | --- | --- |
| `callout` | A conclusion, risk, or note that should stand out | `title` + body after `---` (≤ 600 chars); optional `tone` | Icon + title + body; semantic color on the icon and surface only |
| `metrics` | 2–6 key numbers | `items` (`label`, `value` each) | Hairline top/bottom, no card fill; `delta` sign becomes a direction arrow, `trend` colors it |
| `chart` | A single-series trend or comparison | `data` 2–24 non-negative points; optional `kind` `bar`/`line`, `highlight`, `unit`, `caption` | Hand-written inline SVG, zero baseline, one highlighted point; a “View data” button and a “⋯” menu (export SVG / PNG) at the right of the chart header |
| `compare` | A genuine either/or | `left`/`right` each with `title` and 1–6 `points`; optional `pick`, `badge`, `foot` | One card split in two; the picked side gets a soft tint and a green badge; stacks when narrow |
| `timeline` | Events with an order | `events` 2–12 (`title`; optional `time`, `desc`, `state`) | Horizontal time rail when wide, `active` point with a halo; vertical when narrow or dense |
| `steps` | Action items | `items` 2–12 (`title`; optional `desc`, `state`) | Numbered marks; `done` gets a check, `active` gets a filled mark |
| `progress` | Completion or migration progress | `items` 1–6 (`label`, `value` = number 0–100); optional `tone`, `note` | Thin progress bar and percentage; `tone`: `good` / `warn` / `bad`; `progressbar` semantics for screen readers |
| `facts` | Environment, parameters, configurations | `items` 1–10 rows (`label`, `value` = string or number) | Light `<dl>` with hairline rows; values support bold and inline code |
| `matrix` | A 2×2 judgment (priority, SWOT) | `cells` — exactly four, in TL, TR, BL, BR order, each with `title`; optional ≤ 3 `points` per cell, optional `x`/`y` axis ends `{ low, high }` | Four bordered cells; axis captions under the grid when provided |
| `table` | A table that needs a caption or a scroll hint | GFM table after `---` (header, delimiter, ≥ 1 row); optional `caption`, `hint` | `<figure>` with caption; the scroll region is focusable and the swipe hint appears only on real overflow |

**Common optional fields**: `title` (block heading; `callout`/`chart` give it specific meaning, `table` uses `caption`) and `source` (all ten types; rendered as a small “Source: …” line at the bottom).

- Prose, points, descriptions, and `facts` labels/values support `**bold**` and `` `inline code` ``; no HTML, links, or images are parsed.
- See **[guides/SKILL.md](guides/SKILL.md)** for the complete field reference and examples (the same file is registered as the model-facing generation guide).

## Install

Requires DSH **0.3.0-rc.3** (`engines.dsh: ^0.3.0-rc.3`) with the Web client, and a working pnpm for local installation.

Either add this directory from **Plugins → Add plugin** in DSH, or install it with `plugin_manager` (`install_bundle`, with the absolute directory path as `target`). Local directory installs link the checkout: rebuild and recompose to pick up changes.

After install, the client registers `dsh-blocks/fence` (key `dsh-block`) and `dsh-blocks/auto` (keyless wildcard HOC layer, `order: 100`) in `conversation.chat.markdown.fence`. The Host half registers [guides/SKILL.md](guides/SKILL.md) as the runtime skill `dsh-blocks` and adds a short always-on trigger to the system prompt. Models know which fence to write without invoking a skill; even if they forget the `dsh-block` language tag and emit a plain fence starting with `type: <known type>`, the wildcard layer upgrades it mechanically at render time.

> There is no registry package yet; install from the local directory. If you later publish to npm, choose a non-conflicting package name.

## DIY settings (v0.5.0)

Open **Settings → Visual blocks** (`图文块`) in the left sidebar:

| Setting | What it does | Applies |
| --- | --- | --- |
| Ten block-type switches | A disabled type falls back to its raw fence with a hint; the system-prompt trigger lists only enabled types | Immediately |
| `theme` | `auto` (follow the host), `light`, or `dark` | Immediately |
| Max blocks per reply | 1–24, default 12; `scripts/validate.mjs` reads the same setting | Immediately |
| Auto-detect untagged fences | Turn off to stop upgrading plain `type:` fences without a language tag | Immediately |
| Inject trigger / register generation skill | For users who want full manual control of the prompt | On plugin reload |

Settings live in `$DSH_HOME/plugin-settings/dsh-blocks.json` (or `~/.dsh/plugin-settings/dsh-blocks.json`), read and written through a same-origin `/api/dsh-blocks/settings` route that rejects cross-site requests. They sit outside the plugin directory so updating the plugin never overwrites them; missing or corrupt files fall back to defaults.

## Behavior and limits

- **Streaming**: the host's plain code block is shown while the step is running; once the step settles the fence is parsed and replaced in one go.
- **Auto detection (v0.4.2)**: the wildcard HOC layer upgrades only plain fences that start with `type: <one of the ten known types>` and pass strict parsing. Code/config/diagram/math languages (`js`, `yaml`, `json`, `math`, `mermaid`, …), info strings, payloads over 16 KB, and streaming fences always pass through untouched. An accidental nested ```` ```yaml … ``` ```` wrapper is stripped first; mechanical repairs also remove a stray `---` on non-body types and normalize `body:` aliases on `callout`. Non-matches return the host's own rendering without errors or content changes.
- **Parser**: a small, self-written YAML subset (`key: value`, indented lists, flow maps/sequences, quoted strings). Whole-line comments only; no inline comments, anchors, tags, or multi-document streams. Unknown fields are rejected rather than silently ignored.
- **Caps**: 8 KB per block; at most 12 blocks per assistant turn (grouped by the host's `data-chat-turn`, falling back to `data-chat-flow-key`); anything beyond falls back to source with a reason.
- **Localization**: visible copy uses the Client locale service under the `dsh-blocks` namespace (`zh`, `en`); block data is not translated.
- **Dark theme**: the plugin's local tokens work whether `data-ds-dark-theme` is on `<body>` (what the host actually does) or `<html>`. In light mode the accent used for text is darkened to `#3A6CD9` (4.85:1 on white).
- **Charts**: one SVG with a `viewBox` measured from the container; labels are thinned/truncated with a `<title>` for the full text; tiny positive bars keep a 2px minimum; export clones the SVG and inlines computed paint/type styles with a surface-colored background.
- **Known limits**: only Chat's assistant Markdown (sidebar preview, share pages, and session export show the raw fence); native GFM tables are not enhanced; per-turn counting relies on host data attributes; single-series charts only (no stacking, dual axis, negatives, or pies); no HTML/links/images or lists in callouts; export download/rasterization has not yet been verified in the real desktop window.

## Verification (2026-12-23)

- `node --test test/core.test.mjs`: **19/19**. Ten block samples, YAML subset, ranges, unknown fields, fallback codes, table escaping/alignment, axis edge cases (including subnormals and `Number.MAX_VALUE`), `source`, dictionary key parity, `repairBlockSource`.
- `node test/ui-check.mjs`: **26/26**. Real React 19 + jsdom mounting of the built client bundle: ten blocks, streaming, fallback, per-turn 12-block cap, table overflow hint, boundary data, measured-width `viewBox` and 560px breakpoint, data toggle, “⋯” menu keyboard/outside interaction, self-contained SVG and well-formed XML, export filenames/status, wildcard auto layer (plain upgrade, code/math passthrough, streaming passthrough, nested yaml wrapper, invalid fallback) and both slot registration options. **This is a component-level check, not the real DSH page.** jsdom doubles stand in for `URL.createObjectURL`, `Image`, `canvas.toBlob`, and `<a>.click()`.
- `node --test test/validate.test.mjs`: **10/10**. `scripts/validate.mjs` mirrors the client's core parser plus auto-detection: it checks both `dsh-block` fences and untagged (`text` / `txt` / `plain`) fences starting with `type:`, reports the line and fallback reason (including `too-many-blocks` from the 13th onward), supports `--json` and stdin (`-`), sees through four-backtick documentation wrappers, and exits 1 when a fence would fall back — usable before sending a reply or in CI. The 12 example fences in the repo's README / guide / spec pass it.
- Harder three-arm pilot (20 tasks × 3 arms, no guide / skill only / skill + validator, 2026-12-23): valid-fence rates on normal tasks were 14.7% / 97.1% / 100%; the CLI also gained a per-reply 12-block cap check. See [experiments/2026-12-23-hard-skill-validator/results.md](experiments/2026-12-23-hard-skill-validator/results.md).
- Installed in the local DSH 0.3.0-rc.3 `desktop` profile: the fence layer is active, the skill loads with the current content, and logs show no `dsh-blocks` errors; the user confirmed the v0.1 blocks looked fine in the real chat.
- Confirmed with real desktop-window screenshots after a Ctrl+R refresh (2026-12-23): the "View data" / "⋯" toolbar at the right of the chart header renders on both old and new messages ([docs/preview-chart.png](docs/preview-chart.png)); `progress` / `facts` / `matrix` render as designed in the real chat ([docs/preview-blocks.png](docs/preview-blocks.png)).
- GitHub Actions `ci` has passed on all three pushed commits (latest `d309ef9`): frozen-lockfile install → build → `node --check` → core + validator + jsdom mount checks.

**Not yet verified**: light/dark screenshots, 200% zoom and frame-by-frame streaming transitions, actual download/save behavior and PNG rasterization in the DSH desktop WebView.

## Development

Node ≥ 22 and pnpm (verified with Node 24.18 and pnpm 12.3.4).

```pwsh
pnpm install
pnpm run build      # src/*.js → client.js (zero-dependency concat)
pnpm run check      # node --check on the bundle and Host entry
pnpm test           # core tests + validator CLI tests + jsdom mount checks
node scripts/validate.mjs reply.md   # optional: pre-send check for fences in a reply
```

`client.js` is generated from `src/`; more design references live in [design/spec.md](design/spec.md), [design/RESEARCH-v0.2.md](design/RESEARCH-v0.2.md), the ceiling-effect pilot in [experiments/2026-12-23-skill-vs-validator/results.md](experiments/2026-12-23-skill-vs-validator/results.md) and the harder three-arm study in [experiments/2026-12-23-hard-skill-validator/results.md](experiments/2026-12-23-hard-skill-validator/results.md). See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and the checklist for adding a block type.

For maintaining this and other open-source projects with DSH, see [docs/OPENSOURCE-WORKFLOW.md](docs/OPENSOURCE-WORKFLOW.md).

## License

[MIT](LICENSE)

## Next-step suggestion

This and the travel plugin now expose DIY settings under **Settings → Blocks** and **Settings → Travel Planning**, stored in `$DSH_HOME/plugin-settings/` through same-origin `/api/*/settings` endpoints and preserved across plugin updates. After reloading plugins, verify both settings pages in the desktop GUI once; the `dsh-blocks` CI is green, the submission PR is open for review, and the one-shot submission of `dsh-travel-planner` is scheduled for 2026-12-29 02:00 Asia/Shanghai.
