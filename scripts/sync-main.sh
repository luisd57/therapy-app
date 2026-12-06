#!/usr/bin/env bash
# After a PR merges: switch to main, pull it, and list local branches whose remote is gone.
# Deleting them stays a separate `git branch -D`, so branch-delete-guard.mjs still checks each one.

set -euo pipefail

git checkout main
git fetch origin --prune
git pull --ff-only

gone=$(git for-each-ref --format='%(refname:short) %(upstream:track)' refs/heads | awk '$2 == "[gone]" { print $1 }')
if [[ -z "$gone" ]]; then
  echo "No local branch has a deleted remote. Branches never pushed are not listed."
else
  echo "Remote deleted, safe to try git branch -D:"
  echo "$gone"
fi
