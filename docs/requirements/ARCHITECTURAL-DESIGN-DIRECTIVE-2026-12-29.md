CONTAIN3R — MASTER ARCHITECTURAL DESIGN INTELLIGENCE,
SPACE OPTIMIZATION, SAMPLE REDESIGN AND AUTO-CORRECT OVERHAUL

Implement all 40 sections of this specification in the existing
Contain3r repository.

This is a complete development, implementation, testing, visual
inspection and quality assurance assignment.

Do not stop after planning, analysis, recommendations, creating
documentation, adding checks or implementing a partial solution.

Inspect the existing repository and preserve work already completed.
Do not overwrite unrelated changes or interrupt active development.

Implement the underlying improvements throughout the application.

The current application can produce technically valid designs that
are architecturally inefficient, poorly furnished and unrealistic
for someone to live in.

The attached E-shaped home screenshot is one example of a systemic
problem affecting generated floor plans.

Known problems include:

- Entire containers dedicated to hallways.
- Long useless corridors.
- Large areas with no functional purpose.
- Random couches placed inside circulation areas.
- Cramped bedrooms adjacent to enormous empty spaces.
- Poor window placement relative to beds.
- Dressers and wardrobes occupying desirable window locations.
- Furniture placed without considering actual use.
- Poor kitchen and dining relationships.
- Inefficient bathroom arrangements.
- Excessive space dedicated to stair landings.
- Inefficient use of connected containers.
- Poor relationships between rooms.
- Insufficient storage.
- Furniture placement used to disguise wasted space.
- Auto-Correct resolving individual symptoms while preserving
  fundamentally inefficient floor plans.

Correct these issues system-wide.

============================================================
01. COMPLETE REPOSITORY AUDIT
============================================================

Review the current implementation before modifying it.

Inspect at minimum:

packages/model/src/v4/samples.ts
packages/model/src/v4/sample-list.ts
packages/model/src/v4/wizard.ts
packages/model/src/v4/wizard-shapes.ts
packages/model/src/v4/wizard-rooms.ts
packages/model/src/v4/wizard-buildings.ts
packages/model/src/v4/clearances.ts
packages/model/src/v4/catalog.ts

packages/geometry/src/floor-use.ts
packages/geometry/src/rooms.ts
packages/geometry/src/analysis.ts
packages/geometry/src/wallruns.ts

packages/reports/src/checks/generate.ts
packages/reports/src/checks/furnish.ts
packages/reports/src/checks/facts.ts
packages/reports/src/checks/findings.ts
packages/reports/src/checks/correct.ts
packages/reports/src/checks/correct-all.ts
packages/reports/src/checks/plan.ts

apps/web/src/ui/Wizard.tsx
apps/web/src/ui/WizardSketch.tsx
apps/web/src/editor.ts
apps/web/src/samples.ts
scripts/build-web.mjs

Trace all additional related files, including:

- Furniture definitions.
- Furniture rendering.
- Wall placement.
- Opening placement.
- Room identification.
- Floor utilization.
- Design validation.
- Structural analysis.
- Construction estimates.
- Build plans.
- Walkthrough rendering.
- Sample generation.
- Wizard generation.
- Auto-Correct.
- Exported documents.
- Tests.

Specifically investigate:

buildShape()
stretches()
hallRoom()
SampleBuilder.bedroom()
wizardDesign()
sampleDesign()
clearWindows()
clearDoorways()
clearPockets()
furnishEmptyRooms()
floorUse()
finishHome()
correctAll()

Identify all hardcoded assumptions that produce inefficient floor
plans.

Document baseline behavior and measurements before changing the
implementation.

============================================================
02. AUTOMATIC COVERAGE OF ALL DESIGNS
============================================================

Dynamically enumerate every existing:

- Hand-authored sample.
- Wizard-generated sample.
- Residential template.
- Commercial template.
- Specialty building template.
- Wizard layout family.
- Room configuration.
- Supported building type.
- Container specification.
- Multi-storey configuration.
- Furniture package.
- Auto-Correct generation path.

Inspect both DRAWN_SAMPLES and WIZARD_SAMPLES.

Use SAMPLE_DESIGNS as one authoritative source of sample coverage.

The README currently advertises 39 sample designs. Verify the actual
number in the current repository.

Do not hardcode coverage to the current sample count.

New samples and wizard templates added in the future must
automatically participate in the optimization and regression suite.

Create a coverage inventory showing every design and its status.

No existing design may be silently skipped.

============================================================
03. SHARED ARCHITECTURAL DESIGN ENGINE
============================================================

Implement a reusable architectural design and optimization engine
shared by:

- Existing sample designs.
- Newly created samples.
- All wizard layouts.
- All applicable building types.
- Auto-Correct.
- Existing project analysis.
- Future templates.

Respect existing package dependency boundaries.

Avoid circular dependencies and duplicated implementations.

The shared engine must understand:

