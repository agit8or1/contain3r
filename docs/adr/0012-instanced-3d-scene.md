# ADR 0012 — 3D editing on an instanced scene package (`packages/render3d`)

- Status: Accepted (Phase 3, 2026-12-12).
- Context: Phase 3 needs interactive 3D editing, full 2D/3D synchronisation, structural display,
  and 16–1,000 containers on ordinary hardware. The Phase 2 preview built one mesh per entity,
  so draw calls and GPU geometries grew with the design.
- Decision:
  - A DOM-free package, `packages/render3d`, turns the v4 model into three.js objects:
    - `entityParts` gives every element type as boxes (or a gable) in millimetres, on the same
      plan footprint as 2D (`entityRect`). A unit test checks every type within 1 mm.
    - `DesignScene` keeps one `InstancedMesh` per bucket (container, door, window, wall,
      furniture, deck, roof, stair) **per level**. Capacity doubles as needed; removal swaps
      with the last instance. Draw calls are bounded by buckets × levels, not by item count.
    - Updates are incremental by dirty id from the store's change stream, including drag
      previews. Hosted openings follow their host. A property test shows incremental = full
      rebuild under random edits; another shows the geometry count stays constant over 1,000 edits.
    - Picking uses the raycaster's `instanceId` (no BVH needed at these sizes). It honours level
      visibility and section clipping.
    - `buildStructureOverlay` draws castings, load paths, ground support points and wall
      removals from `supportCheck`. It is a geometric screen, labelled "not a structural analysis".
  - `apps/web/src/view3d/Viewport3D.ts` owns the renderer, camera, OrbitControls, walk mode,
    section box (renderer clipping planes), level isolation, ghost, snap guides and gizmo.
    `interaction3d.ts` edits through the same `EditorStore` commands as 2D (begin/preview/commit).
    That is why the 2D and 3D views, the inspector, undo and the takeoff never diverge.
  - The scene renders on demand (no continuous loop) except while walking.
- Alternatives: per-container merged geometry with dirty rebuild (the ROADMAP's first idea).
  It was rejected because instancing gives constant geometry and simpler updates. A BVH
  (three-mesh-bvh) was not needed: picking 1,000 containers stays below a few ms (docs/perf).
- Consequences: boxes only. Corrugation, door leaves and true stair geometry are not modelled
  in 3D. Materials are flat colours. A later visual pass can add detail per bucket without
  changing the sync model.
