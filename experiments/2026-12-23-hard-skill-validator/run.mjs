#!/usr/bin/env node
/* Worker launched by a subagent: writes one task response into the chosen arm directory.
 * Usage: node run.mjs <arm:no-guide|skill-only|skill-plus-validator> <h01..h20>
 * The caller supplies the task's Markdown on stdin (the worker is spawned by an agent who
 * reads prompts.md and writes the reply; this helper only stores stdin and runs the validator).
 * Actually subagents write the file directly — this script is just a convenience to validate. */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const [arm, task] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', '..', 'scripts', 'validate.mjs');
const file = join(here, arm, task + '.md');
const result = spawnSync(process.execPath, [cli, file], { encoding: 'utf8' });
process.stdout.write(result.stdout || '');
process.stderr.write(result.stderr || '');
process.exit(result.status ?? 2);