- Finished interior dimensions.
- Actual wall thickness.
- Container boundaries.
- Shared openings.
- Room boundaries.
- Functional activity zones.
- Circulation requirements.
- Furniture dimensions.
- Furniture orientation.
- Furniture operating space.
- Door swings.
- Window operation.
- Stairs.
- Accessibility.
- Privacy.
- Construction constraints.
- Structural limitations.
- User-defined requirements.

Reuse the existing geometry and validation systems where practical.

============================================================
04. COMPLETE FLOOR AREA ACCOUNTING
============================================================

Measure actual floor utilization.

Calculate:

- Gross enclosed floor area.
- Net finished interior floor area.
- Functional living area.
- Bedroom area.
- Kitchen area.
- Bathroom area.
- Storage area.
- Utility area.
- Dedicated circulation.
- Shared circulation.
- Stair and landing area.
- Necessary operating clearances.
- Unassigned usable floor area.
- Unusable residual floor area.
- Inaccessible floor area.
- Furniture footprint.
- Outdoor areas separately.

Prevent double-counting.

Support irregular room geometry, rooms crossing multiple containers,
multiple storeys and disconnected buildings.

Keep physical area accounting separate from overlapping activity
and clearance analysis.

Validate that mutually exclusive floor area classifications reconcile
with actual finished interior area.

============================================================
05. MEASURABLE SPACE EFFICIENCY TARGETS
============================================================

Implement configurable residential planning targets.

Dedicated circulation:

Under 8%       Excellent
8–12%          Good
12–15%         Acceptable
15–20%         Needs improvement
Above 20%      Poor

Unassigned or unusable interior area:

Under 3%       Excellent
3–5%           Good
5–10%          Needs improvement
Above 10%      Poor

Evaluate circulation efficiency per floor and across the entire home.

These are design preferences, not universal building-code requirements.

Account for:

- Accessibility.
- Stair requirements.
- Unusual footprints.
- Commercial buildings.
- Necessary circulation.
- Owner-requested open areas.
- Structural limitations.
- Intentional architectural features.

Require justification for substantial exceptions.

Do not manipulate classifications to improve scores.

An oversized hallway remains an oversized hallway when a couch,
bookshelf, chair or decorative object is added.

============================================================
06. ELIMINATE FULL-CONTAINER HALLWAYS
============================================================

Redesign the shaped-layout generation algorithm.

Stop automatically dedicating entire containers to circulation.

Investigate and replace assumptions in wizard-shapes.ts that reserve
hall containers throughout entire wings.

Evaluate:

- Compact central distribution halls.
- Small bedroom vestibules.
- Partial-width hallways.
- Shared living-area circulation.
- Rooms extending across container boundaries.
- Offset partitions.
- Central great rooms.
- Compact bedroom clusters.
- Short connections between wings.
- Integrated storage.
- Service cores.
- Courtyard-facing living areas.
- Direct connections between compatible rooms.

Every dedicated corridor must have a measurable purpose.

Identify how much of its width and length is actually needed.

Prevent unnecessary dead ends and parallel circulation routes.

Preserve safe access, privacy and applicable clearances.

============================================================
07. INTELLIGENT ROOM ALLOCATION
============================================================

Replace arbitrary leftover-space allocation.

Remove blanket assumptions that bedrooms should only expand by
approximately 900 mm before remaining space becomes open area.

Allocate rooms based on:

- Intended occupancy.
- Furniture requirements.
- Functional dimensions.
- Room proportions.
- Requested room sizes.
- Storage requirements.
- Privacy.
- Daylight.
- Access.
- Adjacencies.
- Construction feasibility.

Distribute surplus area according to actual functional benefit.

Prioritize:

1. Correcting undersized rooms.
2. Improving furniture access.
3. Improving bedroom dimensions.
4. Improving kitchen workspace.
5. Improving bathrooms.
6. Increasing functional living space.
7. Providing appropriate storage.
8. Improving laundry and utility areas.
9. Improving dining capacity.
10. Creating meaningful secondary activity areas.

Avoid allocating leftover space to an anonymous open room.

Preserve explicitly requested empty rooms.

============================================================
08. FURNITURE-AWARE ROOM SIZING
============================================================

Generate rooms around realistic furniture arrangements.

Before finalizing a room's dimensions, determine whether its intended
contents can actually fit and function.

A bedroom must accommodate its selected bed, required access and
appropriate storage.

A dining room must accommodate its table, chairs and chair pullout.

A kitchen must accommodate appliances, counters and working aisles.

A bathroom must accommodate fixtures and actual use.

A laundry room must accommodate appliance operation.

An office must accommodate a desk, chair and working space.

A theater must accommodate seating and viewing distance.

When furniture cannot fit reasonably:

- Try alternate orientations.
- Try alternative compatible arrangements.
- Move partitions.
- Reallocate neighboring wasted space.
- Evaluate alternate room positions.
- Evaluate an alternate layout.

Do not silently downgrade furniture sizes or remove requested items
just to make the design pass.

============================================================
09. WHOLE-HOUSE OPTIMIZATION
============================================================

Treat the complete home as an interconnected design.

Do not optimize each room independently while ignoring neighboring
rooms.

Support coordinated changes such as:

