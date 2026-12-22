# Material Estimating (Quantity Takeoff) Design

Status: **First slice built (0.8.0-dev, 2026-12-14)**: §5 and §8 describe what exists. The legacy app has no takeoff engine. It multiplies item
counts by hardcoded, unsourced prices (see [docs/AUDIT-PHASE1.md §4](docs/AUDIT-PHASE1.md)).

## 1. Principles

1. **Quantities come from the design.** Each quantity is a pure function of the facts document (ARCHITECTURE §6) plus explicit, visible assumptions. When the design changes, affected lines recompute.
2. **Quantities and prices are separate.** The engine outputs *quantities only*. The pricing layer ([SUPPLIER-INTEGRATIONS.md](SUPPLIER-INTEGRATIONS.md)) attaches price observations. An unpriced line shows **"No price"**, never $0 and never a guessed number.
3. **Every line is explainable.** It shows the formula, the input values, waste factor, rounding rule, assumptions, and the assembly version.
4. **Every line has a confidence class:**

| Class | Meaning | Example |
|---|---|---|
| `measured` | Computed directly from modelled geometry | Drywall area of modelled walls |
| `derived` | Computed with a documented rule of thumb or ratio the user can edit | Drywall screws per sheet |
| `preliminary-engineering` | A placeholder size or count that a licensed engineer must confirm | Pier count, header size for a wall removal |
| `engineer-specified` | Entered from sealed engineering documents | Rebar schedule from the structural drawings |
| `allowance` | A user-entered lump sum or rate, labelled as an allowance | Finish allowance |

Totals report the split by class, so users can see how much of an estimate
rests on engineering placeholders.

5. **No embedded industry constants without a source.** Defaults such as waste %, coverage per unit or production rates ship as *editable defaults* tagged `source: "contain3r default — verify"`, or from a cited manufacturer data sheet. They never appear as hidden facts.

## 2. Pipeline

```
Design model ──► Facts (geometry pkg) ──► Assembly evaluation ──► Quantity lines
                                              ▲                        │
                             Assembly library (data/catalog)           ▼
                                                     Pricing layer (server) ──► Estimate / Budget
```

An **assembly** is a versioned recipe (JSON) bound to an element type, for
example `wall.interior.2x4-16oc-gyp-both-sides`:

```jsonc
{
  "id": "wall.interior.2x4.16oc.gyp2",
  "version": 3,
  "appliesTo": "wall",
  "inputs": ["length", "height", "openings[]"],
  "params": { "studSpacing_in": 16, "plates": 3, "drywallSides": 2, "sheet": "4x8" },
  "lines": [
    { "item": "stud.2x4.precut", "unit": "ea",
      "qty": "ceil(length*12/studSpacing_in)+1 + sum(openings, o => 2 + (o.width>4?2:0)) + corners*2",
      "waste": 0.10, "round": "ceil", "class": "derived" },
    { "item": "plate.2x4", "unit": "lf", "qty": "plates*length", "waste": 0.10, "class": "derived" },
    { "item": "gypsum.1/2.4x8", "unit": "sheet", "qty": "drywallSides*netArea/32", "waste": 0.12,
      "round": "ceil", "class": "measured" }
  ]
}
```

Expressions run in a sandboxed evaluator (a small arithmetic and aggregate
language with no `eval`). Each assembly ships golden test fixtures (TESTING.md).

### 2.1 Material matching and approval (as built, 2026-12-15)

Quantity lines become priced estimate lines only through an approved product:

1. **Categories.** `ITEM_CATEGORIES` (`packages/catalog/src/matching.ts`) maps each takeoff item
   to catalog categories, or states why it has none: labour (control joints, steel cutting),
   measurements used by other lines (roof area, container skin), items sized by the engineer
   (structure, steel members, stairs), layout-dependent items (cabinet layout), and doors and
   windows (chosen per opening in the Inspector). A test keeps every built-in assembly item
   covered. Records classed `preliminary-engineering` are never matched.
2. **Candidates.** `POST /api/matching` compares every supplier offer in those categories with
   `compareOffers`: purchase quantity from the offer's sell unit (coverage or content, minimums
   and increments), price chosen by the price-source priority, cheapest eligible first. The
   quantity sent is the takeoff quantity *after* waste, so no second waste is applied. Offers in
   other units (e.g. sheets for gallons) cannot be converted and are never priced or offered.
   Test data and real data are never mixed.
3. **Approval.** The recommendation (a preferred supplier first, otherwise the cheapest) is only
   a suggestion. The user approves a product, which is an undoable edit stored in the design
   (`Design.materials`). Choosing another product later records `substitutionOf`. An approved
   product that loses its offer, price or eligibility stays approved, and the problem is shown.
   Nothing is swapped silently.
4. **Totals.** Only approved, priced lines are summed, with the price sources used. Approved
   lines without a price are counted as "without a usable price", never as zero.
5. **Requirements.** `Design.materialRequirements` holds per item what the product must meet:
   ranges of catalog specification keys (with a unit of the key's dimension), exact values,
   certifications and the weakest accepted verification level (default user-entered). Matching
   passes them to `checkRequirement`; only "meets" is eligible. Missing, conflicting or weakly
   sourced data is "unknown" and never eligible. Approved products that fail are flagged.
6. **Delivered cost** (`deliveredCost`, `packages/catalog/src/delivered.ts`). Approved lines are
   grouped into one order per supplier; `orderTotal` adds the supplier's delivery terms (fee,
   free over a threshold, minimum-order warning; none for pickup) and the settings tax rate
   (on delivery too when the supplier taxes it). The browser computes it over all batches, so
   thresholds see the whole order. Missing terms, rate or prices leave the total open. The
   frozen estimate holds product lines only.

### 2.2 Frozen estimate and price checks (as built, 2026-12-15)

"Freeze estimate" stores the approved lines in `Design.frozenEstimate`: product, offer,
quantity, packs, pack and extended price, price source, observation id and date. A price check
re-matches every item in batches of 40 (progress, cancel). `compareWithFrozen`
(`packages/catalog/src/estimate-compare.ts`) classifies each line as unchanged, up, down,
product (another approved product or offer), quantity, now-missing, still-missing, now-priced,
new or removed. The total change counts only lines priced both times; missing lines are counted
separately and are never filled in from the frozen prices.

**Selected items (2026-12-16).** Ticking items and choosing *Check selected* re-matches only
those items and merges them into the last full check (`mergeMatching` in
`apps/web/src/matchingStore.ts`): their rows are replaced in place and marked "checked again",
the other rows keep their earlier prices, and the summary and delivered cost are recomputed from
the merged rows. A merge is allowed only while every other row's quantity and unit still equal
the takeoff (`mergeable`); otherwise the whole takeoff must be checked again. Approving,
removing an approval and editing a requirement re-check just that item the same way. The
snapshot keeps the time of the last full check (its oldest prices) and the time of the last
partial check separately.

**Provider syncs from the same control.** Administrators can tick *Sync their providers first*:
`POST /api/matching/sync` takes the suppliers that offer the selected items (approved, suggested
or other options) and queues the `supplier-sync` job of each enabled integration whose adapter
has an automatic sync (at most one pending job per integration; a pending one is reused).
Disabled integrations, adapters without a sync and suppliers without an integration are listed
with the reason. The browser polls `POST /api/matching/sync-status` for up to two minutes, then
checks the prices; a sync still running is reported as such and its prices appear in a later
check. Syncs obey the same terms, credentials and free-data-only rules as *Sync now*.

**Availability per line (2026-12-16).** Each product option carries the supplier's latest stock
report for its offer (`lineAvailability`, `packages/catalog/src/availability.ts`): the newest
`availability` of any of the offer's price observations, whatever the basis, except
allowances and reports dated in the future. The reported quantity is in the offer's sell unit
and is compared with the packs the line needs. Levels: *ok* (in stock, enough or no quantity
given), *attention* (limited, special order, or a report older than 7 days or carried by an
expired observation), *problem* (out of stock, or fewer packs than needed, with the shortfall)
and *unknown* (no report, or a reported "unknown"). The summary counts the levels of the
approved products, and a filter lists only the approved products with a problem or warning.
When an approved product is out of stock or short, the cheapest eligible priced option that is
reported in stock for the whole quantity is pointed at; it is approved only by the user.
Availability never changes a price, a total, a recommendation or an approval. Shopping lists
repeat the problem and attention reports per supplier; requests for quotation do not.

### 2.3 Reports from the estimate (as built, 2026-12-16)

Quantities → Reports builds every report from one snapshot: the takeoff of the current design
revision and the last product check (left out, with a note, if the design changed since).
`packages/reports` holds the format-neutral document and the DOCX, XLSX and CSV writers; the PDF
is drawn with jsPDF in `apps/web/src/reportPdf.ts`.

- **Bill of materials** (`bom.ts`): every takeoff item; grouping by trade, supplier or CSI
  division with subtotals; the total counts priced product lines only and says how many;
  unpriced lines stay as "No price" and are listed again under Missing prices; quantity gaps and
  engineering-dependent items have their own sections; lines that are not products to buy
  (measurements) show "n/a". Without prices it becomes a request-for-quotation list.
- **Shopping list per supplier** (`shopping.ts`): packs, SKU, model, what the packs cover, unit
  and extended price, the order total with delivery and tax (§2.1 step 6), website and
  branches, a link per line (QR code in the PDF) and Purchased / Received boxes.
- **Request for quotation per supplier**: the same lines with no price anywhere and blank
  columns for the supplier's price, availability and lead time.
- **Complete project report** (`project.ts`): cover, contents, project summary, design checks,
  cost summary, drawing sheets and the bill of materials parts above (the same `bomReport`
  sections, so both reports agree), then method and limitations. Areas and lengths arrive
  formatted from the editor (`apps/web/src/projectReport.ts`); the report computes nothing from
  geometry. Plan sheets are the vector sheets of the drawing set (`planSheet`), drawn to scale on
  their own paper size in the PDF and rasterised at 150 dpi for Word.

Reports are downloaded files. The app sends nothing to suppliers and orders nothing.

## 3. Container geometry inputs

External dimensions come from ISO 668. They are the *catalog source of truth*
and the user can edit them:

| Nominal | Length | Width | Height std / HC |
|---|---|---|---|
| 10' | 9'-9¾" (2,991 mm) | 8'-0" (2,438 mm) | 8'-6" (2,591 mm) / 9'-6" (2,896 mm) |
| 20' | 19'-10½" (6,058 mm) | 8'-0" | 8'-6" / 9'-6" |
| 40' | 40'-0" (12,192 mm) | 8'-0" | 8'-6" / 9'-6" |
| 45' | 45'-0" (13,716 mm) | 8'-0" | 9'-6" (HC typical) |

