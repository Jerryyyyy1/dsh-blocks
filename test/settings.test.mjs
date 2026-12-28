import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ROUTE, BLOCK_TYPES, DEFAULTS, settingsPath, readSettings,
  normalizePatch, saveSettings, handleSettings, registerSettingsApi,
} from '../src/settings-api.mjs';

async function withTempHome(fn) {
  const previous = process.env.DSH_HOME;
  const home = mkdtempSync(join(tmpdir(), 'dsh-blocks-settings-'));
  process.env.DSH_HOME = home;
  try {
    return await fn(home);
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
    rmSync(home, { recursive: true, force: true });
  }
}

function request(method, body, headers = {}) {
  return new Request('http://127.0.0.1:3080' + ROUTE, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test('defaults and damaged or partial settings files fall back safely', () => {
  return withTempHome((home) => {
    assert.equal(settingsPath(), join(home, 'plugin-settings', 'dsh-blocks.json'));
    assert.deepEqual(readSettings(), DEFAULTS);
    const path = settingsPath();
    mkdirSync(join(home, 'plugin-settings'), { recursive: true });
    writeFileSync(path, '{not-json', 'utf8');
    assert.deepEqual(readSettings(), DEFAULTS);
    writeFileSync(path, JSON.stringify({ theme: 'dark', maxBlocksPerReply: 99, enabledBlocks: [] }), 'utf8');
    const values = readSettings();
    assert.equal(values.theme, 'dark');
    assert.equal(values.maxBlocksPerReply, 12);
    assert.deepEqual(values.enabledBlocks, [...BLOCK_TYPES]);
  });
});

test('normalizePatch validates every field and never empties enabledBlocks', () => {
  const base = { ...DEFAULTS, enabledBlocks: [...DEFAULTS.enabledBlocks] };
  const ok = normalizePatch({ theme: 'light', maxBlocksPerReply: '6', autoDetect: false, enabledBlocks: ['metrics', 'metrics'] }, base);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.rejected, []);
  assert.equal(ok.values.theme, 'light');
  assert.equal(ok.values.maxBlocksPerReply, 6);
  assert.equal(ok.values.autoDetect, false);
  assert.deepEqual(ok.values.enabledBlocks, ['metrics']);

  const bad = normalizePatch({
    theme: 'sepia', maxBlocksPerReply: 25, enabledBlocks: [],
    injectTrigger: 'yes', npmKey: 1,
  }, base);
  assert.equal(bad.ok, false);
  assert.equal(bad.rejected.length, 5);
  assert.equal(bad.values.theme, base.theme);
  assert.equal(bad.values.maxBlocksPerReply, base.maxBlocksPerReply);
  assert.equal(normalizePatch(null, base).ok, false);
});

test('saveSettings persists only valid patches and keeps previous values on rejection', () => {
  return withTempHome(() => {
    assert.equal(saveSettings({ theme: 'dark', maxBlocksPerReply: 4 }).ok, true);
    assert.equal(readSettings().theme, 'dark');
    assert.equal(readSettings().maxBlocksPerReply, 4);
    assert.equal(saveSettings({ theme: 'neon' }).ok, false);
    assert.equal(readSettings().theme, 'dark');
  });
});

test('handleSettings serves GET/POST and rejects cross-site or unsupported calls', async () => {
  await withTempHome(async () => {
    const get = await handleSettings(request('GET'));
    assert.equal(get.status, 200);
    const body = await get.json();
    assert.equal(body.ok, true);
    assert.equal(body.values.maxBlocksPerReply, 12);
    assert.deepEqual(body.defaults, DEFAULTS);

    const post = await handleSettings(request('POST', { patch: { enabledBlocks: ['facts'], theme: 'light' } }, {
      'sec-fetch-site': 'same-origin', origin: 'http://127.0.0.1:3080', host: '127.0.0.1:3080',
    }));
    assert.equal(post.status, 200);
    assert.equal((await post.json()).values.theme, 'light');
    assert.deepEqual(readSettings().enabledBlocks, ['facts']);

    const cross = await handleSettings(request('POST', { patch: { theme: 'dark' } }, { 'sec-fetch-site': 'cross-site' }));
    assert.equal(cross.status, 403);
    assert.equal(readSettings().theme, 'light');

    const origin = await handleSettings(request('POST', { patch: { theme: 'dark' } }, {
      origin: 'http://evil.example', host: '127.0.0.1:3080',
    }));
    assert.equal(origin.status, 403);

    assert.equal((await handleSettings(request('DELETE'))).status, 405);
    const broken = await handleSettings(new Request('http://127.0.0.1:3080' + ROUTE, {
      method: 'POST', body: '{', headers: { 'content-type': 'application/json' },
    }));
    assert.equal((await broken.json()).ok, false);
  });
});

test('registerSettingsApi registers the same-origin route only once via ctx.effect', () => {
  const registrations = [];
  const effect = (fn) => { fn(); };
  registerSettingsApi({ effect, connection: { fetch: { register: (item) => registrations.push(item) } } });
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].path, ROUTE);
  assert.deepEqual(registrations[0].methods, ['GET', 'POST']);
  assert.equal(registrations[0].requestBody, 'buffered');
  registerSettingsApi({});
});
