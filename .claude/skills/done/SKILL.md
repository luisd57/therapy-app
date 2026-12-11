---
name: done
description: Record a completed feature or milestone in docs/STATUS.md
disable-model-invocation: false
---

Update `docs/STATUS.md` for the component just finished - one line, no description.

Run it on the feature branch before the merge, so the STATUS line ships in the PR.

If the work came from a GitHub issue (see `docs/agents/issue-tracker.md`):

- Tick only the acceptance criteria you actually verified, by editing the issue body. If any are
  unmet, leave them unticked, say which, and keep `Closes #<n>` out of the PR body - a ticket that
  is not finished is not resolved, however much of it shipped.
- Otherwise make sure the PR body says `Closes #<n>`. The tracker doc says why closing goes no
  other way.

Tickets in `.scratch/` predate the move to GitHub (ADR-0011). If one is still the source, resolve
it the old way once the PR is open, before the merge: `**Status:** resolved`, `**Resolved by:**
[PR #NN](full GitHub URL)`, verified criteria ticked, and `> Frozen record, resolved <date>.`
under the title. Keep the file.

If the work revealed a reusable pattern or a non-obvious gotcha, say so and ask whether to
record it before writing anything.

Do not edit `.claude/rules/` unless the user explicitly asks.