Interior dimensions, wall corrugation profile, floor construction and tare
weight **vary by manufacturer**. They are per-spec fields with a source (a
manufacturer CSC plate or data sheet). They have no universal constants.
Custom specs are fully user-defined.

**Fix carried from the audit:** the legacy tool models a 20' container as
20.0 ft long. That is 1.5" too long, so 10 containers placed end to end
accumulate 15" of error.

## 4. Formulas by category

Notation: `L` length, `H` height, `A` area, `P` perimeter, `n` count; `⌈⌉` is
ceiling; `w` is the waste factor (an editable default). `EN` marks values that
**depend on engineering**: the engine can produce a `preliminary-engineering`
placeholder only, which must be replaced by `engineer-specified` values before
the estimate is treated as a bid basis.

### 4.1 Containers
- Count by spec × grade (new/one-trip, cargo-worthy, wind-and-watertight) × condition. Comes straight from the model.
- Gross footprint `Σ L·W`; **net interior area** from space detection (after removed walls, insulation and finishes). The two are always reported separately.
- Tare weight `Σ tare` (from the spec) is an input to crane selection and the foundation (`EN`).

### 4.2 Openings and steel reinforcement (`EN`)
- Corrugated panel removed: `A_cut = Σ (w·h)` per opening. Feeds labour and scrap metal.
- Framing per opening: `L_frame = 2h + 2w` lf of steel section (tube or channel). **Section size `EN`.**
- Wall removal between adjacent containers (from the adjacency graph): removed length `L_r` per shared face; header or beam `L_r + 2·bearing`; posts at each end, `2 × H_clear`. **Beam, post, connection and weld sizes `EN`.** Each removal adds the checklist item "engineer reinforcement detail".
- Cut perimeter `Σ P_cut`, used for labour and consumables (cutting discs, weld wire) through editable ratios (`derived`).

### 4.3 Structural connections (`EN` for type and capacity)
- Horizontal (side-by-side): coincident corner-casting pairs from adjacency → `n_h` connectors (clamp, weld plate or bolted plate, depending on the chosen detail).
- Vertical (stacked): bearing corner pairs from the support graph → `n_v` (twistlock, bridge clamp or weld plate).
- Foundation anchors: corner castings bearing on foundation → `n_a` embed plates or anchors.
- Unsupported castings and cantilevers raise an `EN` issue. They are never priced silently.

### 4.4 Foundations and concrete (`EN`)
- Pier layout default: one pier at each foundation-bearing corner casting, plus intermediate piers per a *user-set* span rule (placeholder). Count `n_p`. **`EN`, soil-dependent.**
- Pier concrete: `V = n_p · (b·b·d)` (square) or `n_p · π r² d` (round), in yd³ = ft³ / 27, then `× (1+w)`.
- Slab: `V = A_slab · t + thickened edge P · b_e · d_e`.
- Strip footing: `V = P_footing · b · d`.
- Rebar: lf by layout spacing → weight by bar size table (data with source); **sizes and spacing `EN`.**
- Flood zones (from the FEMA lookup) set minimum elevation requirements, which change pier height. They are taken from the code pack, not computed here.

### 4.5 Framing (interior furring and partitions)
- Studs: `⌈L·12/s⌉ + 1 + 2·n_corners + Σ_openings (2 king/jack + extra)`, then `× (1+w)`.
- Plates: `n_plates · L` lf.
- Headers in non-structural partitions: by opening width (`derived`). Load-bearing framing is `EN`.
- Furring on container walls: per the wall-face net area and the assembly's furring spacing.

### 4.6 Insulation
- Areas: net wall faces `A_w`, ceiling `A_c`, floor `A_f` from facts, by assembly.
- Spray foam: board-ft = `A × thickness_in`. Sets (kits) = `⌈board-ft / kit_yield⌉`, with yield from the product data sheet.
- Batts and boards: `⌈A / coverage_per_unit⌉ · (1+w)`.
- **Required R-value / U-factor comes from the code pack** for the project's climate zone (BUILDING-CODES.md). The engine checks the assembly's R-value against it and does not hardcode it.

### 4.7 Drywall and finishes
- Sheets: `⌈A_net / A_sheet · (1+w)⌉` per sheet size, using walls and ceilings from facts.
- Joint compound, tape and screws: editable ratios per sheet (`derived`).
- Paint (interior): gallons `= A · coats / coverage` (coverage from the product data sheet).
- Paint (exterior container skin): `A_skin = A_flat × k_corr`, where `k_corr` is the corrugation surface factor from the container spec's profile. It is derived from profile geometry, not a constant.
- Primer and coatings follow the same pattern.

### 4.8 Flooring
- `A_net(room) · (1+w)` per room per finish. Underlayment uses the same area. Transitions come from door openings between rooms with different finishes.
- Container factory floors are often treated plywood. The assembly offers "seal/encapsulate" or "replace" options. This is flagged as an issue to verify.

### 4.9 Roofing and waterproofing
- Roof area: `A_plan_with_overhang × √(1+(rise/run)²)`; squares = `A/100`.
- Membrane or underlayment: same area plus laps (`derived`). Flashing lf = roof perimeter plus penetrations.
- Seams between adjacent container roofs: Σ shared roof edge length (from adjacency) → seam tape or cover lf.
- Roof slope and drainage for flat container roofs raise an `EN` and code-pack check.

### 4.10 Windows and doors
- These are model objects with a product reference: size, type, impact rating, and Florida Product Approval number (code pack).
- Rough opening = unit size + the manufacturer's allowance (data). Trim, flashing tape and sealant come from per-opening ratios.

### 4.11 Electrical
- Devices come from the systems layer (receptacles, switches, fixtures, appliances).
- Circuits and branch wire length: `Σ manhattan(device → panel route) × (1+slack)` via routing on wall faces and ceilings.
- Boxes, breakers and panel come from device counts and the circuit schedule.
- The service size and load calculation follow the code pack (NEC Article 220 method as adopted). These are **estimates**; the licensed electrician or engineer is responsible for them. Receptacle spacing screening is in BUILDING-CODES.md.

### 4.12 Plumbing
- Fixtures come from the model. DWV and supply lengths are routed estimates from each fixture to its stack or main.
- Fixture units (DFU and WSFU) come from code-pack tables, which drive pipe sizing *screening*. Final sizing is by the licensed plumber or engineer.
- Water heater and fittings use ratios per fixture (`derived`).

### 4.13 HVAC
- Block-load **estimate** per zone from envelope facts: areas, R-values, glazing area and orientation (true north from the site), plus climate design data from a cited source.
- This is labelled "screening estimate, not ACCA Manual J". Equipment sizing must come from a Manual J/S/D performed by a qualified party.
- Equipment, line sets or ducts, and condensate lines come from the systems layer layout.

### 4.14 Cabinets and fixtures
- Cabinet runs as linear feet per type (base, wall, tall) from model objects. Countertop area comes from the run depth.
- Plumbing, lighting fixtures and appliances are counted from the model, each with a product reference.

### 4.15 Fasteners and consumables
These are ratio-based (`derived`) per assembly: screws per sheet, nails per
stud, anchors per lf of plate, sealant tubes per lf of joint. All ratios are
visible and editable.

### 4.16 Delivery, equipment, site
- Container deliveries: `⌈Σ containers / capacity_per_load⌉` per spec. Load capacity is user-set: a tilt-bed is typically 1×40' or 1–2×20' depending on carrier.
- Crane: number of picks = containers set. Hours = `picks / picks_per_hour + mobilisation`, with all rates entered by the user or taken from a quote.
- Equipment rental (lifts, welders, mixers) is linked to checklist phases with user-entered durations.

### 4.17 Labour
- `hours = Σ quantity × production_rate(item, crew)`. Production rates come from a **user-maintained or licensed** labour library, *never* shipped as authoritative constants.
- As built: the project's rate library (§20) prices hours, quantities and fees; crew-hours and labour-hours are kept apart.
- Labour cost = hours × the crew rate from a quote or a user-entered rate. It carries the same verification status as material prices.

## 5. Recompute and invalidation

**Built in Phase 2 (`packages/engine`).** `TakeoffEngine.update(doc)` keeps a per-entity
cache keyed by the (immutable) entity object, so only entities changed by a command are
recomputed. Per-level footprint unions are cached by the level's container set. The change
stream from `EditorStore` drives it on every committed change, independently of the visual
editor. Each `QuantityLine` carries a class: `design-quantity` (counted from the design)
or `preliminary-engineering` (for example `structure.wallRemoval`, the shared walls removed when
containers are combined). A property test checks that incremental and full results are identical
over 1,000 random edit sequences. Only design counts exist so far (containers by spec,
openings by type, interior wall length, footprint, interior finish area, outdoor areas).
The assembly-based takeoff below is Phase 5.

The target design for Phase 5:

- Assemblies declare their inputs (fact keys). The engine maintains a dependency index `factKey → lines`.
- A command's patches give dirty entities, then dirty facts, then dirty lines. Only those lines recompute.
- Full recompute stays available for CI and reports. Golden tests assert that incremental and full recompute give identical results.

## 6. Output format (QuantityLine)

```jsonc
{
  "lineId": "…", "itemKey": "gypsum.1/2.4x8", "unit": "sheet",
  "quantity": 87, "rawQuantity": 77.4, "waste": 0.12, "rounding": "ceil",
  "class": "measured", "assembly": "wall.interior.2x4.16oc.gyp2@3",
  "sources": ["wall:01H…", "wall:01H…"],          // model elements
  "formula": "drywallSides*netArea/32", "inputs": { "netArea": 1238.4, "drywallSides": 2 },
  "assumptions": ["sheet 4x8 (32 sf)"], "engineering": null,
  "phase": "finishes", "trade": "drywall", "csiDivision": "09 29 00"
}
```

Lines map to CSI MasterFormat divisions and to construction phases, so purchasing
lists and schedules group them automatically.

## 7. Engineering-dependent summary

The engine can **count and locate** these items, but a licensed professional
must **size or approve** them:

- Opening reinforcement framing, wall-removal beams and posts, connections, welds
- Foundation type, pier size, spacing and depth, rebar, anchors; anything soil-dependent
- Stacking, offsets and cantilevers; uplift and lateral load paths (wind)
- Roof framing for added roofs; deck structure
- Electrical service and load calculation; plumbing sizing; HVAC Manual J/S/D
- Flood-resistant construction details below the design flood elevation

## 8. Takeoff v2 and purchase quantities (2026-12-13)

