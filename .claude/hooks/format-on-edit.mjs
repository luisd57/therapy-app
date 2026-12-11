#!/usr/bin/env node
// PostToolUse hook: run the app's own Prettier on a dashboard or landing file after Write or Edit.
// Formatting lands here instead of failing lint later. Fails open on anything it can't format.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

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
const file = payload?.tool_input?.file_path;
const root = process.env.CLAUDE_PROJECT_DIR || payload?.cwd;
if (typeof file !== 'string' || typeof root !== 'string') quiet();

const [app, ...rest] = relative(root, file).split(sep);
if (!APPS.has(app) || rest.length === 0) quiet();

const appDir = join(root, app);
const prettier = join(appDir, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
const hasConfig = existsSync(appDir) && readdirSync(appDir).some((name) => name.startsWith('.prettierrc'));
if (!hasConfig || !existsSync(prettier)) quiet();

const before = contentOf(file);
spawnSync(process.execPath, [prettier, '--write', '--ignore-unknown', '--log-level', 'silent', rest.join('/')], {
  cwd: appDir,
  timeout: 20_000,
});
if (before === null || contentOf(file) === before) quiet();

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: 'PostToolUse',
    additionalContext: `Prettier reformatted ${relative(root, file)}. Read it again before the next Edit to it.`,
  },
}));
process.exit(0);
