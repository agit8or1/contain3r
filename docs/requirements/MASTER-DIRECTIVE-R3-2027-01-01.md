Continue development of Contain3r.

Perform a comprehensive review, correction, enhancement and completion of
the entire application, with particular attention to the automated home
designer, architectural editor, construction planning system, engineering
coordination, estimating engine, optimization engine, 3D visualization
and generated PDF construction documents.

The current reference document is:

Pinwheel-courtyard-home-eight-40-high-cubes-build-plans-r3.pdf

This is an 86-page preliminary construction document for a single-story,
eight-container, 40-foot high-cube courtyard home.

Use the actual project model and generated R3 document as regression
fixtures. Preserve a copy of the original design and its output before
making changes.

This is a comprehensive implementation request. Do not simply produce a
roadmap, recommendations, documentation, mockups or placeholder screens.

Inspect the existing implementation, determine what is already working,
correct incomplete implementations, implement missing functionality,
integrate everything into the existing application and thoroughly test
the results.

Do not remove working features.

Do not hardcode solutions specifically for the Pinwheel design.

All improvements must work across existing and future user-created,
imported and automatically generated designs.

Maintain backward compatibility with existing saved projects.

Do not silently modify user-created designs.

All automatic corrections must support preview, comparison, acceptance,
rejection and undo.

============================================================
GENERAL PRODUCT DIRECTION
============================================================

Contain3r should become a professional container-home and hybrid-building
design, visualization, feasibility, optimization, estimating and
preconstruction planning platform.

The software must be capable of helping a user progress from an empty
property and a budget through:

- Property evaluation
- Requirements collection
- Concept generation
- Alternative design comparison
- Architectural design
- Furniture and circulation planning
- Container selection
- Structural feasibility screening
- Foundation planning
- Building envelope planning
- Roof configuration
- Mechanical coordination
- Electrical coordination
- Plumbing coordination
- Energy and moisture planning
- Construction estimating
- Material takeoffs
- Procurement planning
- Construction sequencing
- Professional review
- Organized construction documentation

The application must clearly distinguish between:

- User preferences
- Design assumptions
- Calculated geometry
- Preliminary recommendations
- Verified product information
- Verified regulatory requirements
- Professional engineering information
- Approved construction information

Never represent automatically generated preliminary engineering as
licensed engineering, certification, permit approval or authorization
to fabricate.

The software should be useful throughout the entire design process,
even when professional engineering information has not yet been entered.

============================================================
SECTION 1 — COMPLETE APPLICATION AND SOURCE AUDIT
============================================================

Before significant implementation, inspect:

- Repository structure
- Application architecture
- Existing feature documentation
- Existing roadmap
- Database schema
- Saved project formats
- Geometry engine
- Container model
- Room detection
- Automatic design generation
- Cost calculations
- Material calculations
- PDF generation
- 3D renderer
- Code screening
- Existing automated testing
- Existing incomplete features
- Disabled features
- Placeholder implementations
- Duplicate implementations
- Hardcoded assumptions
- Known defects

Create and maintain an implementation checklist for every section in
this request.

Classify each item as:

- Complete and verified
- Implemented but incomplete
- Implemented but defective
- Missing
- Requires external information
- Requires professional input

Do not assume a feature is complete because a button, screen, database
field or documentation entry exists.

Trace the entire functionality from user input through calculations,
persistence, visualization and exported documents.

============================================================
SECTION 2 — R3 REFERENCE DOCUMENT REGRESSION AUDIT
============================================================

Use the R3 Pinwheel sample to investigate and correct these findings:

- Eight 40-foot high-cube containers
- Approximately 2,358 square feet of finished floor
- Approximately 576 square feet of courtyard
- Three bedrooms
- Two full bathrooms and one half bathroom
- Approximately 48% of original wall area retained
- Approximately 3,489.7 square feet of steel removed
- 19 structural modifications
- 38 outstanding structural findings
- Approximately $92,375 in cutting and framing
- Approximately $401,275 in currently priced work
- Approximately $197,657 to $702,162 preliminary range
- 19 missing cost findings
- 10 cost warnings
- One identified installation conflict
- One unresolved cable routing conflict
- Two grouped penetration issues
- 24 electrical circuits crossing container boundaries
- Drain routes crossing six containers
- Approximately 20-7/8 inches of drain depth below the frame
  at the building exit under current assumptions
- Unresolved roof configuration
- Unresolved courtyard drainage
- Unresolved insulation design
- Unresolved foundation selection
- Missing window and exterior door product information
- Several rooms without explicit HVAC coverage
- Furniture circulation concerns
- Pocket-door framing conflict at D14 and IW10
- Inconsistent finished-floor quantities
- Inconsistent reported roof quantities
- Repeated warning language
- Incomplete code-source verification

Investigate the actual underlying causes.

Do not simply suppress these findings.

Where a finding is valid, offer meaningful corrective actions.

Where a finding is incorrect, fix the detection logic.

Where a finding reflects missing information, provide an accessible
workflow to supply that information.

============================================================
SECTION 3 — SINGLE AUTHORITATIVE PROJECT MODEL
============================================================

Implement or improve a shared authoritative project model.

All calculations, interactive drawings, schedules, estimates, reports,
exports, 3D views and validation must derive from the same project
revision.

Eliminate separate calculations that independently reconstruct:

- Container placement
- Room geometry
- Wall lengths
- Wall thickness
- Floor area
- Roof area
- Structural openings
- Window sizes
- Door sizes
- Fixture counts
- Pipe lengths
- Wire lengths
- Insulation areas
- Foundation quantities

Use persistent object identifiers across the entire application.

Maintain relationships between source geometry and derived objects.

Changing a source object must invalidate affected derived information.

Implement a dependency graph so that changing a container, wall,
opening, fixture, assembly or structural member automatically updates
affected calculations.

Do not allow stale calculations to appear current.

Include model revision and calculation revision information in exports.

============================================================
SECTION 4 — NUMERICAL PRECISION AND RECONCILIATION
============================================================

Correct numerical inconsistencies throughout the application.

Use an appropriate consistent internal measurement system with
sufficient precision.

Avoid repeated conversions between feet, inches, millimeters and
screen coordinates.

Avoid calculating physical dimensions from rounded display values.

Round only when presenting information.

Correctly handle:

- Rotated containers
- Mirrored containers
- Shared walls
- Irregular polygons
- Openings between containers
- Removed wall strips
- Floor transitions
- Intersections
- Small gaps
- Overlapping surfaces
- Wall finishes
- Interior linings
- Partial-height walls
- Curved or angled geometry where supported

Investigate the R3 differences:

- 2,358.1 versus 2,357.7 square feet of finished floor
- 2,559.7 versus 2,559.58 square feet of roof
- Identical container types reporting different nominal roof areas

Determine whether these are legitimate geometric differences, reporting
rounding or actual calculation errors.

Provide a reconciliation explanation where different measurement
definitions legitimately produce different results.

Implement automated cross-document numerical consistency checks.

============================================================
SECTION 5 — DESIGN MATURITY AND DOCUMENT READINESS
============================================================

Replace overly simplistic pass/fail indicators with meaningful design
maturity stages.

Support:

1. Concept design
2. Feasibility design
3. Preliminary architectural design
4. Coordinated preliminary design
5. Professional review package
6. Professionally reviewed design
7. Permit submission package
8. Approved construction information
9. As-built documentation

Do not allow software-generated status alone to imply professional or
government approval.

Track readiness independently for:

- Architecture
- Structure
- Foundations
- Roofing
- Building envelope
- Mechanical
- Electrical
- Plumbing
- Site
- Drainage
- Energy
- Cost
- Procurement
- Documentation

Explain exactly what is preventing advancement.

Allow conceptual and preliminary exports with appropriate labeling.

Distinguish missing information from confirmed defects.

============================================================
SECTION 6 — INTELLIGENT ISSUE MANAGEMENT
============================================================

Implement a centralized, interactive design-issues workspace.

Every issue must include:

- Unique persistent identifier
- Category
- Severity
- Source object
- Related objects
- Exact location
- Affected drawing sheets
- Description
- Why it matters
- Evidence
- Suggested corrections
- Estimated cost impact when available
- Available automatic corrections
- Required reviewer
- Resolution status
- Revision introduced
- Revision resolved

Clicking an issue should:

- Open the appropriate editor
- Select the affected object
- Zoom to the location
- Highlight affected geometry
- Offer relevant corrective actions

Support:

- Fix automatically
- Review alternatives
- Edit manually
- Assign for professional review
- Defer with explanation
- Mark not applicable with evidence
- Reopen
- View history

Never automatically dismiss structural, electrical, fire, egress or
other safety-related findings simply because a user acknowledged them.

============================================================
SECTION 7 — FINDING DEDUPLICATION
============================================================

Correct repeated warnings and inflated finding counts.

R3 includes duplicate language in the study daylight warning.

Multiple structural findings also describe related aspects of the
same underlying modification.

Group related findings into a parent issue with individual technical
details.

Example:

19 structural modifications requiring review

Expandable details:
- Missing reinforcement
- Large opening
- Removed load path
- Missing connection information
- Missing corrosion treatment
- Missing temporary support planning

Preserve the individual underlying checks without presenting every
related condition as an independent major project failure.

Display both unique issues and underlying checks.

Generate clean, natural, professional language.

============================================================
SECTION 8 — AUTOMATIC DESIGN REPAIR ENGINE
============================================================

Implement a genuine constraint-based design repair engine.

The generator should actively address correctable issues before
presenting a completed design.

Potential automatic repairs include:

- Moving furniture
- Reversing door swings
- Changing pocket-door direction
- Relocating doors
- Adjusting partition locations
- Improving room proportions
- Increasing circulation clearances
- Rearranging kitchen appliances
- Moving plumbing fixtures
- Grouping wet rooms
- Shortening plumbing runs
- Improving HVAC distribution concepts
- Reducing excessive steel removal
- Moving windows
- Improving daylight
- Preserving corner posts and rails
- Reducing unnecessary container penetrations

For each repair:

- Preserve locked design requirements
- Create a proposed change set
- Recalculate affected systems
- Revalidate the entire design
- Identify newly introduced problems
- Compare original and revised designs
- Allow user acceptance or rejection
- Support complete undo

Do not automatically select engineering member sizes, invent structural
approvals or modify professionally locked assemblies.

============================================================
SECTION 9 — MULTI-OBJECTIVE DESIGN OPTIMIZATION
============================================================

Implement an optimization system that evaluates designs across multiple
independent criteria.