The directives (D4, S5) require every quantity to carry: source geometry, formula, units,
waste, package rounding, required and purchased quantities, timestamp, design revision,
confidence and dependencies. The record is `QuantityRecord`
([docs/design/DATA-MODELS.md §7](docs/design/DATA-MODELS.md)); it replaces `QuantityLine`
in T1.

The **purchase** half is built in `packages/catalog` (`calculatePurchase`): required quantity →
waste (with its source) → sell units using the product's *sourced* coverage or content (a 4×8
sheet's coverage, a box's count) → whole packs → supplier minimum and order increment → price
break → extended cost. Every step is kept as text for the audit trail. With no sourced
coverage the result is a gap ("no coverage"), not an assumed conversion. Only definitional unit
factors are built in (1 in = 25.4 mm, 1 square = 100 sf, 1 US gal = 231 in³ …).

Worked examples to implement in T1, each with formula, units, source geometry and assumptions:
window and door (rough opening from the opening, header/jamb framing, flashing tape perimeter,
sealant length, fasteners per manufacturer instructions); wall (area net of openings, studs at
the assembly spacing, sheathing, insulation, drywall, tape and mud); bathroom (floor and wall
tile area, backer board, waterproofing, fixtures from the schedule); roof (area with slope
factor, underlayment rolls, panels by coverage width, flashing and trim lengths). Engineering-
dependent quantities stay `preliminary-engineering`.

## 9. Takeoff v2 as built (0.8.0-dev, 2026-12-14)

Code: `packages/engine/src/takeoff2/` (`expr.ts` formula language, `assemblies.ts` library v1,
`engine.ts` facts and records). The editor shows it on the Quantities tab.

- **Subjects and facts.** A subject is a container, interior wall, opening, wall removal, outdoor
  item or bathroom room. Its facts are measured in ft and sf. Container interiors use the
  typical published interior sizes (unverified). Each fact carries where it came from.
  - **Container facts:** wall area net of openings and removed walls, ceiling and floor, and the
    exposed exterior skin. Faces shared with a touching container on the same level are not
    exposed. The exposed roof excludes area under containers on the level above.
  - **Wall facts:** length, height (the interior height of the container the wall is in, else
    the assembly's default), and the openings in the wall.
  - **Opening facts:** width and height from the selected product's rough opening when it has
    one, else the opening's size in the design.
- **Dependencies.** Each subject lists the exact objects it reads: the entity, hosted openings,
  joins and partners, neighbours, containers above, the product selection, and parameter
  overrides. It is recomputed only when one of them is a different object. A record keeps its
  identity and `revision` while its values are unchanged; `changed` lists what an edit altered.
- **Totals.** Per item, the engine sums required × (1 + waste) and rounds once.
- **Parameters.** Every waste factor and ratio is an editable default tagged
  "contain3r default — verify". `TakeoffV2Options.overrides` replaces them per design and tags
  the record "design override (user)". There is no editing screen yet.
- **Gaps.** A line that cannot be quantified from the design returns `required: null` with
  the reason. It is never zero.
- **Golden fixtures.** `packages/engine/test/takeoff-v2.golden.test.ts` has 32 fixtures. The
  independent recomputation is recorded in `docs/status/takeoff-golden-check.md`.
- **Not yet covered:**
  - tile setting materials, grout and adhesives;
  - kitchens and cabinets;
  - ceilings and floors outside containers;
  - MEP (T2);
  - the purchase step (sheets, tubes and kits from product coverage) and estimates (P2).

## 10. Sheet sizes for gypsum board (2026-12-17)

The takeoff counts gypsum board as an area plus a flat waste allowance. Which stock length to buy
depends on the surfaces: a high-cube container's 2,698 mm (8′10″) walls take a 9 ft sheet
standing up with little waste, while 8 ft sheets need a second piece in every strip.
`packages/engine/src/sheets.ts` lays sheets out on every boarded surface and compares the stock
sizes (4 × 8, 4 × 9, 4 × 10, 4 × 12 ft; 1200 × 2400, 2700, 3000 mm). The result is shown under the
takeoff table (*Sheet sizes (gypsum board)*, Quantities tab).

- **Surfaces** (`boardSurfaces`): every subject whose takeoff has `drywall.gypsum-board`.
  Containers: two side walls, two end walls and the ceiling at the interior size; the length of
  removed walls (2 × (L + W) − the takeoff's `perimeterNet`) is taken off the side walls first.
  Interior walls: length × height on each boarded face (`drywallSides`). Framed rooms: the
  ceiling, long × short side. Subjects without sizes are listed as skipped, never guessed.
- **Layout** (`layoutSurface`, heuristic): vertical or horizontal strips, whichever needs fewer
  sheets, then fewer butt joints; long strips take whole sheets and one cut piece; cut pieces come
  from offcuts of the same surface (≥ 12 in) before a new sheet; the last strip is ripped and the
  rip is scrap; openings are boarded over and cut out.
- **Result** per size: sheets, board bought, waste (1 − surface ÷ board), butt joints and the area
  lower bound ⌈surface ÷ sheet⌉. A count equal to the bound is labelled *proven* (no layout uses
  fewer); otherwise *heuristic*. The recommendation is the least board bought, then fewer butt
  joints, then the shorter sheet. Board only: no prices.
- Hand-checked cases: `packages/engine/test/sheets.test.ts` (a 20 ft standard interior: 19 sheets
  of 4 × 8 against a bound of 18; 16 of 4 × 10, which buys more board). Not yet: cutting
  diagrams, linear stock (studs, trim).
- **Purchase by sheet count** (2026-12-18, `packages/catalog/src/sheet-purchase.ts`): material
  matching sends the sheet count of every stock size with the gypsum item
  (`purchaseSheetCounts`; only when every boarded subject has a known size, otherwise the whole
  item stays on area). Each offer is bought by the count for its product's own size (`width` and
  `length`/`height` specs, either way round, ±3 mm): per sheet (ea, sheet, piece, board), per
  bundle/carton/pallet only with a stated sheet count, or by area (sf) as the sheets' area. A
  product without a recorded size, with conflicting size claims, or of a size not laid out is
  bought by area as before, and the first purchase step says why. The layout's offcuts replace
  the flat waste allowance. So the cheapest offer now reflects the size: 30 sheets of 4 × 12 can
  beat 45 of 4 × 8. Hand-checked: `packages/catalog/test/sheet-purchase.test.ts`.

## 11. Floors by floor finish, room floors (2026-12-18)

The floor finish chosen for a container (Inspector → Finishes → Floor) now chooses the floor
takeoff, and a room can have its own floor (Rooms panel → Floor). Before this, every floor was
one generic *Finish flooring* line, whatever the finish, and a bathroom's floor tile was counted
on top of the container's flooring.

- **Floor systems** (`FLOOR_SYSTEMS`, `packages/engine/src/takeoff2/assemblies.ts`), one assembly
  per system for containers (`container.floor.<system>`, slot `container.floor`) and rooms
  (`room.floor.<system>`, slot `room.floor`). Each type has its own item key, so each gets its own
  product, requirement and price in material matching:

  | Finish | Lines (area unless stated; waste) |
  |---|---|
  | Vinyl plank | `flooring.vinyl-plank` 10%; underlayment off by default (many planks have a pad) |
  | Laminate | `flooring.laminate` 10%; `flooring.underlayment` 5% |
  | Hardwood | `flooring.hardwood` 10%; underlayment 5%; `fastener.flooring` (gap: from the product) |
  | Ceramic / porcelain tile | `tile.floor` / `tile.floor-porcelain` 10%; thin-set and grout over the tiled area; `tile.backer-board` 10% (on by default over plywood) |
  | Carpet | `flooring.carpet` 10%; `flooring.carpet-pad` 5%; `flooring.tack-strip` lf = perimeter |
  | Rubber | `flooring.rubber` 10%; `adhesive.flooring` |
  | Concrete (floor or plain) | `flooring.concrete-topping` 5% (weight noted); `coating.floor-sealer` × coats |
  | Plywood / OSB | `coating.floor-sealer` × 2 coats (factory floor kept and sealed) |

  Every system adds `flooring.transition` over the door width (containers: doors in the
  container; rooms: doors in the room's interior walls). Finishes with no system (gravel,
  asphalt, paving) and no finish keep the generic `container.floor`. All waste values are
  contain3r defaults — verify. Precedence: an item's own takeoff setting for the slot, then the
  finish, then the project-wide setting, then the default.
- **Room floors** (`SpaceTag.floor`): a room with its own floor, and every bathroom (tiled
  unless it has its own floor), is taken off on the room's area; that area is taken off the
  floor of each container it lies in (`Room.floorByContainer`, from the room split; strips
  through removed walls belong to no container, and the strip under an interior wall stays with
  the container). The container's `floor` fact states what was taken off. A bathroom with its
  own floor drops the floor tile; its wall tile, thin-set and backer cover the walls only.
- Not yet: the 3D view draws the container's floor finish, not a room's own floor; transitions
  at a boundary between two floor types without a door are not counted.
- Hand-checked: `packages/engine/test/takeoff-v2.floors.test.ts` (F01–F12).

## 12. Door types and options: hardware and finishing by type (2026-12-18)

Owner request 2026-12-18 ("door colors, types, etc"). A door opening now carries options
(`OpeningEntity.door`, `packages/model/src/v4/doors.ts`): style (flush, two-panel, shaker,
six-panel, louvered, plank, half glass, full glass), finish (painted on site, stained and
clear-coated on site, factory finished), colour, and hinge side (or, for pocket, barn and bifold
doors, the side it opens towards). Unset fields use the type's defaults, and the takeoff says when
a finish is a default. Four door types were added to the v4 editor: French pair, pocket, barn and
bifold. Options are selections, not products: no price or performance is implied.

- **Opening facts** (subject `opening`): `leaves` (hinged leaves: 1 single, 2 double or French,
  0 otherwise), `pocket`, `barn`, `bifoldPairs` (2 panels up to 920 mm wide, else 4), `leafW`
  (barn: the opening width + 2 in past each jamb), `leafArea` (both faces: width × height; barn:
  (width + 2 × 2 in) × (height + 2 in)), `painted`, `stained`.
- **Door hardware** (`opening.door.hardware`, slot `opening.hardware`), added lines:
  `hardware.pocket-frame` and `hardware.pocket-pull` (1 each, pocket), `hardware.barn-track`
  (lf = 2 × leafW, so the leaf slides clear), `hardware.barn-hangers`, `hardware.barn-pull`
  (1 each, barn), `hardware.bifold-track` and `hardware.bifold-knob` (per pair), and on exterior
  doors (`weatherstrip` parameter, on by default) `hardware.weatherstrip` (lf = w + 2h) and
  `hardware.threshold` (lf = w, not rounded). Both state that units supplied with their own
  weatherstripping and sill do not need them. Hinges, lockset, flush bolts and stops are as before
  and follow the hinged leaves.
- **Door finishing on site** (`opening.door.finish`, new slot `opening.door-finish`): painted:
  `paint.primer-door` = leafArea × primer coats (1) and `paint.door` = leafArea × paint coats (2);
  stained: `stain.wood` = leafArea × 1 and `finish.clear-coat` = leafArea × 2. Factory finished:
  none. Glass is not deducted (on the side of buying enough).
- Hinge side and colour change no quantity (D10).
- Every new item is mapped to a catalog category (`doors/hardware`, `doors/weatherstripping`,
  `doors/frames`, `finishes/paint`), so it gets matched and priced like any other line.
- Door UNITS are matched by type and size: see §13.
- Hand-checked: `packages/engine/test/takeoff-v2.doors.test.ts` (D01–D10).

## 13. Door and window units matched by type and size (2026-12-18)

Until now every door or window unit was one takeoff line per type (`opening.door`, quantity =
all doors of every size) that matching refused ("chosen one opening at a time"); camelCase types
such as `opening.doubleDoor` would also have failed the matching API's lower-case item-key check.

- **Item key** (`packages/catalog/src/opening-units.ts`, line `opening.{unit}` of
  `opening.unit`): type (kebab case), for doors where it sits (`exterior` = in a container wall,
  `interior` = in a framed wall, nothing when not placed), and the opening's width × height in
  whole inches (nearest inch of the design's opening size, not the rough opening of a chosen
  product): `opening.door.exterior.36x80`, `opening.double-door.interior.72x80`,
  `opening.window.36x48`. Label: "Door, exterior, 36 × 80 in". Openings with the same key are one
  line, bought and priced together; resizing an opening moves it to another line.
- An opening with a product chosen in its own properties (Inspector → Product) gets its own line,
  `….p-{product id}`, labelled with the product, so two chosen products are never one line.
- **Categories by type**: door → exterior entry (exterior) or interior prehung (interior); double
  door → the same plus French doors; French → `doors/french`; sliding → `doors/sliding-patio`;
  pocket → `doors/pocket`; barn → `doors/barn` (new leaf: barn door slabs); bifold →
  `doors/bifold`; window and large window → single-hung, double-hung, casement, sliding (window
  also awning); picture window → `windows/picture`. An unplaced door searches both exterior and
  interior.
- **Size requirement, added automatically**: the product's unit `width` and `height` must be
  within ±1 in of the line's size (a 36 in line accepts 35–37 in; 35.75 × 79.5 in meets 36 × 80;
  a 30 in door fails). A product that does not state its size is "needs verification" and never
  eligible. The owner's own requirement for the line is kept, and a width or height range of
  their own replaces the automatic one for that specification. Products and Prices shows the
  size under the line.
