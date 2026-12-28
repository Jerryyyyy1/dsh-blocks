/* dsh-blocks: styles for the blocks rendered inside chat replies.
 * Every selector is scoped under `.dshb`; colours and type come from host --dsw-* tokens.
 * The two --blk-* literals are deliberate: the light-theme accent is darkened to #3A6CD9
 * so blue text clears AA contrast on white (host deepseek-500 is 4.23:1). */
export const BLOCK_CSS = `
.dshb {
  --blk-accent: var(--dsw-alias-state-business-primary);
  --blk-accent-strong: var(--dsw-alias-state-business-primary);
  --blk-link: var(--dsw-alias-link);
  --blk-muted: var(--dsw-alias-label-secondary);
  --blk-mono: 'SF Mono', 'JetBrains Mono', 'Fira Code', Consolas, 'Liberation Mono', 'PingFang SC', 'Microsoft YaHei';
  --blk-chart-bar: var(--dsw-static-deepseek-200, color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, transparent));
  --blk-chart-bar-hi: var(--dsw-alias-state-business-primary);
  container-type: inline-size;
  container-name: dshb;
  margin: 0;
  font-family: var(--dsw-font-family);
  font-size: 14px;
  line-height: 1.6;
  color: var(--dsw-alias-label-primary);
  text-align: left;
  -webkit-font-smoothing: antialiased;
}
/* The host toggles data-ds-dark-theme on <body>; the design sample used <html>. Support both. */
:root:not([data-ds-dark-theme]) body:not([data-ds-dark-theme]) .dshb { --blk-accent-strong: #3A6CD9; --blk-link: #3A6CD9; }
:root[data-ds-dark-theme] .dshb,
body[data-ds-dark-theme] .dshb {
  --blk-chart-bar: var(--dsw-static-deepseek-800, color-mix(in srgb, var(--dsw-alias-state-business-primary) 32%, transparent));
  --blk-chart-bar-hi: var(--dsw-static-deepseek-400, var(--dsw-alias-state-business-primary));
}
.dshb, .dshb *, .dshb *::before, .dshb *::after { box-sizing: border-box; }
.dshb p { margin: 0; }
.dshb p, .dshb li { text-wrap: pretty; }
.dshb ul, .dshb ol { margin: 0; padding: 0; list-style: none; }
.dshb li { margin: 0; }
.dshb figure { margin: 0; }
.dshb table { border-collapse: collapse; border-spacing: 0; }
.dshb strong { font-weight: 600; }
.dshb code { font-family: var(--blk-mono); }
.dshb svg { display: block; }
.dshb .dshb-sr-only {
  position: absolute;
  width: 1px; height: 1px;
  margin: -1px; padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.dshb .blk-heading {
  margin: 24px 0 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dshb .blk-heading + .blk-metrics,
.dshb .blk-heading + .blk-compare,
.dshb .blk-heading + .blk-timeline,
.dshb .blk-heading + .blk-steps { margin-top: 10px; }
.dshb .blk-source {
  margin: 10px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--blk-muted);
  overflow-wrap: anywhere;
}

/* ── callout ── */
.dshb .blk-callout {
  --tone: var(--dsw-alias-state-business-primary);
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  gap: 11px;
  margin: 22px 0;
  padding: 14px 16px 14px 15px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--tone) 9%, transparent);
}
.dshb .blk-callout[data-tone='success'] { --tone: var(--dsw-alias-state-success-primary); }
.dshb .blk-callout[data-tone='warn'] { --tone: var(--dsw-alias-state-warn-primary); }
.dshb .blk-callout[data-tone='danger'] { --tone: var(--dsw-alias-state-error-primary); }
.dshb .blk-callout[data-tone='note'] { --tone: var(--dsw-alias-state-idle-primary); }
.dshb .callout-icon { width: 18px; height: 18px; margin-top: 1px; color: var(--tone); flex: none; }
.dshb .blk-callout[data-tone='note'] .callout-icon { color: var(--blk-muted); }
.dshb .callout-title {
  display: block;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.55;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dshb .callout-body { margin-top: 2px; font-size: 14px; line-height: 1.68; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dshb .callout-body p { margin: 0; }
.dshb .callout-body strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
.dshb .callout-body code {
  padding: 1.5px 5px;
  border-radius: 5px;
  background: var(--dsw-alias-markdown-inline-code);
  font-size: 12px;
  white-space: nowrap;
}

/* ── metrics ── */
.dshb .blk-metrics {
  display: grid;
  grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr));
  margin: 24px 0;
  padding: 22px 0;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}
.dshb .metric { min-width: 0; padding: 0 20px; border-left: 0.5px solid var(--dsw-alias-border-l2); }
.dshb .metric:first-child { padding-left: 0; border-left: 0; }
.dshb .metric:last-child { padding-right: 0; }
.dshb .metric-label {
  margin-bottom: 10px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--blk-muted);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.dshb .metric-value {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
  font-size: 32px;
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dshb .metric-value[data-long='true'] { font-size: 24px; letter-spacing: -0.01em; }
.dshb .metric-value .mv-num { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.dshb .metric-value .unit {
  font-size: 12px;
  font-weight: 400;
  letter-spacing: 0;
  color: var(--blk-muted);
  flex: none;
}
.dshb .metric-note {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 11px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--blk-muted);
  font-variant-numeric: tabular-nums;
}
.dshb .metric-note .arrow { display: inline-flex; width: 12px; height: 12px; flex: none; }
.dshb .metric-note[data-trend='good'] .arrow { color: var(--dsw-alias-state-success-primary); }
.dshb .metric-note[data-trend='warn'] .arrow { color: var(--dsw-alias-state-warn-primary); }
.dshb .metric-note[data-trend='bad'] .arrow { color: var(--dsw-alias-state-error-primary); }
.dshb .metric-note .note-text { min-width: 0; overflow-wrap: anywhere; }

/* ── chart ── */
.dshb .blk-chart { margin: 28px 0; }
.dshb .chart-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; margin-bottom: 10px; }
.dshb .chart-title { flex: 1 1 auto; min-width: 0; font-size: 14px; font-weight: 600; line-height: 1.5; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dshb .chart-head-right { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin-left: auto; flex: none; }
.dshb .chart-unit { font-size: 12px; color: var(--blk-muted); white-space: nowrap; flex: none; }
.dshb .chart-svg { display: block; width: 100%; height: auto; overflow: visible; }
.dshb .chart-svg text { font-family: var(--dsw-font-family); }
.dshb .chart-svg .grid { stroke: var(--dsw-alias-border-l1); stroke-width: 1; }
.dshb .chart-svg .axis-line { stroke: var(--dsw-alias-border-l2); stroke-width: 1; }
.dshb .chart-svg .ax { font-size: 12px; fill: var(--blk-muted); font-variant-numeric: tabular-nums; }
.dshb .chart-svg .xl { font-size: 12px; fill: var(--blk-muted); text-anchor: middle; font-variant-numeric: tabular-nums; }
.dshb .chart-svg .val { font-size: 12px; font-weight: 500; fill: var(--dsw-alias-label-secondary); text-anchor: middle; font-variant-numeric: tabular-nums; }
.dshb .chart-svg .bar { fill: var(--blk-chart-bar); }
.dshb .chart-svg .bar.hi { fill: var(--blk-chart-bar-hi); }
.dshb .chart-svg .xl.hi { fill: var(--dsw-alias-label-primary); font-weight: 600; }
.dshb .chart-svg .val.hi { fill: var(--dsw-alias-label-primary); font-weight: 600; }
.dshb .chart-svg .line { fill: none; stroke: var(--blk-chart-bar-hi); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.dshb .chart-svg .dot { fill: var(--dsw-alias-bg-base); stroke: var(--blk-chart-bar-hi); stroke-width: 1.5; }
.dshb .chart-svg .dot.hi { fill: var(--blk-chart-bar-hi); stroke: var(--blk-chart-bar-hi); }
.dshb .chart-caption { margin-top: 10px; font-size: 12px; line-height: 1.6; color: var(--blk-muted); overflow-wrap: anywhere; }
.dshb .dshb-chart-tools { display: flex; align-items: center; gap: 4px; }
.dshb :is(.dshb-data-toggle, .dshb-more-btn) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  width: auto;
  height: auto;
  min-height: 0;
  -webkit-appearance: none;
  appearance: none;
  box-shadow: none;
  margin: 0;
  padding: 2px 8px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: transparent;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.5;
  color: var(--blk-muted);
  cursor: pointer;
  transition: color 0.15s var(--ds-ease-in-out), background 0.15s var(--ds-ease-in-out);
}
.dshb :is(.dshb-data-toggle, .dshb-more-btn):hover {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
  border-color: var(--dsw-alias-border-l3);
}
.dshb :is(.dshb-data-toggle, .dshb-more-btn):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dshb :is(.dshb-data-toggle, .dshb-more-btn):disabled { opacity: 0.55; cursor: default; }
.dshb .dshb-data-toggle .chev { transition: transform 0.15s var(--ds-ease-in-out); }
.dshb .dshb-data-toggle[aria-expanded='true'] .chev { transform: rotate(90deg); }
.dshb .dshb-export-status { font-size: 12px; line-height: 1.5; color: var(--blk-muted); }
.dshb .dshb-export-status:empty { display: none; }
.dshb .dshb-more-wrap { position: relative; display: inline-flex; align-items: center; }
.dshb .dshb-more-btn { justify-content: center; padding-left: 5px; padding-right: 5px; }
.dshb .dshb-more-btn svg { display: block; }
.dshb .dshb-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 118px;
  padding: 4px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  box-shadow: 0 10px 24px -14px rgba(0, 0, 0, 0.35);
}
.dshb .dshb-menu-item {
  display: block;
  width: 100%;
  margin: 0;
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: none;
  -webkit-appearance: none;
  appearance: none;
  box-shadow: none;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.dshb .dshb-menu-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dshb .dshb-menu-item:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
  background: var(--dsw-alias-interactive-bg-hover);
}
.dshb .dshb-menu-item:disabled { opacity: 0.55; cursor: default; }
.dshb .dshb-chart-data {
  margin-top: 8px;
  padding-top: 6px;
  max-height: 276px;
  overflow: auto;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-border-l3) transparent;
  border-radius: 4px;
}
.dshb .dshb-chart-data:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dshb .dshb-chart-data table { display: table; width: 100%; margin: 0; border-collapse: collapse; font-size: 12px; line-height: 1.5; }
.dshb .dshb-chart-data th {
  padding: 5px 8px 6px 0;
  border: 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
  background: transparent;
  text-align: left;
  font-size: 12px;
  font-weight: 500;
  color: var(--blk-muted);
  white-space: nowrap;
}
.dshb .dshb-chart-data td {
  padding: 5px 8px 5px 0;
  border: 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
  vertical-align: top;
  overflow-wrap: anywhere;
  white-space: normal;
}
.dshb .dshb-chart-data tr:last-child td { border-bottom: 0; }
.dshb .dshb-chart-data .num { text-align: right; padding-right: 0; white-space: nowrap; color: var(--dsw-alias-label-primary); font-weight: 500; }

/* ── table ── */
.dshb .blk-table { margin: 28px 0; }
.dshb .blk-table figcaption {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--blk-muted);
}
.dshb .blk-table figcaption b { font-weight: 500; color: var(--dsw-alias-label-secondary); }
.dshb .tbl-hint { font-size: 12px; white-space: nowrap; flex: none; }
.dshb .tbl-scroll {
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-border-l3) transparent;
  border-radius: 6px;
}
.dshb .tbl-scroll::-webkit-scrollbar { height: 8px; }
.dshb .tbl-scroll::-webkit-scrollbar-track { background: transparent; }
.dshb .tbl-scroll::-webkit-scrollbar-thumb { background: var(--dsw-alias-border-l3); border-radius: 999px; }
.dshb .tbl-scroll::-webkit-scrollbar-thumb:hover { background: var(--dsw-alias-border-l4); }
.dshb .tbl-scroll:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dshb .tbl-scroll table {
  display: table;
  width: 100%;
  min-width: 430px;
  margin: 0;
  border-collapse: collapse;
  text-align: left;
  font-size: 14px;
  line-height: 1.5;
}
.dshb .tbl-scroll th {
  padding: 0 14px 9px;
  border: 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l3);
  background: transparent;
  font-size: 12px;
  font-weight: 500;
  color: var(--blk-muted);
  white-space: nowrap;
  vertical-align: bottom;
}
.dshb .tbl-scroll td {
  padding: 12px 14px;
  border: 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  vertical-align: middle;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.dshb .tbl-scroll th:first-child,
.dshb .tbl-scroll td:first-child { padding-left: 2px; }
.dshb .tbl-scroll th:last-child,
.dshb .tbl-scroll td:last-child { padding-right: 2px; }
.dshb .tbl-scroll tbody td:first-child { color: var(--dsw-alias-label-primary); font-weight: 500; }
.dshb .tbl-scroll tbody tr:last-child td { border-bottom: 0; }
.dshb .tbl-scroll tbody tr { transition: background 0.12s var(--ds-ease-in-out); }
.dshb .tbl-scroll tbody tr:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dshb .tbl-scroll .num { text-align: right; }
.dshb .tbl-scroll .ctr { text-align: center; }
.dshb .tbl-scroll td code {
  padding: 1.5px 6px;
  border-radius: 5px;
  background: var(--dsw-alias-markdown-inline-code);
  color: var(--dsw-alias-label-secondary);
  font: 500 12px/1.5 var(--blk-mono);
  white-space: nowrap;
}
.dshb .tbl-scroll td strong { color: var(--dsw-alias-label-primary); }

/* ── timeline ── */
.dshb .blk-timeline {
  display: grid;
  grid-template-columns: repeat(var(--count, 4), minmax(0, 1fr));
  column-gap: 18px;
  margin: 24px 0;
}
.dshb .tl-event { position: relative; padding-top: 36px; min-width: 0; }
.dshb .tl-event::before {
  content: '';
  position: absolute;
  top: 22px; left: 0; right: -18px;
  height: 1px;
  background: var(--dsw-alias-border-l2);
}
.dshb .tl-event:last-child::before { display: none; }
.dshb .tl-event::after {
  content: '';
  position: absolute;
  top: 18px; left: 0;
  width: 9px; height: 9px;
  border: 1.5px solid var(--dsw-alias-border-l4);
  border-radius: 50%;
  background: var(--dsw-alias-bg-base);
}
.dshb .tl-event[data-state='done']::after { background: var(--dsw-alias-label-tertiary); border-color: var(--blk-muted); }
.dshb .tl-event[data-state='active']::after {
  background: var(--blk-accent);
  border-color: var(--blk-accent);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--blk-accent) 18%, transparent);
}
.dshb .tl-time {
  position: absolute;
  top: 0; left: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
  font-size: 12px;
  line-height: 16px;
  letter-spacing: 0.01em;
  color: var(--blk-muted);
  font-variant-numeric: tabular-nums;
}
.dshb .tl-event[data-state='active'] .tl-time { color: var(--dsw-alias-label-primary); font-weight: 600; }
.dshb .tl-title { display: block; font-size: 14px; font-weight: 500; line-height: 1.45; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dshb .tl-desc { display: block; margin-top: 3px; font-size: 12px; line-height: 1.55; color: var(--blk-muted); overflow-wrap: anywhere; }

/* ── compare ── */
.dshb .blk-compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 24px 0;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg, 16px);
  overflow: hidden;
}
.dshb .cmp-col { padding: 18px 20px 16px; min-width: 0; }
.dshb .cmp-col + .cmp-col { border-left: 0.5px solid var(--dsw-alias-border-l2); }
.dshb .cmp-col[data-pick='true'] { background: color-mix(in srgb, var(--blk-accent) 3.5%, transparent); }
.dshb .cmp-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.dshb .cmp-title { font-size: 14px; font-weight: 600; line-height: 1.5; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dshb .cmp-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--blk-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  flex: none;
}
.dshb .cmp-badge i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; flex: none; }
.dshb .cmp-badge[data-tone='good'] {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dshb .cmp-badge[data-tone='good'] i { background: var(--dsw-alias-state-success-primary); }
.dshb .cmp-points { margin: 0; padding: 0; list-style: none; }
.dshb .cmp-points li {
  position: relative;
  margin: 0;
  padding: 4px 0 4px 20px;
  font-size: 14px;
  line-height: 1.65;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshb .cmp-points li svg { position: absolute; left: 0; top: 9px; width: 13px; height: 13px; color: var(--dsw-alias-state-success-primary); }
.dshb .cmp-col[data-pick='false'] .cmp-points li svg { color: var(--blk-muted); }
.dshb .cmp-foot {
  margin: 12px 0 0;
  padding-top: 11px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  font-size: 12px;
  line-height: 1.55;
  color: var(--blk-muted);
  overflow-wrap: anywhere;
}
.dshb .cmp-foot b { font-weight: 500; color: var(--dsw-alias-label-secondary); }

/* ── steps ── */
.dshb .blk-steps { margin: 22px 0; padding: 0; list-style: none; }
.dshb .step {
  position: relative;
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  column-gap: 14px;
  margin: 0;
  padding: 0 0 18px;
}
.dshb .step::before {
  content: '';
  position: absolute;
  left: 11.5px; top: 27px; bottom: 3px;
  width: 1px;
  background: var(--dsw-alias-border-l2);
}
.dshb .step:last-child { padding-bottom: 0; }
.dshb .step:last-child::before { display: none; }
.dshb .step-mark {
  display: grid;
  place-items: center;
  width: 24px; height: 24px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 50%;
  background: var(--dsw-alias-bg-base);
  color: var(--blk-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  position: relative;
  z-index: 1;
}
.dshb .step[data-state='done'] .step-mark {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent);
  color: var(--dsw-alias-state-success-primary);
}
.dshb .step[data-state='done'] .step-mark svg { width: 13px; height: 13px; }
.dshb .step[data-state='active'] .step-mark {
  border-color: transparent;
  background: var(--blk-accent-strong);
  color: var(--dsw-alias-label-on-color);
}
:root[data-ds-dark-theme] .dshb .step[data-state='active'] .step-mark,
body[data-ds-dark-theme] .dshb .step[data-state='active'] .step-mark { color: var(--dsw-alias-bg-base); }
.dshb .step-body { padding-top: 0; min-width: 0; }
.dshb .step-title { display: block; font-size: 14px; font-weight: 500; line-height: 1.6; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dshb .step[data-state='pending'] .step-title { color: var(--dsw-alias-label-secondary); }
.dshb .step-desc { display: block; margin-top: 2px; font-size: 14px; line-height: 1.62; color: var(--blk-muted); overflow-wrap: anywhere; }

/* ── progress ── */
.dshb .blk-progress { margin: 22px 0; display: flex; flex-direction: column; gap: 16px; }
.dshb .prg { min-width: 0; }
.dshb .prg-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 7px; }
.dshb .prg-label { font-size: 14px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dshb .prg-value { flex: none; font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-primary); white-space: nowrap; }
.dshb .prg-value .unit { margin-left: 1px; font-size: 12px; font-weight: 400; color: var(--blk-muted); }
.dshb .prg-track { height: 6px; border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover); overflow: hidden; }
.dshb .prg-fill { display: block; height: 100%; border-radius: inherit; background: var(--blk-accent-strong); transition: width 0.25s var(--ds-ease-in-out); }
.dshb .prg[data-tone='good'] .prg-fill { background: var(--dsw-alias-state-success-primary); }
.dshb .prg[data-tone='warn'] .prg-fill { background: var(--dsw-alias-state-warn-primary); }
.dshb .prg[data-tone='bad'] .prg-fill { background: var(--dsw-alias-state-error-primary); }
.dshb .prg-note { margin-top: 6px; font-size: 12px; line-height: 1.6; color: var(--blk-muted); overflow-wrap: anywhere; }

/* ── facts (key / value) ── */
.dshb .blk-facts { margin: 22px 0; padding: 0; }
.dshb .fact { display: grid; grid-template-columns: minmax(76px, 30%) minmax(0, 1fr); column-gap: 16px; padding: 9px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }
.dshb .fact:first-child { border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dshb .fact dt { margin: 0; font-size: 12px; line-height: 1.7; color: var(--blk-muted); overflow-wrap: anywhere; }
.dshb .fact dd { margin: 0; font-size: 14px; line-height: 1.6; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dshb .fact dd code { padding: 1.5px 5px; border-radius: 5px; background: var(--dsw-alias-markdown-inline-code); font-size: 12px; white-space: nowrap; }
.dshb .fact dt code, .dshb .fact dt strong { color: var(--dsw-alias-label-secondary); }

/* ── matrix (four quadrants) ── */
.dshb .blk-matrix { margin: 22px 0; }
.dshb .mx-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 16px); overflow: hidden; }
.dshb .mx-cell { min-width: 0; padding: 14px 16px 14px; }
.dshb .mx-cell:nth-child(2), .dshb .mx-cell:nth-child(4) { border-left: 0.5px solid var(--dsw-alias-border-l2); }
.dshb .mx-cell:nth-child(3), .dshb .mx-cell:nth-child(4) { border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dshb .mx-cell-title { font-size: 14px; font-weight: 600; line-height: 1.5; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dshb .mx-points { margin: 6px 0 0; padding: 0; list-style: none; }
.dshb .mx-points li { position: relative; margin: 2px 0; padding-left: 12px; font-size: 12px; line-height: 1.6; color: var(--blk-muted); overflow-wrap: anywhere; }
.dshb .mx-points li::before { content: ''; position: absolute; left: 2px; top: 0.7em; width: 4px; height: 4px; border-radius: 50%; background: var(--dsw-alias-border-l4); }
.dshb .mx-axis-row { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 10px; font-size: 12px; line-height: 1.5; color: var(--blk-muted); }

/* ── fallback ── */
.dshb .dshb-fallback-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin: 0 0 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--dsw-alias-label-secondary);
}
.dshb .dshb-fallback-note .dot {
  width: 6px; height: 6px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-warn-primary);
  flex: none;
}

/* ── mid-width: 5–6 metrics move to three columns; dense timelines stack ── */
@container dshb (min-width: 561px) and (max-width: 780px) {
  .dshb .blk-metrics[data-count='5'],
  .dshb .blk-metrics[data-count='6'] { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 16px; }
  .dshb .blk-metrics[data-count='5'] .metric:nth-child(3n + 1),
  .dshb .blk-metrics[data-count='6'] .metric:nth-child(3n + 1) { padding-left: 0; border-left: 0; }
  .dshb .blk-metrics[data-count='5'] .metric:nth-child(3n),
  .dshb .blk-metrics[data-count='6'] .metric:nth-child(3n) { padding-right: 0; }
  .dshb .blk-metrics[data-count='5'] .metric:nth-child(n + 4),
  .dshb .blk-metrics[data-count='6'] .metric:nth-child(n + 4) { padding-top: 16px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
}

@container dshb (min-width: 561px) and (max-width: 820px) {
  .dshb .blk-timeline.is-dense { grid-template-columns: 1fr; row-gap: 0; margin: 20px 0; }
  .dshb .blk-timeline.is-dense .tl-event { padding: 0 0 18px 24px; }
  .dshb .blk-timeline.is-dense .tl-event::before { top: 12px; bottom: -4px; left: 3px; right: auto; width: 1px; height: auto; }
  .dshb .blk-timeline.is-dense .tl-event:last-child::before { display: none; }
  .dshb .blk-timeline.is-dense .tl-event::after { top: 5px; left: 0; }
  .dshb .blk-timeline.is-dense .tl-time { position: static; display: block; margin-bottom: 2px; }
}

/* ── narrow container: the chat column itself decides ── */
@container dshb (max-width: 560px) {
  .dshb .blk-callout { padding: 13px 14px; border-radius: 12px; }

  .dshb .blk-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 20px 0; row-gap: 22px; }
  .dshb .metric { padding: 0 16px; }
  .dshb .metric:nth-child(odd) { padding-left: 0; border-left: 0; }
  .dshb .metric:nth-child(even) { padding-right: 0; }
  .dshb .metric:nth-child(n + 3) { padding-top: 22px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
  .dshb .metric:nth-child(3) { padding-left: 0; }
  .dshb .metric-value { font-size: 28px; }
  .dshb .metric-value[data-long='true'] { font-size: 20px; }

  .dshb .blk-timeline { grid-template-columns: 1fr; row-gap: 0; margin: 20px 0; }
  .dshb .tl-event { padding: 0 0 18px 24px; }
  .dshb .tl-event::before { top: 12px; bottom: -4px; left: 3px; right: auto; width: 1px; height: auto; }
  .dshb .tl-event:last-child::before { display: none; }
  .dshb .tl-event::after { top: 5px; left: 0; }
  .dshb .tl-time { position: static; display: block; margin-bottom: 2px; }

  .dshb .blk-compare { grid-template-columns: 1fr; }
  .dshb .cmp-col { padding: 16px 16px 14px; }
  .dshb .cmp-col + .cmp-col { border-left: 0; border-top: 0.5px solid var(--dsw-alias-border-l2); }

  .dshb .mx-cell { padding: 12px 12px; }
  .dshb .fact { column-gap: 12px; grid-template-columns: minmax(64px, 34%) minmax(0, 1fr); }

  .dshb .blk-table figcaption { flex-wrap: wrap; }
  .dshb .tbl-scroll table { min-width: 460px; }
}

@media (prefers-reduced-motion: reduce) {
  .dshb *, .dshb *::before, .dshb *::after { transition-duration: 0.001ms !important; animation-duration: 0.001ms !important; }
}

/* 设置页可选固定配色：auto 时完全跟随宿主，light/dark 显式覆盖本卡片内变量。 */
:root .dshb[data-dshb-theme="light"], body .dshb[data-dshb-theme="light"] {
  --dsw-alias-bg-base: #ffffff;
  --dsw-alias-bg-layer-1: #f7f8fa;
  --dsw-alias-label-primary: #1f2329;
  --dsw-alias-label-secondary: #646a73;
  --dsw-alias-label-tertiary: #8f959e;
  --dsw-alias-label-on-color: #ffffff;
  --dsw-alias-border-l1: #e5e6eb;
  --dsw-alias-border-l2: #e5e6eb;
  --dsw-alias-border-l3: #dee0e3;
  --dsw-alias-border-l4: #c9cdd4;
  --dsw-alias-interactive-bg-hover: #f2f3f5;
  --dsw-alias-markdown-inline-code: #eef0f3;
  --dsw-alias-state-business-primary: #3a6cd9;
  --dsw-alias-link: #3a6cd9;
  --dsw-alias-state-success-primary: #1e8e5a;
  --dsw-alias-state-warn-primary: #b87618;
  --dsw-alias-state-error-primary: #d14242;
  --dsw-static-deepseek-200: #dce6fb;
  --dsw-static-deepseek-400: #7aa0ef;
}
:root .dshb[data-dshb-theme="dark"], body .dshb[data-dshb-theme="dark"] {
  --dsw-alias-bg-base: #1b1c1f;
  --dsw-alias-bg-layer-1: #25262b;
  --dsw-alias-label-primary: #e5e6eb;
  --dsw-alias-label-secondary: #a9aeb8;
  --dsw-alias-label-tertiary: #7d828c;
  --dsw-alias-label-on-color: #16171a;
  --dsw-alias-border-l1: #33343a;
  --dsw-alias-border-l2: #3a3b42;
  --dsw-alias-border-l3: #42434b;
  --dsw-alias-border-l4: #4e5058;
  --dsw-alias-interactive-bg-hover: #2e2f35;
  --dsw-alias-markdown-inline-code: #2c2d33;
  --dsw-alias-state-business-primary: #6b96f5;
  --dsw-alias-link: #6b96f5;
  --dsw-alias-state-success-primary: #3ec98a;
  --dsw-alias-state-warn-primary: #e2a93b;
  --dsw-alias-state-error-primary: #ef6b6b;
  --dsw-static-deepseek-200: #2a3b66;
  --dsw-static-deepseek-400: #5b82e8;
}
`;
