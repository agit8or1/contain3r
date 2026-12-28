# Whole-house validation, layout and plans: the owner's directive of 2026-12-27 (32 sections)

The owner's words, unchanged. Progress: [WHOLE-HOUSE-CHECKLIST.md](../WHOLE-HOUSE-CHECKLIST.md).

```text
Continue development of Contain3r. I have tested the existing Auto Correct
feature using the Courtyard home (six 40-foot high cube containers), exported
revision R2, 84 pages, dated December 27, 2026.

Auto Correct applied seven corrections, but the resulting design still
contains significant architectural, logical, validation, engineering
coordination and PDF presentation problems.

Implement the following improvements throughout the entire application.
Do not limit these fixes to the courtyard template. Fix the underlying
engines, shared geometry, validation, wizard generation, Auto Correct,
3D rendering, estimating and PDF generation.

Do not remove existing working features or simply suppress warnings.
Inspect the existing implementation before making changes.

============================================================
1. REPLACE OBJECT-ONLY AUTO CORRECT WITH WHOLE-HOUSE VALIDATION
============================================================

Auto Correct currently appears to solve individual conflicts without
adequately evaluating the resulting house as a complete design.

Implement a design-wide correction engine.

Before applying corrections, capture the complete original design,
including geometry, rooms, fixtures, furniture, utilities, user settings,
locked objects, estimated cost and existing findings.

For each proposed correction:

- Generate multiple feasible candidate solutions.
- Evaluate every candidate against the entire design.
- Recalculate room boundaries and classifications.
- Recalculate circulation and accessibility.
- Recalculate door swings and furniture clearances.
- Recalculate plumbing, electrical and HVAC dependencies.
- Recalculate structural opening impacts.
- Recalculate affected material quantities and estimated costs.
- Reject candidates that introduce new critical problems.
- Reject candidates that silently change the requested bedroom count,
  bathroom count, floor count or container count.
- Prefer the least disruptive valid correction.
- Preserve manually locked objects and user-defined constraints.

After corrections are applied, rerun all applicable validation checks.

Continue until no further safe improvements are available, the design
converges, or a bounded iteration limit is reached.

Detect oscillating corrections, repeated states and contradictory rules.

Provide transactional rollback, undo and redo.

Separate corrections into:

1. Safe automatic adjustments.
2. Architectural changes requiring owner approval.
3. Engineering-dependent changes.
4. Unresolved issues requiring additional information.

Never automatically approve engineering-dependent work.

============================================================
2. FIX ROOM DETECTION AND CLASSIFICATION
============================================================

The R2 courtyard export incorrectly identifies a 1,179.1 sq ft primary
bedroom containing the kitchen, dining room, living room, office and
multiple sleeping areas.

Pages 66 and 67 confirm that these areas are being grouped into one
primary bedroom.

Correct the underlying room detection engine.

Maintain separate representations for:

- Physical enclosed rooms.
- Open-plan spaces.
- Functional activity zones.
- Circulation areas.
- Individual containers.
- Exterior spaces.
- Conditioned and unconditioned areas.

Room boundaries must derive from actual finished geometry, partitions,
openings and connected spaces.

Furniture must assist classification without allowing a single bed to
classify an entire connected house as a bedroom.

An open kitchen, living and dining area should be identified as a great
room or open-plan common area with individual functional zones.

A sleeping area without suitable enclosure or privacy should be
identified as an open sleeping area and flagged for review.

Support:

- Primary bedrooms.
- Secondary bedrooms.
- Guest bedrooms.
- Offices.
- Great rooms.
- Kitchens.
- Dining rooms.
- Bathrooms and half bathrooms.
- Laundry rooms.
- Mechanical rooms.
- Closets and storage.
- Hallways.
- Mudrooms.
- Exterior courtyards and decks.
- Multi-purpose rooms.
- Studio layouts.

Allow manual room naming and classification overrides.

Preserve overrides when furniture is moved.

Do not count a sleeping area as a compliant bedroom solely because it
contains a bed.

Validate that room totals reconcile with the actual finished floor area
without duplicating open-plan zones.

============================================================
3. IMPLEMENT REAL INDOOR CIRCULATION VALIDATION
============================================================

The R2 plan reports that every room is reachable while simultaneously
reporting that the primary bedroom cannot reach a toilet without going
outside.

These checks must distinguish indoor and outdoor accessibility.

Build a navigation graph using actual walkable finished floor geometry,
doors, openings, obstacles and required clearances.

Run separate checks for:

- General reachability.
- Indoor-only reachability.
- Exterior access.
- Emergency escape routes.
- Bedroom-to-bathroom access.
- Bedroom-to-kitchen access.
- Main entrance access.
- Laundry access.
- Mechanical service access.
- Stair access on multi-floor designs.

Do not allow an outdoor courtyard or deck to satisfy an indoor route
requirement unless the owner explicitly selects an exterior-connected
design.

Identify routes that require walking through another private bedroom
or bathroom.

Provide a visual overlay showing:

- Valid indoor paths.
- Blocked paths.
- Exterior-only connections.
- Narrow circulation points.
- Suggested connections.
- Door swing conflicts.

When indoor access is missing, propose feasible alternatives such as
interior doors, connecting corridors, partition changes or additional
bathroom placement.

Any proposal involving new structural steel openings must remain
pending engineering review.

============================================================
4. IMPROVE BEDROOM AND PRIVACY DESIGN
============================================================

The courtyard design contains one king bed, two queen beds and one
twin bed, but only three identified bedrooms.

Determine the intended bedroom count from wizard settings and actual
room geometry.

Detect:

- Multiple unrelated sleeping areas in a common room.
- Beds placed in open living spaces.
- Bedrooms without privacy.
- Bedrooms acting as required circulation routes.
- Missing bedroom doors.
- Beds blocking windows or doors.
- Inadequate usable access around beds.
- Missing or inadequate clothing storage.
- Furniture that cannot reasonably be accessed.
- Potential emergency escape and rescue opening issues.

Do not automatically add bedrooms or remove beds without preserving
the owner's intended household capacity.

Support guest rooms, shared bedrooms, bunk rooms and studio designs.

Propose partition walls and properly positioned doors where appropriate.

Remove inappropriate bedroom warnings about missing dining tables.

Dining furniture checks belong to dwelling-level or dining-area
validation unless a room is explicitly configured as an independent
living unit.

============================================================
5. FIX BATHROOM GENERATION AND VALIDATION
============================================================

The R2 bathroom contains a shower and toilet but no bathroom lavatory.

The code screening counts one basin, which appears to be the kitchen sink.

Correct fixture classification and room association.

A kitchen sink must never satisfy a bathroom lavatory requirement.

Create distinct fixture types for:

- Kitchen sinks.
- Bathroom lavatories.
- Utility sinks.
- Laundry sinks.
- Bar sinks.
- Toilets.
- Showers.
- Bathtubs.
- Combination tubs and showers.

Validate complete fixture groups for full bathrooms, half bathrooms,
powder rooms and accessible bathrooms.

Verify:

- Fixture placement.
- Front and side clearances.
- Door swings.
- Shower entry.
- Vanity access.
- Plumbing connections.
- Ventilation.
- Lighting.
- Electrical coordination.
- Privacy.
- Interior accessibility.

When a lavatory is missing, propose a correctly sized vanity or
wall-mounted basin with coordinated utilities.

For larger homes, offer additional bathroom recommendations based on
bedroom count, occupancy, walking distance and layout.

Make recommendations configurable.

For the six-container courtyard design, generate an alternative
with two complete bathrooms, including a primary bathroom, while
preserving the existing container count where feasible.

============================================================
6. IMPROVE STRUCTURAL AWARENESS
============================================================

The R2 report identifies approximately 99% removal of four long
container walls, near-complete end-wall removals and 19 openings
without reinforcement information.

Implement structural-impact-aware layout optimization.

Before proposing an opening or combined container arrangement:

- Calculate the amount of wall being removed.
- Calculate overlapping opening intervals correctly.
- Identify remaining continuous wall segments.
- Identify corner posts, rails, castings and other protected members.
- Identify adjacent and opposing major openings.
- Identify stacked container load-path dependencies.
- Identify assumptions and missing engineering information.

Generate alternative layouts that retain more existing steel when
they can meet the requested functional requirements.

Compare alternatives using:

- Total steel removed.
- Number of major openings.
- Length of continuous openings.
- Number of affected containers.
- Expected engineering complexity.
- Preliminary cost impact.
- Usable floor area.

Do not present retained steel percentages as proof of structural safety.

Do not invent beam sizes, reinforcement members, welds, connections,
foundation capacities or load ratings.

Maintain explicit professional engineering requirements.

Prevent unresolved structural assumptions from receiving a green
construction-ready status.

============================================================
7. FOUNDATION AND SITE COORDINATION
============================================================

The R2 design has no foundation selected but still generates a
conceptual foundation plan.

Improve the wizard to request or clearly defer:

- Foundation type.
- Site location.
- Soil information.
- Grade and elevation.
- Flood exposure.
- Wind exposure.
- Applicable environmental loads.
- Utility entry locations.
- Drainage requirements.
- Container anchorage requirements.

Support conceptual alternatives including slab, piers, crawlspace
and other supported foundation systems.

Coordinate foundation concepts with plumbing routes, utility
penetrations, finished floor elevations and container support points.

Clearly differentiate assumed geometry, owner-selected concepts,
verified inputs and professionally engineered information.

Never represent assumed foundation locations as approved construction
details.

============================================================
8. PLUMBING ROUTING AND COORDINATION
============================================================

Page 57 shows schematic plumbing crossing the courtyard.

Page 13 reports a potential drain conflict involving five containers
and their steel bottom rails.

Implement a three-dimensional utility routing model with elevations.

Differentiate:

- Interior wall routing.
- Underfloor routing.
- Below-slab routing.
- Underground exterior routing.
- Above-ceiling routing.
- Approved service chases.
- Unresolved schematic routing.

Validate routes against:

- Container rails and steel framing.
- Foundation supports.
- Finished floor elevations.
- Structural openings.
- Courtyard and deck areas.
- Other utilities.
- Maintenance access.
- Gravity drainage feasibility when elevations are known.

Do not draw a direct line through an obstacle and treat it as a
completed route.

Prefer consolidated wet walls and shorter practical plumbing runs.

Group bathrooms, kitchens, laundry and mechanical equipment where
reasonable.

Identify unresolved drain elevations, venting, cleanouts, slopes,
penetrations and service connections.

Show unknown routing as dashed or otherwise clearly differentiated.

Update plumbing schedules, risers, material quantities and estimates
from the same underlying routing model.

============================================================
9. ELECTRICAL AND EQUIPMENT COORDINATION
============================================================

Page 7 reports that appliances have their electrical connections.

Page 55 explicitly states that the tankless water heater has no circuit.

Fix this contradictory validation.

Every electrical appliance must have an equipment record containing
known or unknown requirements.

Coordinate equipment with:

- Fuel or energy type.
- Voltage.
- Manufacturer requirements.
- Circuit assignment.
- Panel space.
- Electrical load calculation status.
- Disconnect requirements.
- Plumbing connections.
- Ventilation requirements.
- Service clearances.

Do not assume an electric tankless water heater has an adequate
electrical supply.

If product specifications are unknown, mark the electrical dependency
as unresolved.

Do not generate an electrical pass when required equipment connections
are missing or unknown.

Ensure the cost estimate, electrical plan, plumbing schedule and
equipment schedule agree on whether the water heater is electric,
gas or undecided.

Apply the same dependency checks to HVAC equipment, dryers, ranges,
dishwashers, pumps and other connected equipment.

============================================================
10. HVAC, INSULATION AND BUILDING ENVELOPE
============================================================

The R2 export assumes insulation and ceiling thicknesses without a
selected insulation design.

Improve envelope configuration and coordination.

Support separately configurable:

- Exterior wall insulation.
- Roof insulation.
- Floor insulation.
- Interior finishes.
- Ceiling finish.
- Service cavities.
- Thermal bridge treatment.
- Air sealing.
- Moisture management.
- Exterior cladding.

Recalculate finished dimensions, usable floor area, ceiling height
and furniture clearances whenever these settings change.

Never silently preserve previous finished dimensions after insulation
thickness changes.

Coordinate HVAC placement with doors, windows, furniture, condensate,
outdoor units and service access.

Keep professional load calculations explicitly unresolved until
appropriate inputs and calculations are supplied.

============================================================
11. FIX AUTO CORRECT HISTORY AND REPORTING
============================================================

The R2 correction history records a missing water heater as corrected
by "Lay out heating, cooling and exhaust air."

This is misleading.

Every correction must record:

- Unique finding ID.
- Original problem.
- Original object IDs.
- Exact action performed.
- Before measurements and coordinates.
- After measurements and coordinates.
- Related objects changed.
- Cost difference.
- Validation results.
- Remaining dependencies.
- Undo information.

Distinguish between:

- Fully resolved.
- Partially resolved.
- Pending equipment selection.
- Pending owner decision.
- Pending professional review.
- Unable to resolve.

Do not mark a problem fully resolved just because an object was added.

Verify its required dependencies and associated findings.

============================================================
12. IMPROVE FLOOR PLAN AND BLUEPRINT PRESENTATION
============================================================

The current R2 architectural, electrical and plumbing plans use a
small central portion of landscape sheets, leaving large blank areas.

Implement intelligent sheet composition.

Automatically choose portrait or landscape orientation based on
drawing geometry.

Support:

- Letter.
- Legal.
- 11x17.
- ARCH C.
- ARCH D.
- ARCH E.
- A4.
- A3.
- Other existing supported sheet sizes.

Choose the largest appropriate standard architectural scale that
fits the available printable drawing area including annotations.

Preserve accurate printed scale.

Do not stretch drawings or silently change scale.

When a complete plan cannot remain legible, create an overall plan
and enlarged detail sheets with match lines and references.

Improve:

- Dimension spacing.
- Dimension hierarchy.
- Text readability at actual print size.
- Room number placement.
- Furniture labels.
- Fixture tags.
- Door and window tags.
- Electrical symbols.
- Plumbing symbols.
- Line weights.
- Section markers.
- North arrows.
- Legends.
- Title blocks.
- Revision blocks.
- Graphic scales.

Implement collision detection between labels, dimensions, symbols,
leaders, geometry and title blocks.

Keep text and linework vector-based wherever possible.

Use separate architectural, furniture, structural, electrical,
plumbing and HVAC drawing layers.

Avoid unnecessary furniture clutter on technical drawings.

Provide enlarged bathroom, kitchen, mechanical and complicated
connection details when the main drawing is too dense.

============================================================
13. REDUCE PDF BLOAT
============================================================

The current six-container home generates 84 pages.

Improve pagination without removing useful information.

Add export profiles:

- Owner overview.
- Architectural concept.
- Contractor budgeting.
- Engineering coordination.
- Full technical package.
- Custom selection.

Combine compatible schedules and short sections when they fit
legibly on the same page.

Avoid nearly empty continuation pages.

Avoid standalone introductory pages containing minimal information.

Keep table headings with the relevant content.

Add PDF bookmarks, clickable contents, consistent sheet references
and revision identifiers.

Separate unresolved issues from general informational notes.

Include a concise executive summary showing:

- Design description.
- Container count.
- Bedroom count.
- Bathroom count.
- Finished floor area.
- Exterior area.
- Estimated cost and exclusions.
- Critical unresolved issues.
- Owner decisions required.
- Professional reviews required.
- Changes made by Auto Correct.

============================================================
14. IMPROVE ESTIMATE ACCURACY
============================================================

The R2 export estimates approximately $315,500 while major structural,
foundation and equipment requirements remain unresolved.

Identify and disclose all omitted or assumed costs.

Include appropriate configurable allowances for:

- Engineering.
- Structural reinforcement.
- Foundation.
- Delivery.
- Crane and placement.
- Site preparation.
- Utilities.
- Drainage.
- Insulation.
- Exterior finishes.
- Electrical service.
- Plumbing.
- HVAC.
- Permitting.
- Labor.
- Taxes.
- Waste.
- Contingency.

Do not double count costs already included elsewhere.

Show:

- Known estimated costs.
- Provisional allowances.
- Unpriced requirements.
- Low, expected and high estimates.
- Estimate confidence.
- Cost per finished square foot.
- Cost changes caused by proposed corrections.

Never present unpriced work as zero-cost work.

============================================================
15. ADD DESIGN HEALTH DASHBOARD
============================================================

Create a dashboard accessible from both the editor and wizard.

Show separate status indicators for:

- Geometry.
- Room classification.
- Privacy.
- Indoor circulation.
- Furniture.
- Bathroom completeness.
- Doors and windows.
- Structural coordination.
- Foundation.
- Plumbing.
- Electrical.
- HVAC.
- Building envelope.
- Cost completeness.
- Drawing quality.
- Code screening.

Use explicit statuses:

- Passed applicable automated checks.
- Warning.
- Failed.
- Missing information.
- Professional review required.
- Not applicable.

Do not combine unknown information into a passing result.

Clicking a finding should select and zoom to the relevant object
in both the 2D and 3D views.

Allow users to preview individual corrections, compare alternatives
and apply selected corrections.

Add a before-and-after comparison showing exactly what Auto Correct
will change.

============================================================
16. IMPROVE THE SIX-CONTAINER COURTYARD TEMPLATE
============================================================

Use the R2 courtyard design as a permanent regression test.

Create improved layout alternatives preserving the six 40-foot
high cube containers and courtyard concept.

Target:

- Three or four enclosed bedrooms depending on owner preference.
- Two full bathrooms.
- Private primary bedroom and bathroom.
- Dedicated laundry.
- Mechanical and utility space.
- Functional kitchen.
- Open dining and living areas.
- Indoor access to all bedrooms and bathrooms.
- Reasonable clothing and general storage.
- Practical courtyard access.
- Efficient plumbing distribution.
- Reduced unnecessary steel removal.
- Usable furniture placement.
- No dependence on crossing an uncovered courtyard for normal
  indoor circulation.

Generate multiple alternatives if these goals conflict.

Explain tradeoffs involving bedroom count, hallway width, retained
steel, bathroom locations, cost and usable floor area.

Do not silently overwrite existing saved courtyard projects.

Provide the improved template and an optional migration or redesign
preview for existing projects.

============================================================
17. AUTOMATED TESTING AND REGRESSION PREVENTION
============================================================

Implement comprehensive automated tests covering every existing
wizard template, supported container size, manual design mode,
multi-floor configuration and applicable rotation or mirrored layout.

Include tests for:

- Open-plan room classification.
- Bedroom detection.
- Bathroom fixture completeness.
- Kitchen sinks incorrectly counted as bathroom lavatories.
- Indoor versus outdoor circulation.
- Missing interior connections.
- Furniture clearances.
- Door swing interference.
- Window obstruction.
- Multiple beds in open spaces.
- Structural opening percentages.
- Overlapping steel cuts.
- Missing foundation information.
- Utility routing conflicts.
- Missing equipment circuits.
- Insulation thickness changes.
- Finished floor area reconciliation.
- Cost completeness.
- Auto Correct convergence.
- Repeated Auto Correct runs.
- Undo and redo.
- Locked objects.
- Saved project compatibility.
- PDF clipping and annotation overlap.
- Printed drawing scale.
- 2D, 3D and PDF geometry consistency.

Run Auto Correct twice on unchanged corrected designs.

The second run must not introduce additional changes unless genuinely
new information or a previously unresolved dependency is provided.

Create visual regression tests for rendered PDF pages and editor
screenshots.

Render and inspect generated PDF files. Do not rely exclusively on
successful compilation or PDF text extraction.

Verify that the room schedule, equipment schedule, cost estimate,
material takeoff, drawings and validation results all originate from
the same revision of the design.

============================================================
18. FINAL ACCEPTANCE REQUIREMENTS
============================================================

Do not consider this work complete until:

- The courtyard design no longer identifies the entire common area
  as a primary bedroom.
- Bedrooms no longer generate inappropriate dining table warnings.
- A kitchen sink cannot satisfy a bathroom lavatory requirement.
- Indoor accessibility is validated independently of outdoor access.
- Missing electrical circuits prevent an electrical pass.
- Auto Correct history accurately describes completed actions.
- Unresolved professional requirements remain clearly visible.
- The drawing area is used efficiently.
- PDF annotations are legible and do not overlap.
- Estimates disclose missing and provisional costs.
- All existing wizard templates have been regression tested.
- Existing saved designs remain compatible.
- All applicable automated tests pass.
- A newly generated courtyard PDF has been visually reviewed.

Implement the actual code changes, migrations, shared data models,
UI changes and automated tests.

Run the application, build it, test it, generate fresh PDFs, inspect
the results and fix failures.

Do not stop after producing a plan or recommendations.

Provide a final implementation report listing:

1. Problems discovered.
2. Root causes.
3. Files changed.
4. Features implemented.
5. Tests executed and actual results.
6. Before-and-after courtyard comparison.
7. Before-and-after PDF page counts.
8. Remaining limitations.
9. Items requiring professional engineering.
10. Any work that could not be completed.

Do not claim production readiness, construction readiness or code
compliance without evidence.

Continue until every implementable item is completed and verified.

============================================================
19. INTELLIGENT WHOLE-HOUSE LAYOUT OPTIMIZATION
============================================================

Add an Optimize Design feature alongside Auto Correct.

Auto Correct should resolve identifiable problems while preserving
the existing design.

Optimize Design should evaluate alternative arrangements that improve
the overall functionality of the home.

Provide selectable optimization priorities:

- Balanced.
- Lowest estimated construction cost.
- Maximum usable floor space.
- Minimum structural modifications.
- Best privacy.
- Best indoor circulation.
- Most efficient plumbing.
- Best natural lighting.
- Accessibility and aging in place.
- Minimal changes to existing design.
- Maximum storage.
- Energy efficiency.

Allow multiple priorities with adjustable weighting.

Generate up to three feasible alternative layouts when possible.

Display side-by-side comparisons showing:

- Floor plans.
- Bedroom and bathroom counts.
- Usable square footage.
- Estimated cost.
- Structural changes.
- Plumbing lengths.
- Circulation efficiency.
- Remaining problems.
- Improvements and tradeoffs.

Never overwrite the original project automatically.

============================================================
20. PRESERVE ORIGINAL DESIGN INTENT
============================================================

Store the original wizard requirements as persistent project data.

Preserve:

- Requested bedroom count.
- Requested bathroom count.
- Container quantities and sizes.
- Number of floors.
- Courtyard requirements.
- Garage requirements.
- Kitchen configuration.
- Accessibility preferences.
- Budget.
- Foundation preference.
- Architectural style.
- User-selected features.
- Locked rooms, walls, fixtures and furniture.

Distinguish mandatory requirements from preferences.

If requirements cannot be satisfied simultaneously, explain the
conflict and offer alternatives.

Never silently remove requested features to improve a validation score.

============================================================
21. ARCHITECTURAL PRACTICALITY AND LIVABILITY
============================================================

Implement additional architectural quality checks for:

- Bathroom doors opening directly into inappropriate common areas.
- Bedroom doors lacking reasonable privacy.
- Bedrooms used as hallways.
- Excessive wasted hallway space.
- Unnecessarily long walking distances.
- Dead-end or unusable spaces.
- Inaccessible corners.
- Missing clothing storage.
- Missing linen storage.
- Missing pantry or kitchen storage.
- Missing general household storage.
- Inadequate kitchen work surfaces.
- Inefficient kitchen appliance arrangements.
- Refrigerator and dishwasher door interference.
- Insufficient dining chair clearance.
- Television viewing obstructions.
- Beds that cannot reasonably be accessed or made.
- Laundry appliances without usable working space.
- Laundry rooms inaccessible from normal circulation.
- Awkward entryways.
- Missing practical locations for trash and recycling.
- Poor separation between sleeping and noisy mechanical areas.

Distinguish architectural recommendations from enforceable code
requirements.

Use configurable preferences and avoid excessive nuisance warnings.

============================================================
22. FURNITURE DELIVERY AND EQUIPMENT REPLACEMENT
============================================================

Validate whether large furniture and equipment can physically enter,
move through and be removed from the building.

Include:

- Refrigerators.
- Washers and dryers.
- Water heaters.
- Sofas.
- Mattresses.
- Beds.
- Cabinets.
- Large tables.
- HVAC equipment.

Evaluate actual clear openings, turns, corridors, stairs and available
maneuvering space.

Support assembled, disassembled and alternate orientation dimensions
when known.

Identify items requiring installation before walls are completed.

Flag equipment that cannot reasonably be serviced or replaced.

Do not claim a delivery route is verified when required dimensions
are unknown.

============================================================
23. MAINTENANCE AND SERVICE ACCESS
============================================================

Include service and maintenance clearance zones for:

- Electrical panels.
- Water heaters.
- HVAC equipment.
- Plumbing shutoffs.
- Plumbing cleanouts.
- Filters.
- Appliances.
- Mechanical equipment.
- Exterior condensers.
- Utility meters.

Use manufacturer requirements when available.

Display unresolved clearances when product specifications are missing.

Prevent Auto Correct from positioning furniture or walls inside
required service areas.

============================================================
24. NATURAL LIGHTING, VENTILATION AND ENERGY EFFICIENCY
============================================================

Implement preliminary environmental design analysis.

Include:

- Project orientation.
- Window orientation.
- Window area by room.
- Rooms without exterior windows.
- Natural ventilation potential.
- Cross-ventilation potential.
- Solar exposure.
- Shading opportunities.
- Roof overhangs.
- Courtyard shading.
- Exterior wall exposure.
- Insulation continuity.
- Thermal bridging.
- Condensation risk indicators.

Support project location and climate-specific design preferences.

Include hot and humid climate considerations for Florida projects.

Clearly distinguish preliminary screening from professional energy,
moisture and HVAC calculations.

============================================================
25. ROOF, WATERPROOFING AND DRAINAGE COORDINATION
============================================================

Expand roof and exterior envelope validation.

Check for:

- Roof drainage direction.
- Potential ponding areas.
- Roof transitions.
- Connections between adjacent containers.
- Waterproofing at removed walls.
- Flashing requirements.
- Door and window weatherproofing.
- Courtyard drainage.
- Deck drainage.
- Exterior door threshold exposure.
- Water directed toward foundations.
- Downspout locations.
- Roof penetrations.
- HVAC condensate discharge.
- Corrosion protection.
- Exposed steel cut edges.

Identify unresolved drainage and waterproofing requirements.

Do not assume a factory container roof automatically provides a
complete residential roofing solution.

============================================================
26. ACCESSIBILITY AND AGING-IN-PLACE OPTIONS
============================================================

Add optional accessibility settings to the wizard and existing projects.

Support:

- Standard residential.
- Walker-friendly.
- Wheelchair-friendly.
- Aging in place.
- Custom accessibility requirements.

Evaluate:

- Clear door openings.
- Hallway widths.
- Turning spaces.
- Bathroom maneuvering.
- Shower accessibility.
- Toilet access.
- Kitchen access.
- Entry thresholds.
- Step-free entrances.
- Bedroom circulation.
- Accessible routes to outdoor spaces.
- Future grab-bar support locations.
- Reachable controls and switches.

Use applicable verified standards where configured.

Do not claim ADA compliance solely from preliminary geometry checks.

============================================================
27. AUTO CORRECT PREVIEW AND VERSION CONTROL
============================================================

Before applying significant changes, display:

- Original layout.
- Proposed layout.
- Highlighted changes.
- Objects moved.
- Walls added or removed.
- Doors and windows relocated.
- Utility changes.
- Estimated cost difference.
- Problems resolved.
- New assumptions.
- Remaining unresolved problems.

Allow users to:

- Accept all safe corrections.
- Accept selected corrections.
- Reject individual corrections.
- Lock individual objects.
- Compare alternative solutions.
- Restore the previous design.
- Save an alternative as a separate project revision.

Automatically create a recoverable project snapshot before every
Auto Correct or Optimize Design operation.

============================================================
28. PREVENT FALSE POSITIVES AND FALSE PASSES
============================================================

Every validation rule must have:

- Unique rule ID.
- Defined applicability conditions.
- Required input data.
- Severity.
- Explanation.
- Suggested resolution.
- Automated regression tests.
- Source or justification where applicable.

A rule must not execute against an inappropriate room type.

Missing information must never automatically produce a passing result.

Distinguish:

- Confirmed problem.
- Possible problem.
- Missing information.
- Owner preference.
- Design recommendation.
- Professional review requirement.
- Verified automated pass.
- Not applicable.

Deduplicate findings that originate from the same underlying issue.

Show root causes before secondary symptoms.

Prevent contradictory results between the editor, validation dashboard,
Auto Correct, wizard and exported PDF.

============================================================
29. AUTOMATED RANDOMIZED DESIGN TESTING
============================================================

In addition to testing every existing wizard template, implement
property-based and randomized design testing.

Generate at least 1,000 reproducible valid and intentionally invalid
design variations across supported configurations.

Include:

- Different container quantities.
- Different container lengths.
- High cube and standard containers.
- Rotated containers.
- Mirrored layouts.
- Different bedroom and bathroom counts.
- Stacked containers.
- Courtyard layouts.
- L-shaped layouts.
- U-shaped layouts.
- Irregular layouts.
- Open-plan layouts.
- Custom dimensions.
- Different wall thicknesses.
- Different insulation systems.
- Different furniture arrangements.
- Missing fixtures.
- Invalid openings.
- Conflicting utilities.
- Partially completed designs.

Verify that Auto Correct:

- Does not crash.
- Does not enter infinite loops.
- Does not generate invalid geometry.
- Does not lose objects unexpectedly.
- Does not create duplicate fixtures.
- Does not change locked geometry.
- Does not silently alter mandatory requirements.
- Does not increase critical validation failures.
- Produces deterministic results with the same inputs and seed.
- Preserves save/load compatibility.
- Returns an honest unresolved result when no safe solution exists.

Save failing test seeds as permanent regression fixtures.

Use smaller representative suites for routine pull requests and
larger randomized suites for scheduled or release testing to control
GitHub Actions usage.

============================================================
30. AUTOMATIC WIZARD TEMPLATE QUALITY GATE
============================================================

Create a central registry of every wizard template and design generator.

Automatically discover newly added templates.

Every registered template must be tested through:

1. Initial generation.
2. Room detection.
3. Geometry validation.
4. Furniture validation.
5. Circulation validation.
6. Utility coordination.
7. Auto Correct.
8. Second Auto Correct stability check.
9. Save and reload.
10. 2D rendering.
11. 3D rendering.
12. PDF export.
13. Material takeoff.
14. Cost estimation.
15. Final validation.

Do not hardcode a list that silently excludes future templates.

Create a template quality report showing each template, its test
results, outstanding issues and correction effectiveness.

Prevent release of templates containing unexpected critical failures,
invalid geometry, crashes or broken exports.

Allow documented professional review requirements and incomplete
site-specific inputs without falsely reporting them as resolved.

============================================================
31. PERFORMANCE AND RELIABILITY
============================================================

Run expensive design analysis and optimization without freezing
the user interface.

Implement where appropriate:

- Background workers.
- Incremental geometry recalculation.
- Dependency-based invalidation.
- Progress indicators.
- Cancellation.
- Timeouts.
- Memory limits.
- Deterministic results.
- Safe recovery.
- Cached analysis with correct invalidation.

Test large multi-container projects and multi-floor designs.

Ensure Auto Correct cannot corrupt a project if interrupted, cancelled,
or if the browser closes during processing.

============================================================
32. FINAL RELEASE AND VERIFICATION REQUIREMENTS
============================================================

Apply sections 1 through 32 as a unified implementation request.

All improvements must work across:

- Every existing wizard template.
- Every existing example design.
- Every supported container configuration.
- Manually created designs.
- Existing saved projects.
- Imported designs.
- Modified wizard designs.
- Future templates through shared application logic.

Do not create special-case corrections exclusively for the courtyard
design.

Do not remove validation checks to achieve passing tests.

Do not fabricate successful test results, engineering calculations,
compliance information or completed functionality.

Do not substitute documentation, placeholders, disabled controls
or mock functionality for actual implementation.

Complete the work in manageable phases while preserving existing
working functionality.

Maintain a persistent implementation checklist so work can resume
after context limitations or interrupted development sessions.

Run all relevant automated tests, production builds and visual
verification.

Generate a fresh corrected courtyard design and export its PDF.

Provide a final feature-by-feature completion matrix for all
32 sections, identifying implemented, tested, partially implemented,
blocked and professionally dependent items.

Continue working until all implementable requirements have been
completed and verified.
```