- Enlarging a bedroom by reducing an oversized hallway.
- Moving a bathroom wall to improve both adjacent rooms.
- Relocating a doorway to recover usable wall space.
- Moving storage to reclaim a circulation area.
- Combining compatible open-plan areas.
- Redistributing rooms between wings.
- Repositioning stair approaches.
- Consolidating service areas.
- Rebalancing room sizes across floors.

Evaluate the complete result of coordinated changes.

A locally beneficial change must not create a worse overall home.

============================================================
10. E-SHAPED HOME PRIMARY REGRESSION CASE
============================================================

Inspect the existing sample:

e-shaped-three-bedroom

Eight 40-foot high-cube containers.
Three bedrooms.
One bathroom.
Study.
Laundry.
Modern style.

Preserve its E-shaped identity and two courtyards.

The attached screenshot demonstrates:

- A largely unused upper wing.
- Excessive longitudinal circulation.
- An oversized central connecting area.
- Randomly placed loveseats.
- Cramped bedrooms.
- Inefficient window and furniture relationships.
- Poor use of the total available footprint.

Completely redesign the interior.

Generate at least three meaningful alternatives:

A. Central great room with compact bedroom branches.

B. Central kitchen, dining and living core, primary bedroom in one
wing and secondary bedrooms in another.

C. Courtyard-facing living spaces with consolidated services and
short distribution halls.

Compare actual measurements.

Select the strongest arrangement preserving the original requirements.

Also evaluate optional alternatives providing:

- A second bathroom.
- A primary ensuite.
- Larger closets.
- Improved laundry.
- A pantry.
- A more functional office.
- Fewer containers for the same requested room program.

Do not silently change the original requested room count.

Provide before-and-after screenshots and measurements.

============================================================
11. REDESIGN EVERY EXISTING SAMPLE
============================================================

Individually inspect and improve every registered sample.

Include all applicable:

- Studios.
- Tiny homes.
- Guest houses.
- ADUs.
- Family homes.
- Long houses.
- Townhouses.
- Duplexes.
- Multi-storey homes.
- Courtyard homes.
- Six-container courtyard homes.
- Ten-container courtyard homes.
- Pinwheel homes.
- E-shaped homes.
- L-shaped homes.
- U-shaped homes.
- Cantilevered homes.
- Live/work designs.
- Offices.
- Workshops.
- Specialty buildings.

Preserve each sample's:

- Identity.
- Advertised purpose.
- Architectural character.
- Container count.
- Storey count.
- Requested room program.
- Distinguishing features.

Correct the authored source geometry when necessary.

Do not depend entirely on Auto-Correct to rescue poorly designed
sample source files.

Every sample should be suitable as a demonstration of what the
application can produce.

============================================================
12. REDESIGN EVERY WIZARD TEMPLATE
============================================================

Apply the shared improvements to every supported layout:

- Side-by-side.
- In a line.
- L-shape.
- T-shape.
- Z-shape.
- U-shape.
- H-shape.
- E-shape.
- Square courtyard.
- Pinwheel.
- Any additional layouts discovered.

Cover all supported selections for:

- Container lengths.
- Container heights.
- Container quantities.
- One, two and three storeys.
- Bedrooms.
- Bathrooms.
- Bedroom types.
- Bathroom types.
- Kitchens.
- Studies.
- Laundry.
- Home theaters.
- Family rooms.
- Open rooms.
- Outdoor areas.
- Decks.
- Balconies.
- Stairs.
- Building types.

Every valid generated combination must use the shared optimization
pipeline.

Do not introduce separate fixes exclusive to one wizard layout.

============================================================
13. INTELLIGENT WINDOW AND FURNITURE PLANNING
============================================================

Plan windows and furniture together.

Review clearWindows() and all associated placement logic.

Current behavior can move or shrink windows to accommodate poorly
placed furniture.

Implement joint planning for generated homes:

1. Identify viable exterior wall segments.
2. Identify preferred daylight and view locations.
3. Identify solid furniture anchor walls.
4. Generate major furniture arrangements.
5. Evaluate window operation.
6. Evaluate furniture access.
7. Select the best combined arrangement.

Prefer relocating movable furniture before degrading a desirable
window position.

Consider actual window sill height, furniture height, opening type
and operating requirements.

Do not assume all furniture beneath all windows is invalid.

Preserve applicable emergency escape, ventilation, daylight and
opening requirements.

Do not remove required windows.

Do not silently move owner-positioned windows in existing projects.

============================================================
14. BEDROOM DESIGN INTELLIGENCE
============================================================

Evaluate multiple complete bedroom arrangements.

Prefer:

- Headboard against a continuous solid wall.
- Window beside the bed where appropriate.
- Natural light alongside the sleeping area.
- Dresser against an uninterrupted solid wall.
- Wardrobe against a suitable wall.
- Nightstands beside the headboard.
- Functional closet access.
- Clear path from doorway to bed.
- Clear path to windows.
- Privacy from the doorway.
- Appropriate electrical and lighting access.

Avoid:

