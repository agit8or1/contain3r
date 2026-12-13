#!/usr/bin/env bash
# Contain3r: one-time host setup that needs root (Debian 13, also in an unprivileged LXC).
#
#   bash deploy/install-root.sh --preflight     checks only; changes nothing; root not needed
#   bash deploy/install-root.sh                 as root (directly, or with sudo)
#
# Safe to run again: every step checks what is already done. A failed run stops at the failing
# step; see deploy/ROLLBACK.md. The log is kept in /var/log/contain3r-install-<time>.log and
# copies of every file it replaces are kept in /var/backups/contain3r/<time>/.
#
# Steps:
#  1. Preflight: Debian 13 with systemd, nginx, node, the built app and API, the app account.
#  2. Start-at-boot for the app account's services (loginctl enable-linger).
#  3. PostgreSQL 17 from Debian. Before anything is moved the API is stopped and a backup is
#     made and restore-tested. The backup is restored into the system cluster, which is then
#     compared table by table, revision by revision with the backup. Only then does the API
#     switch over. The development cluster's files are kept; its service is masked.
#  4. nginx serves only the built app from /srv/contain3r/www and proxies /api/ to
#     127.0.0.1:8787. The old site file is backed up; a failing config is rolled back at once.
#  5. The API starts as the app account (user service), and everything is checked over HTTP.
#
# Nothing listens on a new external port: PostgreSQL and the API listen on localhost only, and
# nginx keeps port 80. No container features beyond what an unprivileged LXC has are needed.
# Downloads: Debian packages through apt only.
set -Eeuo pipefail
umask 022
# the same tools whether root came in through sudo, su, or directly (pct enter / console)
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# pipelines below end in `grep >/dev/null`, never `grep -q`: with pipefail an early-exiting
# grep -q can fail the writer with SIGPIPE and make a true check look false

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WWW=/srv/contain3r/www
SITE=/etc/nginx/sites-available/contain3r
API_ADDR=127.0.0.1:8787
PG_VER=17
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BK="/var/backups/contain3r/$STAMP"

