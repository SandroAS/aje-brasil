#!/usr/bin/env bash
# Backup do banco e dos uploads. Agende no cron do Droplet:
#   0 3 * * * /opt/aje-brasil/deploy/backup.sh >> /var/log/aje-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
DEST=${BACKUP_DIR:-/var/backups/aje}
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$DEST"
docker compose exec -T db pg_dump -U aje -d aje --format=custom > "$DEST/db-$STAMP.dump"
docker compose run --rm --no-deps -v "$DEST":/backup --entrypoint sh api \
  -c "tar czf /backup/uploads-$STAMP.tar.gz -C /data uploads"
find "$DEST" -type f -mtime +${KEEP_DAYS:-14} -delete
echo "backup ok: $STAMP"