Include:

- Total estimated cost
- Budget confidence
- Cost uncertainty
- Finished floor area
- Functional usable area
- Steel retention
- Number of structural openings
- Length of unsupported openings
- Foundation complexity
- Container count
- Container acquisition cost
- Transportation feasibility
- Crane requirements
- Plumbing complexity
- Electrical complexity
- Mechanical complexity
- Envelope complexity
- Roof complexity
- Energy performance
- Daylight
- Privacy
- Accessibility
- Furniture usability
- Construction complexity
- Future expansion
- Maintenance accessibility
- Property utilization

Allow users to prioritize criteria.

Provide presets:

- Lowest estimated cost
- Maximum usable space
- Minimum steel removal
- Simplest construction
- Best energy performance
- Best accessibility
- Best resale flexibility
- Best indoor/outdoor living
- Best overall balance
- Custom priorities

Keep mandatory constraints separate from weighted preferences.

An unsafe or infeasible design cannot compensate for a mandatory
constraint violation by scoring highly on aesthetics or cost.

============================================================
SECTION 10 — GENERATE FIVE GENUINELY DIFFERENT DESIGNS
============================================================

The design wizard must generate and compare the five best materially
different feasible designs wherever possible.

Avoid returning five slightly rearranged copies of one floor plan.

Explore:

- Different building footprints
- Different container orientations
- Different container counts when permitted
- Different courtyard arrangements
- Different circulation strategies
- Different wet-wall arrangements
- Different bedroom arrangements
- Different structural opening strategies
- Different conventional framing opportunities
- Different roof configurations
- Different foundation concepts

Provide a side-by-side comparison including:

- Floor plan thumbnail
- Exterior rendering
- Finished square footage
- Bedroom and bathroom count
- Container count
- Estimated cost range
- Missing estimated costs
- Cost per finished square foot
- Steel retained
- Largest opening
- Structural complexity
- Plumbing complexity
- Energy considerations
- Design strengths
- Design compromises
- Remaining critical issues

If five genuinely feasible designs cannot be generated, explain the
binding constraints and offer specific requirement adjustments.

Do not invent five viable results.

============================================================
SECTION 11 — USER REQUIREMENTS AND LOCKED CONSTRAINTS
============================================================

Allow users to specify and lock requirements including:

- Maximum budget
- Target budget
- Land cost included or excluded
- Minimum finished area
- Maximum finished area
- Container count
- Container sizes
- Number of stories
- Bedroom count
- Full bathroom count
- Half bathroom count
- Office
- Theater
- Gym
- Workshop
- Garage
- Laundry
- Pantry
- Storage
- Courtyard
- Pool
- Covered patio
- Outdoor kitchen
- Rooftop access
- Accessibility
- Architectural style
- Construction method
- Roof preferences
- Foundation preferences
- Future expansion
- Owner-performed work

Support:

- Required
- Preferred
- Optional
- Prohibited
- Automatically optimize

Preserve locked requirements throughout generation and optimization.

Report conflicts before generating misleading results.

============================================================
SECTION 12 — PROPERTY AND SITE PLANNING
============================================================

Improve support for actual property information.

Allow:

- Address
- Parcel identifier
- Property dimensions
- Survey import
- Property polygon
- North orientation
- Road frontage
- Driveway location
- Existing structures
- Easements
- Setbacks
- Utility locations
- Well location
- Septic location
- Trees
- Protected areas
- Wetlands
- Flood information
- Existing elevations
- Slopes
- Soil information
- Drainage direction
- Equipment access
- Container delivery access

Distinguish verified survey information from approximate map data.

Allow manual correction.

Provide a scaled site plan and property-fit validation.

Do not assume that fitting inside a property boundary means the project
is permitted.

============================================================
SECTION 13 — SITE ACCESS AND CONSTRUCTION LOGISTICS
============================================================

Add construction logistics planning.

Evaluate preliminary feasibility for:

- Container delivery vehicles
- Turning areas
- Staging areas
- Crane setup
- Crane access
- Assembly sequencing
- Overhead obstructions
- Existing buildings
- Trees
- Soft ground
- Utility conflicts
- Worker access
- Material storage
- Temporary services

Show proposed placement order in 2D and 3D.

Allow individual containers to be sequenced.

Record actual container weight information when available.

Do not claim a crane or rigging configuration is safe without qualified
lift planning and verified equipment data.

Include logistics costs and missing information in estimating.

============================================================
SECTION 14 — CONTAINER LIBRARY AND ACTUAL DIMENSIONS
============================================================

Expand and verify the container library.

Support:

- 10-foot containers where available
- 20-foot standard
- 20-foot high cube
- 40-foot standard
- 40-foot high cube
- 45-foot high cube
- Custom containers
- Previously modified containers
- User-defined steel modules

Track separately:

- Nominal dimensions
- Actual exterior dimensions
- Interior dimensions
- Corner casting locations
- Corner posts
- Top rails
- Bottom rails
- Roof geometry
- Floor crossmembers
- Door assemblies
- Corrugation orientation
- Floor construction
- Manufacturer
- Identification number
- Condition
- Prior usage
- Inspection information

Do not assume all containers of the same nominal length have identical
internal construction.

Use manufacturer data or measured information when available.

============================================================
SECTION 15 — CONTAINER CONDITION AND SUITABILITY
============================================================

Add a container acquisition and inspection workflow.

Include:

- New
- One-trip
- Used
- Refurbished
- Previously modified
- Unknown condition

Track:

- Corrosion
- Roof dents
- Standing-water evidence
- Existing patches
- Sidewall damage
- Corner-post damage
- Rail damage
- Floor damage
- Door condition
- Existing coatings
- Previous cargo information
- Potential contamination
- Floor treatment information
- Existing modifications
- Inspection photographs
- Inspection date
- Reviewer

Allow condition-related costs to feed estimating.

Do not assume used container floors, coatings or interiors are suitable
for residential occupancy without appropriate evaluation.

============================================================
SECTION 16 — ORIGINAL FACTORY ROOF SUPPORT
============================================================

IMPORTANT PRODUCT REQUIREMENT:

Do not automatically require an additional roof over shipping containers.

The original factory steel container roof must be supported as a
first-class residential design option.

The application must distinguish between:

- No roof configuration selected
- Existing factory roof retained
- Factory roof retained with repairs
- Factory roof retained with protective coating
- Factory roof retained with joint weatherproofing
- Factory roof retained with exterior insulation
- Factory roof retained with a membrane system
- Secondary roof installed
- Independent roof structure
- Mixed roof assemblies

A user selecting "Retain original factory steel roof" has selected a
roof configuration.

The software must not continue reporting "No roofing design entered"
simply because there is no secondary roof.

Do not automatically include a secondary roof in the estimate.

Do not automatically require a pitched roof.

Do not automatically fail a design solely because the original roof is
nearly flat.

Evaluate the selected existing assembly against its actual condition,
geometry, drainage, environmental exposure, proposed modifications,
applicable requirements and professional review status.

The retained factory roof may remain a valid preliminary design
selection while specific performance questions remain open.

============================================================
SECTION 17 — ROOF CONFIGURATION WIZARD
============================================================

Implement a complete roof configuration wizard.

Offer:

A. Retain original factory steel roofs

B. Retain and restore original factory roofs

C. Retain original roofs with protective coating

D. Retain original roofs with sealed inter-container joints

E. Exterior insulation and membrane assembly

F. Low-slope secondary roof

G. Single-slope shed roof

H. Gable roof

I. Hip roof

J. Independent canopy

K. Partial secondary roof

L. Covered courtyard

M. Rooftop deck

N. Green roof

O. Custom engineered roof

P. Mixed roof configurations

Allow selection by:

- Entire building
- Floor
- Building wing
- Container
- Roof surface
- User-defined roof zone

Show for each option:

- Appearance
- Typical additional components
- Preliminary cost
- Maintenance considerations
- Moisture considerations
- Impact on building height
- Impact on solar installation
- Impact on energy calculations
- Engineering dependencies
- Remaining required information

Allow users to compare roof options without changing the current
design.

============================================================
SECTION 18 — FACTORY ROOF CONDITION AND PERFORMANCE
============================================================

For original factory roofs, record and evaluate:

- Actual roof panel geometry
- Existing crown or camber where present
- Corrugation direction
- Measured slope
- Local depressions
- Dents
- Corrosion
- Patches
- Seams
- Perimeter rails
- Existing drainage paths
- Obstructed drainage paths
- Inter-container gaps
- Penetrations
- Roof-mounted equipment
- Previous modifications
- Internal insulation
- External insulation
- Interior humidity
- Condensation potential
- Wind exposure
- Proposed additional loads
- Structural review information

Do not assume an original roof has zero slope.

Do not assume an original roof has adequate slope.

Unknown geometry must remain unknown until measured or otherwise
verified.

Allow users to enter roof survey points and observed drainage behavior.

Support photographic inspection records.

Allow maintenance and inspection recommendations without automatically
requiring replacement.

============================================================
SECTION 19 — ROOF DRAINAGE AND WATER FLOW
============================================================

Implement actual roof-surface drainage analysis.

Support:

- Free drainage over exterior edges
- Gutters
- Downspouts
- Internal drains
- Scuppers
- Edge drains
- Rainwater collection
- Controlled discharge
- Secondary overflow
- Independent drainage zones

Free drainage over an unobstructed exterior edge must be recognized as
a possible drainage strategy.

Do not require an internal roof drain on every container.

Do not require gutters where a verified acceptable free-drainage
strategy exists.

Calculate or visualize:

- Contributing roof area
- Surface elevations
- High points
- Low points
- Flow direction
- Obstructed edges
- Potential ponding locations
- Discharge locations
- Roof runoff entering the courtyard
- Runoff near doors
- Runoff near foundations
- Runoff affecting adjacent properties

Distinguish rainfall volume from peak drainage flow.

Use project-specific rainfall data where available.

Do not assign arbitrary drainage capacities.

Do not claim an assembly passes drainage requirements when surface
geometry, applicable criteria or discharge information is unknown.

============================================================
SECTION 20 — INTER-CONTAINER ROOF CONNECTIONS
============================================================

Contiguous container roofs require explicit joint coordination.

Identify every:

- Side-by-side roof joint
- End-to-end roof joint
- Offset roof joint
- T-junction
- Four-way intersection
- Change in roof elevation
- Transition to conventional framing
- Transition to a secondary roof
- Roof-to-wall intersection
- Courtyard-facing joint

Provide a joint-detail library supporting preliminary concepts such as:

