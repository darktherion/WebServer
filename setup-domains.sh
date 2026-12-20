#!/usr/bin/env bash
# Kobler alle domenene i domains.txt til appen og henter SSL-sertifikat for hvert av dem.
# Kjøres med: sudo bash ~/apps/startapp/setup-domains.sh
# Trygt å kjøre på nytt når du legger til domener i domains.txt.
set -uo pipefail
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
set -a; . "$APP_DIR/.env"; set +a
SERVER_IP="217.31.102.109"
CONF=/etc/nginx/sites-available/domains

resolves() { [ "$(getent ahostsv4 "$1" | awk 'NR==1{print $1}')" = "$SERVER_IP" ]; }

mapfile -t DOMAINS < <(grep -vE '^\s*(#|$)' "$APP_DIR/domains.txt" | tr -d ' \r' | tr 'A-Z' 'a-z')

echo "==> Lager nginx-oppsett for ${#DOMAINS[@]} domener"
: > "$CONF.new"
declare -A NAMES
for d in "${DOMAINS[@]}"; do
  if ! resolves "$d"; then echo "   hopper over $d (peker ikke til $SERVER_IP)"; continue; fi
  names="$d"
  resolves "www.$d" && names="$d www.$d"
  NAMES[$d]="$names"
  cat >> "$CONF.new" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $names;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}

NGINX
done
mv "$CONF.new" "$CONF"
ln -sf "$CONF" /etc/nginx/sites-enabled/domains
nginx -t && systemctl reload nginx || { echo "nginx-feil, stopper"; exit 1; }

echo "==> Henter SSL-sertifikater (ett per domene, tar litt tid)"
OK=(); FAILED=()
for d in "${!NAMES[@]}"; do
  args=()
  for n in ${NAMES[$d]}; do args+=(-d "$n"); done
  if certbot --nginx --cert-name "$d" "${args[@]}" --non-interactive --agree-tos \
       --register-unsafely-without-email --redirect --keep-until-expiring -q; then
    OK+=("$d"); echo "   ✓ $d"
  else
    FAILED+=("$d"); echo "   ✗ $d"
  fi
done

nginx -t && systemctl reload nginx
echo
echo "==> Ferdig: ${#OK[@]} domener med SSL, ${#FAILED[@]} feilet."
[ ${#FAILED[@]} -gt 0 ] && echo "   Feilet: ${FAILED[*]}"
echo "Gå tilbake til Claude."
