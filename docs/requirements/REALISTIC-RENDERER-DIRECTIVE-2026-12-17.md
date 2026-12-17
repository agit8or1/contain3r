# Realistic three.js renderer directive (2026-12-17)

Received from the owner on 2026-12-17 ("CONTAIN3R — COMPLETE THREE.JS REALISTIC 3D RENDERING
UPGRADE"). Summary of the requirements; progress is tracked in
[docs/REALISTIC-RENDERER-CHECKLIST.md](../REALISTIC-RENDERER-CHECKLIST.md). An implementation task:
build, test and document, phase after phase; do not stop at a plan.

1. Architecture: keep three.js (`three@^0.187`), React, TypeScript, `packages/render3d`, the design
   model as the single source of truth, EditorStore change events, InstancedMesh, BufferGeometry
   for parametric detail, GLB/glTF for reusable assets (Blender, glTF Transform), free commercially
   usable assets. No Babylon, no rewrite, no R3F, no cloud services, no paid assets, no breaking
   selection, manipulation or the walkthrough, no effects that cost editing performance. Branch
   `feature/realistic-threejs-renderer`; never overwrite or force-push `main`.
2. Real container geometry (highest priority): 10/20/40/45 ft standard and high cube (where the
   specs have them) and custom, all from the spec and design model. Procedural corrugated
   BufferGeometry (sides, ends, roof; configurable pitch and ridge depth, normals, UVs, shared
   geometry, batched: no object per ridge), corner transitions, top and bottom rails, corner posts,
   recessed panels; ISO corner castings with apertures and a metallic material; cargo doors (panels,
   corrugation, locking bars and handles, hinges, frame, gaskets), opening in presentation and walk
   modes without changing the design.
3. Openings: windows with frames, glass, recess, sills, headers, mullions, reflective glass, wall
   cutouts, inside and outside trim; doors with frames, leaves, hinges, handles, thresholds, glass
   inserts, animation. Moving, resizing or deleting an opening updates 2D, 3D, the host wall,
   takeoff, quantities and structural screening; no visual openings absent from the model.
4. PBR material system (MeshStandard/MeshPhysical): base colour, normal, roughness, metalness, AO,
   selective bump/displacement, tiling, rotation, scale, presets; cached and reused. Library:
   exterior (galvanized, painted container steel, weathered, rusted, Corten, aluminium, fibre
   cement, vinyl, timber cladding, brick, stone, stucco, concrete), interior (painted drywall,
   plywood, OSB, hardwood, laminate, vinyl plank, ceramic and porcelain tile, carpet, concrete,
   timber, acoustic ceiling), roofing (corrugated, standing seam, shingles, membrane, flashing),
   other (glass, stainless, brushed aluminium, plastic, rubber, insulation, concrete, soil, gravel).
   Chosen in the inspector, applied at once, reflected in takeoff and catalog where possible.
5. Assets: CC0 from Poly Haven and ambientCG, vendored locally (no runtime URLs), manifest with
   source URL, id, licence, retrieval date; each licence checked. GLTFLoader; DRACO/KTX2 only if
   the assets need them; caching, progress, errors, fallback models.
6. Blender pipeline: documented and scripted where practical (scale/transforms, materials,
   optimisation, GLB export, glTF Transform, validation, import). GLB assets for kitchens,
   cabinets, counters, bathroom fixtures, beds, sofas, chairs, tables, appliances, lights, doors,
   windows, stairs, railings, HVAC, electrical and plumbing fixtures; parametric where sizes vary.
7. Lighting: hemisphere/ambient, sun with configurable direction, shadow maps, contact shadows,
   HDRI environment, tone mapping, exposure, colour space, antialiasing; settings for sun intensity
   and position, shadow quality, environment, exposure, ambient, time of day; selective post
   (AO, bloom, AA, colour); fallbacks for weak GPUs.
8. Site: ground materials (grass, gravel, soil, concrete, asphalt), terrain and slopes where
   supported, foundations, piers, slabs, driveways, patios, decks, walkways, fences, trees, shrubs,
   landscaping, exterior lights; a site catalog; site visuals never change elevations, foundations
   or engineering unless they are design-model elements.
9. Interiors: walls, ceilings, floors, trim, baseboards, doors, windows, cabinets, counters,
   fixtures, furniture, appliances, lighting; room-specific wall/floor/ceiling/trim/lighting
   materials; furniture placed, moved, rotated, removed, snapped to walls and floors.
10. Rendering modes without reload: Design (fast, gizmos, no post), Realistic (detail, PBR,
    shadows, glass, interiors), Presentation (best shadows and environment, landscaping, no
    gizmos, cinematic cameras, high-resolution screenshots); presentation never edits the design.
11. Cameras: orbit, pan, zoom, fit project, fit selection, top, front, side, perspective,
    orthographic, walkthrough with collisions and doors, smooth transitions, good defaults and
    framing of all levels; keep section, level isolation and selection.
12. Performance: instancing, merging, sharing, frustum culling, LOD, lazy assets, compressed
    textures, correct disposal, incremental sync; quality Low/Medium/High/Ultra (rendering only).
    Measure 2, 10, 50, 100, 250, 500 containers: FPS, draw calls, triangles, geometries, texture
    memory, sync time, load time; baseline first; never claim an unmeasured target.
13. Materials and assets UI: browse, preview, search, filter, apply to objects and rooms, import,
    preview and place GLB, delete or replace, manage custom assets; thumbnails; simple.
14. Construction integrity: the design model stays authoritative (dimensions, specs, openings,
    walls, heights, positions, levels, screening, takeoff, collision, warnings); visual details
    never inflate quantities; illustrative geometry is not engineering data; licensed-engineer
    warnings stay.
15. Tests (Vitest, Playwright): container sizes, corrugation, normals, UVs, materials, GLB, missing
    assets, openings, joins, levels, material assignment, selection, drag, rotate, snap, undo,
    autosave, sync, walk collision, sections, isolation, GPU disposal. Run lint, typecheck, test,
    build:web, e2e, perf, audit; never weaken tests.
16. Visual acceptance: a container that looks like one; real corrugation geometry; recognisable
    castings and rails; framed, deep doors and windows; realistic interiors; instant material
    changes; better lighting and shadows; better site; clean presentation; walkthrough and editing
    intact; takeoff unchanged by rendering; large projects usable; offline. Before/after
    screenshots of the same sample (exterior, container close-up, corrugation, door and window,
    interior walk, kitchen, bathroom, full property, presentation, 2D/3D split), from the app.
17. Documentation and licences: README, ARCHITECTURE, CHANGELOG, THIRD-PARTY, notices, ADRs, asset
    library docs (rendering, geometry, materials, GLB pipeline, attribution, performance,
    hardware, quality); keep the Oasis attribution and MIT terms; check every licence.
18. Order: 1 foundation (inspection, baseline, branch, architecture, corrugation); 2 container
    detail; 3 materials and assets; 4 lighting; 5 interiors and furniture; 6 site; 7 presentation
    and cameras; 8 optimisation, validation, CI, screenshots, deployment to the development server.
19. Deliverables: summary, files, dependencies and licences, asset sources, before/after
    screenshots, tests, performance, limitations, branch and commits, deployment status. Deploy to
    the development environment only after validation; never overwrite production or `main`.