- Joint covers
- Flashing
- Compatible membrane transitions
- Weatherproof bridging assemblies
- Drainage channels
- Movement-compatible connections
- Custom professionally specified assemblies

Track:

- Joint length
- Gap width
- Elevation difference
- Thermal movement
- Water exposure
- Inspection accessibility
- Maintenance accessibility
- Material compatibility
- Corrosion protection
- Approval status

Generate a roof-joint schedule.

Include joint-related quantities and estimated costs even when no
secondary roof is selected.

Never assume two touching container roofs form a continuous
weatherproof assembly.

============================================================
SECTION 21 — ROOF LOADS AND MODIFICATIONS
============================================================

Treat original container roofs as actual structural components with
known or unknown characteristics.

Track proposed additional loads from:

- Solar equipment
- HVAC equipment
- Walkways
- Occupied decks
- Green roofs
- Water accumulation
- Suspended ceilings
- Added roofing materials
- Canopies
- Maintenance access
- Environmental loads

Do not infer roof capacity from container stacking ratings.

Do not infer an occupied rooftop is acceptable because the container
can support another container at its corner castings.

Flag effects of removed walls and modified support conditions.

Allow professionally supplied capacities and calculations to be
entered.

Keep unsupported roof-load assumptions unresolved.

============================================================
SECTION 22 — COURTYARD AND ENCLOSED EXTERIOR DRAINAGE
============================================================

Implement a dedicated courtyard design and drainage wizard.

The R3 design contains an enclosed courtyard of approximately
575.8 square feet.

Support:

- Open courtyard
- Covered courtyard
- Partially covered courtyard
- Paved courtyard
- Permeable courtyard
- Landscaped courtyard
- Raised deck
- Slatted deck
- Courtyard pool
- Combination surfaces

A courtyard and a deck occupying the same footprint must not be
double counted.

Track separately:

- Walking surface
- Under-deck surface
- Supporting structure
- Ground elevation
- Door threshold elevation
- Water collection surface
- Drainage layer
- Discharge point

Support:

- Surface grading
- Gravity drainage
- Area drains
- Linear drains
- Permeable surface strategies
- Under-deck drainage
- Overflow routes
- Professionally designed pumping systems

Calculate direct rainfall and separately account for roof runoff
entering the courtyard.

Display storm sensitivity scenarios including 1, 3, 6 and 10 inches
of accumulated rainfall.

For the reference courtyard, one inch of direct rainfall should
produce approximately 359 gallons before infiltration and drainage.

Show potential water accumulation with blocked primary drainage.

Do not claim the courtyard is protected against flooding without
sufficient verified elevations and drainage information.

============================================================
SECTION 23 — THREE-DIMENSIONAL WATER MANAGEMENT
============================================================

Provide a visual water-management mode.

Show:

- Roof runoff arrows
- Courtyard runoff arrows
- Surface slopes
- Low points
- Potential trapped water
- Downspouts
- Drain locations
- Discharge points
- Door thresholds
- Foundation-adjacent water
- Overflow paths

Allow a user to select a rain scenario and inspect results.

Distinguish:

- Measured surface data
- User-entered assumptions
- Calculated estimates
- Illustrative animations
- Professionally verified drainage models

Do not present a visual approximation as a validated hydraulic model.

============================================================
SECTION 24 — STRUCTURAL EFFICIENCY AND STEEL RETENTION
============================================================

Improve structural modification analysis.

Track independently:

- Original wall area
- Remaining wall area
- Removed wall area
- Removed wall length
- Remaining full-height segments
- Largest uninterrupted opening
- Corner post modifications
- Top rail modifications
- Bottom rail modifications
- End-frame modifications
- Roof modifications
- Floor modifications
- Proposed replacement framing
- Structural connection requirements

Do not treat percentage of wall retained as a direct structural
capacity calculation.

Distinguish economic efficiency from structural adequacy.

Generate a per-container structural modification scorecard.

For the R3 sample, investigate C2, C4, C6 and C8, which retain less
than half of their wall areas.

Present alternative arrangements that retain more steel where
compatible with the user's goals.

============================================================
SECTION 25 — LARGE OPENING OPTIMIZATION
============================================================

The reference design contains openings approaching the full length of
a 40-foot container.

Automatically explore alternatives including:

- Multiple smaller connected openings
- Retained wall segments
- Relocated room boundaries
- Different container orientations
- Different furniture arrangements
- Conventional framed infill
- Independent structural framing concepts
- Different container counts
- Different combinations of container sizes

Provide before-and-after comparisons.

Show:

- Steel removed
- Opening lengths
- Number of modified walls
- Estimated cutting costs
- Estimated framing allowances
- Lost usable floor area
- Design compromises
- Remaining professional review requirements

Do not automatically add arbitrary structural posts, beams or
reinforcement and declare a design adequate.

============================================================
SECTION 26 — HYBRID CONSTRUCTION COMPARISON
============================================================

Support hybrid construction as a first-class design method.

Allow combinations of:

- Shipping containers
- Conventional wood framing
- Cold-formed steel framing
- Structural steel
- Masonry
- Structural insulated panels
- Other user-defined systems

Provide a cost and complexity comparison between:

1. Original all-container design
2. Optimized all-container design
3. Container and conventional framing hybrid
4. Container and independent steel-frame hybrid
5. Conventional construction benchmark

Maintain comparable usable area, room program, finishes, location,
foundation assumptions and project scope.

Do not bias results toward containers.

If traditional construction is likely less expensive, communicate
that honestly with the assumptions and confidence level.

============================================================
SECTION 27 — STRUCTURAL PROFESSIONAL REVIEW WORKSPACE
============================================================

Create a dedicated workspace for structural information.

Allow entry and attachment of:

- Professional calculations
- Engineering drawings
- Member schedules
- Connection details
- Material grades
- Weld specifications
- Bolt specifications
- Foundation reactions
- Anchoring details
- Temporary bracing requirements
- Inspection requirements
- Review dates
- Responsible professionals
- Revision references

Associate information with specific model objects.

Display professionally entered reinforcement in:

- 2D plans
- Container elevations
- Sections
- 3D views
- Material schedules
- Cost estimates

Invalidate affected review status if underlying geometry changes.

Do not manufacture professional credentials, seals or approvals.

============================================================
SECTION 28 — FOUNDATION DESIGN WIZARD
============================================================

Improve the foundation planning system.

Support preliminary configuration of:

- Concrete piers
- Continuous footings
- Slab-on-grade
- Raised slabs
- Stem walls
- Crawlspaces
- Helical piles
- Driven piles
- Elevated coastal foundations
- Engineered hybrid systems
- Custom foundations

Ask for:

- Site elevation
- Finished-floor target
- Soil information
- Geotechnical report
- Flood information
- Groundwater
- Available bearing information
- Drainage strategy
- Utility clearances
- Anchor information
- Structural reactions
- Delivery and installation constraints

Generate conceptual support layouts that reflect the actual container
arrangement.

Do not assume corner supports alone remain adequate after substantial
wall removal or modification.

Do not show conceptual foundation pricing as a finalized engineered
foundation design.

============================================================
SECTION 29 — FOUNDATION AND PLUMBING COORDINATION
============================================================

Connect foundation, site, floor and plumbing geometry.

The R3 sample currently shows a preliminary main drain exit
approximately 20-7/8 inches below the steel frame.

Determine:

- Finished-floor elevation
- Bottom-of-steel elevation
- Bottom-of-pipe elevation
- Ground elevation
- Utility inlet elevation
- Required working clearance
- Foundation interference
- Crossing conflicts
- Maintenance accessibility

Show a longitudinal drain profile.

Identify where the proposed gravity drainage route cannot be confirmed.

Offer alternative fixture grouping and routing concepts.

Do not automatically raise the building, relocate structural supports
or add sewage pumping without user review.

============================================================
SECTION 30 — CONTINUOUS LOAD PATH AND CONNECTION TRACKING
============================================================

Introduce a structural coordination view showing the intended
relationships between:

- Roof assemblies
- Walls
- Remaining container frames
- Reinforcement
- Inter-container connections
- Floor structure
- Foundation supports
- Anchoring
- Ground

Identify discontinuities and missing professional information.

Generate a connection register with persistent identifiers.

Allow visibility of:

- Unverified connection
- Conceptual connection
- Professionally specified connection
- Reviewed connection
- Installed and inspected connection

Do not infer verified structural continuity from adjacent geometry.

============================================================
SECTION 31 — CONSTRUCTION STAGING AND TEMPORARY CONDITIONS
============================================================

Account for differences between completed construction and temporary
construction conditions.

Track:

- Transportation condition
- Pre-modification condition
- Shop-modified condition
- Lifting condition
- Placement condition
- Temporary support requirements
- Interconnection condition
- Final reinforced condition

Flag modifications that may affect shipping, handling or lifting.

Allow qualified professionals to specify temporary bracing and
fabrication sequencing.

Prevent preliminary structural assumptions from being exported as
approved cutting or lifting instructions.

============================================================
SECTION 32 — FLOOR PLAN GENERATION QUALITY
============================================================

Improve architectural intelligence throughout automatic generation.

Consider:

- Functional room adjacencies
- Public versus private spaces
- Bedroom privacy
- Bathroom access
- Guest access
- Kitchen circulation
- Dining circulation
- Natural light
- Exterior views
- Entry sequence
- Storage
- Sound isolation
- Laundry accessibility
- Maintenance access
- Furniture layout
- Future adaptability

Avoid designs that technically connect rooms but produce awkward
living arrangements.

Generate meaningful, functional architecture.

============================================================
SECTION 33 — ROOM CONNECTIVITY AND CIRCULATION
============================================================

Implement a true room and circulation graph.

Evaluate:

- Access from the main entrance
- Access between common spaces
- Bedroom access
- Bathroom access
- Kitchen access
- Exterior access
- Courtyard access
- Emergency escape considerations
- Dead ends
- Routes through private rooms
- Routes through furniture
- Door clearances
- Width restrictions
- Changes in elevation

Evaluate paths using actual usable geometry.

Do not assume a room is accessible simply because two room polygons
share a boundary.

Identify rooms that require travel through a bedroom, bathroom,
office or other private room.

Allow intentional arrangements to be acknowledged as preferences
when appropriate.

============================================================
SECTION 34 — ROOM DIMENSIONS AND USABLE SPACE
============================================================

For every room calculate:

