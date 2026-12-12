# ADR 0008 — Design file v4: millimetres, ISO 668 sizes, centre positions, quarter turns

- Status: Accepted (Phase 2, 2026-12-12)
- Context: The legacy model stores feet, places containers by their top-left corner and uses
  nominal lengths (a 20' box is 20 ft long). Real ISO 668 boxes are 19'-10½" (6,058 mm), so
  legacy rows of 20' boxes are 1½" too long per box. Large homes need exact dimensions.
- Decision:
  - **Units and lengths.** v4 (`contain3r/design`, `schemaVersion` 4) stores integer-friendly millimetres.
    Display is feet-inches to 1/16" or metric, chosen per design.
  - **Container sizes.** External sizes come from ISO 668 (10/20/40/45 ft, standard 8'-6" and
    high cube 9'-6", width 8'-0"). The 10' and 45' high-cube and non-ISO heights are marked `market`.
    Interior sizes are labelled "typical, unverified". Custom sizes are allowed within limits.
  - **Positions.** Containers, furniture, outdoor items and free openings are stored by centre.
    Rotations are quarter turns only (0/90/180/270), clockwise with +y down. Hosted openings
    store `hostId`, side (N/E/S/W) and the offset of their centre from the side's start corner.
  - **Entities.** Entities live in one id-keyed map with `levelId`. Levels are ordered bottom to top,
    and elevations are derived from the tallest box on the level below (never stored). Combined
    containers are explicit `join` entities with status `preliminary-engineering` until an engineer
    specifies the opening.
  - **Legacy import.** Classic v2/v3 files import automatically. Centres are preserved, so a
    row of legacy 20' boxes shows the real 1½" gaps; the import notes say so. Opening
    offsets scale proportionally.
  - **Validation.** `validateDesign` never throws. It drops invalid entities with a reported
    reason and repairs what it can (clamps, snaps rotations, adds a missing level).
- Consequences: exact accuracy (10 × 20' = 60,580 mm = 198'-9 1/16", tested). The classic studio
  keeps its own v3 format. A v4 → legacy export is not provided.
