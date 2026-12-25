#!/bin/sh
# Saves all accounts and worlds to backups/, keeping the newest 14.
# Run daily with cron:  0 4 * * * /path/to/cubeworld/deploy/backup.sh
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
file="backups/cubicworld-$(date +%Y-%m-%d-%H%M%S).tar.gz"
docker compose exec -T game node server/snapshot.js
docker compose exec -T game tar czf - -C /data/.snapshot . > "$file.part"
docker compose exec -T game node server/snapshot.js --done
gzip -t "$file.part"
mv "$file.part" "$file"
ls -1t backups/cubicworld-*.tar.gz | tail -n +$((${KEEP:-14} + 1)) | while read -r old; do rm -- "$old"; done
echo "Saved $file"
