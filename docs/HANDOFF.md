# Development handoff

Keep this current at each milestone. Read it first in a new session.

## Where things are (2026-12-14)

- Version and phase: `release.json`; progress: `npm run status` (docs/status/acceptance.json).
- Repository: private GitHub `agit8or1/contain3r`, branch `main`; workflow in
  [DEVELOPMENT-WORKFLOW.md](DEVELOPMENT-WORKFLOW.md); requirements in
  [requirements/MASTER-DIRECTIVE-2026-12-14.md](requirements/MASTER-DIRECTIVE-2026-12-14.md).
- Runtime data, secrets and backups: `$CONTAIN3R_HOME` (default `~/contain3r-data`), never in Git.
- Local backups of the repository before GitHub migration: `~/contain3r-backups/<timestamp>/`
  (git bundle of all refs, uncommitted patch, untracked files, checksums).

## Recently completed

- T1 takeoff settings: editable waste, ratios and specifications, project and per-item assembly
  choice, custom assemblies with validation and a personal library (0.9.0-dev).
- GitHub migration: licence, notices, pre-publication review, README, status graphics, CI and
  security workflows.

## Next, in order

1. Product sourcing that works without paid credentials: more ENERGY STAR datasets, safe URL
   import (schema.org / JSON-LD) with SSRF protection and review, Settings → Integrations →
   Suppliers status classes; connectors for Lowe's and SearchAPI built and waiting for
   credentials.
2. Procurement: shopping lists, exports (CSV, Excel, PDF), purchase conversion from takeoff.
3. Budget and Estimating workspace.
4. Performance: the 1,000-container takeoff regression (edit 69 ms, drag commit 367 ms, undo 182
   ms, heap 48 MiB at 0.9.0-dev) — move takeoff to a worker or make subject building incremental.
5. Golden fixtures for the v2 assembly additions (independent check).

## Known issues

- Performance at 1,000 containers regressed with the larger assembly library (see above);
  all budgets still pass.
- Installation instructions are deliberately unpublished until the installer is tested on clean
  systems.
