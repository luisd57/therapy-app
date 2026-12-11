# Issue tracker: GitHub issues

Issues and specs live as GitHub issues on `luisd57/therapy-app`, read and written with `gh`. See
ADR-0011 for why, and what was lost in the move.

`.scratch/` holds the efforts tracked before 2026-12-08. They are frozen records: read them, never
add tickets there.

## Conventions

- One feature per **parent issue**, holding the spec. Its title is the feature name
- One **sub-issue** per ticket, attached to the parent with the sub-issues API. Never a single
  combined tickets issue
- Triage state is a label (see `triage-labels.md`). Exactly one triage label per open issue
- `**Blocked by:**` near the top of the body holds `None - can start immediately.` or issue
  references only (`#160, #162`). Soft ordering and "not blocked by" notes go in the body, where a
  frontier scan cannot mistake a number in them for a blocker
- A finished ticket closes when its PR merges, through `Closes #<n>` in the PR body. Tick its
  verified acceptance criteria in the body before the merge (the `/done` skill does this). Never
  close it by hand while the PR is open: an unmerged PR would leave a closed ticket with nothing
  on main
- A closed ticket is a frozen record. When a later change makes a fact in it false, add a comment
  starting `Superseded since:` rather than editing the body. A fact that was wrong when written is
  corrected in place
- Discussion goes in issue comments
- A count or file path quoted in a spec or ticket carries the date it was taken. Nothing recomputes
  them, so a neighbouring effort landing silently invalidates them while they still read as
  current. Re-measure before acting on one

## Commands

- Parent: `gh issue create --title "<feature>" --body-file <spec.md>`
- Ticket: `gh issue create --title "<ticket>" --label ready-for-agent --body-file <ticket.md>`,
  then attach it:
  `gh api -X POST repos/luisd57/therapy-app/issues/<parent>/sub_issues -F sub_issue_id=<id>`,
  where `<id>` is the ticket's database id from `gh api repos/luisd57/therapy-app/issues/<n> --jq .id`,
  not its number
- List a feature's tickets, in work order:
  `gh api --paginate repos/luisd57/therapy-app/issues/<parent>/sub_issues --jq '.[] | [.number, .state, .title] | @tsv'`.
  Without `--paginate` the list stops at 30 with no warning.
  Always pass `--jq` to `gh api`: the raw response carries every user object and URL, about 40k
  tokens for 15 sub-issues (measured 2026-12-08). Keep double quotes out of the filter, Windows
  PowerShell strips them and gh fails on the split arguments
- Body files go in the session scratchpad, not in the repo

## When a skill says "publish to the issue tracker"

Create the parent issue if the feature has none, then one sub-issue per ticket.

## When a skill says "fetch the relevant ticket"

`gh issue view <n> --json title,body,comments --jq '.title, .body, (.comments[].body)'`. The user
will normally pass the issue number directly.

Not `gh issue view <n> --comments`: outside a terminal it prints the comments only and drops the
body, so a ticket with no comments comes back empty.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a parent issue with one **child** sub-issue per ticket.

- **Map**: a parent issue labelled `wayfinder-map`, body holding Notes / Decisions-so-far / Fog.
  An effort that already has a spec parent uses that issue as the map and adds the label.
- **Child ticket**: a sub-issue of the map with the question in the body. A `type:research`,
  `type:prototype`, `type:grilling` or `type:task` label records the ticket type.
- **Blocking**: the `**Blocked by:** #NN, #NN` line. A ticket is unblocked when every issue it lists
  is closed.
- **Frontier**: the map's open sub-issues that are unblocked and not labelled `claimed`. Lowest
  issue number wins.
- **Claim**: add the `claimed` label before any work.
- **Resolve**: comment the answer under an `## Answer` heading, close the issue, then add a context
  pointer (gist + link) to Decisions-so-far in the map's body.
