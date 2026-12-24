#!/usr/bin/env node
/* Post-push check: compare local HEAD with the remote branch and report CI status.
 *
 *   node scripts/sync-check.mjs [--repo owner/name] [--branch main] [--json] [--wait]
 *
 * Uses `gh api` (already authenticated on this machine) rather than relying on
 * github.com DNS, which is less reliable here.
 * Exit code 0 when local HEAD == remote HEAD and CI on that commit is successful;
 * 1 when they differ, CI failed, or CI is still pending without --wait;
 * 2 for usage / command errors.
 */
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const repo = option('--repo', 'Jerryyyyy1/dsh-blocks');
const branch = option('--branch', 'main');
const json = flag('--json');
const wait = flag('--wait');

function run(cmd, cmdArgs) {
  const result = spawnSync(cmd, cmdArgs, { encoding: 'utf8' });
  if (result.error) throw new Error(`${cmd}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${cmd} ${cmdArgs.join(' ')} failed: ${(result.stderr || result.stdout).trim()}`);
  }
  return result.stdout.trim();
}

function sleep(ms) {
  const buffer = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(buffer), 0, 0, ms);
}

function api(path) {
  const output = run('gh', ['api', path]);
  try { return JSON.parse(output); } catch { throw new Error('invalid JSON from gh api ' + path); }
}

const localSha = run('git', ['rev-parse', 'HEAD']);
const remoteRef = api(`repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`);
const remoteSha = remoteRef.object && remoteRef.object.sha;
const synced = localSha === remoteSha;

const runs = api(`repos/${repo}/actions/runs?head_sha=${localSha}&per_page=20`);
const latest = Array.isArray(runs.workflow_runs) ? runs.workflow_runs[0] : null;
let check = latest ? {
  id: latest.id,
  status: latest.status,
  conclusion: latest.conclusion,
  createdAt: latest.created_at,
  htmlUrl: latest.html_url,
} : null;

const deadline = Date.now() + 180000;
while (check && wait && (check.status === 'queued' || check.status === 'in_progress' || check.status === 'waiting') && Date.now() < deadline) {
  sleep(3000);
  const refreshed = api(`repos/${repo}/actions/runs/${check.id}`);
  check = {
    id: refreshed.id,
    status: refreshed.status,
    conclusion: refreshed.conclusion,
    createdAt: refreshed.created_at,
    htmlUrl: refreshed.html_url,
  };
}

const ciOk = Boolean(check && check.status === 'completed' && check.conclusion === 'success');
const ok = synced && ciOk;
const report = { repo, branch, localSha, remoteSha, synced, check, ok };

if (json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`local  HEAD: ${localSha}`);
  console.log(`remote ${branch}: ${remoteSha || '(missing)'}`);
  console.log(`synced: ${synced ? 'yes' : 'NO'}`);
  if (check) {
    console.log(`CI #${check.id}: ${check.status}${check.conclusion ? ' / ' + check.conclusion : ''} ${check.htmlUrl}`);
  } else {
    console.log('CI: no run for local HEAD');
  }
  console.log(ok ? 'RESULT: OK' : 'RESULT: NOT OK');
}

process.exit(ok ? 0 : 1);
