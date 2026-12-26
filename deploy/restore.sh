#!/bin/sh
# Puts a backup back:  deploy/restore.sh backups/cubicworld-DATE.sql.gz
# Everything saved since that backup is replaced. It is backed up itself first.
# Also takes the older .tar.gz backups, from before the game had a database.
set -eu
only=; [ "${1:-}" != --only-database ] || { only=1; shift; } # for update.sh, which does the rest itself
[ -f "${1:-}" ] || { echo "Usage: deploy/restore.sh backups/FILE.gz" >&2; exit 1; }
file=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
cd "$(dirname "$0")/.."
gzip -t "$file"
if [ ! "$only" ]; then
  KEEP=1000 deploy/backup.sh # keeps every older backup
  docker compose stop game
fi
deploy/mysql.sh -e 'DROP DATABASE cubicworld; CREATE DATABASE cubicworld'
case "$file" in
  *.sql.gz) gzip -dc "$file" | deploy/mysql.sh ;;
  *) docker compose run --rm -T --no-deps game sh -c 'find /data -mindepth 1 -delete && tar xzf - -C /data' < "$file" ;; # the game moves the files into the database when it starts
esac
[ "$only" ] || docker compose up -d --no-build --wait game
echo "Restored $file"
