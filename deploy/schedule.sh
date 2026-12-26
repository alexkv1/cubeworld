#!/bin/sh
# Tells cron what to do and when. setup.sh and update.sh run this. All of it goes into
# the log:  sudo journalctl -t cubicworld
set -eu
cd "$(dirname "$0")/.."
umask 022
{ echo "# made by $PWD/deploy/schedule.sh, which overwrites changes"
  echo "* * * * * root '$PWD/deploy/update.sh' --auto 2>&1 | logger -t cubicworld"
  echo "0 4,10,16,22 * * * root { '$PWD/deploy/backup.sh' && '$PWD/deploy/bucket.sh' --send; } 2>&1 | logger -t cubicworld"
  echo "30 4 * * 0 root '$PWD/deploy/check-backup.sh' 2>&1 | logger -t cubicworld"
  echo "*/5 * * * * root '$PWD/deploy/status.sh' 2>&1 | logger -t cubicworld"; } > /etc/cron.d/.cubicworld # cron skips names with a dot
mv /etc/cron.d/.cubicworld /etc/cron.d/cubicworld
deploy/status.sh