- Gross area
- Finished area
- Usable area
- Clear width
- Clear depth
- Narrowest meaningful passage
- Ceiling height
- Obstructed ceiling height
- Furniture footprint
- Free floor area
- Storage area
- Exterior opening area

For irregular rooms, show meaningful dimension segments.

Avoid describing an entire L-shaped room using misleading overall
rectangular dimensions.

Distinguish small entrance recesses from the primary usable room area.

Generate room data sheets.

============================================================
SECTION 35 — BEDROOM DESIGN
============================================================

Improve bedroom generation and validation.

Support:

- Twin
- Full
- Queen
- King
- California king
- Bunk beds
- Custom furniture

Evaluate:

- Bed access
- Nightstand positions
- Dresser operation
- Closet access
- Door interaction
- Window access
- Emergency escape opening access
- Privacy
- HVAC service
- Furniture delivery
- Electrical locations
- Ceiling fixtures
- Circulation

Do not allow furniture to obstruct required access or openings.

Show alternatives for bedroom arrangement.

============================================================
SECTION 36 — BATHROOM DESIGN
============================================================

Differentiate accurately between:

- Full bathroom
- Three-quarter bathroom
- Half bathroom
- Powder room
- Wet room
- Accessible bathroom

For the R3 sample, report two full bathrooms and one half bathroom
where supported by the fixture model.

Do not display a misleading generic three-bathroom count.

Evaluate:

- Fixture clearances
- Door swings
- Shower entry
- Tub access
- Vanity drawer operation
- Toilet privacy
- Plumbing access
- Ventilation
- Waterproofing zones
- Storage
- Towel access
- Maintenance access

Support enlarged bathroom plans.

Offer alternatives for the R3 primary bathroom and half bathroom.

============================================================
SECTION 37 — KITCHEN DESIGN
============================================================

Implement a more intelligent kitchen layout engine.

Support:

- Single-wall
- Galley
- L-shaped
- U-shaped
- Peninsula
- Island
- Open kitchen
- Multiple work zones

Account for:

- Sink
- Refrigerator
- Range
- Oven
- Dishwasher
- Microwave
- Pantry
- Landing areas
- Countertop workspace
- Appliance opening envelopes
- Drawer operation
- Cabinet operation
- Trash location
- Seating
- Walkways
- Ventilation

The R3 kitchen work triangle is approximately 34 feet 9-1/2 inches.

Offer alternative appliance arrangements that reduce unnecessary travel.

Treat kitchen work-triangle preferences as ergonomic guidance unless
a verified applicable requirement establishes otherwise.

Support modern multi-cook and multi-zone kitchens.

============================================================
SECTION 38 — DINING AND LIVING SPACES
============================================================

Calculate furniture operating envelopes.

Dining chair validation must include:

- Occupied chair position
- Chair pullout distance
- Access behind occupied chairs
- Nearby walls
- Nearby furniture
- Main circulation routes

Resolve the R3 dining-chair clearance issue.

Living room evaluation should include:

- Seating layout
- Viewing distance
- Television alignment
- Glare
- Conversation arrangement
- Table access
- Exterior views
- Electrical access
- Walking paths

Allow alternate furniture arrangements to be generated automatically.

============================================================
SECTION 39 — THEATER AND MEDIA ROOM DESIGN
============================================================

Improve dedicated theater design.

Support:

- Individual theater seats
- Recliners
- Sofas
- Multiple seating rows
- Risers
- Projectors
- Television displays
- Equipment racks
- Acoustic treatment
- Speaker layouts
- Ambient lighting
- Blackout treatments

Evaluate:

- Fully reclined seating positions
- Row access
- Aisle clearances
- Viewing angles
- Projection paths
- Sightlines
- Door access
- Heat-generating equipment
- Ventilation
- Equipment service access
- Sound transfer to bedrooms

The R3 theater currently has limited row spacing and is accessed
through the study.

Provide alternate layouts, including independent access where practical.

Do not automatically require windows in a dedicated theater solely
because other living spaces benefit from daylight.

Evaluate its actual room classification and applicable ventilation,
lighting and egress requirements.

============================================================
SECTION 40 — OFFICE AND STUDY DESIGN
============================================================

Improve office planning.

Evaluate:

- Desk dimensions
- Chair operating envelopes
- Monitor orientation
- Daylight glare
- Video call backgrounds
- Electrical service
- Network service
- Storage
- Acoustic privacy
- Access to adjacent rooms

Remove duplicate daylight warnings.

Distinguish each affected workstation by object identifier.

Offer alternate desk orientations.

============================================================
SECTION 41 — STORAGE, LAUNDRY AND SERVICE SPACES
============================================================

Add dedicated planning tools for:

- Laundry
- Mechanical closets
- Water heaters
- Electrical panels
- Network cabinets
- Cleaning storage
- Linen storage
- Pantry
- General storage

Include:

- Appliance dimensions
- Door opening envelopes
- Manufacturer service clearance
- Replacement routes
- Shutoff access
- Drain pans where applicable
- Ventilation
- Dryer exhaust
- Water connections
- Electrical connections
- Drainage
- Noise and vibration considerations

Do not place service equipment where it cannot be maintained or
replaced.

============================================================
SECTION 42 — DOOR ENGINE
============================================================

Improve all door geometry and validation.

Support:

- Hinged
- Double hinged
- Pocket
- Sliding
- Barn
- Folding
- French
- Pivot
- Exterior patio
- Original container cargo doors
- Custom doors

Track:

- Nominal size
- Rough opening
- Actual clear opening
- Frame
- Handing
- Swing direction
- Pocket cavity
- Hardware
- Threshold
- Operating envelope
- Adjacent framing
- Product information

Fix the R3 D14 and IW10 conflict.

Evaluate:

- Reversing the pocket
- Moving the intersecting partition
- Relocating the opening
- Selecting a different door type
- Using a professionally specified compatible framing system

Do not treat a written workaround as corrected geometry.

============================================================
SECTION 43 — WINDOW AND EXTERIOR OPENING ENGINE
============================================================

Support actual window products and operating types.

Track:

- Unit dimensions
- Rough opening
- Frame dimensions
- Glazed area
- Actual openable area
- Clear escape opening
- Sill height
- Head height
- Opening direction
- Product approval information
- Design pressure
- Impact rating
- Energy attributes
- Installation details
- Safety glazing information

Do not infer actual clear opening from nominal window dimensions.

Provide a product selection workflow.

Allow placeholder openings during concept design.

Clearly distinguish assumed openings from selected products.

============================================================
SECTION 44 — ACCESSIBILITY AND AGING IN PLACE
============================================================

Provide optional accessibility preferences.

Support:

- Step-free entrances
- Wider circulation routes
- Wheelchair turning areas
- Accessible bathrooms
- Accessible showers
- Accessible kitchens
- Reach ranges
- Future grab-bar reinforcement
- Accessible bedrooms
- Accessible exterior transitions

Allow users to select applicable accessibility standards when relevant.

Do not imply every private residence is automatically subject to
commercial accessibility regulations.

Distinguish voluntary accessibility improvements from mandatory
requirements.

Generate an accessibility overlay and issue report.

============================================================
SECTION 45 — FURNITURE LIBRARY AND VISUAL QUALITY
============================================================

Replace simplistic labeled furniture rectangles with professional
architectural symbols and appropriate 3D models.

Include:

- Beds with pillows
- Sofas
- Recliners
- Dining sets
- Desks
- Chairs
- Cabinets
- Appliances
- Bathroom fixtures
- Wardrobes
- Shelving
- Outdoor furniture
- Theater seating

Maintain accurate physical dimensions.

Provide:

- Simplified architectural symbols
- Detailed symbols
- Realistic 3D representations
- User-defined furniture
- Manufacturer-specific dimensions
- Operating envelopes
- Clearance overlays

Furniture must remain editable.

Do not sacrifice dimensional accuracy for visual appearance.

============================================================
SECTION 46 — ELECTRICAL SYSTEM COORDINATION
============================================================

Expand electrical planning beyond symbolic device placement.

Support:

- Service entry
- Meter location
- Main disconnect
- Main panel
- Subpanels
- General receptacles
- Dedicated appliance circuits
- Lighting
- Exterior lighting
- Switches
- Multi-location switching
- Smoke alarms
- Carbon monoxide alarms
- HVAC connections
- Water heating
- EV charging
- Generator connection concepts
- Solar integration
- Battery storage
- Low-voltage systems

Track actual circuit relationships.

Validate schedule consistency.

The R3 reference currently lists 28 circuits and 33 breaker spaces.

Ensure circuit quantity, pole count, breaker spaces and proposed
panel capacity are consistently represented.

Do not infer service capacity from a simple sum of breaker ratings.

Support professionally verified load calculations and equipment data.

============================================================
SECTION 47 — ELECTRICAL ROUTING AND STEEL PENETRATIONS
============================================================

Improve routing through joined steel containers.

Detect:

- Corner posts
- Top rails
- Bottom rails
- Remaining structural walls
- Reinforcement
- Pocket-door cavities
- Plumbing conflicts
- HVAC conflicts
- Exterior exposure
- Inaccessible junctions

Resolve or clearly identify the R3 General Outlets 5 corner-post
routing conflict.

Investigate the 24 circuits crossing container boundaries.

Optimize approved routing corridors.

Allow coordinated sleeves and shared pathways where professionally
permitted.

Track each proposed penetration.

Do not automatically authorize drilling protected structural members.

Include steel-edge protection, weatherproofing and review status.

============================================================
SECTION 48 — LIGHTING AND SWITCH PLANNING
============================================================

Provide:

- Room lighting layouts
- Fixture schedules
- Switch-to-light associations
- Multi-way controls
- Exterior lighting
- Courtyard lighting
- Task lighting
- Accent lighting
- Emergency lighting where applicable
- Fan controls
- Dimming
- Smart controls

Generate a reflected ceiling plan.

Calculate preliminary lighting coverage using appropriate fixture data
when available.

Do not claim verified lighting performance from fixture counts alone.

Include lighting fixtures in the cost estimate.

============================================================
SECTION 49 — LOW-VOLTAGE AND TECHNOLOGY
============================================================

Add an optional low-voltage planning system.

Include:

- Structured cabling
- Ethernet outlets
- Fiber pathways
- Wi-Fi access points
- Network racks
- PoE equipment
- Security cameras
- Doorbells
- Access control
- Alarm systems
- Audio systems
- Home automation
- Exterior connectivity
- Backup power

Account for steel walls and their effect on wireless propagation.

Allow users to enter access-point characteristics and measured data.

Show estimated wireless coverage as an approximation.

