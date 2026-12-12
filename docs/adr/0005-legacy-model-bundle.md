# ADR 0005 — Legacy app consumes `packages/model` as a committed IIFE bundle

- Status: Accepted (Phase 1, 2026-12-12)
- Context: The legacy app must keep working with no build step, including from file:// and
  offline. Its calculations (allowances, footprint, elevations, import validation) also have to
  be tested and reused by the Phase 2 editor.
- Decision:
  - Calculations live in TypeScript in `packages/model`.
  - esbuild bundles them into `legacy/vendor/contain3r-model.js` (global `Contain3rModel`,
    about 36 KB), and the bundle is committed.
  - zod/mini is used instead of full zod (460 KB → 36 KB). Readable error messages come from
    `describeIssue`.
  - CI fails if the bundle is stale (`npm run check:bundle`).
- Consequences: one source of truth for calculations. Anyone editing `packages/model` must
  rebuild the bundle and commit it.
