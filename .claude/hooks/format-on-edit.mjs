#!/usr/bin/env node
// PostToolUse hook: run the app's own Prettier on a dashboard or landing file after Write or Edit.
// Formatting lands here instead of failing lint later. Fails open on anything it can't format.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

const APPS = new Set(['dashboard', 'landing']);
const TOOLS = new Set(['Write', 'Edit']);

function read(stream) {
  return new Promise((done) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => done(Buffer.concat(chunks).toString('utf8')));
    stream.on('error', () => done(''));
  });
}

function quiet() { process.exit(0); }

function contentOf(path) {
  try { return readFileSync(path, 'utf8'); } catch { return null; }
}

const raw = await read(process.stdin);
let payload;
try { payload = JSON.parse(raw); } catch { quiet(); }

if (!TOOLS.has(payload?.tool_name)) quiet();
if (typeof payload?.tool_input?.file_path !== 'string') quiet();
const file = resolve(typeof payload.cwd === 'string' ? payload.cwd : process.cwd(), payload.tool_input.file_path);

function hasPrettierConfig(dir) {
  try { return readdirSync(dir).some((name) => name.startsWith('.prettierrc')); } catch { return false; }
}

// Nearest app folder above the file, found from the file itself, so a worktree's copy counts too.
function appDirOf(path) {
  for (let dir = dirname(path); dir !== dirname(dir); dir = dirname(dir)) {
    if (APPS.has(basename(dir)) && hasPrettierConfig(dir)) return dir;
  }
  return null;
}

const appDir = appDirOf(file);
if (appDir === null) quiet();
const prettier = join(appDir, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
if (!existsSync(prettier)) quiet();

const before = contentOf(file);
spawnSync(process.execPath, [prettier, '--write', '--ignore-unknown', '--log-level', 'silent', relative(appDir, file)], {
  cwd: appDir,
  timeout: 20_000,
});
if (before === null || contentOf(file) === before) quiet();

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: 'PostToolUse',
    additionalContext: `Prettier reformatted ${file}. Read it again before the next Edit to it.`,
  },
}));
process.exit(0);
