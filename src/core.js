/* dsh-blocks core: YAML-subset parsing, schema validation, table parsing, chart axis helpers.
 * No React and no DOM here, so the same code runs in the client bundle and in node tests. */

export const LIMITS = Object.freeze({
  maxSourceBytes: 8192,
  maxBlocksPerReply: 12,
  calloutBodyChars: 600,
  metricsItemsMin: 2,
  metricsItemsMax: 6,
  chartDataMin: 2,
  chartDataMax: 24,
  pointsMin: 1,
  pointsMax: 6,
  timelineMin: 2,
  timelineMax: 12,
  stepsMin: 2,
  stepsMax: 12,
  progressItemsMin: 1,
  progressItemsMax: 6,
  factsItemsMin: 1,
  factsItemsMax: 10,
  matrixPointsMax: 3,
  tableColumnsRecommended: 8,
});

export class BlockError extends Error {
  constructor(code, params) {
    super(code);
    this.name = 'BlockError';
    this.code = code;
    this.params = params || {};
  }
}

function fail(code, params) {
  throw new BlockError(code, params);
}

export function utf8Length(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).length;
  let bytes = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/* ───────────────────────── tiny YAML subset ───────────────────────── */

export function parseYaml(text) {
  const lines = [];
  String(text == null ? '' : text).split(/\r?\n/).forEach((raw, i) => {
    const trimmedEnd = raw.replace(/\s+$/, '');
    if (!trimmedEnd.trim()) return;
    const firstNonSpace = trimmedEnd.search(/\S/);
    if (trimmedEnd.slice(0, firstNonSpace).includes('\t')) fail('yaml-syntax', { line: i + 1 });
    if (trimmedEnd.trim().startsWith('#')) return;
    lines.push({ indent: firstNonSpace, text: trimmedEnd.trim(), no: i + 1 });
  });
  if (!lines.length) return {};

  let pos = 0;

  function peek() {
    return lines[pos];
  }

  function parseNode(indent) {
    const line = peek();
    if (!line) fail('yaml-syntax', { line: lines.length ? lines[lines.length - 1].no : 1 });
    if (line.text === '-' || line.text.startsWith('- ')) return parseSeq(indent);
    return parseMap(indent);
  }

  function parseMap(indent) {
    const obj = {};
    while (pos < lines.length && lines[pos].indent === indent) {
      const line = lines[pos];
      if (line.text === '-' || line.text.startsWith('- ')) fail('yaml-syntax', { line: line.no });
      const kv = splitKeyValue(line.text);
      if (!kv) fail('yaml-syntax', { line: line.no });
      if (Object.prototype.hasOwnProperty.call(obj, kv.key)) fail('yaml-syntax', { line: line.no });
      pos++;
      if (kv.rest === '') {
        if (pos < lines.length && lines[pos].indent > indent) {
          obj[kv.key] = parseNode(lines[pos].indent);
        } else {
          obj[kv.key] = null;
        }
      } else {
        obj[kv.key] = parseInlineValue(kv.rest, line.no);
      }
      if (pos < lines.length && lines[pos].indent > indent) fail('yaml-syntax', { line: lines[pos].no });
    }
    if (pos < lines.length && lines[pos].indent > indent) fail('yaml-syntax', { line: lines[pos].no });
    return obj;
  }

  function parseSeq(indent) {
    const arr = [];
    while (pos < lines.length && lines[pos].indent === indent) {
      const line = lines[pos];
      if (!(line.text === '-' || line.text.startsWith('- '))) break;
      const afterDash = line.text.slice(1);
      const rest = afterDash.replace(/^\s+/, '');
      if (!rest) {
        pos++;
        if (pos < lines.length && lines[pos].indent > indent) arr.push(parseNode(lines[pos].indent));
        else arr.push(null);
        continue;
      }
      if (rest[0] === '{' || rest[0] === '[') {
        arr.push(parseInlineValue(rest, line.no));
        pos++;
        if (pos < lines.length && lines[pos].indent > indent) fail('yaml-syntax', { line: lines[pos].no });
        continue;
      }
      if (splitKeyValue(rest)) {
        const virtualIndent = indent + 1 + (afterDash.length - rest.length);
        lines[pos] = { indent: virtualIndent, text: rest, no: line.no };
        arr.push(parseMap(virtualIndent));
        continue;
      }
      arr.push(parseScalar(rest, line.no));
      pos++;
      if (pos < lines.length && lines[pos].indent > indent) fail('yaml-syntax', { line: lines[pos].no });
    }
    if (pos < lines.length && lines[pos].indent === indent) fail('yaml-syntax', { line: lines[pos].no });
    return arr;
  }

  const rootIndent = lines[0].indent;
  const root = parseNode(rootIndent);
  if (pos < lines.length) fail('yaml-syntax', { line: lines[pos].no });
  if (root === null || typeof root !== 'object' || Array.isArray(root)) fail('yaml-syntax', { line: 1 });
  return root;
}

