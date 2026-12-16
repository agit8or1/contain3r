# 3D engine and walkthrough directive (2026-12-16)

Received from the owner on 2026-12-16 ("CONTIN3R — FULL ARCHITECTURAL 3D ENGINE AND WALKTHROUGH
IMPLEMENTATION DIRECTIVE"). Summary of the requirements; progress is tracked in
[docs/3D-WALKTHROUGH-CHECKLIST.md](../3D-WALKTHROUGH-CHECKLIST.md).

Objective: a professional architectural application with furnished, realistic, walkable,
multi-storey container homes: design in 2D, edit in 3D, walk through, change materials and
furnishings, all on the one design model. Preserve existing functionality, files, calculations,
takeoffs, supplier integration, reports and licensing.

1. Architecture: keep the imperative three.js renderer, React UI, EditorStore, instancing and
   incremental sync; no second rendering engine or floor-plan model; branch and checkpoints.
2. Open source: evaluate openPlan3D (walkthroughMotion, walkthroughStart, savedViewCamera,
   stairOpenings, polygonCut, cutSlab), three.js Octree / Capsule / PointerLockControls (games_fps),
   navcat, three-mesh-bvh, Poly Haven and Kenney furniture assets; check licences and
   redistribution; self-hosted, offline, no paid APIs, telemetry or CDN.
3. Real container geometry: hollow interiors, corrugated steel, corner posts and castings, rails,
   end details, floor, wall and ceiling assemblies, insulation and finish thickness, clear interior
   dimensions, standard/high-cube/custom, rotated and stacked, no count limit, mm in the model and
   metres in three.js; rendering, collision and navigation from the same calculations; LOD.
4. Doors, windows and openings: real wall cutouts (openingHost/openingPlacement), all door and
   window types, frames, jambs, trim, sills, handles, glass; doors open and close; closed doors and
   windows block movement; moving or deleting an opening rebuilds the wall; joins remove the shared
   wall on both containers and connect floors; unjoined neighbours stay separate; engineering
   warnings preserved.
5. First-person walkthrough: grounded character controller (Fly kept separately): WASD/arrows,
   mouse look, pointer lock with drag fallback, touch joystick, eye height (1.6 m default), speed,
   FOV, Shift, acceleration, gravity, floor detection, capsule collision, wall sliding, stairs,
   ceilings, furniture, doors, Esc, return to exterior, reset, reduced motion; bounded substeps
   against tunnelling; simplified colliders from architectural surfaces (not whole boxes, instance
   transforms and level elevations respected); start point picked in 2D or 3D, automatic start.
6. Multi-storey and stairs: adjustable elevations and floor-to-floor heights, straight stairs,
   landings, direction, width, tread, risers, handrails, guards, floor and ceiling openings,
   headroom checks; walk up and down; active floor and mini-map follow.
7. Viewing modes: compact toolbar (orbit, interior edit, walk, fly, dollhouse, roof removed, floor
   isolation, section, wall transparency, perspective/orthographic, exploded, split 2D/3D,
   fullscreen, guided tour); visibility per roofs/ceilings/walls/floors/furniture/systems;
   preserve selection and camera; walkthrough mini-map.
8. Automatic walkthroughs: navmesh or clearance-aware pathfinding (navcat or equivalent):
   click-to-walk, room to room, named and saved viewpoints, routes and custom tours, play/pause/
   resume, speed, dwell, interruption, multi-floor; reject unreachable or partial paths; persist
   bookmarks and tours in project files.
9. Interior design and furniture: recognisable dimensioned and parametric furniture in a
   categorised library; 3D select/move/rotate/duplicate/delete/align/snap, wall/floor/ceiling
   mounting, height, product replacement, finishes; GLB/glTF import with validation, preview,
   orientation, dimension check, mounting points, scaling, product association, offline
   persistence; generic models labelled; collision and clearance warnings.
10. Materials and lighting: PBR material library (steel, drywall, paint, wood, vinyl, tile, carpet,
   concrete, brick, stone, siding, roofing, glass, stainless, granite, quartz, cabinets); daylight,
   sun direction, interior lights, day/night, warm/cool, brightness, shadows, AO, environment,
   exposure; FAST / BALANCED / PRESENTATION; materials per surface/wall/room/floor/building that
   update takeoffs; camera and visualisation never change quantities.
11. Export: PNG (1080p, 4K), exterior/interior renders, saved cameras, GLB, project report,
   printable room views; no editor controls, gizmos, highlights or collision proxies in exports.
12. Performance: keep 1,000 containers; instancing, shared geometry, caches, culling, LOD,
   incremental updates, on-demand rendering, lazy assets, disposal; file:// and CSP kept;
   separate deferred bundle; measure bundle sizes, load and walk start times, frame times, draw
   calls, geometries, memory, edit latency; keep the thresholds.
13. Testing: demonstration home (joined containers, separate unjoined box, kitchen with island,
   living, bedrooms, bathroom, interior and outdoor stairs, deck, furniture, windows, doors,
   lighting, finishes) and the 22-step user journey; unit and Playwright tests; performance at 16,
   32, 48, 100, 250, 500, 1,000 containers; build, lint, typecheck, unit, E2E, perf, notices, CI;
   screenshots and a recording.
14. Completion: README, CHANGELOG, ARCHITECTURE, HANDOFF, acceptance.json, third-party notices;
   implementation, testing and release readiness tracked separately; nothing incomplete marked
   complete; persistent checklist; final report.

First priority: a genuinely hollow, furnished, walkable container home with working doors,
collision detection, joined rooms and connected stairs.
