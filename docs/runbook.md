# Runbook

How Warka Stocks is set up, released, rolled back and watched. Daily administration is in the [administrator guide](admin-guide.md).

```text
pull request -> CI -> merge to main -> CI -> staging
                                 tag v1.0.0 -> two approvals -> backup -> production
```

Staging and production never share a database, a secret or an account.

## One-time setup

Only someone with the accounts can do this. Do staging completely first, then repeat it for production.

### 1. Neon

Create two projects in Frankfurt, `warka-stocks-staging` and `warka-stocks-production`. From each, keep the **pooled** address for the running API and the **direct** address for migrations and backups.

### 2. Render

1. Choose New > Blueprint and pick this repository. [render.yaml](../render.yaml) creates both APIs. To start with staging only, remove the second service first.
2. Fill in the values it asks for:
   - `DATABASE_URL`: the pooled Neon address.
   - `PROXY_SECRET`: a new random value of at least 32 characters. Vercel gets the same one.
   - `FRONTEND_ORIGIN`: the address of the website, such as `https://warka-stocks-staging.vercel.app`.
   - `GEMINI_API_KEY` and `SENTRY_DSN`: may stay empty.
3. In each service, Settings > Deploy Hook, copy the address.
4. In the Shell of the service, or on your own computer with that `DATABASE_URL`, run `npm run create-super-admin` once.

### 3. Vercel

Create two projects, `warka-stocks-staging` and `warka-stocks-production`, with **Root Directory** `frontend` and Node.js 22. Under Environment Variables, for Production, set:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `/api/v1` |
| `BACKEND_URL` | the Render address, such as `https://warka-stocks-api-staging.onrender.com` |
| `SESSION_COOKIE_NAME` | `ws_session` |
| `PROXY_SECRET` | the same value as in Render |
| `NEXT_PUBLIC_SENTRY_DSN` | optional |

[frontend/vercel.json](../frontend/vercel.json) stops Vercel from deploying `main` by itself, because GitHub Actions does it.

### 4. GitHub

In Settings > Environments create four environments:

| Environment | Required reviewer | Holds |
| --- | --- | --- |
| `staging` | none | secrets and variables below |
| `production` | none | secrets and variables below, with the production values |
| `production-approval` | the project manager | nothing |
| `production-release` | the DevOps lead | nothing |

There are two approval environments because GitHub continues after **one** of the listed reviewers agrees. Limit `production`, `production-approval` and `production-release` to tags that match `v*`.

In both `staging` and `production`:

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `DIRECT_URL` | the direct Neon address |
| Secret | `RENDER_DEPLOY_HOOK_URL` | the deploy hook of that service |
| Secret | `VERCEL_PROJECT_ID` | from the Vercel project settings |
| Variable | `APP_URL` | the public website address, without a slash at the end |
| Variable | `API_URL` | the Render address, without a slash at the end |

For the whole repository:

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `VERCEL_TOKEN`, `VERCEL_ORG_ID` | from the Vercel account settings |
| Secret | the six `BACKUP_...` secrets | see [Backups](admin-guide.md#backups) |
| Variable | `BACKUPS_ENABLED` | `true`; a production release refuses to start without it |
| Variable | `DEPLOY_STAGING_ENABLED` | `true`, when staging is ready |

In Settings > Branches protect `main`:

- require a pull request with 1 approval, and dismiss old approvals when new commits arrive;
- require review from code owners (first put the right people in [CODEOWNERS](../.github/CODEOWNERS));
- require these checks: `backend-ci`, `frontend-ci`, `contract`, `security`, `e2e`, `docker`;
- require linear history, block force pushes and deletion, and include administrators.

### 5. Monitoring

- **Uptime:** in a free uptime monitor add `APP_URL/api/v1/health/ready`, every 5 minutes, with an alert to the Telegram group. It answers 503 when the database cannot be reached.
- **Errors:** create two Sentry projects, one for Node.js and one for the browser, and set `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN`. Messages, requests and user details are removed before anything is sent.

Free plans change. Before the client relies on the system, check the current limits and terms: Render's free services sleep when idle and share a monthly number of hours, and Vercel's free plan is for non-commercial use.

## Releasing

1. Freeze features. Check the client's test list on staging.
2. Run the release checks: `npm run eval:ai` (at least 90%, report saved in `docs/ai-eval/`), reading data offline, a restore drill, and the `docker` check in CI.
3. Tag the commit on `main`:
   ```bash
   git switch main && git pull
   git tag v1.0.0 && git push origin v1.0.0
   ```
4. Both reviewers approve the run **Deploy production** under Actions.
5. It makes a backup, migrates the database, deploys the API and then the website, checks that both run the new version, and publishes the release notes.
6. Tell the team which version is live.

People who have the app open are asked to refresh within 15 minutes, or when they come back to it.

## Rolling back

Actions > Deploy production > Run workflow, and choose the earlier **tag**. The same approvals and checks apply.

The database is not rolled back. That is why a migration may only add things: the previous version must still work with the new database. Remove a column one release after the code stopped using it. Correct wrong data with a new migration.

Restore a backup only when data is damaged and the project manager and the backend lead agree. Everything entered since that backup is lost.

## When something breaks

| Sign | First look | Usual fix |
| --- | --- | --- |
| The uptime alert fires | `API_URL/api/v1/health/live`, then `/ready` | `live` fails: read the Render log and restart. Only `ready` fails: check Neon |
| Every request gives 403 "Direct access is not allowed" | `PROXY_SECRET` in Render and Vercel | Make them equal, then deploy the website again |
| The deployment waits for the API and stops | the Render build log | Fix and release again. The old version keeps running |
| A migration failed | the log of the step "Migrate the database" | Do not edit the migration. See `prisma migrate resolve`, and ask the backend lead |
| The photo import is unavailable | search the API log for `aiCall` | Gemini is busy or its limit is used up. Typing rows still works |
| `Stock quantity does not match its movements` in the log | the product and branch in that line | Find the cause first, then correct it with a stock count |
| A user sees an error with a request ID | search the API log for that ID | |

## Changing secrets

Change a secret when someone leaves or when it may have leaked.

| Secret | How | Effect |
| --- | --- | --- |
| `JWT_SECRET`, `COOKIE_SECRET` | new random value in Render | Everyone has to sign in again |
| `PROXY_SECRET` | new value in Render and Vercel, then deploy the website | Short interruption between the two |
| Neon password | reset it in Neon, then update `DATABASE_URL`, `DIRECT_URL` and `BACKUP_DATABASE_URL` | Interruption until Render has restarted |
| `GEMINI_API_KEY` | new key in Google AI Studio, then Render | None |
| `VERCEL_TOKEN`, `RENDER_DEPLOY_HOOK_URL` | create new ones and update GitHub | None |

## Restore drill

Do this once before handover and then every few months. [Restoring](admin-guide.md#restoring) has the commands.

1. Restore the newest backup into a new, empty database.
2. With `DATABASE_URL` set to that database, run `npm run nightly` in `backend`. It must report no stock differences.
3. Start the app on it, sign in, and compare the newest orders with production. At most 24 hours may be missing.
4. Write the result below and delete the database.

| Date | Backup | Result | Done by |
| --- | --- | --- | --- |
| | | | |

## Adding a business

The owner applies on the website. In the Approval Queue the Super Admin checks the trade licence and approves. The owner then signs in and adds branches, staff and products.