function findKeyColon(s) {
  let quote = null;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (quote === '"' && c === '\\') { i++; continue; }
      if (c === quote) {
        if (quote === "'" && s[i + 1] === "'") { i++; continue; }
        quote = null;
      }
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '{' || c === '[') { depth++; continue; }
    if (c === '}' || c === ']') { depth--; continue; }
    if (c === ':' && depth === 0) {
      const next = s[i + 1];
      if (next === undefined || next === ' ' || next === '\t') return i;
    }
  }
  return -1;
}

function splitKeyValue(text) {
  const i = findKeyColon(text);
  if (i < 0) return null;
  let key = text.slice(0, i).trim();
  if ((key[0] === '"' && key.endsWith('"')) || (key[0] === "'" && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  // Unicode letters are allowed: Chinese users often write keys like `分支:` or
  // `{ 运行时: "Node 24.22" }`. Schema validation still rejects unknown fields.
  if (!/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(key)) return null;
  return { key, rest: text.slice(i + 1).trim() };
}

function splitTopLevel(s, sep) {
  const parts = [];
  let start = 0;
  let quote = null;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (quote === '"' && c === '\\') { i++; continue; }
      if (c === quote) {
        if (quote === "'" && s[i + 1] === "'") { i++; continue; }
        quote = null;
      }
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '{' || c === '[') { depth++; continue; }
    if (c === '}' || c === ']') { depth--; continue; }
    if (c === sep && depth === 0) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  if (quote || depth !== 0) fail('yaml-syntax', {});
  parts.push(s.slice(start));
  return parts;
}

function parseInlineValue(s, no) {
  const text = s.trim();
  if (text === '') return null;
  if (text[0] === '{') {
    if (text[text.length - 1] !== '}') fail('yaml-syntax', { line: no });
    const inner = text.slice(1, -1).trim();
    const obj = {};
    if (!inner) return obj;
    for (const part of splitTopLevel(inner, ',')) {
      if (!part.trim()) fail('yaml-syntax', { line: no });
      const kv = splitKeyValue(part.trim());
      if (!kv) fail('yaml-syntax', { line: no });
      if (Object.prototype.hasOwnProperty.call(obj, kv.key)) fail('yaml-syntax', { line: no });
      obj[kv.key] = parseInlineValue(kv.rest, no);
    }
    return obj;
  }
  if (text[0] === '[') {
    if (text[text.length - 1] !== ']') fail('yaml-syntax', { line: no });
    const inner = text.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ',').map(part => parseInlineValue(part, no));
  }
  return parseScalar(text, no);
}

function parseScalar(s, no) {
  const text = s.trim();
  if (text === '') return null;
  if (text[0] === '"') {
    if (text.length < 2 || text[text.length - 1] !== '"') fail('yaml-syntax', { line: no });
    try { return JSON.parse(text); } catch {
      return text.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
  }
  if (text[0] === "'") {
    if (text.length < 2 || text[text.length - 1] !== "'") fail('yaml-syntax', { line: no });
    return text.slice(1, -1).replace(/''/g, "'");
  }
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null' || text === '~') return null;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text)) return Number(text);
  return text;
}

/* ───────────────────────── schema validation ───────────────────────── */

const TYPE_KEYS = {
  callout: ['type', 'title', 'tone', 'source'],
  metrics: ['type', 'title', 'items', 'source'],
  chart: ['type', 'title', 'kind', 'unit', 'data', 'highlight', 'caption', 'source'],
  compare: ['type', 'title', 'left', 'right', 'source'],
  timeline: ['type', 'title', 'events', 'source'],
  steps: ['type', 'title', 'items', 'source'],
  progress: ['type', 'title', 'items', 'source'],
  facts: ['type', 'title', 'items', 'source'],
  matrix: ['type', 'title', 'cells', 'x', 'y', 'source'],
  table: ['type', 'title', 'caption', 'hint', 'source'],
};

function checkKeys(obj, allowed, prefix) {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) fail('invalid-field', { field: prefix || 'block' });
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) fail('unknown-field', { field: prefix ? prefix + '.' + key : key });
  }
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function reqString(obj, field, prefix) {
  const name = prefix ? prefix + '.' + field : field;
  if (!(field in obj) || obj[field] === null || obj[field] === undefined) fail('missing-field', { field: name });
  if (!nonEmptyString(obj[field])) fail('invalid-field', { field: name });
  return obj[field].trim();
}