Do not represent an uncalibrated coverage model as an RF survey.

Generate cable schedules, termination lists and cost estimates.

============================================================
SECTION 50 — PLUMBING SYSTEM RECONCILIATION
============================================================

Audit the entire plumbing graph.

The R3 plumbing schedule identifies P2 as a dishwasher draining through
the kitchen sink, while the drain elevation schedule associates P2
with a four-inch segment.

Determine whether this is:

- An incorrect fixture assignment
- A shared downstream main
- A diagram labeling defect
- A schedule generation defect
- An actual routing error

Separate fixture connections from downstream shared pipe segments.

Use independent identifiers for:

- Fixtures
- Branches
- Junctions
- Stacks
- Main drains
- Vents
- Cleanouts
- Service connections

Ensure the same topology appears in the model, plan, riser diagram,
elevation schedule, quantities and estimate.

============================================================
SECTION 51 — PLUMBING DESIGN AND ROUTING
============================================================

Implement coordinated preliminary plumbing routing.

Support:

- Cold water
- Hot water
- Hot-water recirculation
- Sanitary drainage
- Vent systems
- Cleanouts
- Condensate
- Exterior water
- Water treatment
- Well systems
- Septic connections
- Municipal connections
- Rainwater systems
- Optional reuse systems where permitted

Optimize wet-wall proximity.

Calculate:

- Actual centerline lengths
- Vertical offsets
- Preliminary slopes
- Invert elevations
- Fittings
- Penetrations
- Access points
- Service requirements

Avoid automatic assumptions that all pipe sizes or slopes have one
universal value.

Use verified applicable criteria and professional inputs.

============================================================
SECTION 52 — PLUMBING PROFILE AND RISER DIAGRAMS
============================================================

Create readable coordinated diagrams.

Include:

- Water supply riser
- Hot-water riser
- Sanitary riser
- Vent riser
- Main drain profile
- Fixture connections
- Branch identification
- Direction arrows
- Elevation references
- Pipe segment identifiers
- Cleanouts
- Service entry and exit

Clearly distinguish schematic routing from actual coordinated geometry.

Do not draw lines through structural elements without displaying
corresponding unresolved coordination issues.

============================================================
SECTION 53 — WATER HEATING AND APPLIANCE SELECTION
============================================================

Implement an equipment selection workflow.

The R3 electrical design assumes a 240-volt water heater while the
equipment fuel source is unresolved.

Correct this dependency.

Support:

- Electric tank
- Electric tankless
- Gas tank
- Gas tankless
- Heat-pump water heater
- Solar-assisted systems
- Other user-defined equipment

Changing an equipment type must update:

- Electrical requirements
- Fuel requirements
- Plumbing connections
- Ventilation
- Exhaust
- Condensate
- Service clearances
- Installation costs
- Operating costs
- Applicable findings

Ensure unresolved equipment assumptions are visible without creating
contradictory drawings.

============================================================
SECTION 54 — HVAC COVERAGE AND DISTRIBUTION
============================================================

Improve room-by-room mechanical planning.

The R3 sample identifies several rooms without direct conditioning.

Support:

- Ducted systems
- Ductless mini-splits
- Multi-zone systems
- Transfer air
- Return-air paths
- Ventilation systems
- Dedicated dehumidification
- Exhaust fans
- Heat recovery
- Energy recovery
- Hybrid systems

Distinguish:

- Direct conditioning
- Indirect conditioning
- Transfer-air strategy
- Exhaust-only space
- Intentionally unconditioned space
- Unresolved conditioning strategy

Do not assume every closet or bathroom needs an independent air
conditioning unit.

Do not assume an open door provides adequate conditioning.

Evaluate normal closed-door conditions and available transfer paths.

============================================================
SECTION 55 — HVAC LOAD CALCULATION INPUTS
============================================================

Prepare complete room-by-room load calculation inputs.

Include:

- Location
- Climate
- Orientation
- Exterior surface areas
- Roof assemblies
- Wall assemblies
- Floor assemblies
- Insulation
- Thermal bridging
- Windows
- Doors
- Shading
- Infiltration assumptions
- Ventilation
- Occupancy
- Internal gains
- Equipment
- Indoor design conditions

Support import and attachment of professional load calculations.

If implementing a preliminary thermal estimator, clearly document
methodology, assumptions and limitations.

Do not falsely claim ACCA Manual J certification or compliance.

Do not select final HVAC equipment solely from square footage.

============================================================
SECTION 56 — HUMIDITY, CONDENSATION AND CORROSION
============================================================

Make moisture performance a major container-specific design feature.

Evaluate:

- Exterior climate
- Steel surface temperatures
- Indoor humidity
- Dew-point conditions
- Vapor control
- Air leakage
- Thermal bridging
- Interior insulation
- Exterior insulation
- Roof insulation
- Floor insulation
- Moisture retention
- Concealed cavities
- Corrosion exposure
- Condensate disposal

Support wall, roof and floor assembly comparisons.

Identify potentially problematic assembly combinations.

Do not assume one insulation type or vapor-control strategy is
universally correct.

Provide moisture-risk screening and identify when more detailed
building-science analysis is required.

============================================================
SECTION 57 — INSULATION AND WALL ASSEMBLY DESIGNER
============================================================

Support configurable construction assemblies.

Allow layers including:

- Existing steel
- Protective coating
- Air barrier
- Rigid insulation
- Spray foam
- Mineral wool
- Framing
- Service cavity
- Vapor-control layer
- Drywall
- Interior finish
- Exterior cladding
- Ventilated rainscreen
- Membrane
- Custom materials

Track:

- Thickness
- Coverage
- Thermal properties
- Weight
- Cost
- Material quantity
- Fire performance information
- Compatibility
- Product data

Changing assembly thickness must update finished room dimensions,
usable area, ceiling height, openings, furniture clearances, quantities
and estimates.

R3 currently assumes wall and ceiling lining thicknesses.

Replace hidden assumptions with explicit editable project defaults.

============================================================
SECTION 58 — ENERGY AND OPERATING COST ESTIMATOR
============================================================

Add an optional preliminary operating-cost estimator.

Support:

- Local electricity rates
- Fuel costs
- Climate data
- HVAC efficiency
- Water heating
- Lighting
- Appliances
- Solar production
- Battery storage
- Dehumidification
- Insulation alternatives
- Roof color and surface properties where supported
- Shading
- Occupancy patterns

Allow project-specific utility pricing.

Compare annual and monthly estimates.

Display:

- Assumptions
- Estimated consumption
- Estimated operating cost
- Confidence range
- Upgrade cost
- Approximate payback
- Sensitivity analysis

Do not confuse preliminary operating estimates with certified energy
modeling.

============================================================
SECTION 59 — SOLAR, BATTERY AND BACKUP POWER
============================================================

Support optional renewable-energy planning.

Include:

- Roof-mounted solar
- Independent solar canopy
- Ground-mounted solar
- Battery systems
- Backup generators
- Critical-load panels
- EV charging
- Equipment locations
- Preliminary cable pathways
- Maintenance access
- Shading
- Roof conflicts

Coordinate proposed solar equipment with factory roof configurations.

Do not assume factory roofs can support solar equipment without
appropriate structural verification.

Track additional support and attachment requirements.

============================================================
SECTION 60 — FIRE, LIFE SAFETY AND EMERGENCY ACCESS
============================================================

Expand coordinated screening for:

- Escape openings
- Exterior doors
- Emergency routes
- Smoke alarms
- Carbon monoxide alarms
- Fire separation
- Equipment clearances
- Garage separation
- Interior finishes
- Concealed spaces
- Foam insulation protection
- Fire stopping
- Penetrations
- Exterior access
- Emergency responder considerations

Evaluate applicable requirements through the verified rule system.

Do not substitute general recommendations for jurisdiction-specific
requirements.

Keep unresolved manufacturer and assembly information visible.

============================================================
SECTION 61 — CODE SCREENING AND SOURCE VERIFICATION
============================================================

Comprehensively audit the code screening system.

R3 currently references Florida Building Code Residential,
9th Edition (2026), with 29 screened rules, 22 unverified rules
and seven not applicable rules.

That must not be presented as a meaningful successful code-compliance
check.

For every rule store:

- Jurisdiction
- Code family
- Edition
- Effective date
- Expiration or supersession date
- Section
- Source URL
- Source publication information
- Applicability conditions
- Measurement method
- Verified threshold
- Units
- Exceptions
- Verification status
- Reviewer
- Verification date
- Last update

Check current authoritative publications and applicable local
amendments.

Investigate the existing assertion regarding container provisions in
Florida editions instead of copying it forward without verification.

Keep model-code comparisons separate from adopted legal requirements.

Never automatically convert an unverified rule into a verified rule.

Do not fabricate citations or thresholds.

============================================================
SECTION 62 — CODE SCREENING RESULT STATES
============================================================

Support clear independent result states:

- Verified requirement satisfied by entered information
- Verified requirement potentially violated
- Insufficient project information
- Source not verified
- Rule not implemented
- Not applicable
- Professional interpretation required
- Local authority determination required

Provide coverage statistics.

Show:

- Total rules available
- Rules applicable
- Rules evaluated
- Rules verified
- Rules with missing input
- Rules requiring professional review
- Areas outside software coverage

Avoid broad statements that a project meets code.

Do not imply a model-code simplified container method is applicable
to multi-container residential construction merely because individual
container dimensions appear acceptable.

============================================================
SECTION 63 — REGION AND ENVIRONMENTAL DESIGN DATA
============================================================

Support location-dependent project data including:

- Wind criteria
- Exposure
- Flood information
- Rainfall
- Climate zone
- Snow where applicable
- Seismic considerations
- Coastal exposure
- Corrosion environment
- Soil conditions
- Termite considerations
- Local amendments
- Utility requirements

Provide source, date and confidence information.

Allow manually verified overrides.

Never silently apply generic Florida values to every Florida property.

Do not assume a Jacksonville project has the same environmental
requirements as every other Florida project.

============================================================
SECTION 64 — CROSS-TRADE CLASH DETECTION
============================================================

Upgrade the clash engine to true coordinated spatial analysis where
adequate geometry exists.

Evaluate:

- Electrical versus structure
- Plumbing versus structure
- HVAC versus structure
- Plumbing versus electrical
- HVAC versus plumbing
- Doors versus framing
- Doors versus furniture
- Windows versus cabinets
- Equipment versus service clearances
- Pipe slopes versus foundations
- Insulation versus equipment
- Roof penetrations versus drainage
- Ceiling systems versus headroom

