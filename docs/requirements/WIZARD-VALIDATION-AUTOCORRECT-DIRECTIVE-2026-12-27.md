# Owner directive, 2026-12-27: wizard, design validation, autocorrection, blueprints and estimating

Verbatim, as pasted by the owner.

```text
CONT AIN3R — COMPREHENSIVE WIZARD, DESIGN VALIDATION,
MANUAL AUTOCORRECTION, BLUEPRINT AND ESTIMATING OVERHAUL

Current observed version:
Contain3r v1.0.0
Build 71
Commit 2b7c8fd

Reference design:
Three-bedroom pinwheel home (wizard)
Seven 40-foot high-cube containers
One level
2,239.6 square feet gross container footprint
11 doors
12 windows

Reference PDF:
Three-bedroom-pinwheel-home-wizard-build-plans-r0.pdf
68 pages

OBJECTIVE

Implement all of the following improvements throughout Contain3r.

These changes must apply globally to every wizard, template,
existing project, imported project, custom design, automatically
generated design, container configuration and future design.

Do not hardcode corrections to the reference project.

Inspect the existing repository, architecture, geometry engine,
validation engine, wizard generators, rendering systems, cost
estimator, construction data, persistence and PDF generation
before implementing changes.

Do not stop after producing a plan or recommendations.

Implement the actual functionality, integrate it into the existing
application, test it, correct failures, and verify the generated
results.

Preserve existing working functionality and user-created designs.

============================================================
PHASE 1 — UNIVERSAL FINDING AND CORRECTION ENGINE
============================================================

Create a centralized, deterministic validation and correction
engine shared by:

- Design wizard
- 2D editor
- 3D editor
- Split view
- Properties panel
- Construction settings
- Build plans
- Structural screening
- Building code screening
- Electrical
- Plumbing
- HVAC
- Furniture
- Material takeoffs
- Cost estimating
- PDF generation

Every actionable finding must have a stable identifier and contain:

- Finding ID
- Rule ID and version
- Category
- Severity
- Affected object IDs
- Container IDs
- Room IDs
- Level
- Exact location
- Description
- Current measured value
- Required or recommended value
- Difference
- Measurement method
- Source and applicable edition
- Verification status
- Explanation
- Proposed correction
- Available alternatives
- Correction classification
- Estimated cost difference
- Affected dependent objects
- Whether professional review is required

Support these correction classifications:

1. Automatically correctable
2. Automatically correctable with user selection
3. Additional information required
4. Assisted redesign
5. Professional engineering required
6. Informational only

Do not represent professional engineering decisions as
automatically approved solutions.

============================================================
PHASE 2 — MANUAL AUTO-CORRECT BUTTONS
============================================================

Every individual actionable finding must have contextual buttons.

Provide:

[Show]
[Auto-Correct]
[Alternatives]
[Details]

For findings that cannot legitimately be automatically corrected,
replace Auto-Correct with an appropriate working action:

[Enter Missing Information]
[Select Product]
[Choose Foundation]
[Redesign Opening]
[Review Structural Options]
[Request Engineering Review]
[Review Source]
[Configure System]

No dead buttons, placeholder functionality or fake corrections.

Show must:

- Select the correct level
- Open the appropriate editor
- Zoom to the affected object
- Highlight all affected geometry
- Highlight obstructions
- Display clearance envelopes
- Show the actual measurement
- Show the required measurement
- Work in 2D, 3D and split view

Auto-Correct must be manually initiated.

Do not silently change existing user designs.

When clicked, calculate one or more valid solutions.

Display a visual preview showing:

- Existing geometry in red
- Proposed geometry in green
- Objects being moved
- Before and after dimensions
- Additional materials
- Estimated cost difference
- New dependencies
- Related findings that will be resolved
- Remaining limitations

Provide:

[Apply Correction]
[Next Alternative]
[Cancel]

After applying a correction:

- Update the actual project model
- Update 2D and 3D geometry
- Recalculate dependent quantities
- Refresh pricing
- Refresh construction information
- Revalidate the entire affected design
- Update all warning counts
- Invalidate stale PDF exports
- Preserve undo and redo
- Persist the corrected state through normal project saving

Only mark a finding resolved after the validator confirms
that the underlying condition has genuinely been corrected.

============================================================
PHASE 3 — AUTO-CORRECT ALL
============================================================

Add prominent buttons to the Checks panel and Build Plans dialog:

[Check Design]
[Auto-Correct All]
[Correct Selected]
[Undo Last Correction]

Add individual category correction controls.

Examples:

- Correct all furniture conflicts
- Correct all fixture clearances
- Complete electrical layout
- Complete HVAC layout
- Complete ventilation
- Correct room accessibility
- Correct door and window conflicts
- Complete missing construction selections

Auto-Correct All must:

1. Capture a complete project snapshot.
2. Perform a full validation.
3. Identify dependencies between findings.
4. Generate proposed corrections on a temporary model.
5. Resolve conflicts between proposed corrections.
6. Revalidate the proposed model.
7. Display the complete proposed change list.
8. Allow individual corrections to be excluded.
9. Recalculate the proposal when selections change.
10. Apply accepted changes as one atomic transaction.
11. Revalidate the final design.
12. Display resolved and unresolved findings.
13. Allow the entire operation to be undone.

Provide correction preferences:

- Minimal changes
- Preserve current layout
- Lowest estimated cost
- Maximum usable space
- Minimize structural modifications
- Maximize accessibility
- Balanced

Respect user locks on:

- Containers
- Walls
- Doors
- Windows
- Furniture
- Fixtures
- Appliances
- Electrical devices
- Plumbing
- HVAC equipment
- Structural information
- Room boundaries

Do not delete user-created objects to make a validation
warning disappear without specific user approval.

Prevent recursive correction loops, oscillating solutions,
duplicate equipment, stale previews and infinite retries.

Corrections must be deterministic and idempotent.

Running Auto-Correct All again on an already corrected design
must not keep moving objects or adding equipment.

If no valid solution exists, explain exactly why.

============================================================
PHASE 4 — CORRECT THE WIZARD GENERATORS
============================================================

The current wizard generates homes that immediately fail
their own validation rules.

Correct this at the generation level.

Every wizard must internally validate candidate designs before
presenting the finished design to the user.

Generate, validate, improve and revalidate candidate layouts.

Apply this to:

- Single-container homes
- Multiple-container homes
- Pinwheel homes
- Courtyard homes
- L-shaped homes
- U-shaped homes
- H-shaped homes
- Stacked homes
- Side-by-side homes
- Offset configurations
- Custom layouts
- All other existing templates

Provide wizard options for:

- Complete electrical layout
- Complete lighting layout
- Heating and cooling
- Bathroom exhaust
- Kitchen ventilation
- Smoke alarms
- Carbon monoxide alarm assumptions
- Plumbing
- Water heating
- Foundation planning
- Insulation
- Wall construction
- Ceiling construction
- Roofing
- Interior finishes
- Furniture
- Accessibility preferences
- Structural modification preferences

Default residential wizard designs should contain complete
preliminary building systems unless the user opts out.

Do not deliver a completed wizard design containing avoidable
critical geometry or fixture clearance violations.

If a requested combination cannot be generated successfully,
explain the constraints and offer alternative layouts.

Never suppress valid warnings to make the wizard appear successful.

============================================================
PHASE 5 — ROOM DETECTION AND SPACE OPTIMIZATION
============================================================

Correct room identification throughout the application.

The reference PDF identifies every scheduled space as "Room",
even though the validation engine recognizes individual bedrooms,
bathrooms, kitchen and laundry.

Use persistent room identifiers and semantic room classifications.

Support:

- Living room
- Great room
- Dining room
- Kitchen
- Primary bedroom
- Additional bedrooms
- Bathroom
- Half bathroom
- Laundry
- Utility room
- Mechanical room
- Hallway
- Entry hall
- Closet
- Pantry
- Office
- Other occupied spaces

Maintain correct room names across all reports and views.

Differentiate enclosed rooms from functional zones inside
open-plan spaces.

The reference design contains a 1,691.9-square-foot combined
space. Identify its functional zones and circulation areas
without inventing physical walls.

Detect and measure hallways even when they are part of a
larger open-plan area.

The existing report incorrectly states that no hallway exists
despite multiple circulation corridors.

Implement:

- Finished room area
- Gross room area
- Usable floor area
- Narrowest usable width
- Clear ceiling height
- Circulation area
- Furniture utilization
- Dead space
- Unusable corners
- Obstructed floor area
- Exterior versus interior space
- Courtyard exclusion
- Accurate polygon calculations with holes

Offer optional layout optimization suggestions for excessive
circulation space and poorly utilized areas.

Do not automatically shrink intentional open spaces.

============================================================
PHASE 6 — FINISHED DIMENSION ENGINE
============================================================

Create one authoritative dimensional model.

Differentiate:

- Nominal container dimensions
- Actual external dimensions
- Published internal dimensions
- Measured internal dimensions
- Corrugated wall depth
- Structural reinforcement
- Insulation
- Furring
- Framing
- Drywall
- Finished flooring
- Ceiling finishes
- Service cavities
- Ducts
- Beams
- Finished clear dimensions

All clearance and room usability measurements must use
the applicable finished surfaces.

The reference report shows bedroom widths around 7 feet
5-3/4 inches in one section and 7 feet 8-5/16 inches in
another section.

Identify whether this difference results from legitimate
finish allowances or inconsistent calculations.

Label both values clearly when appropriate.

Recalculate all affected measurements whenever an assembly,
insulation thickness or finish changes.

Do not apply finish allowances twice.

Keep internal geometric precision.

Improve displayed dimensions using appropriate architectural
rounding and tolerance rules.

Do not display a nominal 56-foot dimension as 55 feet
11-15/16 inches unless actual geometry requires it.

Distinguish real dimensional differences from floating-point
artifacts and nominal ISO dimensions.

Never round a failing clearance into a passing value.

============================================================
PHASE 7 — FURNITURE, FIXTURE AND ACCESSIBILITY CORRECTIONS
============================================================

Implement accurate collision and clearance calculations.

Use oriented geometry and actual object footprints.

Support arbitrary rotations and mirrored objects.

Check:

- Door swings
- Sliding door operation
- Pocket door cavities
- Window access
- Emergency escape access
- Furniture approach zones
- Cabinet doors
- Refrigerator doors
- Dishwasher doors
- Oven doors
- Washer and dryer access
- Appliance maintenance space
- Toilet clearances
- Shower access
- Bathtub access
- Vanity access
- Bed access
- Closet operation
- Hallway circulation
- Exterior door approach
- Mechanical equipment service access

The reference design has a closet obstructing both a pocket
door and a window in Bedroom 2.

Provide a correction that searches valid positions and
orientations for the closet while preserving its purpose.

Try corrections in this order where appropriate:

1. Move the conflicting item.
2. Rotate it.
3. Reposition adjacent movable objects.
4. Offer an equivalent smaller product.
5. Offer an alternative door configuration.
6. Offer an interior wall adjustment.
7. Offer a larger layout revision.

Do not resize real products arbitrarily.

Preserve minimum functional clearances.

Validate actual walkable routes from the entrance to rooms,
fixtures, appliances and required exits.

Account for body-width clearance instead of testing a
zero-width path through geometry.

============================================================
PHASE 8 — BATHROOM AUTOCORRECTION
============================================================

The reference design reports:

Bathroom 1 toilet side clearance:
10-3/16 inches.

Bathroom 2 toilet side clearance:
10-9/16 inches.

Bathroom 2 toilet front clearance:
20-3/4 inches.

The currently displayed rule references 15 inches from the
toilet centerline to side obstructions and 21 inches of
front clearance.

Verify applicable jurisdictional requirements before treating
these thresholds as authoritative.

Correct the geometry measurement engine to account for:

- Actual toilet centerline
- Fixture orientation
- Finished wall surfaces
- Adjacent fixtures
- Vanities
- Door operation
- Shower enclosures
- Usable front space

Implement automatic correction through fixture repositioning,
rotation and alternative layout generation.

If fixture movement alone cannot resolve the problem, propose
changes to partitions or fixture selections.

Recheck every fixture after every proposed change.

Do not solve one toilet clearance by violating shower,
vanity, doorway or hallway clearance.

Add optional recommended design margins above minimum
requirements to accommodate construction tolerances.

Separate recommended margins from mandatory requirements.

============================================================
PHASE 9 — ELECTRICAL DESIGN COMPLETION
============================================================

The current reference PDF contains an empty electrical section.

Implement and integrate preliminary electrical generation
for all residential wizard designs.

Include:

- Main electrical panel
- Receptacles
- Switches
- Lighting
- Exterior lighting
- Exterior receptacles
- Kitchen receptacles
- Bathroom receptacles
- Laundry connections
- Dedicated appliance circuits
- HVAC electrical connections
- Water heater connection
- Smoke alarms
- Conditional carbon monoxide alarms
- Exhaust fan connections
- Range hood connection
- Preliminary circuit assignments
- Preliminary panel schedule
- Preliminary load inventory
- Estimated wiring routes
- Material quantities
- Estimated cost

Use verified jurisdiction-specific requirements and adopted
electrical code editions.

Account for appropriate GFCI, AFCI and wet-location
requirements where applicable.

Avoid placing devices:

- Inside door openings
- Inside pocket door cavities
- Behind permanently obstructing objects
- Inside windows
- In inaccessible locations
- Outside their supporting surfaces

Preserve existing user-placed electrical equipment.

Use stable identifiers to prevent duplicate devices.

Provide individual automatic corrections for missing devices
and incomplete electrical coverage.

Distinguish preliminary electrical planning from engineered
circuit sizing, service sizing and installation approval.

============================================================
PHASE 10 — HVAC AND VENTILATION COMPLETION
============================================================

The current design contains no heating or cooling equipment.

The generated HVAC documentation describes ductless equipment
despite the only scheduled item being a dryer vent.

Correct the generation and documentation systems.

Support preliminary layouts for:

- Single-zone mini-splits
- Multi-zone mini-splits
- Ducted heat pumps
- Central HVAC
- Dedicated ventilation systems
- Bathroom exhaust
- Kitchen exhaust
- Dryer exhaust
- Condensate drainage

Include:

- Indoor units
- Outdoor units
- Zone assignments
- Refrigerant line routes
- Drainage routes
- Ventilation equipment
- Exterior termination points
- Electrical dependencies
- Maintenance clearances
- Equipment schedule
- Preliminary material quantities
- Estimated cost

Consider room connectivity, exterior exposure, windows,
orientation, climate, insulation, ceiling heights and
closed bedroom doors.

Do not assume that one indoor unit conditions every enclosed
room through closed doors.

Provide preliminary load estimates only where sufficient
data is available.

Clearly distinguish preliminary estimates from completed
Manual J, Manual S and applicable duct design calculations.

Add individual correction actions:

[Add Heating and Cooling]
[Add Bathroom Exhaust]
[Add Range Hood]
[Connect Outdoor Unit]
[Route Condensate]
[Complete Ventilation]

Verify that exhaust routes terminate outdoors and do not
terminate inside walls, ceilings or concealed cavities.

Do not count dryer exhaust as bathroom ventilation or
whole-house ventilation.

Do not describe equipment in the PDF unless it exists in
the project model.

============================================================
PHASE 11 — PLUMBING AND WATER SYSTEMS
============================================================

Improve preliminary plumbing layout generation and validation.

Include:

- Cold water
- Hot water
- Sanitary drainage
- Vent planning
- Water heater
- Shutoff valves
- Fixture connections
- Cleanout planning
- Exterior connections
- Sewer or septic connection assumptions
- Pipe routing
- Fittings
- Pipe lengths
- Insulation
- Material quantities
- Estimated costs

Detect:

- Disconnected fixtures
- Missing water supplies
- Missing drains
- Impossible pipe routes
- Routing through prohibited structural locations
- Missing vent information
- Conflicting elevations
- Insufficient available routing depth

Provide correction proposals for missing connections,
fixture grouping and conflicting routes.

Reconcile the plumbing fitting schedule with the material
takeoff.

The existing PDF contains a fitting schedule and later
claims fittings are not counted.

Clearly distinguish counted fittings, uncounted fittings,
estimated fittings and unknown quantities.

Do not invent verified drain slopes, vent sizing or pipe
sizing when required data is unavailable.

============================================================
PHASE 12 — STRUCTURAL DESIGN SCREENING AND ASSISTED REDESIGN
============================================================

The reference project removes approximately 99 percent
of six long container walls and approximately 96 percent
of four end walls.

All seven containers have structural modifications.

The application reports 24 openings without reinforcement.

Implement structural modification minimization in the wizard.

Provide structural layout preferences:

- Preserve maximum original steel
- Minimize full-length wall removals
- Minimize reinforcement cost
- Preserve open floor plan
- Balanced

Analyze:

- Individual opening dimensions
- Combined opening intervals
- Overlapping openings
- Remaining uninterrupted wall segments
- Corner posts
- Top and bottom rails
- Corner castings
- Adjacent structural modifications
- Stacked container support
- Unsupported offsets
- Load path continuity indicators
- Opening proximity to structural members

Offer assisted design alternatives:

- Smaller connecting openings
- Retained wall sections
- Multiple shorter openings
- Repositioned openings
- Alternative room arrangements
- Alternative container arrangements
- Reduced structural modification layouts

Display before and after steel removal percentages.

Show the estimated cost implications of each alternative.

Parse and distinguish:

- Individual openings
- Paired openings between adjacent containers
- Physical steel cuts
- Shared structural assemblies
- Reinforcement requirements

Prevent double-counting reinforcement and shared assemblies.

Do not automatically size structural beams, columns, welds,
anchors or reinforcement without a validated engineering
method and required project inputs.

Do not present conceptual reinforcement as approved.

Do not remove or suppress structural review requirements.

Separate the IBC simplified container comparison from actual
jurisdiction-specific adopted building code requirements.

Determine applicability before evaluating individual rules.

A multi-container structure outside a simplified method's
scope must be identified as requiring the appropriate
structural analysis.

============================================================
PHASE 13 — FOUNDATION, ENVELOPE AND ROOFING
============================================================

Add a foundation selection assistant supporting applicable
preliminary options such as:

- Slab on grade
- Engineered piers
- Continuous footing systems
- Crawlspace
- Other supported systems

Collect:

- Site location
- Soil information
- Flood information
- Grade
- Wind exposure
- Container configuration
- Available engineering information

Allow users to select planning assumptions.

Do not convert assumptions into verified engineering results.

Complete preliminary envelope and roofing information:

- Roof area
- Roof assembly
- Roof coating
- Roof slope assumptions
- Drainage direction
- Gutters
- Downspouts
- Flashing
- Container joints
- Waterproofing
- Exterior sealants
- Corrosion protection
- Thermal bridging
- Insulation
- Air sealing
- Vapor and moisture management

The reference PDF reports missing roof coating and drainage
information for all seven containers.

Calculate measurable quantities automatically.

Request missing assembly information when required.

Do not fabricate roof slopes or drainage designs.

============================================================
PHASE 14 — BUILDING CODE VALIDATION OVERHAUL
============================================================

The current application reports that all 27 Florida code rules
and all four model structural comparison rules are unverified.

This substantially reduces the usefulness of the checker.

Build a maintainable versioned rules registry.

Every rule must include:

- Jurisdiction
- Code family
- Edition
- Effective date
- Applicable permit date range
- Section
- Authoritative source URL
- Source provenance
- Applicability conditions
- Measurement method
- Units
- Thresholds
- Exceptions
- Required model inputs
- Verification status
- Last review date
- Regression tests

Inspect the actual adopted authoritative sources.

Verify edition selection against the permit application date.

Account for local amendments where supported.

Do not rely on search engine excerpts as authoritative
verification.

Do not automatically mark computer-extracted rules as
human-reviewed.

Do not require every ordinary homeowner to independently
verify every code rule before the application can provide
useful preliminary screening.

Separate:

- Verified deterministic checks
- Provisional design screening
- Unverified source transcriptions
- Missing product information
- Unknown applicability
- Not applicable
- Professional review required

Allow provisional measurements and improvement suggestions
without representing them as definitive code compliance.

Improve screening for:

- Habitable room area
- Finished minimum widths
- Ceiling height
- Emergency escape openings
- Exit doors
- Hallway widths
- Stairways
- Guards
- Handrails
- Smoke alarms
- Carbon monoxide alarms
- Plumbing fixture clearances
- Shower dimensions
- Natural light
- Ventilation
- Bathroom exhaust
- Heating
- Applicable energy requirements
- Other supported residential requirements

Never use nominal window dimensions as verified net clear
egress dimensions.

Never use nominal door dimensions as verified clear opening
dimensions.

Never use total window area as verified glazing or openable
area.

Add product specification fields for actual clear dimensions,
glazing area, operable area and relevant product ratings.

Provide correction actions for missing product data.

Preserve all professional-review and permitting disclaimers.

============================================================
PHASE 15 — BLUEPRINT AND PDF QUALITY OVERHAUL
============================================================

Improve all generated blueprint sheets.

The current floor plan has overlapping annotations, generic
room names and insufficient interior dimensions.

Implement:

- Vector-based architectural linework
- Consistent line weights
- Professional dimension strings
- Finished interior dimensions
- Exterior dimensions
- Opening locations
- Wall offsets
- Room names
- Room areas
- Room identifiers
- Container identifiers
- Door and window identifiers
- Fixture identifiers
- Section references
- Elevation references
- Drawing legends
- Scale bars
- North arrows
- Consistent title blocks
- Revision information
- Project information

Implement annotation collision detection.

Prevent text from overlapping:

- Furniture
- Wall lines
- Fixtures
- Dimension strings
- Other labels
- Drawing borders
- Title blocks

Use leader lines and external callouts where needed.

Create enlarged bathroom and kitchen plans when required
for readability.

Automatically create additional sheets when drawing density
exceeds a readable threshold.

Include separate sheets where appropriate for:

- Architectural floor plans
- Dimensioned floor plans
- Furniture plans
- Container placement
- Container modifications
- Interior partitions
- Foundation planning
- Roof planning
- Electrical layouts
- Lighting layouts
- Plumbing supplies
- Drainage
- HVAC
- Ventilation
- Reflected ceiling plans
- Door schedules
- Window schedules
- Room schedules
- Material schedules

Ensure printed drawing geometry matches the stated scale.

Verify physical PDF page size and scale mathematically.

Remove empty or misleading system sheets.

If a requested system is missing, present a clear incomplete
system notice and provide the correction action before export.

Improve the 3D export views:

- Accurate geometry
- Consistent materials
- Appropriate lighting
- Correct roof visibility
- Correct ceiling visibility
- No clipping
- No floating furniture
- No missing walls
- No z-fighting
- Suitable resolution for printing

All exported views must come from the actual saved design.

============================================================
PHASE 16 — COST ESTIMATOR AND MATERIAL TAKEOFF
============================================================

The current reference estimate is $322,950 but excludes
several major construction systems.

Create a clearer estimate with separate categories for:

- Containers
- Delivery
- Crane and placement
- Site preparation
- Foundation
- Structural modifications
- Reinforcement allowances
- Welding
- Corrosion protection
- Roofing
- Waterproofing
- Insulation
- Interior framing
- Drywall
- Flooring
- Painting
- Doors
- Windows
- Electrical
- Plumbing
- HVAC
- Ventilation
- Appliances
- Cabinetry
- Countertops
- Bathroom fixtures
- Utility connections
- Engineering
- Permits
- Labor
- Equipment
- Contractor overhead
- Contractor profit
- Taxes
- Contingency
- Other project-specific costs

Distinguish:

- Measured quantities
- Calculated quantities
- Estimated quantities
- Allowances
- User-entered quotes
- Unknown costs
- Excluded costs

Provide:

- Known subtotal
- Preliminary construction estimate
- Estimated all-in project cost where supportable
- Low, expected and high ranges
- Cost per gross square foot
- Cost per finished usable square foot
- Missing cost categories
- Estimate completeness

Never represent an unknown cost as zero.

Do not present unsupported regional pricing as current
verified supplier pricing.

Add regional pricing configuration with source dates.

Correct duplicate quantities and inconsistent waste factors.

When a correction is proposed, calculate the incremental
material and cost difference.

When a correction is accepted, update every affected estimate
and material schedule.

============================================================
PHASE 17 — VALIDATION USER INTERFACE
============================================================

Replace excessively long repetitive validation output with
a professional grouped interface.

Provide a summary containing:

- Critical design issues
- Correctable issues
- Missing information
- Engineering review
- Recommendations
- Unverified rules
- Passed checks
- Not applicable

Add filters:

- All
- Auto-correctable
- Critical
- By room
- By container
- By level
- By system
- Engineering
- Missing information
- Resolved

Group repeated findings while retaining access to each
individual affected object.

For example:

Structural wall modifications — 22 affected walls

Expand to show every wall, its measurements, its location
and available correction options.

Avoid ambiguous duplicate labels such as "Hall, east wall".

Always include container IDs and unique room identifiers.

Add a persistent correction history showing:

- Original finding
- Original measurement
- Applied correction
- Updated measurement
- Cost difference
- Date
- Result
- Undo capability

Add a design readiness dashboard showing:

- Geometry completeness
- Space planning completeness
- Electrical completeness
- Plumbing completeness
- HVAC completeness
- Construction information completeness
- Cost estimate completeness
- Documentation completeness
- Outstanding professional review

Use transparent scoring calculations.

Do not label a project 100 percent code compliant,
structurally approved, permit ready or construction ready
based solely on automated screening.

============================================================
PHASE 18 — EXPORT PRECHECK
============================================================

Before generating build plans, automatically run a current
validation against the exact project revision being exported.

Display:

- Critical unresolved issues
- Automatically correctable issues
- Missing systems
- Missing specifications
- Outstanding engineering
- Cost exclusions

Provide:

[Auto-Correct All]
[Review Issues]
[Export Preliminary Plans]
[Cancel]

Continue allowing preliminary exports with appropriate
warnings.

Include a clear first-page status summary in the PDF.

Include a correction and outstanding-items report.

Prevent stale validation results from being included in
a newly exported PDF.

Every sheet, schedule, material quantity and estimate must
reference the same immutable export snapshot.

============================================================
PHASE 19 — TESTING AND REGRESSION REQUIREMENTS
============================================================

Create comprehensive automated tests.

Use the seven-container three-bedroom pinwheel design as a
regression fixture.

Reproduce the original findings before correcting them.

Test:

- Missing electrical devices
- Missing HVAC equipment
- Missing exhaust fans
- Missing kitchen exhaust
- Missing alarms
- Both toilet side clearance failures
- Bathroom 2 front clearance failure
- Bedroom 2 closet and door conflict
- Bedroom 2 closet and window conflict
- Hallway detection
- Finished room dimensions
- Generic room name failures
- Structural opening calculations
- Paired container openings
- Missing reinforcement information
- Foundation selection
- Roofing quantities
- Plumbing quantities
- Cost exclusions
- PDF consistency

Add boundary tests immediately below, equal to and above
each supported numeric threshold.

Test metric and imperial units.

Test rotated containers, mirrored designs, stacked designs,
concave spaces, courtyards and irregular layouts.

Test every available wizard template.

Generate randomized valid and deliberately invalid layouts
with reproducible seeds.

Verify:

- Corrections genuinely remove the targeted finding.
- Corrections do not introduce new critical violations.
- Locked objects remain unchanged.
- User-created equipment is preserved.
- Repeated corrections do not duplicate objects.
- Undo restores the original model.
- Redo restores the corrected model.
- Save and reload preserve corrections.
- PDF exports match the corrected design.
- Cost and quantities match the corrected design.
- 2D and 3D geometry remain synchronized.
- No stale references remain after object replacement.
- Cancellation leaves the project untouched.
- Failed transactions roll back completely.

Run browser-based end-to-end testing.

Test desktop and mobile layouts.

Test signed-in and supported guest workflows.

Generate actual PDFs for representative designs.

Render every generated PDF page to images and inspect for:

- Clipping
- Overlapping text
- Missing geometry
- Empty drawings
- Broken dimensions
- Incorrect scales
- Incorrect room names
- Incorrect page references
- Missing legends
- Table overflow
- Inconsistent quantities
- Incorrect equipment descriptions

Use automated PDF text extraction, geometry assertions,
visual regression tests and manual visual inspection.

Run all existing tests, linting, type checking and production
builds.

Fix introduced regressions.

Do not weaken tests or disable existing validation rules
to obtain passing results.

============================================================
PHASE 20 — PERFORMANCE, COMPATIBILITY AND RELIABILITY
============================================================

Keep validation responsive on large projects.

Use spatial indexing, incremental validation, caching and
background processing where appropriate.

Provide progress indicators and cancellation for expensive
correction searches.

Validate imported project data and numeric inputs.

Reject invalid coordinates, impossible dimensions, NaN,
infinite values and malformed geometry.

Protect against excessive correction search complexity.

Maintain backward compatibility with existing saved projects.

Implement versioned migrations if required.

Preserve original project data during migration.

Keep all project permissions and existing security controls
intact.

============================================================
FINAL ACCEPTANCE CRITERIA
============================================================

The reference wizard design must be capable of producing,
through wizard generation or manually initiated corrections:

- Zero avoidable furniture collisions.
- Zero avoidable fixture clearance failures.
- Zero avoidable door and window obstructions.
- Correctly identified bedrooms, bathrooms and hallways.
- A complete preliminary electrical layout.
- A complete preliminary heating and cooling layout.
- Bathroom exhaust for both bathrooms.
- Kitchen exhaust.
- Preliminary alarm coverage.
- Accurate finished dimensions.
- Consistent room schedules.
- Consistent equipment schedules.
- Consistent cost estimates and material takeoffs.
- Readable, accurately scaled architectural drawings.
- Individual working correction actions.
- Working Auto-Correct All.
- Working preview, cancellation, undo and redo.
- Accurate outstanding engineering requirements.

Where a solution cannot be safely or legitimately determined,
provide a specific explanation and the next appropriate action.

Do not claim structural approval or guaranteed code compliance.

Do not fabricate missing product or engineering specifications.

Do not remove legitimate findings simply to achieve zero errors.

FINAL DELIVERABLES

After implementing everything, provide:

1. Root causes identified.
2. Files and components changed.
3. Implemented correction actions.
4. Before and after validation counts.
5. Before and after cost estimates.
6. Before and after reference floor plan screenshots.
7. Updated reference PDF.
8. Automated test results.
9. Browser and visual verification results.
10. Remaining limitations.
11. Outstanding engineering decisions.
12. Updated version and build number.
13. Commit identifiers.

Continue implementation and testing until all achievable
acceptance criteria are satisfied.

Do not stop at a mockup, scaffold, partial implementation
or untested solution.
```
