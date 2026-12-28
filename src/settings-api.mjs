/**
 * dsh-blocks 设置存取（主机端）。
 *
 * 设置落在 $DSH_HOME/plugin-settings/dsh-blocks.json（没有 DSH_HOME 时用 ~/.dsh），
 * 不污染插件目录，也不要求宿主提供可读写的 Config schema。客户端通过同源
 * GET/POST /api/dsh-blocks/settings 读写；主机端自己读同一份文件决定技能与
 * 系统提示是否注册、每条回复最多几块。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const ROUTE = '/api/dsh-blocks/settings';

export const BLOCK_TYPES = Object.freeze([
  'callout', 'metrics', 'chart', 'compare', 'timeline',
  'steps', 'progress', 'facts', 'matrix', 'table',
]);

export const DEFAULTS = Object.freeze({
  enabledBlocks: [...BLOCK_TYPES],
  theme: 'auto',
  maxBlocksPerReply: 12,
  autoDetect: true,
  injectTrigger: true,
  installSkill: true,
});

const THEMES = new Set(['auto', 'light', 'dark']);
const KEYS = new Set(Object.keys(DEFAULTS));

export function settingsPath() {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  return join(home, 'plugin-settings', 'dsh-blocks.json');
}

/** 只读已保存的值；任何损坏或缺失都回落到默认值，不让插件启动失败。 */
export function readSettings(path = settingsPath()) {
  const values = { ...DEFAULTS, enabledBlocks: [...DEFAULTS.enabledBlocks] };
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    if (!raw || typeof raw !== 'object') return values;
    if (Array.isArray(raw.enabledBlocks)) {
      const enabled = raw.enabledBlocks.filter((name) => BLOCK_TYPES.includes(name));
      if (enabled.length) values.enabledBlocks = [...new Set(enabled)];
    }
    if (THEMES.has(raw.theme)) values.theme = raw.theme;
    if (Number.isInteger(raw.maxBlocksPerReply) && raw.maxBlocksPerReply >= 1 && raw.maxBlocksPerReply <= 24) {
      values.maxBlocksPerReply = raw.maxBlocksPerReply;
    }
    if (typeof raw.autoDetect === 'boolean') values.autoDetect = raw.autoDetect;
    if (typeof raw.injectTrigger === 'boolean') values.injectTrigger = raw.injectTrigger;
    if (typeof raw.installSkill === 'boolean') values.installSkill = raw.installSkill;
  } catch {
    /* 文件不存在或 JSON 损坏时用默认值 */
  }
  return values;
}

/** 把客户端提交的 patch 规整为合法值；返回拒绝原因，不抛异常。 */
export function normalizePatch(patch, current = DEFAULTS) {
  const values = { ...current, enabledBlocks: [...current.enabledBlocks] };
  const rejected = [];
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, values, rejected: ['设置请求必须是对象。'] };
  }
  for (const [key, value] of Object.entries(patch)) {
    if (!KEYS.has(key)) {
      rejected.push(`未知设置项 ${key}`);
      continue;
    }
    if (key === 'enabledBlocks') {
      if (!Array.isArray(value)) {
        rejected.push('enabledBlocks 必须是块类型数组。');
        continue;
      }
      const bad = value.filter((name) => !BLOCK_TYPES.includes(name));
      if (bad.length) {
        rejected.push(`未知块类型：${bad.join(', ')}`);
        continue;
      }
      if (value.length === 0) {
        rejected.push('至少要保留一种块类型。');
        continue;
      }
      values.enabledBlocks = [...new Set(value)];
    } else if (key === 'theme') {
      if (!THEMES.has(value)) rejected.push('theme 只能是 auto / light / dark。');
      else values.theme = value;
    } else if (key === 'maxBlocksPerReply') {
      const num = Number(value);
      if (!Number.isInteger(num) || num < 1 || num > 24) rejected.push('maxBlocksPerReply 需为 1–24 的整数。');
      else values.maxBlocksPerReply = num;
    } else if (typeof value !== 'boolean') {
      rejected.push(`${key} 必须是布尔值。`);
    } else {
      values[key] = value;
    }
  }
  return { ok: rejected.length === 0, values, rejected };
}

export function saveSettings(patch, path = settingsPath()) {
  const current = readSettings(path);
  const result = normalizePatch(patch, current);
  if (!result.ok) return { ...result, path };
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, JSON.stringify(result.values, null, 2) + '\n', 'utf8');
  return { ...result, path };
}

/** 同源校验：拒绝跨站 POST，避免别的网页改本机设置。 */
function isSameOrigin(request) {
  const site = request.headers?.get?.('sec-fetch-site');
  if (site === 'cross-site') return false;
  const origin = request.headers?.get?.('origin');
  if (!origin) return true;
  try {
    const from = new URL(origin);
    const host = request.headers?.get?.('host');
    return Boolean(host) && from.host === host && (from.protocol === 'http:' || from.protocol === 'https:');
  } catch {
    return false;
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** 挂到 ctx.connection.fetch.register 的路由处理器。 */
export async function handleSettings(request) {
  if (!isSameOrigin(request)) return json({ ok: false, rejected: ['跨站请求被拒绝。'] }, 403);
  const path = settingsPath();
  if (request.method === 'GET') {
    return json({ ok: true, values: readSettings(path), defaults: DEFAULTS, path });
  }
  if (request.method !== 'POST') return json({ ok: false, rejected: ['只支持 GET / POST。'] }, 405);
  let patch;
  try {
    const body = await request.json();
    patch = body?.patch;
  } catch {
    return json({ ok: false, rejected: ['请求体不是有效的 JSON。'] });
  }
  const result = saveSettings(patch, path);
  return json(result.ok
    ? { ok: true, values: result.values, path }
    : { ok: false, rejected: result.rejected, values: result.values, path });
}

export function registerSettingsApi(ctx) {
  if (!ctx || typeof ctx.connection?.fetch?.register !== 'function') return;
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: (request) => handleSettings(request),
  }), 'dsh-blocks: settings route');
}
