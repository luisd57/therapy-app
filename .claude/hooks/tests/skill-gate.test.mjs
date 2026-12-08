// Drives skill-gate.mjs the way Claude Code does: JSON on stdin, read the verdict.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOOK = join(import.meta.dirname, '..', 'skill-gate.mjs');

// Stand-in repo root. These paths are never read from disk - the hook only matches them
// against SOURCE and TEST_FILE - but they must keep using directories SOURCE_DIRS covers.
const REPO = '/w/proj';

const dir = mkdtempSync(join(tmpdir(), 'gate-'));

function fixture(name, lines) {
  const path = join(dir, name);
  writeFileSync(path, lines.join('\n'), 'utf8');
  return path;
}

// The user typed the slash command. This is what the transcript actually holds.
const typed = fixture('typed.jsonl', [
  JSON.stringify({ type: 'user', message: { content: '<command-name>/mattpocock-skills:to-tickets</command-name>' } }),
]);

// Transcript-line builders, in the shapes Claude Code actually writes (checked 2026-11-18).
// A call writes its input whether or not it works. Only success adds the result object.
const skillCall = (skill) => JSON.stringify({ message: { content: [{ type: 'tool_use', id: 'toolu_1', name: 'Skill', input: { skill } }] } });
const skillResult = (toolUseResult, isError) => JSON.stringify({
  message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_1', is_error: isError }] },
  toolUseResult,
});
const ranSkill = (skill) => [skillCall(skill), skillResult({ success: true, commandName: skill }, false)].join('\n');
const failedSkill = (skill, error = `Unknown skill: ${skill}`) =>
  [skillCall(skill), skillResult(`Error: ${error}`, true)].join('\n');

// Claude tried to call it and was refused.
const refused = fixture('refused.jsonl', [
  failedSkill('mattpocock-skills:to-tickets', 'Skill mattpocock-skills:to-tickets cannot be used with Skill tool due to disable-model-invocation.'),
]);

// Nothing at all.
const empty = fixture('empty.jsonl', [JSON.stringify({ type: 'user', message: { content: 'hello' } })]);

// The hook's own deny text, which names the skill with a leading slash.
const denyEcho = fixture('deny-echo.jsonl', [
  JSON.stringify({ message: { content: 'New ticket files go through /mattpocock-skills:to-tickets or /mattpocock-skills:wayfinder, and neither has run.' } }),
]);

const said = (text) => JSON.stringify({ type: 'user', message: { role: 'user', content: text } });

// A typed tag that reached the transcript as data, not as the user typing it. Shapes from 2026-12-08.
const TAG = '<command-name>/mattpocock-skills:to-tickets</command-name>';
const readFileResult = JSON.stringify({
  type: 'user',
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: `const x = '${TAG}';` }] },
  toolUseResult: { type: 'text', file: { filePath: 'tests/skill-gate.test.mjs', content: `const x = '${TAG}';` } },
});
const assistantQuotes = JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: `The fixture holds ${TAG}.` }] } });
const writtenByClaude = JSON.stringify({
  type: 'assistant',
  message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_2', name: 'Write', input: { file_path: 'x.md', content: TAG } }] },
});
const ranBash = (command) => JSON.stringify({ message: { content: [{ name: 'Bash', input: { command } }] } });
const PR = 'gh pr create --fill';
const ISSUE = 'gh issue create --title "x" --body-file b.md';

// Claude Code strips a leading `cd <cwd> &&` from input.command but keeps the raw text in
// wireToolInputs, so one call leaves two copies on one line. Shape seen in a 2026-09-23 transcript.
const ranBashRewritten = (raw, rewritten) => JSON.stringify({
  message: { content: [{ name: 'Bash', input: { command: rewritten } }] },
  wireToolInputs: { toolu_1: { command: raw } },
});
const CD_PR = `cd ${REPO} && ${PR}`;
const MULTILINE_PR = 'gh pr create --body "one\ntwo"';
const CD_MULTILINE_PR = `cd ${REPO} && ${MULTILINE_PR}`;

// PreToolUse fires with the call already appended, so every Bash fixture ends with
// the call under judgement. Verified against a live transcript: a marker unique to
// a running command is already in the file while that command runs.