- Dressers occupying preferred window locations.
- Tall furniture blocking windows.
- Random dressers beside beds.
- Beds unnecessarily blocking windows.
- Closets positioned at the foot of a bed without clearance.
- Drawers opening into beds.
- Door swings intersecting furniture.
- Furniture trapping other furniture.
- Beds with inaccessible sleeping positions.
- Empty space beside unnecessarily cramped bedrooms.

Prefer access from both sides of queen, double and king beds where
practical.

For narrow container bedrooms, evaluate widening the room into an
adjacent container or underutilized circulation area.

Support twin, double, queen, king, multiple-bed and bedroom/office
configurations.

============================================================
15. REAL FURNITURE OPERATING GEOMETRY
============================================================

Implement separate geometry for:

- Physical footprint.
- Front-facing direction.
- Required access.
- Drawer extension.
- Cabinet door operation.
- Appliance opening.
- Chair pullout.
- Seating approach.
- Bed access.
- Closet access.
- Door swing.
- Window operation.
- Walking routes.
- Maintenance access.

Use existing catalog dimensions wherever available.

Add missing furniture behavior metadata where necessary.

Planning preferences where practical:

Main circulation          900–1100 mm
Bedside access             600–750 mm
Bed foot access            750–900 mm
Dresser operation          Approximately 900 mm
Dining chair pullout       750–900 mm
Sofa to coffee table       400–500 mm
Kitchen working aisles     1050–1200 mm

These are configurable comfort targets.

Verified applicable code, accessibility and product requirements
take priority.

Allow compatible overlapping clearances where reasonable.

============================================================
16. FURNITURE ANCHORING AND ORIENTATION
============================================================

Create furniture-specific placement rules.

Examples:

Dressers:
- Back against a suitable wall.
- Drawers facing accessible floor.
- Avoid blocking windows.

Wardrobes:
- Against appropriate walls.
- Doors or drawers accessible.

Beds:
- Logical headboard location.
- Accessible sleeping positions.

Desks:
- Usable chair clearance.
- Appropriate daylight.
- Avoid unnecessary screen glare.

Sofas:
- Face a focal point or compatible seating.
- Do not obstruct primary walking routes.

Televisions:
- Visible from seating.
- Appropriate viewing distance.
- Avoid obvious glare.

Dining tables:
- Chairs accessible.
- Suitable relationship to kitchen.

Bookcases:
- Logical wall placement.
- Avoid obstructing doors or windows.

Evaluate correct orientation in both 2D and 3D.

Eliminate furniture facing walls unintentionally or appearing
backwards after rotation and mirroring.

============================================================
17. LIVING ROOM AND SOCIAL AREA DESIGN
============================================================

Create complete purposeful seating arrangements.

Consider:

- Television viewing.
- Conversation.
- Focal points.
- Coffee tables.
- End tables.
- Natural light.
- Courtyard access.
- Deck access.
- Walking routes.
- Occupancy.
- Room proportions.

Remove unconditional hallway loveseat insertion.

Avoid:

- Random sofas in corridors.
- Seating facing blank corners.
- Isolated coffee tables.
- Duplicate seating arrangements without purpose.
- Main circulation through seating groups.
- Furniture automatically pushed against every wall.

A reading nook must provide a genuine usable destination with
appropriate space, access and lighting.

============================================================
18. KITCHEN AND DINING INTELLIGENCE
============================================================

Evaluate:

- Refrigerator access.
- Sink location.
- Cooking appliance placement.
- Preparation areas.
- Counter continuity.
- Appliance operation.
- Pantry access.
- Dishwasher access.
- Kitchen circulation.
- Island feasibility.
- Stool clearance.
- Dining relationships.
- Grocery entry routes.
- Serving routes.
- Waste and recycling locations.

Support appropriate kitchen forms including:

- Single-wall.
- Galley.
- L-shaped.
- U-shaped.
- Peninsula.
- Island.

Select forms based on actual available dimensions.

Do not insert islands into kitchens that cannot support them.

Provide realistic dining capacity based on intended occupancy.

============================================================
19. BATHROOM AND LAUNDRY INTELLIGENCE
============================================================

Evaluate:

- Toilet use.
- Vanity access.
- Shower entry.
- Bath access.
- Door swings.
- Privacy.
- Towel locations.
- Linen storage.
- Laundry appliance access.
- Appliance operation.
- Maintenance.
- Ventilation requirements.
- Plumbing relationships.

Avoid bathrooms requiring unnecessarily complicated entry routes.

Avoid bathroom doors directly facing dining spaces where practical.

Improve wet-area consolidation when beneficial.

Do not compromise accessibility or required fixture clearances.

============================================================
20. STORAGE AND SERVICE SPACE INTELLIGENCE
============================================================

Evaluate realistic storage needs based on occupancy and building type.

Consider:

- Bedroom closets.
- Linen closets.
- Kitchen pantry.
- Entry storage.
- Cleaning supplies.
- Utility storage.
- Laundry storage.
- Mechanical equipment.
- Electrical equipment.
- Water heater.
- HVAC equipment.
- Maintenance access.
- Under-stair storage where feasible.

Use reclaimed space for appropriate storage when useful.

Do not add arbitrary closets to disguise wasted floor area.