Classify findings as:

- Confirmed physical collision
- Clearance conflict
- Required penetration
- Unverified route
- Missing geometry
- Potential installation conflict
- Maintenance conflict

Do not treat untested systems as clash-free.

Show visual locations in 2D and 3D.

============================================================
SECTION 65 — PENETRATION REGISTER
============================================================

Create a centralized penetration register.

Track:

- Unique identifier
- Service
- Container
- Surface
- Host component
- Position
- Elevation
- Size
- Purpose
- Associated equipment
- Structural review
- Sleeve information
- Edge protection
- Waterproofing
- Fire stopping where applicable
- Corrosion protection
- Installation status
- Inspection information

Group duplicate or shared penetrations appropriately.

Coordinate across all trades.

Generate schedules and drawings from the register.

============================================================
SECTION 66 — PROFESSIONAL ARCHITECTURAL DRAWING ENGINE
============================================================

Substantially improve 2D document presentation.

The current R3 architectural drawings contain useful information but
still look like direct exports from a software editor.

Implement professional drafting conventions.

Provide:

- Consistent line weights
- Clear wall poche
- Appropriate cut-plane representation
- Accurate door swings
- Proper window symbols
- Detailed furniture symbols
- Architectural fixture symbols
- Consistent fonts
- Clear room tags
- Clean dimension strings
- North arrows
- Scale indicators
- Section markers
- Elevation markers
- Detail references
- Appropriate drawing titles
- Consistent margins
- Professional title blocks

Use vector geometry wherever practical.

Ensure drawings remain readable when printed in monochrome.

============================================================
SECTION 67 — SEPARATE DRAWING SHEETS
============================================================

Do not overload one architectural drawing with every possible layer.

Create logically separated sheets such as:

G-001 Cover sheet
G-002 Drawing index
G-003 Project data and assumptions
G-004 General notes
G-005 Code screening summary

C-101 Site plan
C-102 Site grading and drainage
C-103 Site utilities
C-104 Delivery and staging

A-101 Architectural floor plan
A-102 Interior dimension plan
A-103 Furniture and circulation plan
A-104 Enlarged kitchen plans
A-105 Enlarged bathroom plans
A-106 Accessibility plan
A-107 Container overlay
A-108 Reflected ceiling plan
A-109 Finish plan

A-151 Roof plan
A-152 Roof drainage plan
A-153 Roof joint details

A-201 Exterior elevations
A-202 Additional elevations
A-301 Building sections
A-302 Wall sections
A-303 Enlarged details

A-401 Door schedule
A-402 Window schedule
A-403 Room finish schedule

S-101 Foundation coordination plan
S-102 Container support plan
S-201 Structural modification plans
S-202 Container cutting elevations
S-301 Reinforcement and connection information

E-101 Power plan
E-102 Lighting plan
E-103 Low-voltage plan
E-201 Electrical schedules
E-301 Electrical diagrams

P-101 Water supply
P-102 Sanitary drainage
P-103 Ventilation and cleanouts
P-201 Plumbing risers
P-202 Drain profiles

M-101 HVAC layout
M-102 Ventilation
M-103 Equipment and condensate
M-201 Mechanical schedules

Coordinate numbering with existing conventions.

Only generate relevant sheets.

Do not create empty placeholder sheets.

============================================================
SECTION 68 — AUTOMATIC DRAWING SCALE AND SHEET LAYOUT
============================================================

Optimize drawing placement based on actual geometry and available
printable space.

Support:

- Letter
- Legal
- Tabloid
- ARCH C
- ARCH D
- ARCH E
- A4
- A3
- A2
- A1
- A0
- Custom sizes

Use recognized architectural scales.

Select the largest appropriate scale that accommodates the drawing,
annotations and title block.

Avoid excessive unused margins.

Do not stretch geometry to fill a sheet.

Support separate enlarged views when the overall plan cannot remain
readable.

Clearly identify diagrams that are not to scale.

Verify exported PDF scale mathematically and using rendered output.

============================================================
SECTION 69 — ANNOTATION COLLISION PREVENTION
============================================================

Implement a dedicated annotation placement engine.

Prevent:

- Text overlapping text
- Text overlapping dimensions
- Labels overlapping furniture
- Labels overlapping plumbing fixtures
- Door tags covering door swings
- Room numbers obscuring walls
- Dimensions crossing unrelated annotations
- Section markers obscuring equipment
- Container seams crossing room text
- Leaders crossing important labels
- Clipped content
- Table cells overflowing
- Title block interference

Use:

- Candidate label locations
- Collision detection
- Priority ordering
- Leader lines
- Text masks
- Controlled wrapping
- Alternate sheet placement
- Enlarged detail views

Do not solve collisions by continuously shrinking text below readable
print sizes.

R3 currently passes drawing quality checks despite annotation crowding.

Correct the quality-control implementation.

============================================================
SECTION 70 — DIMENSIONING ENGINE
============================================================

Provide coordinated dimension layers.

Include:

- Overall exterior dimensions
- Container grid dimensions
- Container offsets
- Interior room dimensions
- Finished clear dimensions
- Partition locations
- Door locations
- Window locations
- Opening locations
- Centerline dimensions
- Fixture locations
- Foundation locations
- Structural cut dimensions
- Elevation dimensions
- Ceiling heights
- Floor transitions

Avoid unnecessary fractional precision.

Allow project-specific rounding settings.

Keep construction-critical dimensions tied to authoritative geometry.

Detect incomplete dimension chains.

Ensure displayed dimension chains reconcile with overall dimensions
within documented presentation tolerances.

============================================================
SECTION 71 — ELEVATIONS, SECTIONS AND DETAILS
============================================================

Improve actual generated building elevations and sections.

Show where applicable:

- Ground line
- Existing grade
- Proposed grade
- Finished floor
- Foundation
- Container frame
- Interior floor buildup
- Ceiling buildup
- Wall assemblies
- Roof assembly
- Doors
- Windows
- Insulation
- Exterior cladding
- Mechanical equipment
- Roof drainage
- Courtyard relationships
- Deck transitions
- Vertical clearances

Generate sections from actual model geometry.

Avoid decorative drawings that contradict the floor plan.

Support user-positioned section lines.

Generate enlarged details for selected assemblies.

Do not invent unresolved construction details.

============================================================
SECTION 72 — CONTAINER FABRICATION DRAWINGS
============================================================

Develop a dedicated container modification drawing package.

For every container show:

- Unique identification
- Orientation
- Plan position
- All relevant exterior faces
- Existing cargo doors
- Original structural components
- Proposed openings
- Removed panels
- Retained panels
- Opening dimensions
- Reference origin
- Distances to edges
- Proposed service penetrations
- Entered reinforcement
- Connection references
- Corrosion treatment
- Outstanding review requirements

Clearly distinguish:

- Conceptual modification drawing
- Professionally reviewed fabrication drawing
- Released fabrication information

Never describe unresolved preliminary cutting geometry as approved
fabrication instructions.

============================================================
SECTION 73 — PROFESSIONAL 3D VISUALIZATION
============================================================

Improve the 3D model and rendering quality.

Include:

- Accurate container proportions
- Corrugation
- Corner castings
- Rails
- Openings
- Door and window frames
- Interior partitions
- Furniture
- Cabinets
- Appliances
- Fixtures
- Floor finishes
- Ceiling finishes
- Lighting
- Exterior materials
- Decks
- Landscaping
- Roof options
- Site grading

Improve:

- Material quality
- Shadows
- Ambient lighting
- Reflections
- Camera positioning
- Perspective
- Exposure
- Texture scale
- Anti-aliasing
- Rendering performance

Do not introduce geometry that does not exist in the project model.

============================================================
SECTION 74 — WALKTHROUGH AND INSPECTION MODES
============================================================

Provide:

- First-person walkthrough
- Orbit view
- Top-down view
- Dollhouse view
- Exploded view
- Section box
- Roof visibility toggle
- Ceiling visibility toggle
- Wall visibility toggle
- Furniture visibility toggle
- Structural mode
- Electrical mode
- Plumbing mode
- HVAC mode
- Insulation mode
- Drainage mode
- Collision mode
- Measurement mode
- Daylight mode

Doors should operate where supported.

Use actual room heights and camera scale.

Allow users to save named camera positions.

Support mobile and desktop controls.

============================================================
SECTION 75 — PDF DOCUMENT ORGANIZATION
============================================================

The R3 reference document is 86 pages.

Do not assume more pages automatically means better documentation.

Separate information by intended audience.

Provide export presets:

1. Homeowner presentation
2. Concept design
3. Architectural drawing set
4. Contractor review package
5. Structural professional review package
6. Mechanical, electrical and plumbing package
7. Material takeoff package
8. Cost estimate package
9. Procurement package
10. Construction coordination package
11. Complete project archive
12. Custom selected sheets

Allow users to include or exclude individual sections.

Avoid inserting lengthy cutting schedules and repetitive warnings
into homeowner presentation documents.

Preserve complete technical information in dedicated appendices.

============================================================
SECTION 76 — EXECUTIVE SUMMARY
============================================================

Create a professional one-to-three-page executive summary.

Include:

- Project rendering
- Floor plan
- Location
- Container types and count
- Finished area
- Gross area
- Bedrooms
- Full bathrooms
- Half bathrooms
- Courtyard and exterior areas
- Construction method
- Foundation selection
- Roof selection
- Estimated priced scope
- Remaining unknown costs
- Budget status
- Major design risks
- Top recommended improvements
- Design maturity
- Next actions

Use clear, concise language.

Distinguish preliminary cost from expected completed project cost.

============================================================
SECTION 77 — PDF NAVIGATION AND TYPOGRAPHY
============================================================

Improve document usability.

Include:

- Clickable table of contents
- PDF bookmarks
- Page numbers
- Drawing identifiers
- Internal hyperlinks
- Cross-references
- Revision identifiers
- Consistent headers
- Consistent footers
- Searchable text
- Embedded fonts where appropriate
- Repeated table headers
- Controlled page breaks
- Proper text wrapping
- Consistent measurement notation
- Appropriate blank space

Avoid:

- Orphan headings
- Isolated table rows
- Awkward paragraph breaks
- Duplicate sentences
- Unexplained abbreviations
- Developer terminology
- Raw internal identifiers in homeowner documents
- Internal milestone references

Remove user-facing language such as "milestone 8" from generated
construction documents.

============================================================
SECTION 78 — COST ENGINE RESTRUCTURING
============================================================

Audit and improve the estimating engine.

