#!/bin/sh
# Puts a backup back:  deploy/restore.sh backups/cubicworld-DATE.tar.gz
# Everything saved since that backup is replaced. It is backed up itself first.
set -eu
[ -f "${1:-}" ] || { echo "Usage: deploy/restore.sh backups/FILE.tar.gz" >&2; exit 1; }
file=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
cd "$(dirname "$0")/.."
gzip -t "$file"
KEEP=1000 deploy/backup.sh   # needs the game to be running; keeps every older backup
docker compose stop game
# Empty it first: parts of the wilderness changed since then would stay otherwise,
# next to players who no longer have what they built there, or have it twice.
docker compose run --rm -T game sh -c 'find /data -mindepth 1 -delete && tar xzf - -C /data' < "$file"
docker compose start game
echo "Restored $file"
