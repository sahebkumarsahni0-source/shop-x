#!/usr/bin/env bash
# ShopX Automated Encrypted PostgreSQL Backup Script (Voroa Mumbai DB)
# Usage: DATABASE_URL="postgres://..." BACKUP_ENC_KEY="strong-passphrase" ./backup_voroa_db.sh
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TS="$(date -u +%Y%m%d_%H%M%S)"
RAW_FILE="${BACKUP_DIR}/shopx_${TS}.sql.gz"
ENC_FILE="${RAW_FILE}.enc"

mkdir -p "${BACKUP_DIR}"
echo "[ShopX Backup] Starting PostgreSQL dump at ${TS} UTC..."
pg_dump "${DATABASE_URL}" --no-owner --no-acl | gzip -9 > "${RAW_FILE}"

if [ -n "${BACKUP_ENC_KEY:-}" ]; then
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "${RAW_FILE}" -out "${ENC_FILE}" -pass env:BACKUP_ENC_KEY
  rm -f "${RAW_FILE}"
  echo "[ShopX Backup] Encrypted backup saved: ${ENC_FILE}"
else
  echo "[ShopX Backup] Compressed backup saved: ${RAW_FILE}"
fi

# Verify non-empty archive
TARGET="${ENC_FILE}"
[ -f "${RAW_FILE}" ] && TARGET="${RAW_FILE}"
[ -s "${TARGET}" ] || { echo "[ShopX Backup] ERROR: Backup file is empty!"; exit 1; }

# Retention cleanup
find "${BACKUP_DIR}" -type f -mtime +"${RETENTION_DAYS}" -delete
echo "[ShopX Backup] Completed & verified successfully."