- Older keys without a size (`opening.door`) stay not matchable, with the reason.
- The classic studio's allowance table (takeoff v1, `opening.door` etc.) is unchanged.
- Tests: `packages/catalog/test/opening-units.test.ts` (keys, requirement, matching by size, with
  hand-checked totals: 3 × $120 = $360, 2 × $90 = $180), golden G31 (the unit line carries the
  chosen product), incremental (widening a window moves it from the 36 × 48 to the 48 × 48 line),
  API (`apps/api/test/matching.test.ts`).

## 14. Allowances: published average prices (2026-12-18)

Owner request 2026-12-18. The allowance rates are now the middle of the typical US price in cost
guides and dealer price lists (ADR 0023; table and sources in `MARKET_AVERAGES`,
`packages/model/src/legacy/allowances.ts`; shown in *Edit allowances…* per line).

| Line | Rate | Typical range | Includes |
|---|---|---|---|
| 20′ / 20′ HC / 40′ / 40′ HC container | $3,500 / $3,850 / $4,950 / $5,000 | $2,800–6,500 | one-trip, before delivery |
| Door / double door / sliding door | $1,350 / $2,400 / $1,950 | $950–4,000 | installed |
| Window / large / picture | $575 / $900 / $1,300 | $450–2,500 | installed |
| Interior wall / partition, per lf | $35 / $28 | $15–60 | framed, drywall both sides, finished |
| Deck / concrete patio, per sf | $42 / $8 | $5–75 | installed |
| Exterior stairs, per flight | $4,750 | $2,500–8,000 | with railing |
| Flat / pitched roof, per sf | $8 / $8.50 | $4–30 | covering only, no framing |
| Interior finish, per sf of floor | $40 | $20–65 | no kitchen or bath fixtures |

Weak lines (one source, or interpolated to this size): 20′ high cube, large window, picture
window, stairs. Check: the classic demo (40′ HC, 20′ HC, sliding door, large window, window,
door, 38 × 8 ft deck, 480 sf) = 5,000 + 3,850 + 1,950 + 900 + 575 + 1,350 + 304 × 42 + 480 × 40
= $45,593 (`tests/audit/audit.js`, `tests/e2e/features.spec.ts`).

## 15. Contractor pricing (2026-12-18)

Owner request 2026-12-18 ("option to include contractor(s) pricing for electrical, plumbing,
etc."). `Design.contractors` (`packages/model/src/v4/contractors.ts`): per line a trade (20:
general, electrical, plumbing, HVAC, container modification, foundations, framing, insulation,
drywall, roofing, door and window installation, flooring, tile, painting, cabinets, decks,
exterior, site work, engineering, other), contractor, scope, amount, basis (*contractor's
quote* or *your estimate*, which is not a quote), date and expiry, *includes materials*, and *in
total*. Quantities → Contractors edits them (one undo step each); the project report's cost
summary lists them.

- No rates are filled in: a line without an amount is *not priced* and makes the total
  incomplete, never $0. A quote past its expiry date is marked expired.
- Total = included priced lines (quotes and estimates shown apart). With a Products and prices
  check: approved products + contractors = project total ("an estimate unless every line is a
  quote").
- Counted twice: a line that includes materials lists the approved products of the takeoff
  trades it covers (plumbing → plumbing; drywall → drywall; foundations → concrete, foundations;
  …) with their total. Nothing is removed automatically.
- Tests: `packages/editor-core/test/contractors.test.ts` ($18,500 + $12,000 + $9,000 = $39,500;
  overlap $250 + $30 = $280), `packages/reports/test/project.test.ts`,
  `tests/e2e/contractors.spec.ts`.


## 16. AI price check: suggestions only (2026-12-18)

Owner request 2026-12-18 ("AI for more accurate pricing"; ADR 0024). Quantities → *AI price
check*, after *Find products and prices*: the checked lines (item, quantity, unit, the chosen
product and supplier, pack price and its date, the ZIP) go to an AI provider an administrator
connected, once the person agrees for that check. The model may point out a price that looks
odd or out of date, a unit or pack that looks wrong, a line with no price, or a supplier page to
look at.

- Every finding is *AI-suggested — not verified*, with the provider and model. Nothing is
  changed: no price is recorded, approved or added to a total.
- A suggested page is read by Contain3r's own page reader (robots.txt honoured); its price is
  shown as *not recorded*. *Review and import this page…* opens the product-page import, where
  a person checks and records it like any other observed price.
- Off by default (AI assistance setting, a connected provider, the `use-ai` grant, and for paid
  providers a budget). Everything else works without it.
- Tests: `apps/api/test/ai-pricing.test.ts` (recorded synthetic answers: 5 findings in, 3 kept;
  budget stop; Ollama), `tests/e2e/server.spec.ts` (products and prices).

## 17. Cutting diagrams and linear stock (2026-12-18)

**Gypsum board cutting diagrams.** `cutSurface` / `bestCuts` (`packages/engine/src/sheets.ts`)
return every piece of the sheet layout of §10: its place on the surface, its strip, the sheet it
is cut from (numbered per surface), and whether it is a whole length, a cut from a new sheet or a
cut from an offcut of an earlier strip. The sheet count and the diagram come from the same
function, so they cannot disagree. Quantities → *Sheet sizes* → *Layout per surface* → *Show*
draws it to scale.

**Linear stock** (`packages/engine/src/linear.ts`). For baseboard, crown, casing, exterior trim,
2×4 plates and steel track, each takeoff line's pieces come from its own inputs:

- baseboard and crown: a run per container wall (removed walls and doors taken off the side walls
  first), per boarded face of an interior wall (length − door widths), four sides of a framed room;
- casing and exterior trim: windows four mitred pieces (2 × width, 2 × height), doors a head and
  two legs per cased face; each mitred end is cut one casing face (2¼ in) long;
- plates and track: `plates` pieces of the wall length.

The pieces' net total must equal the line's quantity; otherwise (a custom formula, a missing size)
the line is listed as skipped with the reason, never guessed. `cutStock` cuts them from one stock
length: a piece longer than the stock is spliced (whole sticks + one piece for the rest); the
others go longest first into the stick whose leftover fits most tightly (kerf 1/8 in per cut).
The result: sticks, length bought, waste, splices and the bound ⌈pieces ÷ stock⌉ (*proven* when
reached). Lengths compared: 8–16 ft and 2.4–4.8 m (wood), 10 and 12 ft, 3.0 and 3.6 m (steel
track); recommended = least length bought, then fewer splices, then the shorter stick.
Quantities → *Linear stock* shows the comparison and the cut list per stick. Material only, no
prices.

- Structural members are never spliced (owner directive 2026-12-18 §4): `cutStock(…, { splice:
  false })` lists a piece longer than the stock as too long for it and never marks the result
  proven.
- Hand-checked: `packages/engine/test/linear.test.ts` (10 + 6 + 5 + 3 ft from 16 ft: 2 sticks;
  a 40 ft run from 16 ft: 3 sticks, 2 splices; one 20 ft standard container's baseboard:
  4 sticks of 14 ft, proven), `tests/e2e/takeoff.spec.ts`.

## 18. Wall modification: partial removals, openings in shared walls (2026-12-18)

Owner directive 2026-12-18 §2–3, §19 (`docs/requirements/CONSTRUCTION-ESTIMATING-DIRECTIVE-2026-12-18.md`).

- **Partial removal.** A join may carry `removal` (offset along the shared wall from its start,
  width, sill and head above the floor, mm). Without it the whole shared wall is removed, as in
  every earlier file. `joinCut` (`packages/geometry/src/analysis.ts`) resolves it for the takeoff,
  the plan, the print drawing, the 3D shell and structure overlay, rooms and the walk; a removal
  off the shared wall makes the join broken (a gap in the takeoff, a problem in the inspector),
  never silently moved. Container inspector → *Structure* → *Opening through both walls*.
- **Join quantities.** `La`, `Lb` (removed length inside each container), `Lr` (along the wall),
  `Hr` (removal height; `Hc` for a whole wall). Panel removed `(La + Lb) × Hr`; new **cut
  perimeter, both walls** `2 × (La + Hr) + 2 × (Lb + Hr)`; beam `Lr + 2 × bearing`; posts `2 × Hr`
  (both preliminary engineering). Cut length is never weld length: no weld line exists until a
  connection detail gives one. A removal above the floor keeps the wall below it: the container's
  baseboard run and the floor bridge stay.
- **Openings in a shared wall.** An opening in a container wall that touches another container
  over at least half its width (`openingNeighbour`) is an **interior passage through both
  walls**: `exterior = 0`, `panels = 2` (panel removed, cut perimeter and frame × 2), casing on
  both faces, no exterior trim or flashing, and the exterior skin is not reduced. Previously every
  container-wall opening counted as exterior.
- §19 checks: a 12 × 8 ft passage through two walls = 192 sf removed, 80 lf cut, one space, skin
  unchanged, no weld (`packages/engine/test/wall-modification.test.ts`,
  `tests/e2e/construction.spec.ts`); a 4 × 4 ft exterior window = 16 sf, 16 lf
  (`packages/engine/test/directive-19.test.ts`); 3D shell (`packages/render3d/test/partial-join.test.ts`).

- **Several removals in one wall.** Two containers may have more than one join, each a partial
  removal of their shared wall (*Add another opening in this wall* in the inspector: the new one
  takes the largest free part of the wall, clear of both containers' corner posts, with the same
  sill and head). Each join is its own subject with its own panel, cut, beam and post lines; the
  wall left between neighbouring removals is a **retained intermediate section**, listed in the
  record's assumptions. A whole-wall removal cannot share its wall with another removal (refused).
  Helpers: `packages/geometry/src/wall-removals.ts`.
- **No double counting.** The container's interior wall, board and baseboard lose the **union** of
  its removals per shared wall (`removedFromContainer`). Where two removals overlap, the later one
  (by id) gets a gap instead of quantities, so the same steel is never priced twice, and the
  design is flagged until the overlap is fixed.
- **Flags** (design warnings, screening only, never engineering approval): `removal-overlap`
  (two removals cut some of the same steel), `opening-in-removal` (a door or window in either
  container's shared wall lies in a removal), `removal-corner-post` (a partial removal reaches past
  a container's interior into its corner post or end frame; engineering; a whole-wall removal is
  taken as between the posts), `removal-load-above` (a container on the level above stands over
  the removed span; engineering). Rails are not flagged: a removal is limited to the interior
  height, so the top and bottom side rails stay. An opening in a shared wall is no longer
  reported as "blocked" but as `opening-shared-wall` (info, engineering): an interior passage cut
  through both walls, as the takeoff counts it. Tests: `packages/engine/test/wall-removals.test.ts`.

**Envelope** (`packages/geometry/src/envelope.ts`): per level, outer perimeter, open courtyards
(open ground enclosed by containers; 2 mm touch tolerance), courtyard perimeter, shared joints and
exposed wall (outer + courtyard walls × height, openings not deducted), with the wall runs per
container face. The §19 validation project `validationCourtyardSix()` checks it in exact mm
(independent recompute: `docs/status/takeoff-golden-check.md`).

## 19. Cutting and fabrication (2026-12-18)

Construction estimating directive §3 (milestone 3). Every opening in a container wall and every
wall removal is a **steel cut** (subject kind `cut`, one per opening or join), taken off by the
assembly in the slot `cut.method`: project-wide in *Takeoff settings → Steel cuts*, or per item
(an opening's *Construction assemblies*, a wall removal's *Cutting* choice in the container's
properties).

**Net steel and net cut length** (`packages/geometry/src/steel-cuts.ts`). Each cut is a rectangle
on each steel wall it goes through: a wall removal and an opening in a shared wall go through both
containers' walls (two panels). Cuts are charged in a fixed order, wall removals first, then
openings by id, so the result never depends on edit order. A cut is charged only the steel no
earlier cut on the same wall removed (union area) and only the length of its edges lying outside
every earlier cut's closed rectangle (an edge on an earlier cut's edge is already cut). The
opening's `container.panel-removed` and `steel.cut-perimeter` lines use these net facts
(`cutArea`, `cutLen`), so a door inside a removal adds no steel; with no overlap they equal
`w × h × panels` and `2 × (w + h) × panels` as before.