function optString(obj, field, prefix) {
  if (!(field in obj) || obj[field] === null || obj[field] === undefined) return undefined;
  const name = prefix ? prefix + '.' + field : field;
  if (!nonEmptyString(obj[field])) fail('invalid-field', { field: name });
  return obj[field].trim();
}

function reqArray(obj, field, min, max, prefix) {
  const name = prefix ? prefix + '.' + field : field;
  if (!(field in obj) || obj[field] === null || obj[field] === undefined) fail('missing-field', { field: name });
  if (!Array.isArray(obj[field])) fail('invalid-field', { field: name });
  if (obj[field].length < min || obj[field].length > max) fail('out-of-range', { field: name, min, max });
  return obj[field];
}

const STATE_VALUES = ['done', 'active', 'pending'];

function optState(obj, prefix) {
  if (!('state' in obj) || obj.state === null || obj.state === undefined) return 'pending';
  if (!STATE_VALUES.includes(obj.state)) fail('invalid-field', { field: prefix + '.state' });
  return obj.state;
}

function buildCallout(meta, body, type) {
  checkKeys(meta, TYPE_KEYS.callout);
  const title = reqString(meta, 'title');
  let tone = 'info';
  if ('tone' in meta && meta.tone !== null && meta.tone !== undefined) {
    if (!['info', 'note', 'success', 'warn', 'danger'].includes(meta.tone)) fail('invalid-field', { field: 'tone' });
    tone = meta.tone;
  }
  const text = String(body == null ? '' : body).replace(/^\s+|\s+$/g, '');
  if (!text) fail('missing-body');
  if ([...text].length > LIMITS.calloutBodyChars) fail('too-long', { field: 'body', max: LIMITS.calloutBodyChars });
  return { type, title, tone, body: text };
}

function buildMetrics(meta) {
  checkKeys(meta, TYPE_KEYS.metrics);
  const raw = reqArray(meta, 'items', LIMITS.metricsItemsMin, LIMITS.metricsItemsMax);
  const items = raw.map((item, i) => {
    const p = 'items[' + i + ']';
    checkKeys(item, ['label', 'value', 'unit', 'delta', 'trend', 'note'], p);
    const label = reqString(item, 'label', p);
    if (!('value' in item) || item.value === null || item.value === undefined) fail('missing-field', { field: p + '.value' });
    let value;
    if (typeof item.value === 'number') {
      if (!Number.isFinite(item.value)) fail('invalid-field', { field: p + '.value' });
      value = String(item.value);
    } else if (nonEmptyString(item.value)) {
      value = item.value.trim();
    } else {
      fail('invalid-field', { field: p + '.value' });
    }
    let unit;
    if ('unit' in item && item.unit !== null && item.unit !== undefined) {
      if (typeof item.unit !== 'string') fail('invalid-field', { field: p + '.unit' });
      unit = item.unit.trim() || undefined;
    }
    let delta;
    if ('delta' in item && item.delta !== null && item.delta !== undefined) {
      if (typeof item.delta !== 'string' && !(typeof item.delta === 'number' && Number.isFinite(item.delta))) fail('invalid-field', { field: p + '.delta' });
      delta = String(item.delta).trim() || undefined;
    }
    let trend;
    if ('trend' in item && item.trend !== null && item.trend !== undefined) {
      if (!['good', 'warn', 'bad'].includes(item.trend)) fail('invalid-field', { field: p + '.trend' });
      trend = item.trend;
    }
    const note = optString(item, 'note', p);
    return { label, value, unit, delta, trend, note };
  });
  return { type: 'metrics', items };
}

