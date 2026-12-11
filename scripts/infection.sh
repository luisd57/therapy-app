#!/usr/bin/env bash
# Runs Infection on src/ paths after creating the per-worker test databases (dev-gotchas.md).
# Usage: bash scripts/infection.sh src/Application/Shared/InstantParser.php [more src/ paths]

set -euo pipefail

threads=8

if [[ $# -eq 0 ]]; then
  echo "Name at least one src/ path, relative to API/." >&2
  exit 1
fi

# therapy_php mounts the main checkout, so from a worktree this would mutate main's code.
if [[ "$(git rev-parse --path-format=absolute --git-dir)" != "$(git rev-parse --path-format=absolute --git-common-dir)" ]]; then
  echo "This is a worktree. Run it from the main checkout." >&2
  exit 1
fi

cd "$(git rev-parse --show-toplevel)"

if ! docker compose ps --status running --services | grep -qx php; then
  echo "The stack is not running. Start it with: docker-compose up -d" >&2
  exit 1
fi

for n in $(seq 1 "$threads"); do
  MSYS_NO_PATHCONV=1 docker compose exec -T -e TEST_TOKEN="$n" php sh -c \
    'php bin/console doctrine:database:create --env=test --if-not-exists -q && php bin/console doctrine:migrations:migrate --env=test --no-interaction -q'
done

paths=$(IFS=,; echo "$*")
MSYS_NO_PATHCONV=1 docker compose exec -T php vendor/bin/infection \
  --threads="$threads" --only-covering-test-cases --filter="$paths"
