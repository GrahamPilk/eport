#!/usr/bin/env bash
# Puts grahampilkington.com on a server that already runs other sites behind Caddy.
# Run as root. Run it again to update the site to the latest version of the repo.
#
# What it touches: a "site" user, /srv/site, /etc/site-publisher.env, one systemd
# service, one new file in /etc/caddy/sites/, and one import line at the end of
# /etc/caddy/Caddyfile. It backs that file up, checks the result, and puts the
# backup back if the new config is invalid or any other site stops answering.
set -euo pipefail

DOMAIN=grahampilkington.com
REPO=${REPO:-https://github.com/GrahamPilk/eport.git}
CADDYFILE=${CADDYFILE:-/etc/caddy/Caddyfile}
PORT=8787
NODE_VERSION=22.24.0
HOME_DIR=/home/site SRC=/home/site/site RELEASES=/srv/site ENV_FILE=/etc/site-publisher.env
SNIPPET=$(dirname "$CADDYFILE")/sites/grahampilkington.caddy

say()  { printf '\n== %s\n' "$*"; }
stop() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
as_site() { runuser -u site -- env HOME=$HOME_DIR PATH=$HOME_DIR/node/bin:/usr/bin:/bin "$@"; }
# run as the caddy user, so checking the config can't create root-owned log files
check_caddy() { runuser -u caddy -- caddy validate --adapter caddyfile --config "$CADDYFILE" 2>&1; }
# "host status" for every other site this Caddy serves
other_sites() {
  runuser -u caddy -- caddy adapt --adapter caddyfile --config "$CADDYFILE" 2>/dev/null | python3 -c '
import json, sys
seen = set()
def walk(x):
    if isinstance(x, dict):
        for h in x.get("host", []) if isinstance(x.get("host"), list) else []: seen.add(h)
        for v in x.values(): walk(v)
    elif isinstance(x, list):
        for v in x: walk(v)
walk(json.load(sys.stdin))
print("\n".join(sorted(h for h in seen if "*" not in h and "'$DOMAIN'" not in h)))' |
  while read -r h; do
    [ -n "$h" ] && echo "$h $(curl -sk -o /dev/null -m 10 -w '%{http_code}' --resolve "$h:${HTTPS_PORT:-443}:127.0.0.1" "https://$h:${HTTPS_PORT:-443}/" || true)"
  done
}

say "Checking the server"
[ "$(id -u)" = 0 ] || stop "run this as root (sudo bash deploy/install.sh)."
for c in caddy git curl python3 systemctl tar xz; do command -v "$c" >/dev/null || stop "$c isn't installed."; done
[ -f "$CADDYFILE" ] || stop "$CADDYFILE doesn't exist. This script expects Caddy to be running other sites already."
check_caddy >/tmp/caddy-check.$$ || { cat /tmp/caddy-check.$$; rm -f /tmp/caddy-check.$$; stop "the current Caddyfile doesn't pass 'caddy validate', so nothing was changed. Fix that first."; }
rm -f /tmp/caddy-check.$$
if grep -v '^[[:space:]]*#' "$CADDYFILE" | grep -v 'sites/grahampilkington.caddy' | grep -q "$DOMAIN"; then stop "$DOMAIN is already set up in $CADDYFILE. Remove that block first."; fi
if ! systemctl is-active --quiet site-publisher && curl -s -o /dev/null -m 3 "http://127.0.0.1:$PORT/"; then stop "something else is already using port $PORT."; fi
BEFORE=$(other_sites); echo "Other sites on this server:"; echo "${BEFORE:-  (none found)}"

say "User and folders"
id site >/dev/null 2>&1 || useradd --create-home --shell /bin/bash site
install -d -o site -g site -m 755 "$RELEASES"
chmod 755 $HOME_DIR

say "Private copy of Node $NODE_VERSION (the system's Node is left alone)"
if [ "$($HOME_DIR/node/bin/node -v 2>/dev/null || true)" != "v$NODE_VERSION" ]; then
  case $(uname -m) in x86_64) A=x64 ;; aarch64) A=arm64 ;; *) stop "unsupported CPU $(uname -m)." ;; esac
  T=$(mktemp -d); F=node-v$NODE_VERSION-linux-$A.tar.xz
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/$F" -o "$T/$F"
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" | grep " $F\$" > "$T/sum"
  (cd "$T" && sha256sum -c sum)
  rm -rf $HOME_DIR/node; install -d -o site -g site $HOME_DIR/node
  tar -xJf "$T/$F" -C $HOME_DIR/node --strip-components=1 --no-same-owner; rm -rf "$T"
