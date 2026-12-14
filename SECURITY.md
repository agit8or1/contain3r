# Security

## Reporting a vulnerability

Please report vulnerabilities **privately** through the repository's
[private security advisory](https://github.com/agit8or1/contain3r/security/advisories/new)
feature, not in a public issue. Include reproduction steps and the affected version and build
(shown in the app's About dialog). We aim to acknowledge reports within 7 days.

## Supported versions

Contain3r has no formal release yet. Security fixes go to `main`.

## Security model in brief

- Credentials for suppliers and other services are encrypted on the server and are never sent
  to the browser, written to logs or included in exports.
- Runtime data (database, secrets, backups, uploaded files) lives outside the repository and the
  web root.
- The editor renders no raw HTML, sends no requests to third parties and runs under a Content
  Security Policy.
- Every push is scanned for secrets (Gitleaks); see
  [docs/security/PUBLICATION-REVIEW.md](docs/security/PUBLICATION-REVIEW.md).

## Current state (legacy app, audited 2026-12-12)

Full details are in [docs/AUDIT-PHASE1.md §5](docs/AUDIT-PHASE1.md). All five
were fixed in Phase 1 (2026-12-12). Regression tests: `tests/audit/audit.js` and
`tests/e2e/features.spec.ts`.

| ID | Severity | Issue | Status |
|---|---|---|---|
| S-1 | High | DOM XSS: crafted design JSON (`widthFt`/`lengthFt`) interpolated into `innerHTML` | **Fixed.** All markup goes through the escaping `html` tag and a single `setHtml` sink, enforced by `eslint-plugin-no-unsanitized`. Imports are schema-validated. |
| S-2 | Medium | No schema validation; unknown item types in autosave crash the app permanently | **Fixed.** `importDesign` (zod/mini, size and count limits) never throws. Invalid items are dropped and reported, the raw data is backed up, and an unreadable autosave starts an empty project. |
| S-3 | Low | Google Fonts CDN request (privacy, offline) | **Fixed.** Inter is self-hosted, and E2E fails on any request that leaves the machine. |
| S-4 | Low | No CSP possible with inline script and style | **Fixed.** Script and CSS are external, and a meta CSP sets `script-src 'self'`. `style-src` still allows `'unsafe-inline'` for element `style` attributes. Removing that is Phase 2 work. |
| S-5 | Info | `target=_blank` without `rel=noopener` (L337) | **Fixed.** All external links use `rel="noopener noreferrer"`. |

Hosting note: a meta CSP cannot set `frame-ancestors`. When you serve Contain3r
publicly, also send CSP, `X-Content-Type-Options` and `frame-ancestors` as HTTP
headers. `tests/support/serve.mjs` shows the expected set.

## Phase 2 editor (apps/web, 2026-12-12)

- **No raw HTML.** The UI is rendered by React, which escapes all text. There is no
  `innerHTML`, no `dangerouslySetInnerHTML`, no `eval` or `new Function`.
  ESLint `no-unsanitized` covers `apps/web/src` too.
- **CSP.** The same Content Security Policy as the classic studio is set (`script-src 'self'`,
  `connect-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`). No CDN, font or
  analytics requests: E2E tests fail on any request that leaves the machine.
- **Untrusted design files.** All files and stored projects go through `validateDesign`, a zod
  schema plus reference checks. Bad items are dropped and reported. Files over 50 MB are
  refused. The `evil.json` fixture (script injection in names, ids and numbers) is tested
  against the new editor: nothing executes and no elements are injected.
- **Storage.** IndexedDB, same-origin only. A damaged record is reported and offered for
  download, never silently discarded. Opening a file with an existing project id creates a new project
  instead of overwriting.
- **Links.** External links use `rel="noopener noreferrer"`.

## Platform foundation (packages/catalog, 2026-12-13)

- Untrusted inputs: CSV price files and, later, supplier feeds and uploaded documents. The CSV
  parser is a strict RFC 4180 parser (no formula evaluation, no network); every row is validated
  by Zod and rejected rows are reported, never partially applied. Files are fingerprinted
  (SHA-256) in the import batch for audit.
- URLs in product and source records are restricted to `http`/`https` (no `javascript:`/`data:`).
- When exported back to CSV (P2), cells starting with `=`, `+`, `-`, `@` must be escaped against
  spreadsheet formula injection.
- Data integrity rules (prices, verification levels, AI data) are schema-enforced so a
  compromised or buggy client cannot store a price without evidence; the server (F2) must
  re-validate with the same schemas.

## Backend (apps/api, 2026-12-13, ADR 0021)

Controls in place, each covered by apps/api/test:
- **Deny by default.** Every route declares its access (public, user, admin, or a project
  action). The server refuses to start if a route has none. A route × role matrix test checks
  every route against eight roles, from anonymous to administrator. Only health, sign-in and
  first setup are public.
- **Passwords and sessions.** Argon2id (19 MiB, t=2). Session tokens are 256-bit random values,
  stored only as SHA-256, in an HttpOnly, SameSite=Strict cookie scoped to /api. Every
  state-changing request also needs the per-session CSRF token header.
- **Abuse limits.** An account locks for 15 minutes after 5 failed sign-ins. Sign-in is limited
  to 10 attempts per IP per minute, and all routes to 600 requests per IP per minute. Failed
  sign-ins are audited with a hashed address.
- **First administrator.** While no account exists, anyone who can reach the server from the
  server itself or a private network (127/8, 10/8, 172.16/12, 192.168/16, link-local, IPv6
  unique-local) can create the first administrator without a token. The client address is
  taken from the connection, or from `X-Forwarded-For` only when the connection comes from the
  local proxy, so the header cannot be forged from outside. From a public address the one-time
  setup token in the secrets directory is still required. Setup closes once any account exists
  (checked under a table lock), and the token is deleted after use. The CLI `create-admin` is
  the alternative. **Create the administrator before exposing a new server to other networks.**
- **Secrets.** Kept in `~/contain3r-data/secrets` (mode 700, files 600), outside the
  repository and the web directory.
  - Supplier credentials are AES-256-GCM encrypted, with the key file kept separately and the
    row bound as associated data.
  - They are never returned by the API or written to the audit log.
- **Integrity.** Audit log, design revisions, price observations and import batches are
  append-only, enforced by database triggers. Constraint violations return 4xx, not 500.
- **Backups.** Taken from one database snapshot, plus content-addressed file copies.
  - A backup counts as good only after a restore into a scratch database reproduces every
    table count, every project's revision hashes and every file hash.
  - Corrupted copies are detected and replaced.
- **Network.** The API listens on 127.0.0.1 only; nginx proxies `/api/`. PostgreSQL also
  listens on 127.0.0.1 only, with scram-sha-256 authentication. The application role is not a
  superuser; it has CREATEDB only for restore tests.

**Installer safety (deploy/install-root.sh, reviewed 2026-12-13).**
- Root never writes or changes ownership inside the app account's home; those writes run as
  that account. Otherwise a planted symlink could turn a root write into a privilege escalation.
- Passwords are never put on a command line.
- PostgreSQL is checked to listen on localhost only, with host rules limited to
  127.0.0.1/32 and ::1/128.
- The site template was tested with an unprivileged nginx. Dot-paths, symlinks out of the web
  directory, encoded traversal and source paths all return 404.
- The API unit retries with exponential backoff (5 s up to 5 min) and runs with
  NoNewPrivileges, so it cannot use sudo.

**Resolved 2026-12-13 (install log /var/log/contain3r-install-20261213T220622Z.log): the web server exposed the whole repository.** nginx's document root is
`/opt/contain3r`, so `node_modules`, tests, docs and scripts are downloadable. No secrets are
in the repository; they live in `~/contain3r-data`. Fix: `sudo bash deploy/install-root.sh`,
which serves only built files from `/srv/contain3r/www`. This needs root, so the owner must run
it.

Not yet done:
- the OWASP ASVS L2 checklist write-up;
- TLS (the development host is plain HTTP on the LAN, so cookies are not `Secure`; set
  `secureCookies: true` in api.json behind HTTPS);
- account recovery without an administrator.

## Threat model for the target architecture

**Assets:** project designs, documents (permits, invoices, receipts, IDs on
contractor paperwork), financial ledger data, supplier credentials and API
keys, user accounts.

**Actors:** an anonymous internet user (if the instance is exposed), an
authenticated user acting beyond their project role, a malicious shared design
or document file, compromised or malicious supplier responses, and prompt
injection through text fed to the AI.

| Area | Controls |
|---|---|
| Input handling | All design files and API bodies validated against the shared JSON Schema (Zod client-side, Pydantic server-side); size limits; versioned migrations; no `innerHTML` with data (lint rule `no-unsanitized`) |
| Output / XSS | React escaping; strict CSP (`default-src 'self'`; no inline script; hashed styles where needed); `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors` |
| Authentication | Argon2id password hashing; HTTP-only, `Secure`, `SameSite=Lax` session cookies; session rotation on login; rate-limited login and lockout backoff; optional OIDC; optional TOTP |
| CSRF | SameSite cookies plus a double-submit token on state-changing requests |
| Authorisation | Deny by default; one policy module; project-scoped roles (ARCHITECTURE §9); a route × role matrix test in CI; object-level checks (IDOR) on every ID parameter |
| File uploads | Size and type allow-list with content sniffing; stored outside the web root with random names; served with `Content-Disposition: attachment` unless an image or PDF preview is explicitly safe; optional ClamAV scan hook; image re-encoding strips EXIF location by default |
| Secrets | Supplier and AI keys encrypted at rest (key from environment or a file mounted at runtime, never in the DB in plaintext and never sent to the browser); masked in logs |
| SSRF | Supplier, GIS and AI adapters use per-adapter host allow-lists; no fetching of user-supplied URLs; private IP ranges blocked |
| AI | Untrusted text (supplier pages, uploaded docs) passed as quoted data; AI outputs are *proposals* that need user acceptance; AI has no tool that can call external URLs or write the database directly; a prompt-injection regression corpus runs in CI |
| Data integrity | Append-only ledger; audit log of who changed what (design versions, prices, approvals) |
| Dependencies | Lockfiles; `npm audit`, `pip-audit` and Dependabot/Renovate; vendored libraries tracked with version and licence in `docs/THIRD-PARTY.md` |
| Deployment | Containers run as non-root; the DB is not exposed publicly; TLS terminated at the reverse proxy; documented backup encryption; a "hardening checklist" in DEVELOPMENT.md |
| Privacy | No telemetry by default; no third-party CDNs at runtime; user data export and deletion per project |

## Security testing

See [TESTING.md §6](TESTING.md). Each Phase exit requires the security
checks listed for that phase in ROADMAP.md.
