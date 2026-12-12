# ADR 0011 — The new editor is the default; the classic studio stays at /legacy/

- Status: Accepted (Phase 3, 2026-12-12). Supersedes ADR 0010.
- Context: The owner approved Phase 2 and asked for the new editor to become the default, with
  the original Oasis-derived editor kept at `/legacy/`.
- Decision:
  - The root `index.html` redirects to `apps/web/dist/index.html` (over http and from file://).
    It also links to `legacy/index.html`.
  - The classic studio is unchanged at `legacy/` (`/legacy/` on any static server, because the
    server returns `index.html` for a directory). The new editor's File menu still links to it.
  - The classic E2E suite and the audit open `/legacy/` directly instead of following the root
    redirect. A new E2E test checks that the root opens the new editor.
- Consequences: new visitors land in the new editor. Old bookmarks to `/` change editor; bookmarks
  to `legacy/index.html` keep working. Classic autosaves are still imported on the new editor's
  first run (Phase 2).
