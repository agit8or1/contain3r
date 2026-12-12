# ADR 0015 — Vector plan sheets at standard scales (SVG and PDF)

- Status: Accepted (Phase 3, 2026-12-12).
- Context: The Phase 2 PDF embedded raster plan images marked "not to scale". Professional use
  needs measurable drawings.
- Decision:
  - `packages/render2d/src/drawing.ts` builds a sheet as a display list in paper millimetres
    (lines, polygons, text) with no DOM. `sheetToSvg` serialises it (deterministic, escaped), and
    the app's `drawSheet` draws the same list into jsPDF as vector paths.
  - Sheets: ANSI B (imperial) or A3 (metric), landscape. The scale is the largest standard
    architectural (1/2"…1/64" = 1'-0") or metric (1:20…1:2000) scale that fits **all** levels.
    Every level's sheet therefore shares one scale and position and the sheets overlay.
  - Content: container outer and typical inner faces, interior walls (filled), wall removals
    (dashed, preliminary), openings with swings, stairs with risers and an UP arrow, decks and
    roofs, furniture, room labels (net area, size), chained and overall dimension strings, a
    north arrow, a scale bar, and a title block with scale, sheet size, units, date, sheet
    number, the planning notice and the Oasis attribution.
  - The PDF page size is the sheet's paper size. Printed at 100 %, a 40' container measures
    exactly 254 mm at 1/4" = 1'-0" (unit test).
- Consequences: the drawings are planning drawings, labelled PRELIMINARY. They are not
  construction documents. No DXF/DWG yet. Elevations and sections remain Phase 7+ work.
