#!/usr/bin/env node
// PreToolUse hook: refuse inline code with a doubled backslash in the Bash tool, which loses one.
// The edit "succeeds" and writes `AppDomain` or a regex that no longer matches, so the cheap fix is
// to stop it before it runs. Fails open: a broken hook never blocks work.

import { commandSegments } from './lib/shell.mjs';

const DOUBLED = String.fromCharCode(92).repeat(2);

// Commands whose code is the command line itself. A script file keeps every backslash.
const INLINE = [
  /^sed\b/,
  /^perl\b.*\s-\w*e\b/,
  /^php\b.*\s-r\b/,
  /^node\b.*\s(-e|--eval|-p|--print)\b/,
];
const HEREDOC = /<<-?\s*['"]?[A-Za-z_]/;

function read(stream) {
  return new Promise((done) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => done(Buffer.concat(chunks).toString('utf8')));
    stream.on('error', () => done(''));
  });
}

function allow() { process.exit(0); }

// Leading `VAR=value` words are environment, not the command.
function head(segment) {
  return segment.replace(/^(\w+=\S*\s+)+/, '');
}

function inlineWithDoubled(command) {
  if (HEREDOC.test(command) && command.includes(DOUBLED)) return true;
  return commandSegments(command).some((segment) =>
    segment.includes(DOUBLED) && INLINE.some((pattern) => pattern.test(head(segment))));
}

const raw = await read(process.stdin);
let payload;
try { payload = JSON.parse(raw); } catch { allow(); }

// The stripping is the Bash tool's. PowerShell has no backslash escape, so it is left alone.
if (payload?.tool_name !== 'Bash') allow();

const command = payload?.tool_input?.command;
if (typeof command !== 'string' || !inlineWithDoubled(command)) allow();

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: 'The Bash tool drops one level of a doubled backslash in inline sed, ' +
      'node -e, perl -e, php -r and heredocs, and the edit still reports success. Write the script ' +
      'or the file with the Write tool and run the file, or use Edit.',
  },
}));
process.exit(0);