Do not obstruct electrical, mechanical or service clearances.

Report missing service and storage requirements honestly.

============================================================
21. ROOM RELATIONSHIPS AND PRIVACY
============================================================

Implement a room adjacency and privacy graph.

Prefer:

- Kitchen near dining.
- Dining near living.
- Pantry near kitchen.
- Laundry near bedrooms or service areas.
- Secondary bedrooms near shared bathrooms.
- Primary bedrooms with privacy.
- Offices separated from noisy areas.
- Living spaces connected to outdoor areas.
- Bathrooms accessible from appropriate circulation.

Penalize:

- Bedrooms used as hallways.
- Bathrooms used as circulation.
- Unnecessary travel through private areas.
- Long walks to shared bathrooms.
- Entry doors exposing private sleeping areas.
- Unnecessary cross-house travel.
- Redundant connecting corridors.

Support separate criteria for residential, commercial and specialty
designs.

============================================================
22. HUMAN MOVEMENT AND WALKTHROUGH VALIDATION
============================================================

Build actual navigable path analysis using finished geometry.

Verify movement between:

- Exterior entrance and living room.
- Entrance and kitchen.
- Bedroom and bathroom.
- Bedroom and closet.
- Kitchen and dining.
- Laundry and bedrooms.
- Living room and outdoor areas.
- Stairs and every occupied floor.
- Occupied rooms and applicable exits.

Account for:

- Wall thickness.
- Furniture.
- Openings.
- Door swings.
- Stair approaches.
- Narrow passages.
- Pinch points.
- Dead ends.
- Required operating clearances.

Measure realistic walking distance.

Detect routes requiring occupants to squeeze between furniture.

Detect rooms that technically have an opening but cannot practically
be entered.

Use the existing walkthrough system for visual verification.

============================================================
23. MULTI-STOREY ARCHITECTURAL OPTIMIZATION
============================================================

Optimize:

- Stair locations.
- Stair approaches.
- Landing dimensions.
- Headroom.
- Upper-floor circulation.
- Access between wings.
- Vertical service alignment.
- Bedroom privacy.
- Terrace access.
- Structural support.
- Emergency escape.
- Under-stair opportunities.

Avoid entire containers becoming oversized stair landings.

Preserve necessary stair and landing space.

Evaluate movement throughout the complete building.

============================================================
24. SHIPPING-CONTAINER STRUCTURAL AWARENESS
============================================================

Respect:

- Corner posts.
- Top rails.
- Bottom rails.
- Structural wall sections.
- Shared container faces.
- Existing wall removals.
- Proposed wall removals.
- Reinforcement.
- Stacking.
- Cantilevers.
- Load paths.
- Insulation thickness.
- Finished wall assemblies.
- Utility routing.
- Foundation relationships.

Compare the design benefits and estimated costs of opening shared
container walls.

Do not assume unrestricted sidewall removal is structurally acceptable.

Flag engineering requirements.

Keep construction schedules, opening schedules, reinforcement
assumptions, material takeoffs and cost estimates synchronized.

Never represent conceptual structural validation as engineering
approval.

============================================================
25. DAYLIGHT, VIEWS AND EXTERIOR RELATIONSHIPS
============================================================

Improve window placement according to room purpose.

Evaluate:

- Available exterior wall area.
- Courtyard views.
- Outdoor access.
- Furniture conflicts.
- Directly opposing private windows.
- Neighboring container obstruction.
- Interior rooms without exterior access.
- Natural lighting opportunities.
- Cross-ventilation opportunities.
- Privacy.
- Solar orientation when site orientation is known.
- Shading opportunities.

Avoid windows facing directly into adjacent container walls.

Avoid unnecessarily concentrating windows in hallways while bedrooms
or living areas receive poor daylight.

Avoid inventing solar orientation when site information is missing.

============================================================
26. MULTIPLE DESIGN CANDIDATES
============================================================

Generate and compare genuinely different layout candidates.

Consider:

- Alternate room order.
- Mirrored room arrangements.
- Alternate partition positions.
- Alternate circulation strategies.
- Alternate furniture arrangements.
- Door relocation.
- Window relocation for generated designs.
- Service consolidation.
- Alternate stair positions.
- Shared wall openings.
- Open-plan alternatives.

Use deterministic candidate generation.

Apply hard constraints before scoring.

Use bounded search, pruning, caching and appropriate background
processing.

Do not freeze the browser.

Generate enough meaningful candidates to compare design strategies,
rather than cosmetic variations of the same arrangement.

============================================================
27. ARCHITECTURAL QUALITY SCORING
============================================================

Implement an explainable quality score out of 100.

Suggested initial weighting:

20 — Functional space utilization.
15 — Circulation efficiency.
15 — Furniture usability.
10 — Room dimensions and proportions.
10 — Adjacency and privacy.
10 — Windows and natural light.
10 — Accessibility and movement.
5  — Construction efficiency.
5  — Storage and services.

Calculate scores per room, floor and complete building.

Suggested quality bands:

90–100    Excellent
80–89     Good
70–79     Needs improvement
Below 70  Poor

