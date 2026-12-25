# Running CubicWorld on a VM

These steps are for a DigitalOcean droplet. Any other VM with Ubuntu 24.04, a public
IP address and ports 80 and 443 open works the same way.

## 1. Create the droplet

In [DigitalOcean](https://cloud.digitalocean.com/droplets/new), choose:

- **Region**: the one nearest to your players
- **Image**: Ubuntu 24.04 (LTS)
- **Size**: Basic, Regular, 1 CPU with 2 GB of memory. 1 GB works too.
- **Authentication**: SSH key, or a strong password

If you add a cloud firewall, let in TCP ports 22, 80 and 443.

## 2. Install the game

Open the droplet's **Console** on its page, or sign in with `ssh root@DROPLET-IP`, and paste:

```bash
sudo git clone https://github.com/alexkv1/cubeworld /opt/cubeworld
sudo /opt/cubeworld/deploy/setup.sh
```

This installs Docker, adds swap space if there is little memory, makes an admin code,
starts the game with HTTPS, and turns on a backup every night. It takes a few minutes
and ends by showing the game's address and your admin code. The game starts again by
itself when the droplet restarts.

You need no domain name for this. The address looks like `https://203-0-113-7.sslip.io`:
[sslip.io](https://sslip.io) is a free service that turns such a name into the IP
address in it. That is good for trying things out; get a domain for real players.

**With a domain**, now or later: add an A record for it that points at the droplet's IP
address, wait until it works, and run

```bash
sudo /opt/cubeworld/deploy/setup.sh play.example.com
```

Accounts and worlds stay. Players sign in again at the new address.

## 3. Become admin

Open the address, make an account, and type the line that the setup showed into the
chat: `/admin <code>`. To see the code again: `sudo cat /opt/cubeworld/.env`. The
first account does **not** become admin by itself on a VM.

## 4. Look after it

| Task | Command |
|---|---|
| Update to the newest version (backs up first) | `sudo /opt/cubeworld/deploy/update.sh` |
| Back up now | `sudo /opt/cubeworld/deploy/backup.sh` |
| See the backups (the newest 14 are kept) | `sudo ls -lh /opt/cubeworld/backups` |
| Restore one (backs up the present state, then replaces all of it) | `sudo /opt/cubeworld/deploy/restore.sh /opt/cubeworld/backups/FILE.tar.gz` |
| See the log | `cd /opt/cubeworld && sudo docker compose logs -f game` |
| Health check | open `https://your-address/healthz` |

A backup on the same disk does not survive losing the disk. Copy the newest one to
your own computer now and then, by running this **there**:

```bash
ssh root@DROPLET-IP 'cat $(ls -t /opt/cubeworld/backups/*.gz | head -n 1)' > cubicworld-backup.tar.gz
```

## What is saved, and when

Accounts are in `/data/players`, worlds in `/data/worlds`. The wilderness is in
`/data/worlds/open`, one small file for each strip of 32 tiles that somebody has
changed; the rest is made again from its number, so untouched land takes no
space. A strip is 2 to 10 KB in most cases, and there are 62,500 at most: allow
1 GB of disk for a wilderness that is changed from end to end.

The game saves every few seconds. `docker compose stop`, updates and restarts
save everything first. After a power cut or a crash the last few seconds can be
lost, but nothing is copied: players are stored together with the land they
changed. Backups work while the game runs, and hold everything as it was at one
moment.

## Settings (environment variables)

`setup.sh` fills in `DOMAIN` and `ADMIN_CODE` in `.env`, and `MAX_PLAYERS` can go there
too. After changing it, run `setup.sh` again. The others are for running the game
without Docker, or go under `environment` in `docker-compose.yml`.

| Name | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `3000`, all addresses | Where the server listens |
| `NODE_ENV` | – | `production`: the first account is not made admin |
| `ADMIN_CODE` | random at each start, shown in the log | Code for `/admin`; shorter than 12 characters is ignored |
| `DATA_DIR`, `WORLDS_DIR` | `data/`, `worlds/` | Where accounts and worlds are saved |
| `TRUST_PROXY` | off | `1` when behind a reverse proxy (Compose sets this). Leave it off otherwise, or players can fake their address |
| `MAX_PLAYERS`, `MAX_PER_WORLD` | 300, 60 | Player limits |
| `MAX_CONN_PER_IP`, `REGISTER_PER_HOUR` | 12, 10 | Limits per network address |
| `NEW_WORLDS_PER_HOUR` | 10 | New private worlds per network address, three times as many at once |

## Moderation

`/kick`, `/mute <name> [seconds]`, `/ban <name> [hours] [reason]` and `/unban`
work for mods and admins; bans and mutes survive restarts. `/resetpw <name>`
(admin) gives a player who forgot their password a temporary one. Lines starting
with `[anti-cheat]` in the log show players whose game keeps sending movement
the physics does not allow.

`tools/loadtest.js` simulates players against a throwaway server.