Separate:

- Measured quantities
- Estimated quantities
- Unit prices
- Material
- Labor
- Equipment
- Delivery
- Subcontractors
- Allowances
- Professional fees
- Taxes
- Overhead
- Profit
- Contingency
- Owner-supplied items
- Excluded items
- Unknown items

Every estimate line must have a unique identifier.

Prevent double counting between assembly pricing and detailed material
pricing.

Where published sources include combined labor and materials, do not
invent a breakdown.

Provide a complete scope reconciliation.

============================================================
SECTION 79 — ESTIMATE COMPLETENESS AND CONFIDENCE
============================================================

The R3 sample reports approximately $401,275 in priced work.

It also has substantial missing scope and provisional allowances.

Do not present that number as a reliable completed-home price.

Display separately:

- Confirmed quoted cost
- Measured estimated cost
- Provisional allowances
- Unpriced required scope
- Optional scope
- Excluded scope
- Estimated overhead
- Estimated profit
- Estimated contingency
- Estimated taxes
- Total currently priced
- Preliminary completed-project range when sufficiently supported

Provide meaningful confidence ratings.

Explain the main drivers of uncertainty.

Reconcile the difference between 19 missing cost findings and
17 unpriced categories if those counts represent different concepts.

Do not generate false precision for uncertain estimates.

============================================================
SECTION 80 — COMPLETE COST CATEGORY COVERAGE
============================================================

Include configurable categories for:

- Land
- Survey
- Soil testing
- Architecture
- Engineering
- Permitting
- Impact fees
- Site clearing
- Demolition
- Earthwork
- Drainage
- Utility connections
- Well
- Septic
- Driveway
- Container purchase
- Container inspection
- Transportation
- Crane
- Rigging
- Staging
- Temporary works
- Foundations
- Anchoring
- Cutting
- Reinforcement
- Welding
- Inter-container connections
- Rust remediation
- Coatings
- Roof repairs
- Roof-joint weatherproofing
- Optional secondary roofing
- Gutters and drainage
- Windows
- Doors
- Insulation
- Interior framing
- Drywall
- Floor preparation
- Flooring
- Paint
- Cabinets
- Countertops
- Appliances
- Plumbing
- Fixtures
- Water heating
- Electrical
- Lighting fixtures
- HVAC
- Ventilation
- Dehumidification
- Low voltage
- Solar
- Decks
- Courtyards
- Landscaping
- Fencing
- Equipment hire
- Waste removal
- Inspections
- Testing
- General conditions
- Contractor overhead
- Contractor profit
- Contingency
- Sales tax
- Financing costs
- Construction insurance
- Final cleaning

Allow optional categories to be marked intentionally excluded.

Do not treat missing costs as zero.

============================================================
SECTION 81 — ORIGINAL ROOF COST ACCOUNTING
============================================================

When a factory roof is retained:

Do not charge for a new secondary roof automatically.

Instead calculate applicable scope such as:

- Existing-condition inspection
- Cleaning
- Repairs
- Corrosion remediation
- Protective coating
- Inter-container joint protection
- Flashing
- Penetration treatment
- Drainage provisions
- Insulation
- Interior ceiling treatment
- Professional review
- Future maintenance

Allow zero additional roof-covering expenditure when explicitly
supported by the selected scope.

A zero-dollar secondary roof is different from an unknown roof
weatherproofing cost.

Represent those conditions accurately.

============================================================
SECTION 82 — REGIONAL PRICING AND SOURCE MANAGEMENT
============================================================

Improve pricing data management.

Support:

- National rates
- State rates
- Regional rates
- ZIP-code-specific rates where available
- Supplier quotes
- Contractor quotes
- User-entered prices
- Custom labor rates
- Historical project prices
- CSV import
- Price book management

For each price track:

- Source
- Date
- Location
- Currency
- Unit
- Included scope
- Excluded scope
- Labor inclusion
- Material inclusion
- Tax inclusion
- Confidence
- Expiration date

Flag stale pricing.

Allow prices to be updated without unexpectedly modifying an archived
project estimate.

Provide estimate snapshots and price-change comparisons.

============================================================
SECTION 83 — BUDGET AND AFFORDABILITY OPTIMIZATION
============================================================

Provide a budget optimization workspace.

Allow users to specify:

- Absolute maximum budget
- Preferred budget
- Budget including land
- Budget excluding land
- Owner labor
- Contractor-built
- DIY portions
- Contingency preference
- Financing constraints
- Optional features

Generate cost-saving alternatives with estimated impacts.

Examples:

- Reduce steel removal
- Reduce container count
- Simplify foundations
- Retain factory roofs
- Consolidate plumbing
- Reduce glazing
- Simplify exterior finishes
- Use standard product sizes
- Reduce custom fabrication
- Replace highly modified containers with framed sections
- Phase optional construction

Never prioritize cost savings by removing mandatory safety measures,
concealing unknown costs or assuming professional services are free.

============================================================
SECTION 84 — MATERIAL TAKEOFF ACCURACY
============================================================

Audit every material calculation against actual model geometry.

Include:

- Net area
- Gross area
- Opening deductions
- Overlaps
- Returns
- Waste percentage
- Packaging
- Minimum order quantities
- Supplier stock sizes
- Fasteners
- Adhesives
- Sealants
- Accessories
- Compatibility requirements

Track material confidence:

- Measured
- Derived
- Estimated
- Allowance
- Missing
- Professionally specified
- Supplier confirmed

Prevent misleading quantities derived from unresolved assemblies.

============================================================
SECTION 85 — CUTTING AND MATERIAL OPTIMIZATION
============================================================

Improve material optimization for:

- Lumber
- Steel
- Drywall
- Sheathing
- Insulation
- Trim
- Baseboard
- Casing
- Flooring
- Cladding
- Sheet materials
- Pipe
- Conduit

Support:

- Multiple stock sizes
- Kerf
- End trimming
- Minimum reusable offcuts
- Grain direction
- Product orientation
- Seam restrictions
- Staggered joints
- Available inventory
- Reuse of offcuts
- Cost versus waste optimization

Separate preliminary takeoffs from purchase-ready cutting schedules.

R3 includes extensive detailed cutting schedules despite unresolved
structural and insulation information.

Retain those useful calculations but label their dependency status.

Automatically invalidate affected cutting schedules after design
changes.

============================================================
SECTION 86 — PROCUREMENT AND PURCHASING
============================================================

Create a procurement workspace.

Include:

- Material list
- Supplier
- Product
- SKU
- Quantity
- Unit
- Unit cost
- Extended cost
- Lead time
- Delivery cost
- Required construction phase
- Order status
- Delivery status
- Substitution
- Approval status
- Storage requirements

Allow users to:

- Compare suppliers
- Export requests for quotation
- Import quotations
- Track ordered items
- Track received items
- Track shortages
- Track returns
- Reconcile actual costs

Prevent draft quantities from appearing approved for purchase.

============================================================
SECTION 87 — CONSTRUCTION SEQUENCING
============================================================

Improve the construction checklist into a dependency-aware schedule.

Support:

- Preconstruction
- Survey
- Engineering
- Permits
- Procurement
- Site preparation
- Foundations
- Container inspection
- Fabrication
- Transportation
- Placement
- Connections
- Weatherproofing
- Rough electrical
- Rough plumbing
- Rough mechanical
- Inspections
- Insulation
- Interior finishes
- Fixtures
- Testing
- Final inspections
- Occupancy documentation

Allow:

- Dependencies
- Responsible parties
- Durations
- Material lead times
- Milestones
- Hold points
- Inspection requirements
- Progress tracking
- Actual dates
- Photographs
- Notes

Do not automatically release work dependent on unresolved engineering.

============================================================
SECTION 88 — REVISION MANAGEMENT
============================================================

Implement professional revision management.

Each project revision should capture:

- Geometry
- Assemblies
- Equipment
- Calculations
- Cost assumptions
- Validation results
- Professional information
- Drawings
- Export settings

Support:

- Named revisions
- Automatic snapshots
- Duplicate design
- Branch design
- Compare revisions
- Restore revision
- Change summaries
- Drawing revision clouds
- Cost differences
- Quantity differences
- Issue differences

Provide visual overlays between revisions.

Preserve review information only where the reviewed scope remains
unchanged.

============================================================
SECTION 89 — DESIGN COMPARISON DASHBOARD
============================================================

Create a side-by-side dashboard for any selected designs or revisions.

Compare:

- Visual appearance
- Room layout
- Finished area
- Usable area
- Container count
- Structural modifications
- Largest opening
- Retained steel
- Foundation complexity
- Roof configuration
- Drainage complexity
- Estimated costs
- Unknown costs
- Material waste
- Electrical complexity
- Plumbing complexity
- HVAC complexity
- Energy estimates
- Construction timeline
- Outstanding issues

Allow users to select a preferred design or selectively transfer
compatible design features with validation.

============================================================
SECTION 90 — USER INTERFACE AND WORKFLOW
============================================================

Review and improve the entire application user experience.

The interface should have a logical progression:

1. Projects
2. Property
3. Requirements
4. Generate designs
5. Compare
6. Edit
7. Systems
8. Validate
9. Optimize
10. Estimate
11. Review
12. Export
13. Construction

Avoid overwhelming users with every engineering option at once.

Provide:

- Beginner mode
- Advanced mode
- Professional mode
- Context-sensitive properties
- Inline explanations
- Tooltips
- Visual examples
- Sensible editable defaults
- Searchable settings
- Recently used tools
- Keyboard shortcuts
- Undo and redo
- Autosave
- Clear progress indicators

Make incomplete workflows easy to resume.

============================================================
SECTION 91 — INTERACTIVE ISSUE-TO-FIX WORKFLOW
============================================================

Every actionable finding should provide a direct route to resolution.

Examples:

"No foundation selected"
Button: Configure foundation

"Original roof drainage unknown"
Button: Review factory roof drainage

"Pocket door intersects partition"
Button: Compare door corrections

"Water heater fuel unresolved"
Button: Select water heater

"Kitchen work triangle exceeds preferred distance"
Button: Optimize kitchen

"Missing window product data"
Button: Select window product

"Excessive steel removal"
Button: Generate lower-modification alternatives

"Budget incomplete"
Button: Review unpriced scope

Do not send users to generic settings pages when the affected object
is already known.

============================================================
SECTION 92 — AUTOMATIC DESIGN QUALITY SCORING
============================================================

Implement transparent scoring categories.

Suggested categories:

