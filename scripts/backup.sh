#!/usr/bin/env bash
# Makes one encrypted backup of the database, proves that it restores, and
# uploads it to private S3-compatible storage. Run daily by backup.yml.
set -euo pipefail

: "${BACKUP_DATABASE_URL:?}" "${BACKUP_PASSPHRASE:?}" "${RESTORE_CHECK_URL:?}"
: "${BACKUP_BUCKET:?}" "${BACKUP_ENDPOINT:?}"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
name="warka-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"

pg_dump --format=custom --no-owner --no-privileges "$BACKUP_DATABASE_URL" \
  | gpg --batch --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 \
      --output "$work/$name" 3<<<"$BACKUP_PASSPHRASE"

# Restore the encrypted file itself into an empty database.
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 --decrypt "$work/$name" 3<<<"$BACKUP_PASSPHRASE" \
  | pg_restore --no-owner --no-privileges --exit-on-error --dbname "$RESTORE_CHECK_URL"
migrations=$(psql "$RESTORE_CHECK_URL" -Atc 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL')
[ "$migrations" -gt 0 ] || { echo "The restored database has no migrations" >&2; exit 1; }

aws s3 cp --only-show-errors --endpoint-url "$BACKUP_ENDPOINT" "$work/$name" "s3://$BACKUP_BUCKET/$name"
echo "Saved $name after a successful test restore ($migrations migrations)."
