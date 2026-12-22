Warka Stocks: backend additions plan (what the frontend needs that is not built yet)

Date: 21 Dec 2026. Owner: Mulualem (backend lead). Basis: the frontend zip compared with the backend on backend_setup (M1 to M5, hardening, CI) and the M6/M7 code reviewed earlier. Principle: the backend follows the SRS. Most frontend differences are fixed on the frontend. This file lists only what must be added or changed on the backend.

All additions are additive (new nullable columns, new endpoints, new optional fields). No renames, so nothing that already works breaks. Rules from BACKEND.MD apply to every item: tenant scope, permission check, Zod validation, audit row, OpenAPI entry, tests on the real database.

Summary
ID	Item	Why the frontend needs it	Priority	Schema change
B1	locationId on sales orders	Orders per branch, sales report by branch, dashboard by branch, sales rep view	P0	Yes (nullable column)
B2	Customer update accepts email	Customer edit form	P0	No
B3	M8 endpoints match the report and dashboard shapes	Reports and dashboard pages	P0	No
B4	Merge the idempotency fix	Double-click safety on orders and receive	P0	No
B5	POST /auth/change-password	Settings, security page	P1	No
B6	GET/PATCH /business (name)	Business settings page	P1	No (name); optional phone and address
B7	GET /admin/stats	Super Admin dashboard counts and trend	P1	No
B8	PATCH /locations/:id (name, address, active)	Edit location in settings	P2, only if the team wants it	No
B11	Forgot password, admin-approved reset, staff reset, temporary passwords, forced password change	Login, forgot-password, change-password, staff and Super Admin pages	P1 (not in the SRS, the frontend has the screens)	Yes (nullable fields and one table)
B12	Public contact chat with the Super Admin ("Messages")	/contact page and /admin/messages	P1 (not in the SRS, the frontend has the screens)	Yes (two tables)
B9	Reconcile job (stock equals sum of movements)	SRS data integrity	P1	No
B10	Docker, deployment, backups	Release	P1	No
P3	AI and settings endpoints (import, restock, seasonal, chat)	AI pages and settings tabs	Phase 3	Yes
P0: before integration
B1. locationId on sales orders

Problem: the order table has no location. The frontend filters orders by branch, the sales report and the dashboard group by branch, and the cancel code finds the stock location by searching movement text (fragile). Do:

Add nullable locationId to SalesOrder with an index (businessId, locationId, createdAt). Migration is additive; backfill existing rows from their SALE movement.
Set it in createOrder. Return locationId in the order response. Accept ?locationId= on GET /orders.
cancelOrder restores stock to order.locationId.
Tests: order shows its location; filter works; cancel restores to the right location; another business's location returns 404. Read the generated migration SQL first and delete any DROP INDEX line for the *_trgm indexes.
B2. Customer email on update

Add optional email (valid email or null) to the update schema. Test: update email, invalid email returns 400.

B3. M8 matches the frontend

Share section 5 of M6-M8_Integration_Guide.md with Manuhe. Needed from him: sales report, stock report and owner dashboard shapes; locationId, from, to filters; sales data owner-only (reports:read); storekeeper stock-only; tests for 403 cases; no CSV duplication.

B4. Idempotency fix

Branch fix/mulualem-idempotency (atomic key claim, PO edit lock, list query validation). Run its tests with Docker up, merge backend_setup into it first, then merge it. It also contains the orders and purchases code, so settle with Hawi first who owns M6 and M7.

P1: needed for a complete frontend
B5. Change own password

POST /auth/change-password { currentPassword, newPassword } for any signed-in user. Verify the current password with argon2, require at least 10 characters, write an audit row, never log either password. Rate-limit it like login. B11 extends this endpoint (it also clears the forced-change flag), so build B5 and B11 together.

B6. Business profile

GET /business returns { id, name, status, ownerName, ownerEmail }. PATCH /business { name } for the owner. If the team keeps phone and address on that page, add nullable phone and address to Business (additive) and accept them here. National ID and licence fields: do not store.

