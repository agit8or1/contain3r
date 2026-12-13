# Rolling back deploy/install-root.sh

The installer writes a log to `/var/log/contain3r-install-<time>.log`. It keeps copies of every
file it replaces in `/var/backups/contain3r/<time>/`, readable by root only:

| Copy | Original |
|---|---|
| `nginx-site` | `/etc/nginx/sites-available/contain3r` |
| `nginx-sites-enabled.txt` | listing of `/etc/nginx/sites-enabled/` |
| `api.json`, `deploy.json` | `~designer/contain3r-data/` (only if they existed) |
| `contain3r-api.service` | `~designer/.config/systemd/user/` |
| `contain3r-contain3r-<time>.dump` and `.manifest.json` | the restore-tested backup taken before the move |

Nothing is ever deleted:
- The development database stays in `~designer/contain3r-data/pgdata`.
- Its service file is renamed to `contain3r-pg.service.moved-to-system-postgres`.
- `~designer/contain3r-data/system-postgres.json` records that the move finished.

Below, `<time>` is the folder name in `/var/backups/contain3r/` and `A=designer`.

## When the installer fails

It stops at the failing step and prints the line and the log path.

- **If it failed while moving the database**, it has already put things back. The development
  database and the API are running again, the system PostgreSQL is stopped, and `api.json` is
  restored. Nothing the app wrote is in the system cluster at that point.
- **If it failed in the nginx step**, a configuration that `nginx -t` rejects is replaced by the
  old one at once.
- **Otherwise**, fix the cause shown in the log and run the installer again. Every step checks
  what is already done.

## Full rollback (as root)

Do the steps in order and skip any that do not apply.

```bash
A=designer; T="<time>"; B=/var/backups/contain3r/$T     # <time>: the folder name in /var/backups/contain3r
as_a() { runuser -u $A -- env HOME=/home/$A XDG_RUNTIME_DIR=/run/user/$(id -u $A) "$@"; }

# 1. web server back to the previous site
cp -p $B/nginx-site /etc/nginx/sites-available/contain3r && nginx -t && systemctl reload nginx

# 2. keep what the app wrote since the move: a restore-tested backup from the system cluster
as_a /usr/bin/node /opt/contain3r/apps/api/dist/server.mjs backup     # prints the file name

# 3. API back to the development PostgreSQL
as_a systemctl --user stop contain3r-api.service
systemctl stop postgresql && systemctl disable postgresql
U=/home/$A/.config/systemd/user
as_a mv $U/contain3r-pg.service.moved-to-system-postgres $U/contain3r-pg.service
as_a cp /opt/contain3r/deploy/systemd-user/contain3r-api.service $U/contain3r-api.service
as_a rm -f /home/$A/contain3r-data/api.json /home/$A/contain3r-data/system-postgres.json
[ -f $B/api.json ] && as_a sh -c 'cat > ~/contain3r-data/api.json' < $B/api.json     # earlier settings, if any
as_a systemctl --user daemon-reload
as_a systemctl --user enable --now contain3r-pg.service contain3r-api.service

# 4. only if the app was used after the move: load the backup from step 2 into the development
#    database (replace FILE; this overwrites the development copy with the newer data)
as_a sh -c 'PGPASSWORD=$(cat ~/contain3r-data/secrets/db-app.pw) LD_LIBRARY_PATH=~/pg/root/usr/lib/x86_64-linux-gnu \
  ~/pg/root/usr/lib/postgresql/17/bin/pg_restore -h 127.0.0.1 -U contain3r_app -d contain3r --clean --if-exists --no-owner \
  ~/contain3r-data/backups/FILE'

# 5. deploys back to in-place mode, and (optionally) no start at boot
as_a rm -f /home/$A/contain3r-data/deploy.json
[ -f $B/deploy.json ] && as_a sh -c 'cat > ~/contain3r-data/deploy.json' < $B/deploy.json
loginctl disable-linger $A          # optional: user services then stop at logout
```

Afterwards:
- Check `curl -s http://127.0.0.1:8787/api/health`.
- As the app account, run `npm run deploy` (it publishes in-place again).
- The system PostgreSQL package and its data in `/var/lib/postgresql` can stay. Remove them only
  when no longer needed: `apt-get purge postgresql-17` deletes that cluster's data.

## Restoring the pre-move backup by itself

```bash
as_a /usr/bin/node /opt/contain3r/apps/api/dist/server.mjs verify-backup FILE   # restore test; FILE = the .dump file name
```

The file and its manifest are in `~designer/contain3r-data/backups/`, with a copy in
`/var/backups/contain3r/<time>/`.
