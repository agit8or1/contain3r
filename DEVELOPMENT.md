# Development Guide

## Current state (Phase 1)

The app is the legacy single-page studio in `legacy/` (`index.html`, `app.js`,
`app.css`, `vendor/`). Its calculations come from `packages/model`, which is
built into `legacy/vendor/contain3r-model.js`. The built bundle is committed, so
the app still runs with no build step.

### Run the app

```bash
python3 -m http.server 8080        # http://localhost:8080/ redirects to legacy/
npm run serve                      # same, with security headers (tests/support/serve.mjs)
```

Opening `index.html` from disk (file://) also works.

### Everyday commands

```bash
npm ci
npm test                 # Vitest: unit and property tests for packages/model
npm run build:model      # rebuild legacy/vendor/contain3r-model.js after editing packages/model
npm run e2e              # Playwright E2E (starts serve.mjs on port 4173)
npm run audit            # audit harness
npm run lint && npm run typecheck
npm run ci               # everything, as in CI
```

Commit the rebuilt bundle along with any change to `packages/model`.
`npm run check:bundle` fails if it is stale.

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
- Every major change updates `docs/CHANGELOG.md` and any affected document in the root documentation set.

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
