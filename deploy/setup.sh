#!/usr/bin/env bash
# Runs on the cloud machine, as root. google-cloud.sh starts it. Safe to run again: it updates the game and keeps the world.
# Reads two lines from standard input: the Claude key and the game password. An empty line keeps what is already there.
set -euo pipefail
REPO=https://github.com/vittesh12345/agentsworld.git; APP=/opt/first-society; DATA=/var/lib/first-society; SETTINGS=/etc/first-society.env
IFS= read -r KEY || true; IFS= read -r PASSWORD || true
say() { printf '\n== %s\n' "$*"; }
kept() { [ -f "$SETTINGS" ] && sed -n "s/^$1=//p" "$SETTINGS" | head -n 1 || true; }

say 'Making room'
if [ -z "$(swapon --show=NAME --noheadings)" ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say 'Installing what the game needs'
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get install -y -qq git caddy curl xz-utils ca-certificates openssl >/dev/null
if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' 2>/dev/null; then
  case "$(uname -m)" in x86_64) ARCH=x64;; aarch64) ARCH=arm64;; *) echo 'This kind of machine is not supported.'; exit 1;; esac
  T=$(mktemp -d); BASE=https://nodejs.org/dist/latest-v22.x
  curl -fsSL "$BASE/SHASUMS256.txt" -o "$T/sums"; FILE=$(awk -v a="linux-$ARCH.tar.xz" '$2 ~ a"$" {print $2}' "$T/sums")
  curl -fsSL "$BASE/$FILE" -o "$T/$FILE"; (cd "$T" && grep " $FILE\$" sums | sha256sum -c --quiet -)
  tar -xJf "$T/$FILE" -C /usr/local --strip-components=1 --no-same-owner; rm -rf "$T"
fi

say 'Fetching and building the game (a few minutes)'
id -u society >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin society
install -d -o society -g society -m 700 "$DATA"
if [ -d "$APP/.git" ]; then git -C "$APP" fetch -q --depth 1 origin main && git -C "$APP" reset -q --hard FETCH_HEAD; else git clone -q --depth 1 --branch main "$REPO" "$APP"; fi
(cd "$APP" && npm ci --no-audit --no-fund --loglevel=error && npx vite build --logLevel warn)

say 'Writing the settings'
[ -n "$KEY" ] || KEY=$(kept ANTHROPIC_API_KEY); [ -n "$PASSWORD" ] || PASSWORD=$(kept GAME_PASSWORD); [ -n "$PASSWORD" ] || PASSWORD=$(openssl rand -hex 8)
BUDGET=$(kept CLAUDE_BUDGET_USD); MODE=fallback; [ -z "$KEY" ] || MODE=claude_always
umask 077; cat > "$SETTINGS.new" <<EOF
HOST=127.0.0.1
PORT=8787
SAVE_DIR=$DATA
GAME_PASSWORD=$PASSWORD
PAUSE_WHEN_EMPTY=1
MIND_MODE=$MODE
CLAUDE_MINDS=claude-haiku-5-5:low,claude-haiku-5-5:medium,claude-haiku-5-5:high
CLAUDE_CONCURRENCY=6
CLAUDE_BUDGET_USD=${BUDGET:-5}
ANTHROPIC_API_KEY=$KEY
EOF
mv "$SETTINGS.new" "$SETTINGS"; umask 022
cat > /etc/systemd/system/first-society.service <<EOF
[Unit]
Description=The First Society
After=network-online.target
Wants=network-online.target
[Service]
User=society
WorkingDirectory=$APP
EnvironmentFile=$SETTINGS
Environment=NODE_ENV=production
ExecStart=/usr/bin/env node node_modules/tsx/dist/cli.mjs server/index.ts
Restart=always
RestartSec=5
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$DATA
[Install]
WantedBy=multi-user.target
EOF
IP=$(curl -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip)
NAME="${IP//./-}.sslip.io"
cat > /etc/caddy/Caddyfile <<EOF
$NAME {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}
EOF

say 'Starting'
systemctl daemon-reload; systemctl enable -q first-society caddy; systemctl restart first-society caddy
for _ in $(seq 40); do CODE=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8787/login || true); [ "$CODE" = 200 ] && break; sleep 2; done
[ "$CODE" = 200 ] || { echo 'The game did not start. These are its last words:'; journalctl -u first-society -n 20 --no-pager; exit 1; }
printf '\n  Your world:  https://%s\n  Password:    %s\n\n' "$NAME" "$PASSWORD"
