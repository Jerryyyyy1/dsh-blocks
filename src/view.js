/* dsh-blocks view: plain React.createElement components (no JSX, no other imports). */

const REASON_CODES = new Set([
  'not-text', 'too-large', 'missing-field', 'unknown-type', 'missing-body', 'body-not-allowed',
  'out-of-range', 'invalid-field', 'too-long', 'unknown-field', 'yaml-syntax', 'table-format',
  'too-many-blocks', 'render-failed', 'parse-failed',
]);

export function createView(React, t) {
  const h = React.createElement;
  const useIsoLayoutEffect = React.useLayoutEffect || React.useEffect;
  const replyGroups = new WeakMap();

  /* ───────────── tiny inline syntax: **bold** and `code` ───────────── */

  function inlineNodes(text, keyPrefix) {
    const nodes = [];
    const re = /\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;
    let last = 0;
    let m;
    let n = 0;
    while ((m = re.exec(text))) {
      if (m.index > last) nodes.push(text.slice(last, m.index));
      if (m[1] !== undefined) nodes.push(h('strong', { key: keyPrefix + 'b' + n }, m[1]));
      else nodes.push(h('code', { key: keyPrefix + 'c' + n }, m[2]));
      last = m.index + m[0].length;
      n++;
    }
    if (last < text.length) nodes.push(text.slice(last));
    return nodes;
  }

  function richText(text, keyPrefix) {
    const nodes = [];
    const lines = String(text).split('\n');
    lines.forEach((line, i) => {
      if (i) nodes.push(h('br', { key: keyPrefix + 'br' + i }));
      for (const node of inlineNodes(line, keyPrefix + 'l' + i + '_')) nodes.push(node);
    });
    return nodes;
  }

  /* ───────────── icons ───────────── */

  function CalloutIcon({ tone }) {
    const common = {
      className: 'callout-icon', viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': true, focusable: 'false',
    };
    if (tone === 'success') {
      return h('svg', common,
        h('circle', { cx: 10, cy: 10, r: 8, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M6.4 10.2l2.3 2.3 4.9-5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }
    if (tone === 'warn') {
      return h('svg', common,
        h('path', { d: 'M10 3.3 17.1 16H2.9L10 3.3Z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M10 8v3.6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('circle', { cx: 10, cy: 13.6, r: 0.9, fill: 'currentColor' }));
    }
    if (tone === 'danger') {
      return h('svg', common,
        h('circle', { cx: 10, cy: 10, r: 8, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M7.2 7.2l5.6 5.6M12.8 7.2l-5.6 5.6', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }));
    }
    return h('svg', common,
      h('circle', { cx: 10, cy: 10, r: 8, stroke: 'currentColor', strokeWidth: 1.6 }),
      h('circle', { cx: 10, cy: 6.6, r: 0.95, fill: 'currentColor' }),
      h('path', { d: 'M10 9.2v4.6', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }));
  }

  function TrendArrow({ down }) {
    return h('svg', { viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': true, focusable: 'false' },
      h('path', {
        d: down ? 'M6 2v8M3 7l3 3 3-3' : 'M6 10V2M3 5l3-3 3 3',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
  }

  function PointIcon({ picked }) {
    return h('svg', { viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true, focusable: 'false' },
      h('path', {
        d: picked ? 'M3 7.2l2.6 2.6L11 4.4' : 'M3.5 7h7',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
  }

  function StepCheck() {
    return h('svg', { viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true, focusable: 'false' },
      h('path', { d: 'M3 7.2l2.6 2.6L11 4.4', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }));
  }

  /* ───────────── chart geometry ───────────── */

  function charWidth(ch, fontSize) {
    const cp = ch.codePointAt(0);
    const wide = (cp >= 0x2e80 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0xf900 && cp <= 0xfaff)
      || (cp >= 0xff00 && cp <= 0xffef) || (cp >= 0x3000 && cp <= 0x303f);
    return wide ? fontSize : fontSize * 0.56;
  }

  function textWidth(text, fontSize) {
    let w = 0;
    for (const ch of String(text)) w += charWidth(ch, fontSize);
    return w;
  }

  function fitLabel(text, maxWidth, fontSize) {
    if (textWidth(text, fontSize) <= maxWidth) return { text, truncated: false };
    const ellipsis = '…';
    const room = maxWidth - textWidth(ellipsis, fontSize);
    let out = '';
    let w = 0;
    for (const ch of String(text)) {
      const cw = charWidth(ch, fontSize);
      if (w + cw > room) break;
      out += ch;
      w += cw;
    }
    return { text: out + ellipsis, truncated: true };
  }

  function pickXLabels(n, slot, hi, minGap) {
    const keep = new Set();
    const step = Math.max(1, Math.ceil(minGap / slot));
    for (let i = 0; i < n; i += step) keep.add(i);
    if (hi >= 0) keep.add(hi);
    const beforeLast = [...keep].filter(i => i !== n - 1).sort((a, b) => a - b);
    const lastKept = beforeLast.length ? beforeLast[beforeLast.length - 1] : -Infinity;
    if ((n - 1) - lastKept >= step * 0.75) keep.add(n - 1);
    if (hi >= 0) {
      for (const i of [...keep]) {
        if (i !== hi && Math.abs(i - hi) * slot < minGap * 0.75) keep.delete(i);
      }
    }
    return { keep, step };
  }

  function chartSvg(block, W) {
    // W is the measured CSS pixel width, so the viewBox maps 1:1 and 12px labels stay 12px.
    const wide = W > 560;
    const H = wide ? 232 : 210;
    const m = wide ? { l: 36, r: 8, t: 28, b: 36 } : { l: 26, r: 4, t: 36, b: 34 };
    const plotL = m.l;
    const plotR = W - m.r;
    const plotT = m.t;
    const plotB = H - m.b;
    const data = block.data;
    const n = data.length;
    const maxValue = Math.max(0, ...data.map(d => d.value));
    const axis = axisFor(maxValue, wide ? 4 : 2);
    const slot = (plotR - plotL) / n;
    const y = value => plotB - (value / axis.yMax) * (plotB - plotT);
    const hi = block.highlight ? data.findIndex(d => d.label === block.highlight) : -1;
    const children = [];
    const tipText = d => d.label + t('list.colon') + formatNumber(d.value) + (block.unit ? ' ' + block.unit : '');

    axis.ticks.forEach((tick, k) => {
      const yy = y(tick);
      children.push(h('line', {
        key: 'grid' + k, className: k === 0 ? 'axis-line' : 'grid',
        x1: plotL, x2: plotR, y1: yy, y2: yy,
      }));
      children.push(h('text', {
        key: 'ax' + k, className: 'ax', x: plotL - 6, y: yy + 4, textAnchor: 'end',
      }, formatNumber(tick)));
    });

    if (block.kind === 'line') {
      const pts = data.map((d, i) => [plotL + slot * (i + 0.5), y(d.value)]);
      children.push(h('polyline', {
        key: 'line', className: 'line', points: pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
      }));
      data.forEach((d, i) => {
        const isHi = i === hi;
        const r = isHi ? 5 : (slot < 14 ? 2.4 : 3.3);
        children.push(h('circle', {
          key: 'dot' + i, className: isHi ? 'dot hi' : 'dot', cx: pts[i][0], cy: pts[i][1], r,
        }, h('title', { key: 't' }, tipText(d))));
      });
    } else {
      const barW = Math.min(wide ? 64 : 48, Math.max(2, slot * 0.5));
      data.forEach((d, i) => {
        const cx = plotL + slot * (i + 0.5);
        const trueTop = y(d.value);
        const rawHeight = plotB - trueTop;
        if (rawHeight <= 0.02) return;
        // Keep very small positive values visible; the exact value stays in the title tooltip and the data table.
        const height = Math.max(rawHeight, 2);
        const top = plotB - height;
        const x0 = cx - barW / 2;
        const x1 = cx + barW / 2;
        const r = Math.min(5, barW / 2, height);
        const dPath = 'M' + x0.toFixed(2) + ' ' + plotB + ' V' + (top + r).toFixed(2)
          + ' Q' + x0.toFixed(2) + ' ' + top.toFixed(2) + ' ' + (x0 + r).toFixed(2) + ' ' + top.toFixed(2)
          + ' H' + (x1 - r).toFixed(2)
          + ' Q' + x1.toFixed(2) + ' ' + top.toFixed(2) + ' ' + x1.toFixed(2) + ' ' + (top + r).toFixed(2)
          + ' V' + plotB + ' Z';
        children.push(h('path', { key: 'bar' + i, className: i === hi ? 'bar hi' : 'bar', d: dPath },
          h('title', { key: 't' }, tipText(d))));
      });
    }

    const showAllValues = slot >= (wide ? 34 : 30);
    data.forEach((d, i) => {
      if (!showAllValues && i !== hi) return;
      const cx = plotL + slot * (i + 0.5);
      const cy = y(d.value);
      const ty = block.kind === 'line' ? cy - 9 : cy - 7;
      children.push(h('text', {
        key: 'val' + i, className: i === hi ? 'val hi' : 'val', x: cx.toFixed(1), y: ty.toFixed(1), textAnchor: 'middle',
      }, formatNumber(d.value)));
    });

    const minGap = wide ? 44 : 38;
    const picked = pickXLabels(n, slot, hi, minGap);
    data.forEach((d, i) => {
      if (!picked.keep.has(i)) return;
      const cx = plotL + slot * (i + 0.5);
      const fitted = fitLabel(d.label, Math.max(16, picked.step * slot - 6), 12);
      children.push(h('text', {
        key: 'xl' + i, className: i === hi ? 'xl hi' : 'xl', x: cx.toFixed(1), y: plotB + 20, textAnchor: 'middle',
      }, fitted.text, fitted.truncated ? h('title', { key: 'title' }, d.label) : null));
    });

    return h('svg', {
      className: 'chart-svg', viewBox: '0 0 ' + W + ' ' + H,
      role: 'img', 'aria-label': block.aria, focusable: 'false',
    }, ...children);
  }

  /* ───────────── chart export (SVG / PNG) ───────────── */

  function sanitizeFileName(text) {
    const cleaned = String(text || '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 60);
    return cleaned || 'chart';
  }

  function resolveExportBackground(el) {
    try {
      let node = el;
      while (node && node.nodeType === 1) {
        const bg = window.getComputedStyle(node).backgroundColor;
        if (bg && bg !== 'transparent' && !/^rgba\(0,\s*0,\s*0,\s*0\)$/.test(bg)) return bg;
        node = node.parentElement;
      }
    } catch (error) { /* fall through to a theme default */ }
    try {
      const dark = document.documentElement.hasAttribute('data-ds-dark-theme')
        || (document.body && document.body.hasAttribute('data-ds-dark-theme'));
      return dark ? '#151517' : '#ffffff';
    } catch (error) { return '#ffffff'; }
  }

  /**
   * Clone the rendered SVG and write each element's computed paint/type properties inline.
   * The exported file must not depend on host CSS variables or .dshb rules to look right.
   */
  function serializeChartSvg(svgEl, background) {
    const clone = svgEl.cloneNode(true);
    // XMLSerializer adds the SVG namespace itself; setting xmlns here too produces a duplicate attribute.
    const vb = (svgEl.getAttribute('viewBox') || '0 0 640 232').split(/\s+/).map(Number);
    const width = vb[2] > 0 ? vb[2] : 640;
    const height = vb[3] > 0 ? vb[3] : 232;
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const originals = [svgEl, ...svgEl.querySelectorAll('*')];
    const clones = [clone, ...clone.querySelectorAll('*')];
    const props = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
      'font-family', 'font-size', 'font-weight', 'text-anchor', 'letter-spacing', 'font-variant-numeric'];
    for (let i = 0; i < originals.length; i++) {
      const orig = originals[i];
      const target = clones[i];
      if (!target || target.nodeType !== 1) continue;
      try {
        const cs = window.getComputedStyle(orig);
        for (const prop of props) {
          const value = cs.getPropertyValue(prop);
          if (value) target.style.setProperty(prop, value);
        }
      } catch (error) { /* keep the SVG usable even if a style cannot be read */ }
    }
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', '0');
    rect.setAttribute('y', '0');
    rect.setAttribute('width', String(width));
    rect.setAttribute('height', String(height));
    rect.setAttribute('fill', background || '#ffffff');
    clone.insertBefore(rect, clone.firstChild);
    const serializer = typeof XMLSerializer === 'function' ? new XMLSerializer() : null;
    const svg = serializer ? serializer.serializeToString(clone) : clone.outerHTML;
    return { svg: '<?xml version="1.0" encoding="UTF-8"?>\n' + svg, width, height };
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } finally {
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (error) { /* noop */ } }, 1500);
    }
  }

  async function exportChart(kind, svgEl, wrapEl, title) {
    if (!svgEl) throw new Error('no chart svg');
    const background = resolveExportBackground(wrapEl);
    const { svg, width, height } = serializeChartSvg(svgEl, background);
    const base = 'dsh-blocks-' + sanitizeFileName(title || t('chart.untitled'));
    if (kind === 'svg') {
      triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), base + '.svg');
      return;
    }
    const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('svg image failed to load'));
        img.src = svgUrl;
      });
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext ? canvas.getContext('2d') : null;
      if (!ctx) throw new Error('canvas 2d context unavailable');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      const png = await new Promise((resolve, reject) => {
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('png encoding failed'))), 'image/png');
      });
      triggerDownload(png, base + '.png');
    } finally {
      try { URL.revokeObjectURL(svgUrl); } catch (error) { /* noop */ }
    }
  }

  /* ───────────── blocks ───────────── */

  function CalloutBlock({ block }) {
    const paras = block.body.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    return h('div', { className: 'blk blk-callout', 'data-tone': block.tone },
      h(CalloutIcon, { tone: block.tone }),
      h('div', null,
        h('span', { className: 'callout-title' }, block.title),
        h('div', { className: 'callout-body' },
          paras.map((para, i) => h('p', { key: 'p' + i }, ...richText(para, 'p' + i)))))
    );
  }

  function MetricsBlock({ block }) {
    return h('div', {
      className: 'blk blk-metrics', role: 'list', 'aria-label': t('metrics.aria'),
      'data-count': String(block.items.length), style: { '--cols': String(block.items.length) },
    }, block.items.map((item, i) => {
      const value = String(item.value);
      const long = [...value].length > 7;
      const numeric = typeof item.delta === 'string' ? Number.parseFloat(item.delta.trim()) : NaN;
      const numericDelta = typeof item.delta === 'string' && /^[+-]?\d/.test(item.delta.trim())
        && Number.isFinite(numeric) && numeric !== 0;
      const down = numericDelta && item.delta.trim()[0] === '-';
      const deltaText = item.delta ? item.delta.trim().replace(/^[+-]/, '') : '';
      const noteParts = [];
      if (numericDelta) noteParts.push(deltaText);
      else if (item.delta) noteParts.push(item.delta);
      if (item.note) noteParts.push(item.note);
      const noteText = noteParts.join(' ');
      return h('div', { className: 'metric', role: 'listitem', key: 'm' + i },
        h('div', { className: 'metric-label', title: item.label }, item.label),
        h('div', {
          className: 'metric-value', 'data-long': long ? 'true' : undefined,
          title: value + (item.unit || ''),
        },
          h('span', { className: 'mv-num' }, value),
          item.unit ? h('span', { className: 'unit' }, item.unit) : null),
        noteText ? h('div', { className: 'metric-note', 'data-trend': item.trend || undefined },
          numericDelta ? h('span', { className: 'dshb-sr-only' }, t(down ? 'trend.down' : 'trend.up')) : null,
          numericDelta ? h('span', { className: 'arrow', 'aria-hidden': true }, h(TrendArrow, { down })) : null,
          h('span', { className: 'note-text' }, noteText)) : null);
    }));
  }

  function useMeasuredWidth(ref) {
    const [width, setWidth] = React.useState(0);
    useIsoLayoutEffect(() => {
      const el = ref.current;
      if (!el || typeof el.getBoundingClientRect !== 'function') return undefined;
      let last = -1;
      const read = () => {
        let w = 0;
        try { w = el.getBoundingClientRect().width; } catch (error) { w = 0; }
        const next = Number.isFinite(w) && w > 0 ? Math.round(w) : 0;
        if (next !== last) {
          last = next;
          setWidth(next);
        }
      };
      read();
      let observer = null;
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(read);
        observer.observe(el);
      }
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('resize', read);
      return () => {
        if (observer) observer.disconnect();
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('resize', read);
      };
    }, []);
    return width;
  }

  function ChartBlock({ block }) {
    const wrapRef = React.useRef(null);
    const measured = useMeasuredWidth(wrapRef);
    const W = measured > 0 ? Math.max(260, measured) : 640;
    const title = block.title || '';
    const sep = t('list.sep');
    const series = block.data.map(d => d.label + ' ' + formatNumber(d.value)).join(sep);
    const unitPart = block.unit ? t('chart.unitPart', { unit: block.unit }) : '';
    const aria = t(block.kind === 'line' ? 'chart.ariaLine' : 'chart.ariaBar', {
      title: title || t('chart.untitled'), series, unit: unitPart,
    });
    const [showData, setShowData] = React.useState(false);
    const [exportMsg, setExportMsg] = React.useState(null);
    const [exporting, setExporting] = React.useState(false);
    const exportTimer = React.useRef(null);
    const [menuOpen, setMenuOpen] = React.useState(false);
    const moreWrapRef = React.useRef(null);
    const moreBtnRef = React.useRef(null);
    const menuRef = React.useRef(null);
    React.useEffect(() => () => { if (exportTimer.current) clearTimeout(exportTimer.current); }, []);
    React.useEffect(() => {
      if (!menuOpen) return undefined;
      const first = menuRef.current ? menuRef.current.querySelector('[role="menuitem"]') : null;
      if (first && typeof first.focus === 'function') first.focus();
      const onPointerDown = (event) => {
        const wrap = moreWrapRef.current;
        if (wrap && event && event.target && typeof wrap.contains === 'function' && wrap.contains(event.target)) return;
        setMenuOpen(false);
      };
      document.addEventListener('mousedown', onPointerDown);
      return () => document.removeEventListener('mousedown', onPointerDown);
    }, [menuOpen]);
    const dataTitle = t('chart.dataTitle', { title: title || t('chart.untitled') });
    const handleExport = (kind) => {
      if (exporting) return;
      const wrap = wrapRef.current;
      const svgEl = wrap ? wrap.querySelector('svg.chart-svg') : null;
      setExporting(true);
      let pending;
      try { pending = exportChart(kind, svgEl, wrap, title); } catch (error) { pending = Promise.reject(error); }
      pending.then(() => {
        setExportMsg(t('chart.exportDone'));
      }).catch(() => {
        setExportMsg(t('chart.exportFailed'));
      }).then(() => {
        setExporting(false);
        if (exportTimer.current) clearTimeout(exportTimer.current);
        exportTimer.current = setTimeout(() => setExportMsg(null), 2600);
      });
    };
    const onToolsKeyDown = (event) => {
      const key = event.key;
      if (key === 'Escape') {
        if (menuOpen) {
          event.stopPropagation();
          setMenuOpen(false);
          if (moreBtnRef.current) moreBtnRef.current.focus();
        }
        return;
      }
      if (key === 'Tab') {
        if (menuOpen) setMenuOpen(false);
        return;
      }
      if (!menuOpen) {
        if (key === 'ArrowDown' || key === 'ArrowUp') {
          event.preventDefault();
          setMenuOpen(true);
        }
        return;
      }
      const items = menuRef.current ? Array.from(menuRef.current.querySelectorAll('[role="menuitem"]')) : [];
      if (!items.length) return;
      let index = items.indexOf(document.activeElement);
      if (key === 'ArrowDown') {
        event.preventDefault();
        index = (index + 1) % items.length;
        items[index].focus();
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        index = (index - 1 + items.length) % items.length;
        items[index].focus();
      } else if (key === 'Home') {
        event.preventDefault();
        items[0].focus();
      } else if (key === 'End') {
        event.preventDefault();
        items[items.length - 1].focus();
      }
    };
    const chooseExport = (kind) => {
      setMenuOpen(false);
      if (moreBtnRef.current) moreBtnRef.current.focus();
      handleExport(kind);
    };
    return h('div', { className: 'blk blk-chart', ref: wrapRef },
      h('div', { className: 'chart-head' },
        h('span', { className: 'chart-title' }, title),
        h('div', { className: 'chart-head-right' },
          block.unit ? h('span', { className: 'chart-unit' }, t('chart.unit', { unit: block.unit })) : null,
          h('div', { className: 'dshb-chart-tools' },
            h('button', {
              type: 'button', className: 'dshb-data-toggle', 'aria-expanded': showData ? 'true' : 'false',
              onClick: () => setShowData(v => !v),
            },
              h('svg', {
                className: 'chev', viewBox: '0 0 10 10', width: 10, height: 10, fill: 'none',
                'aria-hidden': true, focusable: 'false',
              }, h('path', { d: 'M3 1.8 7 5 3 8.2', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' })),
              h('span', null, t(showData ? 'chart.dataHide' : 'chart.dataShow'))),
            h('span', { className: 'dshb-more-wrap', ref: moreWrapRef, onKeyDown: onToolsKeyDown },
              h('button', {
                ref: moreBtnRef, type: 'button', className: 'dshb-more-btn', 'aria-haspopup': 'menu',
                'aria-expanded': menuOpen ? 'true' : 'false', 'aria-label': t('chart.more'), title: t('chart.more'),
                onClick: () => setMenuOpen(v => !v),
              }, h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true, focusable: 'false' },
                h('circle', { cx: 3.2, cy: 8, r: 1.3, fill: 'currentColor' }),
                h('circle', { cx: 8, cy: 8, r: 1.3, fill: 'currentColor' }),
                h('circle', { cx: 12.8, cy: 8, r: 1.3, fill: 'currentColor' }))),
              menuOpen ? h('div', { className: 'dshb-menu', role: 'menu', 'aria-label': t('chart.more'), ref: menuRef },
                h('button', {
                  type: 'button', role: 'menuitem', className: 'dshb-menu-item', disabled: exporting || undefined,
                  onClick: () => chooseExport('svg'),
                }, t('chart.exportSvg')),
                h('button', {
                  type: 'button', role: 'menuitem', className: 'dshb-menu-item', disabled: exporting || undefined,
                  onClick: () => chooseExport('png'),
                }, t('chart.exportPng'))) : null)),
          h('span', { className: 'dshb-export-status', role: 'status', 'aria-live': 'polite' }, exportMsg || ''))),
      chartSvg({ ...block, aria }, W),
      block.caption ? h('p', { className: 'chart-caption' }, ...inlineNodes(block.caption, 'cap')) : null,
      showData ? h('div', { className: 'dshb-chart-data', role: 'region', tabIndex: 0, 'aria-label': dataTitle },
        h('table', null,
          h('thead', null, h('tr', null,
            h('th', { scope: 'col' }, t('chart.dataColLabel')),
            h('th', { scope: 'col', className: 'num' }, t('chart.dataColValue')))),
          h('tbody', null, block.data.map((d, i) => h('tr', { key: 'd' + i },
            h('td', null, d.label),
            h('td', { className: 'num' }, formatNumber(d.value) + (block.unit ? ' ' + block.unit : '')))))))
      : null);
  }

  function CompareBlock({ block }) {
    const sides = [block.left, block.right];
    return h('div', { className: 'blk blk-compare' }, sides.map((side, i) => {
      const picked = side.pick === true;
      const parts = side.foot ? side.foot.match(/^([^：:　]+)[：:　]\s*(.+)$/) : null;
      return h('div', { className: 'cmp-col', 'data-pick': picked ? 'true' : 'false', key: 'col' + i },
        h('div', { className: 'cmp-head' },
          h('span', { className: 'cmp-title' }, side.title),
          side.badge ? h('span', { className: 'cmp-badge', 'data-tone': picked ? 'good' : undefined },
            h('i', { 'aria-hidden': true }), side.badge) : null),
        h('ul', { className: 'cmp-points' }, side.points.map((point, k) => h('li', { key: 'pt' + k },
          h(PointIcon, { picked }), ...inlineNodes(point, 'cp' + k)))),
        side.foot ? h('p', { className: 'cmp-foot' }, parts
          ? [h('b', { key: 'b' }, parts[1]), '　' + parts[2]]
          : side.foot) : null);
    }));
  }

  function TimelineBlock({ block }) {
    return h('div', {
      className: 'blk blk-timeline' + (block.events.length > 6 ? ' is-dense' : ''),
      'data-count': String(block.events.length), style: { '--count': String(block.events.length) },
    }, block.events.map((ev, i) => h('div', {
      className: 'tl-event', 'data-state': ev.state, key: 'ev' + i,
    },
      ev.time ? h('span', { className: 'tl-time' }, ev.time) : null,
      h('span', { className: 'tl-title' }, ev.title),
      ev.desc ? h('span', { className: 'tl-desc' }, ...inlineNodes(ev.desc, 'td' + i)) : null)));
  }

  function StepsBlock({ block }) {
    return h('ol', { className: 'blk blk-steps' }, block.items.map((item, i) => h('li', {
      className: 'step', 'data-state': item.state, key: 'st' + i,
    },
      h('span', { className: 'step-mark', 'aria-hidden': true }, item.state === 'done' ? h(StepCheck) : String(i + 1)),
      h('div', { className: 'step-body' },
        h('span', { className: 'step-title' }, item.title),
        item.desc ? h('span', { className: 'step-desc' }, ...inlineNodes(item.desc, 'sd' + i)) : null))));
  }

  function ProgressBlock({ block }) {
    return h('div', { className: 'blk blk-progress', role: 'list', 'aria-label': t('progress.aria') },
      block.items.map((item, i) => h('div', {
        className: 'prg', 'data-tone': item.tone || undefined, role: 'listitem', key: 'pr' + i,
      },
        h('div', { className: 'prg-head' },
          h('span', { className: 'prg-label' }, ...inlineNodes(item.label, 'pl' + i)),
          h('span', { className: 'prg-value' }, formatNumber(item.value), h('span', { className: 'unit' }, '%'))),
        h('div', {
          className: 'prg-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100,
          'aria-valuenow': item.value, 'aria-valuetext': formatNumber(item.value) + '%',
          'aria-label': item.label.replace(/[`*]/g, ''),
        }, h('span', { className: 'prg-fill', style: { width: Math.max(0, Math.min(100, item.value)) + '%' } })),
        item.note ? h('div', { className: 'prg-note' }, ...inlineNodes(item.note, 'pn' + i)) : null)));
  }

  function FactsBlock({ block }) {
    return h('dl', { className: 'blk blk-facts' }, block.items.map((item, i) => h('div', { className: 'fact', key: 'f' + i },
      h('dt', null, ...inlineNodes(item.label, 'fl' + i)),
      h('dd', null, ...inlineNodes(item.value, 'fv' + i)))));
  }

  function MatrixBlock({ block }) {
    const axisParts = [];
    if (block.y) axisParts.push(h('span', { className: 'mx-axis', key: 'y' }, t('matrix.y', { low: block.y.low, high: block.y.high })));
    if (block.x) axisParts.push(h('span', { className: 'mx-axis', key: 'x' }, t('matrix.x', { low: block.x.low, high: block.x.high })));
    return h('div', { className: 'blk blk-matrix', role: 'group', 'aria-label': block.title || t('matrix.label') },
      h('div', { className: 'mx-grid' }, block.cells.map((cell, i) => h('div', { className: 'mx-cell', key: 'mx' + i },
        h('div', { className: 'mx-cell-title' }, ...inlineNodes(cell.title, 'mt' + i)),
        cell.points.length ? h('ul', { className: 'mx-points' }, cell.points.map((pt, k) => h('li', { key: 'mp' + k }, ...inlineNodes(pt, 'mpt' + i + '_' + k)))) : null))),
      axisParts.length ? h('div', { className: 'mx-axis-row' }, ...axisParts) : null);
  }

  function TableBlock({ block }) {
    const table = block.table;
    const scrollRef = React.useRef(null);
    const [scrollable, setScrollable] = React.useState(false);
    React.useEffect(() => {
      const el = scrollRef.current;
      if (!el) return undefined;
      const measure = () => {
        const next = el.scrollWidth > el.clientWidth + 1;
        setScrollable(prev => (prev === next ? prev : next));
      };
      measure();
      let observer = null;
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(measure);
        observer.observe(el);
      }
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('resize', measure);
      return () => {
        if (observer) observer.disconnect();
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('resize', measure);
      };
    }, [block]);

    const showHint = block.hint !== false && scrollable;
    const aria = block.caption ? t('table.aria', { caption: block.caption }) : t('table.label');
    const alignClass = align => (align === 'right' ? 'num' : align === 'center' ? 'ctr' : undefined);
    return h('figure', { className: 'blk blk-table' },
      h('figcaption', null,
        h('span', null,
          h('b', null, t('table.label')),
          block.caption ? '　' + block.caption : ''),
        showHint ? h('span', { className: 'tbl-hint' }, t('table.hint')) : null),
      h('div', { className: 'tbl-scroll', role: 'region', 'aria-label': aria, tabIndex: 0, ref: scrollRef },
        h('table', null,
          h('thead', null, h('tr', null, table.header.map((cell, i) => h('th', {
            key: 'h' + i, scope: 'col', className: alignClass(table.align[i]),
          }, ...inlineNodes(cell, 'th' + i))))),
          h('tbody', null, table.rows.map((row, r) => h('tr', { key: 'r' + r },
            row.map((cell, c) => h('td', { key: 'c' + c, className: alignClass(table.align[c]) }, ...inlineNodes(cell, 'td' + r + '_' + c)))))))));
  }

  function BlockBody({ block }) {
    let element = null;
    switch (block.type) {
      case 'callout': element = h(CalloutBlock, { block }); break;
      case 'metrics': element = h(MetricsBlock, { block }); break;
      case 'chart': element = h(ChartBlock, { block }); break;
      case 'compare': element = h(CompareBlock, { block }); break;
      case 'timeline': element = h(TimelineBlock, { block }); break;
      case 'steps': element = h(StepsBlock, { block }); break;
      case 'progress': element = h(ProgressBlock, { block }); break;
      case 'facts': element = h(FactsBlock, { block }); break;
      case 'matrix': element = h(MatrixBlock, { block }); break;
      case 'table': element = h(TableBlock, { block }); break;
      default: return null;
    }
    const parts = [];
    if (block.title && ['metrics', 'compare', 'timeline', 'steps', 'progress', 'facts', 'matrix'].includes(block.type)) {
      parts.push(h('div', { className: 'blk-heading', key: 'heading' }, block.title));
    }
    // A keyed Fragment adds no DOM node, so `.blk-heading + .blk-...` stays adjacent.
    parts.push(h(React.Fragment, { key: 'element' }, element));
    if (block.source) parts.push(h('p', { className: 'blk-source', key: 'source' }, t('source.label', { source: block.source })));
    return h(React.Fragment, null, ...parts);
  }

  function reasonText(info) {
    const code = info && info.code;
    const params = Object.assign({}, (info && info.params) || {});
    if (code === 'yaml-syntax' && (params.line === undefined || params.line === null)) params.line = 1;
    const key = 'reason.' + (REASON_CODES.has(code) ? code : 'generic');
    let reason;
    try { reason = t(key, params); } catch (error) { reason = ''; }
    if (!reason || reason === key) reason = t('reason.generic');
    return t('fallback', { reason });
  }

  function FallbackNote({ message, children }) {
    return h(React.Fragment, null,
      h('p', { className: 'dshb-fallback-note' },
        h('span', { className: 'dot', 'aria-hidden': true }),
        h('span', null, message)),
      children);
  }

  /* React error boundary: a view bug must never take the reply down with it. */
  class Isolate extends React.Component {
    constructor(props) {
      super(props);
      this.state = { failed: false };
    }
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error) {
      try { console.error('dsh-blocks: block render failed', error); } catch (ignored) { /* noop */ }
    }
    componentDidUpdate(prevProps) {
      if (prevProps.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
    }
    render() {
      if (this.state.failed) return this.props.fallback();
      return this.props.children;
    }
  }

  function claimReplySlot(root) {
    let host = null;
    try {
      if (root && typeof root.closest === 'function') {
        // One assistant turn may be split over several flow nodes (text, tool calls, final answer);
        // data-chat-turn is the host's per-turn container. Fall back to the flow node if it is absent.
        host = root.closest('[data-chat-turn]') || root.closest('[data-chat-flow-key]');
      }
    } catch (error) { host = null; }
    if (!host) return { index: 0, release() {} };
    let group = replyGroups.get(host);
    if (!group) {
      group = { next: 0, active: 0 };
      replyGroups.set(host, group);
    }
    const index = group.next;
    group.next += 1;
    group.active += 1;
    let released = false;
    return {
      index,
      release() {
        if (released) return;
        released = true;
        group.active -= 1;
        if (group.active <= 0) {
          group.active = 0;
          group.next = 0;
        }
      },
    };
  }

  function BlockFence(props) {
    const code = typeof props.code === 'string' ? props.code : '';
    const streaming = props.streaming === true;
    const children = props.children;
    const rootRef = React.useRef(null);
    const [slot, setSlot] = React.useState(null);
    const [settings, setSettings] = React.useState(() => blockSettings());
    const parsed = React.useMemo(() => (streaming ? null : parseBlock(code)), [code, streaming]);

    React.useEffect(() => {
      const onChange = (event) => setSettings(event?.detail ? { ...BLOCK_DEFAULT_SETTINGS, ...event.detail } : blockSettings());
      window.addEventListener(BLOCK_SETTINGS_EVENT, onChange);
      return () => window.removeEventListener(BLOCK_SETTINGS_EVENT, onChange);
    }, []);

    useIsoLayoutEffect(() => {
      if (streaming) return undefined;
      let claim = null;
      try { claim = claimReplySlot(rootRef.current); } catch (error) { claim = null; }
      if (!claim) return undefined;
      setSlot(prev => (prev === claim.index ? prev : claim.index));
      return () => { try { claim.release(); } catch (error) { /* noop */ } };
    }, [streaming]);

    let state;
    let body;
    const fallbackFor = (info) => h(FallbackNote, { message: reasonText(info) }, children);
    const maxBlocks = settings.maxBlocksPerReply;
    if (streaming) {
      state = 'streaming';
      body = children;
    } else if (!parsed || !parsed.ok) {
      state = 'fallback';
      body = fallbackFor(parsed || { code: 'parse-failed' });
    } else if (slot !== null && slot >= maxBlocks) {
      state = 'fallback';
      body = fallbackFor({ code: 'too-many-blocks', params: { max: maxBlocks } });
    } else if (!settings.enabledBlocks.includes(parsed.block.type)) {
      state = 'fallback';
      body = h(FallbackNote, { message: '该块类型已在「设置 → 图文块」中关闭。' }, children);
    } else {
      state = parsed.block.type;
      const resetKey = code;
      body = h(Isolate, {
        resetKey,
        fallback: () => fallbackFor({ code: 'render-failed' }),
      }, h(BlockBody, { block: parsed.block }));
    }

    return h('div', { className: 'dshb', ref: rootRef, 'data-dshb': state, 'data-dshb-theme': settings.theme },
      h('style', { key: 'dshb-style' }, BLOCK_CSS),
      body);
  }

  /* Optional HOC layer: upgrade an ordinary fence when its payload is a valid
   * dsh-block. Exact-key layers (math/diff/patch) and known code languages are
   * skipped; anything else passes the host's own rendering through untouched. */
  function AutoFenceLayer(props) {
    if (!blockSettings().autoDetect) return props?.children ?? props;
    const owner = props.owner || props;
    const children = props.children;
    const lang = typeof owner.lang === 'string' ? owner.lang : '';
    const code = typeof owner.code === 'string' ? owner.code : '';
    const meta = typeof owner.meta === 'string' ? owner.meta : '';
    const streaming = owner.streaming === true;

    if (streaming || !shouldAutoDetect(code, lang, meta)) return children;
    const unwrapped = isBlockLang(lang) ? code : unwrapAutoFence(code);
    const parsed = parseBlock(unwrapped);
    if (!parsed.ok) return children;
    return h(BlockFence, { code: unwrapped, streaming: false, children });
  }

  return { BlockFence, AutoFenceLayer };
}
