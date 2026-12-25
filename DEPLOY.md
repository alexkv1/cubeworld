# Running CubicWorld on a VM

You need a Linux VM with Docker (1 CPU and 1 GB of memory is plenty to start),
a domain name pointing at its IP address, and ports 80 and 443 open.

```bash
git clone https://github.com/alexkv1/cubeworld && cd cubeworld
cp .env.example .env      # set DOMAIN and ADMIN_CODE
docker compose up -d --build
```

Open `https://your-domain`, register, and type `/admin <your code>` in chat to
become admin. On a VM the first account does **not** become admin by itself.

| Task | Command |
|---|---|
| See the log | `docker compose logs -f game` |
| Update | `git pull && docker compose up -d --build` (players reconnect by themselves) |
| Back up | `deploy/backup.sh` (daily: `0 4 * * * /path/to/cubeworld/deploy/backup.sh` in `crontab -e`) |
| Restore | `deploy/restore.sh backups/FILE.tar.gz` (backs up the present state, then replaces all of it) |
| Health check | `https://your-domain/healthz` |

Copy backups off the VM now and then; a backup on the same disk does not survive
losing the disk.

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
