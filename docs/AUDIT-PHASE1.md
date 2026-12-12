# Contain3r — Phase 1 Source Audit

Audit date: 2026-12-12 · Audited commit: `fdb21fb` (branch `main`) · Auditor: Claude Code

This report covers every file in the repository, the vendored libraries, all
calculations and every user-facing feature of the inherited **Oasis Container
Home Studio** application. I tested features by driving the real `index.html` in
headless Chromium (WebGL through SwiftShader), not only by reading the code.
`tests/audit/audit.js` reproduces every test result; the raw output is in
`docs/audit/phase1-results.json` and `docs/audit/phase1-scale.json`.

---

## 1. Repository inventory

| File | Size | Purpose | Notes |
|---|---|---|---|
| `index.html` | 98 KB, 2,193 lines | The whole application: CSS (≈200 lines), markup (≈165 lines), JavaScript (≈1,810 lines) | Single classic `<script>`, global mutable state, no modules |
| `vendor/three.min.js` | 603 KB | Three.js **r128** (2021), MIT | Global `THREE` build; this build was removed upstream in r160, so upgrading requires ES modules |
| `vendor/jspdf.umd.min.js` | 364 KB | jsPDF 2.5.1, MIT | Used for PDF export |
| `vendor/html2canvas.min.js` | 199 KB | html2canvas 1.4.1, MIT | **Loaded but never used** (dead weight) |
| `README.md` | 5 KB | Feature description | Says "Unlicensed", which contradicts `LICENSE` (MIT) |
| `container_home_layout_tool.md` | 3.5 KB | README of the *original* 2025 tool (Interact.js version) | Historical; describes a file that no longer exists |
| `LICENSE` | MIT, © 2025 Oasis Engineering | Must be preserved | |
| `CLAUDE.md` | Project rules | | |

There are no tests, no build system, no package manifest, no backend, no CI and
no type checking.

---

## 2. Existing feature inventory, with tested status

**Result key:** ✅ works as described · ⚠️ works, with defects · ❌ broken or missing

