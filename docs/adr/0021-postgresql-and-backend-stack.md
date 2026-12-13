# ADR 0021 — PostgreSQL and the backend stack

- Status: Accepted (2026-12-13). Owner: "Use PostgreSQL for persistent application data unless an
  existing documented technical requirement prevents it." Follows ADR 0018 (TypeScript on Node).
- Context: F2 needs persistence for projects and revisions, accounts, audit, catalog, suppliers,
  prices, jobs, imports and backups, self-hosted on one Debian 13 machine (6 CPU, 16 GB), with
  the browser editor staying offline-capable. No documented requirement prevents PostgreSQL;
  ARCHITECTURE.md already chose it.
- Decision:
  - **PostgreSQL 17** (Debian package). One database per instance (`contain3r`) plus
    `contain3r_test` for integration tests. The application role owns its schema and is not a
    superuser. The server listens on 127.0.0.1 only.
  - **PostGIS is deferred**, not dropped: no F2 table needs geometry. Supplier locations and
    project sites store ZIP and latitude/longitude; PostGIS columns are added by a migration
    in R1 (flood zones, parcels) when the extension is installed on the host.
  - **Migrations** are numbered SQL files with an `up` and a `down` (`apps/api/migrations`),
    applied in a transaction each and recorded in `schema_migrations` with a checksum. A changed
    applied migration is refused. Every migration is tested up, down and up again.
  - **Service** `apps/api`: Node 20+ TypeScript, bundled with esbuild like the web app.
    Fastify (MIT) for HTTP, `pg` (MIT) for the database with plain parameterised SQL, Zod (MIT,
    already used) for request validation shared with the packages, `@node-rs/argon2` (MIT) for
    Argon2id password hashes. The job queue is a PostgreSQL table claimed with
    `FOR UPDATE SKIP LOCKED` (no extra service).
  - **Authorisation:** every route declares the role it needs; the router refuses any route
    without a declaration (deny by default), and a route × role matrix test covers all routes.
    Instance roles: `admin`, `member`; project roles: `owner`, `designer`, `estimator`,
    `purchaser`, `viewer`. Sessions are random 256-bit tokens stored hashed, in an HttpOnly,
    SameSite=Strict cookie; state-changing requests also need a matching header (CSRF).
  - **Secrets** (database password, credential-encryption key, supplier credentials) live in
    `~/contain3r-data/secrets` (mode 700) or a root-managed path, never in the repository or
    the web directory. Supplier credentials are encrypted with AES-256-GCM before storage; the
    database holds only ciphertext.
  - **Append-only records** (audit log, design revisions, price observations, import batches,
    verification events) are enforced by triggers, not only by code.
  - **Backups:** `pg_dump` custom format plus a manifest of row counts and per-project revision
    hashes; the restore test loads a backup into a scratch database and compares the manifest.
- Consequences: one language for browser and server calculations; a single extra system
  service (PostgreSQL). Until the owner runs `deploy/install-root.sh`, the development
  instance runs PostgreSQL from extracted Debian packages under the `designer` account
  (DEVELOPMENT.md), with the same version and configuration.