say() { printf '\n== %s\n' "$*"; }
die() { ERRLINE="${BASH_LINENO[0]}"; printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# The account the app runs as: APP_USER if given; otherwise the account that called sudo;
# otherwise (root logged in directly) the owner of the repository. Never root.
detect_app_user() {
  local u="${APP_USER:-}"
  if [ -z "$u" ] && [ -n "${SUDO_USER:-}" ] && [ "${SUDO_USER}" != root ]; then u="$SUDO_USER"; fi
  if [ -z "$u" ]; then u="$(stat -c %U "$REPO")"; fi
  [ -n "$u" ] && [ "$u" != root ] && [ "$u" != UNKNOWN ] || die "cannot tell which account runs Contain3r; set APP_USER=<account>"
  getent passwd "$u" >/dev/null || die "account $u does not exist"
  [ "$(id -u "$u")" -ge 1000 ] && [ "$(id -u "$u")" -lt 60000 ] || die "account $u is a system account; set APP_USER"
  printf '%s' "$u"
}

APP_USER="$(detect_app_user)" || exit 1
APP_UID="$(id -u "$APP_USER")"
APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"
DATA="$APP_HOME/contain3r-data"
RUNDIR="/run/user/$APP_UID"
UNITS="$APP_HOME/.config/systemd/user"
STATE="$DATA/system-postgres.json"
API_BIN="$REPO/apps/api/dist/server.mjs"
DEV_PG_BIN="$APP_HOME/pg/root/usr/lib/postgresql/$PG_VER/bin"

# Run as the app account with its own environment (runuser alone would keep HOME=/root).
as_app() {
  (cd "$REPO" && runuser -u "$APP_USER" -- env -i HOME="$APP_HOME" USER="$APP_USER" LOGNAME="$APP_USER" \
    PATH=/usr/local/bin:/usr/bin:/bin LANG=C.UTF-8 XDG_RUNTIME_DIR="$RUNDIR" \
    DBUS_SESSION_BUS_ADDRESS="unix:path=$RUNDIR/bus" "$@")
}
app_ctl() { as_app systemctl --user "$@"; }
api_cli() { as_app /usr/bin/node "$API_BIN" "$@"; }
port_busy() { ss -Hltn "sport = :$1" | grep . >/dev/null; }
# Files in the app account's home are written only BY that account (as_app), never by root:
# root writing or chown-ing there could be redirected by a planted symlink.
app_write() { as_app sh -c 'umask 077; cat > "$1.tmp" && mv -f "$1.tmp" "$1"' sh "$1"; }
app_pw() { as_app cat "$DATA/secrets/db-app.pw"; }
# the development cluster's unit is renamed (not masked: mask refuses a unit file in the same
# directory), so nothing can start it next to the system cluster; ROLLBACK.md renames it back
DEV_UNIT_OFF="contain3r-pg.service.moved-to-system-postgres"
dev_pg_off() {
  app_ctl stop contain3r-pg.service || true
  app_ctl disable contain3r-pg.service >/dev/null 2>&1 || true
  if [ -f "$UNITS/contain3r-pg.service" ]; then as_app mv -f "$UNITS/contain3r-pg.service" "$UNITS/$DEV_UNIT_OFF"; fi
  app_ctl daemon-reload
}
dev_pg_on() {
  if [ -f "$UNITS/$DEV_UNIT_OFF" ]; then as_app mv -f "$UNITS/$DEV_UNIT_OFF" "$UNITS/contain3r-pg.service"; fi
  app_ctl daemon-reload
  app_ctl enable contain3r-pg.service >/dev/null 2>&1 || true
  app_ctl start contain3r-pg.service
}

# ------------------------------------------------------------------ 1. preflight
preflight() {
  local bad=0
  check() { if eval "$2" >/dev/null 2>&1; then printf '  ok    %s\n' "$1"; else printf '  FAIL  %s\n' "$1"; bad=1; fi; }
  say "Preflight (app account: $APP_USER, home $APP_HOME, repository $REPO)"
  check "Debian 13" "grep -q '^13' /etc/debian_version"
  check "systemd is PID 1" "[ \"\$(ps -o comm= -p 1)\" = systemd ]"
  check "systemd-logind running (for start at boot)" "systemctl is-active --quiet systemd-logind"
  check "nginx installed" "command -v nginx || [ -x /usr/sbin/nginx ]"
  check "node at /usr/bin/node" "[ -x /usr/bin/node ]"
  check "curl, runuser, ss, python3" "command -v curl && command -v runuser && command -v ss && command -v python3"
  check "built web app (apps/web/dist/index.html)" "[ -f '$REPO/apps/web/dist/index.html' ]"
  check "built API ($API_BIN)" "[ -f '$API_BIN' ]"
  check "nginx site template" "[ -f '$REPO/deploy/nginx/contain3r.conf' ]"
  check "API unit template" "[ -f '$REPO/deploy/systemd-user/contain3r-api.service' ]"
  check "private data directory $DATA (mode 700)" "[ \"\$(stat -c %a '$DATA')\" = 700 ]"
  check "database password file" "[ -s '$DATA/secrets/db-app.pw' ]"
  check "database password has only safe characters" "grep -Eqx '[A-Za-z0-9_.+/=-]{16,}' '$DATA/secrets/db-app.pw'"
  check "postgresql-$PG_VER available from apt" "apt-cache policy postgresql-$PG_VER | grep -E 'Candidate: [0-9]'"
  check "at least 2 GB free on /" "[ \$(df --output=avail -k / | tail -1) -gt 2000000 ]"
  check "web directory is not inside the repository" "case '$WWW' in '$REPO'*) false;; *) true;; esac"
  if [ -d "$DATA/pgdata" ] && [ ! -f "$STATE" ]; then
    check "development PostgreSQL binaries (for the pre-move backup)" "[ -x '$DEV_PG_BIN/pg_dump' ]"
    echo "  info  the development database will be backed up, restore-tested and moved to the system PostgreSQL"
  elif [ -f "$STATE" ]; then
    echo "  info  the database was already moved ($STATE); that step is skipped"
  else
    echo "  info  no development database: the system PostgreSQL starts empty and the API creates the schema"
  fi
  [ "$bad" = 0 ] || die "preflight failed; nothing was changed"
}

# ------------------------------------------------------------------ failure handling
MOVING=0 API_JSON_SAVED=0 ERRLINE="?"
on_error() {
  local line="$1"
  printf '\nFAILED at line %s. Steps after it did not run. Log: %s\n' "$line" "${LOG:-}" >&2
  if [ "$MOVING" = 1 ]; then
    echo "Putting the development database back in service (nothing was written to the system cluster by the app)..." >&2
    systemctl stop "postgresql@$PG_VER-main" postgresql 2>/dev/null || true
    if [ "$API_JSON_SAVED" = 1 ]; then
      if [ -f "$BK/api.json" ]; then app_write "$DATA/api.json" < "$BK/api.json" || true; else as_app rm -f "$DATA/api.json" || true; fi
    fi
    dev_pg_on || true
    app_ctl start contain3r-api.service || true
  fi
  echo "Copies of replaced files: $BK. Rollback: $REPO/deploy/ROLLBACK.md" >&2
}

# ------------------------------------------------------------------ 2. start at boot
enable_user_services() {
  say "Start at boot for $APP_USER's services"
  loginctl enable-linger "$APP_USER"
  systemctl start "user@$APP_UID.service"
  for _ in $(seq 1 30); do [ -S "$RUNDIR/systemd/private" ] && break; sleep 1; done
  [ -S "$RUNDIR/systemd/private" ] || die "the user service manager of $APP_USER did not start"
  app_ctl daemon-reload
  echo "linger: $(loginctl show-user "$APP_USER" -p Linger --value)"
}

# ------------------------------------------------------------------ 3. PostgreSQL
psql_su() { (cd / && runuser -u postgres -- psql -X -v ON_ERROR_STOP=1 -q "$@"); }

install_postgres() {
  say "PostgreSQL $PG_VER (Debian package)"
  if ! dpkg -s "postgresql-$PG_VER" >/dev/null 2>&1; then
    port_busy 5432 && die "port 5432 is still in use; the new cluster would get another port"
    apt-get update
    # the cluster created by the package takes its encoding from the environment: use UTF-8
    LANG=C.UTF-8 LC_ALL=C.UTF-8 DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "postgresql-$PG_VER"
  fi
  if ! pg_lsclusters -h | awk -v v="$PG_VER" '$1==v && $2=="main"' | grep . >/dev/null; then
    LANG=C.UTF-8 LC_ALL=C.UTF-8 pg_createcluster --locale=C.UTF-8 --encoding=UTF8 "$PG_VER" main
  fi
  # local only, on the standard port; restarted only when a setting changes (re-runs stay quiet)
  local changed=0
  [ "$(pg_conftool -s "$PG_VER" main get listen_addresses 2>/dev/null)" = localhost ] || { pg_conftool "$PG_VER" main set listen_addresses localhost; changed=1; }
  [ "$(pg_conftool -s "$PG_VER" main get port 2>/dev/null)" = 5432 ] || { pg_conftool "$PG_VER" main set port 5432; changed=1; }
  # every host rule must be for 127.0.0.1/32 or ::1/128 (Debian's default)
  if awk '$1 ~ /^host/ && $4 != "127.0.0.1/32" && $4 != "::1/128"' "/etc/postgresql/$PG_VER/main/pg_hba.conf" | grep . >/dev/null; then
    die "/etc/postgresql/$PG_VER/main/pg_hba.conf allows non-local connections; fix it, then run this again"
  fi
  systemctl enable postgresql
  if [ "$changed" = 1 ]; then systemctl restart "postgresql@$PG_VER-main"; else systemctl start "postgresql@$PG_VER-main"; fi
  for _ in $(seq 1 30); do pg_isready -q -h 127.0.0.1 -p 5432 && break; sleep 1; done
  pg_lsclusters -h | awk -v v="$PG_VER" '$1==v && $2=="main" && $3==5432 && $4=="online"' | grep . >/dev/null \
    || die "the system cluster is not online on port 5432: $(pg_lsclusters -h)"

  # application role (password from the existing secret, passed on stdin, never on a command line)
  local pw; pw="$(app_pw)"
  grep -Eqx '[A-Za-z0-9_.+/=-]{16,}' <<<"$pw" || die "unexpected characters in the database password file"
  psql_su <<SQL
\set pw '$pw'
SELECT format('CREATE ROLE contain3r_app LOGIN CREATEDB PASSWORD %L', :'pw')
 WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'contain3r_app') \gexec
SELECT format('ALTER ROLE contain3r_app WITH LOGIN NOSUPERUSER NOCREATEROLE CREATEDB PASSWORD %L', :'pw') \gexec
SQL
}