| Area | Feature | Status | Evidence / note |
|---|---|---|---|
| Load | App loads over HTTP, no console errors | ✅ | `load.http` |
| Load | "Just open index.html" (file://), as README states | ❌ | `load.file-protocol`: commit `fdb21fb` vendored libraries with **absolute** paths (`/vendor/...`), so `THREE` is undefined under file:// and the 3D view, PDF export and similar features fail |
| Load | Fully offline / self-hosted | ⚠️ | Google Fonts is still loaded from the CDN (line 7); text falls back to system fonts offline and visitor IPs leak to Google |
| Catalog | 20' / 40' standard and high-cube containers | ⚠️ | Only 4 hardcoded types; no 10' or 45'; no custom sizes; lengths are nominal (20' container modelled as 20.0 ft; the ISO 668 external length is 19'-10½") |
| 2D | Drag container from palette onto canvas | ✅ | `ui.palette-drop-container` |
| 2D | Select, move, 0.5 ft snap | ✅ | Snap is 0.5 ft; the palette tip incorrectly says 1 ft |
| 2D | Rotate (R), duplicate (D), delete, undo/redo | ✅ | `ui.keyboard-edit-undo` |
| 2D | Door/window auto-attach to nearest container wall | ✅ | `ui.door-attaches-to-wall` |
| 2D | Opening position validation | ❌ | `bug.opening-off-wall-accepted`: a window at 30 ft on an 8 ft end wall is accepted, drawn off the wall, and still counted and priced |
| 2D | Pan (Space+drag), wheel zoom, fit | ⚠️ | Panning needs a keyboard (no touch pan or pinch). Clicking exactly on a grid line does not deselect. Minimum zoom is 3 px/ft (≈533 ft visible) |
| 2D | Interior walls (2 types) | ⚠️ | Free-floating line segments; no joins, no rooms, fixed 8.5 ft height in 3D even inside 9.5 ft high-cubes |
| 2D | Furniture (34 pieces, not 40 as README says) | ✅ | Rendered as boxes only |
| 2D | Deck / patio / stairs / flat and pitched roof | ⚠️ | See 3D mismatches below |
| 2D | Collision / overlap detection | ❌ | `bug.overlap-not-detected`: two containers in the same spot report 640 sq ft |
| 2D | Container-to-container snapping or alignment | ❌ | None; adjacency exists only through manual grid placement |
| Floors | Add, rename and delete floors; stacked 3D elevation | ⚠️ | `bug.floor-elevation-stale`: elevations are recomputed only when a floor is added or deleted. Changing ground containers from high-cube to standard leaves floor 2 floating 1 ft above them. Lower floors are not shown while editing an upper floor |
| 3D | Orbit/pan/zoom view, shadows | ⚠️ | View-only; you cannot select or edit in 3D. It is called "Walk-Around" but has no walk mode |
| 3D | Openings cut into container walls | ✅ | Headers and sills generated (`docs/audit/default-3d.png`) |
| 3D | Matches 2D model | ❌ | `bug.stairs-2d-3d-mismatch`: resized stairs stay 4×8 in 3D. `bug.roof-rotation-ignored-3d`: rotated roofs are not rotated in 3D. Free (unattached) openings never render. Roofs sit at a fixed 11 ft or 9.5 ft regardless of container height |
| 3D | Large layouts | ❌ | The fitted camera exceeds the 1,000 ft far plane at ~250 containers (1,005 ft); at 500 containers **nothing renders** (0 draw calls). Shadows are limited to a fixed ±80 ft box; the ground plane is 400 ft |
| Cost | Live cost estimate | ⚠️ | Arithmetic is correct (`calc.default-total`: $63,840 matches a hand calculation), but **every price is a hardcoded, unsourced number** (§4) |
| Totals | Square footage | ⚠️ | Nominal exterior footprint (160/320 sf per container), not net interior area; overlaps are double-counted |
| Persistence | Autosave to localStorage | ⚠️ | `bug.prop-edit-not-autosaved`: edits typed in the property panel are neither autosaved nor undoable until another action. A single design slot only |
| Persistence | Save / load JSON | ⚠️ | Works, but there is no schema validation, `version` is written but never read, there are no migrations, and **loading enables XSS** (§5) |
| Persistence | Robustness | ❌ | `bug.unknown-type-autosave-bricks-app`: one unknown item type in autosave throws during init, and the app is unusable until the user manually clears localStorage |
| History | 50-step undo | ⚠️ | `bug.select-click-pollutes-history`: a plain click with no movement pushes a history entry and an autosave |
| Export | PNG (2D or 3D) | ✅ | `export.png` |
| Export | 3-page PDF | ⚠️ | Generates 3 pages, but: **20 MB** for the demo design (uncompressed 2× PNGs); exports only the current floor; the BOM page lists containers and openings but prints a total that also includes walls, outdoor items and the finish allowance, so the lines don't add up; `bug.pdf-export-changes-user-zoom`: it discards the user's zoom and pan |
| UX | Help modal, toasts, keyboard shortcuts | ✅ | Ctrl+R / Ctrl+D also trigger rotate / duplicate along with the browser action |
| UX | Responsive / mobile | ❌ | `ui.mobile-layout`: at 390 px wide the canvas is **0 px wide** (`docs/audit/mobile-390px.png`). Fixed 240/260 px side panels, no media queries |
| UX | Light theme | ❌ | Dark only (the PDF uses a light SVG theme) |
| UX | Accessibility | ❌ | No ARIA roles, no keyboard selection of canvas items, toolbar icons are emoji (render as empty boxes without an emoji font) |
| Branding | Oasis Engineering CTA cards and PDF branding | n/a | Product branding is not required by MIT; the copyright notice is (§8) |

**Harness summary:** 7 pass, 14 fail, 9 informational.

---

## 3. Calculations audited

| Calculation | Location | Formula | Verdict |
|---|---|---|---|
| Container area | `CONTAINERS[*].sqft` L388-391 | Constant 160 / 320 | Nominal exterior, not net. No overlap handling |
| Wall length | L1208, L1358 | `hypot(x2-x1, y2-y1)` | Correct |
| Wall cost | L1359 | `len × costPerFt` | Correct arithmetic; unsourced rate |
| Deck / patio / roof cost | L1364 | `w × l × costPerSqft` | Roof uses plan area (no pitch factor, no overhang) |
| Finish allowance | L1369 | `sqft × 80` | Unsourced; applied to gross nominal area |
| Floor elevation | L2147-2154 | Cumulative max container height per floor; 9.5 ft default for empty floors | Stale after edits (see above); ignores floor/roof assembly thickness |
| Container corners / rotation | L786-796 | Standard 2D rotation about centre | Correct; 2D and 3D rotation conventions verified consistent (SVG clockwise ↔ Three.js `-θ`) |
| Point-to-segment distance | L777-784 | Clamped projection | Correct (divides by zero for zero-length segments, which can't occur for containers) |
| 3D wall segmentation around openings | L1709-1751 | Cursor sweep along the side | Correct for non-overlapping openings; overlapping or out-of-range openings produce overlapping or negative geometry |
| Unit display | `ftStr` L496 | ft + rounded inches | `11.99 ft` renders as `11'-12"` (rounding not carried) |

There are **no** calculations for structure, foundations, insulation, drywall,
MEP, HVAC, code checks, or quantities of any material other than the item counts
above.

---

## 4. Hardcoded assumptions and prices

Every price is a literal number in the source, with no supplier, date,
location or unit basis. Under the project rule *"Never invent material
prices"* these must not be presented as estimates.

| Item | Value | Line |
|---|---|---|
| 20' std / 20' HC / 40' std / 40' HC container | $3,500 / $4,200 / $5,500 / $6,500 | 388-391 |
| Door / double / sliding | $800 / $1,600 / $1,900 | 395-397 |
| Window / large / picture | $500 / $900 / $1,800 | 398-400 |
| Interior wall / partition | $55 / $35 per lf | 404-405 |
| Deck / patio | $35 / $18 per sf | 450-451 |
| Stairs | $1,200 each | 452 |
| Flat / pitched roof | $12 / $18 per sf | 453-454 |
| Interior finish allowance | $80 per sf | 1369 |

Other hardcoded assumptions:

- Container dimensions are nominal, with heights of 8.5 and 9.5 ft and no interior dimensions.
- Opening sizes are fixed by catalog entry: door 3'×6'-8" (as 6.8 ft, which is actually 6'-9.6"), window sill 3 ft, and so on.
- Interior walls are 8.5 ft high in 3D.
- Roof elevations are fixed at 11 ft (flat) and 9.5 ft (pitch base), with a 4 ft pitched-roof rise.
- Stairs are 9 steps over 8 ft high and 8 ft long. That is a 10.7" riser and 10.7" tread; the riser is far above typical residential maximums (see BUILDING-CODES.md).
- The snap grid is 0.5 ft.
- History is limited to 50 steps.
- Zoom ranges from 3 to 50 px/ft.
- In 3D, shadows cover ±80 ft, the ground plane is 400 ft, the camera far plane is 1,000 ft and the orbit radius is at most 400 ft.

---

## 5. Security findings

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| S-1 | **High** (once projects are shared) | **DOM XSS from a design file.** `renderProps()` interpolates `it.widthFt` and `it.lengthFt` into `innerHTML` (L1261-1262). A crafted `.json` runs script when the item is selected. | `sec.xss-via-loaded-json` executed the payload |
| S-2 | Medium | No schema validation on load or autosave; unknown types throw and **brick the app** (permanent DoS until the user clears localStorage) | `bug.unknown-type-autosave-bricks-app` |
| S-3 | Low | Third-party request to Google Fonts on every load (privacy; breaks offline use) | L7 |
| S-4 | Low | No Content-Security-Policy; inline scripts and styles prevent a strict CSP | — |
| S-5 | Info | One `target="_blank"` link without `rel="noopener"` (L337). Modern browsers imply `noopener` | — |
| S-6 | Info | Vendored libraries are old (three r128, jsPDF 2.5.1, html2canvas 1.4.1). No known exploitable path in this usage, but they must be tracked | — |

There is no authentication, server or secret handling yet, so there are no
findings in those areas.

---

## 6. Performance (measured, headless Chromium + SwiftShader, 6 vCPU)

Each container in these runs has one window and one door.

| Containers | Full 2D re-render | SVG nodes | Drag frame | `update3D()` | 3D meshes | 3D draw calls |
|---|---|---|---|---|---|---|
| 10 | 9.9 ms | 857 | 9 ms | 5 ms | 131 | 132 |
| 50 | 31 ms | 2,493 | 31 ms (≈32 fps) | 22 ms | 651 | 652 |
| 100 | 46 ms | 4,039 | 46 ms (≈22 fps) | 44 ms | 1,301 | 1,302 |
| 250 | 105 ms | 8,551 | 106 ms (≈9 fps) | 144 ms | 3,251 | 1,591 (partly clipped) |
| 500 | 210 ms | 15,905 | 214 ms (≈5 fps) | 330 ms | 6,501 | **0 (blank)** |

Root causes:

1. Every pointer-move during a drag rebuilds the entire SVG, including the grid.
2. `update3D()` destroys and rebuilds every mesh and material on any change, including a selection change. It **never disposes GPU resources**: `perf.3d-geometry-leak` measured 37 → 1,787 GPU geometries after 50 edits on the 2-item demo.
3. There is no instancing: about 13 meshes and draw calls per container.
4. The grid line count grows with pan distance (`perf.grid-lines-grow-with-pan`: 150 → 2,187 lines). The bounds formula adds `|pan|` twice.
5. `getContainerOpeningsOnSide` scans all floors and all items for every side of every container, which is O(N²).
6. Undo stores full JSON snapshots. This is fine at this scale (≈3 MB at 500 containers) but does not scale to large projects with MEP data.

Interactive editing is acceptable only up to about **30–40 containers**. The
target of 100+ containers needs a new rendering architecture, not tuning.

---

## 7. Data model limits that block the Contain3r requirements

These limits require architectural change, not patches:

- **Container geometry is a type key**, not data. Supporting custom dimensions, 10' and 45' boxes, ISO-accurate sizes, door ends, corner castings and corrugation profiles needs a parametric container model.
- **No wall-removal or combine operation** between adjacent containers. That operation defines multi-container homes and drives the structural reinforcement takeoff.
- **No rooms or spaces.** Room area, use, egress, HVAC loads, receptacle spacing and finishes all need rooms.
- **No structural relationships.** Stacking is implied only by floor elevation. There is no "container A bears on container B", no cantilever or offset, and no connection points.
- **No site.** There is no parcel, setbacks, true north (the compass is decorative), elevation or flood data.
- **No MEP or HVAC objects.** The HVAC and water heater entries are furniture boxes.
- **Units** are floating-point feet with a 0.5 ft snap, so there is no millimetre or ⅛" precision.
- **Global mutable state with no change events.** Estimating can only recompute by full scans; incremental takeoffs and validation need a change stream.
- **Single-document localStorage persistence.** There are no projects, versions, sharing, files or server.

## 8. Licensing and attribution

- `LICENSE` is MIT, © 2025 Oasis Engineering. The notice must stay in all copies and substantial portions.
- `README.md` says "Unlicensed. For custom licensing, contact Oasis Engineering." This contradicts `LICENSE`. The LICENSE file was committed later and is the operative grant, but the README should be corrected to avoid confusion.
- The vendored libraries are all MIT, and their headers are intact.
- Oasis branding and CTA links are *product* choices, not license obligations. Rebranding to Contain3r while keeping an attribution line ("Based on Oasis Container Home Studio, © 2025 Oasis Engineering, MIT License") satisfies the license. This needs an owner decision; see ROADMAP Phase 1.

## 9. Browser compatibility

- The code requires ES2020 (`??`), Pointer Events, WebGL 1 and `setPointerCapture`. It works in current Chrome, Edge, Firefox and Safari. Pre-2020 browsers fail at parse time (a blank page).
- Touch support is partial: dragging from the palette works, but there is no 2D pan or pinch zoom.
- The layout does not work below about 900 px wide.
- 3D falls back to an error message only if `THREE` failed to load. A missing WebGL context throws instead.

## 10. External dependencies

At runtime there is Google Fonts and links to oasisengineering.com, and nothing
else. There is no backend and no external API.