B7. Super Admin statistics

GET /admin/stats returns counts by business status and registrations per day for the last 30 days. Account-level data only, never stock or sales (FR-7). SUPER_ADMIN only.

B11. Passwords: forgot, reset, temporary, forced change

What the frontend does (so the backend must match it): there is no email service. An owner who forgot the password submits a request; a Super Admin verifies the person, approves it, and reads out a one-time temporary password; the owner signs in with it and is forced to choose a new one. Owners also reset staff passwords the same way and get the temporary password on screen once. New staff are created with a temporary password too.

Schema (additive, show the migration SQL before applying, delete any DROP INDEX ... trgm lines):

User.mustChangePassword Boolean @default(false)
User.tempPasswordExpiresAt DateTime?
User.sessionsValidAfter DateTime? (tokens issued before this are rejected, so a reset or password change signs out old sessions)
New enum PasswordResetStatus { PENDING, APPROVED, REJECTED, COMPLETED, EXPIRED }
New table PasswordResetRequest { id, requestCode, userId, businessId, status, requestedAt, reviewedAt, reviewedBy, expiresAt, completedAt, note }. requestCode is a random 8-character uppercase code (not a per-business counter, because the Super Admin has no business). Index on (status, requestedAt desc).

Endpoints:

Endpoint	Who	Behaviour
POST /auth/password-reset-requests { email }	Public	Always answers 202 with the same generic message (no user enumeration). Only creates a request if an active BUSINESS_ADMIN with that email exists and has no open request. Very strict rate limit (per IP and per email)
GET /admin/password-reset-requests?status=&page=&pageSize=	SUPER_ADMIN	Returns { id, requestCode, businessName, ownerName, ownerEmail, requestedAt, status, reviewedAt, expiresAt, completedAt, note }. Account-level data only
POST /admin/password-reset-requests/:id/approve	SUPER_ADMIN	Compare-and-set PENDING to APPROVED. Generates a random temporary password (at least 12 characters, from a cryptographic source), stores only its argon2id hash as the user's password, sets mustChangePassword, tempPasswordExpiresAt (24 hours) and sessionsValidAfter. Returns { temporaryPassword, expiresAt } once. Never logged, never stored in plain text, never in the audit row
POST /admin/password-reset-requests/:id/reject { note? }	SUPER_ADMIN	PENDING to REJECTED
POST /users/:id/reset-password	BUSINESS_ADMIN	Target must be an active staff member of the same business (not the owner, not self; another business is 404). Same temporary-password handling. Returns { temporaryPassword } once
POST /users (existing)	BUSINESS_ADMIN	password becomes optional. If omitted, generate a temporary password, set mustChangePassword, and return it once as temporaryPassword next to the user fields. If supplied, behaviour is unchanged
POST /auth/change-password { currentPassword, newPassword } (extends B5)	Any signed-in user	New password at least 10 characters and different. Clears mustChangePassword and tempPasswordExpiresAt, sets sessionsValidAfter, issues a fresh cookie, marks the user's APPROVED request COMPLETED, writes an audit row
POST /auth/login and GET /auth/me		Add mustChangePassword (boolean) to the user object

Enforcement rules:

When mustChangePassword is true, requireAuth allows only GET /auth/me, POST /auth/logout and POST /auth/change-password. Everything else returns 403 PASSWORD_CHANGE_REQUIRED (new error code).
Login with an expired temporary password fails with a clear message ("Temporary password expired, request a new one") after the password check. The matching request becomes EXPIRED (lazily is fine).
requireAuth rejects a token whose iat is older than sessionsValidAfter.
Apply the login rate limiter to change-password and to the reset-request endpoint.
Never log passwords or temporary passwords. The Super Admin sees names and emails, never stock or sales (FR-7).

