#!/usr/bin/env bash
# Runs the full API PHPUnit suite and PHPStan against the git worktree this is run from.
# therapy_php mounts the main checkout, so a worktree needs its own one-off container.

set -euo pipefail

root=$(git rev-parse --show-toplevel)
git_dir=$(git rev-parse --path-format=absolute --git-dir)
common_dir=$(git rev-parse --path-format=absolute --git-common-dir)

if [[ "$git_dir" == "$common_dir" ]]; then
  echo "This is the main checkout, not a worktree. Use: docker-compose exec php vendor/bin/phpunit" >&2
  exit 1
fi

# Same compose project as the main checkout, so the run reuses its vendor volume and network.
project=$(basename "$(dirname "$common_dir")" | tr '[:upper:]' '[:lower:]')

cd "$root"

# Dotenv::bootEnv() throws without the file, even when the environment holds every variable.
# Created empty, never read or overwritten. CI does the same.
[[ -e API/.env ]] || : > API/.env

# docker-compose.ci.yml holds the env vars a developer's gitignored .env supplies.
# The anonymous volume keeps this run's cache out of the php_var volume therapy_php uses.
# It mounts root-owned, so root hands it to symfony before the checks run as symfony.
# The JWT keys it generates are throwaway and gitignored.
MSYS_NO_PATHCONV=1 docker compose -p "$project" -f docker-compose.yml -f docker-compose.ci.yml \
  run --rm --no-deps -T --user root -v /var/www/html/var php sh -s <<'EOF'
set -e
chown symfony:symfony /var/www/html/var
exec su symfony -s /bin/sh -c '
  set -e
  php bin/console lexik:jwt:generate-keypair --skip-if-exists --no-interaction
  php bin/console cache:warmup --env=test --no-interaction > /dev/null
  status=0
  vendor/bin/phpunit || status=1
  vendor/bin/phpstan analyse --memory-limit=1G --no-progress || status=1
  exit $status
'
EOF