function buildChart(meta) {
  checkKeys(meta, TYPE_KEYS.chart);
  let kind = 'bar';
  if ('kind' in meta && meta.kind !== null && meta.kind !== undefined) {
    if (!['bar', 'line'].includes(meta.kind)) fail('invalid-field', { field: 'kind' });
    kind = meta.kind;
  }
  const raw = reqArray(meta, 'data', LIMITS.chartDataMin, LIMITS.chartDataMax);
  const data = raw.map((point, i) => {
    const p = 'data[' + i + ']';
    checkKeys(point, ['label', 'value'], p);
    const label = reqString(point, 'label', p);
    if (!('value' in point) || point.value === null || point.value === undefined) fail('missing-field', { field: p + '.value' });
    if (typeof point.value !== 'number' || !Number.isFinite(point.value) || point.value < 0) fail('invalid-field', { field: p + '.value' });
    return { label, value: point.value };
  });
  let highlight;
  if ('highlight' in meta && meta.highlight !== null && meta.highlight !== undefined) {
    if (!nonEmptyString(meta.highlight)) fail('invalid-field', { field: 'highlight' });
    const wanted = meta.highlight.trim();
    if (data.some(point => point.label === wanted)) highlight = wanted;
  }
  const unit = optString(meta, 'unit');
  const caption = optString(meta, 'caption');
  return { type: 'chart', kind, unit, data, highlight, caption };
}

function buildCompare(meta) {
  checkKeys(meta, TYPE_KEYS.compare);
  function side(name) {
    if (!(name in meta) || meta[name] === null || meta[name] === undefined) fail('missing-field', { field: name });
    const obj = meta[name];
    checkKeys(obj, ['title', 'points', 'pick', 'badge', 'foot'], name);
    const title = reqString(obj, 'title', name);
    const raw = reqArray(obj, 'points', LIMITS.pointsMin, LIMITS.pointsMax, name);
    const points = raw.map((point, i) => {
      if (!nonEmptyString(point)) fail('invalid-field', { field: name + '.points[' + i + ']' });
      return point.trim();
    });
    let pick = false;
    if ('pick' in obj && obj.pick !== null && obj.pick !== undefined) {
      if (typeof obj.pick !== 'boolean') fail('invalid-field', { field: name + '.pick' });
      pick = obj.pick;
    }
    return { title, points, pick, badge: optString(obj, 'badge', name), foot: optString(obj, 'foot', name) };
  }
  return { type: 'compare', left: side('left'), right: side('right') };
}

function buildTimeline(meta) {
  checkKeys(meta, TYPE_KEYS.timeline);
  const raw = reqArray(meta, 'events', LIMITS.timelineMin, LIMITS.timelineMax);
  const events = raw.map((ev, i) => {
    const p = 'events[' + i + ']';
    checkKeys(ev, ['time', 'title', 'desc', 'state'], p);
    const title = reqString(ev, 'title', p);
    let time;
    if ('time' in ev && ev.time !== null && ev.time !== undefined) {
      if (typeof ev.time !== 'string' && typeof ev.time !== 'number') fail('invalid-field', { field: p + '.time' });
      time = String(ev.time).trim() || undefined;
    }
    return { title, time, desc: optString(ev, 'desc', p), state: optState(ev, p) };
  });
  return { type: 'timeline', events };
}

function buildSteps(meta) {
  checkKeys(meta, TYPE_KEYS.steps);
  const raw = reqArray(meta, 'items', LIMITS.stepsMin, LIMITS.stepsMax);
  const items = raw.map((item, i) => {
    const p = 'items[' + i + ']';
    checkKeys(item, ['title', 'desc', 'state'], p);
    return { title: reqString(item, 'title', p), desc: optString(item, 'desc', p), state: optState(item, p) };
  });
  return { type: 'steps', items };
}

function buildTable(meta, body) {
  checkKeys(meta, TYPE_KEYS.table);
  let hint;
  if ('hint' in meta && meta.hint !== null && meta.hint !== undefined) {
    if (typeof meta.hint !== 'boolean') fail('invalid-field', { field: 'hint' });
    hint = meta.hint;
  }
  const caption = optString(meta, 'caption');
  const table = parseGFMTable(body);
  return { type: 'table', caption, hint, table };
}

function buildProgress(meta) {
  checkKeys(meta, TYPE_KEYS.progress);
  const raw = reqArray(meta, 'items', LIMITS.progressItemsMin, LIMITS.progressItemsMax);
  const items = raw.map((item, i) => {
    const p = 'items[' + i + ']';
    checkKeys(item, ['label', 'value', 'note', 'tone'], p);
    const label = reqString(item, 'label', p);
    if (!('value' in item) || item.value === null || item.value === undefined) fail('missing-field', { field: p + '.value' });
    if (typeof item.value !== 'number' || !Number.isFinite(item.value) || item.value < 0 || item.value > 100) {
      fail('invalid-field', { field: p + '.value' });
    }
    let tone;
    if ('tone' in item && item.tone !== null && item.tone !== undefined) {
      if (!['good', 'warn', 'bad'].includes(item.tone)) fail('invalid-field', { field: p + '.tone' });
      tone = item.tone;
    }
    return { label, value: item.value, note: optString(item, 'note', p), tone };
  });
  return { type: 'progress', items };
}

