#!/usr/bin/env bash
# Kjøres én gang med: sudo bash ~/apps/startapp/setup-root.sh
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
set -a; . "$APP_DIR/.env"; set +a

echo "==> Installerer libatomic1 (for Node) og MySQL"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libatomic1 mysql-server
systemctl enable --now mysql

echo "==> Lager database og bruker «$DB_USER»"
mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL
mysql "$DB_NAME" < "$APP_DIR/db/schema.sql"

echo "==> Flytter tenrix.com til appen (gammel default tas vare på som backup)"
cp -n /etc/nginx/sites-available/default /etc/nginx/default.backup-$(date +%F)
cat > /etc/nginx/sites-available/default <<'NGINX'
server {
	listen 80;
	listen [::]:80;
	server_name demo.deathbeforedishonor.no;
	location / {
		proxy_pass http://192.168.3.22:3000;
	}
}
NGINX

echo "==> Legger til nginx-site «startapp» for tenrix.com"
cat > /etc/nginx/sites-available/startapp <<NGINX
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name tenrix.com www.tenrix.com;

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
ln -sf /etc/nginx/sites-available/startapp /etc/nginx/sites-enabled/startapp
nginx -t
systemctl reload nginx

echo "==> Ferdig! Gå tilbake til Claude."
