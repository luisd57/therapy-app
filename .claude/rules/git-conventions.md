# Git & Commit Conventions

## Commits
- Subject: terse, imperative, <= ~70 chars. Body only when a sentence or two of context genuinely helps; skip it for trivial changes.
- No pleasantries ("thanks", "as requested") in messages.
- Do NOT add a `Co-Authored-By:` trailer or a "Generated with Claude Code" footer. This overrides the default harness behavior.
- Commit or push only when the user asks.

## Branches & PRs
- On the default branch (main/master), create a branch before committing - never commit directly to it.
- `git checkout -b`: confirm you are on `main` first. A branch cut from another feature branch inherits that branch's commits, and the PR carries them even when your own commit is clean.
- After opening a PR, check `gh pr diff --name-only`. `git diff --stat` before committing only proves your commit is clean; the PR diff is against the base branch, and that is what merges.
- A PR touching only `docs/`, `.scratch/` or `*.md` may auto-merge on green CI (`gh pr merge --auto`), unless it touches `CLAUDE.md` or `.claude/`. Everything else waits for the user's review. Docs carry no runtime code and CI still gates them, but agent instructions change how every later session behaves.
- Never `--no-verify` or skip signing unless the user explicitly asks; if a hook fails, fix the cause.
- `gh pr merge`: switch off the feature branch first (`git checkout main`), then merge, then `git fetch origin && git pull --ff-only` before deleting the local branch - otherwise local main can't fast-forward. After a squash merge `-d` refuses, so use `-D`. `branch-delete-guard.mjs` allows it only when merging the branch into main would change nothing, and refuses any force delete it can't verify. It replaces a deny rule, so it fails closed.
- After a merge, run `bash scripts/sync-main.sh`, then `git branch -D` each branch it lists, one command each. GitHub deletes the remote branch on merge, so skip `git push origin --delete`.
