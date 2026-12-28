# Drawing space and automatic sheet layout: the owner's directive of 2026-12-28

The owner's words, unchanged. Progress: [SHEET-LAYOUT-CHECKLIST.md](../SHEET-LAYOUT-CHECKLIST.md).

```text
ADDITIONAL CRITICAL REQUIREMENT — DRAWING SPACE UTILIZATION
AND AUTOMATIC SHEET LAYOUT OPTIMIZATION

Review Contain3r v1.0.0 Build 91, revision 3 PDF export.

The latest 119-page export demonstrates serious drawing
scaling and sheet utilization problems.

Apply these corrections globally to ALL designs, wizard
templates, custom designs, drawing disciplines and exports.

1. FIX THE ENLARGEMENT SCALING BUG

Full floor plans currently use 3/8" = 1'-0".
Enlarged plans currently use 1/4" = 1'-0".

This makes the enlarged drawings SMALLER.

Enforce:
- Enlarged drawings must always have a larger physical
  drawing scale than their parent drawings.
- Target at least 1.5x enlargement, preferably 2x.
- Select the largest appropriate standard scale that fits.
- Automatically subdivide further when necessary.
- Never generate a redundant enlargement.
- Verify actual rendered dimensions against stated scale.

2. IMPLEMENT CONTENT-AWARE DRAWING BOUNDS

Calculate bounds from the actual visible drawing content.

Exclude irrelevant:
- Empty courtyard areas
- Unoccupied portions of other floors
- Invisible geometry
- Off-sheet objects
- Empty model extents
- Unnecessary reference geometry

Retain relevant context, dimensions, match lines,
annotations and orientation references.

For disconnected upper-floor wings, generate independent
enlargements using each wing's actual occupied bounds.

Include a small key plan showing the enlarged location.

3. AUTOMATIC SHEET OPTIMIZATION

Evaluate:
- Portrait and landscape orientations
- Available paper sizes
- Standard architectural scales
- Single and multiple viewport arrangements
- Available printable drawing area
- Annotation and dimension requirements

Select the arrangement maximizing readability and
effective sheet utilization.

Target 75-90% utilization of available drawing width
or height, accounting for drawing aspect ratio.

Flag excessive whitespace for automatic reflow.

Never stretch geometry or distort scale.

4. INTELLIGENT DETAIL PACKING

Implement dynamic rectangle packing for:
- Interior wall framing
- Container elevations
- Opening details
- Structural details
- Sections
- Connection details
- Equipment details
- Schedules
- 3D renderings

Eliminate orphan detail sheets.

Page 63 currently contains one tiny wall framing detail
on an otherwise empty sheet.

Rebalance preceding sheets to accommodate remaining
details whenever practical.

Preserve consistent scales across comparable details.

5. IMPROVE 3D RENDERING LAYOUT

- Automatically frame the actual building geometry.
- Crop unnecessary background.
- Maximize rendering size.
- Optimize camera position.
- Use larger hero renderings.
- Group related views efficiently.
- Avoid isolated small renderings on nearly empty pages.
- Preserve image resolution for printing.

6. REDUCE UNNECESSARY PAGE COUNT

Implement dynamic pagination and content consolidation.

Avoid:
- Redundant drawing sheets
- Nearly empty continuation pages
- Duplicate explanatory material
- Unnecessary page breaks
- Repeated oversized headers
- Excessive unused margins

Preserve all unique technical information, warnings,
engineering requirements and schedules.

7. AUTOMATED PDF QUALITY CONTROL

After generating every PDF, calculate and validate:
- Drawing bounding boxes
- Printable viewport utilization
- Physical drawing scale accuracy
- Enlargement ratio
- Whitespace percentage
- Annotation collisions
- Clipped content
- Minimum readable text sizes
- Orphan details
- Redundant sheets
- Missing geometry
- Incorrect sheet references

Automatically reflow failed sheets and regenerate.

8. REGRESSION TESTING

Use the ten-container, two-storey courtyard home as
a mandatory regression fixture.

Specifically test the equivalent of existing pages:
31-32, 35-36, 63, 66-70, 78-82 and 90-94.

Render and visually inspect every generated PDF page.

Produce before/after metrics for:
- Page count
- Drawing scale
- Sheet utilization
- Redundant sheets eliminated
- Readability
- Clipping and collision errors

Test every wizard template and representative custom
designs, including disconnected buildings, courtyards,
multi-storey buildings and irregular footprints.

Do not hardcode fixes to this particular design.

Implement, test, fix failures and verify the final
rendered PDF output.
```
