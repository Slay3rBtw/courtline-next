#!/bin/bash
# Installs or updates CourtLine PRO on an Ubuntu server, with https and a daily backup.
#   sudo SITE=name.duckdns.org DUCK_TOKEN=... bash deploy/install.sh
# Run it from an unpacked copy of the site. SITE and DUCK_TOKEN are only needed the first time.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
src="$(cd "$(dirname "$0")/.." && pwd)" app=/opt/courtline data=/var/lib/courtline conf=/etc/courtline
export DEBIAN_FRONTEND=noninteractive
[ "$src" != "$app" ] || { echo "Run this from the new copy, not from $app."; exit 1; }
mkdir -p "$conf"; chmod 700 "$conf"
[ -z "${SITE:-}" ] || echo "$SITE" > "$conf/site"
[ -z "${DUCK_TOKEN:-}" ] || (umask 077; echo "$DUCK_TOKEN" > "$conf/duck")
SITE="$(cat "$conf/site" 2>/dev/null)" || { echo "Set SITE to the address of the site."; exit 1; }
[[ "$SITE" =~ ^[a-z0-9.-]+$ ]] || { echo "That is not a valid address: $SITE"; exit 1; }

apt-get update -q
apt-get install -yq curl ca-certificates caddy rsync
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/node.sh && bash /tmp/node.sh && apt-get install -yq nodejs
fi

# Oracle's Ubuntu image blocks everything but SSH, on top of the rules in its console.
if command -v netfilter-persistent >/dev/null; then
  for p in 80 443; do iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport $p -j ACCEPT; done
  netfilter-persistent save
fi

# Build next to the running copy, so a failed build leaves the site as it was.
id courtline >/dev/null 2>&1 || useradd --system --home-dir "$data" --shell /usr/sbin/nologin courtline
install -d -o courtline -g courtline -m 700 "$data" "$data/backup"
rm -rf "$app.new"
rsync -a --exclude node_modules --exclude dist --exclude data --exclude .git --exclude .env "$src/" "$app.new/"
(cd "$app.new" && npm ci --no-fund --no-audit && npm run build)
systemctl stop courtline 2>/dev/null || true
rm -rf "$app.old"; [ ! -d "$app" ] || mv "$app" "$app.old"
mv "$app.new" "$app"

cat > /etc/systemd/system/courtline.service <<EOF
[Unit]
Description=CourtLine PRO
After=network-online.target
Wants=network-online.target
[Service]
User=courtline
WorkingDirectory=$app
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=3000 DB_FILE=$data/courtline.db HOME=$data TZ=${SITE_TZ:-Asia/Kolkata}
ExecStart=$(command -v node) --import tsx server/index.ts
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$data
[Install]
WantedBy=multi-user.target
EOF

# One safe copy a day, three kept.
cat > /etc/cron.daily/courtline-backup <<EOF
#!/bin/sh
cd $data/backup || exit 1
f=\$(date +%F).db; rm -f "\$f"
runuser -u courtline -- $(command -v node) -e 'new (require("node:sqlite").DatabaseSync)(process.argv[1]).exec("VACUUM INTO \x27"+process.argv[2]+"\x27")' $data/courtline.db "$data/backup/\$f" && ls -1t *.db | tail -n +4 | xargs -r rm -f
EOF
chmod 755 /etc/cron.daily/courtline-backup

if [ -s "$conf/duck" ]; then
  cat > "$conf/duck.sh" <<EOF
#!/bin/sh
printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip="\n' "${SITE%.duckdns.org}" "\$(cat $conf/duck)" | curl -fsS -K - | grep -q OK
EOF
  chmod 700 "$conf/duck.sh"
  "$conf/duck.sh" || { echo "DuckDNS did not accept the name or token."; exit 1; }
  echo "*/5 * * * * root $conf/duck.sh" > /etc/cron.d/courtline-duck
fi

printf '%s {\n\treverse_proxy 127.0.0.1:3000 {\n\t\tflush_interval -1\n\t}\n}\n' "$SITE" > /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable courtline caddy
systemctl restart courtline
systemctl reload-or-restart caddy
for _ in $(seq 60); do curl -fs -o /dev/null http://127.0.0.1:3000 && { echo "CourtLine PRO is running. Open https://$SITE"; exit 0; }; sleep 1; done
echo "The site did not start. See: journalctl -u courtline -n 50"; exit 1
