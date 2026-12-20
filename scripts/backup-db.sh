#!/usr/bin/env bash
# Tar backup av databasen til ~/backups/startapp og sletter backuper eldre enn 14 dager.
# Kjøres daglig av cron. Manuelt: bash ~/apps/startapp/scripts/backup-db.sh
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="$HOME/backups/startapp"
KEEP_DAYS=14

set -a; . "$APP_DIR/.env"; set +a
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# Passordet sendes via en midlertidig fil, så det ikke synes i prosesslisten.
CNF="$(mktemp)"
trap 'rm -f "$CNF"' EXIT
chmod 600 "$CNF"
printf '[client]\nuser=%s\npassword=%s\nsocket=%s\n' "$DB_USER" "$DB_PASSWORD" "$DB_SOCKET" > "$CNF"

FILE="$BACKUP_DIR/${DB_NAME}-$(date +%F_%H%M).sql.gz"
mysqldump --defaults-extra-file="$CNF" --single-transaction --no-tablespaces --routines "$DB_NAME" \
  | gzip > "$FILE.tmp"
mv "$FILE.tmp" "$FILE"
chmod 600 "$FILE"

find "$BACKUP_DIR" -name "${DB_NAME}-*.sql.gz" -mtime +"$KEEP_DAYS" -delete
echo "$(date '+%F %T') Backup laget: $FILE ($(du -h "$FILE" | cut -f1))"
