#!/bin/sh
# Looks whether something on this server needs attention, and puts the answer where
# deploy/watch.sh can read it from outside: https://your-address/status.json
# Everybody can read that, so it says only what is wrong. Cron runs this every 5 minutes.
set -eu
umask 022
cd "$(dirname "$0")/.."
found=
problem() { found="$found${found:+,}\"$1\""; }
older() { [ -z "$(find "$1" -mmin "-$2" 2>/dev/null)" ]; } # or not there at all
last=$(ls -1t backups/cubicworld-*.sql.gz 2>/dev/null | head -n 1)
if older "${last:-none}" 480; then problem "No backup was made in the last 8 hours."; fi
if [ -f .bucket ] && older .sent 480; then problem "No backup reached the storage bucket in the last 8 hours."; fi
if [ -f .checked ]; then
  if [ "$(cat .checked)" != ok ]; then problem "The last test of a backup failed."
  elif older .checked 11520; then problem "No backup was tested in the last 8 days."; fi
fi
if [ -s .failed ] && [ "$(cat .failed)" = "$(git rev-parse -q --verify "origin/$(sed -n 's/^BRANCH=//p' .env | tail -n 1 | grep . || echo production)" || true)" ]; then problem "The newest version could not be put live. The old one keeps running."; fi
if [ "$(df --output=pcent . | tail -n 1 | tr -dc 0-9)" -ge 90 ]; then problem "The disk is almost full."; fi
mkdir -p status
printf '{"at":%s,"problems":[%s]}\n' "$(date +%s)" "$found" > status/status.json.new
mv status/status.json.new status/status.json