create_db() { # name; UTF-8 like the development cluster
  if ! psql_su -tAc "SELECT 1 FROM pg_database WHERE datname = '$1'" | grep 1 >/dev/null; then
    runuser -u postgres -- createdb -O contain3r_app -E UTF8 -T template0 --locale=C.UTF-8 "$1"
  fi
}

move_database() {
  if [ -f "$STATE" ]; then
    say "Database already moved to the system PostgreSQL ($(cat "$STATE")); skipped"
    install_postgres; create_db contain3r; create_db contain3r_test
    return
  fi
  if [ ! -d "$DATA/pgdata" ]; then
    install_postgres; create_db contain3r; create_db contain3r_test
    write_api_json
    printf '{ "movedAt": "%s", "from": null }\n' "$STAMP" | app_write "$STATE"
    return
  fi

  say "Backing up the development database before moving it"
  dev_pg_on
  app_ctl stop contain3r-api.service || true     # no writes from here on
  MOVING=1
  local out file
  out="$(api_cli backup)"; echo "$out"
  grep -q 'restore test passed' <<<"$out" || die "the backup's restore test did not pass"
  file="$(sed -n 's#^backup .*/\([^/ ]*\.dump\) .*#\1#p' <<<"$out")"
  [ -n "$file" ] && [ -f "$DATA/backups/$file" ] || die "could not find the backup file"
  install -d -m 700 "$BK"; cp -p "$DATA/backups/$file" "$DATA/backups/$file.manifest.json" "$BK/"
  echo "Backup $file restore-tested; copy kept in $BK"

  say "Stopping the development PostgreSQL (its files stay in $DATA/pgdata)"
  dev_pg_off

  install_postgres
  # nothing of the app's is in the system cluster yet (the API has never used it), so a
  # database left by an earlier failed attempt is replaced
  runuser -u postgres -- dropdb --if-exists --force contain3r
  create_db contain3r; create_db contain3r_test

  say "Restoring into the system cluster and comparing"
  # as the app account; the password is read inside its shell, so it is on no command line
  as_app sh -c 'PGPASSWORD="$(cat "$HOME/contain3r-data/secrets/db-app.pw")" exec "$1" -h 127.0.0.1 -p 5432 \
    -U contain3r_app -d contain3r --no-owner --exit-on-error "$2"' sh "/usr/lib/postgresql/$PG_VER/bin/pg_restore" "$DATA/backups/$file"
  api_cli check-db "$file"
  write_api_json
  API_JSON_SAVED=1
  api_cli verify-backup "$file"            # restore test again, now with the system binaries
  printf '{ "movedAt": "%s", "from": "%s", "backup": "%s" }\n' "$STAMP" "$DATA/pgdata" "$file" | app_write "$STATE"
  MOVING=0
  echo "Database moved and verified."
}

