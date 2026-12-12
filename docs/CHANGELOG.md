# Changelog

All notable changes to Contain3r. Dates are ISO 8601.

## [Phase 1] Stabilise and foundation — 2026-12-12

Branch `phase-1-stabilize`. Checkpoint before the work: `checkpoint/pre-phase-1-20261212`.
Owner decisions are recorded in `docs/adr/0001`–`0003`.
Audit harness: **7 pass / 14 fail → 26 pass / 0 fail** (2 informational).

### Fixed (legacy app)
- Opening `index.html` from disk works again: vendored scripts use relative paths and the root redirects to `legacy/`.
- **Security:**
  - XSS through crafted design files (S-1). All markup is escaped.
  - A schema validates every loaded and autosaved design (S-2).
  - A CSP is set (S-4), and `rel=noopener` is added to links (S-5).
- An autosave with unknown item types no longer bricks the app. Valid items are kept, a backup
  is stored and a notice is shown. An unreadable autosave starts an empty project and offers the raw data for download.
- Floor elevations are recomputed on every change.
- Doors and windows can no longer be placed off their wall. Orphaned openings are removed.
- Property edits are autosaved and undoable. A click with no movement no longer adds an undo step.
- **3D:**
  - GPU memory leak on every edit (37 → 1,787 geometries after 50 edits; now constant).
  - Stairs now use their real size, and roofs honour rotation and sit on the containers.
  - Free openings render.
  - Large layouts no longer turn blank: the camera range, fog and ground scale with the design.
- The 2D grid draws only the visible area, so its line count no longer grows when you pan.
- **PDF export:**
  - It no longer changes your zoom, pan, floor or selection.
  - It has a plan page per floor, and its allowance lines add up to the total.
  - The file is compressed, now 0.4 MB.
- Overlapping containers are highlighted, and the footprint counts shared area once (was double counted).
- On phones the canvas was 0 px wide. The side panels are now drawers, and touch pan and pinch zoom work.
- Browser shortcuts using Ctrl or Cmd (Ctrl+D, Ctrl+R, …) are no longer hijacked.
- The door height in the catalog is corrected to 6′8″.
- Feet and inches formatting no longer shows 12″ (for example 5′12″).

### Changed
- Rebranded to **Contain3r**, with attribution to Oasis Container Home Studio (MIT, © 2025 Oasis
  Engineering) in the About dialog, README and PDF footer. Sales CTAs are removed (ADR 0003).
- "Cost estimate" is now **"Placeholder allowances (unsourced)"**. The rates can be edited,
  are saved with the design and can be reset (ADR 0002). Allowances are not estimates or quotes.
- "Load" is renamed **"Open"**. Designs are saved as format v3 (it adds `allowances`), and v2 files still open.
- The autosave key is now `contain3r-autosave`. The old `oasis-layout-autosave` data is migrated automatically.
- The app moved to `legacy/` (`index.html`, `app.js`, `app.css`, `vendor/`).
- The Inter font is self-hosted. The app makes no network requests.

### Removed
- html2canvas 1.4.1. It was loaded but never used.
- The Google Fonts request.

### Added (foundation)
- `packages/model`: TypeScript catalog, geometry (union area, overlaps), derived values,
  allowances, the v2/v3 importer and safe-HTML helpers. 84 unit and property tests, 91% line coverage.
- Tooling:
  - npm workspaces (ADR 0004), TypeScript strict, Vitest and fast-check.
  - ESLint, with `no-unsanitized` enforcing a single HTML sink, plus Prettier.
  - esbuild bundle for the legacy app (ADR 0005).
- Playwright E2E suite covering the feature inventory (32 tests, plus 6 `fixme` placeholders for later phases).
- Fixtures in `tests/fixtures/legacy`, a static test server in `tests/support/serve.mjs`, and CI in `.github/workflows/ci.yml`.
- `docs/THIRD-PARTY.md` and ADRs 0001–0005.

### Docs
- README rewritten. The licence statement is corrected: the README said "Unlicensed", but the
  project is MIT. The furniture count is corrected to 32.
- ROADMAP, ARCHITECTURE, DEVELOPMENT, TESTING, SECURITY and CLAUDE.md updated for Phase 1.

## [Phase 0] Audit — 2026-12-12
- Legacy audit (`docs/AUDIT-PHASE1.md`), audit harness and planning documents. Commit `3d83e78`.
