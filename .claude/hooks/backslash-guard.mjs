#!/usr/bin/env node
// PreToolUse hook: refuse inline code with a doubled backslash, which the Bash tool halves silently.
// Fails open. Why it exists: memory note bash-tool-eats-backslashes.

import { commandSegments } from './lib/shell.mjs';

const DOUBLED = String.fromCharCode(92).repeat(2);

// Commands whose code is on the command line itself, matched as a word outside quotes.
const INLINE = [
  /(^|[\s/])sed\s/,
  /(^|[\s/])perl\s(.*\s)?-\w*[eE]\b/,
  /(^|[\s/])php\s(.*\s)?-r\b/,
  /(^|[\s/])node\s(.*\s)?(-[ep]{1,2}|--eval|--print)\b/,
];
const HEREDOC = /<<-?\s*['"]?[A-Za-z_]/;
const SHELL_C = /(^|[\s/])(ba)?sh\s+-c\s+(['"])([\s\S]*)\3/;

function read(stream) {
  return new Promise((done) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => done(Buffer.concat(chunks).toString('utf8')));
    stream.on('error', () => done(''));
  });
}

function allow() { process.exit(0); }

function deny(reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  }));
  process.exit(0);
}

// Drops quoted text, so a sed named in a grep pattern or a commit message is not a sed run.
function unquoted(text) {
  return text.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, ' ');
}

function inlineWithDoubled(command) {
  if (!command.includes(DOUBLED)) return false;
  if (HEREDOC.test(unquoted(command))) return true;
  return commandSegments(command).some((segment) => {
    if (!segment.includes(DOUBLED)) return false;
    const body = segment.match(SHELL_C)?.[4];
    if (body !== undefined && inlineWithDoubled(body)) return true;
    const words = unquoted(segment);
    return INLINE.some((pattern) => pattern.test(words));
  });
}

const raw = await read(process.stdin);
let payload;
try { payload = JSON.parse(raw); } catch { allow(); }

// The halving is the Bash tool's. PowerShell has no backslash escape, so it is left alone.
if (payload?.tool_name !== 'Bash') allow();

const command = payload?.tool_input?.command;
if (typeof command !== 'string' || !inlineWithDoubled(command)) allow();

deny('The Bash tool drops one level of a doubled backslash in inline sed, node -e, perl -e, ' +
  'php -r and heredocs, and the edit still reports success. Write the script or the file with ' +
  'the Write tool and run the file, or use Edit.');
