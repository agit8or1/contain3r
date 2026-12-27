# Construction, structural modification, insulation and cost estimating integration

Owner directive received 2026-12-18 (verbatim below, with the follow-up "Live design change cost
preview" sent in the same message). Progress: [../CONSTRUCTION-ESTIMATING-CHECKLIST.md](../CONSTRUCTION-ESTIMATING-CHECKLIST.md).

```text
CONTAIN3R — CONSTRUCTION, STRUCTURAL MODIFICATION,
INSULATION AND COST ESTIMATING INTEGRATION

Repository: agit8or1/contain3r

Implement the following as a major integrated feature set.
Complete the actual development, integration, testing,
documentation and verification.

Do not stop after creating a development plan or mockup.

Read docs/HANDOFF.md, CLAUDE.md, MATERIAL-ESTIMATING.md,
ARCHITECTURE.md, ROADMAP.md and the existing development
workflow before beginning.

Preserve all existing functionality.

1. PRIMARY OBJECTIVE

Contain3r must automatically determine what materials,
construction work, reinforcement, labor and equipment
are required based on the user's actual design.

Every addition, removal, resize, rotation, elevation
change or construction method change must automatically
recalculate affected quantities and estimated costs.

Everything must integrate with: existing 2D editor, existing 3D editor,
first-person walkthrough, structural overlay, material takeoff engine,
product catalog, supplier pricing, shopping lists, project estimates,
existing reports, project revisions, undo and redo.

Extend the existing TypeScript architecture: packages/model,
packages/geometry, packages/editor-core, packages/engine, packages/catalog,
packages/render2d, packages/render3d, packages/reports, apps/web, apps/api.

Specifically review and extend the existing:
packages/engine/src/takeoff2/engine.ts
packages/engine/src/takeoff2/assemblies.ts
packages/geometry/src/analysis.ts
packages/catalog/src/purchase.ts
packages/catalog/src/delivered.ts
packages/catalog/src/estimate-compare.ts

Do not create disconnected calculation systems or
duplicate existing material quantities.

2. INTELLIGENT WALL MODIFICATION

Allow users to select any container wall and choose: retain existing wall,
partial wall removal, full wall removal, custom rectangular opening,
multiple openings, door opening, window opening, interior connecting
passage, utility penetration, retain intermediate structural sections,
independent structural frame.

Support exact dimensions, offsets and elevations.

Automatically identify: shared container walls, exterior walls, interior
walls, courtyard-facing exterior walls, stacked containers, unsupported
sections, exposed floor sections, roof intersections, existing structural
members, conflicting openings, overlapping wall removals.

Implement partial shared-wall removal geometry.

The existing JoinEntity must support user-defined removal extents while
retaining backward compatibility.

Correct any existing assumptions that all container openings are exterior
or that joining containers automatically removes an entire shared wall.

Update actual 3D geometry, 2D drawings, collision detection, room
calculations and walkthrough navigation.

3. CUTTING AND FABRICATION

Add selectable cutting methods: plasma cutting, mechanical metal cutting,
abrasive cutting, contractor fabrication, custom fabrication method.

Calculate: square footage of removed steel, linear footage of actual cuts,
number of individual openings, number of panels removed, cutting
consumables, grinding and preparation, temporary support allowances,
equipment requirements, fabrication labor, panel handling, disposal costs,
optional scrap recovery credits.

Support editable production rates and equipment rates.

Account for both physical steel walls when creating a passage between two
adjoining containers.

Avoid duplicate calculations where openings overlap.

4. STRUCTURAL REINFORCEMENT

Add configurable reinforcement assemblies for: rectangular structural steel
tubing, square structural steel tubing, structural channels, wide-flange
steel beams, structural columns, headers, jambs, sills, reinforcement
plates, gussets, floor reinforcement, floor transition plates, independent
structural frames, intermediate supports, foundation connection plates,
container anchorage, horizontal container connections, vertical container
connections.

Allow comparison of: partial wall removal, full clear-span opening,
intermediate support columns, independent steel framing.

Calculate material quantities using: actual opening geometry, selected
structural details, member lengths, member quantities, steel weight per
linear foot, available stock lengths, plate dimensions, cutting waste,
reusable offcuts, supplier pricing.

Implement steel stock cutting optimization.

Do not assume multiple short stock sections can be spliced into a longer
structural member.

Generate a steel material schedule and preliminary cut list.

Automatically flag: removed corner posts, modified upper rails, modified
lower rails, modified corner castings, unsupported upper containers, large
openings, concentrated foundation loads, missing reinforcement
specifications, missing connection details, potential floor deflection
concerns.

IMPORTANT ENGINEERING SAFETY REQUIREMENT

All structural sizing and connection specifications must remain
preliminary engineering until supported by a licensed engineer's
referenced design.

Never invent beam sizes, weld sizes, bearing lengths, structural
capacities or foundation requirements.

Allow users to enter engineering specifications, upload supporting
documents and associate those documents with individual structural
elements.

Invalidate affected engineering approvals when the design changes.

Budget allowances must remain available even when engineering details are
outstanding.

5. WELDING AND CONNECTION SYSTEM

Add welding and connection options: MIG / GMAW, flux-core / FCAW,
stick / SMAW, bolted connections, welded connection plates, mechanical
container connectors, mixed connection methods, custom engineered
connections.

Track separately: structural welding, opening reinforcement welding,
container joining, floor transition connections, attachment welding, shop
fabrication, on-site fabrication.

Calculate using documented or user-entered inputs: linear feet of weld,
number of joints, number of weld segments, welding wire or electrode
consumption, shielding gas consumption, grinding discs, cutting discs,
consumables, welding equipment rental, preparation labor, welding labor,
inspection costs, protective coating repairs, temporary support costs.

Never assume that cut length equals weld length.

Weld quantities must come from selected connection details or explicit
estimating allowances.

Include construction safety checklist items for existing coatings,
ventilation, fire prevention, inspection and completing hot work before
foam insulation is installed.

6. WATERPROOFING AND SEALING

Implement dedicated sealing assemblies for: horizontal container joints,
vertical container joints, roof intersections, floor intersections,
exterior corners, window openings, door openings, plumbing penetrations,
electrical penetrations, HVAC penetrations, roof penetrations, expansion
and movement joints.

Material options: polyurethane sealant, hybrid construction sealant,
appropriate silicone sealants, butyl tape, EPDM gaskets, backer rod, metal
flashing, flexible flashing, self-adhered membranes, liquid-applied
membranes, sill pans, penetration boots, air sealing products, compatible
waterproofing systems.

Calculate: linear footage of joints, sealant cartridge quantities, backer
rod lengths, flashing lengths, membrane square footage, roll quantities,
overlaps, corners and returns, fasteners, installation labor, material
waste.

Use actual manufacturer coverage and specified joint dimensions when
available.

Preserve drainage and weep paths.

Add warnings for: unsealed exterior joints, missing flashing, missing
drainage provisions, incompatible materials, potential water accumulation,
missing courtyard drainage, unprotected penetrations.

Prevent duplicate joint quantities between containers.

7. CORROSION PROTECTION

Add selectable surface preparation and protection: cleaning, mechanical
rust removal, abrasive blasting, rust treatment, compatible zinc-rich
primers, epoxy primers, protective topcoats, marine coating systems,
exterior paint systems, cut-edge protection, weld-area protection,
underbody protection.

Calculate: actual affected surface area, corrugated surface area from
documented profiles, number of coats, manufacturer coverage, gallons
required, equipment, labor, waste, estimated cost.

Allow localized repairs or complete recoating.

Include coastal and high-humidity exposure options.

8. INSULATION DESIGN SYSTEM

Create a complete insulation configuration system.

Allow independent insulation selection for: exterior perimeter walls,
courtyard walls, interior partitions, shared conditioned walls, roofs,
ceilings, exposed floors, undersides, rims, openings, utility rooms,
unconditioned spaces.

Support: closed-cell spray foam, open-cell spray foam, polyisocyanurate
rigid board, XPS, EPS, mineral wool boards, mineral wool batts,
fiberglass, hybrid insulation systems, continuous exterior insulation,
interior insulation, acoustic insulation, custom multilayer assemblies.

Include two starting construction presets.

PRESET A — EXTERIOR CONTINUOUS INSULATION
- Exterior siding
- Drained ventilation cavity
- Air and water control layer
- Continuous rigid insulation
- Prepared container steel
- Interior service cavity
- Interior drywall

PRESET B — EXPOSED CONTAINER EXTERIOR
- Exterior protective coating
- Container steel
- Interior closed-cell spray foam
- Interior service cavity
- Approved thermal barrier
- Interior finish

Allow each layer to be customized, reordered, enabled or disabled subject
to compatibility warnings.

Automatically calculate: net insulation area, insulation thickness,
manufacturer-rated R-value, board feet of spray foam, spray foam kits,
number of insulation boards, number of batts, adhesives, tape, fasteners,
furring, thermal breaks, vapor-control materials where appropriate,
protective boards, drywall, installation labor, total installed price.

FORMULAS

Spray foam board feet = net applicable square feet × thickness in inches.

Foam kits = round up waste-adjusted board feet divided by documented
usable kit yield.

Rigid insulation sheets = round up net area × layers × waste multiplier
divided by effective sheet coverage.

Account for actual corrugation fill where known.

Do not apply insulation twice to shared conditioned interior container
walls.

Distinguish insulation R-value from effective whole-assembly thermal
performance.

Display warnings for: thermal bridging, condensation potential, trapped
moisture, exposed foam, missing thermal barriers, potential corrosion
behind insulation, incompatible vapor-control layers, uninsulated exposed
surfaces, incomplete air barriers.

Support Jacksonville, Florida, hot-humid climate planning while retaining
support for other locations.

Any mandatory energy targets must come from verified, applicable code
sources.

9. AUTOMATIC INTERIOR SPACE RECALCULATION

This is extremely important for container homes.

When insulation, framing, drywall, flooring or ceiling assemblies change,
automatically calculate: original internal dimensions, finished internal
dimensions, remaining room width, remaining ceiling height, finished room
square footage, total usable living area, square footage lost to
construction, furniture clearance, door clearance, walkway clearance,
finished floor elevations.

Reflect actual material thickness in the 3D model.

Allow comparison between interior and exterior insulation based on
material cost, installed cost, thermal properties and usable living space.

10. ROOFING AND DRAINAGE

Support: existing container roof with specified upgrades, continuous
membrane roof, TPO, EPDM, PVC roofing, standing-seam metal roof, separate
engineered over-roof, insulated roof assemblies, flat, shed, gable and
custom roof configurations.

Calculate: actual roof plane area, pitch adjustment, overhangs, roof
openings, roof insulation, decking, cover boards, underlayment, membranes,
roof panels, flashing, edge trim, gutters, downspouts, fasteners,
penetration boots, roof drainage components, installation labor.

Detect open courtyards automatically.

Exclude open courtyards from roof and conditioned floor quantities unless
explicitly covered.

Display drainage arrows in 2D and 3D.

Flag drainage directed into enclosed courtyards, potential ponding,
missing overflow routes and missing wind-uplift engineering details.

11. FOUNDATION AND FLOOR CONNECTIONS

Support budgeting and material takeoffs for: concrete piers, continuous
footings, slab foundations, grade beams, piles, anchor plates, anchor
bolts, container supports, intermediate support points, floor bridges
between containers, subfloor leveling, existing plywood retention, floor
encapsulation, floor replacement, underfloor insulation, moisture
protection, pest protection.

Calculate actual quantities when specifications exist and show
engineering allowances otherwise.

Do not assume four corner supports are sufficient after structural
modifications.

12. AUTOMATIC MATERIAL AND LABOR ESTIMATING

Extend the existing TakeoffV2Engine.

Every material record must include: unique material ID, description,
construction category, trade, source design element, assembly and version,
manufacturer, product model, supplier, required quantity, unit of
measurement, waste percentage, purchase quantity, package coverage,
package rounding, unit price, extended price, labor hours, labor rate,
labor total, equipment total, installed total, price source, price
verification date, location, confidence level, calculation formula,
engineering status.

Allow users to expand any quantity or price and see exactly how it was
calculated.

Implement an editable labor and equipment rate library.

Support: cost per square foot, cost per linear foot, cost per board foot,
cost per pound, cost per individual item, cost per opening, cost per weld
joint, cost per hour, cost per day, cost per complete assembly, contractor
fixed-price quotes, DIY installation.

Separate crew-hours from individual labor-hours.

Include: mobilization, equipment delivery, crane rental, welding
equipment, lifts, material delivery, contractor minimum charges,
engineering fees, inspections, permit allowances, waste disposal, sales
tax, contractor overhead, contractor markup, contingency, owner-supplied
materials, owner labor.

Prevent double charging when subcontractor quotes already include labor,
equipment or materials.

13. REAL PRODUCT AND SUPPLIER PRICING

Integrate with existing catalog and pricing systems.

Expand product categories for every new material and consumable
introduced by this directive.

Support: existing approved supplier connections, local steel suppliers,
welding suppliers, building supply companies, insulation suppliers,
roofing suppliers, manufacturer data sheets, contractor quotes, manual
price entry, CSV price imports, historical pricing, local ZIP-based
pricing, delivered cost comparisons.

Automatically match compatible products.

Retain existing approval and verification workflows.

Allow users to enter estimated unit rates even when no live supplier
pricing is available.

Provide a downloadable rate-entry template.

Classify prices separately as: verified supplier price, current written
quote, catalog observation, user-entered estimate, preliminary allowance,
historical price, missing price.

NEVER invent current market prices.

NEVER treat missing prices as zero.

Never count both an allowance and its replacement supplier quote.

Keep all functionality usable without paid APIs.

14. INTERACTIVE COST DASHBOARD

Add a construction estimate dashboard integrated with the current
Quantities workspace.

Display: container purchase cost, site preparation, foundation cost,
cutting and fabrication, structural reinforcement, welding,
waterproofing, corrosion protection, roofing, insulation, interior
framing, flooring, windows and doors, HVAC and humidity-control
allowances, other existing project materials, labor, equipment, delivery,
taxes, engineering, contingency, total estimated project cost, cost per
finished living square foot.

Provide: cost breakdown charts, expandable line items, material versus
labor comparisons, estimated versus verified pricing, pricing
completeness, missing information checklist, cost by container, cost by
room, cost by opening, cost by construction phase, cost by trade, budget
versus estimated cost, price history, estimate revision history.

Display known totals, allowances and unpriced scope separately.

When users modify the design, show the estimated cost increase or
decrease immediately.

15. CONSTRUCTION SCENARIO COMPARISON

Allow users to create and compare alternatives without modifying the
original design.

Examples: full wall removal versus partial removal, intermediate columns
versus clear span, welded versus bolted connections, interior versus
exterior insulation, spray foam versus rigid board, membrane roof versus
metal roof, DIY versus professional installation, original floor versus
replacement floor, different material suppliers, different insulation
thicknesses.

Compare: material quantity, material cost, labor cost, equipment cost,
total installed cost, usable living area, insulation performance,
engineering requirements, missing price coverage, estimated savings.

Clearly identify incomplete comparisons.

16. 2D AND 3D VISUALIZATION

Add selectable construction layers: original container structure, removed
steel sections, reinforcement framing, structural beams, support columns,
weld locations, bolted connections, foundation connections, flashing,
waterproofing, insulation, interior framing, finished surfaces, roof
drainage, thermal bridges, engineering warnings.

Allow users to: hide and show each layer, adjust transparency, select
individual components, inspect material quantities, inspect component
costs, view cross-sections, view exploded construction assemblies, walk
through the finished design, compare original and modified structures.

Selecting a BOM item should highlight the actual component in the model.

Selecting a component should display its materials, construction details
and estimated installed cost.

Keep the interface clean.

Use an integrated Construction inspector with basic presets and
expandable advanced options instead of adding numerous disconnected
navigation pages.

17. AUTOMATIC CONSTRUCTION CHECKLIST

Generate a project-specific checklist based on actual selected
construction methods.

Include planning and verification tasks for: structural engineering,
foundation design, container inspection, existing coating assessment,
temporary structural supports, wall modifications, structural
reinforcement, welding inspection, corrosion protection, waterproofing,
leak testing, roofing, rough mechanical installations, insulation,
thermal barriers, humidity control, interior finishes, final
verification.

Identify dependencies between tasks.

Flag unresolved prerequisites and required professional reviews.

18. EXPORTS AND CONTRACTOR DOCUMENTATION

Extend current reports and exports to include: complete material takeoff,
structural modification schedule, opening schedule, preliminary steel
material schedule, welding quantity schedule, waterproofing quantities,
insulation schedule, roofing schedule, labor estimates, equipment
estimates, supplier shopping lists, contractor quote request documents,
cost breakdown, scenario comparisons, outstanding engineering
requirements, construction checklist.

Support existing PDF, DOCX, XLSX and CSV exports.

Provide priced and unpriced versions.

Unresolved structural items must be clearly identified and excluded from
fabrication-ready or ready-to-order schedules.

19. REQUIRED VALIDATION PROJECT

Create a test project representing a courtyard container home with six
40-foot high-cube containers.

Two parallel containers on the left.
Two parallel containers on the right.
One perpendicular container across the front.
One perpendicular container across the rear.
Open courtyard in the center.

Use actual existing 40hc model dimensions:
Length 12192 mm
Width 2438 mm
Height 2896 mm

Expected geometry before openings:
- Overall nominal size 72 × 40 feet
- Approximately 1,920 square feet gross enclosed
- Approximately 960 square feet courtyard
- Approximately 224 linear feet outer perimeter
- Approximately 128 linear feet courtyard perimeter
- Approximately 112 linear feet shared joints
- Approximately 3,344 square feet gross projected exposed wall area

Use exact millimeter geometry for automated tests.

Additional required calculation tests:

A 12 × 8 foot fully enclosed rectangular opening cut through two facing
steel panels:
- 192 square feet total removed steel
- 80 linear feet of projected cutting when all four edges of both panels
  require cutting
- One logical interior passage
- No reduction in exterior insulation area
- No assumed weld length

A 4 × 4 foot exterior window:
- 16 square feet removed from exterior coverage
- 16 linear feet nominal opening perimeter
- Correct individual flashing components

A 1,000 square foot flat insulation surface with 2.5 inches of
closed-cell spray foam:
- 2,500 board feet before waste
- 2,750 board feet with 10 percent waste
- Six kits at 500 usable board feet per kit

A 1,000 square foot insulation surface using 4 × 8 sheets with 10 percent
waste:
- 35 individual sheets
- Correct package rounding when sold in bundles

Test all calculations independently.

Include regression tests for overlapping cuts, deleted openings, changed
dimensions, shared walls, stacked containers, courtyards, altered
insulation thicknesses, pricing changes and undo/redo.

20. DEVELOPMENT AND COMPLETION REQUIREMENTS

Implement this in logical milestones.

Maintain Git checkpoints.

Preserve existing projects and custom assemblies.

Maintain backward-compatible file migrations.

Preserve existing security, access controls, tenant isolation and offline
operation.

Add unit tests, integration tests, golden calculation fixtures, browser
tests and performance tests.

Verify that incremental recomputation produces the same results as a
complete recalculation.

Run the existing repository CI workflow.

Test the actual application through the browser.

Update: README, ROADMAP, CHANGELOG, HANDOFF, material estimating
documentation, user documentation, built-in help, release information,
acceptance criteria, development progress, automated testing progress.

Follow the existing authorized development deployment and verification
workflow.

Do not use fabricated data to claim completion.

Do not mark incomplete functions as complete.

Do not stop after implementing the user interface.
Every control must be functional and connected to real application logic.

At completion provide:
1. Version and build number.
2. Features implemented.
3. Files and database changes.
4. Test results.
5. Screenshots of the working features.
6. Validation project results.
7. Remaining engineering dependencies.
8. Remaining supplier pricing gaps.
9. Development and testing percentages.
10. Instructions for using the new functionality.

Continue through implementation, testing, correction and verification
without stopping for routine implementation decisions.
```

```text
LIVE DESIGN CHANGE COST PREVIEW

Before committing any design modification, automatically display a
real-time comparison of the existing design versus the proposed
modification.

Show:
- Additional or reduced materials
- Steel reinforcement changes
- Welding and fabrication changes
- Labor and equipment changes
- Insulation and waterproofing changes
- Engineering requirements
- Usable square footage changes
- Previous estimated cost
- Proposed estimated cost
- Net savings or additional expense
- Percentage change in total project cost

Update dynamically as the user adjusts dimensions, construction methods
or material selections.

Provide Apply, Cancel and Save as Alternative options.

Allow users to compare multiple proposed modifications side by side
without altering their original design.

Clearly identify unpriced items and incomplete estimates.
```

Note: the owner's message was pasted with each list item on its own line; lists in sections
1–18 are joined into sentences above to keep this file readable, with every item kept in order.
