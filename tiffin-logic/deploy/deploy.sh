#!/usr/bin/env bash
# Deploy Tiffin Logic (API + web app) to the server. Run from your Mac:
#
#   export DEPLOY_HOST=ubuntu@<server-ip>
#   export DEPLOY_DOMAIN=<your-domain>        # e.g. tiffinlogic.duckdns.org
#   ./deploy/deploy.sh setup                  # first time only
#   ./deploy/deploy.sh                        # every deploy after that
#
# The web app is built here (the Expo export is too heavy for a 1 GB VM); the
# API is built on the server so native modules match its CPU (x86 or Arm).
set -euo pipefail

: "${DEPLOY_HOST:?set DEPLOY_HOST, e.g. ubuntu@1.2.3.4}"
: "${DEPLOY_DOMAIN:?set DEPLOY_DOMAIN, e.g. tiffinlogic.duckdns.org}"
cd "$(dirname "$0")/.."

upload_source() {
  echo "==> Uploading API source"
  rsync -az --delete \
    --exclude '.git' --exclude 'node_modules' --exclude 'dist' --exclude 'coverage' \
    --exclude '.env' --exclude '.env.*' --exclude '.db-password' --exclude '*.tgz' \
    --exclude 'apps/mobile' \
    ./ "$DEPLOY_HOST:/srv/tiffin-logic/app/"
}

if [ "${1:-}" = "setup" ]; then
  ssh "$DEPLOY_HOST" 'sudo mkdir -p /srv/tiffin-logic/app && sudo chown -R "$(id -un)" /srv/tiffin-logic'
  upload_source
  ssh -t "$DEPLOY_HOST" "bash /srv/tiffin-logic/app/deploy/setup-server.sh '$DEPLOY_DOMAIN'"
  exit 0
fi

echo "==> Building web app"
# Empty API URL: the web app calls its own origin and Caddy proxies the API.
(cd apps/mobile && EXPO_PUBLIC_API_URL= npx expo export --platform web --output-dir web-build)

upload_source

echo "==> Uploading web app"
rsync -az --delete apps/mobile/web-build/ "$DEPLOY_HOST:/srv/tiffin-logic/web/"

echo "==> Building and restarting API on the server"
ssh "$DEPLOY_HOST" "set -e
  cd /srv/tiffin-logic/app
  npm ci --no-audit --no-fund
  npm run build
  sudo systemctl restart tiffin-api
  sed 's/__DOMAIN__/$DEPLOY_DOMAIN/g' deploy/Caddyfile | sudo tee /etc/caddy/Caddyfile >/dev/null
  sudo systemctl reload caddy"

echo "==> Health check"
for i in 1 2 3 4 5 6; do
  if curl -fsS "https://$DEPLOY_DOMAIN/health"; then
    echo
    echo "Live: https://$DEPLOY_DOMAIN"
    exit 0
  fi
  sleep 5
done
echo "Health check failed. On the server: sudo journalctl -u tiffin-api -n 50" >&2
exit 1
