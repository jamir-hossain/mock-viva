#!/bin/sh
# Daily MongoDB dump with rotation. Runs inside the "backup" service (image mongo:8).
# Restore:  mongorestore --uri "$MONGO_ROOT_URI" --gzip --archive=/backups/<file>.gz --drop
set -eu
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
while true; do
  file="/backups/mocktalk-$(date +%Y%m%d-%H%M%S).archive.gz"
  if mongodump --uri "$MONGO_ROOT_URI" --db "$MONGO_DB" --gzip --archive="$file"; then
    echo "backup written: $file"
    find /backups -name 'mocktalk-*.archive.gz' -mtime +"$KEEP_DAYS" -delete
  else
    echo "backup FAILED" >&2
    rm -f "$file"
  fi
  sleep "${BACKUP_INTERVAL_SECONDS:-86400}"
done
