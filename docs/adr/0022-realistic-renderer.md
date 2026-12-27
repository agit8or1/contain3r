# ADR 0022 — Realistic 3D renderer inside the existing three.js scene

- Status: Accepted (2026-12-17, owner directive "Complete three.js realistic 3D rendering
  upgrade"; [requirements](../requirements/REALISTIC-RENDERER-DIRECTIVE-2026-12-17.md),
  [checklist](../REALISTIC-RENDERER-CHECKLIST.md)).
- Context: The 3D view drew containers and furniture as flat-coloured boxes. The owner asked for a
  realistic look (corrugated steel, castings, cargo doors, real materials, sunlight and sky,
  furniture) without changing engine (Babylon), framework (React Three Fiber) or the instanced
  scene, without breaking selection, dragging or walking, without paid assets or cloud services,
  and without visual geometry ever changing quantities.
- Decision:
  1. **Two layers of geometry.** `parts.ts` / `shell.ts` stay the authoritative boxes: collision,
     navigation, plan bounds, 2D/3D consistency and takeoff read only them. A pure drawing layer
     (`detail.ts`, `models.ts`) turns those boxes into visual parts with a *shape*. Decorative
     pieces that reach past their item (casings, sills) are flagged and left out of bounds.
  2. **Shapes inside the unit box.** Every shape (corrugated sheet, corner post, casting, bar,
     each part of a furniture model) is one shared BufferGeometry baked into −0.5…0.5, so the
     same instance matrix that scaled the plain box places it. `DesignScene` keeps one
     InstancedMesh per level × bucket × shape × finish: draw calls grow with kinds of things, not
     with items; incremental sync, picking (`userData.key`), selection colours and `entityBoxMm`
     work unchanged.
  3. **Finishes in the model, materials in the renderer.** The design stores a finish id (and a
     colour for paintable ones) per surface of an item and a site ground; the renderer maps ids to
     PBR specs. Textures are projected in world space in the shader (box projection), so instanced
     boxes of any size tile at real scale without per-instance UVs. Finishes are validated on load
     (a bad one is dropped with a warning, never the item) and never enter the takeoff.
  4. **Vendored CC0 assets only.** Texture sets and skies from ambientCG and Poly Haven, furniture
     models from Poly Haven, fetched by scripts in `scripts/assets/`, re-encoded at 512 px, with a
     manifest of source, id, date and SHA-256 that a unit test checks. Served from the app's own
     server (`apps/web/assets/`, beside `dist/`); nothing is fetched at runtime.
  5. **Modes and quality are view settings.** Design (flat, fast), Realistic (textures, sky, image-
     based light, shadows, models) and Presentation (largest soft shadows, no handles), with Low …
     Ultra presets and Auto from the GPU name. Kept in the browser, never in the design.
- Consequences:
  - The look improves without a second scene graph or engine; editing performance is protected by
    instancing, detail limits per quality and Design mode.
  - Model geometry is denser than boxes (up to 25,000 triangles per model, instanced); shadows
    from detail shapes are skipped by design. Software WebGL timings are recorded in
    `docs/perf/render-*.json` and are relative only.
  - Ambient occlusion, distance-based level of detail, door animation and a finish schedule in
    reports are open (checklist).
  - A model's drawn height follows its own proportions; its footprint always equals the plan's.