Facts of a cut: `area` (sf), `cutLen` (ft), `openings` (1, or 0 when an earlier cut already
removed all its steel), `panels` (walls it removes steel from).

| Assembly | Lines |
| --- | --- |
| `cut.not-chosen` (default) | gap *choose the cutting method*; panels to handle; temporary support; disposal or scrap credit |
| `cut.plasma` | crew-hours `cutLen / cut_lfph`, labour-hours × `crewSize`, plasma cutter hours, electrode and nozzle sets `cutLen / tipLife_lf`; grinding; common lines |
| `cut.mechanical` | the same with a nibbler, shear or metal-cutting saw, blades `cutLen / bladeLife_lf` |
| `cut.abrasive` | the same with an angle grinder or cut-off saw, wheels `cutLen / wheelLife_lf` |
| `cut.contractor` | openings on the fabricator's quote (ea); temporary support; disposal only when the quote leaves it out. No own labour, equipment or consumables (no double charge) |
| `cut.custom` | its own rate, equipment hours and consumables per foot |

Common lines: cut-out panels to handle (ea) and their handling labour-hours (`handling_hr`);
temporary support, one set per opening (**preliminary engineering**: *Engineer's temporary
support and cutting sequence*); removed steel `area × panelWeight_psf` (lb) as disposal, or as a
scrap credit when `scrapRecovery = 1`. Grinding: edge preparation crew-hours `cutLen / grind_lfph`
and discs `cutLen / discLife_lf`, when `grindEdges = 1`.

**No rates are invented.** Production rates, consumable lives, handling time and panel weight
have no published source for container steel: they ship as missing specifications, so their
lines are gaps until the project enters its own (from its crew, fabricator or the product data).
The only defaults are switches (crew size 1, grind edges, no scrap recovery, quote includes
disposal). Hours are a new takeoff unit (`hr`); hour lines are not sent to product matching and
are priced from rates (milestone 4: labour and equipment rate library). A cut assumes no weld:
welds come from connection details (milestone 6).

New catalog categories: *Tools and equipment → Cutting and grinding consumables*, *Site →
Waste disposal and scrap recycling*. Tests: `packages/geometry/test/steel-cuts.test.ts`,
`packages/engine/test/cutting.test.ts` (recomputed independently:
docs/status/takeoff-golden-check.md), browser test in `tests/e2e/construction.spec.ts`.

## 20. Labour and equipment rate library (2026-12-18)

Construction estimating directive §12 (milestone 4). `Design.rates` (`packages/model/src/v4/rates.ts`)
holds the project's own rates; *Quantities → Labour and equipment rates* edits them (one undo step
each). `rateSummary` prices them on the takeoff items (quantities after waste). This replaces §4.17's
"labour library" note: no production or cost rate ships with Contain3r.

**Units**: per sf, lf, bf, lb, item, opening, weld joint, hour, day, complete assembly, fixed price
(lump sum) and percentage. A rate prices takeoff items of the matching unit (opening, joint and
assembly price `ea` items; day prices hours) or a quantity entered by hand. A unit that does not
match the items is *not counted*, never converted.

**Hours**: a takeoff hour item is crew-hours (`crew.*`), labour-hours (`labor.*`) or equipment hours
(`equipment.*`). A labour rate states *per crew-hour* or *per labour-hour* and prices only that kind
(a crew rate on labour-hours would charge each person the crew rate). Equipment rates price
equipment hours (or crew-hours). A day rate needs the hours in a hire day (entered, no default):
days = ⌈hours ÷ hours per day⌉. Hours no rate prices are listed (a task once, as its labour-hours,
unless its crew-hours are priced). Edge grinding is now `crew.edge-grinding` plus
`labor.edge-grinding` = crew-hours × crew size (it was one `labor.` line counting crew-hours).

**Costs**: cost = quantity × rate, raised to the line's minimum charge. Categories: labour, owner
labour (DIY), equipment hire, welding equipment, lifts, crane rental, mobilization, equipment and
material delivery, contractor minimum, contractor fixed-price quote, engineering fees, inspections,
permit allowance, waste disposal, scrap credit (subtracted), other, owner-supplied materials, sales
tax, overhead, markup, contingency.

- **DIY**: the work's hours are kept as your own; no cash cost; a rate, if entered, says what the
  work is worth (shown apart, never in the total).
- **Owner-supplied materials**: the approved products of the chosen items come off the materials
  (an item named twice comes off once) and show no material cost in the installed totals.
- **Percentages** (hundredths of a percent) are each on their base before any percentage, never
  compounded: approved materials, labour, equipment, or all costs (materials + contractors + labour +
  equipment + other). A base that is not fully priced makes the percentage, and the total,
  incomplete.

**No double charging**: a rate marked *already in* an included contractor's price is not counted
(counted again when that contractor is left out); a labour or equipment rate on items of a trade an
included contractor covers is flagged *charged twice?*, never removed (the container modification
and welding trade now covers fabrication items); a line that *replaces* another (a quote replacing
an allowance) means the replaced one is not counted.

**Price classes** per line: verified supplier price, current written quote, catalog observation,
your estimate, preliminary allowance, historical price; a missing price is a line without an amount
(*not priced*, never $0). Totals are reported by class.

**Totals**: labour, equipment, other, percentages, owner-supplied deduction, hours (crew, labour,
equipment, owner), and installed totals per takeoff item and per trade (materials + labour +
equipment + other; a rate over several items is shared by quantity, the last item taking the
rounding). Project total = materials (approved, less owner-supplied) + contractors + rates;
*complete* only with a products check, every included line counted, every hour priced and every
contractor priced. Each line's *how* shows its formula and the items it priced.

**Rate-entry template** (directive §13): *Download rate template* gives a CSV of the takeoff's
labour and equipment hours and the usual fees and percentages, every rate EMPTY. *Export rates*
and *Import rates…* round-trip the library (one undo step; bad rows reported by row number and
skipped; a cell that could run as a spreadsheet formula is written with a leading `'`).

Tests: `packages/editor-core/test/rates.test.ts` (hand-checked total $9,390.24; crew vs labour
hours; minimum; day rounding; DIY; owner-supplied; no compounding; double charge; CSV),
`packages/engine/test/rates-takeoff.test.ts` (the §19 passage: 25 labour-hours × $60, 8 hr × $25,
384 lb × $0.10 = $1,738.40), browser test `tests/e2e/rates.spec.ts`. All rates in tests are synthetic.

