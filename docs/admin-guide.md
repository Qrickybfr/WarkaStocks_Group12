# Administrator guide

Installation and deployment are in the [README](../README.md). This guide covers running the system.

## Super Admin tasks

- **Approval Queue:** approve or reject new businesses. A new business starts with one branch, Main, and one depot, Main Depot.
- **Businesses:** suspend or reactivate a business. Suspending stops its staff from working at once.
- **Close account:** for a business that leaves for good. You type its name to confirm. Nobody can sign in from then on, and the list shows from which day its data is deleted. Until that day, *Reactivate* undoes it.
- **Password Resets:** when an owner asks for a reset, confirm by phone who they are, then approve. The temporary password is shown once and lasts 24 hours. Give it to the owner in person or by phone.

## Logs

- `AuditLog` records sign-ins, failed sign-ins, role changes, stock changes, orders, purchases and approvals with user and time. `AuditLog` and `StockMovement` are protected by database triggers: rows cannot be changed or deleted, except when a closed account is removed.
- Each night the API compares every stock quantity with the sum of its movements. A line with `Stock quantity does not match its movements` needs a developer: find the cause before correcting the number with a stock count.
- Every photo import call to Gemini is logged with `aiCall` and `ms`. Search the API log for `"aiCall"` to count calls and see how long they took.

## Deleting a closed account

The nightly job deletes the data `CLOSED_BUSINESS_RETENTION_DAYS` days after the account was closed (60 unless you change it, 89 at most). It removes products, stock, orders, customers, suppliers, staff accounts, the application, help messages and the history of that business. Only one line stays: which account was deleted, when, and which Super Admin closed it. **This cannot be undone**, so let the owner export the reports first.

With 60 days, the last backup that still contains the data is gone by day 90. The 90 days come from the SRS, where they are still a proposal: get them confirmed by Mida Mobile and a lawyer before going live.

After restoring a backup, run `npm run nightly` in `backend`. It deletes again what was already due.

## Photo import and personal data

Photos are sent to Google Gemini when `GEMINI_API_KEY` is set. The system does not store them. Before going live, check with a lawyer that this and your hosting location follow Personal Data Protection Proclamation No. 1321/2024. To turn the feature off, remove the key; typing rows still works.

## Backups

`.github/workflows/backup.yml` runs daily at 01:00 Addis Ababa time. It dumps the database, encrypts the file, restores that file into an empty database to prove it works, and uploads it.

1. Create a **private** bucket on S3-compatible storage. Add a lifecycle rule that deletes files after 30 days.
2. Create an access key that can only add files to that bucket.
3. In the GitHub repository settings add these secrets: `BACKUP_DATABASE_URL` (the direct Neon URL), `BACKUP_PASSPHRASE`, `BACKUP_BUCKET`, `BACKUP_ENDPOINT`, `BACKUP_ACCESS_KEY_ID`, `BACKUP_SECRET_ACCESS_KEY`.
4. Add the repository **variable** `BACKUPS_ENABLED` with the value `true`.
5. Run the workflow once by hand and check that the file arrived.

Keep the passphrase somewhere other than GitHub. Without it the backups cannot be read.

### Restoring

Restore into a **new, empty** database, never over the running one:

```bash
gpg --decrypt warka-DATE.dump.gpg > warka.dump
pg_restore --no-owner --no-privileges --exit-on-error --dbname "NEW_DATABASE_URL" warka.dump
rm warka.dump
```

Point `DATABASE_URL` at the new database, restart the API, and check `/api/v1/health/ready`. Then sign in and compare recent orders and stock. Up to 24 hours of work can be missing.

## Load test

Run it against a local or staging copy with `RATE_LIMIT_MAX` raised, because all simulated users share one account:

```bash
LOAD_URL=https://staging.example.com LOAD_EMAIL=... LOAD_PASSWORD=... node scripts/load-test.mjs
```

It fails if any request fails or is slower than its target.

## Checking the photo import

Before relying on it, photograph 20 real stock lists and run `npm run eval:ai` in `backend`. It compares the import with what is on the paper and writes a report to `docs/ai-eval/`. The project's target is 90% of rows correct. [backend/tests/ai/README.md](../backend/tests/ai/README.md) explains the files it needs.
