#!/bin/sh
# Tries whether the newest backup can really be put back:  sudo deploy/check-backup.sh
# Loads it into a database of its own, beside the one of the game, compares the two, and
# removes it. Takes it from the bucket if there is one. Cron runs this once a week.
set -eu
umask 077
cd "$(dirname "$0")/.."
bad() { echo failed > .checked; echo "The backup can NOT be restored: $*" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"; deploy/mysql.sh -e "DROP DATABASE IF EXISTS backup_test" </dev/null || true' EXIT; trap 'exit 1' INT TERM
if [ -f .bucket ]; then
  name=$(rclone --config .bucket lsf backups:recent | sort | tail -n 1); [ "$name" ] || bad "there is none in the bucket"
  rclone --config .bucket copyto "backups:recent/$name" "$tmp/backup.gz" || bad "it could not be fetched from the bucket"; from="the bucket"
else
  name=$(ls -1t backups/cubicworld-*.sql.gz 2>/dev/null | head -n 1); [ "$name" ] || bad "there is none"
  cp "$name" "$tmp/backup.gz"; name=$(basename "$name") from="this server"
fi
gzip -dc "$tmp/backup.gz" > "$tmp/backup.sql" || bad "$name is damaged"
tail -n 1 "$tmp/backup.sql" | grep -q '^-- Dump completed' || bad "$name is not complete"
if grep -Eq '^(USE|CREATE DATABASE|DROP DATABASE) ' "$tmp/backup.sql"; then bad "$name names a database of its own"; fi # it would load into the game's
ask() { deploy/mysql.sh -N -e "$1" </dev/null; }
ask 'DROP DATABASE IF EXISTS backup_test; CREATE DATABASE backup_test'
deploy/mysql.sh -D backup_test < "$tmp/backup.sql" || bad "MySQL does not take $name"
tables() { ask "SELECT table_name FROM information_schema.tables WHERE table_schema = '$1' ORDER BY 1"; }
[ "$(tables backup_test)" = "$(tables cubicworld)" ] || bad "$name has other tables than the game"
said=
for t in players worlds wilderness; do
  was=$(ask "SELECT COUNT(*) FROM backup_test.$t") now=$(ask "SELECT COUNT(*) FROM cubicworld.$t")
  [ $((was * 2)) -ge "$now" ] || bad "$name has only $was of $now $t" # a few are always newer than the backup
  said="$said, $was $t"
done
echo ok > .checked
echo "The backup $name from $from can be restored: ${said#, }"