// One review, one PR, then a second PR with no review in between.
const twoPrs = fixture('two-prs.jsonl', [
  ranSkill('mattpocock-skills:code-review'),
  ranBash(PR),
  said('more work happened here'),
  ranBash(PR),
]);

// Same, but a fresh review before the second PR.
const twoPrsReviewed = fixture('two-prs-reviewed.jsonl', [
  ranSkill('mattpocock-skills:code-review'),
  ranBash(PR),
  said('more work happened here'),
  ranSkill('mattpocock-skills:code-review'),
  ranBash(PR),
]);

// The gate denied, Claude reviewed, then retried the identical command.
const deniedThenReviewed = fixture('denied-then-reviewed.jsonl', [
  ranBash(PR),
  said('deny: code-review has not run'),
  ranSkill('mattpocock-skills:code-review'),
  ranBash(PR),
]);

// "gh pr create" as prose and inside a commit message, never as a command.
const prosePr = fixture('prose-pr.jsonl', [
  ranSkill('mattpocock-skills:code-review'),
  said('the hook gates gh pr create on the review skill'),
  ranBash('git commit -m "document gh pr create"'),
]);

// tdd ran, a PR shipped, now a new src edit with no fresh tdd.
const tddBeforePr = fixture('tdd-before-pr.jsonl', [
  ranSkill('mattpocock-skills:tdd'),
  ranBash(PR),
]);

const tddAfterPr = fixture('tdd-after-pr.jsonl', [
  ranSkill('mattpocock-skills:tdd'),
  ranBash(PR),
  ranSkill('mattpocock-skills:tdd'),
]);

// A busy session, standing in for the live transcript three cases used to read. The
// short fixtures above prove each rule. This one proves they still hold when the
// markers are buried in traffic, which is the only thing the real transcript added.
//
// It needs two PRs, not one. PreToolUse fires with the call under judgement already in
// the transcript, and historyBefore() strips it, so a single PR line reads as the
// current call and leaves the review looking fresh. The second one is what makes the
// first a *previous* PR and the tdd and review markers stale.
const noise = (n) => Array.from({ length: n }, (_, i) => said(`step ${i}: reading files, running tests`));
const busy = fixture('busy-session.jsonl', [
  ...noise(12),
  said('<command-name>/mattpocock-skills:to-tickets</command-name>'),
  ...noise(20),
  ranSkill('mattpocock-skills:tdd'),
  ...noise(15),
  ranSkill('mattpocock-skills:code-review'),
  ...noise(8),
  ranBash(PR),
  ...noise(30),
  ranBash(PR),
]);

