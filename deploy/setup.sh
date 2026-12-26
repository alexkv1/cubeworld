#!/bin/sh
# Sets the game up on an Ubuntu VM, or changes its address later. Safe to run again.
#   sudo deploy/setup.sh play.example.com    with a domain name that points here
#   sudo deploy/setup.sh                     without one: the address is made from the VM's IP
set -eu
umask 077
cd "$(dirname "$0")/.."
stop() { echo "$*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || stop "Run this with sudo."

# Building needs more memory than playing. Small VMs have no swap space of their own.
if [ "$(awk '/^MemTotal/{print $2}' /proc/meminfo)" -lt 2500000 ] && [ "$(wc -l < /proc/swaps)" -lt 2 ] && [ ! -e /swapfile ]; then
  echo "Adding 2 GB of swap space..."
  if fallocate -l 2G /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; then
    echo "/swapfile none swap sw 0 0" >> /etc/fstab
  else rm -f /swapfile; echo "That did not work here; going on without it."; fi
fi

echo "Installing Docker..."
export DEBIAN_FRONTEND=noninteractive LC_ALL=C.UTF-8
need="curl cron openssl git util-linux"
command -v docker >/dev/null || need="$need docker.io"
docker compose version >/dev/null 2>&1 || need="$need docker-compose-v2"
docker buildx version >/dev/null 2>&1 || need="$need docker-buildx"
# A new VM is often still busy with its own updates for a few minutes.
tries=0
until apt-get update -qq; do tries=$((tries + 1)); [ "$tries" -lt 20 ] || exit 1; echo "Trying again in 15 seconds..."; sleep 15; done
# shellcheck disable=SC2086
apt-get -o DPkg::Lock::Timeout=600 install -y -qq $need >/dev/null
systemctl enable --now --quiet docker cron

# Start with what is live, which is not always the newest on main. See update.sh.
if git fetch -q origin "+refs/heads/production:refs/remotes/origin/production" 2>/dev/null && [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/production)" ]; then
  git checkout -q --detach origin/production; exec deploy/setup.sh "$@"
fi

touch .env; chmod 600 .env
setting() { sed -n "s/^$1=//p" .env | tail -n 1; }
set_to() { { grep -v "^$1=" .env || true; echo "$1=$2"; } > .env.new; chmod 600 .env.new; mv .env.new .env; }
domain=${1:-$(setting DOMAIN)}
if [ -z "$domain" ]; then
  # sslip.io turns 1-2-3-4.sslip.io into 1.2.3.4, so HTTPS works without a domain.
  ip=$(curl -4 -fsS --max-time 15 https://checkip.amazonaws.com) || stop "Could not find this VM's public IP. Run: sudo deploy/setup.sh your-domain"
  echo "$ip" | grep -Eq '^[0-9]+(\.[0-9]+){3}$' || stop "Could not find this VM's public IP. Run: sudo deploy/setup.sh your-domain"
  domain=$(echo "$ip" | tr . -).sslip.io
fi
echo "$domain" | grep -Eq '^[A-Za-z0-9.-]+$' || stop "Give only the name, like play.example.com, without https:// or slashes."
set_to DOMAIN "$domain"
code=$(setting ADMIN_CODE)
[ "${#code}" -ge 12 ] || { code=$(openssl rand -hex 12); set_to ADMIN_CODE "$code"; }

set_to VERSION "$(git rev-parse --short HEAD)"
echo "Building and starting the game and its database (a few minutes the first time)..."
docker compose up -d --build --quiet-pull --wait || { docker compose logs --tail 20 game db; stop "The game did not start. The lines above say why."; }

# every night at 4 a backup, and every minute a look whether there is a new version to put live
{ echo "0 4 * * * root '$PWD/deploy/backup.sh' 2>&1 | logger -t cubicworld"
  echo "* * * * * root '$PWD/deploy/update.sh' --auto 2>&1 | logger -t cubicworld"; } > /etc/cron.d/cubicworld
chmod 644 /etc/cron.d/cubicworld

echo "Waiting for https://$domain ..."
tries=0
until curl -fsS --max-time 5 --resolve "$domain:443:127.0.0.1" "https://$domain/healthz" >/dev/null 2>&1; do
  tries=$((tries + 1))
  [ "$tries" -lt 40 ] || stop "The game runs, but there is no HTTPS certificate yet. Check that:
  - ports 80 and 443 are open in your VM provider's firewall
  - $domain points at this VM's IP address
Then run this again. For details: docker compose logs web"
  sleep 3
done
echo "
Ready: https://$domain
To become admin, make an account there and type this in the chat:
  /admin $code
Keep that code to yourself. It is also in $PWD/.env"
