# ADR 0007 — Editor state: a framework-free store with Immer patches (no Zustand)

- Status: Accepted (Phase 2, 2026-12-12)
- Context: ARCHITECTURE.md proposed Zustand + Immer patches. The editor core must run in
  Node (tests, future server recompute) and in the browser. Every change must:
  (a) be undoable, (b) produce a precise list of changed entities so that the spatial index,
  takeoff, warnings and autosave update incrementally, and (c) support drags that preview many
  times but commit once.
- Decision:
  - `packages/editor-core` `EditorStore` owns the design. Every change is a `Mutation`
    (`label`, Immer `recipe`), run by `execute()`, or a transaction: `begin` / `preview` …
    `commit` | `cancel`.
  - History stores Immer patches and inverse patches, not snapshots. The limit is 500 steps;
    leaf replacements are compacted on commit. Selection and active level are restored with each step.
  - Every change emits a `ChangeEvent` with the changed entity ids (derived from patch paths),
    a `structural` flag and a `source`: `execute`, `preview`, `commit`, `undo`, `redo` or `load`.
  - React binds through `useSyncExternalStore` (`subscribe` / `getSnapshot`). Zustand would add
    a dependency without adding a capability.
  - Commands validate input and throw `CommandError`. The store turns that into
    `{ ok: false, error }` and leaves the design and history untouched (tested for every command).
- Consequences:
  - Undo memory scales with the size of edits, not of the project: a 100-container drag is one
    small history entry.
  - Material recalculation can be driven by the change stream. The takeoff engine already
    recomputes only the changed entities (`recalcEntities` = 1 for a single edit at every size).
  - Every design change must go through the store. The UI never mutates the design.
