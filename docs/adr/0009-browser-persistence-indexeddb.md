# ADR 0009 — Browser persistence: IndexedDB projects with debounced autosave

- Status: Accepted (Phase 2, 2026-12-12)
- Context: localStorage (used by the classic studio) is limited to about 5 MB, is synchronous,
  and holds one design. Large homes and multiple projects need more. The Phase 4 server is not built yet.
- Decision:
  - **Repositories.** A `ProjectRepository` interface has two implementations. `IdbRepository` uses
    database `contain3r` with stores `designs`, `meta` and `settings`; each save is one transaction.
    `MemoryRepository` is the fallback when storage is blocked; the UI then says work is not kept.
  - **Autosave.** `Autosaver` saves 400 ms after the last committed change and never mid-drag. It
    flushes on page hide, retries with exponential backoff (max 30 s) and shows the status in
    the status bar.
  - **Damaged records.** A damaged stored project is never silently discarded. The open fails
    with the reason and offers the raw data for download.
  - **First run.** If the classic studio's autosave exists, it is copied into a new project
    once. The classic copy is left untouched.
  - **Files.** Save to file / Open file stay available for backups and moving designs. Opening a
    file whose id already exists creates a new project instead of overwriting.
- Consequences: Phase 4 adds a server repository behind the same interface.
