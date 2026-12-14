# Development Guide

## Current state (platform foundation, 2026-12-13)

Work is on the local branch `platform-foundation` (ROADMAP.md, phase F1). `packages/catalog` holds
the product, pricing and purchasing domain (TypeScript + Zod, no UI yet). There is no git
remote: do not add one, push or publish without the owner's approval.

## Editors (Phase 3)

Two editors ship side by side:

- **Editor (default)** — `apps/web` (React + TypeScript) on the framework-free packages
  `model/v4`, `geometry`, `editor-core`, `engine`, `render2d` and `render3d`. Built with
  `npm run build:web` into `apps/web/dist/` (committed; opens from file://). The root URL
  redirects to it (ADR 0011): `http://localhost:8080/`.
- **Classic studio** — the original Oasis-derived app in `legacy/` (`index.html`, `app.js`,
  `app.css`, `vendor/`), at `http://localhost:8080/legacy/`. Its calculations come from `packages/model`, which is
built into `legacy/vendor/contain3r-model.js`. The built bundle is committed, so
the app still runs with no build step.

### Run the app

```bash
python3 -m http.server 8080        # http://localhost:8080/ opens the editor; /legacy/ the classic studio
npm run serve                      # same, with security headers (tests/support/serve.mjs)
```

Opening `index.html` from disk (file://) also works.

### Everyday commands

```bash
npm ci
npm test                 # Vitest: unit and property tests for packages/model
npm run build:model      # rebuild legacy/vendor/contain3r-model.js after editing packages/model
npm run build:web        # rebuild apps/web/dist after editing apps/web or any package it uses
npm run dev              # rebuild apps/web/dist on every change (inline source maps)
npm run perf             # performance tests (writes docs/perf/phase2-results.json)
npm run screenshots      # editor screenshots into docs/screenshots/phase2/
npm run e2e              # Playwright E2E (starts serve.mjs on port 4173)
npm run audit            # audit harness
npm run lint && npm run typecheck
npm run ci               # everything, as in CI
```

Commit the rebuilt bundles along with any change to `packages/*` or `apps/web`.
`npm run check:bundle` and `npm run check:web` fail if they are stale (both builds are deterministic).

### Versions, deployment and development status (ADR 0020)

- The version is in `release.json` (and `package.json`): `0.4.0-dev` = development channel.
  The status bar shows `Contain3r v0.4.0-dev | Build N | <commit>`; click it for About,
  What's new, Development status, Known limitations and Updates.
- Deploy with `npm run deploy` (needs a clean tree; `-- --allow-dirty` marks the build `+`).
  It builds, copies only served files (or, while nginx still serves the repository, writes only
  `apps/web/dist/version.json`), checks the result over HTTP and then records the next build
  number in `~/contain3r-data/deploy-state.json`. Config: `~/contain3r-data/deploy.json`.
- `npm run status` prints the development status computed from
  `docs/status/acceptance.json`. Change a criterion's status only in the same commit as the
  test or document that proves it, and list that file as evidence.
- After editing `release.json`, `docs/status/acceptance.json` or `CHANGELOG.md`, run
  `npm run build:web` (they are bundled for the About dialog).

### Backend and database (apps/api, ADR 0021)

- **PostgreSQL 17** runs as the `designer` account from extracted Debian packages:
  - binaries in `~/pg/root`, data in `~/contain3r-data/pgdata`, listening on 127.0.0.1:5432;
  - user unit `contain3r-pg`;
  - roles: `contain3r` (cluster superuser) and `contain3r_app` (application; owns
    `contain3r` and `contain3r_test`, and has CREATEDB for restore tests and per-test
    databases);
  - passwords are in `~/contain3r-data/secrets/`.

  `deploy/install-root.sh` replaces this with the Debian `postgresql-17` service and moves the
  data across.
- **API**:
  - `npm run build:api` builds it; user unit `contain3r-api` runs it on 127.0.0.1:8787;
  - `npm run deploy` rebuilds it, restarts it and checks `/api/health`.
- **Commands**: `node apps/api/dist/server.mjs migrate status|up|down [--to N]`, `create-admin`,
  `backup`, `verify-backup <file>`, `sync <integration>`.
- **Tests**: the API integration tests (`apps/api/test`) create and drop a fresh database per
  file. Without the database server they are skipped with a warning; set
  `CONTAIN3R_REQUIRE_DB=1` to make them fail instead. `tests/e2e/server.spec.ts` starts a real
  API on port 8790 behind the test server's `/api/` proxy.
- **Root setup** (once, by the owner, as root; with or without sudo):
  `bash /opt/contain3r/deploy/install-root.sh`. Check first, without root:
  `bash deploy/install-root.sh --preflight`. It:
  - moves nginx to `/srv/contain3r/www` (built files only; template `deploy/nginx/contain3r.conf`)
    and proxies `/api/`;
  - installs the system PostgreSQL 17 and moves the data: restore-tested backup → restore →
    `check-db` comparison → switch;
  - makes the user services start at boot (linger).

  The app account is `APP_USER`, otherwise the account that called sudo, otherwise the
  repository's owner. Every step is safe to run again. Rollback: `deploy/ROLLBACK.md`.
  The move is rehearsed without root by `apps/api/test/db-move.test.ts`.
- **First administrator**: open the app from your network and click **Set up server** (top
  right). No token is needed from a private network; from a public address the setup token in
  `~/contain3r-data/secrets/setup-token` is.

### Run the audit harness

See [TESTING.md §1](TESTING.md#running-the-audit-harness).

**Chromium without root.** This was needed on the Phase 0 audit host.

```bash
mkdir -p ~/chromium-libs/debs && cd ~/chromium-libs/debs
apt-get download libnspr4 libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 \
  libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 \
  libatspi2.0-0t64 libxss1 libdrm2 libxshmfence1 libavahi-common3 libavahi-client3
for d in *.deb; do dpkg-deb -x "$d" ~/chromium-libs; done
export LD_LIBRARY_PATH=~/chromium-libs/usr/lib/x86_64-linux-gnu
```

Package names are for Debian 13. Adjust them for other distributions.

**Vitest on Node 20.** Vitest's reporter calls `Map.groupBy` (Node 21+). On Node 20 a failing
test crashes the reporter before it prints. Use Node 22 (Active LTS), or locally preload a
two-line polyfill (`Map.groupBy`/`Object.groupBy`) with `NODE_OPTIONS=--require <file>`.
Do not commit the polyfill; CI uses Node 22.

## Target toolchain

| Tool | Version policy |
|---|---|
| Node.js | Active LTS (20 or later), via `.nvmrc` |
| npm | Workspaces; `package-lock.json` committed (ADR 0004) |
| TypeScript | `strict: true`, `noUncheckedIndexedAccess: true` |
| Python | 3.13, managed with `uv`; `ruff` + `mypy --strict` for `apps/api` |
| PostgreSQL | 17 + PostGIS, via Docker Compose |
| Docker / Compose | Used for the full local stack |

Planned additions: `npm run dev` (Vite, Phase 2) and `docker compose up` for the
full stack of web, api, worker and db (Phase 4).

## Conventions

- **Units:** model values are millimetres (float64). Money is integer cents with a currency code. Never mix display strings into the model.
- **No hidden constants:** any numeric default that affects quantities, prices or code checks lives in `data/` with a `source` field. Code has no magic numbers for these.
- **Prices:** see SUPPLIER-INTEGRATIONS.md §1. Never commit a price without a source record.
- **Code rules:** see BUILDING-CODES.md §1. Never describe screening as approval.
- **Engineering:** anything sized by a licensed professional is classed `preliminary-engineering` until replaced with an `engineer-specified` value.
- **Mutation:** only through model commands; no direct state mutation in UI code.
- **DOM:** no `innerHTML` with data. Lint enforces this.
- **Dependencies:** must be self-hostable and licence-compatible with MIT (MIT, BSD, Apache-2.0, ISC). Record each one in `docs/THIRD-PARTY.md`. No runtime CDNs.
- **Architecture decisions:** record each one as an ADR in `docs/adr/NNNN-title.md` (context, decision, consequences).

## Git workflow and checkpoints

- `main` stays releasable. Work happens on `phase-N-<topic>` branches merged by PR.
- **Checkpoint before significant changes:** tag the commit before a risky change (e.g. `checkpoint/pre-<change>-YYYYMMDD`), and tag each phase exit `phase-N-complete`.
- Commit messages: imperative summary line, then the reason for the change. Reference audit IDs (e.g. `Fix S-1 XSS in property panel`).
- Every major change updates `CHANGELOG.md` and any affected document in the root documentation set.

## Definition of done (every PR)

1. Tests added or updated, including calculation tests with an independent oracle (TESTING.md §3).
2. Lint, typecheck, unit, E2E critical path and perf budgets are green.
3. Docs updated (CHANGELOG, plus ARCHITECTURE, ROADMAP or another document if behaviour changed).
4. No new unsourced numbers in `data/` or code.
5. Attribution and licence notices intact.

## Licence and attribution

Contain3r is a derivative of **Oasis Container Home Studio**, © 2025 Oasis
Engineering, MIT License (see `LICENSE`). Keep that copyright notice in all
copies and substantial portions, keep vendored library licence headers intact,
and show an attribution line in the app's About dialog.
