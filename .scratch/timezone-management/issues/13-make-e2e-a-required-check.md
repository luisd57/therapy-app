# 13 - Make the e2e job a required status check on main

> Moved to #161 on 2026-12-08 (ADR-0011).

**What to build:** A landing or dashboard regression cannot reach `main`. The
`e2e` job joins `test` in the branch protection required checks, so a red suite
blocks the merge button instead of being an advisory signal nobody reads.

## Why this is a ticket and not a settings tweak

The gate is one API call. The work is earning the right to turn it on.

`e2e` has been advisory since it was added, and in that time it went red twice
without anyone noticing, because an advisory check is a check you learn to scroll
past. Both failures were real user-facing defects (tickets 05 and 12), both
date-dependent, and both sat on `main` for days.

Turning the gate on while the suite is red locks the repository: nothing merges,
including the fixes. So this ticket is deliberately last. It is blocked by every
defect that can currently make the suite red, plus the seed change that decides
which days have availability at all.

## Why 08 is a blocker

The suite's day-to-day behaviour is a function of the seed. The current
`app:seed-schedule` has no weekend blocks and marks Friday in-person only, which
is what made 05 and 12 fire on some days and not others. Seeding the
therapist's real hours changes which days are quiet, so the gate should only go
on once the suite is running against the schedule it will live with.

Against the current seed, the third criterion below already has evidence: landing
e2e passed on 60 Friday-afternoon, Saturday and Sunday runs between 2026-08-21 and
2026-09-05 (see ticket 12's closing comment). Ticket 08 changes the seed, so re-check
it after 08 lands rather than ticking it now.

## Why 16 and 17 are blockers

The dashboard step is still intermittently red on an ambiguous locator (16), and
a red dashboard step skips the landing step entirely (17). Every red `main` run
since 12 was fixed is that combination. Required as-is, the gate would block merges
on a flake and hide the landing result behind it.

## The change

Add `e2e` to the required contexts on `main`, keeping `test` and leaving
`strict` as it is. Reverting is the same call without `e2e`.

```
gh api --method PATCH repos/luisd57/therapy-app/branches/main/protection/required_status_checks \
  -f 'contexts[]=test' -f 'contexts[]=e2e'
```

Verify with `gh api repos/luisd57/therapy-app/branches/main/protection --jq
'.required_status_checks.contexts'`.

**Blocked by:** 05, 08, 12, 16, 17

**Status:** ready-for-agent

- [ ] `e2e` and `test` are both required contexts on `main`
- [ ] A pull request with a failing e2e suite cannot be merged
- [ ] The e2e suite has run green on a Friday afternoon, a Saturday and a Sunday practice-local before the gate goes on, since those are the days 12 and 05 fired on
- [ ] `docs/STATUS.md` no longer describes `e2e` as advisory-only
