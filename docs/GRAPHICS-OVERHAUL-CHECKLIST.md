# Graphics overhaul and visual redesign checklist

Progress on [requirements/VISUAL-REDESIGN-DIRECTIVE-2026-12-26.md](requirements/VISUAL-REDESIGN-DIRECTIVE-2026-12-26.md)
(sections 0-28, phases below) and [requirements/GRAPHICS-OVERHAUL-DIRECTIVE-2026-12-26.md](requirements/GRAPHICS-OVERHAUL-DIRECTIVE-2026-12-26.md)
(17 sections, mostly the same ground). `[x]` built and tested, `[~]` partly or not yet verified, `[ ]` open.

**The reference screenshot (1752 x 898) has not been received.** Everything is built to the numbers
written in the directive. No comparison with the reference has been made and no visual match is
claimed. It belongs at `docs/requirements/reference-mockup.png`.

## Phase 1: inspection and baselines
- [x] Renderer, shell and settings inspected; pictures of build 70 taken before any change.
- [ ] Reference saved and measured (waiting for the file).

## Phase 2: design system and shell
- [~] Palette, type sizes, 56/38 px bars, 287/352 px columns, 1113 x 804 viewport (measured in the browser at 1752 x 898).
- [~] Top bar, Render button, Settings/Help/User; panels resize and fold.
- [~] Library: category grid, two-column cards, pictures drawn from the real geometry
  (`scripts/thumbnails.mjs`, freshness test), search, favourites, recently placed. Open: filters.
- [~] Floating toolbar, Lighting and Quality sections in the inspector, status bar with offline state.
- [ ] Interface checked at 1366 x 768 to 3840 x 2160 and at 100-200 % browser scaling.

## Phase 3: rendering pipeline
- [~] Tone mapping, sky turned to the sun, haze, light presets, sun by time or by hand.
- [~] Indoor light: a precomputed grid per level (an approximation, not ray-traced global illumination; the control says so).
- [~] Ambient occlusion at High and Ultra; still-picture refinement by accumulated samples.
- [~] Lower effects while the camera moves, only where frames come slowly (`render3d/src/motion.ts`): no ambient occlusion and
  shadows kept from the last full frame, then 70 % of the pixels along each edge; all of it is back 160 ms after the last movement and in every
  picture taken. Open: how much it gains on a real graphics card is not measured.
- [x] Sun from place, date and clock (`render3d/src/solar.ts`), with sunrise and sunset; north can be taken from the building site.

## Phase 4: materials, containers, glass, doors, interiors
- [~] Architectural Graphite and 13 more exterior looks, on one or all containers; posts and rails take the paint;
  tone curve no longer turns dark greys navy. Open: more materials; door and window detail pass.

## Phase 5: furniture, landscaping, environment
- [~] Leaf-card trees, shrubs, hedges, grass; surroundings (drawn only, never in quantities).
- [ ] Remaining environments; furniture still drawn as plain shapes (devices, some appliances).

## Phase 6: camera, dollhouse, walkthrough
- [~] Dollhouse camera. [ ] Section caps; reference camera; exposure adaptation while walking.

## Phase 7: quality and Render workspace
- [~] Render workspace: views, sizes to 7680 x 4320, PNG/JPEG/WebP, tiled, progress, time left, cancel,
  batch, clear background, a view per room. Not measured on a real graphics card.
- [ ] Pictures placed in PDF packages.

## Phase 8: 2D, split view, PDF graphics
- [ ] Plan styles and sheet graphics (with the blueprint directive).

## Phase 9: performance and responsive
- [ ] Benchmarks against build 70; memory after repeated open/close; performance overlay.

## Phase 10: tests, comparisons, delivery
- [~] E-shaped three-bedroom sample. Open: visual regression at 1752 x 898.
- [ ] Asset licence manifest covers every file, with hash and date.
- [ ] The 22 deliverables of section 28.
