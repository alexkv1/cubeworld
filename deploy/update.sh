#!/bin/sh
# Puts the newest version of the game live:  sudo deploy/update.sh
#
# The server follows the branch "production" (or BRANCH in .env). Cron runs this every
# minute with --auto, which does nothing when there is nothing new, and waits when players
# had a restart in the last 30 minutes (or DEPLOY_EVERY in .env): changes that come in
# meanwhile go live together.
#   1. builds the new version while the old one keeps running
#   2. warns the players and stops the game
#   3. makes a backup
#   4. starts the new version, which brings the tables in the database up to date
#   5. if it doesn't come up healthy: puts the backup and the old version back
main() {
  set -eu
  umask 022 # the game runs as another user, and must be able to read its files
  cd "$(dirname "$0")/.."
  exec 9> .deploying; flock -n 9 || { [ "$auto" ] || echo "Another update is running." >&2; exit 0; }
  # Docker starts a game that ended, but not one that hangs.
  if [ "$auto" ] && docker compose ps --format '{{.Health}}' game 2>/dev/null | grep -qx unhealthy; then
    echo "The game doesn't answer any more, so it is started again. Its last lines:"
    docker compose logs --no-log-prefix --tail 30 game; docker compose restart game
  fi
  setting() { sed -n "s/^$1=//p" .env | tail -n 1; }
  branch=$(setting BRANCH); branch=${branch:-production}
  if ! git ls-remote --exit-code --heads origin "$branch" >/dev/null; then [ "$auto" ] || echo "There is no branch \"$branch\" on GitHub yet, so nothing to put live." >&2; exit 0; fi
  git fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch"
  old=$(git rev-parse HEAD) new=$(git rev-parse "origin/$branch")
  if [ "$old" = "$new" ]; then [ "$auto" ] || echo "Already the newest version: $(git log -1 --format='%h %s')"; exit 0; fi
  if [ "$auto" ] && [ "$(cat .failed 2>/dev/null)" = "$new" ]; then exit 0; fi # tried already
  every=$(setting DEPLOY_EVERY)
  if [ "$auto" ] && [ -n "$(find .deployed -mmin "-${every:-30}" 2>/dev/null)" ]; then exit 0; fi
  echo "New version: $(git log -1 --format='%h %s' "$new")"

  back() { git checkout -q --detach "$old"; docker tag cubicworld-game:previous cubicworld-game; version "$old"; }
  version() { rm -f .env.new; (umask 077; grep -v '^VERSION=' .env > .env.new) || true; echo "VERSION=$(git rev-parse --short "$1")" >> .env.new; chmod 600 .env.new; mv .env.new .env; }
  failed() { echo "$new" > .failed; echo "$1" >&2; exit 1; }
  git checkout -q --detach "$new" || failed "Files were changed on this server, so the new version can't be put in place. See: git status"
  if git diff --quiet "$old" "$new" -- server shared public deploy/Caddyfile Dockerfile package.json package-lock.json docker-compose.yml; then
    echo "Nothing in it changes the running game, so no restart."; deploy/schedule.sh; exit 0
  fi
  docker tag cubicworld-game cubicworld-game:previous
  version "$new"
  docker compose build --quiet game || { back; failed "The new version could not be built. The old one keeps running."; }

  if docker compose kill -s USR2 game >/dev/null 2>&1; then sleep "${WARN_SECONDS:-30}"; fi
  touch .deployed
  docker compose stop game
  if ! saved=$(deploy/backup.sh); then back; docker compose up -d --no-build; failed "The backup failed, so the old version runs again."; fi
  echo "$saved"
  if docker compose up -d --quiet-pull --no-build --remove-orphans --wait --wait-timeout 300; then
    git diff --quiet "$old" "$new" -- deploy/Caddyfile || docker compose up -d --no-build --no-deps --force-recreate web # it reads that file when it starts
    rm -f .failed; docker image prune -f >/dev/null
    deploy/schedule.sh
    echo "Live: $(git log -1 --format='%h %s')"; exit 0
  fi
  docker compose logs --no-log-prefix --tail 30 game
  echo "The new version did not start. Going back..."
  docker compose stop game
  back
  docker compose up -d --no-build --wait db
  deploy/restore.sh --only-database "${saved#Saved }"
  docker compose up -d --no-build --wait || failed "The old version does not start either. See: docker compose logs game"
  failed "The old version runs again, with everything as it was. The lines above say what was wrong with the new one."
}
auto=; [ "${1:-}" != --auto ] || auto=1
main; exit