function buildFacts(meta) {
  checkKeys(meta, TYPE_KEYS.facts);
  const raw = reqArray(meta, 'items', LIMITS.factsItemsMin, LIMITS.factsItemsMax);
  const items = raw.map((item, i) => {
    const p = 'items[' + i + ']';
    checkKeys(item, ['label', 'value'], p);
    const label = reqString(item, 'label', p);
    if (!('value' in item) || item.value === null || item.value === undefined) fail('missing-field', { field: p + '.value' });
    let value;
    if (typeof item.value === 'number') {
      if (!Number.isFinite(item.value)) fail('invalid-field', { field: p + '.value' });
      value = String(item.value);
    } else if (nonEmptyString(item.value)) {
      value = item.value.trim();
    } else {
      fail('invalid-field', { field: p + '.value' });
    }
    return { label, value };
  });
  return { type: 'facts', items };
}

function buildMatrix(meta) {
  checkKeys(meta, TYPE_KEYS.matrix);
  const raw = reqArray(meta, 'cells', 4, 4);
  const cells = raw.map((cell, i) => {
    const p = 'cells[' + i + ']';
    checkKeys(cell, ['title', 'points'], p);
    const title = reqString(cell, 'title', p);
    let points = [];
    if ('points' in cell && cell.points !== null && cell.points !== undefined) {
      if (!Array.isArray(cell.points)) fail('invalid-field', { field: p + '.points' });
      if (cell.points.length > LIMITS.matrixPointsMax) fail('out-of-range', { field: p + '.points', min: 0, max: LIMITS.matrixPointsMax });
      points = cell.points.map((point, k) => {
        if (!nonEmptyString(point)) fail('invalid-field', { field: p + '.points[' + k + ']' });
        return point.trim();
      });
    }
    return { title, points };
  });
  function axis(name) {
    if (!(name in meta) || meta[name] === null || meta[name] === undefined) return undefined;
    checkKeys(meta[name], ['low', 'high'], name);
    return { low: reqString(meta[name], 'low', name), high: reqString(meta[name], 'high', name) };
  }
  return { type: 'matrix', cells, x: axis('x'), y: axis('y') };
}

const BUILDERS = {
  callout: buildCallout,
  metrics: buildMetrics,
  chart: buildChart,
  compare: buildCompare,
  timeline: buildTimeline,
  steps: buildSteps,
  progress: buildProgress,
  facts: buildFacts,
  matrix: buildMatrix,
  table: buildTable,
};

const BODY_TYPES = new Set(['callout', 'table']);

const SCHEMA_KEYS = new Set([
  'type', 'title', 'tone', 'source', 'items', 'unit', 'delta', 'trend', 'note',
  'kind', 'data', 'highlight', 'caption', 'left', 'right', 'events', 'time',
  'desc', 'state', 'points', 'pick', 'badge', 'foot', 'label', 'value',
  'cells', 'x', 'y', 'low', 'high', 'hint',
]);

function isSingleKeyFactItem(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const keys = Object.keys(item);
  return keys.length === 1 && !SCHEMA_KEYS.has(keys[0]);
}

/** Infer the block type when the model omitted `type:` but the payload has an
 *  unambiguous dsh-block structure. Returns undefined when the structure is
 *  ambiguous, so normal prose/YAML keeps its strict `missing-field` error. */
