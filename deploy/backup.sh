#!/bin/sh
# Saves the whole database to backups/, keeping the newest 60. The game keeps running.
# Cron runs this every 6 hours (schedule.sh), and bucket.sh then copies it off this server.
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
file="backups/cubicworld-$(date +%Y-%m-%d-%H%M%S).sql.gz"
trap 'rm -f "$file.part"' EXIT
# One transaction: everything as it was at a single moment.
docker compose exec -T db sh -c 'MYSQL_PWD=$(cat /secrets/root) mysqldump -uroot --single-transaction --quick --no-tablespaces cubicworld | gzip' > "$file.part"
gzip -dc "$file.part" | tail -n 1 | grep -q '^-- Dump completed' || { echo "The backup failed. Is the game running? See: docker compose ps" >&2; exit 1; }
mv "$file.part" "$file"
ls -1t backups/cubicworld-*.gz | tail -n +$((${KEEP:-60} + 1)) | while read -r old; do rm -- "$old"; done
echo "Saved $file"
