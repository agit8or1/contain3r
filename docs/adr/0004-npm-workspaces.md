# ADR 0004 — npm workspaces instead of pnpm

- Status: Accepted (Phase 1, 2026-12-12)
- Context: The Phase 0 plan named pnpm. npm ships with Node, so self-hosters and CI need no extra
  tool. With a single package today, pnpm's strictness and disk savings bring no measurable gain.
- Decision: Use npm workspaces (`packages/*`) and commit `package-lock.json`.
- Revisit when the repository has five or more packages, or when phantom-dependency bugs
  show up. Migrating is mechanical (`pnpm import`).
