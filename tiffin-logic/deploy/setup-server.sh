#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu VM (Oracle Cloud Always Free, x86 or Arm).
# Run on the server, from the uploaded repo:  bash deploy/setup-server.sh <domain>
# deploy/deploy.sh setup does the upload and runs this for you.
set -euo pipefail

DOMAIN="${1:?usage: setup-server.sh <domain>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
RUN_USER="$(id -un)"

echo "==> System packages"
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y curl rsync ca-certificates gnupg \
  debian-keyring debian-archive-keyring apt-transport-https iptables-persistent

# The 1 GB micro shape runs out of memory during npm ci / nest build without swap.
if ! swapon --show | grep -q /swapfile; then
  echo "==> Adding 2 GB swap"
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

if ! command -v node >/dev/null || ! node -v | grep -q '^v20\.'; then
  echo "==> Node.js 20"
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null; then
  echo "==> Caddy"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | sudo gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y caddy
fi

# Oracle's Ubuntu images ship iptables rules that reject everything except SSH.
# (You also need ingress rules for 80/443 in the VCN security list: see README.)
echo "==> Opening ports 80 and 443 in the VM firewall"
for port in 80 443; do
  if ! sudo iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null; then
    sudo iptables -I INPUT 6 -p tcp --dport "$port" -m state --state NEW -j ACCEPT
  fi
done
sudo netfilter-persistent save

echo "==> Folders"
sudo mkdir -p /srv/tiffin-logic/app /srv/tiffin-logic/web /etc/tiffin-logic
sudo chown -R "$RUN_USER:$RUN_USER" /srv/tiffin-logic

if [ ! -f /etc/tiffin-logic/api.env ]; then
  echo "==> Env template at /etc/tiffin-logic/api.env (fill it in)"
  sed "s/__DOMAIN__/$DOMAIN/g" "$HERE/api.env.example" | sudo tee /etc/tiffin-logic/api.env >/dev/null
fi
sudo chown root:"$RUN_USER" /etc/tiffin-logic/api.env
sudo chmod 640 /etc/tiffin-logic/api.env

echo "==> API service"
sed "s/__USER__/$RUN_USER/g" "$HERE/tiffin-api.service" | sudo tee /etc/systemd/system/tiffin-api.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable tiffin-api

echo "==> Caddy config"
sed "s/__DOMAIN__/$DOMAIN/g" "$HERE/Caddyfile" | sudo tee /etc/caddy/Caddyfile >/dev/null
sudo systemctl enable caddy
sudo systemctl reload caddy || sudo systemctl restart caddy

echo
echo "Setup done. Next:"
echo "  1. sudo nano /etc/tiffin-logic/api.env   (paste your Supabase and AI values)"
echo "  2. From your Mac: ./deploy/deploy.sh"