export function inferBlockType(source) {
  if (typeof source !== 'string') return undefined;
  const text = source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').trim();
  if (!text) return undefined;
  const lines = text.split('\n');
  const first = lines.find(line => line.trim() && !line.trim().startsWith('#'));
  if (!first || /^\s*type\s*:/.test(first)) return undefined;
  const sepIdx = lines.findIndex(line => line.trim() === '---');
  const metaText = sepIdx < 0 ? text : lines.slice(0, sepIdx).join('\n');
  const body = sepIdx < 0 ? '' : lines.slice(sepIdx + 1).join('\n').trim();
  let meta;
  try { meta = parseYaml(metaText); } catch { return undefined; }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return undefined;
  const metaKeys = Object.keys(meta);

  if (body) {
    if (metaKeys.every(key => ['title', 'caption', 'hint', 'source'].includes(key))) {
      try { if (parseGFMTable(body).rows.length >= 1) return 'table'; } catch { /* not a table */ }
    }
    if (nonEmptyString(meta.title)) return 'callout';
  }
  if (meta.left && meta.right) return 'compare';
  if ('cells' in meta) return 'matrix';
  if ('events' in meta) return 'timeline';
  if ('data' in meta) return 'chart';
  if (Array.isArray(meta.items) && meta.items.length) {
    const items = meta.items;
    if (items.every(item => item && typeof item === 'object' && !Array.isArray(item) && nonEmptyString(item.title))) {
      return 'steps';
    }
    if (items.every(item => item && typeof item === 'object' && !Array.isArray(item)
      && nonEmptyString(item.label) && 'value' in item)) {
      const allPercent = items.every(item => typeof item.value === 'number' && item.value >= 0 && item.value <= 100);
      const hasProgressHint = items.some(item => 'tone' in item || 'note' in item);
      const hasMetricsHint = items.some(item => 'unit' in item || 'delta' in item || 'trend' in item);
      if (allPercent && hasProgressHint && !hasMetricsHint) return 'progress';
      const allNumeric = items.every(item => typeof item.value === 'number'
        || (typeof item.value === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(item.value.trim())));
      if (allNumeric && items.length >= LIMITS.metricsItemsMin && items.length <= LIMITS.metricsItemsMax) return 'metrics';
      return 'facts';
    }
    if (items.every(isSingleKeyFactItem)) return 'facts';
  }
  return undefined;
}

/** Normalise the common `facts` shorthand `- 键: 值` into `- label: 键` / `  value: 值`.
 *  Schema field names are left alone so genuine invalid-field errors stay visible. */
