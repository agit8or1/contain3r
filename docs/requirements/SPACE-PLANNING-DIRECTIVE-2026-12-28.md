# Space planning, layout optimization and space recovery: the owner's directive of 2026-12-28 (26 sections)

The owner's words, unchanged. Progress: [SPACE-PLANNING-CHECKLIST.md](../SPACE-PLANNING-CHECKLIST.md).

```text
CRITICAL ADDITIONAL DEVELOPMENT REQUIREMENT
CONTAIN3R — INTELLIGENT ARCHITECTURAL SPACE PLANNING,
LAYOUT OPTIMIZATION AND AUTOMATIC SPACE RECOVERY

Continue all existing development and incorporate the following
requirements into the core architectural design engine.

This is a GLOBAL requirement applying to:

- ALL existing wizard templates
- ALL future wizard templates
- ALL existing custom designs
- ALL imported designs
- ALL manually created designs
- ALL automatically generated designs
- ALL single-story and multi-story designs
- ALL container sizes and combinations
- ALL supported building types
- Auto Correct
- Design validation
- AI-assisted design generation
- 2D floor plans
- 3D models
- Walkthroughs
- Construction drawings
- Material estimates
- Cost estimates
- PDF exports

Do not implement template-specific patches or hardcoded
corrections for individual example designs.

The objective is to make Contain3r design functional,
comfortable, efficient buildings that intelligently utilize
available space.

The current generator appears to prioritize fitting requested
rooms inside available container geometry without sufficiently
evaluating the quality of the resulting architecture.

Address this at the underlying design-engine level.

============================================================
1. CURRENT REAL-WORLD REGRESSION EXAMPLE
============================================================

Use the following exported design as a mandatory test case:

Two-storey courtyard home
Ten 40-foot high-cube containers
Revision 3
Contain3r v1.0.0 Build 91
Commit 34adea6

Current results include:

- Great room: 1,375 sq ft
- Upstairs living room 1: 288 sq ft
- Upstairs living room 2: 407.2 sq ft
- Primary bedroom: 112.5 sq ft
- Five additional bedrooms: 85.9 sq ft each
- Bathroom 3: 85.9 sq ft
- Courtyard: 960.1 sq ft
- Two independent staircases
- Disconnected upper-floor wings
- King beds in extremely narrow bedrooms
- Four-person dining table in a six-bedroom house
- Inadequate dedicated storage
- Laundry equipment located in open living space

The combined living areas occupy approximately 2,070 sq ft,
including circulation, while all six bedrooms combined occupy
approximately 542 sq ft.

This indicates poor allocation of available interior space.

Investigate whether incorrect room boundary detection is
also contributing to the oversized great-room classification.

Fix both geometry classification and actual design allocation.

============================================================
2. CREATE A CENTRAL SPACE PLANNING ENGINE
============================================================

Implement a shared architectural space planning engine.

Every design must be evaluated using actual finished
interior geometry.

Account for:

- Container interior dimensions
- Insulation thickness
- Finished wall thickness
- Interior framing
- Structural columns
- Corner posts
- Reinforcement members
- Mechanical chases
- Plumbing chases
- Electrical panels
- Stair openings
- Stair landings
- Ceiling height
- Sloped ceilings
- Door swings
- Window locations
- Furniture
- Appliance clearances
- Required circulation
- Accessibility requirements
- Structural limitations
- User-defined exclusions
- Locked objects

Never calculate usable space solely from exterior container
dimensions or rectangular bounding boxes.

Use polygon-based geometric calculations with support for
irregular rooms, holes, disconnected regions and multiple
vertical levels.

Maintain a single authoritative geometry model.

============================================================
3. INTELLIGENT ROOM SIZE ALLOCATION
============================================================

Implement configurable architectural target ranges.

The following are default residential comfort targets,
not universal legal requirements.

Primary bedroom:
- Preferred 150-220 sq ft
- Preferred finished width 11-14 ft

Secondary queen bedroom:
- Preferred 110-150 sq ft
- Preferred finished width 10-12 ft

Twin bedroom:
- Preferred 90-120 sq ft

Primary bathroom:
- Preferred 55-100 sq ft

Shared full bathroom:
- Preferred 40-70 sq ft

Half bathroom:
- Preferred 18-30 sq ft

Kitchen:
- Preferred 120-220 sq ft

Dining:
- Preferred 100-180 sq ft

Living room:
- Preferred 180-350 sq ft

Combined great room:
- Preferred 350-650 sq ft depending on occupancy

Laundry:
- Preferred 30-65 sq ft

Walk-in pantry:
- Preferred 20-50 sq ft

Home office:
- Preferred 70-130 sq ft

Walk-in closet:
- Preferred 30-70 sq ft

Adjust all targets dynamically based on:

- Total available area
- Container configuration
- Occupancy
- Requested bedroom count
- Requested bathroom count
- Building type
- Budget
- Accessibility
- User preferences
- Furniture requirements
- Compact or luxury design mode

Maintain separate values for:

- Applicable legal requirements
- Physical feasibility
- Minimum functional dimensions
- Preferred comfort dimensions
- Luxury dimensions

Never present comfort targets as building-code requirements.

Where preferred targets cannot be achieved, calculate
the best feasible solution and explain the compromises.

============================================================
4. AUTOMATIC WASTED SPACE DETECTION
============================================================

Identify and classify:

- Dead-end hallways
- Excessively long hallways
- Unnecessary circulation loops
- Inaccessible corners
- Unusable narrow strips
- Empty container ends
- Oversized landings
- Redundant vestibules
- Oversized rooms
- Excessive circulation through living areas
- Empty spaces between partitions
- Trapped interior space
- Inaccessible enclosed spaces
- Redundant rooms
- Duplicate living areas
- Poorly utilized lofts
- Under-stair storage opportunities
- Unused wall space
- Unnecessary internal voids
- Excessive distance between related rooms
- Unusable furniture placement zones

Use polygon decomposition, navigable-space analysis,
clearance envelopes and furniture-fit testing.

For every identified area calculate:

- Location
- Floor
- Actual square footage
- Current purpose
- Whether the area is accessible
- Whether it is intentionally open
- Whether the area is recoverable
- Potential alternative uses
- Estimated implementation cost
- Effects on adjacent rooms
- Structural implications

Distinguish between:

- Necessary circulation
- Comfortable open space
- Intentional architectural features
- Required safety clearances
- Outdoor amenities
- Genuine wasted space

Never automatically classify all unoccupied floor area
as wasted space.

Prevent overlapping areas from being counted multiple times.

============================================================
5. AUTOMATIC SPACE RECOVERY
============================================================

When wasted or poorly allocated space is identified,
generate feasible alternatives using:

- Moving interior partitions
- Resizing adjacent rooms
- Relocating doors
- Changing door swing direction
- Using appropriate pocket doors
- Creating closets
- Creating storage cabinets
- Adding pantries
- Adding linen closets
- Creating dedicated laundry rooms
- Improving bedroom dimensions
- Creating mudrooms
- Improving kitchen functionality
- Adding home offices where requested
- Improving bathroom layouts
- Consolidating utility areas
- Eliminating redundant hallways
- Improving stair placement
- Utilizing suitable under-stair areas
- Reconfiguring furniture arrangements
- Redistributing oversized common areas

Prioritize improving existing requested rooms before
adding unnecessary additional rooms.

Preserve intentional open-concept layouts.

Never fill every empty area with furniture simply to
increase a utilization score.

============================================================
6. REMOVE THE ONE-CONTAINER-WIDTH MENTALITY
============================================================

Do not automatically constrain each room to the width
of one shipping container.

Generate architectural solutions that span multiple
adjacent containers where permitted.

Evaluate:

- Bedrooms spanning two containers
- Kitchens spanning two containers
- Living areas spanning multiple containers
- Bathrooms sharing adjacent container space
- Partial-width openings
- Full-width openings
- Staggered partitions
- Offset room boundaries
- Shared structural openings

Architectural room boundaries should be independent
of container boundaries where physically feasible.

Account for:

- Remaining container steel
- Corner posts
- Reinforcement requirements
- Structural load paths
- Opening dimensions
- Foundation implications
- Cost of modifications

Compare alternatives that minimize structural cutting
against alternatives that improve livability.

Never automatically approve structural modifications.

Flag changes requiring engineering and include their
estimated costs and assumptions.

============================================================
7. REALISTIC FURNITURE-FIT VALIDATION
============================================================

Every furnished room must be tested using actual furniture
dimensions and functional clearances.

Include:

- King beds
- California king beds
- Queen beds
- Full beds
- Twin beds
- Nightstands
- Dressers
- Desks
- Office chairs
- Wardrobes
- Sofas
- Sectionals
- Recliners
- Coffee tables
- Dining tables
- Dining chairs
- Television stands
- Entertainment centers
- Kitchen islands
- Appliances
- Bathroom fixtures
- Laundry equipment

Evaluate:

- Access to both sides of beds where appropriate
- Access to the foot of the bed
- Ability to make the bed
- Drawer operation
- Closet access
- Chair pullback
- Chair walking clearance
- Appliance door opening
- Refrigerator operation
- Dishwasher operation
- Oven operation
- Cabinet access
- Door swings
- Window access
- Emergency escape access
- Continuous walking routes
- Accessible maneuvering areas when selected

Use configurable preferred furniture clearances.

A furniture object fitting within the room polygon
does not establish that the room is functional.

For example, a 76-inch-wide king bed inside a room
approximately 87 inches wide leaves approximately
11 inches total across both sides before accounting
for additional obstructions.

Flag this as a significant functional problem when
oriented across that width.

Evaluate alternative orientations and room dimensions.

Do not silently shrink furniture models to make them fit.

Do not silently replace a requested king bed with a
smaller bed.

============================================================
8. OCCUPANCY-AWARE DESIGN
============================================================

Calculate expected occupancy using user input and
configured sleeping arrangements.

Ensure appropriate capacity for:

- Dining
- Living room seating
- Kitchen preparation
- Refrigeration
- Pantry storage
- Bathrooms
- Laundry
- Bedroom storage
- Entry storage
- Linen storage
- General household storage
- Parking where requested

A six-bedroom family home should not automatically
receive the same dining furniture and kitchen layout
as a one-bedroom home.

Allow the user to specify:

- Number of adults
- Number of children
- Guests
- Pets
- Entertaining frequency
- Work-from-home requirements
- Accessibility requirements
- Multigenerational living
- Rental occupancy

Generate layouts appropriate to the selected lifestyle.

============================================================
9. SMART ROOM ADJACENCY AND PRIVACY
============================================================

Implement a weighted room adjacency graph.

Prefer:

- Kitchen adjacent to dining
- Pantry adjacent to kitchen
- Dining adjacent to living
- Primary bathroom adjacent to primary bedroom
- Closets connected to bedrooms
- Laundry near bedrooms or service entry
- Guest bathroom accessible from common areas
- Shared bathrooms convenient to bedrooms
- Utility rooms near service connections
- Outdoor dining near kitchen
- Mudroom near secondary entrance
- Home office away from noisy living spaces

Penalize:

- Walking through bedrooms to access other bedrooms
- Walking through bathrooms to access unrelated rooms
- Bathroom doors opening directly into dining areas
- Excessive travel between kitchen and dining
- Laundry equipment in primary living areas
- Bedrooms immediately exposed to front entrances
- Plumbing scattered unnecessarily throughout the house
- Poorly positioned mechanical equipment
- Excessively long travel routes
- Inadequate separation of public and private zones

Support intentional exceptions such as suites,
Jack-and-Jill bathrooms and rental units.

============================================================
10. CIRCULATION AND WALKABILITY ENGINE
============================================================

Generate a navigable floor-space model for every floor.

Calculate real walking routes between:

- Exterior entrances
- Bedrooms
- Bathrooms
- Kitchen
- Dining
- Living areas
- Staircases
- Laundry
- Storage
- Outdoor spaces
- Required exits

Use obstacle-aware pathfinding.

Account for finished wall faces, furniture, door swings,
fixtures and equipment.

Detect:

- Inaccessible rooms
- Pinch points
- Blocked doors
- Excessively narrow routes
- Unnecessary detours
- Dead ends
- Trapped occupants
- Disconnected interior areas
- Circulation through private rooms
- Routes requiring outdoor travel
- Conflicts between simultaneous users

Separate dedicated hallway area from circulation
embedded inside open-plan rooms.

Calculate total circulation without double counting.

Provide configurable preferred circulation targets.

Do not sacrifice comfortable movement, accessibility
or required egress to reduce hallway area.

============================================================
11. MULTI-STORY OPTIMIZATION
============================================================

Evaluate the entire building as a connected 3D system.

Check:

- Upper-floor connectivity
- Staircase placement
- Number of staircases
- Stair openings
- Headroom
- Landing dimensions
- Floor penetrations
- Vertical service alignment
- Plumbing stacks
- Mechanical distribution
- Structural support
- Travel distance
- Access to each upper-floor room

For designs with disconnected upper-floor wings,
evaluate alternatives including:

- Centralized staircase
- Shared landing
- Interior connecting corridor
- Enclosed bridge
- Exterior covered walkway
- Repositioned upper containers
- Partial courtyard crossing
- Separate intentional suites

Compare cost, usable area, accessibility, weather
exposure and structural implications.

Do not remove an existing staircase unless all floor
access, safety and applicable egress requirements
remain satisfied.

Do not assume a connecting bridge is structurally
feasible without engineering.

Calculate potential usable area recovered by each
alternative.

============================================================
12. COURTYARD AND OUTDOOR SPACE OPTIMIZATION
============================================================

Make courtyard dimensions configurable.

Support:

- Preserve existing courtyard
- Compact courtyard
- Balanced courtyard
- Large entertainment courtyard
- Pool courtyard
- Garden courtyard
- Maximum interior living area
- User-defined dimensions

Calculate and display separately:

- Enclosed finished floor area
- Courtyard area
- Deck area
- Patio area
- Roof terrace area
- Covered outdoor area
- Building footprint
- Site coverage

Do not assume reducing courtyard size automatically
creates additional enclosed floor area.

Additional enclosed area requires actual supported
floor and enclosure geometry.

Evaluate alternative container arrangements that
reduce unnecessary footprint or improve room widths.

Preserve requested courtyards, pools, outdoor living
spaces and architectural features unless the user
selects an alternative.

============================================================
13. STORAGE PLANNING
============================================================

Add intelligent storage planning.

Evaluate opportunities for:

- Bedroom closets
- Walk-in closets
- Entry coat closets
- Linen closets
- Kitchen pantries
- Laundry cabinets
- Cleaning supply storage
- Utility storage
- Under-stair storage
- Built-in shelving
- Garage storage
- Outdoor storage
- Seasonal storage

Calculate accessible storage area and volume.

Consider:

- Closet depth
- Shelf accessibility
- Hanging space
- Door operation
- Drawer access
- Standing clearance
- Moisture
- Mechanical access
- Electrical clearances

Do not count inaccessible cavities as usable storage.

Provide optional storage targets based on occupancy.

============================================================
14. KITCHEN AND BATHROOM FUNCTIONALITY
============================================================

Validate actual kitchen workflows.

Evaluate:

- Refrigerator placement
- Sink placement
- Range placement
- Food preparation areas
- Countertop lengths
- Appliance operation
- Island clearance
- Dishwasher access
- Cabinet accessibility
- Pantry access
- Waste and recycling
- Simultaneous kitchen users
- Traffic through cooking areas

Validate bathrooms using actual fixture geometry.

Evaluate:

- Toilet clearances
- Vanity access
- Shower entry
- Tub access
- Door conflicts
- Towel storage
- Ventilation requirements
- Privacy
- Cleaning access
- Accessible configurations

Optimize plumbing alignment without sacrificing
room functionality.

============================================================
15. BUILDING SYSTEMS AND COST-AWARE OPTIMIZATION
============================================================

Every proposed layout modification must evaluate
its effects on:

- Container purchases
- Container cutting
- Structural reinforcement
- Foundations
- Roof construction
- Interior framing
- Insulation
- Plumbing
- Drainage
- Electrical circuits
- Lighting
- HVAC
- Ducts
- Mini-split placement
- Water heating
- Windows
- Doors
- Flooring
- Cabinets
- Fixtures
- Labor
- Total estimated construction cost

Prefer efficient solutions that reuse existing
geometry and minimize unnecessary modifications.

Display incremental cost differences.

Do not represent a more expensive layout as an
unqualified improvement.

============================================================
16. INTELLIGENT DESIGN SCORING
============================================================

Implement an explainable 0-100 architectural quality score.

Suggested default weighting:

- Space utilization: 20%
- Room functionality: 20%
- Furniture fit: 15%
- Circulation: 15%
- Privacy and adjacency: 10%
- Storage: 5%
- Natural light and ventilation: 5%
- Building systems efficiency: 5%
- Construction cost efficiency: 5%

Make weights configurable by building type and
user-selected design priorities.

Maintain separate feasibility and safety results.

A high quality score must never override:

- Inaccessible rooms
- Missing required exits
- Structural conflicts
- Physical collisions
- Invalid stairs
- Applicable mandatory requirements
- Missing critical engineering information

Explain every deduction.

Show:

- Current score
- Potential optimized score
- Specific issues
- Recommended corrections
- Area potentially recovered
- Cost impact
- Remaining limitations

Do not artificially increase scores by removing
required rooms, shrinking furniture or changing
user requirements.

============================================================
17. MULTIPLE OPTIMIZED LAYOUT OPTIONS
============================================================

Generate multiple genuinely different feasible layouts.

Include options such as:

A. Maximum usable interior space
B. Maximum bedroom comfort
C. Lowest construction cost
D. Minimum structural cutting
E. Maximum storage
F. Open-concept living
G. Maximum privacy
H. Accessibility optimized
I. Maximum natural light
J. Balanced recommended layout

Use constraint solving, geometric optimization,
candidate generation and iterative evaluation.

Consider:

- Moving partitions
- Changing room dimensions
- Swapping room assignments
- Changing door positions
- Repositioning furniture
- Repositioning stairs
- Rotating containers
- Repositioning containers
- Changing container combinations
- Alternative service layouts

Generate distinct alternatives instead of cosmetic
variations of the same layout.

Discard infeasible candidates.

Present the best alternatives with tradeoffs.

Use deterministic random seeds for reproducible tests.

============================================================
18. ENHANCE AUTO CORRECT
============================================================

Expand Auto Correct to include architectural optimization.

Add selectable categories:

[ ] Correct geometry errors
[ ] Correct room boundaries
[ ] Recover wasted space
[ ] Improve bedroom dimensions
[ ] Improve furniture clearances
[ ] Improve circulation
[ ] Improve privacy
[ ] Improve storage
[ ] Optimize kitchen layout
[ ] Optimize bathrooms
[ ] Optimize laundry
[ ] Optimize stair placement
[ ] Optimize plumbing
[ ] Optimize HVAC placement
[ ] Optimize natural lighting
[ ] Reduce unnecessary construction costs
[ ] Optimize container arrangement
[ ] Optimize courtyard dimensions

Provide correction levels:

LEVEL 1 — Conservative
Furniture, minor door adjustments and nonstructural
improvements within existing constraints.

LEVEL 2 — Balanced
Interior partition changes, room resizing,
storage improvements and room reconfiguration.

LEVEL 3 — Comprehensive
Major layout redistribution, stair relocation,
room reassignment and service changes.

LEVEL 4 — Full architectural redesign
Alternative container arrangements, additional
openings, bridges and footprint changes.

Major modifications must be previewed before applying.

Preserve locked elements and user-defined requirements.

Support one-click optimization within the selected scope.

============================================================
19. ADD A SPACE UTILIZATION HEATMAP
============================================================

Add a visualization overlay to the 2D editor and
optional 3D visualization.

Display:

GREEN:
Efficient functional space.

BLUE:
Intentional circulation and access.

YELLOW:
Potentially underutilized space.

ORANGE:
Poorly allocated space or excessive clearance.

RED:
Inaccessible areas, collisions or functional failures.

PURPLE:
Potential storage opportunities.

GRAY:
Structural or intentionally excluded areas.

Support patterns and text indicators for accessibility.

Clicking an area must display:

- Area measurement
- Reason for classification
- Potential alternative uses
- Recommended correction
- Estimated cost
- Preview correction
- Apply correction
- Ignore recommendation
- Lock area

Allow users to toggle individual categories.

============================================================
20. BEFORE AND AFTER COMPARISON
============================================================

Create a side-by-side comparison interface.

Show:

- Original floor plan
- Optimized floor plan
- Changed partitions
- Changed doors
- Changed furniture
- Changed containers
- Recovered area
- Room size changes
- Storage changes
- Circulation changes
- Accessibility changes
- Construction cost changes
- Structural implications
- Quality score changes

Allow users to:

- Accept all
- Accept individual improvements
- Reject individual improvements
- Regenerate alternatives
- Restore original design
- Save as a new revision
- Export comparison PDF

Revalidate the complete design after partial acceptance.

All changes must support undo and redo.

============================================================
21. IMPROVE THE WIZARD
============================================================

Before generating a design, collect optional preferences:

- Target occupancy
- Bedroom count
- Bed sizes
- Bathroom count
- Preferred bedroom dimensions
- Open or traditional floor plan
- Dedicated office
- Dedicated laundry
- Pantry
- Walk-in closets
- Storage priority
- Accessibility
- Dining capacity
- Kitchen size
- Entertaining frequency
- Guest accommodations
- Courtyard preferences
- Outdoor living
- Number of stories
- Maximum container count
- Budget
- Maximum footprint
- Structural modification tolerance
- Preferred construction complexity

Provide sensible defaults and a quick-start mode.

Add priority controls:

- More living space
- Larger bedrooms
- More storage
- Lower cost
- More privacy
- Fewer structural modifications
- More outdoor space
- Balanced

Run architectural optimization BEFORE presenting
the initial generated design.

Do not require users to run Auto Correct immediately
after completing the wizard to obtain a functional plan.

If the requested program cannot fit safely, explain why
and offer feasible alternatives.

Never silently reduce bedroom count, remove bathrooms
or substitute smaller beds.

============================================================
22. SINGLE SOURCE OF TRUTH AND REGENERATION
============================================================

All corrections must modify the authoritative model.

Automatically regenerate affected:

- Room boundaries
- Room measurements
- Room names
- Door schedules
- Window schedules
- Wall schedules
- Structural opening schedules
- Container modifications
- Furniture positions
- 3D geometry
- Walkthrough navigation
- Electrical plans
- Plumbing plans
- HVAC plans
- Material quantities
- Cost estimates
- Construction plans
- PDF exports

Prevent stale references, duplicate geometry,
orphaned objects and inconsistent dimensions.

Preserve stable object IDs where possible.

Use transactional changes with rollback if validation
fails.

============================================================
23. APPLY TO EVERY DESIGN AND TEMPLATE
============================================================

Enumerate every registered wizard template and
supported building type in the repository.

Include all applicable:

- Studio homes
- Tiny homes
- Single-container homes
- Double-container homes
- Family homes
- Courtyard homes
- Pinwheel homes
- L-shaped homes
- U-shaped homes
- H-shaped homes
- Multi-story homes
- Stacked containers
- Offset containers
- Duplexes
- Apartments
- Guest houses
- Offices
- Workshops
- Commercial buildings
- Mixed-use buildings
- Custom designs

Use building-type-specific requirements.

Do not apply residential furniture, bedroom or
occupancy assumptions to unrelated commercial designs.

Automatically include future templates through the
shared generation and validation pipeline.

Add automated tests that fail if a template bypasses
the optimization engine.

============================================================
24. PERFORMANCE AND RELIABILITY
============================================================

Run computationally expensive optimization in background
workers or appropriate asynchronous services.

Provide:

- Progress indicator
- Current optimization stage
- Candidates evaluated
- Best score found
- Estimated remaining work
- Cancel button
- Configurable time limits
- Fast optimization
- Thorough optimization

Never freeze the editor.

Cache reusable geometry calculations.

Invalidate caches when relevant geometry changes.

Prevent optimization loops and oscillating corrections.

Running Auto Correct repeatedly on an unchanged optimized
design must not keep moving objects unnecessarily.

Preserve the best valid solution found if processing
is cancelled or times out.

============================================================
25. MANDATORY TESTING AND ACCEPTANCE CRITERIA
============================================================

Run automated tests across every wizard template and
representative custom design.

Include:

- Minimum and maximum supported dimensions
- Different insulation thicknesses
- Different container combinations
- Different occupancy levels
- Different bed sizes
- Multiple building stories
- Disconnected wings
- Irregular footprints
- Courtyards
- Narrow bedrooms
- Oversized living areas
- Locked objects
- Accessibility configurations
- Existing saved designs
- Imported designs
- Impossible user requirements

Verify:

- No inaccessible rooms
- No furniture penetrating walls
- No unexplained geometry overlaps
- No blocked required exits
- No inaccessible fixtures
- No invalid stair connections
- No accidental removal of requested rooms
- No accidental changes to locked objects
- No unsupported structural assumptions
- Accurate area calculations
- Accurate cost recalculation
- Consistent 2D and 3D geometry
- Correct PDF output
- Correct undo and redo
- Successful save and reload

For impossible layouts, require clear diagnostics
instead of falsely reporting success.

For the original ten-container courtyard design,
specifically evaluate:

- Redistribution of oversized living areas
- Improved dimensions for all six bedrooms
- Functional king and queen bed arrangements
- Dedicated laundry
- Adequate closets
- Improved dining capacity
- Improved kitchen functionality
- Improved bathroom allocation
- Upper-floor connectivity
- Staircase alternatives
- Storage opportunities
- Courtyard alternatives
- Construction cost differences

Preserve the six-bedroom program and ten-container
constraint for the baseline comparison.

If all comfort targets cannot be achieved simultaneously,
show the best feasible alternatives and explain why.

Generate before-and-after floor plans and renderings.

Visually inspect the resulting 2D plans, 3D models
and exported PDF drawings.

Report actual measured improvements, not estimated
or fabricated results.

============================================================
26. FINAL DEVELOPMENT INSTRUCTIONS
============================================================

Inspect the existing repository architecture first.

Reuse and improve existing systems where practical.

Do not create disconnected demonstration components,
mock implementations or unused optimization services.

Do not break existing design functionality.

Do not overwrite existing user projects.

Maintain backward compatibility and provide migrations
where necessary.

Implement the complete functionality in production code.

Run tests, builds, linting, integration tests and
visual regression tests.

Fix failures discovered during testing.

Document remaining limitations honestly.

Continue implementation until all achievable requirements
are complete and verified.

This must become a permanent architectural planning
and validation capability throughout Contain3r.

The goal is for Contain3r to produce buildings that
people can comfortably live in, furnish, navigate,
maintain and afford.
```
