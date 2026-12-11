// Drives backslash-guard.mjs the way Claude Code does: JSON on stdin, read the verdict.
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const HOOK = join(import.meta.dirname, '..', 'backslash-guard.mjs');
const BS2 = String.fromCharCode(92).repeat(2);
const BS = String.fromCharCode(92);

function run(payload) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [HOOK], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.on('close', () => {
      if (!out.trim()) return resolve('ALLOW');
      try {
        const parsed = JSON.parse(out);
        resolve(parsed.hookSpecificOutput?.permissionDecision === 'deny' ? 'DENY' : 'ALLOW');
      } catch { resolve('ALLOW'); }
    });
    child.stdin.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
  });
}

const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });

const cases = [
  ['inline sed with a doubled backslash', bash(`sed -i "s/x/${BS2}Confirm/" a.php`), 'DENY'],
  ['node -e with a doubled backslash', bash(`node -e 'console.log("App${BS2}Domain")'`), 'DENY'],
  ['node --eval after a cd', bash(`cd api && node --eval 'x.replace(/${BS2}/g, "/")'`), 'DENY'],
  ['node -p counts as inline code', bash(`node -p '"a${BS2}b"'`), 'DENY'],
  ['perl -e with a doubled backslash', bash(`perl -pi -e 's/a${BS2}b/c/' f`), 'DENY'],
  ['php -r with a doubled backslash', bash(`php -r 'echo "App${BS2}Domain";'`), 'DENY'],
  ['heredoc carrying a doubled backslash', bash(`cat > f.mjs <<'JS'\nconst r = /[${BS2}/]/;\nJS`), 'DENY'],
  ['php -r through docker compose exec', bash(`MSYS_NO_PATHCONV=1 docker compose exec -T php php -r 'echo "App${BS2}Domain";'`), 'DENY'],
  ['sed behind xargs', bash(`git ls-files | xargs sed -i 's/a${BS2}b/c/'`), 'DENY'],
  ['sed behind env', bash(`env LC_ALL=C sed -i 's/a${BS2}b/c/' f`), 'DENY'],
  ['sed by full path', bash(`/usr/bin/sed -i 's/a${BS2}b/c/' f`), 'DENY'],
  ['node -pe', bash(`node -pe '"a${BS2}b"'`), 'DENY'],
  ['perl -E', bash(`perl -E 'say "a${BS2}b"'`), 'DENY'],
  ['sed inside sh -c', bash(`docker compose exec -T php sh -c 'sed -i "s/a${BS2}b/c/" f'`), 'DENY'],

  ['single backslashes in sed survive', bash(`sed -i 's/${BS}(a${BS})/${BS}1/' f`), 'ALLOW'],
  ['single backslashes in a heredoc survive', bash(`cat > f.php <<'EOF'\nuse App${BS}Domain${BS}Foo;\nEOF`), 'ALLOW'],
  ['grep with a doubled backslash is a read', bash(`grep -n 'a${BS2}b' f.txt`), 'ALLOW'],
  ['running a script file', bash('node scripts/config-agreement.test.mjs'), 'ALLOW'],
  ['sed named inside a commit message', bash(`git commit -m "drop sed -i s/a${BS2}b/"`), 'ALLOW'],
  ['no backslash at all', bash(`sed -i 's/50/90/' .env.example`), 'ALLOW'],
  ['sed named inside a grep pattern', bash(`grep -n 'run sed -i a${BS2}b' notes.md`), 'ALLOW'],
  ['heredoc marker inside quotes', bash(`echo "a <<b" "${BS2}"`), 'ALLOW'],

  // The stripping is the Bash tool's. PowerShell has no backslash escape.
  ['PowerShell keeps its backslashes', { tool_name: 'PowerShell', tool_input: { command: `node -e 'console.log("a${BS2}b")'` } }, 'ALLOW'],
  ['other tools pass', { tool_name: 'Write', tool_input: { content: BS2 } }, 'ALLOW'],
  ['bad JSON fails open', 'not json', 'ALLOW'],
];

let bad = 0;
for (const [name, payload, want] of cases) {
  const verdict = await run(payload);
  const ok = verdict === want;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${want.padEnd(5)} ${name}${ok ? '' : `  -> got ${verdict}`}`);
}
console.log(`\n${cases.length - bad}/${cases.length} passed`);
process.exit(bad === 0 ? 0 : 1);