function repairFactShorthand(text) {
  const lines = text.split('\n');
  const itemsIdx = lines.findIndex(line => /^\s*items\s*:/.test(line));
  if (itemsIdx < 0) return text;
  const baseIndent = lines[itemsIdx].search(/\S/);
  let end = itemsIdx + 1;
  while (end < lines.length) {
    const line = lines[end];
    if (!line.trim()) { end++; continue; }
    if (line.search(/\S/) <= baseIndent) break;
    end++;
  }
  const out = [];
  let changed = false;
  for (let i = itemsIdx + 1; i < end; i++) {
    const line = lines[i];
    const flow = /^(\s*)-\s*\{\s*("[^"]+"|'[^']+'|[^\s:{}\[\]]+)\s*:\s*(.*?)\s*\}$/.exec(line);
    const pair = /^(\s*)-\s+("[^"]+"|'[^']+'|[^\s:{}\[\]]+)[ \t]*:[ \t]*(.*)$/.exec(line);
    const m = flow || pair;
    const next = lines[i + 1];
    const nextIndent = next && next.trim() ? next.search(/\S/) : -1;
    if (m && nextIndent <= m[1].length + 2) {
      const key = m[2].trim().replace(/^["']|["']$/g, '');
      if (SCHEMA_KEYS.has(key) || !/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(key)) { out.push(line); continue; }
      out.push(m[1] + '- label: ' + key);
      out.push(m[1] + '  value: ' + m[3].trim());
      changed = true;
      continue;
    }
    out.push(line);
  }
  return changed ? [...lines.slice(0, itemsIdx + 1), ...out, ...lines.slice(end)].join('\n') : text;
}

/** Normalise the terse `- k: ...` / `  v: ...` facts shorthand into label/value.
 *  Only pairs whose key is unambiguously a key/value alias are rewritten; a real
 *  schema typo (`vlaue`) or a mixed explicit-schema item still fails strictly. */
function repairFactKV(text) {
  const lines = text.split('\n');
  const itemsIdx = lines.findIndex(line => /^\s*items\s*:/.test(line));
  if (itemsIdx < 0) return text;
  const baseIndent = lines[itemsIdx].search(/\S/);
  let end = itemsIdx + 1;
  while (end < lines.length) {
    const line = lines[end];
    if (!line.trim()) { end++; continue; }
    if (line.search(/\S/) <= baseIndent) break;
    end++;
  }
  const out = [];
  let changed = false;
  let i = itemsIdx + 1;
  while (i < end) {
    const line = lines[i];
    const m = /^(\s*)-\s+k[ \t]*:[ \t]*(.*)$/.exec(line);
    if (!m) { out.push(line); i++; continue; }
    const keyIndent = m[1].length;
    const vLine = lines[i + 1];
    const vm = vLine && /^(\s*)v[ \t]*:[ \t]*(.*)$/.exec(vLine);
    if (!vm || vm[1].length <= keyIndent) { out.push(line); i++; continue; }
    // A third sibling field under this item means it is a mixed/explicit item; don't rewrite.
    if (lines[i + 2] && lines[i + 2].trim() && lines[i + 2].search(/\S/) > keyIndent) {
      out.push(line); i++; continue;
    }
    out.push(m[1] + '- label: ' + m[2].trim());
    out.push(vm[1] + 'value: ' + vm[2].trim());
    changed = true;
    i += 2;
  }
  return changed ? [...lines.slice(0, itemsIdx + 1), ...out, ...lines.slice(end)].join('\n') : text;
}

/* Mechanical repairs for common model slips, applied before strict parsing.
 * Never converts Markdown or invents content; only fixes unambiguous syntax. */
export function repairBlockSource(source) {
  if (typeof source !== 'string') return source;
  let text = source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  // Oversized payloads can only fail `too-large`; skip repair work on them.
  if (utf8Length(text) > LIMITS.maxSourceBytes) return source;

  // 0) Recover a missing `type:` line when the remaining structure identifies one type.
  if (!/^\s*type\s*:/.test(text)) {
    const inferred = inferBlockType(text);
    if (inferred) text = 'type: ' + inferred + '\n' + text.replace(/^\n+/, '');
  }
  if (!/^\s*type:\s*/.test(text)) return source;

  // 1) Strip a stray `---` from non-body types when it is trailing or followed
  // only by YAML continuation lines (no prose body).
  const lines = text.split('\n');
  const typeIdx = lines.findIndex(line => /^\s*type:\s*/.test(line));
  const typeMatch = lines[typeIdx].match(/^\s*type:\s*["']?([a-zA-Z]+)["']?\s*(?:#.*)?$/);
  const sepIdx = lines.findIndex((line, i) => i > typeIdx && line.trim() === '---');
  const trailing = sepIdx >= 0 ? lines.slice(sepIdx + 1) : [];
  // A prose body on a non-body type is an explicit syntax error; keep it so
  // strict parsing reports body-not-allowed (covered by reason-code tests).
  const hasProse = trailing.some(line => line.trim() && !/^\s*(?:-\s*)?[a-zA-Z_][\w.-]*:/.test(line));
  if (typeMatch && !BODY_TYPES.has(typeMatch[1]) && sepIdx >= 0 && !hasProse) {
    lines.splice(sepIdx, 1);
    text = lines.join('\n');
  }

  // 2) Normalize a common field alias: `body:` as the callout body text.
  const lines2 = text.split('\n');
  const firstSep = lines2.findIndex(line => line.trim() === '---');
  const metaLines = firstSep < 0 ? lines2 : lines2.slice(0, firstSep);
  const bodyIdx = metaLines.findIndex(line => /^\s*body:\s*/.test(line));
  if (bodyIdx >= 0 && lines2.some(line => /^\s*type:\s*["']?callout["']?\s*$/.test(line))) {
    const value = metaLines[bodyIdx].replace(/^\s*body:\s*/, '').trim().replace(/^["']|["']$/g, '');
    const cleanMeta = lines2.slice(0, firstSep < 0 ? lines2.length : firstSep)
      .filter((line, i) => i !== bodyIdx);
    const bodyLines = firstSep < 0 ? [] : lines2.slice(firstSep + 1).filter(line => line.trim());
    if (value) bodyLines.unshift(value);
    text = [...cleanMeta, '---', ...bodyLines].join('\n');
  }

  // 3) Normalise `facts` shorthand keys (e.g. `- 分支: main`) to label/value items.
  if (/^\s*type:\s*["']?facts["']?\s*(?:#.*)?$/m.test(text)) {
    text = repairFactKV(text);
    text = repairFactShorthand(text);
  }

  return text;
}

function splitSource(source) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const idx = lines.findIndex(line => line.trim() === '---');
  if (idx < 0) return { metaText: source, body: null };
  const bodyLines = lines.slice(idx + 1);
  while (bodyLines.length && !bodyLines[0].trim()) bodyLines.shift();
  while (bodyLines.length && !bodyLines[bodyLines.length - 1].trim()) bodyLines.pop();
  return { metaText: lines.slice(0, idx).join('\n'), body: bodyLines.join('\n') };
}

export function parseBlock(source) {
  try {
    const repaired = repairBlockSource(source);
    if (typeof repaired !== 'string' || !repaired.trim()) fail('not-text');
    if (utf8Length(repaired) > LIMITS.maxSourceBytes) fail('too-large', { max: LIMITS.maxSourceBytes });
    const { metaText, body } = splitSource(repaired);
    const meta = parseYaml(metaText);
    if (!('type' in meta) || meta.type === null || meta.type === undefined || !nonEmptyString(meta.type)) {
      fail('missing-field', { field: 'type' });
    }
    const type = meta.type.trim();
    if (!Object.prototype.hasOwnProperty.call(BUILDERS, type)) fail('unknown-type', { type: type.slice(0, 40) });
    if ('title' in meta && meta.title !== null && meta.title !== undefined && !nonEmptyString(meta.title)) {
      fail('invalid-field', { field: 'title' });
    }
    if ('source' in meta && meta.source !== null && meta.source !== undefined && !nonEmptyString(meta.source)) {
      fail('invalid-field', { field: 'source' });
    }
    if (BODY_TYPES.has(type)) {
      if (body === null || body === '') fail('missing-body');
    } else if (body !== null) {
      fail('body-not-allowed', { type });
    }
    const block = BUILDERS[type](meta, body, type);
    if (nonEmptyString(meta.title) && !('title' in block)) block.title = meta.title.trim();
    if (nonEmptyString(meta.source)) block.source = meta.source.trim();
    return { ok: true, block };
  } catch (error) {
    if (error instanceof BlockError) return { ok: false, code: error.code, params: error.params || {} };
    return { ok: false, code: 'parse-failed', params: {} };
  }
}

/* ───────────────────────── GFM table subset ───────────────────────── */

function splitTableRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inCode) {
      if (c === '`') inCode = false;
      cur += c;
      if (c === '\\' && i + 1 < s.length) cur += s[++i];
      continue;
    }
    if (c === '`') { inCode = true; cur += c; continue; }
    if (c === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (c === '|') { cells.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

export function parseGFMTable(body) {
  const lines = String(body == null ? '' : body).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length < 3) fail('table-format');
  for (const line of lines) if (!line.includes('|')) fail('table-format');
  const header = splitTableRow(lines[0]);
  const separator = splitTableRow(lines[1]);
  if (header.length < 1 || header.length !== separator.length) fail('table-format');
  if (!header.some(cell => cell !== '')) fail('table-format');
  const align = separator.map(cell => {
    if (!/^:?-{1,}:?$/.test(cell)) fail('table-format');
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    return left && right ? 'center' : right ? 'right' : 'left';
  });
  const rows = lines.slice(2).map(line => {
    const cells = splitTableRow(line);
    if (cells.length !== header.length) fail('table-format');
    return cells;
  });
  return { header, align, rows };
}

/* ───────────────────────── numbers & chart axes ───────────────────────── */

export function formatNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e9 || abs < 1e-4) return value.toExponential(1).replace(/\.0e/, 'e');
  return String(Math.round(value * 1000) / 1000);
}

/**
 * Pick a readable 0-based axis for a single non-negative series.
 * `intervals` is a preference: the number of ticks is typically between 2 and intervals + 1.
 */
export function axisFor(maxValue, intervals) {
  const wanted = Math.max(1, Math.floor(intervals || 4));
  const max = typeof maxValue === 'number' && Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 0;
  if (max === 0) {
    const step = 4 / wanted;
    const ticks = [];
    for (let k = 0; k <= wanted; k++) ticks.push(k * step);
    return { yMax: 4, step, ticks };
  }
  const raw = max / wanted;
  const exp = Math.floor(Math.log10(raw));
  const fraction = raw / Math.pow(10, exp);
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  let step = niceFraction * Math.pow(10, exp);
  let count = step > 0 && Number.isFinite(step) ? Math.max(1, Math.ceil(max / step - 1e-9)) : 0;
  // Subnormal magnitudes make Math.pow(10, exp) underflow to 0 (step 0 → count Infinity → endless loop),
  // and the largest doubles overflow when rounded up. Both degenerate to one finite interval.
  if (!(step > 0) || !Number.isFinite(step) || !Number.isFinite(count) || count > 64) {
    step = max;
    count = 1;
  }
  let yMax = step * count;
  if (!Number.isFinite(yMax) || yMax <= 0) {
    step = max;
    count = 1;
    yMax = max;
  }
  const ticks = [];
  for (let k = 0; k <= count; k++) ticks.push(k * step);
  return { yMax, step, ticks };
}