Tests (real database): the whole flow (request, approve, temporary login, forced change, normal login, request is COMPLETED); unknown email returns the same 202; a second request is not duplicated; reject and approve are compare-and-set (409 on a repeat); expired temporary password; old session token rejected after a reset; PASSWORD_CHANGE_REQUIRED on other endpoints; owner reset of another business's staff is 404; a BUSINESS_ADMIN calling the admin endpoints gets 403; staff created without a password gets a temporary password and must change it.

B12. Contact chat (Messages)

What the frontend does: a public /contact page where a business owner chats with the Super Admin before or without an account (businessName, ownerName, ownerEmail, then messages with sender: owner or admin, text, createdAt). The Super Admin reads and answers them under /admin/messages. Not AI, no business data.

Schema (new tables, no business column):

ChatThread { id, businessName, ownerName, ownerEmail, tokenHash, createdAt, lastMessageAt }
ChatMessage { id, threadId, sender (OWNER or ADMIN), text, createdAt }, index (threadId, createdAt).

Endpoints:

Endpoint	Who	Behaviour
POST /public/chat/threads { businessName, ownerName, ownerEmail, text }	Public	Creates the thread and its first message. Returns { threadId, token }. The token is 32 random bytes, shown once, stored only as a hash. The page keeps it in its own storage
POST /public/chat/threads/:id/messages { text } + header X-Chat-Token	Holder of the token	Adds an OWNER message. Wrong or missing token is 404 (not 401, to hide thread ids)
GET /public/chat/threads/:id/messages?after= + X-Chat-Token	Holder of the token	Returns new messages (the page polls every few seconds; no websockets)
GET /admin/chat/threads?page=&pageSize=	SUPER_ADMIN	Threads with the last message and its time, newest first
GET /admin/chat/threads/:id	SUPER_ADMIN	The thread with all messages
POST /admin/chat/threads/:id/messages { text }	SUPER_ADMIN	Adds an ADMIN message, audit row

Security rules (the public endpoints are the risk):

Plain text only. text is 1 to 1000 characters, businessName, ownerName up to 120, email validated. Nothing is rendered as HTML (the frontend must escape it).
Rate limits: creating a thread, for example 5 per hour per IP; messages, for example 20 per 10 minutes per thread and per IP. A thread holds at most 200 messages.
Constant-time comparison of the token hash. No attachments.
Do not store IP addresses or user agents.
These routes are outside requireAuth and must not set or read the ws_session cookie.

Tests: create, post and poll with the token; wrong token returns 404; rate limit returns 429; a message over 1000 characters returns 400; a BUSINESS_ADMIN gets 403 on the admin routes; admin reply appears in the owner's poll; HTML in text is stored and returned unchanged as text.

B9. Reconcile job

A job that compares every StockLevel.quantity with the sum of its movements and reports differences per business. It runs from a script, not inside the API request path. Output goes to the log and the audit table; it changes nothing by itself.

B10. Docker, deployment, backups
Multi-stage Dockerfile for the backend (non-root user), .dockerignore, and a compose file with Postgres, API and a reverse proxy that serves / (frontend) and /api (backend) on one domain.
GitHub Actions already runs build, lint and tests (.github/workflows/backend-ci.yml). Add an image build and a deploy step.
prisma migrate deploy runs before the new API starts.
Nightly pg_dump and one tested restore (SRS NFR-24). Check SRS NFR-31 (data residency) before choosing a host.
P2: only if the team asks
B8. Edit a location

PATCH /locations/:id { name?, address?, active? }, owner only. No hard delete (stock history). Deactivating a location with stock must return 409 until it is empty.

User tied to a location

Frontend limits staff to one branch. The SRS data dictionary has no user location. If the client wants it: nullable locationId on User, set by the owner, enforced on stock and order calls. Decide first; do not build speculatively.

Phase 3: AI and settings (whole team, after frontend and backend are integrated)

The frontend already has pages and settings for these; the backend has nothing yet.

