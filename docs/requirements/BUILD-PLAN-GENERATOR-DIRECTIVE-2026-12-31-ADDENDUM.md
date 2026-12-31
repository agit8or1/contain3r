# Addendum of the owner, 2026-12-31: sections 29 to 65

The words of the owner, unchanged.

```text
CONTAIN3R — COMPREHENSIVE DEVELOPMENT ADDENDUM
SECTIONS 29–65

Append these requirements to the previously submitted Sections
1–28.

Continue the existing implementation. Do not discard, replace,
reduce or duplicate the previously submitted requirements.

Review the current repository and implementation progress before
making changes.

The objective is to develop Contain3r into a comprehensive
container-home design, estimating, optimization, construction
planning and project management platform.

All applicable improvements must work across:

- Existing sample designs
- Future sample designs
- Design wizard
- Automatic layout generation
- Automatic corrections
- Manual designs
- Imported designs
- Multi-story designs
- 2D editor
- 3D visualization
- Interactive walkthrough
- Construction settings
- Structural coordination
- MEP coordination
- Cost estimator
- Material takeoff
- Cutting optimizer
- Build plan generator
- Saved projects

Preserve existing functionality and backward compatibility.

Do not hardcode solutions for individual samples.

Use the Pinwheel courtyard home as a comprehensive regression
test alongside every other built-in sample.

============================================================
29. CONSTRUCTION SEQUENCE AND BUILDABILITY
============================================================

Implement a construction sequencing engine that understands the
order in which the proposed building can actually be assembled.

Include:

- Site preparation
- Surveying
- Container inspection
- Foundation preparation
- Underground utilities
- Material staging
- Container preparation
- Container delivery
- Crane positioning
- Container placement
- Engineer-defined temporary support requirements
- Structural modifications
- Reinforcement installation
- Container connections
- Weatherproofing
- Roofing
- Windows and exterior doors
- Mechanical rough-in
- Electrical rough-in
- Plumbing rough-in
- Insulation
- Interior framing
- Required inspections
- Drywall
- Interior finishes
- Cabinets and fixtures
- Flooring
- Appliances
- Final installation
- Testing and commissioning
- Final inspections

Create dependency-based construction schedules.

Detect situations where completing one operation prevents access
required for another operation.

Evaluate whether operations should occur before delivery,
during placement or after the containers are assembled.

For the Pinwheel design, evaluate whether closing the courtyard
prevents construction equipment, material delivery or future
maintenance access.

Provide:

- Interactive construction timeline
- Construction phase checklist
- Dependency visualization
- Estimated durations
- Critical path
- Outstanding decisions
- Weather-sensitive operations
- Inspection milestones
- 3D construction sequence visualization

Allow contractor-provided sequencing and scheduling overrides.

Keep structural modifications, lifting operations, temporary
supports and engineering-dependent sequencing subject to qualified
professional review.

============================================================
30. DELIVERY, CRANE AND SITE LOGISTICS
============================================================

Add a dedicated site logistics planning system.

Support:

- Property boundaries
- Existing buildings
- Trees
- Fences
- Gates
- Driveways
- Road widths
- Access restrictions
- Overhead utilities
- Underground utilities
- Septic systems
- Wells
- Drainage systems
- Equipment staging
- Material storage
- Container delivery paths
- Crane staging locations
- Neighboring structures
- Temporary construction access

Allow users to enter contractor-provided equipment dimensions,
operating restrictions and lifting information.

Model potential delivery and equipment access conflicts.

Identify:

- Insufficient access width
- Restricted turning areas
- Potential overhead conflicts
- Obstructed staging areas
- Containers obstructing subsequent deliveries
- Potential equipment reach limitations
- Inaccessible interior courtyards
- Restricted material staging

Estimate:

- Delivery per container
- Equipment mobilization
- Crane rental
- Setup and breakdown
- Additional crane visits
- Temporary storage
- Site preparation
- Traffic or access-related expenses

Do not assume every project can be completed in one crane visit.

Clearly distinguish preliminary logistics screening from an
approved lifting or transportation plan.

============================================================
31. CONTAINER CONDITION AND INSPECTION
============================================================

Allow each physical container to have an individual record.

Include:

- Container identifier
- Serial number
- Manufacturer
- Manufacturing date
- Container type
- Nominal dimensions
- Actual measured dimensions
- Purchase price
- Delivery price
- Supplier
- Condition
- Previous cargo information
- Flooring information
- Treatment information
- Corrosion
- Dents
- Roof damage
- Wall damage
- Frame damage
- Corner casting condition
- Cargo door condition
- Previous modifications
- Photographs
- Inspection notes
- Remediation requirements
- Professional review status

Support:

- New containers
- One-trip containers
- Used containers
- Refurbished containers
- Custom fabricated modules

Do not assume used container floors, coatings or previous cargo
conditions are suitable for residential occupancy.

Include inspection, remediation, testing and replacement allowances.

Allow individually measured containers to replace nominal
container models without destroying the existing layout.

Recalculate affected geometry and identify conflicts.

============================================================
32. FACTORY CARGO DOORS
============================================================

Explicitly model the original factory cargo doors.

Support:

- Retained cargo doors
- Removed cargo doors
- Permanent closure
- Concealed cargo doors
- Cargo doors used as exterior shutters
- Glass doors installed behind cargo doors
- Storage access
- Mechanical access
- Decorative reuse

Display:

- Door position
- Swing direction
- Operating envelope
- Locking hardware
- Clearance requirements
- Adjacent obstructions

Detect conflicts with:

- Adjacent containers
- Exterior walls
- Decks
- Patios
- Landscaping
- Fences
- Roof overhangs
- Neighboring structures

Include removal, modification, insulation, weatherproofing,
sealing and finishing expenses.

Ensure the original door configuration remains accurate when
rotating or mirroring containers.

============================================================
33. CONTAINER JOINTS AND FLOOR TRANSITIONS
============================================================

Where adjacent containers are connected, model the actual remaining
steel and physical transitions.

Include:

- Floor elevation differences
- Thresholds
- Floor gaps
- Connecting floor assemblies
- Bottom rails
- Top rails
- Corner posts
- Ceiling transitions
- Remaining steel
- Thermal bridges
- Waterproofing
- Joint closures
- Movement provisions
- Interior finish transitions
- Exterior flashing
- Acoustic discontinuities

Removing a shared wall must not automatically assume a flat,
uninterrupted floor and ceiling.

Calculate:

- Actual clear opening width
- Actual clear opening height
- Finished headroom
- Transition height
- Floor buildup
- Ceiling buildup
- Remaining obstructions

Display these conditions in:

- Floor plans
- Structural plans
- Sections
- 3D views
- Walkthrough
- Construction details
- Material takeoff
- Cost estimates

Require engineering information before confirming modifications
to structural rails and posts.

============================================================
34. MATERIAL AND EQUIPMENT INSTALLATION ACCESS
============================================================

Evaluate whether construction materials, appliances and equipment
can physically reach their installation locations.

Include:

- Drywall sheets
- Lumber
- Large panels
- Countertops
- Cabinets
- Bathtubs
- Shower assemblies
- Refrigerators
- Washers
- Dryers
- Water heaters
- HVAC equipment
- Sofas
- Beds
- Large furniture
- Replacement equipment

Evaluate:

- Door clearances
- Hallway widths
- Turning areas
- Ceiling heights
- Window openings
- Stair access
- Vertical clearance
- Installation service space

Support configurable object dimensions.

Use geometric path checks and orientation changes where practical.

Distinguish:

- Accessible
- Accessible with documented disassembly
- Construction-phase access only
- Inaccessible
- Insufficient information

Identify components that could be installed during construction
but cannot be replaced later without demolition.

Suggest practical design alternatives.

============================================================
35. MAINTENANCE AND FUTURE SERVICEABILITY
============================================================

Create maintenance and service access zones.

Include:

- Electrical panels
- Plumbing shutoffs
- Water heaters
- HVAC equipment
- Condensate drains
- Air filters
- Cleanouts
- Roof drains
- Courtyard drains
- Foundation access
- Underfloor utilities
- Appliance connections
- Inspection points
- Pumps
- Valves
- Network equipment
- Concealed junctions

Prevent permanent finishes, cabinets and furniture from obstructing
required access.

Suggest appropriate access panels.

Support manufacturer-defined service clearances.

Generate a homeowner maintenance schedule containing:

- Component
- Location
- Manufacturer
- Model
- Installation date
- Maintenance task
- Recommended interval
- Previous service
- Next service
- Warranty information
- Estimated maintenance expense

Allow configurable reminders.

Distinguish manufacturer recommendations from user-defined
maintenance intervals.

============================================================
36. WATER INTRUSION AND CONDENSATION ANALYSIS
============================================================

Add a dedicated moisture-management dashboard.

Track:

- Roof runoff
- Courtyard runoff
- Exterior wall runoff
- Window flashing
- Door flashing
- Container seams
- Roof penetrations
- Utility penetrations
- Ground moisture
- Underfloor moisture
- Interior humidity
- Condensation potential
- Thermal bridges
- Corrosion exposure
- Drainage direction
- Water accumulation

Provide visual overlays identifying potential moisture pathways.

Allow climate and construction assembly inputs.

Identify discontinuities in:

- Water-control layers
- Air-control layers
- Thermal-control layers
- Vapor-control layers

Evaluate interfaces between different construction assemblies.

Support preliminary temperature and condensation screening where
sufficient inputs exist.

Clearly document assumptions and limitations.

Do not present simplified calculations as validated hygrothermal
analysis.

============================================================
37. ACOUSTIC DESIGN
============================================================

Add configurable acoustic assemblies.

Support:

- Exterior walls
- Interior partitions
- Roofs
- Floors
- Shared bedroom walls
- Bathrooms
- Laundry rooms
- Mechanical rooms
- Home theaters
- Offices

Consider:

- Rain impact noise
- Steel vibration
- Equipment vibration
- Plumbing noise
- Airborne sound
- Structure-borne sound
- Door leakage
- Back-to-back electrical boxes
- Sound transmission through shared framing

Support:

- Acoustic insulation
- Isolation systems
- Resilient channels
- Damping products
- Independent framing
- Acoustic sealants
- Door seals
- Acoustic-rated doors
- Equipment isolation

Evaluate assembly thickness, cost and remaining interior space.

Use documented product and assembly performance information.

Never fabricate STC, NRC or other acoustic ratings.

============================================================
38. ENERGY AND OPERATING COST ESTIMATOR
============================================================

Add projected ongoing ownership costs.

Include:

- Heating
- Cooling
- Dehumidification
- Ventilation
- Water heating
- Lighting
- Appliances
- Solar generation
- Battery storage
- Water consumption
- Maintenance
- Insurance allowances
- Property tax allowances

Allow configurable utility rates.

Include $0.14/kWh as an editable example electricity rate.

Support time-of-use rates and annual escalation assumptions.

Compare construction alternatives using:

- Initial construction cost
- Annual operating cost
- Five-year ownership cost
- Ten-year ownership cost
- Twenty-year ownership cost
- Thirty-year ownership cost
- Simple payback
- Discounted ownership cost where inputs exist

Allow comparisons of:

- Insulation systems
- Window systems
- Roof colors
- Roof assemblies
- Shading
- HVAC systems
- Building orientation
- Air sealing
- Solar generation
- Water heating

Document all assumptions.

Provide uncertainty ranges.

Do not claim verified energy consumption or equipment sizing
without the necessary professional calculations.

============================================================
39. SOLAR, BATTERY AND BACKUP POWER
============================================================

Add optional design systems for:

- Rooftop solar
- Ground-mounted solar
- Battery storage
- Standby generators
- Generator connections
- Critical-load panels
- EV charging
- Future electrical expansion
- Energy monitoring

Coordinate:

- Available roof space
- Shading
- Equipment placement
- Access clearances
- Utility connections
- Structural review
- Service pathways
- Maintenance access

Support user-entered equipment specifications.

Provide conceptual layouts, projected production and configurable
equipment expenses.

Do not assume container roofs support additional equipment without
appropriate engineering.

============================================================
40. LOW-VOLTAGE AND SMART HOME PLANNING
============================================================

Add comprehensive low-voltage design functionality.

Include:

- Ethernet
- Fiber
- Wireless access points
- Security cameras
- Alarm sensors
- Smart locks
- Doorbells
- Alarm coordination
- Speakers
- Television connections
- Home theater wiring
- Network racks
- UPS equipment
- Equipment ventilation
- Internet service entrance
- Conduit
- Spare pathways
- Smart thermostats
- Environmental sensors
- Water leak sensors
- Automated water shutoffs
- Energy monitoring

Account for steel container walls when estimating wireless
coverage.

Suggest wired access point locations.

Support a centralized network and communications cabinet.

Generate:

- Low-voltage floor plans
- Cable schedules
- Cable length estimates
- Termination lists
- Rack layouts
- Port schedules
- Equipment lists
- Power and cooling requirements
- Material estimates

Label wireless coverage estimates as preliminary until verified.

============================================================
41. ACCESSIBILITY AND AGING IN PLACE
============================================================

Provide selectable accessibility design profiles.

Include:

- Standard residential
- Aging in place
- Wheelchair accommodation
- Custom mobility requirements
- Future accessibility conversion

Evaluate:

- Entrance accessibility
- Door clearance
- Turning areas
- Bathroom access
- Shower entry
- Kitchen usability
- Hallways
- Bedroom access
- Exterior thresholds
- Reach ranges
- Future grab bar backing
- Appliance access
- Bed transfer areas
- Accessible exterior routes

Provide graphical clearance overlays.

Allow users to customize mobility equipment dimensions.

Distinguish optional accessibility preferences from legal
requirements applicable to the selected project.

============================================================
42. DESIGN VALUE ENGINEERING
============================================================

Add a Reduce My Build Cost function.

Allow users to specify a target construction budget.

Analyze alternatives including:

- Fewer structural modifications
- Smaller structural openings
- Standardized doors and windows
- Consolidated plumbing
- Reduced service runs
- Simplified roof geometry
- Standard material dimensions
- Reduced drywall waste
- Reduced hallway space
- Alternative finishes
- Alternative container arrangements
- Reduced delivery requirements
- Reduced crane requirements
- Simplified foundations where professionally supported
- Reduced custom fabrication

Show estimated savings individually and cumulatively.

Identify overlapping savings.

Do not count the same savings multiple times.

Allow users to lock features they refuse to compromise.

Provide optimization profiles:

- Lowest initial cost
- Lowest lifetime cost
- Best usable square footage
- Lowest structural modification
- Fastest construction
- Lowest maintenance
- Best energy performance
- Best accessibility
- Balanced design

Never recommend removing required safety, structural,
weatherproofing or code provisions to meet a budget.

============================================================
43. CONTAINER VERSUS CONVENTIONAL CONSTRUCTION
============================================================

Add an optional equivalent-construction comparison.

Compare similar finished homes using:

- Shipping containers
- Conventional wood framing
- Light-gauge steel framing
- Concrete masonry
- Hybrid container and conventional construction
- Other supported methods

Normalize:

- Finished square footage
- Room count
- Ceiling height
- Finish quality
- Foundation assumptions
- Roof
- Insulation
- Mechanical systems
- Electrical systems
- Plumbing systems
- Site conditions
- Geographic location
- Labor assumptions
- Professional expenses
- Construction date
- Included and excluded scope

Show:

- Initial cost
- Cost per finished square foot
- Structural costs
- Foundation costs
- Labor costs
- Estimated construction duration
- Long-term maintenance
- Projected operating costs
- Total ownership costs

Identify projects where extensive steel removal and reinforcement
eliminate the expected financial advantage of containers.

Never bias results in favor of container construction.

Clearly identify missing comparable information.

============================================================
44. SUPPLIER AND CONTRACTOR QUOTE PACKAGES
============================================================

Generate separate exportable packages for:

- Container suppliers
- Delivery companies
- Crane contractors
- Foundation contractors
- Structural engineers
- Steel fabricators
- Roofing contractors
- Insulation contractors
- Framing contractors
- Electricians
- Plumbers
- HVAC contractors
- Drywall contractors
- Cabinet suppliers
- Window and door suppliers
- Flooring contractors
- General contractors

Include applicable:

- Drawings
- Quantities
- Specifications
- Assumptions
- Exclusions
- Outstanding decisions
- Requested pricing format
- Project revision
- Scope boundaries

Allow users to enter actual contractor quotes.

Compare quotes against estimated costs.

Identify:

- Missing scope
- Duplicated scope
- Unpriced work
- Material substitutions
- Unusual price differences
- Allowances
- Change-order exposure

Keep contractor packages printable and exportable.

Do not automatically send quote requests or disclose project
information externally without user authorization.

============================================================
45. PURCHASE AND PROCUREMENT MANAGEMENT
============================================================

Add a procurement workflow.

Each item should support:

- Material description
- Manufacturer
- Model
- SKU
- Supplier
- Required quantity
- Waste allowance
- Purchase quantity
- Package size
- Unit price
- Extended price
- Delivery fee
- Tax
- Lead time
- Required-by date
- Ordered status
- Received status
- Installed status
- Actual cost
- Remaining quantity
- Storage location

Support multiple suppliers.

Allow CSV, spreadsheet and printable shopping list exports.

Group purchases by:

- Construction phase
- Supplier
- Trade
- Room
- Container
- Delivery date

Allow product substitutions.

Recalculate affected dimensions, quantities, compatibility,
costs and schedules.

Do not automatically purchase materials.

============================================================
46. BUDGET VERSUS ACTUAL COST TRACKING
============================================================

Allow the project to continue beyond the design phase.

Track:

- Original estimate
- Approved budget
- Contractor quotes
- Committed costs
- Purchase orders
- Actual expenditures
- Change orders
- Remaining budget
- Projected final cost
- Contingency remaining

Maintain revision-based cost history.

Show where overruns originate.

Support attachment of:

- Receipts
- Invoices
- Quotes
- Contracts
- Product information
- Supporting documents

Provide:

- Budget dashboard
- Cost category comparisons
- Monthly cash flow
- Upcoming payments
- Forecast completion cost
- Uncommitted expenses
- Remaining procurement requirements

Keep estimated, committed and paid amounts separate.

Prevent double counting.

============================================================
47. REVISION CONTROL AND DESIGN COMPARISON
============================================================

Implement automatic project revision history.

Support:

- Named revisions
- Autosave
- Restore
- Duplicate
- Branch design alternatives
- Compare revisions
- User notes
- Change summaries
- Revision locking
- Export revision identification

Provide visual differences for:

- Walls
- Containers
- Openings
- Furniture
- Utilities
- Structural modifications
- Material quantities
- Costs
- Room areas
- Validation results

Allow side-by-side comparison.

Identify changes that invalidate:

- Previous engineering
- Product selections
- Contractor quotes
- Material orders
- Approved drawings
- Construction schedules

Preserve approved revisions independently.

Never silently overwrite user-approved work.

============================================================
48. CONSTRUCTION PROGRESS MODE
============================================================

Allow owners to use Contain3r throughout construction.

Include:

- Construction phases
- Task dependencies
- Percentage complete
- Assigned contractor
- Planned start
- Planned completion
- Actual start
- Actual completion
- Inspection status
- Photographs
- Notes
- Outstanding work
- Punch lists
- Deficiencies
- Change orders
- Material availability
- Delayed tasks

Provide an interactive 3D construction progress view.

Highlight completed, pending, delayed and blocked components.

Generate:

- Remaining material reports
- Remaining labor reports
- Upcoming tasks
- Outstanding inspection reports
- Weekly progress summaries

Calculate progress from actual task completion and configurable
weighting.

Do not invent completion percentages.

============================================================
49. AS-BUILT AND HOMEOWNER DOCUMENTATION
============================================================

Support a final as-built project revision.

Generate a homeowner package containing:

- Final floor plans
- Concealed utility locations
- Electrical circuit directory
- Plumbing shutoff locations
- Drain and cleanout locations
- Equipment locations
- Manufacturer information
- Product model numbers
- Serial numbers
- Warranty information
- Paint colors
- Finish selections
- Maintenance instructions
- Contractor contacts
- Inspection records
- Approved engineering documents
- Before-drywall photographs
- Replacement material specifications

Allow photographs to be attached to specific walls, floors,
ceilings and equipment.

Provide a concealed services view.

Allow future owners to locate utilities without unnecessary
demolition.

Distinguish verified as-built information from original design
assumptions.

============================================================
50. APPLICATION PERFORMANCE AND USER EXPERIENCE
============================================================

Large projects must remain responsive.

Implement:

- Background calculation workers
- Incremental recalculation
- Geometry caching
- Drawing caching
- Incremental validation
- Progress indicators
- Cancelable exports
- Autosave before major operations
- Recoverable interrupted exports
- Memory usage management
- Mobile-friendly controls
- Keyboard shortcuts
- Accessible controls
- Responsive layouts

Display actual export stages and progress.

Include:

- Preparing project geometry
- Validating design
- Calculating materials
- Optimizing cuts
- Calculating costs
- Rendering drawings
- Rendering 3D views
- Generating schedules
- Assembling PDF
- Final quality verification

Avoid fake progress timers.

Provide cancellation and retry.

Prevent long PDF generation and rendering operations from freezing
the editor.

Retain the user's work after failures.

============================================================
51. INDEPENDENT FINAL QUALITY CONTROL
============================================================

Before generating a final plan package, run an independent
consistency audit against the completed project snapshot.

Compare:

- Editor geometry
- 2D drawings
- 3D geometry
- Room schedules
- Door schedules
- Window schedules
- Structural openings
- Framing drawings
- Electrical schedules
- Plumbing schedules
- HVAC schedules
- Cutting lists
- Material takeoff
- Cost estimate
- Construction sequence
- PDF output

Detect disagreements between representations.

Generate all exports from the same immutable project revision.

Include a revision identifier and design fingerprint in exported
documents.

Ensure that changing a wall, window, room or utility invalidates
affected cached calculations.

Create automated tests that deliberately introduce inconsistent
data.

Confirm the independent audit detects the inconsistency.

Do not use the same calculation as both the implementation and
its sole verification.

============================================================
52. AUTOMATIC DESIGN OPTIMIZATION ENGINE
============================================================

Develop a multi-objective design optimization engine.

Allow users to select priorities and lock requirements.

Inputs should include:

- Maximum budget
- Maximum container count
- Minimum finished square footage
- Bedroom count
- Bathroom count
- Office requirements
- Garage requirements
- Courtyard requirements
- Outdoor living requirements
- Maximum floors
- Preferred dimensions
- Accessibility
- Energy performance
- Structural modification limits
- Construction complexity
- Privacy
- Natural lighting
- Preferred views
- Future expansion
- Existing owned containers

Generate materially different design alternatives.

Do not generate minor cosmetic variations and describe them as
alternative layouts.

Evaluate each candidate using the same validation and cost
engines.

Rank candidates using transparent criteria.

Display:

- Estimated cost
- Finished usable area
- Circulation efficiency
- Structural modification quantity
- Exterior wall area
- Estimated energy performance
- Plumbing distances
- Electrical distances
- Material waste
- Construction complexity
- Unresolved issues

Distinguish mandatory constraints from preferences.

If the requested requirements cannot be satisfied, explain which
constraints conflict.

Do not silently remove requested rooms or violate locked features.

Allow users to compare, combine, regenerate and refine alternatives.

Use deterministic and reproducible calculations for design
validation.

AI functionality may assist with suggestions but must not be
required for core operation.

============================================================
53. WASTED-SPACE AND FLOOR PLAN EFFICIENCY
============================================================

Create a dedicated floor plan efficiency analysis.

Identify:

- Excessive hallways
- Dead-end corridors
- Unusable recesses
- Inaccessible corners
- Narrow leftover areas
- Excessive circulation
- Redundant doorways
- Oversized transition spaces
- Underused rooms
- Furniture-blocked areas
- Inefficient room proportions
- Unnecessary partitions

Calculate:

- Gross area
- Finished usable area
- Habitable area
- Circulation area
- Storage area
- Mechanical area
- Furniture area
- Clear functional area
- Unassigned area

Provide heatmaps showing:

- Frequently used circulation
- Restricted circulation
- Underutilized space
- Door operation
- Furniture operation
- Potential additional storage
- Potential wall relocation

Do not classify every open area as wasted space.

Account for intentional open-plan design, accessibility,
entertainment and future flexibility.

Offer before-and-after improvements.

Show recovered usable square footage and associated expenses.

============================================================
54. PROPERTY-SPECIFIC DESIGN AND SITE PLANNING
============================================================

Allow users to design around an actual property.

Support:

- Manual property dimensions
- Irregular property polygons
- Survey drawing import
- Scaled background images
- Supported geographic data imports
- True north
- Elevation information
- Existing structures
- Easements
- Setbacks
- Utility corridors
- Flood information
- Wetlands
- Septic areas
- Wells
- Trees
- Driveways
- Parking
- Drainage
- Neighboring buildings
- Preferred views

Allow calibration using known distances.

Create a buildable-area overlay using entered and verified
constraints.

Identify building footprint conflicts.

Evaluate multiple orientations and placements.

Consider:

- Solar exposure
- Afternoon heat
- Privacy
- Prevailing weather information
- Delivery access
- Utility distances
- Driveway layout
- Outdoor living areas
- Future expansion

Never assume local zoning, setbacks or environmental restrictions
when the necessary information is unavailable.

Display missing site information clearly.

============================================================
55. REAL-WORLD MATERIAL AND PRODUCT LIBRARY
============================================================

Create a centralized product and material library.

Support:

- Manufacturer
- Product name
- Model
- SKU
- Actual dimensions
- Nominal dimensions
- Weight
- Package quantity
- Stock length
- Sheet size
- Available thicknesses
- Installation instructions
- Compatibility
- Required accessories
- Performance information
- Warranty
- Product approvals
- Supplier
- Geographic availability
- Price
- Price date
- Source URL
- User-defined overrides

Include configurable categories for:

- Lumber
- Steel
- Drywall
- Insulation
- Roofing
- Flooring
- Windows
- Doors
- Fasteners
- Adhesives
- Sealants
- Flashing
- Plumbing
- Electrical
- HVAC
- Cabinets
- Appliances
- Exterior finishes

Support user-created materials.

Distinguish actual and nominal lumber dimensions.

Use supplier package sizes and available stock lengths.

Support manual pricing and optional authorized supplier
integrations.

Do not fabricate products, availability, manufacturer approvals
or current prices.

Retain offline functionality for downloaded and user-entered data.

============================================================
56. MATERIAL SUBSTITUTION AND COMPATIBILITY
============================================================

When changing a product, evaluate its effect on the entire design.

Examples:

- Thicker insulation reduces interior width.
- Different stud depth affects finished room dimensions.
- A different window changes its rough opening.
- A different pocket door changes framing requirements.
- A different appliance changes clearance and utility needs.
- A different roof assembly changes elevations and weight.
- A different floor system changes thresholds and headroom.

Create a dependency graph for affected objects.

Show:

- Cost impact
- Space impact
- Weight impact
- Assembly impact
- Performance impact
- Compatibility impact
- Additional required accessories
- Changes to existing engineering assumptions

Evaluate documented material compatibility.

Include corrosion and dissimilar-material concerns.

Do not claim compatibility without adequate supporting information.

Require user review before applying substitutions that affect
approved work.

============================================================
57. CONSTRUCTION TOLERANCES AND FIELD MEASUREMENTS
============================================================

Introduce configurable construction tolerances.

Support:

- Container dimensional variation
- Out-of-square conditions
- Floor elevation variation
- Wall deformation
- Corrugation variation
- Existing damage
- Framing tolerances
- Material expansion
- Installation clearances
- Manufacturer-required gaps
- Finish thickness variation

Allow field measurements to replace estimated dimensions.

Support measurements at multiple points.

Calculate:

- Nominal clearance
- Expected clearance
- Worst-case clearance
- Remaining tolerance
- Potential installation conflicts

Flag designs that technically fit but have insufficient practical
installation allowance.

Do not automatically compensate by changing structural dimensions.

Provide a field verification checklist before material ordering.

Identify which dimensions must be verified before fabrication.

============================================================
58. STANDARDIZATION AND PREFABRICATION
============================================================

Add a design standardization analysis.

Identify opportunities to reuse:

- Window sizes
- Door sizes
- Interior wall lengths
- Cabinet sizes
- Fixture types
- Plumbing assemblies
- Electrical assemblies
- Roof panels
- Insulation panels
- Trim profiles
- Fastener types

Calculate potential savings from reducing unnecessary product
variation.

Support repeated assemblies and configurable templates.

Allow users to create reusable:

- Bathroom assemblies
- Kitchen assemblies
- Utility walls
- Interior wall assemblies
- Mechanical closets
- Bedroom layouts
- Window assemblies
- Container modules

Provide prefabrication planning where appropriate.

Identify:

- Components that can be prepared off-site
- Components requiring field verification
- Transportation limitations
- Installation dependencies
- Connection requirements
- Engineering-dependent work

Generate assembly identifiers and component schedules.

============================================================
59. ADVANCED MATERIAL OPTIMIZATION
============================================================

Extend the cutting optimizer beyond basic first-fit algorithms.

Support:

- Multiple stock lengths
- Multiple sheet sizes
- Supplier-specific pricing
- Material-specific cutting allowances
- Directional materials
- Grain orientation
- Edge requirements
- Defect areas
- Reusable offcuts
- Minimum useful offcut dimensions
- Maximum practical splice count
- Purchase package sizes
- Delivery expenses

Compare optimization targets:

- Lowest purchase cost
- Lowest waste
- Fewest cuts
- Fewest joints
- Fewest stock pieces
- Simplest installation

Use appropriate exact or heuristic optimization methods depending
on problem size.

Clearly identify whether an optimum is proven or estimated.

Do not describe a heuristic result as mathematically optimal
without proof.

Generate:

- Purchase list
- Cutting list
- Installation list
- Remaining offcut inventory
- Waste report
- Alternative stock comparisons

Allow existing inventory to be entered and reused.

Validate that every required physical piece is accounted for.

============================================================
60. HYBRID CONSTRUCTION AND EXPANSION
============================================================

Support designs combining shipping containers with conventional
construction.

Examples:

- Conventionally framed central living areas
- Container bedroom wings
- Attached garages
- Detached garages
- Workshops
- Breezeways
- Covered courtyards
- Screened patios
- Conventional roof structures
- Sunrooms
- Utility buildings
- Decks
- Carports

Model interfaces between construction types.

Distinguish separately supported structures from container-
supported additions.

Calculate separate quantities and costs.

Evaluate whether a hybrid design reduces unnecessary steel
removal and construction complexity.

Support future expansion planning.

Allow owners to reserve locations for:

- Additional containers
- Additional bedrooms
- Future bathrooms
- Garages
- Workshops
- Solar installations
- Future utility connections

Identify future expansion conflicts with current improvements.

============================================================
61. WEATHER, REGIONAL AND RESILIENCE DESIGN
============================================================

Add region-specific preliminary design screening.

Support:

- High wind regions
- Hurricane exposure
- Flood-prone areas
- Coastal environments
- Salt exposure
- High humidity
- Extreme heat
- Cold climates
- Snow regions
- Seismic regions
- Wildfire exposure
- Termite exposure

For Florida projects, provide a dedicated regional profile
covering relevant jurisdiction-specific inputs.

Include:

- Wind information
- Exposure information
- Flood elevation information
- Corrosion exposure
- Roofing requirements
- Opening protection
- Water management
- Product approval information
- Energy requirements
- Moisture considerations

Use authoritative current sources where available.

Track source edition, publication date, effective date and
verification status.

Do not assume every location within a state has identical
requirements.

Do not claim a design is hurricane-proof, flood-proof or
engineered without documented professional support.

============================================================
62. DRAWING EXPORT AND INTEROPERABILITY
============================================================

Improve interoperability with professional design software.

Support appropriate export formats where technically feasible:

- PDF
- SVG
- DXF
- IFC
- OBJ
- GLB
- STL for appropriate visualization uses
- CSV
- XLSX
- JSON
- Project archive

Preserve:

- Units
- Scale
- Object identifiers
- Layer assignments
- Room identifiers
- Wall geometry
- Container geometry
- Opening locations
- Material information
- Elevations
- Revision information

Provide organized drawing layers for:

- Architectural
- Structural
- Mechanical
- Electrical
- Plumbing
- Furniture
- Dimensions
- Annotations
- Site information

Validate exported files with independent readers where available.

Do not claim full BIM or CAD compatibility unless the exported
files actually support the advertised functionality.

Allow lossless native project backup and restoration.

Document limitations of each export format.

============================================================
63. USABILITY, GUIDED DESIGN AND EXPLANATIONS
============================================================

Make advanced features understandable to homeowners.

Provide selectable experience levels:

- Beginner
- Advanced
- Professional

Beginner mode should guide users through decisions without
overwhelming them.

Advanced mode should expose additional configuration.

Professional mode should expose detailed measurements,
assemblies, assumptions and coordination information.

Add a centralized What Needs Attention panel.

Each issue should explain:

- What is wrong
- Where it is
- Why it matters
- How to correct it
- Estimated cost impact
- Whether automatic correction is available
- Whether professional review is required

Provide a locate button that highlights the issue in the drawing.

Allow switching directly between:

- Issue
- 2D location
- 3D location
- Relevant settings
- Associated cost
- Associated drawing

Avoid technical terminology without explanation.

Add contextual help and examples.

Provide sensible editable defaults.

Avoid excessive modal dialogs and unnecessary navigation.

Keep common design actions readily accessible.

============================================================
64. SOFTWARE QUALITY, DATA INTEGRITY AND SECURITY
============================================================

Maintain a clean, modular architecture.

Keep independent components for:

- Geometry
- Room recognition
- Validation
- Material calculations
- Estimating
- Optimization
- Rendering
- PDF generation
- Construction scheduling
- Project persistence

Avoid duplicating business logic across UI components and
export functions.

Use typed and versioned project schemas where appropriate.

Implement:

- Schema migrations
- Input validation
- Bounds checking
- Safe file imports
- Project recovery
- Local autosave
- Backup and restore
- Transactional multi-object edits
- Undo and redo
- Consistent unit handling
- Error reporting
- Dependency auditing
- Secure handling of uploaded project files
- Resource limits for large imports
- Protection against malformed geometry
- Safe handling of external links and product data

Do not transmit private project information to external services
without explicit user authorization.

Maintain existing offline capabilities.

Avoid mandatory subscriptions, external AI services or proprietary
cloud dependencies for core functionality.

Preserve existing licensing and attribution.

Use appropriately licensed dependencies and maintain an inventory.

Add automated tests for older project versions and malformed
inputs.

Ensure an unexpected error cannot silently corrupt a saved
project.

============================================================
65. IMPLEMENTATION, TESTING AND COMPLETION REQUIREMENTS
============================================================

Complete the original 28 sections and this addendum as a
coordinated development effort.

These requirements are implementation tasks.

Do not stop after generating:

- A roadmap
- Documentation
- Mockups
- Proposed architecture
- Empty interfaces
- Placeholder buttons
- Hardcoded example data
- Unconnected settings
- Demonstration-only calculations
- Incomplete exports
- Tests that merely confirm a button exists

Every implemented feature must work end to end.

For example, changing wall insulation should update all affected:

- Project geometry
- Interior dimensions
- Room areas
- Furniture clearances
- Door and window details
- MEP coordination
- Material quantities
- Costs
- 2D drawings
- 3D rendering
- PDF output
- Validation results

A feature is incomplete if only its interface exists.

Maintain a persistent implementation checklist with individual
requirements from all 65 sections.

Track each requirement using:

- Not started
- In progress
- Implemented
- Tested
- Verified
- Blocked
- Requires external information

Document actual blockers.

Do not mark a requirement complete simply because a related
feature already exists.

PRIORITY P0 — IMMEDIATE CORRECTIONS

- Contradictory validation results
- Incorrect material calculations
- Invalid cutting instructions
- Geometry inconsistencies
- Incorrect room classifications
- Incorrect cost calculations
- Incorrect drawing dimensions
- Misleading readiness reporting
- Data loss and project corruption
- Broken existing functionality

PRIORITY P1 — DESIGN AND CONSTRUCTION ACCURACY

- Furniture and circulation
- Structural coordination
- Foundation planning
- Building envelope
- Roof and drainage
- Construction sequencing
- Installation access
- Serviceability
- MEP coordination
- Tolerance handling
- Product compatibility
- Cost completeness

PRIORITY P2 — DESIGN INTELLIGENCE

- Automatic optimization
- Wasted-space analysis
- Value engineering
- Material optimization
- Professional drawing improvements
- 3D rendering
- Site-specific design
- Energy comparisons
- Hybrid construction
- Regional screening
- Product library

PRIORITY P3 — PROJECT LIFECYCLE

- Contractor packages
- Procurement
- Budget tracking
- Construction progress
- Maintenance
- As-built documentation
- Advanced interoperability

Do not allow P2 and P3 development to delay correction of
existing P0 issues.

Create and maintain automated regression tests covering all
built-in samples and wizard templates.

Include the following Pinwheel regression checks:

- Eight 40-foot high cube containers remain correctly modeled.
- Three bedrooms remain unless explicitly changed.
- Two full bathrooms and one half bathroom remain.
- The central courtyard remains.
- All opening counts reconcile.
- Each physical steel cut is tracked.
- Structural unknowns remain visible.
- No unsupported structural approval is generated.
- No quarter-inch-wide drywall strip is produced.
- Framing and drywall heights reconcile.
- All material quantities reconcile.
- All cost categories reconcile.
- Theater circulation issues are evaluated.
- Dining chair clearance issues are evaluated.
- Storage classification is corrected.
- Pocket door cavities are validated.
- Courtyard drainage is addressed or explicitly unresolved.
- All applicable services are coordinated.
- The visual floor plan matches the schedules.
- The 3D model matches the floor plan.
- The PDF matches the project revision.
- Drawing scales are accurate.
- Changes propagate to every affected calculation.
- No critical issue is hidden behind a passing status.

Perform browser-based end-to-end testing.

Test:

- Desktop
- Tablet
- Mobile
- Small projects
- Large projects
- Single-story projects
- Multi-story projects
- Existing saved designs
- Imported projects
- All sample designs
- All wizard templates
- Imperial measurements
- Metric measurements

Render and visually inspect generated PDFs.

Test actual downloaded files.

Verify exported formats with independent tools where practical.

Benchmark application performance before and after changes.

Record actual calculation times and export times.

Update the application version, build number, changelog,
documentation and public feature descriptions accurately.

Ensure public feature descriptions distinguish implemented
capabilities from planned capabilities.

Regenerate the Pinwheel build plans using the corrected
application.

Provide the updated downloadable PDF and a comparison against
Build 104.

The final development report must include:

1. Current application version and build.
2. Completed requirements.
3. Outstanding requirements.
4. Previously identified defects corrected.
5. Remaining known defects.
6. Automated test results.
7. Browser test results.
8. PDF validation results.
9. Before-and-after floor plans.
10. Before-and-after cost estimates.
11. Before-and-after material quantities.
12. Structural modification comparison.
13. Space efficiency comparison.
14. Performance improvements.
15. Professional review requirements.
16. Remaining external information requirements.

Continue implementing and testing through the priority groups.

If execution must be interrupted, preserve the implementation
checklist and current progress so development can resume without
repeating completed work.

Do not claim full completion until the implemented functionality
has actually been tested and verified.

The ultimate objective is to allow someone to enter their land,
budget, requirements and preferred construction methods, generate
a practical home design, understand the real construction costs,
identify potential problems before purchasing materials, and
manage the project through completion.

Accuracy, transparency, usability and real-world practicality
take precedence over feature count.
```
