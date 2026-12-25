#!/bin/sh
# Backs up, then gets and starts the newest version:  sudo deploy/update.sh
# Players reconnect by themselves.
set -eu
cd "$(dirname "$0")/.."
deploy/backup.sh
git pull --ff-only
docker compose up -d --build --quiet-pull
docker image prune -f >/dev/null # the version before this one
echo "Updated to: $(git log -1 --format=%s)"