Feature	Frontend expects	Backend work
Photo import	Job statuses EXTRACTING, PENDING_REVIEW, CONFIRMED, REJECTED, FAILED; items with rawName, matchedProductId, confidence (0 to 1), action: UPDATE or CREATE	Upload endpoint (image is untrusted data: type, size and content checks), job table, Gemini extraction, review and confirm endpoints that create movements
Restock recommendations	RestockRecommendation { productId, suggestedQty, reason, status: OPEN, APPROVED, DISMISSED, poId }	Engine: Q = max(0, d̄ × (L + R) − onHand − onOrder), 56 days of sales, R = 7, under 28 days of history means "insufficient history". Approve creates a Draft PO, never an issued one. Needs supplier deliveryTimeDays (already stored)
Restock settings tab	lowStockThreshold, defaultReorderQty, leadTimeBufferDays, notifyLowStock, notifyOutOfStock, autoGenerateDraftPO (off by default), notifyChannel	Per-business settings table and GET/PATCH /settings
Holiday calendar	{ name, date, operatingStatus, note }	Holiday table and CRUD (SRS: name, dates; entered by hand)
Seasonal tab	Forecast uses the holidays	Part of the restock engine
Notifications	Low-stock alerts (SRS: "may")	Optional, last
Public contact chat with the admin	Admin chat threads	See B12 (not AI, build with the other P1 items)
Order of work
Now: B1, B2, B4 (then B3 with Manuhe). One prompt covers B1, B2, B6, B7 (below). Then B5 with B11 (passwords), then B12 (chat). Do these as three separate branches and three separate agent chats, because B11 and B12 change the database and the auth code.
Then: merge everything into backend_setup, run the full suite and the cross-module smoke test.
Then: B9, B10 (Docker and deployment), while the frontend team switches pages to the real API.
After integration: phase 3.
Ready-to-paste prompts
For B11 (passwords, includes B5)

Branch: git checkout -b feat/mulualem-passwords. Paste:

Read backend/BACKEND.MD and backend/docs/Backend_Additions_Plan.md first.
Implement section B11 exactly as written there, including B5
(change-password). Show a short plan first. Show me the migration SQL before
you apply it. Do not remove or rename anything that exists. Run build, lint
and the full test suite and report the counts.
For B12 (chat)

Branch: git checkout -b feat/mulualem-contact-chat. Paste:

Read backend/BACKEND.MD and backend/docs/Backend_Additions_Plan.md first.
Implement section B12 exactly as written there. Show a short plan first.
Show me the migration SQL before you apply it. The public routes must be
mounted outside requireAuth and use their own strict rate limits. Run build,
lint and the full test suite and report the counts.
For B1, B2, B6 and B7

Create a branch first (git checkout -b feat/mulualem-backend-additions), then paste BACKEND.MD's rules and this:

Read backend/BACKEND.MD first and follow it. Show a short plan before editing.
All changes are additive. Do not rename any existing field or endpoint.

B1. Add a nullable locationId column to SalesOrder with an index on
(businessId, locationId, createdAt). The migration backfills existing rows
from their SALE StockMovement. Show me the generated SQL before applying it
and delete any DROP INDEX line for *_trgm indexes. createOrder stores
locationId. Order responses include locationId. GET /orders accepts a
locationId filter (validated). cancelOrder restores stock to order.locationId
instead of searching the movement text. Tests: location shown, filter works,
cancel restores to that location, another business's location is 404.

B2. PATCH /customers/:id also accepts email (valid email or null). Tests.

B6. GET /business returns { id, name, status, ownerName, ownerEmail }.
PATCH /business { name } for BUSINESS_ADMIN only, audit row. Tests including
403 for other roles. Do not add any other business fields.

B7. GET /admin/stats (SUPER_ADMIN only) returns counts of businesses by status
and the number of registrations per day for the last 30 days, computed in SQL.
It must contain no stock, sales or customer data. Tests.

Add every endpoint to docs/openapi.yaml. Run build, lint and the full test
suite, and report the counts.