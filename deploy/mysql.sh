#!/bin/sh
# Opens the game's database, as its owner:  sudo deploy/mysql.sh
#   sudo deploy/mysql.sh -e 'SELECT name, gems FROM players'    ask one thing
#   sudo deploy/mysql.sh --password                             show the password, for other programs
set -eu
cd "$(dirname "$0")/.."
[ "${1:-}" != --password ] || { docker compose exec -T db cat /secrets/root; echo; exit; }
tty=-T; [ -t 0 ] && [ -t 1 ] && tty=
# shellcheck disable=SC2016,SC2086
exec docker compose exec $tty db sh -c 'MYSQL_PWD=$(cat /secrets/root) exec mysql -uroot -D cubicworld --default-character-set=utf8mb4 "$@"' mysql "$@"
