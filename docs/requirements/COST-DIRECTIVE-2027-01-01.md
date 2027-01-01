# Directive of 2027-01-01: design generator, cost estimation and build plans

As given by the owner, word for word.

```text
CONTAlN3R — COMPREHENSIVE DESIGN GENERATOR, COST ESTIMATION,
CONSTRUCTION INTELLIGENCE AND BUILD PLAN OVERHAUL

Read this entire request before beginning implementation.

Work directly in the existing Contain3r repository.

The current reference is Contain3r v1.0.0 Build 107, commit
5ced8ba, and the generated 90-page PDF:

Pinwheel courtyard home C: laid out for less energy and upkeep
Build plans revision 1

Use the latest repository version if development has progressed
since this reference. Preserve newer functionality.

This is a complete implementation request.

Implement the changes, integrate them into the existing application,
test them, correct regressions, update documentation, regenerate
sample plans and verify the resulting application.

Do not stop after creating a roadmap, mockups, database models,
placeholder screens, documentation or partial implementations.

The application must become substantially better at designing
practical, affordable, energy-efficient container homes.

The current application produces extensive documentation but
frequently documents problems that the design generator itself
should have prevented or corrected.

The highest priorities are:

1. Realistic construction pricing.
2. Elimination of duplicate and overlapping costs.
3. Automatic cost optimization.
4. Structural steel preservation.
5. Practical architectural layouts.
6. Configurable roof systems.
7. Complete building-envelope design.
8. Coordinated mechanical, electrical and plumbing design.
9. Intelligent site and foundation planning.
10. Accurate design comparisons.
11. Automatic correction and regeneration.
12. Professional construction documentation.
13. Genuine energy and lifecycle cost comparisons.
14. Budget-driven design generation.
15. Comprehensive automated regression testing.

Preserve existing projects, user data, saved designs, existing
working functionality, import/export support and licensing.

Do not make engineering certifications, permit approvals or
unsupported compliance claims.

The software must clearly distinguish preliminary design,
calculated quantities, estimated pricing, verified product
information and professional engineering requirements.

============================================================
SECTION 1 — AUDIT THE EXISTING IMPLEMENTATION
============================================================

Before modifying the application, inspect the existing codebase.

Locate and document:

- Design generation engine.
- Room allocation engine.
- Container placement engine.
- Optimization engine.
- Structural opening generator.
- Foundation generator.
- Roof generator.
- Electrical generator.
- Plumbing generator.
- HVAC generator.
- Insulation calculations.
- Building-envelope calculations.
- Material takeoff engine.
- Construction estimator.
- Pricing database.
- Pricing source management.
- Code screening engine.
- PDF generation.
- 2D floor plan editor.
- 3D visualization.
- Project persistence.
- Existing automated tests.

Identify duplicated calculation logic, hardcoded values, incomplete
implementations, inconsistent units and disconnected data models.

Inspect every source of pricing.

Identify where broad allowances are being used even though actual
material quantities are available.

Create a development checklist inside the repository containing
every section of this request.

Track implementation, testing and verification separately.

Do not mark a feature complete because its interface exists.

============================================================
SECTION 2 — REPRODUCE THE CURRENT BUILD 107 EXAMPLE
============================================================

Create a permanent regression fixture reproducing the current
Pinwheel Courtyard Home C design as closely as the available
project data permits.

Reference characteristics:

- Eight 40-foot high-cube containers.
- One story.
- Approximately 56 feet by 56 feet overall.
- Approximately 24 feet by 24 feet central courtyard.
- Approximately 2,559.4 square feet gross container footprint.
- Approximately 2,377 square feet finished interior.
- Three bedrooms.
- Two full bathrooms.
- One half bathroom.
- Theater.
- Study.
- Laundry.
- Storage.
- Open kitchen, dining and living room.

Existing estimate:

Containers                         $40,000.00
Exterior doors and windows          $12,775.00
Interior walls                       $5,378.38
Patio                                $4,606.49
Interior finish                    $102,374.80
Interior doors                      $11,530.00
Electrical                          $17,301.69
Plumbing                            $29,345.00
HVAC and ventilation                $23,225.00
Kitchen and appliances              $15,192.50
Steel cutting and framing           $94,010.00
Foundation, delivery and crane       $25,185.00
Engineering, permits and utilities  $21,050.00
Roof covering and gutters            $41,449.46

Existing total                     $443,423.32

Preserve this as a historical baseline.

Reconcile line-item rounding differences using the actual internal
values.

Create before-and-after comparisons for every major change.

Do not artificially force the revised estimate to any predetermined
price.

Every increase or decrease must have an identifiable reason.

============================================================
SECTION 3 — REBUILD THE COST ESTIMATION ENGINE
============================================================

Replace the current dependence on generic installed-cost
allowances with a hierarchical, quantity-driven estimating engine.

Support the following calculation methods:

1. Actual material quantity multiplied by unit price.
2. Actual labor hours multiplied by labor rate.
3. Equipment duration multiplied by equipment rate.
4. Supplier quote.
5. Contractor quote.
6. Assembly pricing.
7. Installed unit pricing.
8. Regional construction cost benchmark.
9. Square-foot allowance.
10. Preliminary provisional allowance.
11. User-entered fixed amount.
12. Unpriced required work.

Use the most appropriate supported method for each item.

Prefer detailed calculations when sufficient reliable information
exists.

Use broad allowances when the underlying detail is unavailable.

Never quietly combine a complete assembly price with its included
components.

Every estimate item must store:

- Unique identifier.
- Description.
- Cost category.
- Subcategory.
- Referenced design objects.
- Quantity.
- Unit.
- Unit price.
- Material cost.
- Labor cost.
- Equipment cost.
- Delivery.
- Waste.
- Taxes.
- Markup.
- Total.
- Pricing method.
- Geographic location.
- Source.
- Source date.
- Last checked date.
- Confidence.
- Included scope.
- Excluded scope.
- Assumptions.
- Estimate version.
- User overrides.
- Whether the item is required or optional.

Allow bundled prices when a reliable labor/material split is
unavailable. Do not invent a split.

============================================================
SECTION 4 — ELIMINATE DOUBLE COUNTING
============================================================

Implement a construction scope coverage system.

Every piece of work must have an identifiable scope.

Examples:

- Exterior wall insulation.
- Interior partition framing.
- Interior partition drywall.
- Drywall finishing.
- Ceiling drywall.
- Wall painting.
- Flooring.
- Baseboard.
- Window installation.
- Window structural opening.
- Window flashing.
- Electrical panel.
- Branch circuit wiring.
- Plumbing rough-in.
- Plumbing fixture installation.

Each scope must be assigned once unless the quantity represents
physically separate work.

Detect overlapping pricing automatically.

Examples requiring review:

- Interior finish allowance includes drywall and painting while
  interior walls also include drywall and painting.
- Electrical wiring allowance includes a panel while the panel
  is priced separately.
- Bathroom plumbing includes fixture installation while installed
  fixture prices also include that labor.
- Roof assembly includes installation while roofing labor is
  added separately.
- HVAC installation includes electrical connections or line sets
  that are also priced separately.
- Kitchen cabinet runs include appliance gaps.
- Patio pricing includes work duplicated under courtyard surfacing.
- Structural opening prices include reinforcement that is also
  calculated elsewhere.
- Purchased containers include delivery while delivery is added
  separately.
- Contractor quotes include overhead and profit while a global
  markup is applied again.

Represent uncertain overlap as an unresolved pricing conflict.

Do not silently deduct costs without sufficient evidence.

Provide an interactive screen showing conflicting scopes and
resolution options.

============================================================
SECTION 5 — INTERIOR FINISHING OVERHAUL
============================================================

The current estimate uses:

2,559.4 square feet multiplied by $40 per square foot,
approximately $102,375.

Replace this blanket calculation with actual assembly takeoffs
where possible.

Calculate:

- Exterior wall framing.
- Interior partition framing.
- Furring.
- Ceiling framing.
- Subfloor repairs.
- Subfloor replacement.
- Floor insulation.
- Wall insulation.
- Ceiling insulation.
- Air sealing.
- Moisture control materials.
- Drywall sheets.
- Drywall fasteners.
- Joint compound.
- Drywall tape.
- Corner bead.
- Primer.
- Interior paint.
- Flooring.
- Flooring underlayment.
- Baseboard.
- Door casing.
- Window casing.
- Sealants.
- Adhesives.
- Waterproof bathroom assemblies.
- Shower waterproofing.
- Tile.
- Grout.
- Transition strips.
- Finish carpentry.
- Associated labor.

Use the existing material takeoff and cut optimization engines.

The reference plan already calculates approximately 254 sheets
of 4-by-9-foot gypsum board.

Use those measured quantities when calculating drywall material
costs.

Account for the selected sheet sizes, actual finishing surfaces,
openings, waste and installation labor.

Allow users to compare:

- Basic utility finish.
- Economy.
- Standard residential.
- Mid-grade.
- Premium.
- Luxury.
- Custom specifications.

Display the detailed breakdown and comparable square-foot rate.

Keep the blanket square-foot method as a selectable fallback and
benchmark.

Never include both methods in the same active scope.

============================================================
SECTION 6 — STRUCTURAL STEEL PRICING OVERHAUL
============================================================

The reference estimate includes:

- Four 40-foot wall removals at $14,000 each.
- Three 8-foot wall removals at $5,500 each.
- One door opening at $1,085.
- Five window openings at $965 each.
- Six large openings at $2,600 each.

Total approximately $94,010.

The current pricing source assumptions do not adequately establish
the actual lengths or steel quantities behind these prices.

Replace this with a configurable fabrication estimator.

Calculate or accept:

- Linear feet of cutting.
- Number of separate cuts.
- Number of cutting setups.
- Steel removal area.
- Steel thickness where documented.
- Corrugation profile.
- Access difficulty.
- Cutting method.
- Shop fabrication versus field fabrication.
- Fabrication labor.
- Cutting consumables.
- Grinding.
- Edge preparation.
- Temporary support allowances.
- Handling and lifting.
- Steel reinforcement quantities from documented designs.
- Structural member lengths.
- Structural member weights.
- Plates.
- Connections.
- Weld quantities from documented details.
- Fasteners.
- Protective coatings.
- Inspection.
- Mobilization.
- Equipment.
- Disposal.
- Documented scrap recovery value.

Provide separate totals for:

- Cutting only.
- Opening preparation.
- Reinforcement.
- Connecting adjacent containers.
- Foundation connections.
- Protective coatings.
- Inspection.
- Temporary work.

Allow fabrication shops to enter:

- Hourly labor rates.
- Cutting productivity.
- Weld pricing.
- Steel price per pound.
- Steel price per linear foot.
- Minimum charges.
- Equipment rates.
- Shop and field rates.

When structural member selections are unknown, use explicitly
identified preliminary allowances or comparable quotes.

Do not invent structurally adequate member sizes.

Do not present engineering-dependent costs as confirmed.

Ensure a shared opening through two container walls correctly
accounts for the two physical steel surfaces and any shared
fabrication operations.

============================================================
SECTION 7 — CONTAINER PURCHASING OPTIONS
============================================================

The current design defaults to eight new one-trip containers at
$5,000 each.

Support selectable container conditions:

- New one-trip.
- Nearly new.
- Used cargo-worthy.
- Used wind-and-watertight.
- Refurbished.
- Previously modified.
- User-owned.
- Custom supplier quote.

Support:

- 20-foot standard.
- 20-foot high cube where available.
- 40-foot standard.
- 40-foot high cube.
- 45-foot high cube where available.
- Custom dimensions.
- Other container types supported by the existing application.

Track individual container condition and price.

Include allowances for:

- Inspection.
- Previous cargo history.
- Floor treatment assessment.
- Contamination assessment.
- Corrosion.
- Dents.
- Roof damage.
- Floor damage.
- Door removal.
- Door restoration.
- Cleaning.
- Coating preparation.
- Repairs.
- Delivery.
- Handling.
- Documentation.

Never assume that a used container is appropriate for residential
occupancy solely because it is inexpensive.

Allow the user to compare total acquisition and preparation costs
between new and used alternatives.

Show the break-even point where repairs eliminate the savings.

============================================================
SECTION 8 — REGIONAL AND LOCAL PRICING
============================================================

Add location-aware pricing.

Allow entry of:

- Country.
- State.
- County.
- City.
- ZIP or postal code.
- Currency.
- Distance to supplier.
- Distance to shipping container depot.
- Distance to fabrication shop.
- Rural or urban location.
- Site accessibility.

Support regional material prices and regional labor rates
independently.

Prioritize:

1. User-entered current quotes.
2. Saved project-specific supplier prices.
3. Verified local supplier data.
4. Verified regional data.
5. Reliable national pricing.
6. Clearly identified provisional allowances.

Where permitted and available, support supplier APIs, public
datasets and legally accessible price catalogs.

Support CSV, Excel and JSON price imports.

Include supplier name, date, location, quantity break, tax,
delivery, product identifier and installed/material-only status.

Allow a Jacksonville, Florida pricing profile to be created and
used for testing.

Do not hardcode Jacksonville pricing into other locations.

Do not fabricate supplier prices, online availability or quotes.

Provide a manual price refresh workflow when automated supplier
pricing is unavailable.

============================================================
SECTION 9 — PRICING SOURCE QUALITY
============================================================

Redesign the pricing source database.

Store:

- Source title.
- Publisher.
- URL.
- Publication date.
- Retrieval date.
- Region.
- Currency.
- Original unit.
- Converted unit.
- Product specification.
- Material or installed price.
- Included operations.
- Exclusions.
- Quality score.
- Conflicting observations.
- Expiration or review date.

Identify:

- Old prices.
- Single-source estimates.
- Unverified contractor rates.
- Secondhand references.
- National averages.
- Interpolated values.
- Products of substantially different specifications.
- Rates derived from unrelated construction methods.

Do not average incompatible prices.

Do not give repeated publications of the same underlying data
the weight of independent evidence.

Use robust statistics where appropriate.

Show median, range and sample size when sufficient comparable
observations exist.

Do not present an arbitrary midpoint as a verified market price.

Support user-defined freshness thresholds.

============================================================
SECTION 10 — LABOR ESTIMATION
============================================================

Create a separate labor estimation engine.

Support:

- General labor.
- Carpenter.
- Finish carpenter.
- Welder.
- Structural fabricator.
- Electrician.
- Plumber.
- HVAC technician.
- Painter.
- Drywall installer.
- Drywall finisher.
- Flooring installer.
- Roofer.
- Concrete crew.
- Equipment operator.
- Project manager.
- Other custom trades.

Each trade should support:

- Hourly rate.
- Fully burdened rate.
- Crew size.
- Productivity.
- Minimum charge.
- Travel.
- Mobilization.
- Overtime.
- Shop versus site labor.
- Complexity adjustments.

Calculate labor hours from actual quantities where appropriate.

Avoid adding burden, insurance or markup twice when already
included in the entered rate.

Allow users to enter their own labor productivity assumptions.

Display labor hours by trade, phase and project.

Provide transparent explanations of productivity adjustments.

============================================================
SECTION 11 — DIY AND OWNER-BUILDER MODES
============================================================

Add selectable construction methods:

1. Fully contracted.
2. General contractor managed.
3. Owner-managed subcontractors.
4. Partial DIY.
5. Primarily DIY.
6. Materials-only.
7. Custom trade-by-trade selection.
8. Prefabricated or modular supplier.

Allow the user to choose which tasks they will perform.

Show:

- Purchased materials.
- Contracted labor.
- Owner labor hours.
- Equipment rentals.
- Tool purchases.
- Professional services.
- Required inspections.
- Estimated cash expenditure.
- Optional value of owner labor.
- Estimated schedule differences.

Do not automatically eliminate labor-dependent costs, inspections,
engineering or equipment because DIY mode is selected.

Identify tasks requiring applicable professional qualifications,
permits or specialist review based on verified jurisdiction data.

Keep cash expenditure separate from total economic cost.

============================================================
SECTION 12 — MATERIALS AND PURCHASING OPTIMIZATION
============================================================

Connect the existing cutting and material takeoff engine directly
to the purchasing estimator.

Calculate:

- Required installed quantity.
- Purchased quantity.
- Stock lengths.
- Package sizes.
- Minimum purchase quantities.
- Cutting waste.
- Usable leftovers.
- Spare material.
- Supplier pricing breaks.
- Delivery fees.
- Sales tax.

Optimize:

- Lumber lengths.
- Drywall sheet sizes.
- Insulation boards.
- Steel stock.
- Flooring packages.
- Roofing panels.
- Trim lengths.
- Electrical cable rolls.
- Pipe lengths.

Allow alternative supplier combinations.

Compare the savings against additional delivery charges.

Track waste once.

Do not apply a generic waste percentage to a purchased quantity
that has already been optimized and rounded.

Distinguish unavoidable cutting loss from additional contingency.

============================================================
SECTION 13 — COMPLETE PROJECT COST CATEGORIES
============================================================

Add explicit pricing support for every required project scope.

Include:

- Land as a separately selectable cost.
- Survey.
- Geotechnical investigation.
- Environmental assessment.
- Clearing.
- Demolition.
- Grading.
- Excavation.
- Fill.
- Drainage.
- Driveway.
- Construction access.
- Temporary utilities.
- Temporary sanitation.
- Temporary fencing.
- Equipment mobilization.
- Foundation.
- Container purchase.
- Delivery.
- Crane.
- Fabrication.
- Structural reinforcement.
- Connections.
- Waterproofing.
- Corrosion protection.
- Exterior finishing.
- Roofing.
- Interior finishing.
- Electrical.
- Plumbing.
- HVAC.
- Ventilation.
- Appliances.
- Cabinetry.
- Fixtures.
- Courtyard.
- Decks.
- Landscaping.
- Utility connections.
- Septic.
- Well.
- Permit fees.
- Impact fees.
- Architectural services.
- Engineering.
- Energy calculations.
- Inspections.
- Testing.
- Waste disposal.
- Contractor overhead.
- Contractor profit.
- Construction insurance.
- Financing costs.
- Sales taxes.
- Contingency.
- Commissioning.
- Final cleanup.

Each scope must indicate:

- Included.
- Excluded by user.
- Not applicable.
- Already owned.
- Included in another item.
- Provisional.
- Missing price.
- Awaiting professional input.

Never allow missing required prices to appear equivalent to zero.

============================================================
SECTION 14 — ESTIMATE PRESENTATION AND ACCURACY
============================================================

Replace the single misleading headline estimate with separate
values for:

- Confirmed quote subtotal.
- Quantity-based estimate.
- Provisional allowances.
- Owner-supplied materials.
- Optional upgrades.
- Unpriced required work.
- Overhead.
- Profit.
- Tax.
- Contingency.
- Projected construction total.
- Land.
- Financing.
- Projected all-in cost.

If required work remains unpriced, label the calculated total
as incomplete.

Display:

- Gross cost per square foot.
- Finished cost per square foot.
- Conditioned cost per square foot.
- Habitable cost per square foot.
- Cost per bedroom.
- Cost per container.
- Cost by trade.
- Cost by room.
- Cost by phase.
- Cost by system.

Explain the denominator for every comparison.

Use consistent quantities throughout the application.

Avoid false precision.

Calculate currency with appropriate decimal or integer-cent
arithmetic.

Use a consistent rounding strategy.

Reconcile displayed subtotals and totals.

============================================================
SECTION 15 — PRICING CONFIDENCE AND UNCERTAINTY
============================================================

Replace arbitrary estimate confidence with documented confidence
metrics.

Consider:

- Quote coverage.
- Quantity completeness.
- Source quality.
- Source age.
- Geographic relevance.
- Design maturity.
- Scope completeness.
- Engineering dependencies.
- Price variability.
- Unresolved conflicts.

Display confidence by category.

Avoid presenting the simultaneous minimum and maximum of every
line item as a statistically probable final construction range.

Retain those extreme scenarios as sensitivity information.

Where sufficient data exists, support probabilistic estimating
using documented assumptions and correlated cost drivers.

Only display percentile forecasts when justified.

Make the assumptions reproducible and editable.

Do not generate unsupported probability claims.

============================================================
SECTION 16 — COST LAYERS AND CONSTRUCTION MILESTONES
============================================================

Allow users to calculate the cost of reaching specific construction
stages.

Examples:

- Containers delivered.
- Foundation complete.
- Containers positioned.
- Structural shell complete.
- Weather-resistant shell.
- Insulated shell.
- Mechanical rough-in.
- Drywall ready.
- Basic finished home.
- Fully furnished home.
- Complete site development.

Show incremental and cumulative costs.

Allow a user to purchase a shell initially and finish the
interior separately.

Identify dependencies that prevent a phase from being considered
complete.

============================================================
SECTION 17 — AUTOMATIC VALUE ENGINEERING
============================================================

Implement a Value Engineering feature.

Analyze every significant cost driver.

Automatically generate alternatives such as:

- Used versus new containers.
- Fewer containers.
- Different container lengths.
- Smaller structural openings.
- Retained steel partitions.
- Standard door sizes.
- Hinged doors instead of pocket doors.
- Standard window sizes.
- Fewer custom windows.
- Simplified roof systems.
- Original container roof restoration.
- Reduced roof complexity.
- Shared plumbing walls.
- Consolidated mechanical systems.
- Simpler foundations where feasible.
- Standardized cabinetry.
- Alternative flooring.
- Reduced circulation.
- Reduced exterior perimeter.
- Smaller courtyard.
- Alternative building arrangement.
- Hybrid conventional framing.
- Different finish levels.

For every recommendation show:

- Current cost.
- Alternative cost.
- Estimated savings.
- Confidence.
- Design changes.
- Floor area impact.
- Energy impact.
- Maintenance impact.
- Engineering implications.
- Trade-offs.
- Required approvals.

Allow preview before application.

Allow application of one recommendation or multiple compatible
recommendations.

Recalculate the complete project after each change.

Do not sum independent savings when the alternatives interact.

Prevent savings achieved by omitting necessary construction work.

============================================================
SECTION 18 — PROJECT BUDGET WIZARD
============================================================

Allow users to begin with an actual budget.

Collect:

- Maximum project budget.
- Land cost.
- Whether land is already owned.
- Construction-only versus all-in budget.
- Available cash.
- Financing assumptions.
- Required reserve.
- Desired completion date.
- Building location.
- Site characteristics.
- Container availability.
- DIY capability.
- Finish quality.
- Required rooms.
- Desired room sizes.
- Number of occupants.
- Accessibility requirements.
- Energy priorities.
- Maintenance priorities.
- Preferred architectural style.

Support hard requirements and flexible preferences.

Allow the user to lock specific requirements.

Provide a feasibility assessment before generation.

If the budget appears insufficient, explain the shortfall and
which requirements could be changed.

Do not quietly reduce required bedrooms, bathrooms, accessibility,
safety requirements or other locked preferences.

============================================================
SECTION 19 — GENERATE FIVE GENUINELY DIFFERENT DESIGNS
============================================================

Generate the five best feasible designs based on the user's
requirements.

Suggested objectives:

A. Lowest realistic construction cost.
B. Least structural steel modification.
C. Lowest projected energy and maintenance cost.
D. Best functional layout and usable space.
E. Best balanced overall design.

Allow alternative objectives and weighting.

Every candidate must be materially different.

Changing the title, furniture position, color or window location
does not constitute a genuinely different design.

Generate a larger pool of candidates internally.

Use optimization, scoring, constraint solving and diversity
selection to choose the final results.

Evaluate a configurable number of candidates based on available
resources.

Support deterministic seeds and reproducible results.

If fewer than five feasible designs exist, explain why.

Do not present inadequate designs simply to fill five slots.

============================================================
SECTION 20 — SMART DESIGN GENERATION PIPELINE
============================================================

Implement an iterative generation process:

1. Read user requirements.
2. Resolve property restrictions.
3. Determine usable building envelope.
4. Generate building footprints.
5. Arrange containers.
6. Allocate rooms.
7. Place partitions.
8. Establish circulation.
9. Place furniture.
10. Place doors and windows.
11. Analyze structural modifications.
12. Preserve available steel.
13. Coordinate utilities.
14. Generate preliminary foundation layout.
15. Generate roof options.
16. Generate envelope assemblies.
17. Evaluate energy performance.
18. Calculate material quantities.
19. Calculate construction cost.
20. Validate design.
21. Identify problems.
22. Apply safe automatic corrections.
23. Revalidate.
24. Optimize.
25. Rank.
26. Select final candidates.

Repeat until convergence or a documented resource limit.

Track rejected candidates and rejection reasons.

Use hard constraints for invalid geometry and mandatory project
requirements.

Use soft scoring for preferences and optimization.

Keep unresolved engineering questions separate from solvable
geometry problems.

============================================================
SECTION 21 — AUTOMATIC DESIGN CORRECTION
============================================================

The current reference report states that no proposed correction
was applied.

Fix this behavior.

Automatically correct solvable issues during new design generation.

Examples:

- Furniture collisions.
- Door swing collisions.
- Inaccessible rooms.
- Inadequate circulation.
- Unusable closet access.
- Overlapping appliances.
- Misaligned partitions.
- Duplicate walls.
- Unnecessary wall removal.
- Poor plumbing grouping.
- Unnecessary penetrations.
- Incorrect room classification.
- Improper fixture placement.
- Missing architectural relationships.
- Redundant doors.
- Inefficient mechanical placement.

For existing user-created designs, provide:

- Preview corrections.
- Apply selected corrections.
- Apply all compatible corrections.
- Undo.
- Redo.
- Compare original and corrected design.
- Restore original version.

Respect locked objects.

Never automatically resolve an engineering uncertainty by falsely
marking it verified.

Track every change and the reason it was made.

============================================================
SECTION 22 — STRUCTURAL STEEL PRESERVATION
============================================================

The current example removes approximately 3,487.7 square feet,
or 52%, of container wall steel.

It cuts all eight containers.

Some adjoining walls are almost completely removed.

The longest opening is approximately 39 feet 5¾ inches.

This must become an optimization objective.

Evaluate:

- Partial openings.
- Multiple smaller openings.
- Retained wall sections.
- Existing end door openings.
- Existing structural features.
- Alternative room orientation.
- Alternative container orientation.
- Strategic partition placement.
- Retaining steel behind closets.
- Retaining steel behind cabinetry.
- Retaining steel behind bathrooms.
- Retaining steel behind entertainment centers.
- Retaining steel behind mechanical equipment.
- Preserving walls wherever open space is unnecessary.

Avoid removing a steel wall only to construct a conventional
partition in almost the same location without justification.

Calculate:

- Steel retained.
- Steel removed.
- Cut perimeter.
- Maximum opening.
- Number of openings.
- Proximity to posts.
- Proximity to rails.
- Remaining uninterrupted wall lengths.
- Structural modification cost.
- Number of engineering-dependent conditions.

Display a color-coded 3D steel preservation view.

Do not use retained wall percentage as proof of structural safety.

============================================================
SECTION 23 — ALTERNATIVE STRUCTURAL SYSTEMS
============================================================

Add optional comparisons against:

- Conventional wood framing.
- Light-gauge steel framing.
- Structural steel framing.
- Hybrid container and framed construction.
- Container bedroom wings with framed common areas.
- Prefabricated wall panels.
- Other supported modular systems.

Where a container has most of its useful wall structure removed,
evaluate whether a framed section is more economical.

Compare identical finished scope and functional requirements.

Include differences in:

- Foundation.
- Delivery.
- Crane.
- Fabrication.
- Insulation.
- Usable interior area.
- Roof.
- Utilities.
- Finishing.
- Engineering.
- Schedule.
- Maintenance.

Allow users to require container-only designs.

Do not assume traditional or container construction is always
cheaper.

============================================================
SECTION 24 — ARCHITECTURAL LAYOUT INTELLIGENCE
============================================================

Implement room adjacency and relationship rules.

Examples:

- Kitchen near dining.
- Pantry near kitchen.
- Laundry accessible without entering a bedroom.
- Common bathroom accessible from general circulation.
- Bedroom privacy.
- Primary bathroom accessible from primary suite.
- Mechanical equipment accessible for replacement.
- Theater accessible without passing through an unrelated private
  office unless explicitly requested.
- Entry providing a reasonable transition into living areas.
- Guest access to a bathroom without crossing private rooms.
- Outdoor living areas appropriately connected to common spaces.

Create a room connectivity graph.

Detect:

- Isolated rooms.
- Rooms accessible only through another bedroom.
- Rooms accessible only through bathrooms.
- Rooms accessible only through private offices.
- Dependence on outdoor circulation.
- Excessive dead-end circulation.
- Unreasonable travel distances.
- Missing access.

Allow intentional exceptions with a clear explanation.

============================================================
SECTION 25 — REFERENCE FLOOR PLAN CORRECTIONS
============================================================

Specifically address the Build 107 Pinwheel Courtyard Home C.

Evaluate and improve:

- Theater access through the study.
- Front entrance immediately beside the kitchen.
- Lack of a distinct foyer.
- Primary suite closet allocation.
- Primary bathroom clearances.
- Sound transmission from the theater.
- Bedroom storage.
- Limited dedicated general storage.
- Circulation around the courtyard.
- Access to the laundry.
- Excessive unused floor space.
- Placement of doors relative to furniture.
- Kitchen workflow.
- Mechanical equipment access.
- Bedroom privacy.
- Access from the courtyard to the interior.

The existing great room contains approximately 257.7 square feet
of identified circulation.

The theater contains approximately 100.1 square feet of identified
circulation.

Analyze whether the combined circulation can be reduced or reused.

Do not assume every square foot identified as circulation can be
removed or converted directly into cash savings.

Regenerate improved alternatives preserving the original
three-bedroom, two-and-a-half-bathroom, theater and study
requirements.

============================================================
SECTION 26 — ROOM SIZE AND SPACE EFFICIENCY
============================================================

Allow configurable minimum, desired and maximum room dimensions.

Support:

- Bedroom.
- Primary suite.
- Bathroom.
- Half bathroom.
- Kitchen.
- Dining.
- Living.
- Great room.
- Study.
- Theater.
- Laundry.
- Pantry.
- Storage.
- Mechanical.
- Walk-in closet.
- Mudroom.
- Foyer.
- Garage.
- Workshop.
- Outdoor spaces.
- Custom rooms.

Measure actual finished dimensions after all wall assemblies,
insulation and interior finishes.

Detect irregular rooms with unusable narrow sections.

Calculate:

- Usable area.
- Furniture area.
- Activity area.
- Dedicated circulation.
- Shared circulation.
- Storage.
- Unusable corners.
- Remaining flexible space.

Avoid counting the same space multiple times.

Show room efficiency and improvement suggestions.

============================================================
SECTION 27 — FURNITURE AND REAL-WORLD CLEARANCES
============================================================

Add actual usability envelopes around furniture and equipment.

Include:

- Bed access.
- Nightstand access.
- Dresser drawer extension.
- Closet doors.
- Recliner extension.
- Dining chair pullback.
- Kitchen appliance opening.
- Refrigerator doors.
- Oven doors.
- Dishwasher doors.
- Cabinet doors.
- Washer and dryer doors.
- Toilet use.
- Shower entry.
- Vanity access.
- Door swings.
- Wheelchair movement where selected.
- Mechanical servicing.
- Equipment replacement paths.

Evaluate full operating positions.

Support configurable manufacturer dimensions.

Display collisions and insufficient clearances directly on the
plan.

Separate physical collisions, applicable code requirements and
recommended comfort clearances.

============================================================
SECTION 28 — KITCHEN DESIGN INTELLIGENCE
============================================================

Improve automatic kitchen generation.

Support:

- Single-wall.
- Galley.
- L-shaped.
- U-shaped.
- Island.
- Peninsula.
- Custom.

Evaluate:

- Appliance relationships.
- Food preparation areas.
- Counter landing areas.
- Island clearance.
- Seating clearance.
- Refrigerator operation.
- Dishwasher placement.
- Pantry access.
- Trash and recycling.
- Ventilation routing.
- Plumbing proximity.
- Electrical requirements.
- Natural lighting.
- Cabinet availability.
- Standard cabinet widths.

Generate actual cabinet modules instead of an undifferentiated
linear run where possible.

Exclude appliance gaps from cabinet quantities.

Calculate countertops using actual surface geometry.

Account for cutouts, islands, corners and exposed edges.

============================================================
SECTION 29 — BATHROOM DESIGN INTELLIGENCE
============================================================

Support:

- Full bathrooms.
- Three-quarter bathrooms.
- Half bathrooms.
- Private ensuites.
- Shared bathrooms.
- Accessible bathrooms.
- Wet rooms.
- Custom layouts.

Evaluate:

- Fixture separation.
- Door interference.
- Shower entry.
- Toilet access.
- Vanity access.
- Wet-area waterproofing.
- Ventilation.
- Plumbing consolidation.
- Towel storage.
- Linen storage.
- Maintenance access.

Separate actual fixture counts from room-based allowances.

Do not price a half bathroom identically to a full bathroom
without justification.

Account for double sinks and double vanities correctly.

Generate enlarged bathroom drawings.

============================================================
SECTION 30 — STORAGE AND MECHANICAL ALLOCATION
============================================================

Reserve practical space for:

- Bedroom closets.
- Primary walk-in closet where requested.
- Linen storage.
- Pantry.
- Cleaning supplies.
- General storage.
- Seasonal storage.
- Water heater.
- Electrical panel.
- Network equipment.
- Air handlers.
- Ventilation equipment.
- Filters.
- Water treatment equipment.
- Optional batteries and inverters.

Show equipment service clearances.

Do not place equipment where replacement requires removing
permanent walls or unrelated fixtures without documenting it.

Include storage targets in the design wizard.

============================================================
SECTION 31 — DOORS AND WINDOWS
============================================================

The reference design contains six interior pocket doors priced
at $1,525 each.

Evaluate the practical and financial need for each.

Support:

- Hinged.
- Pocket.
- Sliding.
- Bifold.
- Double.
- Barn-style where suitable.
- Exterior.
- Impact-rated.
- Custom.

Optimize for standard available sizes.

Check pocket cavities for:

- Plumbing.
- Wiring.
- Electrical boxes.
- Structural members.
- Cabinet attachments.
- Television mounts.
- Fastener penetration.
- Adjacent pocket cavities.

For windows and exterior doors, store:

- Product dimensions.
- Rough opening.
- Clear opening.
- Operable area.
- Glass area.
- Sill elevation.
- Head elevation.
- Thermal performance.
- Solar heat gain.
- Product approvals where applicable.
- Installation requirements.
- Wind performance information.
- Safety glazing requirements.

Do not treat nominal window dimensions as emergency escape
clear opening dimensions.

============================================================
SECTION 32 — ACCESSIBILITY AND AGING IN PLACE
============================================================

Add optional design profiles for:

- Standard residential use.
- Aging in place.
- Limited mobility.
- Wheelchair access.
- Visitable home.
- Custom accessibility.

Evaluate:

- Entry routes.
- Steps.
- Ramps.
- Thresholds.
- Door clear openings.
- Hallways.
- Turning areas.
- Bathroom access.
- Shower entry.
- Kitchen work areas.
- Reach ranges.
- Bedroom access.
- Outdoor access.

Apply verified applicable requirements separately from optional
design recommendations.

Do not claim universal accessibility based solely on nominal
door widths.

============================================================
SECTION 33 — CONFIGURABLE ROOF SYSTEMS
============================================================

Do not automatically assume every container home needs a separate
standing-seam metal roof.

Add selectable roof systems:

1. Retain existing container roof.
2. Inspect and restore existing container roof.
3. Existing container roof with compatible coating.
4. Insulated membrane system.
5. Low-slope metal roofing.
6. Standing-seam metal roofing.
7. Conventional pitched roof.
8. Shed roof.
9. Gable roof.
10. Hip roof.
11. Independent canopy.
12. Solar canopy.
13. Ventilated secondary roof.
14. Hybrid roof.
15. Custom engineered system.

Allow roof selection per building section.

The retained container roof option must account for:

- Existing condition.
- Corrosion.
- Dents.
- Prior repairs.
- Seam condition.
- Drainage.
- Ponding.
- Junctions between containers.
- Roof penetrations.
- Waterproofing.
- Thermal performance.
- Condensation.
- Inspection access.
- Product compatibility.
- Applicable structural and wind review.

Do not interpret retaining the original roof as providing no
roof or no weather protection.

Do not assign zero cost unless all necessary work is genuinely
covered or already completed.

============================================================
SECTION 34 — ROOF GEOMETRY AND QUANTITY CORRECTIONS
============================================================

Investigate the reference plan:

Container roof footprint approximately 2,559.58 square feet.

Standing-seam roofing approximately 3,050.25 square feet.

Explain the approximately 19.2% difference.

Calculate separately:

- Horizontal projected area.
- Actual sloped area.
- Overhang area.
- Covered patio area.
- Courtyard coverage.
- Roof intersections.
- Panel overlaps.
- Cutting loss.
- Purchased quantity.
- Spare material.

For reference, a simple 1:12 slope alone increases surface area
by approximately 0.35%.

Do not attribute the entire additional roofing area to slope.

Ensure overhangs and panel waste are not counted twice.

Investigate why the roofing material schedule shows approximately
166 linear feet of gutters while the estimate uses approximately
160 linear feet.

Use the same underlying geometry throughout the application.

Generate actual joined roof planes for connected building
sections rather than treating every container as an unrelated
roof when a continuous roof is selected.

Detect conflicting roof slopes, internal gutters, valleys,
trapped drainage and incompatible roof elevations.

Verify the proposed slope against the selected manufacturer's
documented installation requirements.

============================================================
SECTION 35 — ROOF COST AND LIFECYCLE COMPARISON
============================================================

For each feasible roof system compare:

- Initial material cost.
- Labor.
- Preparation.
- Structural support.
- Underlayment.
- Insulation.
- Flashing.
- Gutters.
- Downspouts.
- Fasteners.
- Protective coatings.
- Maintenance.
- Expected service interval.
- Replacement allowance.
- Energy effects.
- Solar compatibility.
- Inspection requirements.
- Wind exposure considerations.

Calculate 5-, 10-, 20- and 30-year lifecycle comparisons when
sufficient data is available.

Use documented service-life assumptions.

Do not assume any roof system is maintenance-free.

============================================================
SECTION 36 — COURTYARD DESIGN AND DRAINAGE
============================================================

The reference courtyard is approximately 575.8 square feet and
collects approximately 359 gallons for each inch of rainfall.

The generator must create a coordinated preliminary drainage
concept for enclosed courtyards.

Support:

- Open courtyard.
- Partially enclosed courtyard.
- Covered courtyard.
- Screened courtyard.
- Permeable surface.
- Concrete.
- Pavers.
- Landscaping.
- Decking.
- Pool.
- Mixed surfaces.

Calculate:

- Catchment area.
- Roof contributions.
- Direct rainfall.
- Surface runoff assumptions.
- Surface elevations.
- Low points.
- Drainage direction.
- Door threshold relationships.
- Primary discharge route.
- Emergency overflow route.
- Blocked-drain scenario.
- Drainage maintenance access.
- Discharge destination.
- Preliminary installation cost.

Use verified local rainfall intensity data when available.

Distinguish total storm volume from peak flow.

Do not use total gallons alone to size drainage equipment.

Display scenarios for multiple rainfall depths and durations.

Check whether gravity drainage is practical.

Where pumped drainage is necessary, identify power dependency,
maintenance and failure consequences.

Do not mark final drainage capacity verified without appropriate
design information.

============================================================
SECTION 37 — SITE AND PROPERTY MODEL
============================================================

Add comprehensive property configuration.

Support:

- Parcel dimensions.
- Irregular boundaries.
- Survey imports.
- Orientation.
- North arrow.
- Road frontage.
- Driveway.
- Easements.
- Setbacks.
- Building coverage.
- Maximum height.
- Existing structures.
- Existing utilities.
- Trees.
- Protected areas.
- Slopes.
- Elevation points.
- Flood information.
- Drainage direction.
- Soil conditions.
- Groundwater.
- Septic areas.
- Well locations.
- Utility connection points.
- Crane access.
- Truck access.
- Construction staging.

Allow users to draw the site or import supported survey data.

Generate feasible building envelopes.

Show which restrictions are user-entered, sourced, assumed or
unverified.

Avoid suggesting that a parcel is buildable without sufficient
information.

============================================================
SECTION 38 — DELIVERY AND CRANE PLANNING
============================================================

Evaluate practical container delivery and installation.

Support:

- Tilt-bed delivery.
- Flatbed.
- Side-loader.
- Crane placement.
- Forklift placement where suitable.
- Multiple delivery days.
- Container staging.
- Off-site fabrication.
- On-site fabrication.

Calculate:

- Distance.
- Delivery loads.
- Mobilizations.
- Standby.
- Setup duration.
- Access constraints.
- Staging space.
- Placement sequence.
- Site preparation.
- Equipment rental allowances.

Show preliminary delivery routes and crane setup areas.

Identify assumptions requiring review by the delivery or lifting
contractor.

Do not assume a single $1,325 crane visit can always place eight
containers.

Do not assume eight independent full-price delivery charges when
a supplier offers another arrangement.

============================================================
SECTION 39 — FOUNDATION INTELLIGENCE
============================================================

Support preliminary comparisons of:

- Concrete piers.
- Strip footings.
- Slab.
- Crawlspace.
- Stem walls.
- Helical piles.
- Elevated foundations.
- Engineered pile systems.
- Other documented foundation systems.

Consider:

- Soil.
- Bearing information.
- Flood requirements.
- Finished floor elevation.
- Container support locations.
- Structural modification locations.
- Shared support conditions.
- Plumbing access.
- Underground utilities.
- Drainage.
- Crawlspace maintenance.
- Corrosion exposure.
- Construction access.

Distinguish geometric support points from engineering-approved
foundation designs.

The existing example prices twenty concrete piers while multiple
containers have unresolved structural support requirements.

Do not represent the twenty-pier estimate as sufficient without
the necessary engineering information.

Show preliminary, provisional and engineered quantities separately.

============================================================
SECTION 40 — FOUNDATION AND PLUMBING COORDINATION
============================================================

Resolve the current disconnected drainage and foundation logic.

The reference plan includes a longest drain of approximately
63 feet and a proposed low point approximately 20¼ inches below
the container frame.

Create a shared elevation model including:

- Finished floor.
- Container floor steel.
- Foundation top.
- Existing grade.
- Proposed grade.
- Pipe elevations.
- Pipe diameter.
- Drain slope.
- Sewer inlet.
- Septic inlet.
- Utility crossings.
- Foundation obstacles.
- Required installation clearances.

Calculate actual pipe invert elevations.

Evaluate complete drain routes, including the exterior run.

Identify insufficient clearance before finalizing a candidate.

Evaluate alternative fixture positions, utility connection
locations and foundation elevations.

Never assume structural rails can be penetrated without review.

============================================================
SECTION 41 — PLUMBING SYSTEM OVERHAUL
============================================================

Generate coordinated preliminary plumbing systems.

Include:

- Cold water.
- Hot water.
- Drainage.
- Waste.
- Venting.
- Cleanouts.
- Shutoffs.
- Hose bibs.
- Water heater.
- Main supply.
- Sewer.
- Septic.
- Well.
- Water filtration.
- Optional recirculation.
- Optional rainwater reuse where permitted.

Optimize:

- Wet-wall grouping.
- Pipe lengths.
- Hot-water delivery time.
- Fixture grouping.
- Number of container crossings.
- Structural penetrations.
- Maintenance access.

Calculate actual distribution quantities, fittings and valves.

Generate preliminary plumbing riser diagrams.

Do not treat schematic fixture connections as a complete verified
plumbing design.

============================================================
SECTION 42 — ELECTRICAL SYSTEM OVERHAUL
============================================================

Coordinate electrical design with selected appliances and HVAC.

Resolve the current water heater fuel-selection inconsistency.

Require or explicitly assume:

- Water heater type.
- Range type.
- Dryer type.
- HVAC equipment.
- EV charging.
- Pool equipment.
- Workshop loads.
- Solar.
- Batteries.
- Generator.
- Other significant loads.

Generate:

- Preliminary load calculations.
- Panel schedules.
- Circuit schedules.
- Equipment connections.
- Branch circuit routes.
- Outlet placement.
- Lighting placement.
- Exterior electrical.
- Required protection screening.
- Grounding and bonding review items.
- Service entrance location.
- Electrical working-space checks.
- Future capacity.

Evaluate routes around structural members and pocket doors.

Identify shared penetrations and coordination requirements.

Do not automatically assume a particular service capacity is
adequate without the applicable calculation.

Ensure material quantities correspond to the actual routes.

============================================================
SECTION 43 — LOW-VOLTAGE AND SMART HOME OPTIONS
============================================================

Add optional low-voltage planning.

Support:

- Network rack.
- Structured Ethernet.
- Fiber.
- Wi-Fi access points.
- Cameras.
- Doorbells.
- Security sensors.
- Audio.
- Theater wiring.
- Television.
- Smart lighting.
- Environmental monitoring.
- Water leak detection.
- Energy monitoring.
- UPS.
- Optional access control.

Account for steel walls affecting wireless propagation.

Allow wired backhaul planning.

Calculate cable routes and lengths.

Include equipment space, ventilation and power requirements.

Price separately as optional upgrades.

============================================================
SECTION 44 — HVAC SYSTEM OPTIMIZATION
============================================================

The reference design uses two outdoor mini-split units and seven
indoor units.

Five rooms lack direct conditioning.

Do not automatically assign one indoor unit to each room.

Compare:

- Single-zone mini-splits.
- Multi-zone mini-splits.
- Ducted mini-splits.
- Central heat pumps.
- Multiple compact ducted systems.
- Hybrid systems.
- Dedicated dehumidification.
- Mechanical ventilation systems.

Evaluate:

- Room-by-room heating and cooling loads.
- Equipment capacity.
- Part-load performance.
- Sensible load.
- Latent load.
- Door-closed operation.
- Air transfer.
- Return-air paths.
- Duct routing.
- Line set routing.
- Condensate drainage.
- Maintenance clearance.
- Equipment noise.
- Outdoor unit placement.
- Electrical requirements.
- Installation cost.
- Operating cost.

A room without its own indoor unit is not automatically a design
failure if a documented conditioning and air-transfer strategy
serves it adequately.

Likewise, an open doorway must not automatically be treated as
adequate conditioning.

============================================================
SECTION 45 — HUMIDITY AND VENTILATION
============================================================

Give humid climates specific consideration.

Evaluate:

- Indoor moisture generation.
- Outdoor humidity.
- Infiltration.
- Bath exhaust.
- Range exhaust.
- Dryer exhaust.
- Fresh air.
- Pressure relationships.
- Dehumidification.
- Condensate disposal.
- Closed closets.
- Laundry moisture.
- Mechanical room conditions.
- Unconditioned cavities.
- Steel surface condensation.

Support optional energy recovery ventilation and other suitable
ventilation systems.

Show rooms with unresolved moisture-control strategies.

Calculate preliminary ventilation needs using verified applicable
information.

Do not claim that cooling capacity alone establishes adequate
humidity control.

============================================================
SECTION 46 — BUILDING ENVELOPE AND INSULATION
============================================================

Require a complete building-envelope model.

Include:

- Exterior container walls.
- Courtyard-facing walls.
- Exposed floor.
- Underside.
- Roof.
- Ceiling.
- Container junctions.
- Corner posts.
- Structural rails.
- Window returns.
- Door returns.
- Penetrations.
- Foundation interfaces.

Support:

- Exterior continuous insulation.
- Interior insulation.
- Hybrid insulation.
- Compatible spray foam assemblies.
- Rigid insulation.
- Mineral wool.
- Other supported materials.

Calculate:

- Material thickness.
- Effective assembly thermal performance.
- Thermal bridging assumptions.
- Finished interior dimensions.
- Air barrier continuity.
- Water control.
- Vapor control.
- Condensation risk.
- Fastening dependencies.
- Required protective finishes.
- Installed quantities.
- Cost.

The current reference design leaves the exposed floor uninsulated.

Correct this during generation or explicitly identify an alternative
complete thermal boundary.

A candidate cannot be described as energy optimized while major
thermal boundary surfaces remain unaccounted for.

============================================================
SECTION 47 — FASTENING AND ASSEMBLY VALIDATION
============================================================

Investigate the current insulation schedule where interior service
cavities fastened into container steel are marked FAILED.

Determine the precise cause of each failure.

Do not indiscriminately declare every steel attachment invalid.

Differentiate:

- Structural attachment.
- Thermal bridging.
- Corrosion.
- Water penetration.
- Air barrier penetration.
- Incompatible materials.
- Inadequate backing.
- Unknown fastener length.
- Missing manufacturer information.
- Unsupported assembly.

Support documented attachment systems and manufacturer details.

Show missing information separately from confirmed failures.

Coordinate attachment locations with mechanical, electrical and
plumbing systems.

============================================================
SECTION 48 — WATERPROOFING AND CORROSION
============================================================

Add a dedicated waterproofing and corrosion model.

Include:

- Cut edges.
- Welded areas.
- Exterior steel.
- Container undersides.
- Container-to-container joints.
- Roof joints.
- Foundation interfaces.
- Window openings.
- Door openings.
- Courtyard thresholds.
- Penetrations.
- Dissimilar metals.
- Concealed cavities.
- Coastal exposure.
- Drainage paths.

Generate a schedule of:

- Preparation.
- Coating systems.
- Flashing.
- Sealants.
- Waterproofing membranes.
- Inspection.
- Maintenance.
- Replacement intervals.

Calculate material and labor costs.

Avoid sealed cavities that trap moisture without a documented
assembly strategy.

============================================================
SECTION 49 — ENERGY PERFORMANCE ENGINE
============================================================

Do not label a design energy efficient solely because of a
heuristic score.

Develop a documented preliminary building energy model.

Use:

- Geographic location.
- Weather data.
- Orientation.
- Solar exposure.
- Window specification.
- Shading.
- Roof properties.
- Wall assemblies.
- Floor assemblies.
- Thermal bridges.
- Air leakage assumptions.
- Occupancy.
- Internal gains.
- Equipment schedules.
- HVAC performance.
- Ventilation.
- Dehumidification.
- Utility rates.

Calculate where supported:

- Annual heating.
- Annual cooling.
- Annual dehumidification.
- Water heating.
- Lighting.
- Appliances.
- Estimated total kWh.
- Estimated annual utility cost.
- Peak electrical demand.
- Energy use intensity.

Provide different levels:

- Basic comparative screening.
- Detailed preliminary simulation.
- Export or integration with appropriate recognized software
  when available.

Clearly identify the calculation method and limitations.

Use a configurable electricity rate.

Include $0.14 per kWh as a selectable example profile for the
reference project, with no assumption that it applies universally.

Do not claim professional energy-code compliance without the
necessary verified calculations and documentation.

============================================================
SECTION 50 — BUILDING SHAPE AND COMPACTNESS
============================================================

Calculate exterior perimeter, envelope area and compactness.

The reference floor plan has approximately:

- 224 feet of exterior perimeter.
- 96 feet of courtyard perimeter.
- 320 feet of total exposed wall perimeter.

A square building with approximately 2,559 square feet of
footprint would have approximately 202 feet of perimeter.

The courtyard configuration therefore has approximately 58%
more exposed perimeter.

Evaluate the effect on:

- Insulation.
- Exterior finishing.
- Solar exposure.
- Air leakage potential.
- Maintenance.
- Wall construction.
- Window placement.
- Energy use.

Also credit documented courtyard benefits such as shading,
daylighting, privacy and outdoor living.

Do not assume compactness is the only determinant of efficiency.

============================================================
SECTION 51 — SOLAR ORIENTATION AND PASSIVE DESIGN
============================================================

Support location-aware solar design.

Evaluate:

- Building rotation.
- Window orientation.
- Morning and afternoon solar exposure.
- Courtyard shading.
- Roof overhangs.
- Exterior shading.
- Trees.
- Natural lighting.
- Seasonal solar conditions.
- Cross ventilation where appropriate.
- Prevailing wind considerations.

Allow the generator to rotate and mirror designs within the
available property envelope.

Show energy and construction cost differences.

Provide sun and shadow visualization for selectable times and
seasons when supported.

============================================================
SECTION 52 — SOLAR, BATTERY AND BACKUP POWER
============================================================

Add optional preliminary planning for:

- Rooftop solar.
- Ground-mounted solar.
- Solar canopy.
- Batteries.
- Backup generator.
- Critical loads.
- EV charging.
- Grid-connected systems.
- Limited off-grid scenarios.

Calculate:

- Available area.
- Shading.
- Estimated generation.
- Equipment assumptions.
- Installation costs.
- Annual savings.
- Replacement costs.
- Simple payback.
- Lifecycle economics.

Use documented utility assumptions.

Distinguish energy production from reliable backup duration.

Flag structural, electrical, fire safety and utility approvals.

============================================================
SECTION 53 — MAINTENANCE AND LIFECYCLE COSTS
============================================================

Add a lifecycle cost calculator.

Model:

- Energy.
- Water.
- Exterior coatings.
- Corrosion inspections.
- Sealants.
- Roofing.
- HVAC maintenance.
- HVAC replacement.
- Water heater replacement.
- Appliance replacement.
- Filter replacement.
- Drain cleaning.
- Waterproofing.
- Painting.
- Flooring.
- Pest prevention.
- Other configurable items.

Support configurable:

- Analysis period.
- Inflation.
- Discount rate.
- Utility escalation.
- Component service life.
- Maintenance frequency.
- Replacement costs.

Show:

- Initial construction cost.
- Annual operating cost.
- Annual maintenance reserve.
- Five-year total.
- Ten-year total.
- Twenty-year total.
- Thirty-year total.
- Net present cost where appropriate.

Do not award the lowest-upkeep designation to a design without
a documented comparison.

============================================================
SECTION 54 — ACOUSTIC DESIGN
============================================================

Container steel can transmit vibration between spaces.

Add preliminary acoustic planning.

Evaluate:

- Theater adjacency.
- Bedrooms.
- Shared walls.
- Plumbing noise.
- Laundry.
- HVAC equipment.
- Rain noise.
- Exterior mechanical equipment.
- Structural vibration paths.
- Door locations.

Suggest suitable assembly alternatives and room arrangements.

Support:

- Acoustic insulation.
- Decoupled assemblies.
- Resilient mounting systems.
- Appropriate door assemblies.
- Equipment isolation.

Differentiate tested assembly ratings from conceptual
recommendations.

Include costs and lost interior space.

============================================================
SECTION 55 — FIRE AND LIFE SAFETY SCREENING
============================================================

Improve screening of applicable requirements for:

- Emergency escape openings.
- Exit doors.
- Travel paths.
- Bedroom access.
- Smoke alarms.
- Carbon monoxide alarms.
- Safety glazing.
- Stairways.
- Guards.
- Handrails.
- Garage separation.
- Mechanical spaces.
- Fuel-burning equipment.
- Foam insulation protection.
- Concealed spaces.
- Fire separation distances.
- Attached structures.

Use verified applicable requirements.

Do not rely on nominal product dimensions for clear opening
calculations.

Show exactly which information is missing.

Maintain professional review requirements.

============================================================
SECTION 56 — BUILDING CODE ENGINE
============================================================

The reference document reports:

- 29 rules examined.
- 22 unverified.
- Seven not applicable.
- No verified applicable passes.
- Two potential deficiencies.

Improve the code engine substantially.

Support:

- Country.
- State.
- County.
- Municipality.
- Building type.
- Occupancy.
- Code edition.
- Effective date.
- Permit application date.
- Local amendments.
- Product approvals.
- Applicable referenced standards.

Every rule should contain:

- Rule identifier.
- Jurisdiction.
- Edition.
- Section.
- Official source.
- Effective date.
- Verification status.
- Applicability conditions.
- Required inputs.
- Calculation method.
- Result.
- Explanation.
- Related drawing objects.
- Correction suggestions.
- Review history.

Results must distinguish:

- Verified pass.
- Verified failure.
- Potential issue.
- Missing information.
- Not applicable.
- Outdated rule.
- Unverified source.
- Professional determination required.

Do not silently apply older edition requirements as current.

Verify the actual effective Florida code edition and applicable
amendments for each project date through authoritative sources.

Do not assume the reference PDF has correctly selected its edition.

Do not scrape or reproduce restricted code content without
appropriate rights.

Use authorized sources, links and permissible summaries.

============================================================
SECTION 57 — FLORIDA-SPECIFIC DESIGN PROFILE
============================================================

Improve Florida design screening.

Include location-dependent review of:

- Wind exposure.
- Wind design information.
- Windborne debris region.
- Applicable high-velocity hurricane zone requirements.
- Flood zone.
- Flood elevations.
- Local freeboard requirements.
- Coastal corrosion.
- Roof attachment.
- Product approvals.
- Impact protection.
- Water intrusion.
- Humidity.
- Termites.
- Ground moisture.
- Energy requirements.
- Site drainage.
- Local amendments.
- Utility requirements.

Separate Jacksonville and Duval County assumptions from other
Florida jurisdictions.

Never infer site-specific design values solely from the state.

Provide links to relevant official sources where available.

============================================================
SECTION 58 — PROFESSIONAL ENGINEERING WORKFLOW
============================================================

Create a dedicated engineering review workspace.

Group outstanding items by:

- Structural.
- Foundation.
- Civil.
- Drainage.
- Electrical.
- Plumbing.
- Mechanical.
- Energy.
- Architectural.
- Product approvals.

Allow uploading or referencing:

- Engineering calculations.
- Foundation details.
- Structural member schedules.
- Connection details.
- Product specifications.
- Approved equipment.
- Survey information.
- Geotechnical information.
- Professional reports.

Allow engineers or designers to replace provisional quantities
with documented designs.

Track document revision, responsible party, date and applicable
design version.

Invalidate affected determinations when the relevant geometry
changes.

Do not allow an uploaded document alone to automatically certify
the entire project.

============================================================
SECTION 59 — UNIFIED 3D COORDINATION AND CLASH DETECTION
============================================================

Create a consistent 3D spatial model for:

- Container steel.
- Structural reinforcement.
- Foundation.
- Floors.
- Walls.
- Ceilings.
- Roof.
- Insulation.
- Doors.
- Windows.
- Furniture.
- Cabinets.
- Plumbing.
- Electrical.
- HVAC.
- Equipment.

Check:

- Physical collisions.
- Required clearances.
- Structural crossings.
- Maintenance access.
- Pipe slopes.
- Penetration locations.
- Pocket door cavities.
- Equipment installation paths.

Differentiate:

- Confirmed collision.
- Required penetration.
- Unverified route.
- Missing geometry.
- Service clearance issue.
- Professional review.

Where safe and practical, automatically reroute schematic
services around obstacles.

Do not route through structural members without documented
approval.

============================================================
SECTION 60 — PENETRATION SCHEDULE
============================================================

Generate a coordinated penetration schedule.

Include:

- Unique penetration ID.
- System.
- Source.
- Destination.
- Container.
- Wall, floor or roof.
- Position.
- Elevation.
- Required opening dimensions.
- Sleeve.
- Waterproofing.
- Air sealing.
- Fire protection where applicable.
- Corrosion protection.
- Proximity to structural members.
- Review status.

Detect incompatible shared penetrations.

Combine compatible routes where appropriate.

Update the structural, electrical, plumbing, HVAC and waterproofing
drawings from the same schedule.

============================================================
SECTION 61 — CONSTRUCTION SEQUENCING
============================================================

Create a dependency-based construction schedule.

Include:

- Survey.
- Design.
- Engineering.
- Permitting.
- Procurement.
- Site preparation.
- Foundation.
- Container inspection.
- Shop fabrication.
- Delivery.
- Placement.
- Connections.
- Weatherproofing.
- Roofing.
- Utilities.
- Mechanical rough-in.
- Electrical rough-in.
- Plumbing rough-in.
- Inspections.
- Insulation.
- Interior finishing.
- Fixtures.
- Testing.
- Commissioning.
- Final inspections.

Calculate:

- Labor hours.
- Crew requirements.
- Estimated durations.
- Critical path.
- Lead times.
- Material requirements.
- Phase payments.
- Potential delays.

Identify tasks blocked by unresolved engineering or inspection
requirements.

Support owner-builder and contractor schedules.

============================================================
SECTION 62 — PROJECT DASHBOARD
============================================================

Create a professional project dashboard.

Show:

- Project name.
- Location.
- Current revision.
- Design status.
- Budget.
- Priced subtotal.
- Projected total.
- Missing pricing.
- Budget variance.
- Finished floor area.
- Conditioned floor area.
- Bedrooms and bathrooms.
- Container count.
- Structural modifications.
- Steel retained.
- Energy estimate.
- Annual operating cost.
- Maintenance reserve.
- Construction duration.
- Open issues.
- Professional review status.
- Latest changes.

Use clear visual progress indicators.

Make every metric clickable and traceable.

Avoid excessive warning banners.

Prioritize the issues that materially affect safety, cost,
feasibility or usability.

============================================================
SECTION 63 — DESIGN COMPARISON DASHBOARD
============================================================

Provide side-by-side comparisons of all five generated designs.

Include:

- Floor plan thumbnail.
- 3D preview.
- Gross area.
- Finished area.
- Conditioned area.
- Usable area.
- Circulation percentage.
- Number of containers.
- Steel removal percentage.
- Maximum structural opening.
- Foundation complexity.
- Roof system.
- Exterior perimeter.
- Material cost.
- Labor cost.
- Total estimated cost.
- Required unpriced work.
- Construction duration.
- Annual energy.
- Annual maintenance.
- Lifecycle cost.
- Engineering dependencies.
- Design conflicts.
- Budget compliance.

Explain why each design received its ranking.

Allow users to change priorities and rerank the same candidates.

Do not rank a design as cheaper because required work is missing
from the estimate.

============================================================
SECTION 64 — INTERACTIVE COST EXPLORER
============================================================

Allow users to click any room, wall, container, fixture or system
and inspect its cost.

Show:

- Material quantities.
- Labor.
- Equipment.
- Contributing estimate items.
- Pricing sources.
- Assumptions.
- Alternatives.
- Potential savings.
- Confidence.

Add:

- Cost heatmap.
- Cost by room.
- Cost by container.
- Cost by trade.
- Cost by system.
- Cost by phase.
- Top cost drivers.
- Unpriced work.
- Pricing conflicts.

Allow live what-if changes.

Examples:

- Change one-trip containers to used.
- Change roof system.
- Replace six pocket doors with hinged doors where feasible.
- Change cabinetry grade.
- Change flooring.
- Change labor model.
- Reduce a structural opening.
- Change electricity rate.
- Remove an optional upgrade.

Immediately display resulting cost and design effects after
recalculation.

============================================================
SECTION 65 — BID AND QUOTE MANAGEMENT
============================================================

Add contractor and supplier quote management.

Support:

- Multiple quotes by scope.
- Quote validity dates.
- Product and specification matching.
- Delivery.
- Taxes.
- Labor.
- Equipment.
- Exclusions.
- Warranty.
- Payment terms.
- Lead time.
- Attachments.
- Notes.

Compare equivalent scope.

Highlight missing items in lower bids.

Allow selected quotes to replace the matching provisional costs.

Prevent duplicate additions.

Generate contractor request-for-quote packages using the measured
quantities and applicable drawings.

Do not transmit quotes externally without explicit user action.

============================================================
SECTION 66 — ACTUAL VERSUS ESTIMATED COSTS
============================================================

Allow users to record:

- Purchase orders.
- Invoices.
- Receipts.
- Deposits.
- Payments.
- Change orders.
- Actual material quantities.
- Actual labor hours.
- Actual completion dates.

Compare:

- Original estimate.
- Revised estimate.
- Committed costs.
- Paid costs.
- Remaining budget.
- Forecast at completion.

Allow users to optionally update their private pricing library
using verified project costs.

Do not automatically pool private user costs into public pricing.

============================================================
SECTION 67 — PROFESSIONAL 2D DRAWINGS
============================================================

Improve drawing quality and readability.

Provide:

- Dimensioned site plan.
- Architectural floor plans.
- Furniture plans.
- Container placement plans.
- Container identification.
- Existing steel plans.
- Steel removal plans.
- Foundation plans.
- Roof plans.
- Exterior elevations.
- Building sections.
- Wall sections.
- Interior elevations.
- Enlarged kitchens.
- Enlarged bathrooms.
- Electrical plans.
- Lighting plans.
- Plumbing plans.
- HVAC plans.
- Insulation plans.
- Waterproofing plans.
- Penetration plans.
- Schedules.

Use consistent drawing conventions.

Avoid:

- Overlapping labels.
- Tiny unreadable dimensions.
- Duplicate dimensions.
- Text crossing walls.
- Symbols obscuring fixtures.
- Unnecessary white space.
- Inconsistent scale.
- Unclear room boundaries.
- Irrelevant dimensions.

Provide adjustable drawing scales and suitable sheet sizes.

Verify print scale after PDF generation.

============================================================
SECTION 68 — 3D VISUALIZATION
============================================================

Improve the existing 3D viewer and walkthrough.

Ensure the 3D model reflects actual project geometry.

Support:

- Exterior view.
- Interior view.
- Walkthrough.
- Exploded view.
- Roof on and off.
- Ceiling on and off.
- Container steel view.
- Structural modifications.
- Foundation.
- Plumbing.
- Electrical.
- HVAC.
- Insulation.
- Waterproofing.
- Cost heatmap.
- Clearance visualization.
- Sun and shadow.
- Section cuts.

Add realistic material representation where practical.

Show actual wall thicknesses, openings, door swings, ceilings,
equipment and furniture.

Do not conceal unresolved geometry with decorative rendering.

Provide saved viewpoints and high-resolution image export.

============================================================
SECTION 69 — PDF REPORT REDESIGN
============================================================

Reorganize the current approximately 90-page report.

Create selectable export packages:

1. Homeowner summary.
2. Design comparison.
3. Budget and cost estimate.
4. Contractor bidding package.
5. Architectural package.
6. Structural review package.
7. Electrical package.
8. Plumbing package.
9. HVAC package.
10. Material purchasing package.
11. Engineering coordination package.
12. Complete preliminary plan set.

The homeowner summary should begin with:

- Attractive cover.
- Project rendering.
- Key specifications.
- Dimensioned floor plan.
- Budget summary.
- Design highlights.
- Major unresolved issues.
- Recommended improvements.
- Operating costs.
- Next steps.

Do not force users to read pages of warnings before seeing the
actual design.

Retain appropriate preliminary status and material safety warnings.

Add:

- Clickable table of contents.
- PDF bookmarks.
- Sheet references.
- Revision history.
- Consistent page numbering.
- Consistent typography.
- Clear legends.
- Repeated table headers.
- Sensible page breaks.
- Drawing index.
- Issue index.
- Pricing date.
- Project version.
- Model revision.

Support US Letter, Tabloid and appropriate architectural sheet
sizes, with relevant metric equivalents where supported.

============================================================
SECTION 70 — REPORT CONSISTENCY AND TERMINOLOGY
============================================================

Fix inconsistencies across generated documents.

Investigate the reference plan's small differences between:

- Gross container footprint.
- Roof footprint.
- Finished floor totals.
- Room totals.
- Per-container area allocations.
- Gutter quantities.
- Material quantities.
- Estimate quantities.
- Rounded and exact cost totals.

Create a canonical measurement service.

All reports and screens must consume the same authoritative
measurements.

Where different quantities are legitimate, explain the difference.

Examples:

- Gross projected footprint.
- Actual sloped roof area.
- Purchased roof material.
- Finished room area.
- Net conditioned area.
- Wall allocations.
- Foundation footprint.

Display three bedrooms and 2.5 bathrooms appropriately rather
than simply reporting three bathrooms without distinction.

Use professional, concise terminology.

Fix awkward generated wording and grammar.

Remove repeated explanations from every individual issue when
a grouped explanation is sufficient.

============================================================
SECTION 71 — DESIGN STATUS AND READINESS
============================================================

Create explicit readiness categories.

Examples:

- Concept.
- Preliminary design.
- Geometry coordinated.
- Preliminary systems coordinated.
- Ready for professional review.
- Engineering information incorporated.
- Pricing substantially complete.
- Submitted for permitting.
- Permit approval recorded.
- Construction documentation issued.

Each status must have defined requirements.

Keep design completeness, pricing completeness, engineering
review and permit approval as separate dimensions.

Do not allow a high completion percentage to hide a major
unresolved issue.

Do not automatically claim a project is approved, engineered,
safe to construct or permit-ready.

============================================================
SECTION 72 — ISSUE MANAGEMENT AND AUTO-FIX CENTER
============================================================

Create a centralized issue-management interface.

Each issue must have:

- Unique ID.
- Category.
- Severity.
- Relevant design objects.
- Location.
- Description.
- Reason.
- Required information.
- Suggested correction.
- Estimated cost impact.
- Whether automatic correction is available.
- Whether professional input is required.
- Status.
- Resolution history.

Allow filtering by:

- Architecture.
- Structural.
- Foundation.
- Electrical.
- Plumbing.
- HVAC.
- Energy.
- Waterproofing.
- Cost.
- Code.
- Documentation.

Clicking an issue should highlight the applicable object in
2D and 3D.

Provide batch correction and revalidation.

Group repeated issues while preserving individual object links.

============================================================
SECTION 73 — VERSIONING AND ALTERNATIVE DESIGNS
============================================================

Implement reliable project versioning.

Support:

- Named revisions.
- Automatic snapshots.
- Design branches.
- Duplicate project.
- Restore revision.
- Compare revisions.
- Cost differences.
- Material differences.
- Geometry differences.
- Issue differences.
- Pricing database version.

Preserve the original design before automatic optimization.

Allow users to compare:

- Original.
- Corrected.
- Lowest-cost.
- Least-steel.
- Lowest-energy.
- Custom alternative.

Pin estimates to a design revision and pricing snapshot.

Refreshing prices must not silently rewrite historical reports.

============================================================
SECTION 74 — EXPORT AND INTEROPERABILITY
============================================================

Improve supported data exports.

Where practical support:

- PDF.
- CSV.
- Excel.
- JSON.
- SVG.
- DXF.
- IFC.
- OBJ.
- glTF or GLB.
- Material takeoff files.
- Contractor quote templates.
- Energy analysis inputs.
- Structured project archives.

Use consistent units, IDs and coordinate systems.

Include export version information.

Validate exported geometry and schedules.

Do not claim IFC, CAD or energy software compatibility unless
the generated files have actually been validated.

============================================================
SECTION 75 — USER EXPERIENCE AND GUIDED WORKFLOWS
============================================================

Simplify the application workflow.

Recommended navigation:

- Dashboard.
- Projects.
- New Design Wizard.
- Site.
- Design.
- 2D Plans.
- 3D Walkthrough.
- Systems.
- Engineering.
- Checks.
- Optimize.
- Estimate.
- Materials.
- Quotes.
- Schedule.
- Reports.
- Settings.

Preserve existing functionality.

Avoid unnecessary navigation depth.

Add:

- Context-sensitive help.
- Tooltips.
- Search.
- Guided setup.
- Undo and redo.
- Autosave.
- Keyboard shortcuts.
- Mobile-friendly layouts.
- Tablet support.
- Responsive panels.
- Clear loading states.
- Meaningful progress indicators.
- Cancellation for long-running jobs.
- Explanation of calculations.

Do not show fake progress percentages.

Use real processing stages or indeterminate progress when needed.

============================================================
SECTION 76 — SINGLE SOURCE OF TRUTH
============================================================

Create or strengthen a shared project data model.

The following must operate from the same design state:

- Editor.
- Generator.
- Optimizer.
- 3D renderer.
- Material takeoff.
- Cost estimate.
- Structural screening.
- Foundation.
- Electrical.
- Plumbing.
- HVAC.
- Energy.
- PDF reports.

Use stable object identifiers.

Track dependencies.

When a wall changes, invalidate and recalculate affected:

- Room geometry.
- Openings.
- Insulation.
- Steel modification.
- Materials.
- Utilities.
- Costs.
- Energy results.
- Drawings.
- Engineering review status.

Eliminate disconnected caches and stale reports.

============================================================
SECTION 77 — PERFORMANCE AND RELIABILITY
============================================================

Large projects and multi-candidate generation must remain usable.

Implement appropriate:

- Background processing.
- Worker threads or equivalent.
- Incremental calculations.
- Dependency invalidation.
- Geometry caching.
- Spatial indexing.
- Batched rendering.
- Cancellation.
- Recovery from failed jobs.
- Memory management.
- Progress reporting.
- Reproducible generation logs.

Measure performance before and after changes.

Test multiple project sizes.

Ensure abandoned design generation does not corrupt saved work.

Do not block the entire user interface during expensive
calculations.

============================================================
SECTION 78 — SECURITY AND DATA PROTECTION
============================================================

Preserve security throughout implementation.

Review:

- Project access controls.
- User separation.
- Authorization.
- File uploads.
- File imports.
- Supplier integrations.
- Quote attachments.
- PDF generation.
- External data retrieval.
- API credentials.
- Database migrations.
- Application logging.
- Backup and recovery.

Validate imported pricing and geometry data.

Use safe parsing and appropriate file size limits.

Prevent spreadsheet formula execution through exported
user-controlled fields.

Do not expose private project data or supplier quotes.

Keep secrets outside source control.

Preserve existing user data during upgrades.

============================================================
SECTION 79 — AUTOMATED TESTING
============================================================

Implement comprehensive automated tests using the existing
testing framework where possible.

Include:

- Unit tests.
- Integration tests.
- Geometry tests.
- Cost calculation tests.
- Pricing overlap tests.
- Material takeoff tests.
- Labor calculation tests.
- Roof calculation tests.
- Drainage volume tests.
- Area reconciliation tests.
- Room connectivity tests.
- Furniture collision tests.
- Door swing tests.
- Pocket door tests.
- Utility routing tests.
- HVAC coverage tests.
- Envelope completeness tests.
- Energy calculation tests.
- Code rule applicability tests.
- PDF extraction tests.
- PDF visual regression tests.
- Import/export round trips.
- Project migration tests.
- Browser workflow tests.
- Performance tests.

Add randomized and boundary-condition tests where appropriate.

Test imperial and metric units.

Test missing prices, zero prices, user-owned materials, incomplete
engineering information and conflicting quotes.

Validate behavior when external pricing services are unavailable.

Do not weaken existing tests simply to make a build pass.

============================================================
SECTION 80 — REQUIRED COST REGRESSION TESTS
============================================================

Implement explicit tests for the following:

1. Eight containers at $5,000 each equals $40,000.

2. Eight containers at $2,500 each equals $20,000 before
   inspection, repair and delivery.

3. Six pocket doors at $1,525 each equals $9,150.

4. Six hinged doors at $595 each equals $3,570.

5. Replacing all six pocket doors with these hinged doors,
   where geometrically feasible, produces a direct line-item
   difference of $5,580 before related changes.

6. Four wall-removal allowances at $14,000 each equals $56,000.

7. Three wall-removal allowances at $5,500 each equals $16,500.

8. Total shared wall-removal allowances equal $72,500.

9. Steel cutting and framing reference subtotal equals $94,010.

10. Detailed interior finish pricing disables the overlapping
    blanket interior finish allowance.

11. One inch of rain over approximately 575.8 square feet
    produces approximately 359 US gallons.

12. A 1:12 slope alone cannot explain a 19.2% roof-area increase.

13. Roof geometry, roofing takeoff and estimate quantities
    reconcile.

14. Installed prices do not receive duplicate installation labor.

15. Purchased quantities do not receive duplicate waste.

16. User-entered delivery-inclusive container prices do not
    receive another delivery charge.

17. Contractor overhead and profit are not applied twice.

18. Missing required prices remain visibly missing.

19. A half bathroom is priced according to its actual scope.

20. Pricing changes invalidate cost-dependent rankings.

21. Historical estimate snapshots remain unchanged.

22. Repeated regeneration produces the same results with the
    same inputs, data snapshot and seed.

============================================================
SECTION 81 — REFERENCE DESIGN ACCEPTANCE TEST
============================================================

Regenerate the Pinwheel Courtyard Home example using the
improved engine.

Produce these comparisons:

A. Original Build 107 baseline.

B. Same geometry with corrected and itemized pricing.

C. Same geometry with economical material selections.

D. Same geometry with retained container roof where feasible.

E. Owner-builder or partial DIY alternative.

F. Structurally optimized alternative.

G. Energy and maintenance optimized alternative.

H. Lowest realistic cost alternative preserving the required
   rooms.

I. Balanced recommended design.

J. Hybrid framed alternative for comparison if enabled.

For each report:

- Container count.
- Gross and finished area.
- Bedrooms and bathrooms.
- Steel removal.
- Largest opening.
- Steel modification cost.
- Container purchase cost.
- Roof cost.
- Interior finishing cost.
- Foundation cost.
- Plumbing.
- Electrical.
- HVAC.
- Labor.
- Materials.
- Equipment.
- Required missing costs.
- Total estimated cost.
- Estimate confidence.
- Estimated annual operating cost.
- Outstanding engineering items.
- Design changes.

Explain every major difference.

Include a cost waterfall showing how the original $443,423.32
subtotal changes under each scenario.

Separate actual pricing corrections from scope reductions,
material substitutions, DIY labor and architectural redesign.

============================================================
SECTION 82 — ADDITIONAL SAMPLE PROJECTS
============================================================

Create and test representative projects including:

- Single 20-foot container studio.
- Single 40-foot container studio.
- Two-container one-bedroom.
- Two-container two-bedroom.
- Four-container family home.
- Six-container family home.
- Eight-container courtyard home.
- L-shaped home.
- U-shaped home.
- Stacked two-story home.
- Hybrid framed home.
- Small rural property.
- Narrow urban lot.
- Sloped lot.
- Flood-sensitive property.
- Low-budget owner-builder.
- High-efficiency Florida home.
- Accessible retirement home.
- Home with garage and workshop.

Use these projects to catch assumptions specific to the current
pinwheel example.

Do not hardcode the engine to produce correct results only for
the reference project.

============================================================
SECTION 83 — DOCUMENTATION AND GITHUB
============================================================

Update the repository documentation.

Include:

- Current build and version.
- Implemented features.
- Accurate screenshots.
- Design generation process.
- Pricing methodology.
- Pricing source limitations.
- Local pricing setup.
- DIY configuration.
- Material takeoff methodology.
- Structural screening limitations.
- Roof selection.
- Energy analysis methodology.
- Professional review requirements.
- Supported exports.
- Installation.
- Upgrade process.
- Testing instructions.
- Known limitations.
- Development roadmap.

Maintain a visible development checklist with progress indicators.

Distinguish:

- Implemented.
- Tested.
- Partially implemented.
- Awaiting external information.
- Planned.
- Blocked.

Do not advertise incomplete features as finished.

Preserve original attribution, copyright and open-source license
requirements.

============================================================
SECTION 84 — IMPLEMENTATION ORDER
============================================================

Proceed in the following sequence unless the existing architecture
requires a different dependency order.

PHASE 1
Audit, reference fixtures, data integrity and regression tests.

PHASE 2
Shared pricing model, quantity reconciliation and duplicate scope
prevention.

PHASE 3
Detailed interior finish, structural fabrication, roofing,
container and labor pricing.

PHASE 4
Regional pricing, user quotes, DIY modes and complete project
cost categories.

PHASE 5
Budget wizard, candidate generation, automatic correction and
value engineering.

PHASE 6
Structural preservation, architectural layout, furniture and
space efficiency.

PHASE 7
Site, foundations, delivery, roofing and drainage.

PHASE 8
Electrical, plumbing, HVAC, humidity and trade coordination.

PHASE 9
Envelope, insulation, energy, solar, acoustics and lifecycle
costs.

PHASE 10
Code screening, professional review and readiness workflows.

PHASE 11
Dashboard, comparison tools, cost explorer and user experience.

PHASE 12
2D drawings, 3D visualization, PDF reports and exports.

PHASE 13
Full testing, reference design regeneration, documentation and
release preparation.

Continue through all phases.

Do not stop after Phase 1 to ask whether to proceed.

Provide progress updates identifying completed work, current work,
remaining work and genuine blockers.

============================================================
SECTION 85 — FINAL ACCEPTANCE CRITERIA
============================================================

The implementation is complete only when:

- Existing projects load successfully.
- Existing important features continue to work.
- Pricing is traceable to quantities, rates and scope.
- Duplicate pricing is identified and resolved.
- Local pricing and user quotes are supported.
- DIY and owner-builder modes calculate correctly.
- Interior finishing uses actual takeoffs when available.
- Structural pricing distinguishes measured and provisional work.
- Roof systems are selectable.
- Retained container roofs are supported as an evaluated option.
- Roof quantities reconcile.
- Automatic corrections improve generated designs.
- Steel preservation is an optimization objective.
- The five recommended designs are meaningfully different.
- Budget constraints influence generation.
- Design comparisons use equivalent cost scope.
- Rooms are connected and practically usable.
- Mechanical systems are coordinated.
- Drainage and foundation assumptions are linked.
- Envelope completeness is validated.
- Energy claims have documented support.
- Unverified code requirements remain clearly identified.
- Cost totals reconcile throughout the application.
- PDF plans are readable and internally consistent.
- The reference design has been regenerated and compared.
- Automated tests pass.
- Browser workflows have been exercised.
- Documentation reflects actual implementation.

At completion provide:

1. Summary of changes.
2. Files and modules modified.
3. Completed checklist.
4. Remaining limitations.
5. Automated test results.
6. Browser test results.
7. Before-and-after reference design comparison.
8. Original versus revised cost breakdown.
9. Explanation of all major cost changes.
10. Updated example floor plans.
11. Updated PDF exports.
12. Updated screenshots.
13. Build and version number.
14. Commit identifiers.
15. Any genuine outstanding professional or external dependencies.

Do not claim tests were performed unless they were actually run.

Do not claim prices were researched unless sources were actually
retrieved and evaluated.

Do not hardcode lower construction costs simply to make the
application more attractive.

The objective is to make Contain3r genuinely useful for determining
whether a container home is affordable, how to make it more
affordable, what it will require to construct and which design
best meets the user's actual needs.

Begin implementation now.
```
