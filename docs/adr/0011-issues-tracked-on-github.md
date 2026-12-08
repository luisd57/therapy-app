# Issues are tracked on GitHub, not in .scratch/

Status: accepted, 2026-12-08. Reverses the in-repo choice that `docs/agents/issue-tracker.md` used to record.

## Decision

New specs and tickets are GitHub issues on `luisd57/therapy-app`. A spec is a parent issue and each
ticket is a native sub-issue of it. Triage state is a label. A finished ticket is closed with a
comment naming the PR. `timezone-management` is the first effort on GitHub: its open tickets moved
on 2026-12-08, and its resolved ones stayed in `.scratch/` as frozen records.

Efforts already finished in `.scratch/` are not migrated. Their files are cited by ADRs, PRs and
`docs/STATUS.md`, and moving them would break those links for no gain.

## Why

The maintainer wants issues on GitHub. Tickets in `.scratch/` travelled with the branch, which
suited a solo project, but they cannot be linked from a PR or read without opening the repo.
Sub-issues give the wayfinder map and its children a native shape, where in markdown the frontier
was a text scan.

## What is lost

`ticket-duplicate.mjs` warns when a new ticket file restates an open one. It reads `.scratch/`
only, and porting it would put a network call inside a hook, so GitHub issues have no duplicate
check. The 15 moved `.scratch` files keep their open status line, so that hook and
`tracker-match.mjs` still match them, and the pointer under each title leads to the issue.
`skill-gate.mjs` makes `gh issue create` go through `to-spec`, `to-tickets` or `wayfinder`, as
new `.scratch` files did.

A `**Blocked by:** #NN` line stays in the issue body rather than using GitHub's dependency feature,
so the frontier stays something a single `gh issue list` plus a text read can compute.
