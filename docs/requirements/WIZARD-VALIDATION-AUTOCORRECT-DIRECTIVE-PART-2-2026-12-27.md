# Owner directive, 2026-12-27, continued: phases 21 to 35

Verbatim, as pasted by the owner. Continues WIZARD-VALIDATION-AUTOCORRECT-DIRECTIVE-2026-12-27.md.

```text
CONTINUATION OF CONTAIN3R IMPLEMENTATION

These are additional requirements to the previous 20-phase
implementation. Incorporate them into the existing work.
Do not restart development or discard completed changes.

All additional functionality must apply globally to every
existing and future wizard, template, custom design, saved
project and imported project.

============================================================
PHASE 21 — UNIVERSAL TEMPLATE INHERITANCE
============================================================

Automatically discover every registered wizard, template
and design generator.

Create a shared generation pipeline that automatically
applies all validation, correction, optimization, estimating
and blueprint functionality to every existing and future
template.

Do not maintain a hardcoded list of supported templates.

Add automated tests that fail whenever a new wizard or
template bypasses the shared pipeline.

Include mixed container sizes, mixed heights, rotated
containers, multistory structures, detached buildings,
connecting structures and irregular configurations.

============================================================
PHASE 22 — LIVE DESIGN VALIDATION
============================================================

Implement optional real-time validation during editing.

Add user-configurable settings:

- Live validation
- Prevent invalid placement
- Display clearance envelopes
- Display recommended placement
- Display construction conflicts
- Display cost changes while editing
- Snap to nearest valid position

While dragging or placing objects, display:

Green — valid placement
Yellow — potential concern
Red — confirmed conflict
Blue — recommended placement

Include accessible icons and text indicators.

Allow intentional placement overrides while retaining
the underlying validation warning.

Maintain smooth rendering through incremental calculations,
debouncing and background processing.

============================================================
PHASE 23 — INTELLIGENT DEPENDENCY CORRECTIONS
============================================================

Implement a complete building component dependency graph.

When moving a toilet, automatically evaluate affected
water lines, drainage, venting, floor penetrations,
clearances and material quantities.

When moving a wall, automatically evaluate affected
electrical devices, plumbing, HVAC, windows, doors,
furniture, framing, insulation, flooring and finishes.

When moving a window, reevaluate emergency escape,
daylight, ventilation, structural modifications,
waterproofing and furniture conflicts.

Include dependent corrections in the correction preview.

Prevent orphaned, disconnected, floating or inaccessible
components following any correction.

============================================================
PHASE 24 — INTELLIGENT DESIGN OPTIMIZATION
============================================================

Add a user-initiated Optimize Design button.

Provide selectable optimization objectives:

- Lowest construction cost
- Maximum usable interior space
- Minimum steel removal
- Minimum wasted hallway space
- Maximum natural lighting
- Maximum privacy
- Best furniture usability
- Improved accessibility
- Reduced plumbing runs
- Reduced electrical runs
- Improved energy efficiency
- Simplest construction
- Balanced optimization

Generate multiple valid alternatives when feasible.

Display side-by-side comparisons containing:

- 2D floor plans
- 3D previews
- Estimated construction cost
- Usable square footage
- Circulation percentage
- Structural modifications
- Steel removal percentage
- Plumbing lengths
- Electrical lengths
- Energy performance assumptions
- Outstanding validation findings

Allow users to lock existing rooms, furniture, containers,
construction selections and exterior appearance.

Preserve the original design and save alternatives as
separate revisions.

============================================================
PHASE 25 — REDESIGN THIS AREA
============================================================

Add a contextual Redesign This Area button.

Support independent regeneration of:

- Bathrooms
- Kitchens
- Bedrooms
- Living rooms
- Laundry rooms
- Mechanical rooms
- Hallways
- Staircases
- Individual container interiors
- Entire levels
- Entire structures

Allow users to select an individual room or draw a
boundary around an area requiring redesign.

Preserve everything outside the selected area unless
dependent changes are explicitly approved.

Generate multiple layout alternatives.

When individual autocorrection cannot resolve a problem,
offer assisted redesign automatically as an option.

Identify conflicting constraints and explain the
smallest practical changes needed.

Possible alternatives include:

- Rearranging fixtures
- Changing furniture
- Moving partitions
- Increasing room dimensions
- Changing door configurations
- Changing container orientation
- Adding another container
- Changing requested room counts

Display cost differences, usable space differences and
remaining validation findings before applying changes.

============================================================
PHASE 26 — THREE-DIMENSIONAL SYSTEM CLASH DETECTION
============================================================

Implement coordinated 3D conflict detection between:

- Plumbing supplies
- Sanitary drains
- Electrical wiring and conduit
- HVAC ducts
- Refrigerant lines
- Condensate drains
- Structural members
- Container rails
- Corner posts
- Floor framing
- Ceiling framing
- Pocket door cavities
- Insulation
- Cabinets
- Appliances
- Roof penetrations
- Foundation components

Check physical intersections, installation clearances,
maintenance access and available cavity depth.

Provide assisted rerouting alternatives.

Highlight conflicts in 2D and 3D.

Include vertical elevations and finished ceiling heights.

Never introduce unapproved structural penetrations.

============================================================
PHASE 27 — ADVANCED MULTISTORY VALIDATION
============================================================

Implement comprehensive multistory coordination.

Validate:

- Floor-to-floor elevations
- Stair headroom
- Stair geometry
- Landing dimensions
- Riser consistency
- Tread dimensions
- Guard locations
- Handrails
- Stair openings
- Door conflicts at landings
- Upper-level accessibility
- Emergency escape
- Vertical plumbing alignment
- Container support alignment
- Unsupported offsets

Generate alternative staircase configurations where
sufficient information exists.

Automatically recalculate staircase geometry when floor
thickness, container heights or elevations change.

Maintain professional engineering requirements for
structural openings and load transfer.

============================================================
PHASE 28 — CONSTRUCTION FEASIBILITY SIMULATION
============================================================

Add a dedicated construction feasibility checker.

Evaluate preliminary feasibility of:

- Container transportation
- Site delivery access
- Crane positioning assumptions
- Container installation sequence
- Welding access
- Fastening access
- Insulation installation
- Interior wall installation
- Window and door installation
- Equipment installation
- Equipment replacement
- Appliance delivery
- Furniture delivery
- Plumbing maintenance
- Electrical panel access
- Roof maintenance

Detect equipment and furniture that cannot reasonably
pass through available openings.

Allow users to specify site restrictions, delivery
dimensions and equipment sizes.

Provide a preliminary construction sequence showing
dependencies between major installation activities.

Clearly identify which activities require professional
construction planning and engineered lifting procedures.

============================================================
PHASE 29 — REALISTIC HUMAN USABILITY SIMULATION
============================================================

Add configurable occupant profiles.

Include:

- Occupant height
- Shoulder width
- Walking clearance
- Mobility requirements
- Wheelchair turning envelopes
- Furniture access preferences

Simulate whether occupants can:

- Enter every room
- Access beds
- Open cabinets
- Open appliances
- Operate doors
- Use toilets
- Enter showers
- Reach sinks
- Access closets
- Sit at dining tables
- Move through furnished rooms
- Reach required exits

Improve first-person walkthrough collision detection.

Prevent walking through walls, appliances, furniture,
closed doors and structural objects.

Allow supported doors to open during walkthrough mode.

Highlight areas that are technically reachable but
impractical for everyday use.

Separate comfort recommendations from mandatory rules.

============================================================
PHASE 30 — BUDGET-DRIVEN DESIGN AND MATERIAL OPTIMIZATION
============================================================

Add a user-defined target construction budget.

Display the current estimated amount above or below budget.

Provide optional cost-saving redesign alternatives:

- Reduced structural modifications
- Standardized windows and doors
- Shared plumbing walls
- Shorter utility routes
- More efficient framing
- Reduced drywall waste
- Reduced flooring waste
- Alternative finishes
- Alternative container arrangements

Implement material cutting optimization.

Account for:

- Available stock sizes
- Saw kerf
- Material orientation
- Reusable offcuts
- Minimum usable remnants
- Waste allowances
- Product packaging
- Purchase quantities

Generate optimized cutting diagrams for supported
linear and sheet materials.

Display measured quantities, purchase quantities,
estimated waste and potential savings separately.

Never compromise required safety provisions to meet
a construction budget.

============================================================
PHASE 31 — ENERGY EFFICIENCY OPTIMIZATION
============================================================

Implement preliminary energy performance analysis.

Consider:

- Geographic location
- Climate zone
- Building orientation
- Solar exposure
- Window area
- Window performance
- Insulation assemblies
- Roof construction
- Exterior shading
- Container thermal bridging
- Air leakage assumptions
- HVAC efficiency
- Condensation risk

Generate energy efficiency improvement alternatives.

Display estimated construction cost differences,
potential operating cost differences and estimated
payback periods where sufficient data exists.

Allow configurable utility rates.

Identify assumptions and calculation limitations.

Do not claim certified energy performance without
appropriate professional verification.

============================================================
PHASE 32 — COMPLETE DESIGN REVISION MANAGEMENT
============================================================

Automatically create recoverable revisions before:

- Auto-Correct All
- Major layout optimization
- Assisted redesign
- Container arrangement changes
- Major construction assembly changes
- Project migrations

Support:

- Named revisions
- Automatic revision snapshots
- Revision comparison
- Restore previous revision
- Duplicate revision
- Compare construction costs
- Compare geometry
- Compare outstanding findings
- Compare material quantities

Provide visual overlays showing differences between
two project revisions.

Preserve project ownership and access permissions.

Never silently overwrite the original design.

============================================================
PHASE 33 — INDEPENDENT BLUEPRINT QUALITY CONTROL
============================================================

Implement an independent post-generation PDF inspection
system.

Do not rely exclusively on the calculations used to
generate the drawings.

Independently verify:

- Drawing scale
- Dimensional accuracy
- Container counts
- Opening counts
- Fixture counts
- Room areas
- Equipment counts
- Schedule references
- Material totals
- Cost totals
- Page references
- Drawing boundaries
- Text collisions
- Missing labels
- Empty drawings
- Duplicate objects
- Contradictory statements

Compare exported PDF content against the immutable
source project snapshot.

Generate a blueprint quality report.

Automatically regenerate correctable presentation errors.

Never modify actual building geometry to accommodate
PDF formatting limitations.

============================================================
PHASE 34 — AUTOMATED TEMPLATE AND DESIGN STRESS TESTING
============================================================

Automatically enumerate every available wizard and
template during testing.

Test all supported discrete combinations where practical.

Use boundary-value, pairwise, property-based and
randomized testing for larger configuration spaces.

Include combinations of:

- Container lengths
- Container heights
- Container counts
- Bedroom counts
- Bathroom counts
- Number of levels
- Orientation
- Foundation selections
- Insulation thicknesses
- Interior assemblies
- Exterior finishes
- HVAC systems
- Electrical options
- Plumbing options
- Furniture packages
- Accessibility preferences
- Imperial and metric units

Create a reduced regression suite for every pull request.

Create a comprehensive scheduled regression suite.

Run at least 1,000 randomized generated designs in
extended testing where computationally practical.

Preserve failed designs and random seeds as reproducible
regression fixtures.

Test every correction handler independently and in
combination with other correction handlers.

Test complete generation through final PDF export.

Add CI protection against regressions involving:

- Geometry
- Autocorrection
- Wizard generation
- PDF generation
- Material quantities
- Cost calculations
- Project persistence
- Existing project compatibility

============================================================
PHASE 35 — UNIFIED PRODUCT WORKFLOW
============================================================

Create a unified user experience:

1. Create design.
2. Configure preferences.
3. Generate preliminary layout.
4. Validate design.
5. Review findings.
6. Auto-correct selected findings.
7. Optimize design.
8. Compare alternatives.
9. Complete construction selections.
10. Review costs.
11. Verify blueprint quality.
12. Export preliminary build plans.

Make this workflow available to manually created designs
and existing saved projects.

Keep the interface professional, responsive and consistent
with the existing Contain3r design system.

Provide contextual explanations suitable for homeowners,
contractors and experienced designers.

Avoid overwhelming users with repetitive warnings.

Retain detailed technical information through expandable
sections.

============================================================
IMPLEMENTATION AND COMPLETION REQUIREMENTS
============================================================

Integrate these additional phases with the previous
20 phases.

Maintain a persistent implementation checklist in the
repository covering all 35 phases.

Track each individual requirement as:

- Pending
- In progress
- Implemented
- Tested
- Verified
- Blocked, with specific explanation

Do not mark functionality complete based solely on the
presence of a UI control or code stub.

Implement actual working functionality.

Verify existing implementation before duplicating work.

Preserve existing features and backward compatibility.

Run all applicable automated tests, browser tests,
production builds and PDF verification.

Fix identified regressions.

If context limits are reached, persist the current state,
test results, remaining requirements and exact continuation
instructions in the repository.

Resume from the existing implementation state.

Continue until all achievable requirements are implemented,
tested and verified.

Provide a final completion report with evidence and
remaining limitations.
```