## 21. Insulation design system and finished interior (2026-12-19)

Construction estimating directive §8 and §9 (milestone 5). `Design.insulation`
(`packages/model/src/v4/insulation.ts`) holds layered SYSTEMS (layers from the outside in, exactly
one container-steel layer) and the system chosen for each SURFACE CLASS, project-wide and optionally
per container. *Quantities → Insulation design* edits it (one undo step each). Without an insulation
design nothing changes: containers keep the interior assembly of the takeoff settings.

**Surface classes** (`packages/geometry/src/surfaces.ts`, per container, net of openings and wall
removals): exterior walls, courtyard walls (from the level envelope, §18), walls shared with a
conditioned container, walls against an unconditioned container, the exposed roof, a ceiling under
a container above, the exposed floor, a floor on a container below. Each has an OUTSIDE face
(external size) and an INSIDE face (interior size). A side partly shared is split by length. New
container facts: `extOut`, `extIn`, `extLen`, `yardOut`, `yardIn`, `yardLen`, `sharedIn`, `unconIn`,
`roofOut`, `roofIn`, `ceilShIn`, `floorOut`, `floorIn`, `floorShIn` (sf, ft). Without an insulation
design courtyards are not told apart (counted as exterior walls); the envelope is computed per level
only when a design exists.

**Compiled assembly** (`packages/engine/src/insulation.ts`): the systems a container uses become one
assembly for the `container.interior` slot (`insulation.design`, or `insulation.design.vN` for a
container with its own choices), the default for every conditioned container; an unconditioned
container gets none. A container's own slot choice still wins. Layers outside the steel use the
outside face and apply only where it is exposed (left out of shared walls, ceilings under a
container and floors on one, with a note); layers inside use the inside face. Each enabled layer
becomes lines: siding and cladding attachment (gap: from the manufacturers or an engineer), cavity
battens and insect screen, air and water control layer, rigid board per material and thickness
(seam tape, fasteners as a gap), spray foam, batts, service-cavity framing (furring, channel or
studs at the entered spacing; screws, adhesive, thermal-break strip, plates or track), vapor
retarder, thermal barrier (gypsum is drywall), drywall with screws, tape and compound, primer and
paint, trim. A second layer of the same item on a surface counts again (two layers of board).

**Formulas** (directive §8, §19): spray foam board feet = net sf × (thickness in + corrugation fill
in, on the layer against the steel; the fill depth is entered from the profile drawing, 0 when not
known, and says so); kits = ⌈bf × (1 + waste) ÷ the kit's documented usable yield⌉ and sheets =
⌈sf × layers × (1 + waste) ÷ sheet coverage⌉ at purchase. 1,000 sf × 2.5 in = 2,500 bf, 2,750 with
10 % waste, 6 kits of 500 bf; 1,000 sf of 4 × 8 board with 10 % waste = 35 sheets (two layers: 69).

**Shared walls**: a wall between two conditioned containers takes the system of its own class,
by default *finish only* in both presets, so it is never insulated twice; a passage or removal
comes off it.

**Presets**: A (siding, drained ventilation cavity, air and water control layer, 51 mm polyiso,
prepared steel, 38 mm furring cavity, 13 mm drywall, finish; the roof gets A-roof without siding)
and B (exterior coating, steel, 51 mm closed-cell foam, 38 mm furring cavity, 13 mm gypsum thermal
barrier, finish). Thicknesses are starting values; R-values are empty.