Use configurable criteria for different building types.

Target 90 or higher for standard bundled residential samples where
feasible.

Require documented justification for samples below 85.

Hard safety, validity, connectivity and applicable code failures
cannot be offset by high scores elsewhere.

Display measured reasons for deductions.

Never increase a score by suppressing findings, changing thresholds
or renaming inefficient spaces.

============================================================
28. SPACE AND COST ALTERNATIVES
============================================================

Evaluate whether the requested room program can be accommodated more
efficiently.

When appropriate, offer alternatives including:

- Fewer containers.
- Different container lengths.
- Different room allocations.
- Reduced structural openings.
- Improved shared-wall use.
- Reduced plumbing distances.
- Smaller building footprint.
- Larger functional rooms within the same footprint.

Compare:

- Container count.
- Gross area.
- Usable interior area.
- Dedicated circulation.
- Estimated construction cost.
- Estimated cost per functional square foot.
- Structural implications.
- Material quantities.

Respect explicitly selected requirements.

Do not silently reduce container counts, room counts or building
features.

Use the existing estimator and identify missing pricing information.

============================================================
29. REPLACE ARTIFICIAL EMPTY-ROOM FURNISHING
============================================================

Rework furnishEmptyRooms().

Remove dependence on furniture counts as the primary indicator of
whether a room is useful.

Before adding furniture, determine:

- What is this room intended to accomplish?
- Is it actually circulation?
- Should an adjacent room expand?
- Is a partition misplaced?
- Is the room intentionally open?
- Would furniture improve actual use?
- Is there genuine demand for another activity area?

Avoid automatically adding repeated reading groups, desks, seating
or shelves.

Preserve owner-requested empty areas.

A well-designed open room may be intentionally sparse.

A room filled with furniture may still be poorly designed.

============================================================
30. COMPLETE AUTO-CORRECT INTEGRATION
============================================================

Extend Auto-Correct throughout the application.

Add architectural findings for:

- Excessive circulation.
- Oversized hallways.
- Unnecessary corridors.
- Redundant routes.
- Unassigned interior area.
- Unusable residual space.
- Poor room proportions.
- Poor furniture orientation.
- Poor bedroom layouts.
- Window/furniture conflicts.
- Inaccessible storage.
- Blocked drawers.
- Poor seating groups.
- Inefficient kitchens.
- Inefficient bathrooms.
- Missing functional furniture.
- Inaccessible rooms.
- Undersized rooms beside reclaimable space.
- Poor room adjacency.
- Poor privacy.
- Excessive walking distances.
- Missing storage opportunities.

Support correction levels:

Level 1 — Rearrange movable furniture.

Level 2 — Optimize furniture, doors and windows.

Level 3 — Improve room proportions and partitions.

Level 4 — Reclaim wasted circulation and floor area.

Level 5 — Optimize an entire floor.

Level 6 — Optimize the complete building.

Implement individual corrections and coordinated whole-plan
corrections.

Auto-Correct must work on:

- All samples.
- All wizard-generated homes.
- Existing saved projects.
- Imported supported designs.
- Manually drawn homes.
- Newly created templates.

Respect the capabilities and available information of each design.

============================================================
31. ATOMIC CORRECTIONS AND REGRESSION PREVENTION
============================================================

Improve correctAll() and related correction logic.

Support coordinated transactions involving multiple furniture items,
walls, doors and windows.

Some improvements require several changes before the complete result
is valid.

Evaluate the final transaction as a whole.

Do not require every intermediate movement to independently improve
the design.

Validate the completed candidate against all existing checks.

Reject transactions that:

- Introduce new hard failures.
- Disconnect rooms.
- Reduce required access.
- Lose requested features.
- Violate protected geometry.
- Create unresolved structural conflicts.
- Produce a worse overall design.

Prevent oscillation and endless correction loops.

Repeated Auto-Correct execution should converge.

A second execution on an already optimized design should not
continually rearrange furniture or openings.

============================================================
32. OWNER CONTROL AND PROJECT PROTECTION
============================================================

For existing user projects:

- Never silently redesign saved homes.
- Respect locked furniture.
- Respect locked walls.
- Respect locked openings.
- Respect selected furniture sizes.
- Respect room functions.
- Respect manually positioned features.
- Preserve dimensions and annotations.
- Preserve entity references.
- Preserve existing revisions.
- Preserve project compatibility.

Allow owners to protect rooms, objects and regions from optimization.

If locking is currently incomplete, implement appropriate protection.

Provide:

- Preview.
- Before-and-after comparison.
- Apply.
- Cancel.
- Undo.
- Redo.
- Selective acceptance.
- Estimated cost differences.
- Affected room list.
- Structural implications.

Automatically optimize new generated designs before presenting them.

Keep significant alterations to existing projects subject to
explicit acceptance.

============================================================
33. WIZARD DESIGN PREFERENCES
============================================================

Add optional architectural preferences:

- Balanced.
- Maximum usable space.
- Larger bedrooms.
- Larger living areas.
- Additional storage.
- Lower construction cost.
- Accessibility focused.
- Minimal structural modifications.
- Preserve open space.
- Privacy focused.
- Natural light focused.

