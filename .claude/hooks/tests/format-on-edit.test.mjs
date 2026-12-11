// Drives format-on-edit.mjs the way Claude Code does, against a throwaway project root whose
// dashboard/ borrows the real dashboard's Prettier install through a junction.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOOK = join(import.meta.dirname, '..', 'format-on-edit.mjs');
const REAL_MODULES = join(import.meta.dirname, '..', '..', '..', 'dashboard', 'node_modules');

if (!existsSync(join(REAL_MODULES, 'prettier'))) {
  console.log('FAIL  dashboard/node_modules has no prettier. Run npm ci in dashboard/ first.');
  process.exit(1);
}

const ROOT = mkdtempSync(join(tmpdir(), 'format-on-edit-'));
const DASHBOARD = join(ROOT, 'dashboard');
mkdirSync(join(DASHBOARD, 'src'), { recursive: true });
mkdirSync(join(DASHBOARD, '.vscode'));
mkdirSync(join(ROOT, 'landing', 'src'), { recursive: true });
mkdirSync(join(ROOT, 'API'));
writeFileSync(join(DASHBOARD, '.prettierrc'), '{ "singleQuote": true }\n');
writeFileSync(join(DASHBOARD, '.prettierignore'), '.vscode/\n');
symlinkSync(REAL_MODULES, join(DASHBOARD, 'node_modules'), 'junction');
// Prettier installed but no config, so only the config check keeps landing untouched.
symlinkSync(REAL_MODULES, join(ROOT, 'landing', 'node_modules'), 'junction');

const UGLY = 'const a = {b:"x"}\n';
const PRETTY = "const a = { b: 'x' };\n";

function file(path, content) {
  const full = join(ROOT, path);
  writeFileSync(full, content);
  return full;
}

function run(payload) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [HOOK], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT },
    });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.on('close', (code) => resolve({ code, out }));
    child.stdin.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
  });
}

const edit = (tool, path) => ({ tool_name: tool, tool_input: { file_path: path } });

// [name, setup returning the payload, file to read back, expected content, expect a reread note]
const cases = [
  ['Write to a dashboard file formats it', () => edit('Write', file('dashboard/src/a.ts', UGLY)),
    'dashboard/src/a.ts', PRETTY, true],
  ['Edit counts too', () => edit('Edit', file('dashboard/src/b.ts', UGLY)),
    'dashboard/src/b.ts', PRETTY, true],
  ['an already formatted file stays quiet', () => edit('Edit', file('dashboard/src/c.ts', PRETTY)),
    'dashboard/src/c.ts', PRETTY, false],
  ['an app with no Prettier config is left alone', () => edit('Write', file('landing/src/d.ts', UGLY)),
    'landing/src/d.ts', UGLY, false],
  ['files outside the apps are left alone', () => edit('Write', file('API/e.ts', UGLY)),
    'API/e.ts', UGLY, false],
  ['.prettierignore is respected', () => edit('Write', file('dashboard/.vscode/f.ts', UGLY)),
    'dashboard/.vscode/f.ts', UGLY, false],
  ['an unknown file type is left alone', () => edit('Write', file('dashboard/src/g.xyz', UGLY)),
    'dashboard/src/g.xyz', UGLY, false],
  ['a syntax error is left alone', () => edit('Write', file('dashboard/src/h.ts', 'const = {\n')),
    'dashboard/src/h.ts', 'const = {\n', false],
  ['other tools are ignored', () => ({ tool_name: 'Bash', tool_input: { command: 'x', file_path: file('dashboard/src/i.ts', UGLY) } }),
    'dashboard/src/i.ts', UGLY, false],
  ['bad JSON fails open', () => 'not json', null, null, false],
];

let bad = 0;
for (const [name, setup, path, want, wantNote] of cases) {
  const { code, out } = await run(setup());
  const content = path ? readFileSync(join(ROOT, path), 'utf8') : null;
  const noted = out.includes('Prettier reformatted');
  const ok = code === 0 && content === want && noted === wantNote;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : `  -> exit ${code}, note ${noted}, content ${JSON.stringify(content)}`}`);
}
console.log(`\n${cases.length - bad}/${cases.length} passed`);
process.exit(bad === 0 ? 0 : 1);