**Performance**: the nominal R-value is the sum of the manufacturer-rated values entered (per inch ×
thickness, or the layer's rated value, with its source); unknown when one is missing. The effective
whole-assembly value is never computed (steel bridging needs a thermal analysis); the panel says
which bridges remain. No energy target is checked: targets come only from the code pack.

**Warnings**: missing thermal barrier (foam plastic without ½ in gypsum or a listed barrier between
it and the room; IRC R316.4, edition per code pack), exposed foam, thermal bridging (steel framing
without a break; insulation inside the steel), condensation and corrosion (air-permeable insulation
against the steel of an exposed surface), trapped moisture and incompatible vapor control (class I
or II retarder inside the steel; in a humid climate; two retarders), uninsulated exposed surfaces,
incomplete air barrier, steel not marked prepared, climate not chosen (hot-humid for Jacksonville).

**Finished interior** (directive §9): per container, the thickness inside the steel on each face
(the thickest build-up on any part of a face sets it) gives the finished width, length and ceiling
height, and the usable floor; the panel totals the floor lost to construction and compares presets A
and B (usable floor, exposed wall area, warnings). Material and installed cost of each preset come
with the cost scenarios (milestone 9). Not yet: furniture, door and walkway clearances against the
finished faces, finished floor elevations, and the 3D model drawn at the finished faces.

Tests: `packages/engine/test/insulation.test.ts` (§19 foam and board through the compiled lines;
a lone 40′ high cube; the courtyard of six: shared walls, courtyard walls, unconditioned
containers, a wall removal, a stacked container; incremental recompute; R-values; warnings; survey),
`packages/editor-core/test/insulation.test.ts` (commands, undo, checks, file round trip),
`tests/e2e/insulation.spec.ts`.

## 22. Structural reinforcement, welding and engineering documents (2026-12-19)

Construction estimating directive §4 and §5 (milestone 6). `Design.structure`
(`packages/model/src/v4/structure.ts`) holds steel SECTIONS, structural MEMBERS, CONNECTIONS,
ENGINEERING DOCUMENTS and the hot-work safety checklist. *Quantities → Structure: reinforcement
and welding* edits it (one undo step each; `packages/editor-core/src/commands.ts`). Without a
structure nothing changes in the takeoff.

**Nothing is sized here.** A section (designation such as "HSS 4×4×1/4", weight per foot or per
square foot with its source, stock lengths) is copied by the user from the engineer's design or the
steel supplier. A member without a section is a missing specification: its line is a gap, never a
default size. Bearing lengths, weld sizes, bolt specifications, capacities and foundation needs
are never chosen or computed.

**Elements**: every steel cut can carry reinforcement: each wall removal (join id) and each opening
in a container wall (opening id), with the span, height and steel walls of its cut (the steel-cut
geometry of §19, so a passage cuts two walls); plus one PROJECT element for anchorage and container
connections. Members and connections belong to one element.

**Members**: role (header, jamb, sill, beam, column, intermediate support, independent frame
member, reinforcement plate, gusset, floor reinforcement, floor transition plate, foundation
connection plate, container anchorage, horizontal and vertical container connections, other), the
section, count (optionally one set in each steel wall), shop or site fabrication, and a LENGTH RULE
that only says how the length follows the element: span; span plus the entered bearing at each end;
height; or a fixed length from the drawing. Plates take an entered width and length.
Lines (`member.steel`): `steel.member.{section}` lf = n × L (no splices), `steel.plate.{section}` sf
= n × plate sf, `steel.structural-weight` lb = n × L × lb/ft or n × sf × lb/sf, and
`fabrication.member-{shop|site}` ea.

**Steel schedule and cut list** (`packages/engine/src/structure-plan.ts`): the member records grouped
by section (pieces, total feet, weight), then each section's pieces cut from each stock length
entered for it with the no-splice cutter of §17 (`cutStock(..., { splice: false })`): a piece longer
than every stock length is listed as not supplied, never made from two pieces. The recommended
stock length is the one that buys the least steel while supplying every piece.

**Connections**: method (MIG/GMAW, flux-core/FCAW, stick/SMAW, bolted, welded connection plate,
mechanical container connector, mixed, custom engineered), category (structural welding, opening
reinforcement welding, container joining, floor transition, attachment), shop or site, and a BASIS:
*detail* (joints × segments per joint × segment length, weld size as text) or *allowance* (an
explicit estimating weld length, labelled as such). A cut length is never a weld length: without
the detail or the allowance the weld line is a gap. Bolted and mixed take bolts per joint and a
bolt specification. Lines (`connection.{method}`): `weld.{category}.{shop|site}` lf (weld length,
tracked separately per category and place), weld joints and segments, filler (wire, flux-cored
wire, electrodes or filler metal, lb = weld lf × the entered lb/lf), shielding gas (cf), grinding
discs (weld lf ÷ entered life), welding crew-hours and labour-hours (weld lf ÷ entered lf per
crew-hour × crew size), welder equipment hours, preparation labour per joint, weld joints to
inspect, coating repair (sf per joint), temporary support (preliminary engineering), structural
bolts and bolting labour, connectors and their installation. Consumption and production rates have
no default (no published source covers every process, size and position): missing specifications
until entered from the welding procedure, the filler maker's data or the crew. Equipment rental,
inspection and labour are priced by the rate library (§20).

**Engineering documents**: title, kind (drawing, calculations, engineer's letter, specification,
inspection report, other), engineer, licence, date, reference, the elements it covers and an
optional file (name, type, size, sha256; stored with a server project by
`POST /api/projects/:id/files`, content-addressed under `filesDir`, 10 MB, document and image types
only, downloaded always as an attachment with a sandboxing CSP). APPROVING a document records a
fingerprint of each covered element: its geometry and host containers, its members, connections and
their sections (labels, notes and document links left out). Any later change to one of them
INVALIDATES the approval (flag `approval-invalidated`, naming how many elements changed) until it is
approved again. While an approved, current document covers an element, its preliminary-engineering
lines become *engineer-specified* with the document named; otherwise they stay preliminary
engineering and the budget lines remain available.

**Flags** (`structureChecks`): missing reinforcement (a cut with no members: keep a budget
allowance), member without a section, reinforcement without a connection detail, large opening
(span at or over 6 ft, a Contain3r default to verify, editable), opening reaching the top rail,
opening reaching a corner post or its castings, container above bearing on the cut wall
(unsupported upper container), concentrated loads from posts and columns to the foundation (ground
level) or potential floor deflection (upper level), no engineering document, approval invalidated.
Removed corner posts, removals with load above and the rails of wall removals keep their flags from
§18. **Hot work** (directive §5): a checklist of existing coatings, ventilation, fire prevention,
weld inspection and finishing hot work before foam insulation; open items are listed and a design
with spray foam and any cutting or welding is flagged until "hot work before foam" is ticked.

**Scheme comparison** (directive §4, per wall removal): partial removal, full clear-span opening,
intermediate support columns (count editable) and independent steel framing, by geometry only:
clear width, steel removed and cut length (both walls) and the members each needs with their
lengths where geometry gives them; beam sizes, weights and costs are left to the engineer and the
rate library.

Tests: `packages/engine/test/structure.test.ts` (lengths by rule, plates, weld by detail and by
allowance, no weld from cut length, no-splice cut list, flags, approval and invalidation,
engineer-specified records, schemes), `packages/editor-core/test/structure.test.ts` (commands, undo,
file round trip, invalid entries), `apps/api/test/files.test.ts` (upload, de-duplication, types,
size, access, download headers), `tests/e2e/structure.spec.ts`.

## 23. Waterproofing, sealing and corrosion protection (2026-12-21)

Construction estimating directive §6 and §7 (milestone 7). `Design.weatherproofing`
(`packages/model/src/v4/weatherproofing.ts`) holds a sealing SPECIFICATION per joint kind, the
utility PENETRATIONS, drainage provisions, the exposure and a PROTECTION SYSTEM per surface.
*Quantities → Weatherproofing* edits it (one undo step each). Without it nothing changes in the
takeoff. The engine compiles it into assemblies (`packages/engine/src/weatherproofing.ts`): slots
`seal.joint`, `opening.seal`, `seal.penetration` and `protection.surface`; their parameters can be
overridden in Takeoff settings like any other.

**Nothing is invented.** Joint width and depth come from the specification or drawings; cartridge
volume, roll width and length, liquid-membrane coverage and coating coverage from the product data;
the corrugation profile from the container maker's drawing; piece length, laps and fastener spacing
from the product or the drawings. A value not entered is a missing specification: the lines that
need it are gaps that point to *Quantities → Weatherproofing*, never zero. The starting choices
(polyurethane at container joints, a self-adhered strip on roof seams, metal flashing at roof
intersections, flexible flashing and hybrid sealant at openings) are a starting point to review.
The only built-in figure is the flashing extension past each opening corner, 9 in, labelled
"contain3r default — verify" as before.

**Joints measured once** (`packages/geometry/src/joints.ts`, `containerJoints`). Each physical
joint is one record, never one per container:

| Kind | What is measured |
|---|---|
| Vertical container joints | Each end of a shared face between two side-by-side containers that is open to the outside or a courtyard on at least one side; length = the lower container height |
| Roof seams (horizontal) | The shared face along the roofs, less the parts under a container on the level above |
| Stacked seams (horizontal) | An upper container's exterior wall flush with the wall of a container below |
| Roof intersections | An upper container's exterior wall standing on a roof below (not flush) |
| Floor intersections | The lowest level's exterior walls (outside and courtyard) at their base |
| Exterior corners | Outline corners per level, outside and inside, × height (for cladding trim; a bare corner post needs no seal, so this kind starts switched off) |
| Windows, exterior doors | Each opening in a container wall facing outdoors |
| Movement joints | Length entered from the drawings |

The six-container courtyard: 12 vertical seams of 2,896 mm, roof seams 34,136 mm (the envelope's
shared length), floor intersection 107,288 mm, 4 outside and 4 inside corners
(`packages/geometry/test/joints.test.ts`). With a weatherproofing design the container exterior
assembly's own roof-seam line (half of each shared edge per container) is set to 0, and the opening
installation assemblies' flashing tape, sill pan, sealant and air-seal lines step aside
(`sealDesign` = 1) for the opening's `opening.seal` assembly.

**Lines per joint kind** (length L ft, runs R; openings use w and h):

- `seal.{kind}` lf: the joint length (openings: the nominal perimeter 2 (w + h)).
- Sealant: `sealant.joint-{type}` lf = L × beads (a measure); `sealant.cartridge-{type}` ea =
  L × beads × 12 × width × depth ÷ (cartridge fl oz × 1.8047 in³) + waste (1 fl oz = 231/128 in³);
  `sealant.backer-rod` lf = L × beads (rod diameter per the sealant maker). Windows seal the head
  and jambs only, w + 2h, leaving the sill open to drain while *Keep weep and drainage paths open*
  is on (2 (w + h) otherwise, with a warning); doors w + 2h over the sill pan.
- `tape.butyl`, `gasket.epdm` lf = L.
- Metal flashing on joints: `flashing.metal-{metal}` ea = L ÷ (piece − lap); `fastener.flashing`
  ea = L × 12 ÷ spacing + R. Flexible flashing on joints: `flashing.flexible` lf = L + 2 R × lap.
- Openings, shingle-lapped (sill, jambs, head; the sequence ASTM E2112 describes):
  `flashing.{kind}.sill` = w + 2e (windows), `.jamb` = 2 (h + e), `.head` = w + 2e, e = the
  extension past each corner. The §19 4 × 4 ft window with e = 0: 4 + 8 + 4 = 16 lf.
  `flashing.sill-pan` lf = w; `sealant.interior-air-seal` lf = 2 (w + h).
- Membranes: `membrane.{kind}-area` sf = L × strip width; self-adhered rolls
  `membrane.self-adhered` ea = (L + R × lap) × ceil(strip ÷ roll width) ÷ max(1, floor(roll width
  ÷ strip)) ÷ roll length; liquid `membrane.liquid` gal = area × coats ÷ coverage.
- Penetration groups: `seal.penetration-{kind}` ea = count, `penetration.boot-{kind}` ea = count,
  sealant along the circumference count × π × d.

**Corrosion protection** per surface. Flat areas: exterior walls = the exposed wall runs (outside
and courtyards) × container height less exterior openings; roofs = footprints not under a
container above; underbody = footprints not resting on a container below; cut edges = the net cut
length of openings and wall removals (§19). Area = flat × surface factor × share treated (cut
edges: length × 2 × band each side). The wall and roof factors come from the corrugation profile
entered (trapezoid: (outer flat + inner flat + 2 √(run² + depth²)) ÷ pitch, run = (pitch − flats) ÷
2); the underbody factor is entered; none is assumed. Share: 1 for a complete recoat, the entered
percentage for localized repair. Lines: `protection.area-{surface}` sf, `prep.cleaning`,
`prep.mechanical-rust-removal`, `prep.abrasive-blast`, `prep.rust-treatment` sf,
`abrasive.blast-media` lb = area × lb/sf entered, and per product `coating.{product}` gal = area ×
coats ÷ coverage + waste (15 % default, labelled as such). Coverage per coat is the maker's figure,
or theoretical from the data sheet: 1,604.17 sf/gal × volume solids ÷ dry film thickness in mils
(231 in³ spread 0.001 in thick). Templates (localized repair, complete recoat, coastal) choose
products and coats only. With a wall or roof system the container exterior assembly's own coating
lines step aside (`coatWalls`, `coatRoof`). Weld-area coating repair stays with the connections
(§22) so it is not counted twice.

**Labour and equipment** are priced from these quantities by the rate library (§20): per linear
foot of sealant or flashing, per square foot prepared or coated, per item. No rate is built in.

**Warnings** (`weatherproofingWarnings`): unsealed exterior joints (a kind present with no
material); missing flashing at windows, doors and roof intersections, and doors without a sill pan;
potential water accumulation on container roofs with no roof drainage recorded; missing courtyard
drainage; weeps sealed, or a drained cavity in the insulation design whose base is sealed;
incompatible materials (silicone painted over, copper flashing on steel, aluminium flashing on
steel in coastal exposure, alkyd over zinc-rich primer); unprotected penetrations (no boot and no
sealant, or a roof penetration without a boot); coastal or high-humidity exposure without a wall
system (the coating maker chooses the system for the corrosivity category, ISO 12944-2: Contain3r
does not); cut steel with no cut-edge protection; a complete recoat whose first coat is not a
primer (information).

## 24. Roofing and drainage (2026-12-21)

Construction estimating directive §10 (milestone 8). `Design.roofing`
(`packages/model/src/v4/roofing.ts`) holds one roof SYSTEM for the project (an existing container
roof with a coating upgrade; a TPO, EPDM or PVC membrane; a standing-seam metal roof; a separate
engineered over-roof with a membrane or metal covering), a CONFIGURATION (flat, shed, gable, custom)
with per-roof changes (the side it drains to, pitch, custom area and edges), the layers' product data,
gutters, drains and overflow, roof openings, covered courtyards, the wind-uplift documentation and
the roofer's production rate. *Quantities → Roofing and drainage* edits it (one undo step each).
Without it nothing changes: the container assembly keeps its "roof drainage" gap.

**Nothing is invented.** Pitch, overhang, board, sheet, roll and panel sizes, laps, clip spacing,
fastening patterns, coverage, the run one downspout serves and the production rate come from the
drawings, the product data or the roofer. Anything not entered is a missing specification and its
lines are gaps pointing to the panel. A flat roof with no pitch entered is measured flat and warned
about (ponding). The only built-in figure is the 10 % roofing waste default, labelled as such.

**Geometry** (`packages/geometry/src/roofs.ts`, `roofSurvey`): each container's roof open to the
sky (less any container above it), every edge classified as outside, courtyard, wall (a container
above or a taller one) or roof (a neighbour's roof), and convex and concave corner ends for the
overhang. Open courtyards are found automatically (the envelope, §19) and are neither roof nor
conditioned floor unless *Cover the courtyards* is on; a covered courtyard is a roof of its own
with framing to engineer and wall flashing round it, and optionally conditioned floor.

**Lines per roof** (slot `roof.surface`, subject kind `roof`; S = √(1 + (pitch/12)²), oh = the
overhang in ft):

- Area `roof.area-{system}` sf = (plan + open edges × oh + net corners × oh² − openings) × S.
- Rigid insulation above the deck (boards, layers, fasteners per board), cover board, deck sheets
  (over-roof), underlayment rolls: area ÷ the unit's coverage + waste.
- Membranes: `roof.membrane-{kind}` sf, the field and, as a separate line, the membrane turned up
  walls = wall edge × flashing height; rolls `roof.membrane-roll-{kind}` = (field + turned-up) ÷
  ((roll width − side lap) × (roll length − end lap)) + waste. Attachment: mechanical (fasteners and
  plates per square), adhered (gallons at the adhesive's coverage) or ballasted (lb at the entered
  psf, preliminary engineering); termination bar at walls.
- Standing seam: panels = run across ÷ coverage width, panel length along the slope; clips and clip
  fasteners at the entered spacing; ridge cap on gables.
- Container-roof upgrade: coated area and `coating.elastomeric-roof` gal = area × coats ÷ coverage.
- Edge metal (eaves, rakes, high edges with their overhang ends): pieces = length ÷ (piece − lap),
  fasteners at the spacing; `roof.wall-flashing` lf along wall edges; roof openings (ea) and curb
  flashing (their perimeter).
- Wind uplift: until documented, `roof.uplift-design` (1, preliminary engineering).
- Installation labour: `crew.roofing` hr = area ÷ the entered sf per crew-hour; `labor.roofing` hr =
  crew-hours × crew size. A gap until entered; priced by the rate library (§20).

**Gutters, downspouts, drains** (per level, `roof.gutters`; `roof.drains`): gutters along every eave
open to outdoors or an open courtyard, collinear eaves of neighbouring containers joined into one
run; pieces, hangers (length × 12 ÷ spacing + one per run), two end caps per run; downspouts per run
= ⌈run ÷ the longest run one downspout serves⌉; downspout pipe from each roof to the lowest floor.
Drains and overflow scuppers or secondary drains as entered counts.

**Drainage arrows** (`drainageArrows` in `packages/engine/src/roofing.ts`): from the middle of each
roof toward each side it drains to, in the plan (render2d `drainage`) and the 3D view
(`packages/render3d/src/drainage.ts`): blue where water leaves the roof, red where it runs into an
open courtyard, against a wall or into a valley with a neighbouring roof. Flat and shed roofs drain
away from neighbours by default (the side with the most open edge).

**Warnings** (`roofingWarnings`): potential ponding (flat with no slope), slope below ¼ in 12
(IBC 2021 §1507: check the covering's approval), drainage into an open courtyard, toward a wall, or
into a valley between two roofs; missing overflow route (drains without scuppers or secondary
drains, or valleys and wall drainage with neither); missing wind-uplift engineering; a gable on a
roof that is not a rectangle; a covered courtyard (framing to engineer; drains required); no gutters
(information); roof insulated in both this and the insulation design, or coated in both this and
the weatherproofing design; a custom roof with no area entered.

With a roofing design the container exterior assembly's roof skin and drainage lines step aside
(`roofDesign` = 1) and the roof is taken off here only.

## 25. Foundations and floor connections (2026-12-21)

Construction estimating directive §11 (milestone 8). `Design.foundation`
(`packages/model/src/v4/foundation.ts`) holds the SYSTEM for the lowest level's containers
(concrete piers, continuous footings, a slab, grade beams on piers, piles), the SUPPORT POINTS, anchor
plates and bolts, floor bridges across wall removals, each container's factory floor (kept,
encapsulated or replaced; leveling), moisture and pest protection, and whether the foundation is
engineered. *Quantities → Foundation and floors* edits it.

**Allowance until specified.** Sizes, depths, bars, plates and bolts come from the engineer's
drawings. Without them the concrete and steel lines are gaps and the support count stands as an
engineering allowance. Until the foundation is documented as engineered every foundation line is
preliminary engineering: soil, wind, flood and frost depth are site facts Contain3r does not have.

**Support points** (`foundationSurvey`): four corner castings per ground container (one where
castings meet, with *Share corners*), plus intermediate supports along each long side (per project
or per container), plus extra supports entered. The six-container courtyard: 24, or 16 shared.
**Four corner supports are never assumed sufficient after structural modifications**: a container
with a wall removal, a large opening or a container stacked on it and no intermediate supports is
flagged (`corner-supports`); columns and intermediate supports in the structure design (§22) bring
concentrated loads that need extra supports (`concentrated-load`).

**Lines** (slot `foundation.system`, subject kind `foundation`):

- Piers: concrete cy = supports × (π r² or side²) × depth ÷ 46,656 + waste; form tubes (round);
  rebar lf = supports × bars × bar length.
- Continuous footings and grade beams, under the outline (outer and courtyard perimeter) or under
  every container wall (shared walls once): length, concrete = run × width × depth, continuous bars
  with stock length and laps.
- Slab: area (the containers' footprint; covered conditioned courtyards optionally), concrete, base
  course, thickened edge, vapour retarder rolls, mesh sheets or rebar at the spacing.
- Piles: count = supports, length per pile.
- Anchors: plates per support, plate steel lb = area × lb/sf, bolts; corner-casting clamps when the
  connection is a clamp.
- Moisture: ground cover sf and rolls. Pest: termiticide (area and perimeter), a physical barrier,
  or bait stations.

**Floors** (`container.subfloor`, every container): keep, encapsulate (gal = floor × coats ÷
coverage) or replace (removal sf, sheets = floor ÷ sheet area + waste, fasteners per sheet); leveling
compound bags from thickness and bag yield. **Floor bridges** (`join.bridge`, each wall removal):
length of the removal, steel plate lb = length × width × lb/sf, or a threshold or custom bridge.

With a foundation design the container assembly's four-corner anchor line steps aside.

**Warnings** (`foundationWarnings`): not engineered; corner supports only after modifications;
concentrated loads; stacked containers (loads at the castings, information); a kept factory floor
(check the insecticide treatment on the data plate, information); no ground vapour cover under
piers, piles or grade beams (information); no pest protection (information); a covered,
conditioned courtyard with no floor in the foundation.

## 26. Project estimate, change preview and alternatives (2026-12-22)

Construction estimating directive §14, §15 and the live change preview (milestone 9).
`projectEstimate()` (`packages/engine/src/estimate.ts`) is a pure function of a design, its takeoff
and the last products check. *Quantities → Construction estimate* shows it.

**One place for money.** The rate library's `rateSummary` (§20) works out every amount; the estimate
only sorts it. Each cent is in one line, one of 21 categories and one column (materials, labour,
equipment, contractors, fees and other). Tests check that every breakdown adds up to the total.

**Categories.** A takeoff item goes by its trade (steel to structural reinforcement, fabrication and
removed panels to cutting, coatings to corrosion protection, …). Rates for site preparation, HVAC,
mobilization, deliveries, engineering, inspections and permits keep their own category even when
priced on takeoff items. Contractors go by their trade.

**Unit prices for materials.** Rate kinds *Container purchase* and *Material (your unit price)* price
items without a live supplier. An item is priced once: by its approved product when that has a price,
else by the first unit price that names it. The rate-entry template lists the materials to buy, with
the rates empty.

**Unpriced is never $0.** `itemScope()` (`packages/catalog/src/matching.ts`) says what an item needs:
a product, a service, a member the engineer sizes, a choice; measurements and work priced by its hours
need no price of their own. An item counts as priced when it has a product price or unit price, when
you supply it, or when an included contractor's price covers its trade (for materials: only when that
price includes materials). The rest is listed with the reason. *Complete* means nothing is listed and
no counted item lacks part of its quantity.

**Changed quantities.** Product prices belong to the quantity that was checked. When the design
changes, the packs are counted again: `packs = ⌈quantity ÷ (purchased ÷ packs)⌉ × pack price`. Such
lines are marked *new quantity* and count as an estimate, because quantity breaks and minimum orders
are not checked again. Without a pack size (sheet goods bought by layout), or with another product
approved, the line is unpriced until the products are checked again.

**How sure.** Known = verified supplier prices + written quotes + catalog observations. Everything
else in the total is an estimate, allowance or historical price. Sources map to the directive's
classes: supplier API → verified; quotation → quote; price list, manufacturer, pricing provider →
catalog; earlier verified price → historical; user price → estimate.

**By container, room, opening.** An item's cost is shared among its takeoff records by
`required × (1 + waste)`. A record belongs to the containers it touches, in equal parts (a wall removal
or an opening in a shared wall: both). A container's share is split among its rooms by floor area;
furniture and fixtures go to the room they stand in. Lump sums, fees and tax belong to none and are
shown as such.

**Per finished living square foot**: total ÷ interior floor of the conditioned containers, at the
finished faces when there is an insulation design (§21).

**Trying changes.** A trial holds edits apart from the design (`EditorStore.startTrial`). The cost bar
compares the estimate before and after, also during a drag. *Apply* makes one undo step, *Cancel*
restores the design exactly, *Save as alternative* keeps the result beside it. Until applied, browser
storage, *Save to file* and *Save to server* hold the design without the tried changes.

**Alternatives** (`Design.alternatives`, at most 8) are whole designs with their own rates. The table
compares cost, living area, nominal R, engineering outstanding and price coverage, and marks a
comparison incomplete unless both sides are fully priced. *Price every alternative with this design's
rates* removes price differences from the comparison.

**Budget and revisions** (`Design.budget`, `Design.estimateHistory`, at most 100): a revision keeps the
totals and each approved product's pack price of that day, so later ones show which prices moved.

Tests: `packages/engine/test/estimate.test.ts` (hand-worked passage, $11,262.24),
`packages/editor-core/test/estimating.test.ts`, `tests/e2e/cost-dashboard.spec.ts`.

## 27. Construction checklist and contractor documents (2026-12-22)

**Checklist** (`packages/engine/src/checklist.ts`, *Quantities → Construction checklist*). A pure function of
the design and its takeoff. A task is listed only when the design calls for it: temporary supports and
wall cutting with cut steel, weld inspection with a welded connection, a thermal barrier with spray
foam. A task left out passes its own prerequisites on. Its open points are the warnings of the
design's own checks (structure, foundation, weatherproofing, roofing, insulation) or the design that is
still missing.

| Status | Meaning |
| --- | --- |
| Ready to start | the tasks before it are finished; it may still have open points |
| Waiting | a task before it is not finished |
| Done | ticked, no open points, nothing before it unfinished |
| Ticked, but something is unresolved | ticked with open points; does not release the next tasks |
| Not needed | the owner says so; not offered for tasks that need a professional |

Ticks and notes are `checklist` in the design file, one undo step each, never an approval. They belong to
the project: alternatives do not carry them.

**Construction schedules** (`packages/reports/src/construction.ts`, *Reports*). The estimate is the
dashboard's. Rules:

- *Ready for fabrication* holds only members with a section whose element is covered by an approved
  engineering document that nothing has invalidated. Every other member is listed under *UNRESOLVED: do
  not fabricate or order*, with the reason.
- Preliminary-engineering quantities are never in the takeoff's own table: they follow under *Do not
  order yet*.
- An item without a price says *No price*. The unpriced version has no money column and no cost section.
- A quote request never holds the owner's prices; preliminary work is asked for as a budget figure only.

## 28. Construction layers and inspector

`constructionLayers(doc, takeoff, elevations)` (`packages/engine/src/layers.ts`) turns the takeoff's records
into parts with a place in the model. Every part names the takeoff records it comes from, so the
inspector never has quantities of its own.

- A part's cost (`partCost`) is its share, by quantity, of each item's installed cost in the estimate. An
  item without a price gives "no price yet", never a guess.
- Quantities shown for a part are before waste; waste belongs to the purchase of the whole item.
- Beams, posts and opening frames that nobody has entered in the structure panel are drawn as
  **preliminary** at the place they are needed, with the engineer's review as an open point. Their drawn size
  is a symbol, not a member size.