Default to Balanced.

Allow appropriate preferences for:

- Occupancy.
- Bed sizes.
- Dining capacity.
- Kitchen configuration.
- Bathroom preferences.
- Storage requirements.
- Bedroom privacy.
- Open versus separated living areas.

Keep the wizard approachable.

Use progressive disclosure for advanced preferences.

Do not require the owner to answer dozens of additional questions.

============================================================
34. WIZARD ALTERNATIVE COMPARISON
============================================================

Where feasible, provide generated alternatives:

- Recommended.
- Most space-efficient.
- Lowest estimated cost.

Optionally provide additional meaningful alternatives.

Display:

- Actual floor plan preview.
- Container count.
- Interior floor area.
- Functional floor area.
- Circulation percentage.
- Unused area.
- Bedroom dimensions.
- Storage availability.
- Quality score.
- Estimated cost.
- Primary compromises.

Ensure the preview matches the design opened in the editor.

Do not preview one arrangement and silently replace it with a
materially different design after creation.

Do not present three nearly identical designs as alternatives.

============================================================
35. FLOOR UTILIZATION AND QUALITY OVERLAY
============================================================

Add an optional 2D architectural analysis overlay.

Suggested colors:

Green   — Functional usable area.
Blue    — Necessary circulation.
Yellow  — Potentially reclaimable space.
Orange  — Excessive circulation.
Red     — Inaccessible or unusable space.
Purple  — Furniture operating clearances.

Support:

- Per-floor analysis.
- Room selection.
- Interactive measurements.
- Area percentages.
- Explanation of findings.
- Recommended corrections.
- Before-and-after comparison.

Provide an accessible legend.

Allow individual layers to be toggled.

Keep normal plan rendering unchanged when the overlay is disabled.

============================================================
36. CONSISTENCY ACROSS THE ENTIRE APPLICATION
============================================================

Verify that optimized geometry is consistently represented in:

- Wizard previews.
- Sample previews.
- Sample thumbnails.
- 2D editor.
- 3D editor.
- Dollhouse views.
- Realistic rendering.
- Walkthrough.
- Room measurements.
- Dimension lines.
- Room labels.
- Door schedules.
- Window schedules.
- Opening schedules.
- Structural checks.
- Construction plans.
- Material takeoffs.
- Cost estimator.
- Shopping lists.
- Exported PDFs.
- Exported documents.
- Saved projects.
- Reopened projects.

Regenerate affected artifacts according to existing repository
conventions.

Ensure cached or bundled sample data cannot continue displaying
obsolete geometry.

============================================================
37. AUTOMATED TESTING AND FULL COVERAGE MATRIX
============================================================

Create permanent automated regression coverage.

Test every registered sample through:

- Raw generation.
- Finished generation.
- Architectural analysis.
- Furniture analysis.
- Auto-Correct.
- Repeated Auto-Correct.
- Serialization.
- Reload.
- Validation.
- Applicable exports.

Create a deterministic wizard test matrix.

Cover every layout family and supported building type.

Include representative combinations of:

- Container sizes.
- Container counts.
- Storeys.
- Bedroom counts.
- Bathroom counts.
- Room types.
- Furniture configurations.
- Kitchens.
- Optional spaces.
- Outdoor features.
- Stair configurations.

Use exhaustive coverage where practical and systematic combinatorial
coverage for large option spaces.

Include boundary cases, randomized reproducible fixtures and
impossible configurations.

Do not claim exhaustive testing of combinations that were not run.

Add dedicated regression tests for:

- E-shaped three-bedroom home.
- Six-container courtyard home.
- Ten-container courtyard home.
- Long houses.
- Pinwheel homes.
- Narrow bedrooms.
- Queen bedrooms with dressers.
- King bedrooms with windows.
- Twin bedrooms with storage.
- Multi-storey stair landings.
- Oversized hallways.
- Requested empty rooms.
- Rotated wings.
- Mirrored wings.
- Kitchens with islands.
- Excessive container quantities.
- Locked objects.
- Existing owner projects.

Verify:

- Correct room counts.
- Correct container counts.
- Required room functions.
- Furniture inside valid room boundaries.
- No invalid overlaps.
- Operable doors.
- Operable windows.
- Accessible storage.
- Navigable paths.
- Preserved structural checks.
- No new applicable code failures.
- No orphaned entities.
- No lost settings.
- Correct material takeoffs.
- Deterministic geometry.
- Optimization convergence.
- No deterioration of previously successful designs.

============================================================
38. MANDATORY VISUAL QUALITY ASSURANCE
============================================================

Automated validation alone is insufficient.

Launch the actual application using the existing development and
browser testing environment.

Generate before-and-after visual evidence for EVERY registered sample.

Capture:

- Furnished 2D plan.
- Top-down 3D dollhouse view.
- Each storey separately.
- Representative interior views.
- Floor utilization overlay.
- Relevant Auto-Correct previews.

Also capture representative wizard-generated designs for every layout
family.

Create organized contact sheets or a browsable comparison gallery.

