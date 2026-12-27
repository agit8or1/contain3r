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

## ai

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/ai/status` | user | Whether AI suggestions are available to the signed-in user, and from which provider and model (never keys) |
| POST | `/api/ai/price-review` | user | AI price check: send the listed takeoff lines and their chosen prices to the AI provider; returns ai-suggested findings (never prices), with suggested pages read by the product-page reader |

## auth

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/auth/setup` | public | Whether the first administrator still has to be created, and whether this client needs the setup token |
| POST | `/api/auth/setup` | public | Create the first administrator while no account exists (from the local network directly; from a public address only with the one-time setup token) |
| POST | `/api/auth/login` | public | Sign in; sets an HttpOnly session cookie and returns the CSRF token |
| POST | `/api/auth/logout` | user | Sign out (ends this session) |
| GET | `/api/auth/me` | user | The signed-in user and the CSRF token for this session |
| POST | `/api/auth/password` | user | Change your password (ends your other sessions) |

## catalog

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/catalog/save-external` | user | Save a reviewed external product record (search result or URL import) to the local catalog |
| POST | `/api/catalog/import-url/save` | user | Save a reviewed product-page draft: the product (source: the page, retrieval time, content hash) and, only if the user confirms it, the page price as a user-recorded price with its evidence |
| POST | `/api/catalog/import-url` | user | Fetch one product page the user names (SSRF-protected, robots.txt honoured) and return a draft of what it publishes, for review; nothing is saved |

## datasources

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/datasources/overview` | admin | Dashboard: products, verified specifications, current/missing/stale prices, connections, failures, schedules, usage and expenses |
| GET | `/api/datasources/settings` | user | Location, units, currency, tax, pricing priorities, free-data-only mode and budgets |
| PUT | `/api/datasources/settings` | admin | Save data-source settings (validated; every price source kept exactly once in the priority order) |
| GET | `/api/datasources/providers` | admin | Provider catalog with each provider’s integration, limits, usage, last test and last sync (never credential values) |
| POST | `/api/datasources/providers/:key/connect` | admin | Create (or re-use) the integration for a provider and record acceptance of its terms; paid providers start disabled with no budget |
| POST | `/api/datasources/disable-paid` | admin | Emergency stop: disable every paid integration and switch free-data-only mode on |
| GET | `/api/datasources/usage` | admin | Requests and estimated expenses per provider, today and this month, with limits |
| GET | `/api/datasources/history` | admin | Synchronisation runs and recent provider requests (newest first) |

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
| PUT | `/api/integrations/:iid/limits` | admin | Request limits, monthly budget, cost per request, categories and refresh interval of an integration |
| POST | `/api/integrations/:iid/test` | admin | Test the connection with one request (counted against the limits; paid providers need free-data-only mode off and a budget) |
| PUT | `/api/integrations/:iid/access` | admin | Set who may use an integration: its access class and explicit grants (user, role or all signed-in users) |
| GET | `/api/integrations/:iid/my-permissions` | user | What the signed-in user may do with an integration |

## matching

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/matching` | user | Match takeoff quantities to catalog products: purchase quantities and prices by the price-source priority; approved products priced, nothing changed |
| POST | `/api/matching/sync` | admin | Queue a sync of the enabled integrations of the given suppliers (those offering the checked items); integrations that cannot sync are listed with the reason, nothing else is changed |
| POST | `/api/matching/sync-status` | admin | Status and outcome of supplier sync jobs queued from Products and prices |

## offers

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/offers/:oid/prices` | user | Record a dated supplier quote or a user-observed price (evidence required by basis) |
| GET | `/api/offers/:oid/prices` | user | Price history of an offer with basis, source, date and state for each entry |

## products

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/products` | user | Find products by text, UPC/GTIN, manufacturer + model, supplier SKU, category, spec ranges (spec=width:600..900:mm, units converted) or fit to an opening (fits=900x2100, mm) |
| GET | `/api/products/:pid` | user | A product with its sourced record, offers and each offer’s current price chosen by the price-source priority (or “No price”) |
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
| POST | `/api/projects/:id/files` | project: design | Store a supporting file with the project (engineering drawings, calculations, letters), base64; kept by its sha256 |
| GET | `/api/projects/:id/files` | project: read | Files stored with the project |
| GET | `/api/projects/:id/files/:fileId` | project: read | Download a stored file (always as an attachment) |

## search

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/search` | public | Search the local catalog and every enabled external source at once; each source reports its own outcome |

## suppliers

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/suppliers` | user | Suppliers with integration status, last successful sync, product count, pricing coverage and last sync errors |
| POST | `/api/suppliers` | admin | Add a supplier |
| PATCH | `/api/suppliers/:sid` | admin | Edit a supplier |
| PUT | `/api/suppliers/:sid/delivery-terms` | admin | Set or clear a supplier’s delivery terms (fee, free-over, minimum order, lead time, delivery taxed, source and dates) |
| DELETE | `/api/suppliers/:sid` | admin | Remove a supplier that has no offers or imports (price history is never deleted this way) |
| GET | `/api/suppliers/:sid/locations` | user | Supplier locations (stores, branches) |
| POST | `/api/suppliers/:sid/locations` | admin | Add a supplier location |
| GET | `/api/suppliers/:sid/integrations` | user | Integrations of a supplier (credential names and dates only; values are never returned) |
| POST | `/api/suppliers/:sid/integrations` | admin | Add an integration (disabled until its terms are accepted) |
| POST | `/api/suppliers/:sid/price-file` | user | Import a supplier price file (CSV). Rows match linked offers by SKU; nothing else is created |
| GET | `/api/suppliers/:sid/imports` | user | Price-file import history of a supplier (append-only): file hash, rows, accepted and every rejected row |
| GET | `/api/suppliers/:sid/offers` | user | Products linked to a supplier (SKU, sell unit) with each offer’s current price chosen by the price-source priority, or “No price” |

## users

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/users` | admin | List accounts |
| POST | `/api/users` | admin | Create an account |
| PATCH | `/api/users/:userId` | admin | Change an account: name, role, disable/enable, or set a temporary password |
