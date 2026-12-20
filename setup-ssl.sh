#!/usr/bin/env bash
# Kjøres én gang med: sudo bash ~/apps/startapp/setup-ssl.sh
set -euo pipefail

echo "==> Installerer certbot"
apt-get install -y -qq certbot python3-certbot-nginx

echo "==> Henter SSL-sertifikat for tenrix.com og www.tenrix.com"
certbot --nginx -d tenrix.com -d www.tenrix.com \
  --non-interactive --agree-tos --register-unsafely-without-email --redirect

echo "==> Autostart av appen ved omstart (PM2)"
env PATH="$PATH:/home/tor/.nvm/versions/node/v26.15.1/bin" \
  /home/tor/.nvm/versions/node/v26.15.1/bin/pm2 startup systemd -u tor --hp /home/tor

echo "==> Ferdig! Gå tilbake til Claude."