Visually inspect all sample designs.

Pay particular attention to:

- Furniture facing the wrong direction.
- Dressers placed beside beds unnecessarily.
- Poor window placement.
- Hallway couches.
- Large empty wings.
- Disconnected rooms.
- Inaccessible furniture.
- Awkward kitchen arrangements.
- Oversized circulation.
- Unnecessary stair landings.
- Bedrooms that look impractical.
- Furniture clipping.
- Objects floating above the floor.
- Incorrect 3D rotations.
- Poorly positioned room labels.

Correct discovered issues and repeat verification.

Do not claim visual review based solely on unit tests, screenshots
being generated or numerical scores.

============================================================
39. BUILD, PERFORMANCE AND PERMANENT QUALITY GATES
============================================================

Inspect the current package.json and CI configuration.

Run applicable existing commands including:

npm run lint
npm run typecheck
npm test
npm run build:web
npm run check:bundle
npm run check:web
npm run e2e
npm run perf

Regenerate required bundles using existing conventions.

Preserve:

- Offline functionality.
- Existing browser support.
- Existing project compatibility.
- Existing performance requirements.
- Existing security controls.

Benchmark:

- Wizard generation time.
- Sample generation time.
- Auto-Correct time.
- Large home optimization.
- Multi-storey analysis.
- Browser responsiveness.
- Memory consumption.

Avoid introducing external AI services or recurring subscription
requirements.

Add reusable commands for architectural quality auditing, sample
verification and wizard regression testing.

Integrate appropriate checks into CI.

Ensure future changes cannot silently reintroduce:

- Entire unnecessary hallway containers.
- Arbitrary hallway furniture.
- Broken bedroom arrangements.
- Unusable windows.
- Inaccessible rooms.
- Significant unexplained efficiency regressions.

Use approved baseline fixtures and documented exceptions.

Do not suppress legitimate findings, weaken existing tests or modify
quality thresholds simply to make CI pass.

============================================================
40. FINAL REPORT AND COMPLETION REQUIREMENTS
============================================================

Produce a detailed final report covering every registered sample.

Include a before-and-after table with:

- Sample ID.
- Sample name.
- Container count.
- Storey count.
- Gross interior area.
- Net finished area.
- Original circulation percentage.
- New circulation percentage.
- Original wasted square footage.
- New wasted square footage.
- Reclaimed functional square footage.
- Original quality score.
- New quality score.
- Furniture issues corrected.
- Window issues corrected.
- Major architectural changes.
- Estimated cost difference.
- Remaining limitations.

Provide separate reports for:

- Hand-authored samples.
- Wizard-generated samples.
- Wizard template coverage.
- Auto-Correct coverage.
- Automated test results.
- Visual verification.
- Performance results.
- Remaining architectural limitations.

Include actual before-and-after screenshots.

Include an aggregate dashboard showing:

- Total samples discovered.
- Total samples reviewed.
- Total samples improved.
- Samples requiring additional review.
- Wizard layout families covered.
- Wizard configurations tested.
- Auto-Correct scenarios tested.
- Average circulation reduction.
- Total reclaimed floor area.
- Average quality improvement.
- Remaining unresolved issues.

Provide an exact list of changed files.

Identify any requirements that could not be completed and explain
the specific reason.

Do not mark this task complete merely because:

- The code compiles.
- Existing tests pass.
- New findings appear in the UI.
- A scoring system exists.
- One sample has been repaired.
- Furniture has been added to empty spaces.
- Layouts have been renamed.
- Screenshots have been generated.
- Documentation has been written.

The work is complete when the actual generated designs have improved,
the samples have been individually reviewed, the wizard produces
better layouts, Auto-Correct can address the underlying problems,
and permanent regression tests verify the improvements.

============================================================
FINAL IMPLEMENTATION DIRECTIVE
============================================================

Prioritize implementation in this order:

1. Baseline inventory and measurement.
2. Shared geometry and architectural analysis.
3. Room allocation and circulation optimization.
4. Furniture-aware room sizing.
5. Window and furniture intelligence.
6. Whole-house optimization.
7. Existing sample redesign.
8. Wizard integration.
9. Auto-Correct integration.
10. User interface and visualization.
11. Automated regression testing.
12. Visual inspection and corrective iterations.
13. Performance verification.
14. Final reporting.

Maintain a persistent implementation checklist covering all 40
sections so work can resume accurately after context limits,
session interruptions or usage resets.

Update the checklist with actual completion evidence.

Continue through all implementation phases without waiting for
routine confirmation.

Preserve unrelated existing functionality and changes.

Do not publish releases, deploy to production or modify existing
customer projects without separate authorization.

The final objective is to make Contain3r capable of producing
efficient, realistically furnished, attractive, functional and
architecturally thoughtful buildings.

A homeowner should be able to open any sample or generate a home
through the wizard and immediately understand how they could
actually live in it.

Every square foot should have a defensible purpose.

Every piece of furniture should have a practical location.

Every room should be usable.

Every design should be evaluated as a complete building.

Apply these improvements to all current and future sample designs,
wizard templates and Auto-Correct operations.