- Architectural functionality
- Circulation
- Privacy
- Furniture usability
- Structural efficiency
- Construction simplicity
- Envelope completeness
- Mechanical coordination
- Electrical coordination
- Plumbing coordination
- Cost completeness
- Budget confidence
- Energy performance
- Accessibility
- Documentation quality
- Information completeness

Explain every score and its contributing factors.

Do not combine missing information and confirmed failures into one
undifferentiated score.

Do not report 100% readiness when major systems have not been tested.

Keep professional approval independent of software scoring.

============================================================
SECTION 93 — EXPORT AND INTEROPERABILITY
============================================================

Improve project export and import capabilities.

Support existing formats and implement practical additional formats:

- PDF
- SVG
- DXF
- CSV
- XLSX
- JSON project archive
- GLB or GLTF
- OBJ where useful
- IFC where technically supported
- Printable material lists
- Printable schedules

Maintain:

- Units
- Coordinates
- Layers
- Object identifiers
- Room relationships
- Material information
- Revision references

Do not claim full BIM interoperability unless independently tested.

Provide documented limitations and round-trip tests.

============================================================
SECTION 94 — SECURITY, PRIVACY AND PROJECT INTEGRITY
============================================================

Preserve and improve application security.

Review:

- Authentication
- Authorization
- Project ownership
- Tenant isolation where applicable
- File upload handling
- Project imports
- External references
- Export downloads
- Temporary file cleanup
- Input validation
- Dependency maintenance
- Backup and restore
- Audit history
- Sensitive property information
- Shared project links

Validate imported files and archives.

Prevent untrusted project content from executing code.

Do not expose private project data, addresses or attachments through
public example projects.

Preserve existing access controls.

============================================================
SECTION 95 — PERFORMANCE AND RELIABILITY
============================================================

Optimize performance for:

- Large projects
- Multiple stories
- Multiple containers
- Detailed furniture
- Complex 3D geometry
- Large material schedules
- Multi-page PDF generation
- Automatic design generation
- Optimization
- Cross-trade collision detection

Implement:

- Incremental recalculation
- Appropriate caching
- Background processing
- Progress indicators
- Cancellation
- Failure recovery
- Autosave
- Memory management
- Reliable resource cleanup

Avoid blocking the interface during expensive operations.

Prevent partial failed calculations from replacing valid existing
results.

============================================================
SECTION 96 — AUTOMATED REGRESSION TESTING
============================================================

Build automated tests covering:

- Geometry
- Container placement
- Rotation
- Mirroring
- Shared walls
- Removed wall strips
- Openings
- Room detection
- Area calculations
- Volume calculations
- Dimensioning
- Doors
- Furniture
- Roof configuration
- Drainage calculations
- Foundation relationships
- Plumbing topology
- Electrical circuit relationships
- HVAC zoning
- Cost accounting
- Material calculations
- Revision management
- Imports
- Exports
- Saved-project migration

Include unit, integration and end-to-end tests where appropriate.

Add regression fixtures for every confirmed R3 defect.

Test unusual, incomplete and invalid project inputs.

============================================================
SECTION 97 — AUTOMATED VISUAL PDF TESTING
============================================================

Generate actual PDF documents during testing.

Render every page to images at appropriate resolutions.

Validate:

- Missing content
- Clipped text
- Overlapping labels
- Overlapping dimensions
- Incorrect page orientation
- Blank pages
- Broken tables
- Missing fonts
- Tiny text
- Excessive whitespace
- Incorrect drawing scales
- Invalid sheet references
- Incorrect page numbers
- Inconsistent title blocks
- Broken bookmarks
- Incomplete drawings
- Geometry outside printable boundaries

Create visual regression baselines.

Compare changes intelligently so harmless anti-aliasing differences
do not obscure important layout changes.

Review representative rendered pages manually in addition to
automated checks.

Do not mark drawing quality as passed based solely on successful PDF
creation.

============================================================
SECTION 98 — REQUIRED ROOF REGRESSION TESTS
============================================================

Create and test these separate project configurations:

1. Single container retaining the original roof
2. Two adjacent containers retaining original roofs
3. Eight-container courtyard retaining original roofs
4. Original roofs with exterior protective coating
5. Original roofs with joint weatherproofing
6. Factory roofs with independent free-edge drainage
7. Roof with unknown drainage geometry
8. Roof with a known depression
9. Roof with blocked drainage
10. Factory roofs with exterior insulation
11. Secondary shed roof
12. Secondary gable roof
13. Partial canopy
14. Covered courtyard
15. Rooftop deck with unresolved engineering
16. Solar installation with unresolved structural information
17. Mixed roof configurations
18. No roof selection

Verify:

- Retaining the factory roof satisfies the roof-selection requirement
- No secondary roof is automatically priced
- Unknown drainage remains clearly identified
- Free-edge drainage is recognized where supported
- Roof area reconciles across reports
- Roof joints are accounted for
- Required engineering is not silently waived
- Optional upgrades do not become mandatory
- Roof changes update quantities, drawings and estimates

============================================================
SECTION 99 — REQUIRED PINWHEEL REFERENCE VARIANTS
============================================================

Generate at least the following alternatives using the original R3
project as the baseline.

VARIANT A — Corrected original

Preserve:

- Eight 40-foot high-cube containers
- Pinwheel footprint
- Courtyard concept
- Three bedrooms
- Two full bathrooms
- One half bathroom
- Theater
- Study
- Original factory roofs

Correct geometry, circulation, reporting and coordination defects
without unnecessarily changing the design.

VARIANT B — Reduced steel removal

Preserve the main architectural requirements while reducing long
openings and excessive steel removal.

VARIANT C — Lowest practical estimated construction cost

Prioritize reduced fabrication, simplified utility routing, efficient
foundations and retained factory roofs where feasible.

VARIANT D — Hybrid construction

Replace inefficient heavily modified container sections with
conventional or independently framed sections where justified.

VARIANT E — Maximum residential functionality

Prioritize room proportions, bedroom privacy, kitchen efficiency,
bathroom usability, independent theater access, furniture clearance
and storage.

For every variant generate:

- Floor plan
- 3D visualization
- Roof configuration
- Finished area
- Container count
- Steel removal
- Opening schedule
- Estimated cost
- Cost uncertainty
- Missing scope
- Structural review requirements
- Mechanical coordination summary
- Electrical coordination summary
- Plumbing coordination summary
- Advantages
- Disadvantages

Provide a ranked comparison.

Do not claim an alternative is better without supporting measurements.

============================================================
SECTION 100 — FINAL ACCEPTANCE AND DELIVERY
============================================================

Before declaring this implementation complete:

1. Build the application successfully.

2. Run all applicable automated tests.

3. Run the actual application.

4. Open existing saved projects.

5. Verify existing project migration.

6. Open the original R3 Pinwheel project.

7. Test retained factory roof selection.

8. Verify the application does not require an unnecessary secondary
   roof.

9. Verify courtyard drainage remains independently evaluated.

10. Verify all floor-area calculations reconcile.

11. Verify roof-area calculations reconcile.

12. Verify bedroom and bathroom descriptions.

13. Verify all room and opening identifiers.

14. Resolve or correctly classify the D14/IW10 conflict.

15. Investigate and reconcile the dishwasher and drain schedule.

16. Verify electrical routing conflicts.

17. Verify HVAC coverage classifications.

18. Verify equipment selection dependencies.

19. Verify cost accounting and allowance transparency.

20. Generate five materially different Pinwheel alternatives where
    feasible.

21. Generate actual PDF outputs.

22. Render and review every generated PDF page.

23. Verify document readability at intended print sizes.

24. Verify the interactive 3D model agrees with the drawings.

25. Verify all navigation and corrective-action buttons.

26. Verify undo, redo, autosave and revision restoration.

27. Verify no existing working feature has regressed.

28. Verify unresolved professional information remains unresolved.

29. Verify no fake calculations, fabricated approvals or placeholder
    functionality remain in completed features.

30. Update application documentation, help content, screenshots,
    sample projects, changelog and version information.

31. Produce a final implementation report including:

    - Features implemented
    - Existing defects corrected
    - Files and components changed
    - Database migrations
    - Tests executed
    - Test results
    - Remaining limitations
    - Professional inputs still required
    - Before-and-after sample comparisons
    - Updated sample document locations
    - Updated application build information

Do not declare work complete based solely on source code changes.

Verify actual functionality and actual generated documents.

============================================================
ADDITIONAL MANDATORY DEVELOPMENT PRINCIPLES
============================================================

A. Do not confuse an absent secondary roof with an absent roof.

B. Do not confuse a design assumption with a confirmed construction
   specification.

C. Do not confuse container wall retention with structural capacity.

D. Do not confuse a preliminary allowance with a contractor quote.

E. Do not confuse missing cost information with zero cost.

F. Do not confuse room adjacency with usable physical access.

G. Do not confuse schematic routing with coordinated installation
   geometry.

H. Do not confuse successful PDF generation with acceptable drawing
   quality.

I. Do not confuse a completed software check with professional
   approval.

J. Do not force every user into the same construction method.

K. Preserve design freedom while communicating actual limitations.

L. Provide meaningful alternatives whenever possible.

M. Solve correctable problems instead of merely documenting them.

N. Never silently introduce new construction costs into an existing
   user's selected design.

O. Ensure every recommendation has a reason and, where possible,
   a measurable impact.

P. Avoid excessive warnings for minor preferences.

Q. Escalate meaningful safety and feasibility issues appropriately.

R. Do not remove or weaken legitimate checks to improve displayed
   scores.

S. Keep architectural presentation simple, attractive and professional.

T. Keep technical information complete, traceable and accessible.

============================================================
IMPLEMENTATION EXECUTION
============================================================

Proceed with implementation now.

Break the work into manageable development phases internally.

Maintain a persistent checklist in the repository so work survives
context limits and subsequent development sessions.

Use existing architecture where appropriate and refactor underlying
systems where necessary.

Commit logical, tested increments using the existing authorized
development workflow.

Preserve existing production deployments unless separately authorized
to update them.

Do not stop after completing the first few sections.

Do not repeatedly ask for permission to continue routine implementation.

When information genuinely requires user input, preserve it as an
explicit configuration decision and continue independent work.

When professional information is unavailable, implement the workflow
for entering and validating that information without fabricating it.

Continue until all 100 sections have been addressed, implemented where
technically possible, tested and accurately documented.

The final goal is a professional, credible, visually impressive and
technically transparent container-home design platform capable of
producing genuinely useful residential designs and coordinated
preconstruction documentation.