write_api_json() {
  [ -f "$DATA/api.json" ] && { install -d -m 700 "$BK"; cp -p "$DATA/api.json" "$BK/api.json"; }
  # keeps any other settings; points the API at the system PostgreSQL programs
  as_app python3 -I -c '
import json, os, sys
p = sys.argv[1]
j = json.load(open(p)) if os.path.exists(p) else {}
j["pgBin"] = "/usr/lib/postgresql/17/bin"
j["pgLibPath"] = None
sys.stdout.write(json.dumps(j, indent=2) + "\n")' "$DATA/api.json" | app_write "$DATA/api.json"
}

# ------------------------------------------------------------------ API service
install_api_unit() {
  say "API service (user unit of $APP_USER)"
  install -d -m 700 "$BK"
  [ -f "$UNITS/contain3r-api.service" ] && cp -p "$UNITS/contain3r-api.service" "$BK/"
  as_app install -d "$UNITS"
  # without the dependency on the development cluster; waits for the system PostgreSQL by retrying
  sed -e '/^After=contain3r-pg.service/d' -e '/^Wants=contain3r-pg.service/d' \
    "$REPO/deploy/systemd-user/contain3r-api.service" | app_write "$UNITS/contain3r-api.service"
  app_ctl daemon-reload
  app_ctl enable contain3r-api.service >/dev/null
  app_ctl restart contain3r-api.service
}

