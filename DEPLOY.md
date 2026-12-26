# Running CubicWorld on a VM

These steps are for a DigitalOcean droplet. Any other VM with Ubuntu 24.04, a public
IP address and ports 80 and 443 open works the same way.

## 1. Create the droplet

In [DigitalOcean](https://cloud.digitalocean.com/droplets/new), choose:

- **Region**: the one nearest to your players
- **Image**: Ubuntu 24.04 (LTS)
- **Size**: Basic, Regular, 1 CPU with 2 GB of memory. 1 GB works too.
- **Authentication**: SSH key, or a strong password

If you add a cloud firewall, let in TCP ports 22, 80 and 443, and UDP port 443.

## 2. Install the game

Open the droplet's **Console** on its page, or sign in with `ssh root@DROPLET-IP`, and paste:

```bash
sudo git clone https://github.com/alexkv1/cubeworld /opt/cubeworld
sudo /opt/cubeworld/deploy/setup.sh
```

This installs Docker, adds swap space if there is little memory, makes the passwords and
an admin code, starts the game, its MySQL database and HTTPS, and turns on a backup every
6 hours. It takes a few minutes and ends by showing the game's address and your admin code. The game starts again by
itself when the droplet restarts.

You need no domain name for this. The address looks like `https://203-0-113-7.sslip.io`:
[sslip.io](https://sslip.io) is a free service that turns such a name into the IP
address in it. That is good for trying things out; get a domain for real players.

### Close everything else

Only SSH, HTTP and HTTPS need to be open. If you sign in with an SSH key, turn passwords off
too. Keep this window open until signing in works in a second one:

```bash
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw --force enable
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/00-cubicworld.conf
sshd -t && systemctl reload ssh
```

### Use your own domain

1. Where you bought the domain, open its DNS settings and add an **A record**: as name
   `@` for `example.com` or `play` for `play.example.com`, as value the droplet's IP
   address. Remove other A or AAAA records with that same name.
2. Wait until `ping play.example.com` shows the droplet's IP address. That can take from
   a minute to an hour.
3. On the server: `sudo /opt/cubeworld/deploy/setup.sh play.example.com`

The HTTPS certificate comes by itself. Accounts and worlds stay; players sign in again
at the new address. If the domain is at Cloudflare, set the record to "DNS only".

## 3. Become admin

Open the address, make an account, and type the line that the setup showed into the
chat: `/admin <code>`. To see the code again: `sudo cat /opt/cubeworld/.env`. The
first account does **not** become admin by itself on a VM.

## 4. Put new versions live

The server follows the branch `production`, and nobody pushes to that branch by hand:

1. A change is merged into `main`.
2. GitHub runs all tests, also against a real MySQL. If one fails, nothing goes live.
3. If they pass, GitHub moves `production` to that change.
4. The server looks every minute. It builds the new version while the old one keeps
   running, warns the players, and 30 seconds later stops the game, makes a backup, and
   starts the new version. Players come back by themselves, usually in under a minute.
5. If the new version doesn't come up healthy, the server puts the old version and the
   backup back, and doesn't try that version again.

**So merging into `main` means releasing to players.** They get at most one restart every
30 minutes (`DEPLOY_EVERY` in `.env`); what is merged in between goes live together.
Changes to only the guide or the tests cause no restart. Whoever can merge into `main`
can run code on the server, so be careful whom you give access to the repository.

| Task | How |
|---|---|
| Put it live now, without waiting | `sudo /opt/cubeworld/deploy/update.sh` |
| See which version is live | open `https://your-address/healthz` |
| See what was put live, and what went wrong | `sudo journalctl -t cubicworld` |
| Hold back releases | On GitHub: Settings > Secrets and variables > Actions > Variables, set `AUTO_DEPLOY` to `false`. Then only Actions > Test and release > Run workflow puts `main` live |

**Changing the tables**: add a step at the end of `STEPS` in `server/db-worker.js`. The
game brings the database up to date when it starts.

## 5. The database

Everything the game saves is in the MySQL database `cubicworld` on this server. It is
yours, and it can't be reached from the internet. The passwords are made on the server
and stay there.

```bash
sudo /opt/cubeworld/deploy/mysql.sh
```

| Table | What is in it |
|---|---|
| `players` | one row for each account, with `role`, `gems`, `xp` |
| `guests` | one row for each player without an account. It moves to `players` when they make one, and goes away 30 days after their last visit, or after one day if they had done nothing |
| `worlds` | one row for each private world, with its `owner` |
| `wilderness` | one row for each strip of 32 tiles that somebody changed |
| `server` | guilds, bans and mutes, and the secret that decides where ore and treasure lie. Don't show that one to anybody |
| `damaged` | what the game could not read, kept to look at; normally empty |
| `steps` | which changes to the tables are done |

The column `data` holds all of a record as JSON; the others are read from it. Some
questions to ask:

```sql
SELECT name, gems, xp FROM players ORDER BY gems DESC LIMIT 10;
SELECT name, data->'$.inventory' FROM players WHERE name = 'somebody';
SELECT owner, COUNT(*) FROM worlds GROUP BY owner;
```

Looking is always safe. The game keeps players and places that are in use in memory, so
stop it before you change something: `sudo docker compose stop game`, and `start game`
after, in `/opt/cubeworld`.

**From a program on your own computer**, such as DBeaver, TablePlus or MySQL Workbench:
connect over SSH (`root@DROPLET-IP`) to host `127.0.0.1`, port `3307`, user `root`. This
shows the password: `sudo /opt/cubeworld/deploy/mysql.sh --password`

## 6. Look after it

| Task | Command |
|---|---|
| Back up now | `sudo /opt/cubeworld/deploy/backup.sh` |
| See the backups (the newest 60 are kept) | `sudo ls -lh /opt/cubeworld/backups` |
| Restore one (backs up the present state, then replaces all of it) | `sudo /opt/cubeworld/deploy/restore.sh /opt/cubeworld/backups/FILE.sql.gz` |
| Try whether the newest backup can be restored (cron does this every Sunday) | `sudo /opt/cubeworld/deploy/check-backup.sh` |
| See the game's log | `cd /opt/cubeworld && sudo docker compose logs -f game` |
| Is it running? | open `https://your-address/healthz` |

### Keep the backups in a bucket

A backup on the same disk does not survive losing the disk. A storage bucket keeps copies
elsewhere: every one for 30 days, and the first of each month for 400 days.

1. Make a **private** bucket, and a key that can read and write in that bucket only:
   - **Cloudflare R2**: R2 > Create bucket. Then Manage API tokens > Create, with "Object
     Read & Write" for this bucket. It shows the endpoint, the key ID and the secret.
   - **DigitalOcean Spaces**: Create > Spaces Object Storage, with file listing restricted,
     in another region than the droplet. Then make an access key with read, write and delete
     for this bucket. The endpoint is on the bucket's page.
2. Run this on your own computer, and paste the four things it asks for:

   ```bash
   ssh -t root@DROPLET-IP /opt/cubeworld/deploy/bucket.sh
   ```

It tries the key, refuses a bucket that everybody can read, sends the first backup, and
tests that it can be restored. The key stays on the server, in `/opt/cubeworld/.bucket`.
Run it again to change the bucket or the key.

Whoever breaks into the server could delete the copies with that key. A rule in the bucket
prevents it: "Bucket lock rules" at R2, or versioning at Spaces.

**When the server is lost**: do step 2 of this guide on a new one, run `deploy/bucket.sh`
with the same bucket, and then

```bash
sudo /opt/cubeworld/deploy/bucket.sh --list
sudo /opt/cubeworld/deploy/bucket.sh --get recent/FILE.sql.gz
sudo /opt/cubeworld/deploy/restore.sh /opt/cubeworld/backups/FILE.sql.gz
```

Take the last file from before the loss: the new server has sent one of its own, with an
empty game in it. Everything since that backup is gone, which is 6 hours at most.

### Hear about problems

GitHub looks at the game every 10 minutes (`.github/workflows/watch.yml`), from outside, so
it also notices when the whole server is gone. Tell it where the game is: Settings >
Secrets and variables > Actions > New repository secret, with the name `SITE_URL` and for
example `https://play.example.com` as value.

It opens an issue, assigned to the owner of the repository, and GitHub mails them. The issue
closes by itself when all is well again. It looks for:

- the game does not answer for two minutes, or its HTTPS certificate is about to run out
- no backup in the last 8 hours, on the server or in the bucket
- a backup that can't be restored, or none tested for 8 days
- a new version that could not be put live
- a disk that is almost full

The server finds the last four itself, every 5 minutes, and shows them at
`https://your-address/status.json`. GitHub stops such workflows in a public repository
after 60 days without any change to the code, and mails you before it does.

## What is saved, and when

The game saves every few seconds. Stopping it, updates and restarts save everything
first. After a power cut or a crash the last few seconds can be lost, but nothing is
copied: players are stored together with the land they changed, in one transaction.
Backups hold everything as it was at one moment.

Untouched wilderness takes no space, because it is made again from its number. A changed
strip is 2 to 10 KB in most cases, and there are 62,500 at most.

A server from before there was a database moves its files into MySQL on the first start,
and checks every one. The old files stay in the volume `game-data`, but are not used
any more.

## Settings (environment variables)

`setup.sh` fills in `DOMAIN` and `ADMIN_CODE` in `.env`, and `MAX_PLAYERS` can go there
too. After changing it, run `setup.sh` again. The others are for running the game
without Docker, or go under `environment` in `docker-compose.yml`.

| Name | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `3000`, all addresses | Where the server listens |
| `NODE_ENV` | – | `production`: the first account is not made admin |
| `ADMIN_CODE` | random at each start, shown in the log | Code for `/admin`; shorter than 12 characters is ignored |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_NAME`, `DB_PASSWORD` or `DB_PASSWORD_FILE` | – , 3306, `game`, `cubicworld`, – | The MySQL database (Compose sets this). Without `DB_HOST` the game saves in files, which is handy for trying things out |
| `DATA_DIR`, `WORLDS_DIR` | `data/`, `worlds/` | Where those files are |
| `TRUST_PROXY` | off | `1` when behind a reverse proxy (Compose sets this). Leave it off otherwise, or players can fake their address |
| `MAX_PLAYERS`, `MAX_PER_WORLD` | 300, 60 | Player limits |
| `MAX_CONN_PER_IP`, `REGISTER_PER_HOUR` | 12, 10 | Limits per network address. New guests and new accounts count together; a guest who makes an account counts once |
| `NEW_WORLDS_PER_HOUR` | 10 | New private worlds per network address, three times as many at once |

## Moderation

`/kick`, `/mute <name> [seconds]`, `/ban <name> [hours] [reason]` and `/unban`
work for mods and admins; bans and mutes survive restarts. `/resetpw <name>`
(admin) gives a player who forgot their password a temporary one. Lines starting
with `[anti-cheat]` in the log show players whose game keeps sending movement
the physics does not allow.

`tools/loadtest.js` simulates players against a throwaway server.
