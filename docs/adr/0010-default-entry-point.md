# ADR 0010 — The root URL stays on the classic studio until the owner reviews Phase 2

- Status: Accepted (Phase 2, 2026-12-12). To be revisited at the Phase 2 review.
- Context: The owner asked to preserve all existing functionality and to review Phase 2 before
  Phase 3. The legacy E2E suite and audit assert that `/` opens the classic studio.
- Decision:
  - The new editor is served at `apps/web/dist/index.html`, and its File menu links to the classic studio.
  - `index.html` (root) keeps redirecting to `legacy/index.html`.
  - Switching the default is a one-line change to `index.html`, plus updating the two root-redirect checks.
- Consequences: both editors are available side by side and nothing existing changes.