# ------------------------------------------------------------------ 4. nginx
install_site() {
  say "nginx: serve only $WWW and proxy /api/"
  install -d -m 700 "$BK"
  [ -f "$SITE" ] && cp -p "$SITE" "$BK/nginx-site"
  ls -l /etc/nginx/sites-enabled/ > "$BK/nginx-sites-enabled.txt"
  install -d -o "$APP_USER" -g "$APP_USER" -m 755 /srv/contain3r "$WWW"
  if [ ! -f "$WWW/index.html" ]; then
    # the same files `npm run deploy` publishes; the next deploy replaces them
    as_app sh -c "mkdir -p '$WWW/apps/web' && cp -a '$REPO/apps/web/dist' '$WWW/apps/web/dist' && \
      cp -a '$REPO/legacy' '$WWW/legacy' && cp '$REPO/index.html' '$WWW/index.html' && cp '$REPO/LICENSE' '$WWW/LICENSE.txt'"
  fi
  sed -e "s#@LISTEN@#80#g" -e "s#@WWW@#$WWW#g" -e "s#@API@#$API_ADDR#g" "$REPO/deploy/nginx/contain3r.conf" > "$SITE.tmp"
  mv "$SITE.tmp" "$SITE"
  ln -sfn "$SITE" /etc/nginx/sites-enabled/contain3r
  if ! nginx -t; then
    echo "nginx rejected the new site; restoring the old one" >&2
    if [ -f "$BK/nginx-site" ]; then cp -p "$BK/nginx-site" "$SITE"; else rm -f "$SITE" /etc/nginx/sites-enabled/contain3r; fi
    die "nginx configuration test failed"
  fi
  systemctl reload nginx
  [ -f "$DATA/deploy.json" ] && cp -p "$DATA/deploy.json" "$BK/"
  printf '{ "mode": "www", "target": "%s", "url": "http://127.0.0.1/", "api": "/api/", "restartApi": true }\n' "$WWW" | app_write "$DATA/deploy.json"
}

# ------------------------------------------------------------------ 5. checks
http_code() { curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1$1"; }
final_checks() {
  say "Checks over HTTP"
  local ok=1 h
  for _ in $(seq 1 30); do h="$(curl -fsS http://127.0.0.1/api/health 2>/dev/null)" && break; sleep 1; done
  echo "  /api/health -> ${h:-no answer}"; grep -q '"status":"ok"' <<<"${h:-}" || ok=0
  for p in / /apps/web/dist/index.html /legacy/index.html; do
    c="$(http_code "$p")"; echo "  $p -> $c (want 200)"; [ "$c" = 200 ] || ok=0
  done
  for p in /.git/HEAD /package.json /apps/api/dist/server.mjs /scripts/deploy.mjs /docs/API.md /node_modules/ /deploy/install-root.sh /.stage/ /apps/web/src/main.tsx; do
    c="$(http_code "$p")"; echo "  $p -> $c (want 404)"; [ "$c" = 404 ] || ok=0
  done
  echo "  listening sockets:"; ss -Hltn | awk '{print "    " $4}' | sort -u
  ss -Hltn | awk '{print $4}' | grep -E '^(0\.0\.0\.0|\*|\[::\]):(5432|8787)$' >/dev/null && { echo "  PostgreSQL or the API is listening on all interfaces" >&2; ok=0; }
  [ "$ok" = 1 ] || die "some checks failed (see above); the setup is in place, see deploy/ROLLBACK.md"
}

main() {
  if [ "${1:-}" = --preflight ]; then preflight; echo; echo "Preflight passed. Nothing was changed."; exit 0; fi
  [ "$(id -u)" -eq 0 ] || die "run as root: sudo bash deploy/install-root.sh (or --preflight without root)"
  install -d -m 755 /var/log
  LOG="/var/log/contain3r-install-$STAMP.log"
  exec > >(tee -a "$LOG") 2>&1
  trap 'ERRLINE=$LINENO' ERR
  trap 'rc=$?; [ "$rc" = 0 ] || on_error "$ERRLINE"' EXIT
  preflight
  install -d -m 700 "$BK"
  enable_user_services
  move_database
  install_api_unit
  install_site
  final_checks
  say "Done. Log: $LOG. Copies of replaced files: $BK."
  echo "Next, as $APP_USER: cd $REPO && npm run deploy   (publishes to $WWW with the server connected)"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then main "$@"; fi