fi

say "Site code"
if [ -d $SRC/.git ]; then as_site git -C $SRC pull --ff-only; else as_site git clone "$REPO" $SRC; fi
(cd $SRC && as_site npm ci --no-audit --no-fund)

say "Build"
OUT=$RELEASES/$(date +%s%3N)
(cd $SRC && as_site npx astro build --outDir "$OUT")
[ -s "$OUT/index.html" ] || stop "the build made no index.html."
as_site ln -sfn "$OUT" "$RELEASES/.next"; as_site mv -Tf "$RELEASES/.next" "$RELEASES/current"
# keep the five newest builds for rollbacks
find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -regex '.*/[0-9]+' | sort | head -n -5 | xargs -r rm -rf --

say "Form and editor service"
if [ ! -f $ENV_FILE ]; then
  (umask 077; sed "s/^PUBLISH_TOKEN=.*/PUBLISH_TOKEN=$(openssl rand -hex 32)/" $SRC/.env.example > $ENV_FILE)
fi
chmod 600 $ENV_FILE
if ! grep -q "^CF_EMAIL_TOKEN=." $ENV_FILE && [ -t 0 ]; then
  echo "Email settings for the project form (docs/launch.md, step 3). Press Enter at each one to skip for now."
  read -rp  "  Cloudflare account ID: " ACC; read -rsp "  Cloudflare email token (hidden): " TOK; echo; read -rp "  Send requests to this address: " BOX
  if [[ $ACC =~ ^[0-9a-f]{32}$ && $TOK =~ ^[A-Za-z0-9_-]{20,}$ && $BOX =~ ^[^[:space:]@]+@[^[:space:]@]+$ ]]; then
    sed -i -e "s|^CF_ACCOUNT_ID=.*|CF_ACCOUNT_ID=$ACC|" -e "s|^CF_EMAIL_TOKEN=.*|CF_EMAIL_TOKEN=$TOK|" -e "s|^INTAKE_TO=.*|INTAKE_TO=$BOX|" $ENV_FILE; echo "  Saved."
  else echo "  Skipped. Requests are saved on the server until this is filled in."; fi
fi
install -m 644 $SRC/deploy/publisher.service /etc/systemd/system/site-publisher.service
systemctl daemon-reload; systemctl enable site-publisher; systemctl restart site-publisher
for _ in $(seq 20); do HEALTH=$(curl -fsS -m 2 "http://127.0.0.1:$PORT/api/health" 2>/dev/null) && break; sleep 0.5; done
[ -n "${HEALTH:-}" ] || stop "the service didn't start. See: journalctl -u site-publisher -n 50. Caddy wasn't changed."

say "Caddy"
STAMP=$(date +%Y%m%d-%H%M%S); BACKUP=$CADDYFILE.before-grahampilkington-$STAMP
cp -a "$CADDYFILE" "$BACKUP"; [ -f "$SNIPPET" ] && cp -a "$SNIPPET" "$SNIPPET.old" || rm -f "$SNIPPET.old"
undo() {
  cp -a "$BACKUP" "$CADDYFILE"; if [ -f "$SNIPPET.old" ]; then mv "$SNIPPET.old" "$SNIPPET"; else rm -f "$SNIPPET"; fi
  systemctl reload caddy || true
  stop "$1 Your old Caddy config is back in place."
}
install -d -m 755 "$(dirname "$SNIPPET")"; install -m 644 $SRC/deploy/grahampilkington.caddy "$SNIPPET"
grep -qF "import $SNIPPET" "$CADDYFILE" || printf '\nimport %s\n' "$SNIPPET" >> "$CADDYFILE"
CHECK=$(check_caddy) || { echo "$CHECK"; undo "the new Caddy config is invalid."; }
systemctl reload caddy || undo "Caddy refused to reload."
sleep 2; AFTER=$(other_sites)
[ "$BEFORE" = "$AFTER" ] || { printf 'Before:\n%s\nAfter:\n%s\n' "$BEFORE" "$AFTER"; undo "another site answered differently after the change."; }
rm -f "$SNIPPET.old"; cmp -s "$BACKUP" "$CADDYFILE" && rm -f "$BACKUP" || echo "Backup: $BACKUP"

say "Done"
echo "Other sites answer exactly as before."
echo "Service: $HEALTH"
grep -q "^CF_EMAIL_TOKEN=." $ENV_FILE || echo "Next: fill in the email settings in $ENV_FILE (docs/launch.md, step 3), then: systemctl restart site-publisher"
