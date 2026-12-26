#!/bin/sh
# Keeps copies of the backups in a storage bucket, away from this server. Works with
# Cloudflare R2, DigitalOcean Spaces and anything else that speaks S3.
#   sudo deploy/bucket.sh               set it up, or change it: asks for the bucket and its key
#   sudo deploy/bucket.sh --send        copy the newest backup there (cron does this)
#   sudo deploy/bucket.sh --list        what is there
#   sudo deploy/bucket.sh --get FILE    fetch one, for restore.sh
# The key stays in the file .bucket on this server.
set -eu
umask 077
cd "$(dirname "$0")/.."
stop() { echo "$*" >&2; exit 1; }
conf=${BUCKET_CONF:-.bucket}
cloud() { rclone --config "$conf" --use-server-modtime --retries "${tries:-3}" --low-level-retries "${tries:-10}" --contimeout 20s "$@"; }

send() {
  file=$(ls -1t backups/cubicworld-*.sql.gz 2>/dev/null | head -n 1); [ "$file" ] || stop "There is no backup to send yet."
  name=$(basename "$file") month=$(date +%Y-%m)
  cloud copyto "$file" "backups:recent/$name" || stop "The backup could not be copied to the bucket."
  touch .sent
  # The first one of each month stays for longer.
  [ "$(cloud lsf "backups:monthly/" --include "cubicworld-$month-*" 2>/dev/null)" ] || cloud copyto "$file" "backups:monthly/$name" || stop "The backup of the month could not be copied to the bucket."
  # A bucket can be set to refuse deleting. Then its own rules decide what goes.
  { cloud delete backups:recent --min-age 30d && cloud delete backups:monthly --min-age 400d; } 2>/dev/null || echo "Old backups in the bucket could not be deleted."
  echo "Copied $name to the bucket"
}

case "${1:-}" in
  --send) [ -f "$conf" ] || exit 0; send; exit ;;
  --list) [ -f "$conf" ] || stop "No bucket is set up yet. Run: sudo deploy/bucket.sh"; cloud lsf -R --files-only --format tsp --separator '  ' backups: | sort; exit ;;
  --get) [ -f "$conf" ] || stop "No bucket is set up yet. Run: sudo deploy/bucket.sh"
    [ "${2:-}" ] || stop "Usage: deploy/bucket.sh --get recent/FILE.sql.gz    (see --list)"
    mkdir -p backups; to="backups/$(basename "$2")"; cloud copyto "backups:$2" "$to"; [ -f "$to" ] || stop "It is not there. See: deploy/bucket.sh --list"
    echo "Fetched it. To put it back: sudo deploy/restore.sh $to"; exit ;;
  "") ;;
  *) stop "Unknown: $1" ;;
esac

[ "$(id -u)" = 0 ] || stop "Run this with sudo."
command -v rclone >/dev/null || { echo "Installing rclone, which does the copying..."; apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=600 install -y -qq rclone >/dev/null; }
echo "
You need a private bucket and a key that can read and write in it. DEPLOY.md says how
to get them. What you type here stays on this server."
ask() { printf '%s: ' "$1" >&2; IFS= read -r answer || stop "Stopped."; answer=$(printf %s "$answer" | tr -d '[:space:]'); [ "$answer" ] || stop "Nothing entered, so nothing was changed."; }
ask "Endpoint (https://...)"; endpoint=${answer%/}
case "$endpoint" in https://*) ;; http://127.0.0.1:*) ;; http://*) stop "It must start with https://" ;; *) endpoint=https://$endpoint ;; esac
ask "Name of the bucket"; bucket=$answer
echo "$bucket" | grep -Eq '^[a-z0-9][a-z0-9.-]{1,62}$' || stop "A bucket's name has only small letters, digits, dots and dashes."
# Both providers also show an address with the bucket's name in it.
endpoint=$(printf %s "$endpoint" | sed -e "s#^https://$bucket\\.#https://#" -e "s#/$bucket\$##")
ask "Access key ID"; id=$answer
[ ! -t 0 ] || { trap 'stty echo' EXIT; trap 'exit 1' INT TERM; stty -echo; }
ask "Secret access key (not shown while you type or paste)"; secret=$answer
[ ! -t 0 ] || { stty echo; trap - EXIT; }; echo
case "$endpoint" in
  *.r2.cloudflarestorage.com) provider=Cloudflare region=auto ;;
  *.digitaloceanspaces.com) provider=DigitalOcean region= ;;
  *) provider=Other region= ;;
esac
real=$conf; conf=$conf.new; trap 'rm -f "$real.new"' EXIT; trap 'exit 1' INT TERM
cat > "$conf" <<END
[store]
type = s3
provider = $provider
region = $region
endpoint = $endpoint
access_key_id = $id
secret_access_key = $secret
acl = private
no_check_bucket = true

[backups]
type = alias
remote = store:$bucket
END
echo "Trying it: write, read, delete..."
tries=1 # a wrong address should say so at once
test="test-$(date +%s)"
echo "$test" | cloud rcat "backups:$test" || stop "Writing to the bucket did not work, so nothing was changed. Check the endpoint, the name, and that the key may write."
[ "$(cloud cat "backups:$test")" = "$test" ] || stop "Reading from the bucket did not work, so nothing was changed."
if curl -fs --max-time 15 "$endpoint/$bucket/$test" 2>/dev/null | grep -q "$test"; then
  cloud deletefile "backups:$test" || true
  stop "Everybody can read this bucket, and backups hold everybody's accounts. Make it private, then run this again."
fi
cloud deletefile "backups:$test" || echo "(It can't delete. That is fine if the bucket has rules of its own for old files.)"
mv "$conf" "$real"; conf=$real tries=
echo "It works. Making a backup and sending it..."
deploy/backup.sh; send
deploy/check-backup.sh
[ ! -f status/status.json ] || deploy/status.sh
echo "Done. From now on every backup that is made on schedule goes to the bucket too."