function run(payload) {
  return new Promise((resolve) => {
    const child = spawn('node', [HOOK], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.on('close', () => {
      if (!out.trim()) return resolve({ decision: 'ALLOW', reason: '' });
      try {
        const { permissionDecision, permissionDecisionReason } = JSON.parse(out).hookSpecificOutput;
        resolve({ decision: permissionDecision.toUpperCase(), reason: permissionDecisionReason ?? '' });
      } catch { resolve({ decision: 'ALLOW', reason: '' }); }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

const newTicket = (transcript) => ({
  tool_name: 'Write',
  transcript_path: transcript,
  tool_input: { file_path: `${REPO}/.scratch/demo/issues/01-a.md` },
});

const cases = [
  ['ticket + user typed /to-tickets', newTicket(typed), 'ALLOW'],
  ['ticket + only a REFUSED Skill call', newTicket(refused), 'DENY'],
  ['ticket + nothing', newTicket(empty), 'DENY'],
  ['ticket + hook own deny text echoed', newTicket(denyEcho), 'DENY'],

  // The busy session. Document gates are session-level, so the typed command still
  // clears one however much traffic follows it.
  ['ticket + busy session, typed long before the PR', newTicket(busy), 'ALLOW'],

  // The other two gates ask WHEN, and in the busy session both markers precede the PR.
  ['src edit + busy session, tdd predates the PR', {
    tool_name: 'Edit', transcript_path: busy,
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'DENY'],
  ['gh pr create + busy session, review predates the PR', {
    tool_name: 'Bash', transcript_path: busy, tool_input: { command: PR },
  }, 'DENY'],

  ['src edit + nothing', {
    tool_name: 'Edit', transcript_path: empty,
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'DENY'],
  // Pins that a second deployable is gated, not only the first. Keep this case pointed at a
  // directory SOURCE_DIRS actually lists: trimming that list is what a project is meant to do,
  // and it silently turns this expectation into ALLOW.
  ['src edit under dashboard/ is gated too', {
    tool_name: 'Edit', transcript_path: empty,
    tool_input: { file_path: `${REPO}/dashboard/src/app/x.ts` },
  }, 'DENY'],
  ['test file edit + nothing (never gated)', {
    tool_name: 'Edit', transcript_path: empty,
    tool_input: { file_path: `${REPO}/API/tests/FooTest.php` },
  }, 'ALLOW'],
  ['gh pr create + nothing', {
    tool_name: 'Bash', transcript_path: empty, tool_input: { command: 'gh pr create --fill' },
  }, 'DENY'],
  ['gh pr create named inside a commit message', {
    tool_name: 'Bash', transcript_path: empty,
    tool_input: { command: 'git commit -m "explain gh pr create"' },
  }, 'ALLOW'],
  ['gh pr create inside an echoed payload that chains', {
    tool_name: 'Bash', transcript_path: empty,
    tool_input: { command: `echo '{"c":"x && gh pr create --fill"}' | node hook.mjs` },
  }, 'ALLOW'],

  // A quoted mention in the history must not count as a previous PR either.
  ['quoted mention in history is not a previous PR', {
    tool_name: 'Bash',
    transcript_path: fixture('quoted-history.jsonl', [
      ranSkill('mattpocock-skills:code-review'),
      ranBash(`echo '{"c":"a && gh pr create --fill"}' | node h.mjs`),
      ranBash(PR),
    ]),
    tool_input: { command: PR },
  }, 'ALLOW'],

  // Freshness: one review licenses one PR, not the whole session.
  ['2nd PR, review only before the 1st', {
    tool_name: 'Bash', transcript_path: twoPrs, tool_input: { command: PR },
  }, 'DENY'],
  ['2nd PR, fresh review after the 1st', {
    tool_name: 'Bash', transcript_path: twoPrsReviewed, tool_input: { command: PR },
  }, 'ALLOW'],
  ['retry of the identical command after reviewing', {
    tool_name: 'Bash', transcript_path: deniedThenReviewed, tool_input: { command: PR },
  }, 'ALLOW'],
  ['prose and commit-message mentions are not a PR', {
    tool_name: 'Bash', transcript_path: prosePr, tool_input: { command: PR },
  }, 'ALLOW'],

  // The stripped copy of the call under judgement is not a previous PR.
  ['cd-prefixed PR after a review', {
    tool_name: 'Bash',
    transcript_path: fixture('rewritten-call.jsonl', [
      ranSkill('mattpocock-skills:code-review'),
      ranBashRewritten(CD_PR, PR),
    ]),
    tool_input: { command: CD_PR },
  }, 'ALLOW'],
  ['cd-prefixed 2nd PR, review only before the 1st', {
    tool_name: 'Bash',
    transcript_path: fixture('rewritten-two-prs.jsonl', [
      ranSkill('mattpocock-skills:code-review'),
      ranBashRewritten(CD_PR, PR),
      said('more work happened here'),
      ranBashRewritten(CD_PR, PR),
    ]),
    tool_input: { command: CD_PR },
  }, 'DENY'],
  ['PR without cd after a review, both copies identical', {
    tool_name: 'Bash',
    transcript_path: fixture('rewritten-same.jsonl', [
      ranSkill('mattpocock-skills:code-review'),
      ranBashRewritten(PR, PR),
    ]),
    tool_input: { command: PR },
  }, 'ALLOW'],
  ['multiline PR body after a review', {
    tool_name: 'Bash',
    transcript_path: fixture('rewritten-multiline.jsonl', [
      ranSkill('mattpocock-skills:code-review'),
      ranBashRewritten(CD_MULTILINE_PR, MULTILINE_PR),
    ]),
    tool_input: { command: CD_MULTILINE_PR },
  }, 'ALLOW'],
  // Every version denies here, so the reason is what pins it: no review ran, not "a previous PR".
  ['PR on the first line, no review before it', {
    tool_name: 'Bash',
    transcript_path: fixture('rewritten-first-line.jsonl', [ranBashRewritten(CD_PR, PR)]),
    tool_input: { command: CD_PR },
  }, 'DENY', 'has not run in this session'],

  ['src edit, tdd only before the last PR', {
    tool_name: 'Edit', transcript_path: tddBeforePr,
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'DENY'],
  ['src edit, fresh tdd after the last PR', {
    tool_name: 'Edit', transcript_path: tddAfterPr,
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'ALLOW'],
  ['src edit, tdd call failed', {
    tool_name: 'Edit',
    transcript_path: fixture('tdd-failed.jsonl', [failedSkill('mattpocock-skills:tdd')]),
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'DENY', 'has not run in this session'],
  ['src edit, tdd failed, then another skill succeeded', {
    tool_name: 'Edit',
    transcript_path: fixture('tdd-failed-other-ok.jsonl', [failedSkill('mattpocock-skills:tdd'), ranSkill('mattpocock-skills:grilling')]),
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'DENY'],
  ['src edit, commandName outside a result record', {
    tool_name: 'Edit',
    transcript_path: fixture('loose-command-name.jsonl', [
      failedSkill('mattpocock-skills:tdd'),
      JSON.stringify({ attachment: { commandName: 'mattpocock-skills:tdd' } }),
    ]),
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'DENY'],
  ['src edit, only a longer skill name succeeded', {
    tool_name: 'Edit',
    transcript_path: fixture('tdd-prefix.jsonl', [ranSkill('mattpocock-skills:tdd-extra')]),
    tool_input: { file_path: `${REPO}/API/src/Domain/X.php` },
  }, 'DENY'],
  ['ticket + a success record for Claude\'s own call', newTicket(fixture('ticket-called.jsonl', [ranSkill('mattpocock-skills:to-tickets')])), 'DENY'],
  ['PR, code-review call failed', {
    tool_name: 'Bash',
    transcript_path: fixture('review-failed.jsonl', [failedSkill('mattpocock-skills:code-review'), ranBash(PR)]),
    tool_input: { command: PR },
  }, 'DENY', 'has not run in this session'],
  ['test edit stays ungated after a PR', {
    tool_name: 'Edit', transcript_path: tddBeforePr,
    tool_input: { file_path: `${REPO}/API/tests/FooTest.php` },
  }, 'ALLOW'],

  // Document gates stay session-level: only the user can clear them.
  ['ticket after a PR, user typed it earlier', {
    tool_name: 'Write',
    transcript_path: fixture('ticket-then-pr.jsonl', [
      said('<command-name>/mattpocock-skills:to-tickets</command-name>'),
      ranBash(PR),
    ]),
    tool_input: { file_path: `${REPO}/.scratch/demo/issues/02-b.md` },
  }, 'ALLOW'],

  // Tickets and specs are GitHub issues now (ADR-0011), so creating one is the same document gate.
  ['gh issue create + nothing', {
    tool_name: 'Bash', transcript_path: empty, tool_input: { command: ISSUE },
  }, 'DENY', 'ask the user'],
  ['gh issue create + user typed /to-tickets', {
    tool_name: 'Bash', transcript_path: typed, tool_input: { command: ISSUE },
  }, 'ALLOW'],
  ['gh issue create + user typed /to-spec', {
    tool_name: 'Bash',
    transcript_path: fixture('spec-typed.jsonl', [said('<command-name>/mattpocock-skills:to-spec</command-name>')]),
    tool_input: { command: ISSUE },
  }, 'ALLOW'],
  ['gh issue create + user typed /wayfinder', {
    tool_name: 'Bash',
    transcript_path: fixture('wayfinder-typed.jsonl', [said('<command-name>/mattpocock-skills:wayfinder</command-name>')]),
    tool_input: { command: ISSUE },
  }, 'ALLOW'],
  ['gh issue create + a success record for Claude\'s own call', {
    tool_name: 'Bash',
    transcript_path: fixture('issue-called.jsonl', [ranSkill('mattpocock-skills:to-tickets')]),
    tool_input: { command: ISSUE },
  }, 'DENY'],
  ['gh issue create after a PR, user typed it earlier', {
    tool_name: 'Bash',
    transcript_path: fixture('issue-then-pr.jsonl', [
      said('<command-name>/mattpocock-skills:to-tickets</command-name>'),
      ranBash(PR),
    ]),
    tool_input: { command: ISSUE },
  }, 'ALLOW'],
  ['gh issue create chained after cd', {
    tool_name: 'Bash', transcript_path: empty, tool_input: { command: `cd ${REPO} && ${ISSUE}` },
  }, 'DENY'],
  ['gh issue create named inside a commit message', {
    tool_name: 'Bash', transcript_path: empty,
    tool_input: { command: 'git commit -m "gate gh issue create"' },
  }, 'ALLOW'],
  ['gh issue list is not gated', {
    tool_name: 'Bash', transcript_path: empty, tool_input: { command: 'gh issue list --label ready-for-agent' },
  }, 'ALLOW'],
  ['gh issue edit is not gated', {
    tool_name: 'Bash', transcript_path: empty, tool_input: { command: 'gh issue edit 154 --body-file b.md' },
  }, 'ALLOW'],

  // Only the user typing the command counts. The same tag read from a file, quoted by Claude or
  // written by a tool call is data, and used to clear every user-only gate for the session.
  ['ticket + tag only inside a Read result', newTicket(fixture('read-tag.jsonl', [readFileResult])), 'DENY'],
  ['ticket + tag only in Claude\'s own text', newTicket(fixture('quoted-tag.jsonl', [assistantQuotes])), 'DENY'],
  ['ticket + tag only in a tool call input', newTicket(fixture('written-tag.jsonl', [writtenByClaude])), 'DENY'],
  ['gh issue create + tag only inside a Read result', {
    tool_name: 'Bash', transcript_path: fixture('read-tag-issue.jsonl', [readFileResult]), tool_input: { command: ISSUE },
  }, 'DENY'],
  ['ticket + tag read, then the user typed it', newTicket(fixture('read-then-typed.jsonl', [readFileResult, said(TAG)])), 'ALLOW'],

  // Each gate names its document once in the deny text.
  ['ADR + nothing names an ADR file once', {
    tool_name: 'Write', transcript_path: empty, tool_input: { file_path: `${REPO}/docs/adr/0099-x.md` },
  }, 'DENY', 'New ADR files go through'],
  ['ticket + nothing names a ticket file once', newTicket(empty), 'DENY', 'New ticket files go through'],

  // PowerShell is the primary shell on Windows, so both shell gates cover it.
  ['PowerShell gh issue create + nothing', {
    tool_name: 'PowerShell', transcript_path: empty, tool_input: { command: ISSUE },
  }, 'DENY'],
  ['PowerShell gh issue create + user typed /to-tickets', {
    tool_name: 'PowerShell', transcript_path: typed, tool_input: { command: ISSUE },
  }, 'ALLOW'],
  ['PowerShell gh pr create + nothing', {
    tool_name: 'PowerShell', transcript_path: empty, tool_input: { command: PR },
  }, 'DENY', 'has not run in this session'],
  ['PowerShell gh pr create after a PowerShell code-review', {
    tool_name: 'PowerShell',
    transcript_path: fixture('ps-reviewed.jsonl', [ranSkill('mattpocock-skills:code-review')]),
    tool_input: { command: PR },
  }, 'ALLOW'],
  ['PowerShell unrelated command', {
    tool_name: 'PowerShell', transcript_path: empty, tool_input: { command: 'git status; gh issue view 154' },
  }, 'ALLOW'],
];

let bad = 0;
for (const [name, payload, want, reasonHas] of cases) {
  const got = await run(payload);
  const ok = got.decision === want && (!reasonHas || got.reason.includes(reasonHas));
  if (!ok) bad++;
  const shown = reasonHas ? `${got.decision} (${got.reason})` : got.decision;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${want.padEnd(5)} ${name}${ok ? '' : `  -> got ${shown}`}`);
}
console.log(bad === 0 ? '\nall pass' : `\n${bad} FAILED`);
process.exit(bad === 0 ? 0 : 1);
