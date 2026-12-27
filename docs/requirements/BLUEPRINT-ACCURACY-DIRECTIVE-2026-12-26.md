# Blueprint, construction plan and validation directive (owner, 2026-12-26)

Verbatim. Progress: [../BLUEPRINT-ACCURACY-CHECKLIST.md](../BLUEPRINT-ACCURACY-CHECKLIST.md).

```text
Continue development of Contain3r. Perform a comprehensive audit,
correction and enhancement of the entire blueprint, construction
plan, engineering validation and PDF generation system.

Implement the changes directly in the existing codebase. Do not
stop after providing recommendations or an implementation plan.

IMPORTANT REQUIREMENTS

- Apply every correction globally to ALL designs, including existing
  saved designs, templates, imported designs and future designs.
- Do not hardcode corrections for individual designs.
- Inspect the current implementation before making changes.
- Preserve existing functionality and user data.
- Do not duplicate functionality already implemented.
- Improve existing systems wherever practical.
- Maintain backward compatibility and provide database migrations
  where necessary.
- Do not change a user's design automatically without permission.
- Provide proposed corrections with previews and undo capability.
- Complete development, testing, regression testing and verification.
- Update the version, build number, changelog and documentation.
- Follow existing repository conventions.

REFERENCE DESIGN

Use the following previously generated construction package as a
regression test and example of the issues that need investigation.

Design: Pinwheel courtyard home (eight 40-foot high cubes)
Revision: 1
Generated: December 24, 2026
Version: 0.10.0-dev
Build: 70
Commit: 601f321
Containers: 8
Floors: 1
PDF pages: 76
Drawing sheets: 19
Estimated construction cost: $387,970
Estimated range: $173,420 - $716,220

Locate the equivalent design in the existing application, database
or templates. If unavailable, create a test fixture representing it.

The reference design is a test case. The underlying fixes must apply
universally.

============================================================
1. SINGLE SOURCE OF TRUTH FOR ALL GEOMETRY
============================================================

Audit and correct the geometry calculation system.

Create or consolidate a centralized geometry engine that provides
consistent data to:

- 2D editor
- 3D editor
- 3D walkthrough
- Floor plans
- Container layouts
- Elevations
- Cross sections
- Structural drawings
- Electrical drawings
- Plumbing drawings
- HVAC drawings
- Construction details
- Material takeoffs
- Cut lists
- Cost estimates
- Code compliance checks
- PDF exports
- All other supported exports

Every output must derive from the same validated design snapshot.

Eliminate independent calculations that can produce conflicting
measurements between drawings and schedules.

Use consistent internal units with adequate precision. Convert and
round only for display.

Support imperial and metric measurements without accumulating
conversion errors.

Validate:

- Container positioning
- Rotation
- Mirroring
- Stacking
- Shared walls
- Partial wall removal
- Overlapping geometry
- Intersections
- Corner posts
- End frames
- Structural rails
- Floor elevations
- Roof elevations
- Wall thickness
- Interior framing
- Finished surface dimensions
- Multi-level alignment
- Custom container dimensions

Add automated dimensional consistency checks before exporting.

============================================================
2. FIX DIMENSIONAL ACCURACY AND ROUNDING
============================================================

The reference design displays dimensions including:

- 55'-11 15/16" overall
- 24'-0 1/16" courtyard
- 39'-5 11/16" wall removals
- 8'-10 1/4" interior heights
- 7'-8 5/16" interior widths

Investigate whether these represent accurate modeled dimensions,
ISO conversions, manufacturer dimensions, floating-point errors,
incorrect offsets or display rounding.

Do not blindly round everything to nominal dimensions.

Clearly distinguish:

- Nominal container dimensions
- Actual exterior dimensions
- Actual interior dimensions
- Structural opening dimensions
- Rough framing dimensions
- Finished clear dimensions
- Field-verified dimensions

Support configurable drawing precision.

Ensure dimension chains reconcile with overall dimensions within
the documented tolerance.

Prevent cumulative rounding errors.

Show both nominal and actual dimensions where useful.

Include dimensions for:

- Overall building
- Individual containers
- Courtyards
- Individual rooms
- Interior partitions
- Door and window locations
- Opening widths and heights
- Window sill heights
- Wall offsets
- Floor elevations
- Ceiling heights
- Structural clearances
- Foundation locations
- Utility penetrations

Every opening must have a reproducible location referenced to a
defined physical datum.

============================================================
3. CORRECT SQUARE FOOTAGE AND ROOM CALCULATIONS
============================================================

The reference room schedule contains generic "Room" labels and a
1,899.2-square-foot irregular room with bounding dimensions of
approximately 55'-7" x 55'-8".

Investigate all room detection and polygon calculations.

Ensure exterior courtyards and unoccupied spaces cannot be counted
as interior living space.

Use actual polygon areas, including holes, exclusions and irregular
shapes. Never use bounding-box area as occupied floor area.

Calculate and display separately:

- Gross container floor area
- Building footprint
- Enclosed floor area
- Conditioned floor area
- Finished usable floor area
- Habitable floor area
- Interior partition area
- Exterior wall assembly area
- Courtyard area
- Deck and patio area
- Covered exterior area
- Storage and mechanical area
- Per-floor totals
- Total building area

For the eight-container reference design, independently reconcile
the nominal 2,560-square-foot container floor area against actual
modeled dimensions and finished usable area.

Prevent double-counting shared walls, intersecting containers,
openings, stairwells and overlapping spaces.

Preserve user-defined room names.

Automatically identify and label rooms where practical:

- Kitchen
- Dining room
- Living room
- Great room
- Primary bedroom
- Additional bedrooms
- Bathrooms
- Laundry
- Utility room
- Mechanical room
- Closets
- Hallways
- Pantry
- Office
- Courtyard

Allow users to override room classifications.

Support multiple functional zones within an open floor plan without
double-counting their areas.

Display irregular room dimensions accurately and identify minimum
clear widths where relevant.

============================================================
4. ACCOUNT FOR REAL FINISHED INTERIOR DIMENSIONS
============================================================

The existing drawings appear to use typical raw container interior
dimensions in multiple locations.

Implement a complete configurable construction assembly system.

Include:

- Existing container steel
- Corrugation depth
- Existing container flooring
- Floor removal or retention
- Subfloor
- Floor insulation
- Finished flooring
- Wall framing
- Wall insulation
- Continuous insulation
- Thermal breaks
- Service cavities
- Drywall
- Interior finishes
- Ceiling framing
- Ceiling insulation
- Ceiling finishes
- Plumbing chases
- Electrical chases
- HVAC chases
- Structural beams and columns
- Soffits and dropped ceilings
- Exterior cladding

Recalculate actual finished room width, length, height and usable
area whenever an assembly changes.

Show raw and finished dimensions in the user interface.

Identify localized reductions in ceiling height caused by beams,
ductwork, framing or other obstructions.

Update 2D drawings, 3D models, walkthroughs, material quantities,
estimates and compliance checks immediately.

Add warnings when selected assemblies create insufficient usable
space or clearance.

============================================================
5. STRUCTURAL OPENINGS AND WALL REMOVALS
============================================================

The reference design reports:

- All eight containers have structural modifications.
- Multiple approximately 39.48-foot wall removals.
- Approximately 99% removal of several long walls.
- 23 structural openings without reinforcement entered.
- Multiple large openings requiring engineering.
- No completed steel fabrication schedule.

Audit the entire structural modification system.

For every steel modification, track:

- Unique opening ID
- Container ID
- Wall identification
- Wall orientation
- Opening location
- Opening width
- Opening height
- Opening elevation
- Remaining wall segments
- Percentage removed
- Remaining structural components
- Corner post conflicts
- Top rail conflicts
- Bottom rail conflicts
- Adjacent opening conflicts
- Shared-wall relationships
- Reinforcement status
- Engineering status

Ensure a shared opening is represented consistently across both
affected container walls.

Distinguish the physical opening, individual steel cuts and
reinforcement assemblies to prevent double-counting.

Detect:

- Full-length wall removal
- Excessive wall removal
- Unsupported openings
- Interrupted load paths
- Disconnected structural components
- Unsupported upper containers
- Misaligned supports
- Conflicts between reinforcement and doors or windows
- Structural conflicts with plumbing and HVAC penetrations

Add configurable engineer-provided reinforcement assemblies,
including beams, columns, plates, connections and bracing.

Allow engineering drawings and specifications to be attached to
individual modifications.

Display approved or entered reinforcement in:

- Floor plans
- Structural plans
- Elevations
- Cross sections
- 3D views
- Steel schedules
- Material takeoffs
- Cost estimates

Do not invent structural member sizes, welding specifications or
load capacities.

Provide conceptual reinforcement placeholders and clearly identified
budget allowances when engineering data is unavailable.

Never classify an unresolved structural assembly as approved,
fabrication-ready or construction-ready.

============================================================
6. FOUNDATION AND SITE PLANS
============================================================

The reference design reports that no foundation is selected while
the estimate includes a foundation allowance.

Implement or complete configurable foundation support for:

- Slab-on-grade
- Piers
- Footings
- Grade beams
- Crawlspace
- Helical piles
- Engineered custom foundations
- Other existing supported foundation types

Include:

- Foundation footprint
- Container corner locations
- Intermediate support locations
- Foundation reference grid
- Anchor locations
- Finished floor elevation
- Grade elevation
- Utility penetrations
- Drain locations
- Foundation-to-container interfaces
- Site drainage
- Access and placement considerations

Provide site-specific inputs for:

- Project location
- Jurisdiction
- Soil information
- Geotechnical reports
- Flood zone
- Design flood elevation
- Wind criteria
- Exposure category
- Seismic criteria
- Snow loads where applicable
- Frost depth where applicable
- Site slope
- Setbacks
- Easements
- Utility availability

Generate conceptual foundation plans from available geometry and
clearly distinguish unverified assumptions from engineered inputs.

Do not invent reinforcement schedules, footing sizes, anchor sizes
or soil-bearing capacities.

Separate foundation assumptions from measured quantities and
approved engineering specifications.

============================================================
7. ROOFING, WATERPROOFING AND DRAINAGE
============================================================

The reference package identifies missing roofing, drainage,
weatherproofing and insulation information.

Implement configurable roofing assemblies including:

- Existing container roof
- Protective coatings
- Membrane roofing
- Secondary pitched roof
- Single-slope roof
- Gable roof
- Other supported roof configurations

Include:

- Roof slopes
- Drainage direction
- Roof elevations
- Gutters
- Downspouts
- Scuppers
- Flashing
- Roof penetrations
- Container seam sealing
- Exterior wall interfaces
- Door and window flashing
- Structural opening weatherproofing
- Corrosion protection
- Condensation control
- Courtyard drainage

Identify potential water collection areas and unresolved drainage
paths.

Ensure courtyard designs have an explicit drainage strategy.

Prevent roof area from automatically including open courtyards
unless a roof actually covers them.

Calculate quantities based on actual selected roof geometry,
including slopes, overhangs and openings.

Generate roof plans and relevant cross sections.

============================================================
8. INSULATION AND BUILDING ENVELOPE
============================================================

Implement or complete insulation and envelope configuration.

Support:

- Closed-cell spray foam
- Open-cell spray foam
- Rigid insulation
- Mineral wool
- Fiberglass
- Continuous exterior insulation
- Hybrid assemblies
- Custom assemblies

Track:

- Material thickness
- Documented thermal performance
- Wall, ceiling and floor assemblies
- Thermal bridging through steel
- Air sealing
- Vapor control
- Moisture management
- Condensation risk indicators
- Required protective coverings
- Climate-specific considerations

Do not assume nominal insulation R-value represents whole-assembly
performance.

Recalculate finished interior dimensions, material quantities and
costs when insulation changes.

Include building-envelope sections and detail references in the
blueprints.

============================================================
9. DOORS, WINDOWS, EGRESS AND ACCESSIBILITY
============================================================

Audit all door and window logic.

Track separately:

- Product dimensions
- Rough opening
- Structural opening
- Finished opening
- Actual clear opening
- Net clear opening area
- Sill height
- Head height
- Swing direction
- Sliding operation
- Pocket-door cavity
- Fixed versus operable glazing
- Glazing area
- Openable ventilation area
- Product specifications

Never treat the entire window frame area as usable emergency egress
or ventilation area.

A fixed picture window must not automatically qualify as an
operable emergency escape opening.

Check every applicable sleeping room individually.

Validate:

- Emergency escape and rescue openings
- Exit paths
- Door clear widths
- Door swing conflicts
- Hallway widths
- Furniture conflicts
- Bathroom fixture clearances
- Appliance access
- Kitchen circulation
- Stair clearances
- Headroom
- Accessible routes when applicable
- Exterior landing requirements
- Courtyard escape paths
- Pocket door conflicts with utilities and framing

Implement physical clearance checks using finished geometry.

Do not give a passing result when product-specific measurements
are missing.

============================================================
10. ELECTRICAL PLANS
============================================================

The reference electrical schedule shows 22 circuits and 26 breaker
spaces. Verify these dynamically against the design.

Audit and complete:

- Electrical service location
- Meter location
- Main panel
- Subpanels
- Circuit assignments
- Breaker pole counts
- Breaker spaces
- Circuit numbering
- Receptacles
- Lighting
- Switches
- Multiway switching
- Dedicated appliance circuits
- Kitchen circuits
- Bathroom circuits
- Laundry
- Water heating
- HVAC equipment
- Exterior equipment
- Smoke alarms
- Carbon monoxide alarms
- GFCI protection indicators
- AFCI protection indicators
- Weather-resistant equipment
- Grounding and bonding
- Steel container bonding
- Panel working clearances
- Utility penetrations

Provide connected-load and demand calculation capabilities based
on documented equipment inputs and applicable verified rules.

Distinguish estimated loads from verified equipment ratings.

Reconcile every electrical symbol with its circuit, panel schedule,
material takeoff and estimate.

Detect orphaned devices, duplicate circuit assignments, missing
connections and insufficient modeled panel capacity.

Generate electrical plans, device schedules and conceptual routing
diagrams.

Do not represent schematic wiring lengths as exact installed wire
quantities.

============================================================
11. PLUMBING AND DRAINAGE
============================================================

Audit and complete plumbing functionality.

Include:

- Hot and cold water distribution
- Water service entry
- Water heater
- Shutoff valves
- Fixture connections
- Drainage
- Waste piping
- Venting
- Cleanouts
- Traps
- Sewer connection
- Septic connection
- Exterior hose connections
- Roof vent penetrations
- Floor penetrations
- Under-slab plumbing
- Condensate drainage

Validate:

- Fixture connectivity
- Missing supply connections
- Missing drainage connections
- Missing vent information
- Pipe routing conflicts
- Available drainage elevation
- Slope feasibility
- Conflicts with steel and foundation components
- Maintenance accessibility
- Hot water availability

Generate separate supply and DWV diagrams where appropriate.

Provide plumbing riser or isometric diagrams from actual modeled
connections.

Distinguish schematic routing, measured routing and professionally
specified pipe sizes.

Calculate pipe lengths using actual three-dimensional paths where
available.

Never claim drainage feasibility when required elevation or slope
information is missing.

============================================================
12. HVAC AND VENTILATION
============================================================

Implement or enhance:

- Mini-split systems
- Multi-zone mini-splits
- Ducted systems
- Indoor air handlers
- Outdoor condensers
- Refrigerant lines
- Condensate drains
- Electrical requirements
- Equipment clearances
- Fresh-air ventilation
- Bathroom exhaust
- Kitchen exhaust
- Dryer exhaust
- Mechanical ventilation systems
- Dehumidification considerations

Support room-by-room heating and cooling load inputs.

Account for:

- Climate
- Orientation
- Window properties
- Insulation
- Steel thermal bridging
- Ceiling height
- Room volume
- Occupancy assumptions
- Solar exposure
- Air leakage assumptions

Provide preliminary estimates only when inputs are sufficient.

Clearly distinguish preliminary estimates from professional
Manual J, Manual S and Manual D calculations.

Detect enclosed rooms without a documented conditioning or
air-transfer strategy.

Do not assume one mini-split automatically conditions multiple
rooms separated by closed doors.

Verify exhaust routing terminates appropriately outside.

============================================================
13. BUILDING CODE AND COMPLIANCE ENGINE
============================================================

The existing reference package includes unverified code rules,
search-excerpt references and numerous "Compare yourself" results.

Replace incomplete or unreliable rule handling with a versioned,
jurisdiction-aware compliance system.

Support configurable:

- Country
- State
- County
- Municipality
- Occupancy type
- Project type
- Permit application date
- Adopted code editions
- Local amendments
- Climate zone
- Applicable electrical code
- Applicable plumbing code
- Applicable mechanical code
- Applicable energy code

Prioritize Florida and Jacksonville/Duval County support while
maintaining a generic architecture for other jurisdictions.

Verify applicable requirements against authoritative current
sources. Do not assume a model code has been adopted locally.

Do not rely on search-result excerpts as verified code rules.

Each implemented rule must record:

- Rule ID
- Code edition
- Section
- Jurisdiction
- Effective dates
- Authoritative source
- Verification status
- Required inputs
- Measured values
- Applicable threshold
- Calculation method
- Result
- Explanation
- Suggested corrective action

Use explicit result states:

PASS
FAIL
WARNING
MISSING INFORMATION
NOT APPLICABLE
NOT VERIFIED
PROFESSIONAL REVIEW REQUIRED

Never convert missing information into a pass.

Never claim overall code compliance solely because the implemented
checks passed.

Provide a coverage report showing what has and has not been checked.

Respect source licensing and do not reproduce protected code text
without authorization.

============================================================
14. BLUEPRINT AND PDF DRAWING QUALITY
============================================================

Rework the blueprint generator to produce consistent professional
architectural drafting output.

The reference PDF contains malformed character rendering such as
"40?" in place of foot symbols and corrupted navigation arrows.

Fix all character encoding and font embedding issues.

Ensure correct rendering of:

- Feet and inch symbols
- Fractions
- Degree symbols
- Multiplication symbols
- Arrows
- Architectural symbols
- Unicode characters
- Copyright symbols
- User-entered project names

Implement:

- Embedded fonts
- Vector geometry wherever possible
- Consistent line weights
- Consistent text sizes
- Professional dimension strings
- Extension lines
- Leader lines
- Door swings
- Window symbols
- Section markers
- Detail references
- Grid references
- North arrows
- Graphic scale bars
- Legends
- Revision blocks
- Sheet numbers
- Project information
- Drawing dates
- Drawing status
- Page numbers
- Consistent title blocks

Automatically prevent:

- Overlapping labels
- Overlapping dimensions
- Clipped text
- Truncated tables
- Text outside drawing boundaries
- Text covering critical geometry
- Duplicate dimension strings
- Invisible symbols
- Blank drawing sheets
- Incorrect page references
- Incorrect scale labels
- Drawing content extending into title blocks

Implement intelligent label placement and automatic drawing layout.

Split crowded drawings across additional sheets when needed.

Support common architectural sheet sizes and the existing ANSI
sheet sizes.

Verify printed scale mathematically using the PDF page dimensions
and rendered geometry.

Include print-at-100-percent guidance on scaled sheets.

Ensure fit-to-page exports are clearly identified when scale cannot
be preserved.

Maintain a clear distinction between drawing sheet count and total
PDF page count.

============================================================
15. COMPLETE DRAWING PACKAGE
============================================================

Generate applicable sheets based on the design and available data.

Organize the package using consistent disciplines and numbering.

GENERAL

- Cover sheet
- Project information
- Drawing index
- Design assumptions
- Area calculations
- General notes
- Outstanding issues
- Revision history

SITE

- Site plan
- Building placement
- Grading and drainage concept
- Utility connection plan

ARCHITECTURAL

- Dimensioned floor plans
- Furniture plans
- Room identification
- Reflected ceiling plans
- Roof plans
- Exterior elevations
- Interior elevations
- Courtyard elevations
- Building sections
- Wall sections
- Door and window schedules
- Finish schedules
- Accessibility details where applicable

STRUCTURAL

- Container identification and placement
- Foundation layout
- Support locations
- Container modification plans
- Individual container elevations
- Opening schedules
- Reinforcement schedules
- Connection references
- Structural framing
- Outstanding engineering items

ELECTRICAL

- Lighting plans
- Power plans
- Electrical schedules
- Panel schedules
- Conceptual single-line diagrams

PLUMBING

- Water supply
- Drainage, waste and vent
- Underfloor and under-slab plumbing
- Fixture schedules
- Riser diagrams

MECHANICAL

- HVAC equipment layout
- Ventilation
- Exhaust
- Refrigerant routing
- Condensate routing
- Equipment schedules

CONSTRUCTION

- Assembly details
- Insulation
- Waterproofing
- Roofing
- Material schedules
- Cut lists
- Construction sequencing
- Inspection checklist

Do not fabricate missing engineering details.

When required information is unavailable, identify the missing
information on the applicable sheet and in the readiness report.

Allow users to export:

- Complete package
- Individual disciplines
- Individual sheets
- Contractor-specific packages
- Engineering review package
- Material purchasing package
- Preliminary budget package

============================================================
16. MATERIAL TAKEOFF AND CUT LIST CORRECTIONS
============================================================

Audit every quantity calculation.

Include applicable:

- Containers
- Structural steel
- Reinforcement assemblies
- Framing lumber
- Metal studs
- Drywall
- Sheathing
- Flooring
- Insulation
- Trim
- Doors
- Windows
- Fasteners
- Adhesives
- Sealants
- Waterproofing
- Roofing
- Concrete
- Foundation materials
- Electrical materials
- Plumbing materials
- HVAC materials
- Paint and coatings
- Corrosion protection
- Consumables

Deduct openings appropriately.

Prevent duplicate shared-wall quantities.

Account for actual framing layouts, sheet dimensions, orientation,
cut waste and reusable offcuts.

Implement configurable waste factors by material category.

Verify:

- Required quantity
- Waste quantity
- Purchasing quantity
- Stock length
- Package size
- Units
- Cut dimensions
- Kerf where applicable
- Remaining material
- Material source
- Price source
- Measurement status

Ensure no cut exceeds its source stock size.

Ensure cut-list totals reconcile with purchasing quantities.

Separate measured materials, estimated materials, allowances and
missing specifications.

Do not generate fabrication-ready steel cut lists for unresolved
engineering assemblies.

============================================================
17. COST ESTIMATOR ACCURACY
============================================================

Audit the $387,970 reference estimate and the underlying estimator.

Verify every quantity, rate, extension, subtotal, percentage and
overall total.

Reconcile the estimate with the material takeoff.

Support separate costs for:

- Containers
- Delivery
- Crane and placement
- Site preparation
- Surveying
- Geotechnical work
- Foundation
- Excavation
- Engineering
- Architectural services
- Permits
- Impact fees
- Structural modifications
- Steel reinforcement
- Welding
- Corrosion protection
- Roofing
- Waterproofing
- Insulation
- Interior framing
- Doors and windows
- Electrical
- Plumbing
- HVAC
- Utility connections
- Septic
- Well
- Interior finishes
- Cabinetry
- Appliances
- Labor
- Equipment rental
- Taxes
- Contractor overhead
- Contractor profit
- Contingency
- Optional land acquisition
- Optional landscaping and exterior improvements

Prevent double-counting bundled material and installation rates.

Clearly identify included and excluded costs.

Support:

- DIY
- Partial DIY
- Contractor-built
- Turnkey construction
- Regional pricing
- User-provided pricing
- Supplier quotes
- Custom labor rates

Track price source, location, currency and date.

Display separate cost-per-square-foot calculations for gross
container area and finished conditioned living area.

Provide low, expected and high estimates with a clear explanation
of the assumptions.

Missing quantities must never silently become zero-cost items.

Distinguish incomplete estimates from complete estimates.

============================================================
18. CROSS-DISCIPLINE CONFLICT DETECTION
============================================================

Implement centralized three-dimensional conflict detection.

Check for conflicts between:

- Structural beams and windows
- Structural columns and doors
- Structural members and HVAC equipment
- Plumbing and floor framing
- Drain lines and foundations
- Electrical devices and pocket doors
- Plumbing and pocket doors
- HVAC ducts and beams
- Ceiling fixtures and structural members
- Cabinetry and windows
- Furniture and door swings
- Appliances and required access
- Equipment and service clearances
- Roof penetrations and drainage
- Stairs and ceiling clearances
- Utility penetrations and container rails

Each issue should include:

- Unique ID
- Severity
- Affected components
- Location
- Description
- Required information
- Recommended resolution
- Relevant drawing sheets

Allow users to click an issue and highlight it in both 2D and 3D.

Provide safe proposed fixes with a preview and undo support.

============================================================
19. DESIGN READINESS DASHBOARD
============================================================

Create a centralized design readiness dashboard.

Show individual completion indicators for:

- Geometry
- Architecture
- Structural information
- Foundation
- Roofing
- Weatherproofing
- Insulation
- Electrical
- Plumbing
- HVAC
- Code screening
- Material takeoff
- Cost estimate
- Drawing completeness
- Professional review

Calculate percentages from actual applicable requirements.

Do not inflate completion percentages by excluding missing inputs.

Separate software-generated completeness from professional
engineering approval.

Display:

- Critical issues
- Errors
- Warnings
- Missing information
- Unverified assumptions
- Professional review requirements
- Resolved issues

Add a "What do I need to finish?" workflow that takes the user
directly to each missing input or unresolved issue.

Allow preliminary exports at any stage with appropriate status
markings.

Never automatically declare a design safe, permit-approved,
engineered or construction-ready.

============================================================
20. PROJECT CONFIGURATION WIZARD
============================================================

Create or improve a guided construction configuration wizard.

Allow users to establish:

- Location and jurisdiction
- Container dimensions
- Container condition
- Foundation type
- Finished floor elevation
- Flooring assembly
- Wall assembly
- Ceiling assembly
- Insulation
- Roof design
- Exterior finish
- Interior finish
- Electrical service
- Water and sewer
- Heating and cooling
- Construction method
- Pricing assumptions
- Engineering information

Provide sensible editable preliminary defaults.

Clearly identify assumptions and allow users to apply choices to:

- Entire project
- Individual floors
- Individual containers
- Individual rooms
- Individual walls or surfaces

Show live effects on:

- Finished dimensions
- Ceiling height
- Usable floor area
- Material quantities
- Estimated cost
- Design readiness
- Detected conflicts

============================================================
21. AUTOMATED TESTING AND VERIFICATION
============================================================

Do not consider this task complete without actual testing.

Create automated regression fixtures covering:

- Single 20-foot container
- Single 40-foot container
- Standard-height containers
- High-cube containers
- Mixed container sizes
- Side-by-side containers
- End-to-end containers
- L-shaped layouts
- U-shaped layouts
- Pinwheel courtyard layout
- Eight-container reference design
- Multiple courtyards
- Stacked containers
- Multi-story buildings
- Rotated containers
- Mirrored designs
- Partial wall removal
- Full wall removal
- Irregular rooms
- Open floor plans
- Multiple disconnected buildings
- Custom container sizes
- Metric designs
- Imperial designs
- Existing legacy saved designs

Add unit, integration, end-to-end and PDF regression tests.

Independently verify:

- Overall dimensions
- Dimension chain closure
- Container alignment
- Polygon areas
- Courtyard exclusions
- Finished room dimensions
- Finished ceiling heights
- Opening counts
- Shared-wall calculations
- Structural modification counts
- Material quantities
- Waste calculations
- Cut list reconciliation
- Electrical circuit counts
- Plumbing connectivity
- HVAC connectivity
- Cost totals
- Compliance result states
- Drawing scale
- Sheet references
- PDF page counts
- Character encoding
- Font embedding
- Label placement
- Drawing boundaries

Use independent expected values in tests. Do not simply compare
a calculation function against itself.

Implement randomized or property-based geometry tests where
practical.

Render every generated PDF page to images and inspect for visual
defects.

Use automated PDF text extraction, geometry checks and visual
regression comparisons.

Manually inspect representative generated drawings, including
the most complex sheets.

Test the user interface with browser automation.

Verify save, reload, import, export, undo and redo functionality.

Verify that modifying a design invalidates outdated calculations
and regenerates affected drawings and schedules.

Run existing test suites, linting, type checking, production builds
and security checks.

Fix failures caused by the implementation.

Do not disable checks, delete failing tests or weaken assertions
to obtain passing results.

============================================================
22. PERFORMANCE AND BACKWARD COMPATIBILITY
============================================================

Ensure the improvements remain practical for large projects.

- Avoid unnecessary full-model recalculations.
- Cache validated calculations appropriately.
- Invalidate stale caches correctly.
- Use incremental updates where practical.
- Prevent PDF generation from freezing the application.
- Provide export progress indicators.
- Support cancellation and recovery.
- Test large multi-container and multi-floor models.
- Preserve existing designs and custom settings.
- Add migrations with rollback and backup provisions.
- Do not overwrite production project data during testing.

============================================================
23. FINAL ACCEPTANCE REQUIREMENTS
============================================================

Regenerate the complete Pinwheel courtyard reference package using
the corrected system.

Produce a before-and-after comparison showing:

- Original dimensions versus corrected dimensions
- Gross and usable floor areas
- Actual finished ceiling heights
- Room names and areas
- Structural opening counts
- Reinforcement status
- Foundation assumptions
- Insulation assumptions
- Roofing assumptions
- Electrical schedules
- Plumbing schedules
- HVAC schedules
- Material quantities
- Cost differences
- Remaining issues
- Drawing quality improvements

Generate additional complete blueprint packages for at least three
substantially different designs to verify that corrections work
globally.

Confirm every schedule matches its corresponding drawing.

Confirm every drawing uses the correct design revision.

Confirm the 2D editor, 3D model, walkthrough, PDF, material takeoff
and estimator agree.

Provide a final development report containing:

1. Problems discovered.
2. Root causes.
3. Corrections implemented.
4. Files changed.
5. Database changes.
6. New features.
7. Tests added.
8. Tests executed.
9. Actual pass and failure counts.
10. Before-and-after results.
11. Generated sample PDF locations.
12. Outstanding engineering dependencies.
13. Remaining software limitations.
14. Updated application version and build number.
15. Git commit hash.

Do not report tests as passed unless they were actually executed.

Do not report an issue as fixed without verifying it.

Do not mark unresolved professional engineering information as
complete simply to improve the readiness percentage.

The objective is to make Contain3r a professional-quality container
home design, construction planning, blueprint generation, material
takeoff and estimating platform with accurate and internally
consistent outputs.

Begin by auditing the current codebase, identify what has already
been implemented, then implement all remaining corrections and
enhancements.

Work through the entire task without stopping between phases for
routine approval. Maintain a persistent implementation checklist
so work can resume after context resets or interrupted sessions.

Commit completed and tested changes in logical increments.

Do not stop at the audit. Complete the implementation, testing,
verification and regenerated example packages.
```
