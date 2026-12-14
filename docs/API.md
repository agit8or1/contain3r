# Contain3r API

Generated from `apps/api/src` by `apps/api/test/api-docs.test.ts`; do not edit by hand.

Base path `/api` (nginx proxies it to the API service on 127.0.0.1:8787). JSON in and out.
Sign in with `POST /api/auth/login`; the session is an HttpOnly, SameSite=Strict cookie. Every
POST, PUT, PATCH and DELETE also needs the `x-csrf-token` header returned by sign-in or
`GET /api/auth/me`. Errors are `{ "error": "…", "detail"?: … }` with 400 (invalid input),
401 (not signed in), 403 (not allowed), 404 (not found — also for projects you cannot see),
409 (conflict, e.g. a stale revision), 413, 422 (invalid design or data), 429 (rate limit).

Access: **public**; **user** (any signed-in account); **admin** (administrators); **project: read /
design / manage** (by project role: owner = all; designer = read, design; estimator, purchaser,
viewer = read; administrators = all). Any route without a declaration is refused at startup.

## admin

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/admin/health` | admin | Resource monitoring: memory, load, disk, database, jobs, backups, with capacity warnings |
| GET | `/api/admin/audit` | admin | Audit log (newest first) |
| GET | `/api/admin/jobs` | admin | Recent background jobs |
| GET | `/api/admin/backups` | admin | Backups with their restore-test status |
| POST | `/api/admin/backups` | admin | Queue a backup now (followed by a restore test) |

## auth

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/auth/setup` | public | Whether the first administrator still has to be created |
| POST | `/api/auth/setup` | public | Create the first administrator (needs the one-time setup token from the server) |
| POST | `/api/auth/login` | public | Sign in; sets an HttpOnly session cookie and returns the CSRF token |
| POST | `/api/auth/logout` | user | Sign out (ends this session) |
| GET | `/api/auth/me` | user | The signed-in user and the CSRF token for this session |
| POST | `/api/auth/password` | user | Change your password (ends your other sessions) |

## health

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | public | Service health: version, database reachability and schema version |

## integrations

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/integrations/adapters` | user | Available integration adapters, their capabilities and requirements |
| PATCH | `/api/integrations/:iid` | admin | Enable/disable, change settings, accept terms, set the refresh interval |
| PUT | `/api/integrations/:iid/credentials` | admin | Set or clear credentials (stored encrypted; never returned) |
| POST | `/api/integrations/:iid/sync` | admin | Queue a sync now |
| GET | `/api/integrations/:iid/runs` | user | Sync history of an integration |
| POST | `/api/integrations/presets/energystar` | admin | Add (or update) the US EPA ENERGY STAR open-data source with the recommended datasets, record the administrator’s acceptance of its terms, and queue an import |

## offers

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/offers/:oid/prices` | user | Record a dated supplier quote or a user-observed price (evidence required by basis) |
| GET | `/api/offers/:oid/prices` | user | Price history of an offer with basis, source, date and state for each entry |

## products

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/products` | user | Find products by text, UPC/GTIN, manufacturer + model, supplier SKU, category, spec ranges (spec=width:600..900:mm, units converted) or fit to an opening (fits=900x2100, mm) |
| GET | `/api/products/:pid` | user | A product with its sourced record, offers and each offer’s current price (or “No price”) |
| POST | `/api/products` | user | Enter a product (validated against the catalog schema; each claim needs its source). Merges only on GTIN or manufacturer + model |
| POST | `/api/products/:pid/offers` | user | Link a product to a supplier (SKU, sell unit, minimums) |

## projects

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/projects` | user | Projects you are a member of |
| POST | `/api/projects` | user | Create a project from a design (model v4) |
| POST | `/api/projects/import` | user | Import a browser project or design file (any format the editor opens). Existing imports are reported, not duplicated |
| GET | `/api/projects/:id` | project: read | A project with its current design |
| PATCH | `/api/projects/:id` | project: manage | Rename, set site ZIP or permit application date, archive or unarchive |
| DELETE | `/api/projects/:id` | project: manage | Delete a project and its history (must be archived first) |
| GET | `/api/projects/:id/revisions` | project: read | Revision history (newest first) |
| GET | `/api/projects/:id/revisions/:rev` | project: read | One revision with its design |
| POST | `/api/projects/:id/revisions` | project: design | Save a new revision. baseRev must be the current revision, otherwise 409 with the current one |
| POST | `/api/projects/:id/revisions/:rev/restore` | project: design | Restore an earlier revision as a new revision (history is kept) |
| GET | `/api/projects/:id/members` | project: read | Project members and roles |
| PUT | `/api/projects/:id/members` | project: manage | Add a member or change a role (by email) |
| DELETE | `/api/projects/:id/members/:userId` | project: manage | Remove a member |

## suppliers

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/suppliers` | user | Suppliers with integration status, last successful sync, product count, pricing coverage and last sync errors |
| POST | `/api/suppliers` | admin | Add a supplier |
| PATCH | `/api/suppliers/:sid` | admin | Edit a supplier |
| DELETE | `/api/suppliers/:sid` | admin | Remove a supplier that has no offers or imports (price history is never deleted this way) |
| GET | `/api/suppliers/:sid/locations` | user | Supplier locations (stores, branches) |
| POST | `/api/suppliers/:sid/locations` | admin | Add a supplier location |
| GET | `/api/suppliers/:sid/integrations` | user | Integrations of a supplier (credential names and dates only; values are never returned) |
| POST | `/api/suppliers/:sid/integrations` | admin | Add an integration (disabled until its terms are accepted) |
| POST | `/api/suppliers/:sid/price-file` | user | Import a supplier price file (CSV). Rows match linked offers by SKU; nothing else is created |
| GET | `/api/suppliers/:sid/imports` | user | Price-file import history of a supplier (append-only): file hash, rows, accepted and every rejected row |
| GET | `/api/suppliers/:sid/offers` | user | Products linked to a supplier (SKU, sell unit) with each offer’s current price, or “No price” |

## users

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/users` | admin | List accounts |
| POST | `/api/users` | admin | Create an account |
| PATCH | `/api/users/:userId` | admin | Change an account role or disable/enable it |
