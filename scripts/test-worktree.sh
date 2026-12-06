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

if ! docker compose -p "$project" ps --status running --services 2>/dev/null | grep -qx postgres; then
  echo "The $project stack is not running. Start it from the main checkout: docker-compose up -d" >&2
  exit 1
fi

# Dotenv::bootEnv() throws without the file, even when the environment holds every variable.
# Created empty, never read or overwritten. CI does the same.
[[ -e API/.env ]] || : > API/.env

# The -e flags restore CI's test values where docker-compose.ci.yml sets e2e ones, so no mail reaches MailHog.
# The anonymous volume keeps this run's cache out of php_var, and mounts root-owned.
MSYS_NO_PATHCONV=1 docker compose -p "$project" -f docker-compose.yml -f docker-compose.ci.yml \
  run --rm --no-deps -T --user root -v /var/www/html/var \
  -e APP_ENV=test -e MAILER_DSN=null://null -e APP_FRONTEND_URL=http://localhost:3000 \
  php sh -s <<'EOF'
set -e
chown symfony:symfony /var/www/html/var
exec su symfony -s /bin/sh -c '
  set -e
  php bin/console lexik:jwt:generate-keypair --skip-if-exists --no-interaction
  php bin/console cache:warmup --no-interaction > /dev/null
  status=0
  vendor/bin/phpunit || status=1
  vendor/bin/phpstan analyse --memory-limit=1G --no-progress || status=1
  exit $status
'
EOF
