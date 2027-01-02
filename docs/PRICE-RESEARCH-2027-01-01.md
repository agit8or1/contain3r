# Price research of 2027-01-01

Read for the cost directive (sections 5 to 10). Four reports, as they were handed over. They were made by an AI agent that read the pages
through a tool that extracts text: open the page before quoting it word for word. "Suggested" figures are arithmetic on the
sources named, not published prices. What the program uses, and how, is in `packages/reports/src/costing/`.

## Interior finish

INTERIOR FINISH PRICES, US NATIONAL. Researched 2027-01-01.

**How this was read**
- Unless marked "snippet only" or "via", each figure comes from a page I opened. The fetch tool passes pages through a small extraction model, so spot-check a quote before showing it as verbatim. I read the NAHB PDF text directly.
- HomeGuide, Angi, HomeAdvisor, HomeServe and ConsumerAffairs refused the fetch (HTTP 403). They are not used in any suggested number.
- "Mid" = (low+high)/2, my arithmetic. The publishers do not state mids.
- Suggested low / typical / high = the average of the lows / mids / highs of the sources named, unless the item says otherwise. These are planning values that I derived, not published prices.

**Source notes**
- **HW = Homewyse.** All pages say "In May 2026 the estimated national average cost … starts at $X - $Y".
  - Includes labor, material, supplies, delivery, and setup typical of small local jobs.
  - Excludes sales tax, permits, and GC markup ("add 13% to 22%" if a GC supervises).
  - It is a modelled estimate. The line-item tables came back blank or as placeholders, so there is no labor/material split.
  - Small-job basis, so it may run high for a whole house (my inference).
- **Shared dataset.** Modernize, Fixr and Bob Vila print the same insulation ranges, so count them as one source. Modernize's LVP and laminate ranges also match HomeGuide's (snippet only). HomeAdvisor and Angi are one company.
- **Weak publisher.** LatestCost has no stated method and some of its pages contradict themselves. ThePricer mostly compiles other sites.

**URLs**
HW base is https://www.homewyse.com/services/ plus the file named in each item.
- [NAHB] "Cost of Constructing a Home-2024", 2025-01-20: https://nahb.org/-/media/AB4EFC742624475A97A0A62189986FF8.ashx
- [MOD-F] Modernize flooring installation cost, updated 2026-08-12: https://modernize.com/flooring/installation-cost
- [MOD-I] Modernize insulation cost guide, updated 2026-08-12: https://modernize.com/insulation/cost-guide
- [MOD-S] Modernize spray foam, updated 2026-08-12: https://modernize.com/insulation/types/spray-foam
- [BD] BuildDirect (a flooring seller), 2026-08-18: https://www.builddirect.com/blogs/expert-advice-on-flooring/how-much-does-new-flooring-cost
- This Old House:
  - [TOH-P] painting, 2026-04-20: https://www.thisoldhouse.com/painting/interior-painting-cost
  - [TOH-F] flooring, 2026-06-05: https://www.thisoldhouse.com/flooring/flooring-cost
  - [TOH-V] vinyl plank, 2026-06-05: https://www.thisoldhouse.com/flooring/cost-to-install-vinyl-plank-flooring
  - [TOH-S] spray foam, 2026-11-12: https://www.thisoldhouse.com/roofing/spray-foam-insulation-cost
  - [TOH-T] shower tile, 2025-12-12: https://www.thisoldhouse.com/bathrooms/shower-tile-installation
  - [TOH-R] shower remodel, 2026-06-01: https://www.thisoldhouse.com/bathrooms/shower-remodel-cost
  - [TOH-E] epoxy, 2026-03-13: https://www.thisoldhouse.com/flooring/epoxy-floor-cost
- Fixr:
  - [FX-D] drywall, 2025-01-31: https://www.fixr.com/costs/drywall-installation
  - [FX-S] subfloor, 2025-01-31: https://www.fixr.com/costs/subfloor-repair
  - [FX-I] insulation, 2026-01-29: https://www.fixr.com/costs/home-insulation
- Inch Calculator (titles say 2027, but the content is from 2023):
  - [IC-D] drywall, 2023-10-05: https://www.inchcalculator.com/drywall-cost-guide/
  - [IC-P] painting, 2023-10-05: https://www.inchcalculator.com/room-painting-cost-guide/
  - [IC-V] vinyl, 2023-08-16: https://www.inchcalculator.com/how-much-does-it-cost-to-install-vinyl-flooring/
  - [IC-T] shower tile, 2023-07-18: https://www.inchcalculator.com/cost-to-tile-shower/
- [BV-I] Bob Vila insulation, modified 2022-07-29: https://bobvila.com/articles/insulation-cost
- [EST] USA Estimators, metadata 2026-11-23: https://estimators.us/drywall-installation-cost/
- [NED] Nedes Estimating, 2026-06-25: https://nedesestimating.com/drywall-installation-cost/
- [IT] inspectandtest.net, 2026-11-26 ("common contractor pricing patterns", no survey): https://inspectandtest.net/guides/drywall-installation-cost/
- [OP] originalpricing.com, Home Depot shelf prices checked 2026-11-24: https://originalpricing.com/drywall-price/
- ThePricer:
  - [TP-M] metal framing, 2026-11-08: https://www.thepricer.org/metal-framing-cost/
  - [TP-B] baseboards, 2026-10-05: https://www.thepricer.org/baseboards-cost/
- [TDH] Today's Homeowner metal studs, 2025-09-03: https://todayshomeowner.com/general/cost/how-much-do-metal-studs-cost/
- LatestCost:
  - [LC-P] new drywall paint, 2026-01-20: https://latestcost.com/cost-paint-drywall-pricing/
  - [LC-T] trim, 2026-09-30: https://latestcost.com/trim-price-per-foot-materials-installation/
  - [LC-R] rigid foam, 2026-10-03: https://latestcost.com/rigid-foam-insulation-cost-per-square-foot/
  - [LC-W] shower waterproofing, 2026-09-28: https://latestcost.com/cost-waterproof-shower-size-project-scope/
- [GOR] Gordian/RSMeans insulation updates, Oct 2026 entry: https://www.gordian.com/resources/insulation-cost-updates
- [DG] D and G Flooring, 2026-08-25: https://dgfloors.com/epoxy-floor-on-plywood/
- [TT] Thumbtack trim, 2026-12-11: https://www.thumbtack.com/p/trim-installation-cost

#### ITEMS

**1. Partition framing, wood 2x4 @16" o.c., no drywall, installed, per sf of wall**
- HW cost_to_frame_interior_wall.html: $3.88–6.62. Includes double top plate, blocking, one corner per 100 sf, fasteners and lumber for openings.
- Snippet only: HomeGuide $11–32/lf installed, of which labor $7–13/lf (https://www.homeguide.com/costs/cost-to-frame-a-wall). Angi $7–12/sf (https://www.angi.com/articles/cost-to-frame-house.htm).
- Rejected: LatestCost interior framing (its table and text contradict each other).
- SUGGEST 3.88 / 5.25 / 6.62. Mid = (3.88+6.62)/2. An 8 ft wall = ×8 = $31.04 / 42.00 / 52.96 per lf.
- WEAK: only one page could be read.

**2. Lining an exterior wall from inside, per sf of wall, installed**
- a) Furring strips: HW cost_to_install_furring.html $2.69–3.21. SUGGEST 2.69 / 2.95 / 3.21. Single source. Per a search summary (not confirmed on the page), the basis is 1" strips at 16" o.c., so it is not a free-standing stud wall.
- b) Metal studs, framing only:
  - TDH: 25-ga non-load-bearing $3.50–5.00 installed; material only $2.00–2.50.
  - TP-M: $4–7 per sf of wall face, citing White Rock Contracting.
  - TP-M also relays Angi: $7–14 per project (material $2–4, labor $5–10). Not used.
  - SUGGEST 3.75 / 4.88 / 6.00. Lows (3.50+4)/2, mids (4.25+5.50)/2, highs (5+7)/2. MEDIUM.

**3. Ceiling furring/framing, per sf**
- No readable source prices this separately.
- SUGGEST the item 2a wall furring figures as a labelled proxy: 2.69 / 2.95 / 3.21. VERY WEAK. Overhead work may cost more, but I found no sourced factor for furring.

**4. Drywall hang + tape + finish, unpainted, per sf of board, installed**
- HW cost_to_install_drywall.html: $2.26–2.69. 1/2" 4x8 board, tape, bead, compound. Finish level not confirmed.
- EST: $1.60–3.75 for Level 4. Stages: hang 0.40–1.00, tape 0.40–1.05, sanding/cleanup 0.15–0.35, materials 0.50–0.85, overhead/profit 0.15–0.50.
- NED: Level 4 $1.50–2.75. Labor only $1.00–2.70. Ceilings $2.00–4.50.
- IT: Level 4 walls $2.00–3.50. Ceilings $2.50–4.50. Hang only $0.75–1.50.
- FX-D: $1.50–3.50; standard board $1.50–2.50. Labor only $1.15–3.00. Its labor stages include "sanding and priming", so watch for overlap with item 5.
- IC-D: $1.50–3.50 (2023).
- SUGGEST walls 1.84 / 2.51 / 3.17, from HW, EST, NED and IT (the 2026 pages). Lows 7.36/4, mids (2.475+2.675+2.125+2.75)/4, highs 12.69/4. GOOD.
- SUGGEST ceilings 2.25 / 3.38 / 4.50, from NED and IT. MEDIUM.
- Sheet, material only, 1/2" USG UltraLight (OP; one Home Depot store, Austin TX 78723, NOT national):
  - 4x8: $16.68, or $14.18 for 34+ (÷32 = $0.52 / $0.44 per sf).
  - 4x9: $16.74, or $14.23 for 34+ (÷36 = $0.47 / $0.40 per sf).
  - Other 4x8 figures: EST $12–16 "near gypsum plants"; NED $10–20.
  - SUGGEST 4x8 12 / 16.68 / 20 (EST low, OP single-sheet price, NED high). 4x9: 16.74, single source.

**5. Painting new drywall, per sf of painted surface, installed**
- HW cost_to_paint_wall.html: $1.29–2.78. Two coats of paint-and-primer-in-one. No separate primer coat is specified.
- TOH-P: walls $1–2, ceilings $1–2.50, per sf of surface.
- LC-P (specific to new drywall): paint and primer 0.80/1.50/2.25; labor 0.70/1.10/1.70; ceilings 0.40/0.90/1.40. Unclear whether the lines add up or overlap.
- IC-P: $1.50–3.00 (2023).
- SUGGEST walls 1.15 / 1.77 / 2.39, from HW and TOH-P. Lows 2.29/2, mids (2.035+1.50)/2, highs 4.78/2. MEDIUM; may understate a true separate primer coat.
- Ceilings: 1.00 / 1.75 / 2.50 (TOH-P only).
- Labor only: 0.70 / 1.10 / 1.70 (LC-P only). WEAK.

**6. Flooring installed, per sf**
- Sheet vinyl (economy)
  - HW cost_to_install_sheet_vinyl_flooring.html $3.78–5.25. MOD-F $2–10. Labor only, IC-V: $0.50–2.50 (2023).
  - SUGGEST 2.89 / 5.26 / 7.63. MEDIUM.
- Laminate
  - HW cost_to_install_laminate_flooring.html $6.91–11.81, INCLUDES underlayment. BD $5–12 (material 2.47–4.59; labor 2–3, citing Home Depot). MOD-F $4–14.
  - SUGGEST 5.30 / 8.95 / 12.60. Lows 15.91/3, mids 26.86/3, highs 37.81/3. GOOD. At these prices laminate is not clearly an "economy" floor; sheet vinyl is.
- LVP (standard)
  - BD $5–12 (material 2.45–5.79; labor 3–5, citing Home Depot). MOD-F $4–16.
  - TOH-V: material $3–10, labor $3–10; its 1,000 sf example is $6,000–20,000. IC-V $3–11 (2023).
  - HW cost_to_install_vinyl_tile_flooring.html $9.16–13.63 is 4.5 mm vinyl TILE, not plank. Not used.
  - SUGGEST 4.50 / 9.25 / 14.00, from BD and MOD-F. MEDIUM.
- Engineered wood (premium)
  - HW cost_to_install_engineered_wood_floor.html $7.89–12.79. BD $8–20 (material 3.45–8.49). MOD-F $7–20.
  - SUGGEST 7.63 / 12.61 / 17.60. Sums 22.89, 37.84, 52.79, each ÷3. GOOD.
- Ceramic/porcelain floor tile
  - HW cost_to_install_tile_floor.html $16.38–20.21, 12x12 glazed ceramic including backer board. MOD-F $10–31.
  - TOH-F $11–39. Not used: that page's cost tables contradict each other.
  - SUGGEST 13.19 / 19.40 / 25.61. MEDIUM.

**7. Underlayment, per sf**
- MOD-F: $0.50–3.50 installed, "usually included in installation quotes".
- TOH-V: about $0.50, only for thin planks (basis not stated).
- TOH-F: $3.40–5.30, material + installation.
- HW cost_to_install_underlayment.html: $4.38–5.27, type not specified.
- SUGGEST as part of a flooring job 0.50 / 2.00 / 3.50 (MOD-F only). As a separate job 3.89 / 4.59 / 5.29 (HW and TOH-F).
- Do not add it to laminate if the HW-based figure is used. WEAK.

**8. Trim, per lf**
- Baseboard installed, NOT painted
  - HW cost_to_install_baseboard.html $8.96–13.71. TP-B $6–14. LC-T $3–14, average $7.
  - Relayed by TP-B: HomeGuide $6–9; Angi $5.70–9, labor $5–7.75; Lowe's 3-1/4" primed MDF at $11.52 per 8 ft = $1.44/lf material.
  - Calculated: 5.99 / 9.45 / 13.90. Sums 17.96, 28.335 (LC-T at its stated average of 7), 41.71, each ÷3.
- Painting baseboard
  - HW cost_to_paint_baseboards.html $2.30–4.88, two coats with prep. LC-T $1–5. Average 1.65 / 3.30 / 4.94.
- SUGGEST baseboard installed + painted 7.64 / 12.74 / 18.84 (sum of the two). MEDIUM, wide spread.
- Scale check, TT (job price; scope of quotes varies): baseboards, 81–160 lf, $816–1,124. At 160 lf that is $5.10–7.03/lf, so long runs may sit near the low end. Painting adds "about 16%".
- Door casing, unpainted
  - HW cost_to_install_door_casing.html $7.92–12.14, 2-1/4" primed MDF. LC-T $4–18, average $9.
  - SUGGEST 5.96 / 9.52 / 15.07.
- Window casing, unpainted
  - HW cost_to_install_window_casing.html $9.94–15.26. LC-T as above.
  - SUGGEST 6.97 / 10.80 / 16.63.
- Painting casing: HW cost_to_paint_trim_molding.html $1.60–3.39, mid 2.50.
- No source gives a price per opening. Use lf from the takeoff.

**9. Insulation, per sf**
- Fiberglass batt, wall
  - HW cost_to_install_batt_wall_insulation.html: R-11, $1.67–2.76 installed.
  - HW cost_to_install_wall_insulation.html: R-19, $1.87–3.03 installed.
  - HW cost_to_install_batt_ceiling_insulation.html: ceilings $2.65–4.03.
  - FX-I, MOD-I and BV-I: $0.30–1.50 (one dataset; the pages do not say whether labor is included).
  - GOR: $0.66/sf, Q4 2026 national average index. The page does not state scope; a search summary called it material only.
  - NO source read prices R-13 or R-15.
  - SUGGEST 1.67 / 2.22 / 2.76, labelled "R-11 price, used for R-13". For R-15, no sourced figure. MEDIUM.
- Mineral wool batt
  - FX-I and MOD-I: $1.40–2.10 (same dataset, scope not stated).
  - SUGGEST 1.40 / 1.75 / 2.10. WEAK. It comes out below the HW fiberglass figure, so the two are not on the same basis. Do not rank one against the other with these.
- Closed-cell spray foam, per board foot
  - MOD-S $1.00–1.50 (3.5" = $3.50–5.25/sf). TOH-S 1" = $1.25–2.90, 2" = 2.50–5.80, 3" = 3.75–8.70; the same page also says $1.25–1.50/sf. BV-I $1–2 (2022).
  - SUGGEST 1.13 / 1.66 / 2.20, from MOD-S and TOH-S. MEDIUM. Minimum charges on small jobs are not included.
- Rigid foam board
  - HW cost_to_install_rigid_insulation.html: 1" foil-faced, R-6, $2.26–3.77 installed.
  - LC-R: $1.50–4.50 installed, average 2.75, thickness not stated; labor 0.75–2.50; material only EPS 0.25–0.60, XPS 0.50–1.00, polyiso 0.60–1.20.
  - MOD-I: $0.25–2 per board foot, scope not stated.
  - SUGGEST for 1" installed 2.26 / 3.02 / 3.77 (HW only). No sourced installed price for a second inch. Do NOT multiply the 1" price by thickness, because that would repeat the labor.

**10. Floors, per sf**
- Subfloor panel installed
  - HW cost_to_install_subfloor.html $4.13–6.33, 23/32" T&G OSB, glued and screwed over existing joists.
  - FX-S plywood $3.75–6 in the text, but $2.75–6 in its table.
  - MOD-F $2.20–4.75 for replacement; "$1.50 to $7" for new plywood only. Not used.
  - SUGGEST 3.94 / 5.05 / 6.17, from HW and the FX-S text. MEDIUM; HW is OSB, not plywood.
- Epoxy on existing plywood
  - DG: $8–15 professionally installed; DIY materials $3–8.
  - TOH-E: $3–12 professional, DIY $2–5, but CONCRETE only.
  - SUGGEST 8 / 11.50 / 15. WEAK: single source, a retailer blog.
- Clear sealer on plywood: no source. TOH-E's sealer prices ($0.85–1.15 acrylic, $0.95–1.10 polyurethane) are for concrete/epoxy floors. Do not present them as plywood prices.

**11. Shower, per sf**
- Wall tile installed
  - HW cost_to_install_wall_tile.html $11.48–21.27. HW cost_to_install_bathroom_ceramic_tile.html $17.22–21.37. Both 12x12 glazed ceramic with backer board work in scope.
  - TOH-T: average $17.30 for a professional tiler; labor $10–15; setting materials $1.37.
  - IC-T: $20–30 installed; labor $2–16; backer board $5–6 (2023).
  - SUGGEST 11.48 / 18.30 / 30.00. Low = HW wall tile. Typical = (HW bathroom mid 19.295 + TOH-T 17.30)/2. High = IC-T. MEDIUM.
- Waterproofing membrane, add-on
  - TOH-R "may add $1–$4". IC-T $1–2 (2023). LC-W liquid $4–10, sheet $6–15 installed.
  - SUGGEST 1.00 / 2.50 / 4.00 (TOH-R only). WEAK: sources differ by several times; LC-W would put sheet systems far higher.

**12. Whole-house benchmark**
- NAHB 2024 survey (national, 41 usable builder responses, average 2,647 sf finished). Builder's cost including labor, subs and materials. Overhead and profit are listed separately, so they are not in these figures. NAHB itself warns it is "not a perfect tool for estimating costs for a particular house".
- Total interior finishes $103,391 (24.1% of construction cost).
- Per sf of FLOOR (÷2,647, my arithmetic; NAHB publishes only dollars and shares):

| Line | $ | $/sf floor |
|---|---|---|
| Insulation | 6,992 | 2.64 |
| Drywall | 13,962 | 5.27 |
| Interior trims, doors, mirrors | 12,920 | 4.88 |
| Painting | 11,150 | 4.21 |
| Flooring | 15,388 | 5.81 |
| *Subtotal, these five* | *60,412* | *22.82* |
| Lighting | 5,392 | 2.04 |
| Cabinets, countertops | 19,056 | 7.20 |
| Appliances | 7,499 | 2.83 |
| Plumbing fixtures | 7,922 | 2.99 |
| Fireplace | 2,378 | 0.90 |
| Other | 732 | 0.28 |
| **Total** | **103,391** | **39.06** |

- Use it as a cross-check, not a rate. Partition framing is not in it (framing is a separate NAHB stage). It is one average, so there is no sourced low or high. Compare only the same lines, because cabinets, appliances and fixtures are in the $39.06.

#### WEAKEST ITEMS (show as provisional)
- No direct source: ceiling furring (3), R-13/R-15 batts, clear sealer on plywood, extra inches of rigid foam, casing per opening.
- Single usable source: wood partition framing (1), furring (2a), in-job underlayment (7), 1" rigid foam (9), epoxy on plywood (10), painting labor only (5), waterproofing (11).
- Scope not stated by the publisher: mineral wool (9).
- Best supported: drywall walls (4), laminate and engineered wood (6), NAHB benchmark (12).

**To close the gaps:** a paid cost book (RSMeans, or Craftsman's National Construction Estimator) would cover framing, ceiling furring and R-13/R-15. I searched for Craftsman's unit prices and found none published openly.

## Containers, steel, delivery and crane

### US price research: containers, steel fabrication, delivery, crane (read 2027-01-01)

**How it was read**
- Web pages were read through WebFetch, which returns quotes extracted by a small model. I did not see the raw HTML. Spot-check a quote before printing it as verbatim.
- I read the Utah, Maryland, INDOT and Crane Guys files directly.
- "Snippet only" means I saw it only in a search result and did not confirm it on the page. Do not cite those as sources.
- Could not be read: HomeGuide, Angi, Aztec Container, Bigge, eBay, Nerdbot and the Conexwest product pages (403); container-news.com (redirect loop); shippingcontainer.us.com (TLS error).

**Main gaps:** I found no usable US price for side-wall removal, opening framing per ft, seam joining, weld per inch, edge grinding/priming, or multi-container delivery.

#### SOURCES

##### A. Containers
**A1. Container One**, "How Much Does a Shipping Container Cost? Complete 2026 Price Breakdown", 2026-03-24, continental US, **delivery INCLUDED**
https://containerone.net/blogs/news/how-much-does-a-shipping-container-cost-complete-2026-price-breakdown

| Size | One-trip | Cargo-worthy (CW) | Wind/watertight (WWT) | As-is | Multi-trip |
|---|---|---|---|---|---|
| 20 std | $3,500–5,500 | $2,800–4,000 | $2,000–3,200 | $1,200–2,200 | $2,500–3,800 |
| 40 std | $4,500–7,500 | – | $2,800–4,200 | – | $3,200–4,800 |
| 40 HC | $5,000–8,000 | – | $3,500–5,500 (labelled multi-trip/WWT) | – | – |

- Excludes site prep, permits and modifications. Remote inland sites: delivery component of $500–1,500 added.
- Modification line on the same page: "Windows and man door cut-outs: $500–$2,000 per opening".

**A2. Container One product pages** (same company as A1, undated). Both say delivery is included for the ZIP entered, but no ZIP was set, so treat the basis as unresolved. Both were backordered.
- 40HC one-trip: $3,950 sale (regular $4,050). This is below A1's own range. https://containerone.net/products/40-ft-shipping-container-high-cube-1-trip-40hc1trip
- 40HC CW: $2,950 sale (regular $3,050). https://containerone.net/products/40-high-cube-cargo-worthy-40hccw

**A3. SC Express**, "2026 Shipping Container Pricing Guide", updated Feb 2026, "national averages for Q1 2026", **BEFORE delivery**
https://sc-express-omega.vercel.app/blog/pricing-guide

| Size | WWT | CW | One-trip |
|---|---|---|---|
| 20 std | $1,100–1,800 | $1,500–2,400 | $2,400–3,200 |
| 40 std | $1,300–2,200 | $1,800–2,800 | $3,000–4,200 |
| 40 HC | $1,400–2,400 | $2,000–3,200 | $3,200–4,800 |
| 45 HC | $2,000–3,000 | $2,500–3,800 | "Rare" |

- It also says delivery can add $1,000–2,000 for a 40 ft container shipped 500 miles.
- Caution: the site sits on a vercel.app address, and the column headers ran together, so the grades were inferred from the order "WWTCWOne-Trip". Check by eye.

**A4. Eveon Containers**, "Shipping Container Cost: 2026 Prices", 2026-12-30 (data credited to its Market Monitor, May 2026), nationwide, delivery basis not stated
https://www.eveoncontainers.com/en-US/news/market-insights/how-much-does-a-shipping-container-cost
- Used, all grades mixed: 20 ft average $1,786 (range $999–4,900); 40 ft average $2,187 ($1,349–4,900); 40HC average $2,288.
- One-trip: 20 ft $3,000–6,000; 40 ft $4,500–8,000.

**A5. Container xChange**, "Shipping container cost guide for smart 2025 purchases", edited 2025-03-16. Not labelled as US; delivery not stated.
https://www.container-xchange.com/blog/shipping-container-price/
- Used / new: 20 ft $1,500–3,000 / $2,500–5,000; 40 ft $2,000–4,500 / $3,500–6,500; 40HC $2,500–5,000 / $4,000–7,000.

**A6. Conexwest**, "High-Cube Shipping Container Rental & Sale Cost Compared", undated, "estimates", **condition not stated**
https://www.conexwest.com/blog/highcube-shipping-container-rental-sale-cost-compared
- 20HC $7,000; 40HC $5,295; 45HC $9,000; 40HC open side $14,549 (with post $13,000).

**Snippet only:** Conexwest refurbished 20 ft from $3,650; Conexwest used 45HC from $2,295 before delivery; Cascade 45HC used $4,295 (page now gone); eBay Miami 45HC one-trip $8,800.

##### A-extras: inspection, paint, floor, rust
- **Inspection: snippet only.** Conexwest, licensed surveyor, $150 (page 403). A search summary credited On-Site Storage with $200–300, but the page I opened had no such figure. Do not use it.
- **LatestCost**, "How Much Does It Cost to Paint a Shipping Container? 2026", updated 2026-10-15, national, generic cost guide. https://latestcost.com/how-much-does-it-cost-paint-shipping-container/
  - Professional exterior, low/avg/high: 20 ft $500/950/1,500; 40 ft $900/1,600/2,500; $1.50/2.75/4.50 per sf.
  - Covers washing, spot sanding, primer where needed and topcoat.
  - Including the roof can add $150–450 (20 ft) or $300–800 (40 ft). Contractor minimum $300–600.
  - Rust treatment and minor patching: $50/200/600. Rust across several panels: adds $200–800 or more. Excludes major metal replacement.
- **Conexwest** (one company, two undated pages)
  - "$1,500–$4,000 professionally", size not stated. https://www.conexwest.com/blog/much-cost-modify-shipping-container-2025-real-numbers-breakdown
  - "Published guides list approximately $1,800 to $5,500" for a 40 ft. This is second-hand; the top end reflects rust repair and marine coating. https://www.conexwest.com/blog/painting-a-shipping-container
- **DG Floors** (one company, two pages, both 2026-05-28)
  - https://dgfloors.com/container-flooring/
    - Replace a 20 ft floor (160 sf): $400–900 materials plus 4–8 labor hours (labor not priced).
    - Marine-ply subfloor: 20 ft $400–700 materials + 4–6 h; 40 ft $800–1,400 + 8–12 h.
    - Sealing 160 sf: $80–160 primer and topcoat, material only.
    - Apitong sheet $145–220; marine ply $58–85.
  - https://dgfloors.com/shipping-container-flooring/
    - Remove and replace with a finish floor: $10–18/sf. Seal and cover: $3–6/sf total.
    - Plywood overlay: $4–8/sf. Sealer product: $0.50–1.00/sf.
    - Inconsistent: it also gives $4,000–7,500 for 320 sf, which is $12.50–23.44/sf.

##### B. Fabrication
**Welder rates**
- **IBISWorld**, "Welding Services in the US Procurement Price": benchmark $95/h for 2026. https://ibisworld.com/united-states/procurement/welding-services/49776185/
- **homeyou**, "How Much Do Welders Cost in 2026?", 2026-12-07: $58–128/h; steel $0.42–0.83/lb. Its weld price is "$2 to $7" per "Inch/Foot", so **the unit is ambiguous and unusable**. https://www.homeyou.com/welders-cost
- **LatestCost**, "Welding Cost Per Hour", updated 2025-12-18: labor $40/70/120 per h. Its own examples do not add up. https://latestcost.com/welding-cost-per-hour-price-u-s-projects/
- **GetCostIdea**, "Mobile Welders Cost 2026", no date, **second-hand**. https://getcostidea.com/?p=21300
  - Iron Trail (TX): $100/h, $150 minimum.
  - Garden State (NJ): $145/h, 5 h minimum for mobile work.
  - Iron FX (AZ): about $75–150/h plus a trip charge.
  - Repeats Angi/HomeAdvisor at $60–125/h (those two should count as one dataset).
- **Guy's Welding Service**, Everett WA (Thumbtack; reviews from 2017, so old): shop $75/h with $40 minimum; mobile $125/h with 1 h minimum. https://www.thumbtack.com/-Everett-WA/service/3114042
- **Expert Welder @ GKF**, Commerce City CO (Thumbtack; latest review 2019, so old): $150/h plus $300 mobile/shop fee; metal and consumables extra. https://www.thumbtack.com/-Commerce-City-CO/service/2408148
- Do not use InvoiceQuickly ($95 shop, $120 field): the page says its rates are illustrative.
- Snippet only: a Southern California welder at $155/h with 8 h minimum (form withdrawn).

**Openings in container walls** (Conexwest, one company, undated)
- "$50–$100 per linear foot for precision cutting". Windows: "$200–$500 in labor per opening plus window costs". Exterior door $800–1,200 installed. Same URL as the "much-cost-modify" page above.
  - **Internal conflict:** a 3×4 ft window has a 14 ft perimeter. 14 × $50–100 = $700–1,400, well above its own $200–500 labor figure.
- Personnel door installed $1,200–2,500 basic, $2,500–4,000 premium. Window installed $800–1,500 basic, $1,500–3,000 premium. https://www.conexwest.com/blog/shipping-container-modifications-complete-guide
- Container One man door, $1,050.35: door and steel frame, product only. The buyer cuts and welds. https://containerone.net/products/man-door

**Steel**
- **Gordian**, "What the Data Says: Steel Price Updates", 2026-10-13, national: structural steel $2,721.31/ton (Oct 2026), $2,660.55 (Jul), $2,519.61 (Apr), $2,343.93 (Jan). The page does not say it covers erection; treat as material. https://www.gordian.com/?p=11640
- **Maryland SHA**, steel price adjustment memo, 2026-08-03: "Fabricated Structural Steel" $69.75/cwt for July 2026 ($0.6975/lb). It is an escalation index and equals the bearing-pile price every month, so **do not use it as a fabricated cost**. https://roads.maryland.gov/OOC/Steel.07.2026.pdf
- **INDOT** BDA 407-01 (2026-02-17) and its bid spreadsheet, Indiana bridge pay item "Structural Steel". My calculation from the rows, 2025 lettings:
  - All 31 bids: min $2.40, median $3.72, max $20.02/lb. The 8 low bids: $2.40, $3.34, $8.58.
  - The smallest 2025 low-bid job was 34,971 lb, at $8.58/lb. The file holds no small jobs.
  - The documents I read do not say whether erection is included.
  - https://secure.in.gov/indot/doing-business-with-indot/files/BDA-407-01-Structural-Steel-Pricing.pdf
  - https://secure.in.gov/indot/doing-business-with-indot/files/BDA-407-01-Structural-Steel-Spreadsheet.xlsx
- **Steel and Pipes**, 4×4×1/4 tube, 24 ft, $317.92, 12.21 lb/ft: $13.25/ft, $1.08/lb. Material only, sold out, footer 2022. Weak. https://core.steelandpipes.com/products/tube-blk-1-4-x-sq-4-x-24

**Weld inspection**
- **Utah DFCM**, Capital Project Code & Special Inspections Rates, updated 2026-07-08: CWI $85/h; steel/welding special inspector $85/h; UT $125/h; MT $114/h. Overtime 1.5×; drive time at the hourly rate; $0.725/mile. No minimum stated. https://dfcm.utah.gov/wp-content/uploads/DFCM-Capital-Project-Code-Special-Inspections-Rates-7.8.26.pdf
- Payscale, ZipRecruiter and Rigzone figures are wages, not billing rates.

**Scrap**
- **MeltValue**, "Scrap Steel Price Today", updated 2027-01-01, US yards, per net ton: light iron/sheet $103–162; unprepared $110–210; prepared $128–231. The page moves daily, so store the read date. https://meltvalue.com/scrap-steel-price

##### C. Whole side wall removed, with reinforcement
**No usable US figure.**
- Conexwest's page on exactly this service gives no price. https://www.conexwest.com/blog/conjoined-shipping-containers-side-removed-wall-system
- Snippet only, not for use: a Czech seller at €260 for cutting only; an unverified blog at $1,500–5,000 (page now 404).
- The Conexwest open-side price is for a different product. Do not use the difference as a removal cost.

##### D. Delivery and crane
**Delivery**
- **Conexwest**, "How Much Does Shipping Container Delivery Cost?", undated: within 50 mi $300–800; 50–200 mi $800–1,800; long or special $1,800–3,500+. https://www.conexwest.com/blog/how-much-does-shipping-container-delivery-cost
- **Conexwest**, glass-walls page, undated: delivery $2–5/mile; crane service $1,000–5,000. https://www.conexwest.com/blog/shipping-container-glass-walls-features-dimensions-addons-costs
- **Discover Containers**, updated 2023-01-18: $2–5/mile plus possible equipment fees. https://www.discovercontainers.com/?p=1590
- **Unanswered.io**, 2026-11-19, second-hand. https://unanswered.io/guide/cost-to-move-20ft-shipping-container
  - Container Movers: $5 per loaded mile; empty 20 ft under 200 mi $600–1,200; crane $1,500–4,000 per end.
  - UPNGO (2025): tilt-bed or flatbed $400–2,000.
- **LatestCost**, moving a 40 ft, 2026-03-02: delivery/collection $250/1,000/3,000; crane or forklift $300/1,500/4,500. https://latestcost.com/?p=61231
- **Shipped.com**, 2017: 20 ft tilt bed $3–4 per loaded mile. Too old. https://shipped.com/blog/cost-effective-shipping-container-transport/

**Crane with operator.** Both articles quote company rate sheets second-hand, and **both use the North Texas sheet, so count it once**.
- **Buildermuse**, "Mobile Crane Rental Cost in 2026", 2026-10-30. https://buildermuse.com/commercial/mobile-crane-rental-cost-per-day-2026/
  - North Texas (2025 sheet): 23 t $155 (3 h min); 30 t $175 (4 h); 40 t $205 (4 h). Travel both ways, 7% fuel, road permit $52–65.
  - Limehouse SC (undated): 12 t $145; 22 t $185; 40 t $200; all 4 h min; 8% fuel.
  - Dependable, Sacramento (undated): 22 t $265 (1 h); 40 t $285 (2 h).
  - Streamline CO (Jan 2025): 45 t $220, 1 h on site plus travel.
- **ThePricer**, "How Much Does Crane Rental Cost?", 2026-11-08. https://www.thepricer.org/crane-rental-cost/
  - Pennsylvania 40 t $211 (4 h). Harmon MT: 23 t $180 (2 h), 40 t $210 (3 h), operator not stated.
  - Rigger/signal person $95/h with 4 h min (North Texas), or $125/h (C.O.I.).
- **The Crane Guys** (Los Angeles area), 2024 sheet: minimums only, no prices. 22 t 3 h; 40 t 4 h; flatbeds 4 h. https://craneguys.com/wp-content/uploads/crane-rental-rates-2024.pdf
- Beem (2026-06-16) says its $150–900/h covers bare rental, so I left it out.

#### SUGGESTED LOW / TYPICAL / HIGH
These are my arithmetic, not published values. Unless noted, low = lowest low, high = highest high, typical = mean of range midpoints.

**Containers, excluding or not stating delivery.** Do not mix with the delivered table in A1.

| Item | Low | Typical | High | Arithmetic / flag |
|---|---|---|---|---|
| 20 std one-trip | 2,400 | 3,683 | 6,000 | (2,800+3,750+4,500)/3; A3, A5, A4; wide |
| 40 std one-trip | 3,000 | 4,950 | 8,000 | (3,600+5,000+6,250)/3; wide |
| 40HC one-trip | 3,200 | 4,750 | 7,000 | (4,000+5,500)/2; A3, A5 |
| 20 std CW | 1,500 | 1,950 | 2,400 | A3 only |
| 40 std CW | 1,800 | 2,300 | 2,800 | A3 only |
| 40HC CW | 2,000 | 2,600 | 3,200 | A3 only; A2 at $2,950 falls inside |
| 45HC CW | 2,500 | 3,150 | 3,800 | A3 only |
| 20 std WWT | 1,100 | 1,618 | 1,800 | (1,450 + Eveon used avg 1,786)/2; range from A3 |
| 40 std WWT | 1,300 | 1,969 | 2,200 | (1,750+2,187)/2; same |
| 40HC WWT | 1,400 | 2,094 | 2,400 | (1,900+2,288)/2; same |
| 45HC WWT | 2,000 | 2,500 | 3,000 | A3 only |

- **Delivered basis (A1 only), midpoints:** 20 std one-trip 4,500, CW 3,400, WWT 2,600, as-is 1,700; 40 std one-trip 6,000, WWT 3,500; 40HC one-trip 6,500, multi-trip/WWT 4,500. If you use these, **do not add a delivery line**.

**Other items**

| Item | Low | Typical | High | Arithmetic / flag |
|---|---|---|---|---|
| Repaint 20 ft, each | 500 | 950 | 1,500 | LatestCost; single source |
| Repaint 40 ft, each | 900 | 2,625 | 5,500 | (1,600+3,650)/2; second source is second-hand; wide |
| Repaint per sf | 1.50 | 2.75 | 4.50 | LatestCost; single |
| Floor sealing per sf, material | 0.50 | 0.75 | 1.00 | DG Floors; single |
| 20 ft floor replacement, material | 400 | 650 | 900 | DG Floors; single; add 4–8 h labor |
| Rust spot repair, per job | 50 | 200 | 600 | LatestCost; single; not per patch |
| Welder, shop/general per h | 58 | 95 | 128 | homeyou range; IBISWorld as typical |
| Welder, mobile per h | 75 | 119 | 150 | (100+145+112.50)/3; second-hand |
| Mobile minimum charge | 125 | 150 | 725 | 1×125; 150; 5×145; median; wide |
| Wall cutting per lf | 50 | 75 | 100 | Conexwest; single; conflicts with its per-opening figure |
| Cut-out per opening | 200 | 800 | 2,000 | (350+1,250)/2; scopes differ; wide |
| Structural steel, material per lb | – | 1.36 | – | 2,721.31/2,000; Gordian |
| Structural steel, bridge bids per lb | 2.40 | 3.72 | 8.58 | INDOT 2025: min, median of all bids, highest low bid; I left out the $20.02 bid; likely too low for a small job |
| CWI per h | – | 85 | – | Utah; single; 8 h = $680 |
| Scrap, light iron per lb | 0.052 | 0.066 | 0.081 | 103, 132.50, 162 ÷ 2,000; single; a credit |
| Delivery, within 50 mi | 300 | 550 | 800 | Conexwest; single |
| Delivery, 50–200 mi | 800 | 1,300 | 1,800 | Conexwest; single |
| Delivery per mile | 2 | 3.75 | 5 | (3.50+3.50+5+3)/4: Conexwest, Discover Containers, Container Movers, SC Express $1,000–2,000/500 mi; 2017 source left out |
| Crane 22–23 t per h | 155 | 196 | 265 | (155+180+185+265)/4 |
| Crane 40–45 t per h | 200 | 222 | 285 | (200+205+210+211+220+285)/6; 4 h ≈ $887; 8 h ≈ $1,775; add travel, 7–8% fuel, permit, rigger |

#### NO RELIABLE FIGURE FOUND
- **Containers:** 20 ft high cube by condition; 45HC one-trip; as-is for anything but 20 std; refurbished, any size; inspection/survey (one snippet only).
- **Floor and repair:** floor removal alone; welded patch price.
- **Fabrication:** container-modification labor rate; opening framing per lf or each; weld per inch or foot; grinding/edge priming; welding containers together or sealing the seam; CWI day rate or minimum; small-job fabricated-and-erected steel.
- **Side wall:** removal with reinforcement, 20 ft or 40 ft.
- **Delivery:** price for several containers in one trip; separate current tilt-bed and flatbed rates.

For these, I suggest showing "quote needed" or building the line from hours × rate plus steel weight × price, labelled as the program's own assumption.

## Wages, hours of work, location and tax

All figures were read from the source page, file or API unless marked otherwise. "Derived" means my arithmetic, not a published number. Retrieved 2027-01-01.

#### A. BLS OEWS hourly wages, May 2025 (newest I found)
**Source:** BLS Public Data API, `https://api.bls.gov/publicAPI/v1/timeseries/data/<seriesID>`. bls.gov web tables refused plain downloads (403), so I used the API.
- **Series ID:** `OEU` + area + `000000` + SOC without hyphen + `03` (hourly mean) or `08` (hourly median).
- **Areas:** `N0000000` = US, `S1200000` = Florida, `M0027260` = Jacksonville, FL MSA (Baker, Clay, Duval, Nassau, St. Johns; the county list is from a search result only).
- **Example:** `OEUM00272600000004720310`+`8` is Jacksonville carpenters, median.
- **Cross-check:** the API's 47-0000 means (Jacksonville $26.78, US $31.42) match BLS release 26-1150-ATL, "Occupational Employment and Wages in Jacksonville, FL — May 2025", 7 July 2026: https://www.bls.gov/regions/southeast/news-release/2026/occupationalemploymentandwages_jacksonville_20260707.htm
- The API labels the data "2025 Annual". "May 2025" comes from that release.

| SOC | Occupation | US median / mean | FL median / mean | Jacksonville median / mean |
|---|---|---|---|---|
| 47-2061 | Construction laborers | 22.66 / 25.02 | 21.17 / 21.42 | 20.90 / 21.05 |
| 47-2031 | Carpenters | 29.12 / 31.55 | 23.98 / 25.27 | 24.30 / 25.59 |
| 51-4121 | Welders | 25.84 / 27.29 | 24.35 / 25.98 | 24.35 / 26.21 |
| 47-2221 | Structural iron/steel | 30.18 / 33.79 | 26.78 / 26.79 | 23.50 / 26.05 |
| 47-2111 | Electricians | 30.38 / 34.37 | 27.52 / 27.72 | 28.02 / 27.81 |
| 47-2152 | Plumbers | 30.67 / 34.70 | 25.44 / 26.94 | 28.33 / 28.00 |
| 49-9021 | HVAC mechanics | 29.33 / 31.14 | 27.24 / 27.55 | 28.17 / 28.28 |
| 47-2141 | Painters | 23.75 / 26.64 | 22.85 / 23.29 | 23.09 / 23.76 |
| 47-2081 | Drywall/ceiling tile | 28.33 / 30.58 | 23.54 / 23.51 | 23.92 / 23.75 |
| 47-2082 | Tapers | 32.82 / 34.96 | 23.75 / 22.73 | **no series exists** |
| 47-2042 | Floor layers | 27.15 / 29.69 | 27.41 / 28.32 | 27.38 / 28.07 |
| 47-2044 | Tile/stone setters | 26.77 / 28.49 | 22.73 / 24.27 | 21.84 / 23.03 |
| 47-2181 | Roofers | 26.65 / 27.95 | 22.88 / 23.49 | 22.85 / 23.47 |
| 47-2051 | Cement masons | 27.41 / 28.87 | 23.40 / 25.26 | 23.68 / 24.25 |
| 47-2131 | Insulation (floor, ceiling, wall) | 23.62 / 26.32 | 22.65 / 23.91 | 22.47 / 23.15 |
| 47-2073 | Operating engineers | 28.78 / 31.87 | 23.75 / 25.28 | 23.52 / 25.42 |
| 11-9021 | Construction managers | 55.28 / 59.79 | 54.39 / 61.64 | 51.54 / 60.44 |
| 47-1011 | First-line supervisors | 38.42 / 41.56 | 36.44 / 38.08 | 37.39 / 38.32 |

These are wages paid to employees, not contractor billing rates.

#### B. Employer burden: BLS ECEC, September 2026 (USDL-26-1860, 16 Dec 2026)
**Source:** Table 4, private industry, row "Construction industry": https://www.bls.gov/news.release/archives/ecec_12162026.pdf

| Item | $/hour worked | % of total compensation |
|---|---|---|
| Total compensation | 52.39 | 100.0 |
| Wages and salaries | 36.34 | 69.4 |
| Total benefits | 16.05 | 30.6 |
| Paid leave | 2.66 | 5.1 |
| Supplemental pay | 2.54 | 4.9 |
| Insurance | 3.96 | 7.6 |
| Retirement and savings | 2.44 | 4.7 |
| Legally required benefits | 4.45 | 8.5 |

- **Derived, on top of wages:** all benefits 44.2% (16.05/36.34); legally required only 12.2% (4.45/36.34).
- It is a national figure for all construction occupations, union and non-union, not Florida or residential.
- It measures employer compensation only. Contractor overhead, profit, tools and vehicles must be added separately.
- A search summary says BLS will drop workers' compensation costs from ECEC starting with the March 2027 release. I did not confirm this in the release text.

#### C. Published productivity
##### C1. Main source: NAVFAC P-405, Seabee Planner's and Estimator's Handbook, Oct 1996 (US Navy)
- Page: https://everyspec.com/USN/NAVY-General/NAVFAC_P-405_OCT1996_5425/
- PDF: https://everyspec.com/USN/NAVY-General/download.php?spec=NAVFAC_P-405_OCT1996.049618.pdf (third-party host)

**Conditions to show with every value:**
- The handbook says its tables "are not intended to establish production standards". They cover direct labor only, with no indirect or overhead labor.
- These are military crews and 1996 methods, so many values will run slower than specialist trades.

| Work | Man-hours | Table (printed page) | Condition |
|---|---|---|---|
| ½" gypsum wallboard, wood wall studs | 0.033/SF | 4-109 (4-102) | includes perforated tape system, two applications |
| ½" gypsum wallboard, wood ceiling joists | 0.039/SF | 4-109 (4-102) | same |
| Taping, flushing, sanding joints | 0.054/FT of joint | 4-114 (4-105) | may double count with 4-109 |
| Wood wall framing (studs, plates, bracing) | 0.04/BF | 4-80 (4-77) | per board foot, not LF or SF of wall |
| Metal studs | 0.01/SF of wall | 4-80 (4-77) | ×1.2 for "more than 18 GS" |
| Paint plasterboard, roller | 0.005/SF per coat | 4-114 (4-105) | includes surface prep and mixing |
| Paint plasterboard, brush / spray | 0.008 / 0.004/SF per coat | 4-114 (4-105) | same |
| Paint doors, roller | 0.009/SF per coat | 4-114 (4-105) | same |
| Soft tile (asphalt, rubber, vinyl, cork) cemented to floor | 0.033/SF | 4-105 (4-100) | glued tile, **not click LVP** |
| Ceramic floor tile, 1"×1" or 3"×3" | 0.24/SF | 4-59 (PDF p. 95) | ×0.75 if thin-set with organic adhesive; half the crew experienced |
| Quarry floor tile 4" / 6" / 9" | 0.33 / 0.265 / 0.28/SF | 4-59 | same |
| Ceramic wall tile | 0.44/SF | 4-59 | same |
| Baseboard, two member | 0.08/FT | 4-92 (4-86) | |
| Batt insulation, 2"–6" mineral wool or kraft-faced fiberglass, walls and ceilings | 0.015/SF | 4-96 (4-90) | includes scaffolding and cutouts as required |
| Rigid insulation board | 0.02/SF | 4-96 (4-90) | |
| Interior single door: frame and trim | 3/EA | 4-99 (4-95) | site-fitted, **not prehung** |
| Interior single door: fit, hang, lock | 5/EA | 4-99 (4-95) | ×0.75 with power planes, routers and mortisers |
| Window, wood double hung or casement | 4.0/EA | 4-100 (4-96) | |
| Window, metal casement / metal double hung | 2.0 / 9.0/EA | 4-100 (4-96) | |
| Box for NM cable | 0.32/EA | 4-143 (4-138) | housing and barracks |
| NM cable, #10/3 and smaller | 0.026/FT | 4-143 (4-138) | on wood or behind wall/ceiling |
| Duplex outlet and plate (finish) | 0.4/EA | 4-144 (4-139) | |
| Single-pole switch and plate (finish) | 0.32/EA | 4-144 (4-139) | |
| Corrugated or V-crimp metal roofing, wood purlins | 0.035/SF (derived 3.5/square) | 4-94 (4-89) | 50% experienced crews, good supervision |
| Same, on metal framing | 0.07/SF (derived 7/square) | 4-94 (4-89) | same |
| Flame cutting steel, 1/8" / 3/16" / 1/4" / 3/8" | 0.19 / 0.20 / 0.23 / 0.24/FT | 4-66 (4-66) | nothing listed below 1/8", so container wall sheet is not covered |
| Fillet weld, horizontal, 1/8" / 3/16" / 1/4" | 0.15 / 0.37 / 0.45/FT | 4-67 (4-66) | table caption is ambiguous: "per foot material thickness in man hours" |
| Fillet weld, vertical, same sizes | 0.27 / 0.36 / 0.49/FT | 4-67 | same |
| Fillet weld, overhead, same sizes | 0.36 / 0.42 / 0.53/FT | 4-67 | same |
| Butt weld, horizontal, 1/8" / 3/16" / 1/4" | 0.53 / 0.76 / 0.87/FT | 4-67 | same |

There is no single "per outlet" value. A rough-in must be built as box + cable length × rate, and the cable length is the program's own assumption.

##### C2. Trade and government articles (single authors or examples, not averages)
| Work | What the source says | Source |
|---|---|---|
| Interior door, hang and case | 8 man-hours / 9 doors = 0.89, rounded to 0.9 per door; 0.85 to 1.3 across the article's job examples | Bob Kovacs, JLC, 1 Aug 2004: https://www.jlconline.com/business/determining-labor-productivity-rates_o |
| Baseboard | 6 man-hours for 240 LF = 0.025/LF | same. Text also says "the crew 6 hours", so it may be understated if that meant clock hours |
| Prehung 6/8 door, setting only | 1 man-hour, production jobs with more than eight doors | Gary Katz, JLC, 1 June 2004: https://www.jlconline.com/business/estimating-job-costing/estimating-finish-carpentry_o/ |
| Window, new construction | two-man crew sets one one-man window in an hour (derived 2 man-hours); excludes casing, reframing, special sills, peel-and-stick flashing | same |
| Interior door, install and case both sides | 3.5 hours/door, before an 18% adjustment in the article's example | Shawn Van Dyke, Fine Homebuilding, 29 June 2017 (date from URL): https://finehomebuilding.com/2017/06/29/calculating-labor-budget-construction-estimates |
| LVP | "estimated 15 hours of labor" for 1,000 sq ft (derived 0.015/SF); no crew size or conditions | MSI (supplier), 28 Mar 2019, updated 22 July 2026: https://www.msisurfaces.com/blogs/post/2019/03/28/breaking-down-the-cost-of-a-diy-install-of-luxury-vinyl-flooring.aspx |
| 15A duplex receptacle | 18 hours per 100 = 0.18 each, device only, standard conditions | Mike Holt, EC&M, 1 June 2000, citing the NECA Manual of Labor Units: https://www.ecmweb.com/content/article/20885941/let-labor-hours-lead-the-way |
| Fiberglass batt | 0.022 hours/SF | North Dakota Commerce, "Final Condensed Labor Study", undated, weatherization retrofit, "job of average difficulty": https://www.commerce.nd.gov/sites/www/files/documents/Community%20Services/Low%20Income%20Programs/Weatherization/FinalCondensedLaborStudy.pdf |
| Window / pocket window, retrofit | 3 / 1 hours each (±20%) | same |
| Site-built door, retrofit | 6 hours each (±20%) | same |

The sources disagree widely (baseboard 0.025 vs 0.08/LF; interior door about 0.9 to 8 hours). Show the chosen source and the range rather than an average.

#### D. Location factor: DoD UFS 3-701-01 (now a Supplement, formerly UFC)
**Source:** "Table 4-1 CONUS", 2026 data tables: https://legacy.wbdg.org/FFC/DOD/UFC/ufs_3_701_01_2026_Data_Tables.xlsx. Base: 96-Base-City average = 1.00.

| Site (Duval County) | Area cost factor | Sustainment factor |
|---|---|---|
| NAS Jacksonville | 0.86 | 0.83 |
| MCSF Blount Island | 0.86 | 0.83 |
| NAVSTA Mayport | 0.85 | 0.83 |

The previous edition's workbook (UFC 3-701-01, 2022, Change 7) gives 0.86 / 0.84 for all three.

**Do not multiply this into the estimate.** Section 4-1.1 of the 31 July 2026 text says: "Do not use the MILCON ACFs to modify detailed quantity take-offs, unit price book (UPB) line items, commercial cost data, or user-generated unit costs." It also bars any other purpose. Text: https://www.wbdg.org/api/documents/media/2f0fd5b3-4977-4250-9e32-8a419b04718f/file
- Use it at most as a displayed reference. Jacksonville wages from section A already localize labor, so applying it would also double count.
- I found the workbook on the legacy WBDG page beside the 6 June 2026 edition. I could not confirm whether a newer workbook accompanies the 31 July edition.

#### E. Sales tax, Duval County, calendar year 2027
| Part | Rate | Source (Florida Department of Revenue) |
|---|---|---|
| State sales tax | 6% | Sales and Use Tax page: https://floridarevenue.com/taxes/taxesfees/pages/sales_tax.aspx ; also Form DR-15N, R. 10/25 |
| Duval surtax | 1.5% | Form DR-15DSS, R. 11/26, "Discretionary Sales Surtax Information for Calendar Year 2027": https://www.floridarevenue.com/Forms_library/current/dr15dss_27.pdf |
| **Combined** | **7.5% (derived sum)** | |

- **Surtax parts:** 0.5% from 1 Jan 1989 (no expiry), 0.5% from 1 Jan 2001 (expires 31 Dec 2030), 0.5% from 1 Jan 2021 (expires 31 Dec 2035). The 2026 form also shows 1.5%.
- **Cap:** the surtax applies only to the first $5,000 of the sales amount on any item of tangible personal property. The 6% applies to the whole amount. The rate is that of the county of delivery. Source: DR-15N, https://www.floridarevenue.com/forms_library/current/dr15n.pdf
- **Large purchases:** a flat 7.5% therefore overstates tax above the cap. I could not read the department's contractor brochures (GT-800067 and GT-800007 returned 404), so how the cap applies to a bulk materials invoice is **not confirmed**.

#### Not found or not read
- Tapers wage for Jacksonville. Use the Florida value and label it as such.
- Standing-seam labor hours per square. McElroy Metal states there is "no universal daily rate": https://blog.mcelroymetal.com/metal-roofing-contractors/how-many-squares-per-day-should-a-metal-roofing-crew-install
- Interior framing per LF of wall. Only per board foot and metal stud per SF were found.
- Modern thin-set tile or large-format porcelain rates, and click-LVP rates with stated conditions. Only consumer sites and calculators turned up, and I did not use them.
- Cutting or welding rates for thin container sheet below 1/8".
- Separate rates for drywall hanging versus finishing per SF. P-405 combines them.
- Marine Corps MCRP 3-40D.12 (a possible newer estimating manual): download refused (403).
- RSMeans and the Craftsman National Construction Estimator: no freely published official tables found, so no values are quoted.
- I did not search FEMA or HUD cost guides specifically.

## Outside walls, site, services, fees and roofs

US PRICE RESEARCH, read 2027-01-01. National level, installed, USD unless noted.

HOW TO READ THIS
- I opened every cited page and pulled its price lines by script. I did not read every page end to end, so scope notes are only what I saw. An exclusion not listed means "not checked".
- L / T / H = suggested low / typical / high. "pub" = the publisher states that number. "mid" = my midpoint of two published ends, (a+b)/2. It is arithmetic, not a published price, so label it that way in the program.
- [HW] = Homewyse, "<title> - 2026 Cost Calculator", May 2026.
  - URL = https://www.homewyse.com/services/cost_to_ + slug + .html
  - Wording is always "national average cost starts at X - Y": basic mid-range work, small job, favourable conditions. It includes material (where there is any), labour, supplies and setup. It excludes GC supervision/markup and anything not listed.
  - All HW lines are ONE modelled dataset.
- [WEAK] = LatestCost (pages titled 2026, no exact date) or ThePricer. ThePricer often repeats HomeGuide/Angi.
- Dates are the page's own "modified" metadata. This Old House (TOH), Inch Calculator and CostToBuildHouse titles already say 2027. Inch Calculator's metadata says 2023, so treat its numbers as older.

#### 1. SIDING, per sf of wall
Sources:
- Fixr "How Much Does Siding Cost in 2026?" 2026-01-23 https://www.fixr.com/costs/siding-replacement : vinyl 3–12, fiber cement 5–14, steel 4–16, engineered wood 2–10, wood 2–15. Labour included.
- TOH "Siding Replacement Cost" 2026-12-09 https://www.thisoldhouse.com/siding/siding-replacement-cost : installed vinyl 6.13 (material 3.16), fiber cement 9.00 (material 5.37).
- TOH fiber cement, 2026-04-01 https://www.thisoldhouse.com/siding/fiber-cement-siding-cost : 5–14. Same range as Fixr, possibly shared data.
- Fixr metal, 2026-04-02 https://www.fixr.com/costs/metal-siding-installation : 4–16; Galvalume 4–12; coated/painted steel 7–16; repaint 1–3.
- Fixr wood, 2026-03-20 https://www.fixr.com/costs/wood-siding-installation : avg 9, range 4–14; pine 3–6; cedar 5–16; engineered wood 4–9.
- HW: install_fiber_cement_siding 8.92–14.69; install_vinyl_siding 7.32–12.51; install_metal_siding (29 ga rib steel) 8.82–14.67; install_wood_siding 10.46–16.40; install_panel_siding (hardboard, NOT engineered-wood brand siding) 6.97–10.85.

| Item | L | T | H | Arithmetic |
|---|---|---|---|---|
| Fiber cement | 5.00 | 9.00 | 14.69 | Fixr / TOH pub / HW |
| Vinyl | 3.00 | 6.13 | 12.51 | Fixr / TOH pub / HW |
| Steel panel | 4.00 | 11.75 | 16.00 | T = (8.82+14.67)/2 |
| Engineered wood | 4.00 | 6.50 | 10.00 | T = (4+9)/2; Fixr only, and its two pages disagree |
| Wood | 4.00 | 9.00 | 16.40 | Fixr pub / HW |

Exterior paint, per sf:
- HW paint_siding 2.34–4.35; paint_aluminum_siding 2.10–4.17; paint_house_exterior 2.20–4.37.
- TOH 2026-03-06 https://www.thisoldhouse.com/painting/exterior-painting-cost : 2.20–4.40; aluminum 2.10–4.20; wood 1.70–3.60. Near-identical to HW, so count them as one dataset.
- [WEAK] LatestCost metal siding 1.50 / 2.50 / 4.00+ https://latestcost.com/how-much-does-it-cost-paint-metal-siding/
- **Metal: 1.50 / 3.14 / 4.20**; T = (2.10+4.17)/2.

#### 2. WRAP AND BATTENS, per sf
- House wrap: HW install_house_wrap 0.70–0.86 (single storey). TOH siding page: "house wrap and moisture barriers typically cost 0.50–1" (installed or not is not stated). **0.50 / 0.78 / 1.00**; T = (0.70+0.86)/2.
- Furring: HW install_furring 2.69–3.21, 1" strips 16" o.c. **2.69 / 2.95 / 3.21** (mid). SINGLE SOURCE. It is generic furring, not exterior rainscreen; vents and insect screen are not mentioned.

#### 3. FLOORS, per sf
- Solid hardwood:
  - HW install_hardwood_floor 13.19–16.72 (prefinished red oak, nail-down, underlayment included).
  - TOH 2026-06-05 https://www.thisoldhouse.com/flooring/hardwood-flooring-cost : hardwood 6–18 installed; solid hardwood 5–28.
  - **6 / 12 / 18**; T = (6+18)/2.
- Carpet:
  - HW install_carpet 5.27–7.72 (pad included).
  - Modernize 2026-11-19 https://modernize.com/flooring/carpet : most pay 3–8, full range 1–10.
  - **3 / 5.50 / 8**; T = (3+8)/2.
- Polished concrete, existing slab:
  - HW polish_concrete 7.89–9.34 (3-pass grind, densify, 2-pass polish).
  - TOH 2026-04-01 https://www.thisoldhouse.com/flooring/polished-concrete : 3–15.
  - Bob Vila 2022-11-30 https://www.bobvila.com/articles/polished-concrete-floor-cost/ : 2–8.
  - **3 / 8.62 / 15**; T = HW mid.
- Sealed only:
  - HW apply_penetrating_concrete_sealer 0.89–1.04. Bob Vila: 0.85–1.60 additional.
  - **0.85 / 0.97 / 1.60**; T = HW mid.
- Refinishing an EXISTING PLYWOOD floor: NO FIGURE. Nearest, neither equivalent:
  - HW refinish_hardwood_floor 6.49–7.92.
  - DGFloors 2026-11-12 https://dgfloors.com/plywood-flooring-cost/ : NEW plywood finish floor, labour 2–4/sf on top of materials (retailer blog).

#### 4. UNDER THE FLOOR, per sf
- Ground vapor barrier, installed:
  - [WEAK] ThePricer 2026-10-30 https://www.thepricer.org/how-much-does-crawl-space-vapor-barrier-cost/ : 2–4. It cites HomeGuide, so effectively single source.
  - Material only: TOH 2026-12-09 https://www.thisoldhouse.com/foundations/crawl-space-encapsulation-cost : 0.05–0.20 (thinnest) to 0.40–0.60 (thickest). The page says "millimeters" and evidently means mil.
  - **2 / 3 / 4** (mid).
- Batt:
  - HW install_batt_floor_insulation (R19) 2.17–3.59; HW insulate_crawl_space (R25) 2.75–6.08.
  - Fixr 2025-08-29 https://www.fixr.com/costs/crawl-space-insulation : batt 1–2.
  - **1 / 2.88 / 6.08**; T = (2.17+3.59)/2.
- Spray foam:
  - Fixr, same page: 2–5; $2,000 average for 800 sf = 2.50/sf.
  - [WEAK] LatestCost 2.00 / 4.50 / 8.00 https://latestcost.com/spray-foam-crawl-space-cost/
  - **2 / 4.50 / 8**. Foam thickness varies.

#### 8. OVERHEAD, PROFIT, CONTINGENCY
- NAHB "Cost of Constructing a Home 2024" (PDF created 2025-01-17) https://nahb.org/-/media/AB4EFC742624475A97A0A62189986FF8.ashx
  - % of SALES PRICE, avg $665,298: construction $428,215 (64.4%), overhead and general $38,248 (5.7%), profit $72,971 (11.0%, pre-tax), financing $10,220 (1.5%), finished lot $91,057 (13.7%).
  - As markup on construction cost: (38,248+72,971)/428,215 = **26.0%**. Overhead alone is 8.9%, profit alone 17.0%. These are my divisions.
  - Do NOT apply 16.7% (5.7+11.0) to construction cost. It is a share of sale price.
- NAHB Cost of Doing Business Study (fiscal 2023), 2025-03 https://eyeonhousing.org/2025/03/builders-profit-margins-improved-in-2023/ : gross margin 20.7%, operating expenses 12.0%, net 8.7%, all % of revenue, and cost of sales includes land. Equivalent markup on cost = 20.7/79.3 = 26.1%.
- GC fee: CostToBuildHouse (sells plans; weak) https://www.costtobuildhouse.com/how-much-does-a-general-contractor-charge : 10–20% of project cost; new homes 15–20%; cost-plus 10–25%. Includes the GC's profit.
- **GC overhead + profit on cost: 10 / 20 / 26%**. 10 and 20 = CostToBuildHouse range ends; 26 = NAHB derived.
- Contingency:
  - Buildertrend 2026-04-17 https://buildertrend.com/blog/construction-contingency/ : 5–10%, worked example 7%.
  - CostToBuildHouse https://www.costtobuildhouse.com/construction-contingency-budget : 5–7% complete plans; 8–12% no soil report; 12–20% design unfinished.
  - Built 2026-12-29 https://getbuilt.com/blog/construction-contingency/ : 3–5% complete design, 5–10% schematic (mainly commercial).
  - **5 / 7 / 10%**; use 12–20% if the design is open.

#### 9. ELECTRICAL, PLUMBING, HVAC (each)
- Half-bath rough-in (toilet + sink):
  - [WEAK] LatestCost https://latestcost.com/cost-rough-bathroom-plumbing-price/ : half 1,000–3,000; full 1,500 / 3,500 / 6,000; per fixture 500 / 1,150 / 2,000. Excludes fixtures and finish connections.
  - **Half 1,000 / 2,000 / 3,000** (mid). Half/full ratio = 2,000/3,500 = 57%. SINGLE SOURCE.
- Full-bath cross-check: NearbyHunt 2026-02-23 https://www.nearbyhunt.com/articles/bathroom-remodel-plumbing-cost : rough-in 1,600–2,900; bath addition 4,000–7,000.
  - **Full 1,500 / 3,500 / 6,000**.
- Whole-bath plumbing INCLUDING fixtures: Fixr 2025-08-29 https://www.fixr.com/costs/plumbing-bathroom-remodel : 2,000–10,000, avg 5,302; small half bath "as low as 751".
- Drain-only cross-check: HW install_toilet_drain_pipe 880–1,070; install_drain_line 663–810 per run.
- Recessed light:
  - Inch 200–250 https://www.inchcalculator.com/recessed-lighting-cost-guide/
  - Fixr 2025-01-31 https://www.fixr.com/costs/recessed-lighting-installation : 176–328; $1,467 for six = 244.50 each.
  - homeyou 2026-09-24 https://www.homeyou.com/recessed-lighting-installation-cost : 215–520, avg 340.
  - HW install_recessed_lighting 380–529 (retrofit).
  - **176 / 245 / 529**.
- Smoke alarm, hardwired:
  - Fixr 2025-01-31 https://www.fixr.com/costs/smoke-detector-installation : 70–150, avg 112.
  - [WEAK] LatestCost https://latestcost.com/cost-install-smoke-detector-homewyse-prices-estimates/ : existing wiring 80/150/250; new wiring 200/350/600.
  - **70 / 112 / 250**. No separate price for a combination CO unit.
- Outlet:
  - [WEAK] LatestCost NEW BUILD 75/110/150, GFCI/AFCI 110/170/250 https://latestcost.com/cost-per-outlet-construction/
  - Fixr 2025-08-29 https://www.fixr.com/costs/install-electrical-outlet : 120–200, avg 141.
  - Inch avg 200, 150–350 https://www.inchcalculator.com/electrical-receptacle-cost-guide/
  - HW install_electrical_outlet 297–360; install_gfci_outlet 328–395 (both retrofit).
  - **75 / 141 / 350**.
- EV outlet:
  - [WEAK] ThePricer 2026-11-10 https://www.thepricer.org/how-much-does-240v-outlet-installation-cost/ : 50 A near panel 450–750; long run 750–1,500+.
  - Full Level 2 charger install: Qmerit 2026-03-18 https://qmerit.com/faq/how-much-does-it-cost-to-install-a-240-volt-outlet-for-an-ev-charger/ : 749–2,500, avg 1,700.
  - **450 / 750 / 1,500**.
- Whole-house dehumidifier:
  - Carrier 2026-12-17 https://www.carrier.com/us/en/residential/hvac-resources/dehumidifiers/cost-whole-house-dehumidifier/ : 1,000–2,800.
  - [WEAK] ThePricer 2026-07-30 https://www.thepricer.org/whole-house-dehumidifier-cost/ : 1,300–2,800.
  - HW install_whole_house_dehumidifier 2,774–3,285 (includes a new circuit).
  - **1,000 / 2,050 / 3,285**; T = (1,300+2,800)/2.
- ERV/HRV:
  - Rise 2026-12-16 https://www.buildwithrise.com/stories/whole-home-erv-hrv-installation-cost-guide : NEW BUILD 1,800–4,500+; existing home 2,500–6,000+.
  - Trane 2026-05-15 https://www.trane.com/residential/en/resources/blog/is-a-whole-house-ventilator-right-for-my-home/ : 1,900–2,500.
  - PickHVAC 2026-05-22 https://www.pickhvac.com/erv-hrv-fresh-air-ventilation-system-cost-estimates/ : 1,200/3,500/8,000.
  - **1,800 / 3,150 / 4,500**; T = mid of Rise.
- Ductless, 7 heads: NO READABLE 7-ZONE PRICE.
  - Fixr 2026-11-23 https://www.fixr.com/costs/ductless-heat-pump : 1 zone 2,000–5,000; 2: 3,000–8,000; 3: 5,000–11,000; 4: 7,000–14,000; 5: 9,000–16,500; each additional zone +2,000–3,000.
  - HVACBase quoting REMDB v4.0.0 (national laboratory database; 2023 dollars, retrofit) https://www.hvacbase.org/mini-split-installation-cost : multi-zone by size at 18 SEER, 3 ton 9,850/16,400/22,950; 4 ton 12,650/21,100/29,550.
  - Derived only, by Fixr's own per-zone rule: 9,000+2×2,000 = 13,000; 16,500+2×3,000 = 22,500. I suggest **13,000 / 17,750 (mid) / 22,500, marked "extrapolated"**, or the 4-ton REMDB line if the load matches.
- Line set per ft:
  - PickHVAC 2026-05-23 https://www.pickhvac.com/?p=46391 : extension 4/6/9 (vacuum, brazing, insulation included).
  - Inch 5–7 https://www.inchcalculator.com/cost-to-install-ductless-mini-split/
  - **4 / 6 / 9**.
- Heat pump water heater:
  - PickHVAC 2025-07-02 https://www.pickhvac.com/heat-pump-water-heater-installation-cost/ : 1,800–5,000; avg range 2,500–4,000 (50 gal).
  - Fixr 2026-01-27 https://www.fixr.com/costs/install-water-heater : 1,200–4,600.
  - **1,800 / 3,250 / 5,000**; T = (2,500+4,000)/2.
- Laundry sink: HW install_laundry_sink 792–1,282, to existing rough-in. **792 / 1,037 / 1,282** (mid). SINGLE SOURCE.
- Tub-shower combo:
  - Modernize 2026-10-30 https://modernize.com/?p=57601 : 2,990–8,150.
  - HW install_modular_bath_tub_and_surround 1,513–1,845 (one-piece acrylic, new install; valve and plumbing not seen in the scope text).
  - **2,990 / 5,570 / 8,150** (mid).
- Wall-hung vanity:
  - homeyou 2026-12-07 https://www.homeyou.com/bathroom-vanity-installation-cost : 681–2,206.
  - Fixr (undated) https://fixr.com/comparisons/wall-hung-vs-floor-mounted-vanity : 60-inch 1,310–1,390.
  - **681 / 1,350 / 2,206**; T = Fixr mid.

#### 5. SITE
- Survey: TOH 2026-04-06 https://www.thisoldhouse.com/home-finances/land-survey-cost : boundary 400–700; topographic 500–1,200; new construction (often combines types) 1,000–2,000. Inch gives the same 1,000–2,000. **New-build 1,000 / 1,500 (mid) / 2,000**.
- Geotechnical report: CostToBuildHouse https://www.costtobuildhouse.com/geotechnical-report-cost : 1,000–5,000, avg ~2,700; 2–3 borings 2,000–3,500. **1,000 / 2,700 / 5,000**. Same figures as Angi, so likely shared data.
- Clearing per acre:
  - LawnLove 2026-12-29 https://www.lawnlove.com/blog/land-clearing-cost/ : 810–5,870.
  - [WEAK] LatestCost https://latestcost.com/clearing-grubbing-cost-per-acre-2/ : 1,500/4,500/12,000+.
  - **810 / 4,500 / 12,000**. HW clear_land 0.89–1.45/sf is small-job pricing; do not scale it to an acre.
- Grading per sf:
  - LawnLove 2026-12-29 https://lawnlove.com/blog/land-grading-cost/ : 0.08–2.00 (typical job 770–3,000).
  - HW grade_landscaping 1.13–1.52; HW grade_lot 8.07–10.37 (conflicts with the rest).
  - **0.08 / 1.33 / 2.00**; T = HW landscaping mid. Low confidence.
- Gravel driveway per sf:
  - LawnStarter 2026-12-29 https://www.lawnstarter.com/blog/cost/gravel-driveway-price : 1–3. Inch: 1–3.
  - HW install_pea_gravel_driveway 2.18–2.99 (2" deep).
  - Fixr 2022-08-17 https://www.fixr.com/costs/build-gravel-driveway : 4–10 with grading/stabilised base.
  - **1 / 2 / 3; with built-up base 4–10**.
- Trench per lf, digging only:
  - [WEAK] ThePricer 2026-08-13 https://www.thepricer.org/trenching-per-foot-cost/ : 5–12; difficult 13–40.
  - CountBricks 2026-02 https://www.countbricks.com/post/cost-to-trench-per-foot : 5–12, "safe estimate" 8.
  - HW dig_trench 11.55–27.48 (small job).
  - **5 / 8 / 12**.
- French drain per lf, exterior: LawnStarter 2026-12-29 https://www.lawnstarter.com/blog/cost/french-drain-price and Modernize 2026-08-12 https://modernize.com/waterproofing/french-drain-cost : both 10–65 (likely shared). **10 / 37.50 (mid) / 65**.
- Catch basin each: [WEAK] ThePricer 2026-07-15 https://www.thepricer.org/how-much-does-a-concrete-catch-basin-cost/ : residential 590–2,100, from two city reports, not national. **590 / 1,345 (mid) / 2,100**.
- Drain pipe per lf: [WEAK] LatestCost https://latestcost.com/drainage-pipe-installation-cost-u-s-homes/ : solid downspout line 15/35/75; general 20/50/150+, trenching included. **15 / 35 / 75**. SINGLE SOURCE.
- Silt fence per lf: [WEAK] LatestCost https://latestcost.com/silt-fence-installation-cost-per-foot/ : **3 / 5 / 8**. SINGLE SOURCE.
- Septic: TOH 2026-03-12 https://www.thisoldhouse.com/plumbing/septic-tank-installation : 3,480–11,625, avg 7,500; aerobic 10,000–20,000; complex >23,000. **3,480 / 7,500 / 11,625**.
- Well:
  - [WEAK] LatestCost https://latestcost.com/water-well-system-cost-drilling-pump-installation-prices/ : complete with pump and tank 8,000/15,000/25,000.
  - TOH 2026-03-30 https://www.thisoldhouse.com/plumbing/well-installation-cost : 3,500–15,000; drilling 25–65/ft.
  - **8,000 / 15,000 / 25,000**.
- Propane tank, 500 gal: TOH 2026-04-07 https://www.thisoldhouse.com/plumbing/propane-tank-installation-cost : above ground 1,000–2,000; buried 1,500–2,500. **1,000 / 1,500 (mid) / 2,000 above ground**. Fuel extra.

#### 6. DURING THE WORK
- Dumpster, per rental:
  - Dumpsters.com 2026-09 https://www.dumpsters.com/pricing : 20 yd 374–1,362, avg 679; 30 yd 450–1,460, avg 809 (all-inclusive pricing).
  - Thumbtack 2026-11-20 https://www.thumbtack.com/p/dumpster-rental-prices : 20 yd 345–557; 30 yd 379–608.
  - **20 yd 345 / 679 / 1,362; 30 yd 379 / 809 / 1,460**.
- Portable toilet per month:
  - RentalHawk 2026-02 https://rentalhawk.com/equipment/portable-toilets/portable-toilets-cost-guide : 75–150 with weekly service.
  - Fixr 2025-01-31 https://www.fixr.com/costs/portable-toilets : 100–500.
  - **75 / 150 / 500**. T is a judgement (top of RentalHawk, inside Fixr).
- Temporary power: Fixr 2025-01-31 https://www.fixr.com/costs/temporary-power : **1,000 / 2,000 / 4,000**. Avg = overhead metered system for two weeks.
- Temporary fence: RentalHawk 2026-02 https://rentalhawk.com/equipment/temporary-fencing/temporary-fencing-cost-guide : 3–8 per lf PER MONTH, 6 ft chain link. **3 / 5.50 (mid) / 8**. SINGLE SOURCE.
- Builder's risk:
  - Insureon 2026-11-12 https://www.insureon.com/small-business-insurance/builders-risk/cost : 1–4% of completed value; its customers average $1,259/yr.
  - Wexford 2026 https://www.wexfordins.com/post/builders-risk-insurance-cost : new homes ~1–4%.
  - **1 / 2.5 (mid) / 4%**.
- Construction loan: NAHB AD&C survey, Q3 2026, 2026-11-13 https://eyeonhousing.org/2026/11/no-relief-credit-conditions-for-builders-still-tightening/
  - Speculative single-family: contract rate 7.72%, points 0.71%, effective 11.83%. Pre-sold: 7.27%, 0.51%, 11.47%.
  - These are loans to BUILDERS, not owner construction-to-permanent loans.

#### 7. SOFT COSTS
- Architect: Fixr 2022-12-27 (old) https://www.fixr.com/costs/architect : 5–20% of project, most 10–15%; 2–15/sf. Bob Vila 2023-07-18 https://www.bobvila.com/articles/how-much-does-an-architect-cost : new home 5–20%. **5 / 12.5 (mid of 10–15) / 20%**.
- Drafter: Fixr 2025-01-31 https://www.fixr.com/costs/draftsman : 1,000–6,000, avg 2,000. [WEAK] LatestCost 0.75/2.25/5 per sf https://latestcost.com/cost-drafting-house-plans-home/ . **1,000 / 2,000 / 6,000 per job**.
- Actual new-home average: NAHB 2024 PDF (section 8), architecture + engineering $6,480 = 1.5% of construction cost.
- Manual J alone: AboutDarwin 2026-12-17 https://www.aboutdarwin.com/hvac-load-calculation-cost-and-what-the-report-includes/ : 79–500.
- Manual J+S+D bundle: one vendor's price list, https://manualjusa-website.pages.dev/pricing.html (undated): $250 flat, or 0.15 / 0.17 per sf by tier. I did not see which tier applies to which job. Low 250 only; no defensible typical or high.
- HERS rating: Today's Homeowner 2025-03-24 https://todayshomeowner.com/hvac/guides/hers-testing/ : 500–800. InspectandTest 2026-11-13 https://inspectandtest.net/guides/energy-efficiency-home-inspection/ : new construction 400–800. **400 / 600 (mid) / 800**.
- Third-party inspection per visit:
  - Redfin 2025-10-10 https://www.redfin.com/blog/what-are-phase-inspections/ : 100–500.
  - CostToBuildHouse 2026-12-01 https://www.costtobuildhouse.com/new-home-construction-inspection-checklist : 200–400.
  - NAR https://nar.realtor/node/199308 : 150–200.
  - **100 / 300 (mid of 200–400) / 500**. These are buyer phase inspections, NOT code "special inspections" (welds, anchors).
- Impact fee: NAHB 2024 PDF: **$6,367 average (1.5% of construction cost)**. Same table: permit fees $7,640; water and sewer fees/inspections $6,260.
  - Caution: the widely quoted $16,394 is NOT survey data. NAHB's Impact Fee Primer (2025-03-31) gets it as $13,627 (2019) × 1.203. https://www.nahb.org/advocacy/industry-issues/land-use-101/tools-and-research/tools-pages/impact-fee-primer

#### 10. ROOF
- Asphalt shingle, per sf:
  - TOH 2026-03-12 https://www.thisoldhouse.com/roofing/shingle-roof-cost : 3.44–12.
  - RoofObservations 2026-01-03 https://roofobservations.com/asphalt-shingle-roof-cost/ : architectural 6.15.
  - HW install_asphalt_shingle_roof 5.09–6.66.
  - **3.44 / 6.15 / 12**.
- Standing seam, per sf:
  - Modernize 2026-10-12 https://modernize.com/roof/standing-seam : 8–14; $22,000 for 2,000 sf = 11.
  - TOH 2026-03-31 https://www.thisoldhouse.com/roofing/standing-seam-metal-roof-cost : 8–39, all metals.
  - HW install_seam_metal_roof 17.74–23.95 (24 ga).
  - **8 / 11 / 23.95**. Sources disagree strongly.
- TPO, per sf:
  - Fixr 2026-11-23 https://www.fixr.com/articles/tpo-roof-cost-installation-variables-and-project-prices : 4.50–16.
  - [WEAK] LatestCost https://latestcost.com/tpo-roofing-cost-per-square-foot/ : 5/7.50/10.
  - RoofObservations 2026-01-11 https://roofobservations.com/tpo-roofing-cost-guide/ : about 4 (no insulation) to 14 (R-30).
  - **4.50 / 7.50 / 16**. Insulation is the main swing.
- Metal roof coating, per sf: [WEAK] LatestCost https://latestcost.com/metal-roof-coating-cost/ : common 1.50–3.50. HW paint_metal_roof 1.83–3.59 (latex paint, not elastomeric). **1.50 / 2.50 (mid) / 3.50**.
- Inspection: Inch https://www.inchcalculator.com/roof-inspection-cost/ : avg 225, 75–850 (the page also has a "$2225" typo). Fixr 2025-01-31 https://www.fixr.com/costs/roof-inspection : avg 426, 307–571. **75 / 225 / 850**.
- Flat-roof repair: Fixr 2026-01-27 https://www.fixr.com/costs/flat-roof-repair : 2–10/sf; per job 300–1,100, avg 700. **2 / 6 (mid) / 10 per sf**. SINGLE SOURCE; small repairs price per job.
- Downspout per lf: Fixr 2025-01-31 https://www.fixr.com/costs/install-downspout : 15–28. [WEAK] LatestCost 8/16/35 https://latestcost.com/how-much-does-downspout-cost-install-replace/ . **8 / 16 / 35**.
- Skylight each: Fixr 2025-01-31 https://www.fixr.com/costs/skylight-installation : **1,080 / 1,523 / 1,966**. homeyou 2026-12-07 https://www.homeyou.com/skylight-installation-cost is higher: 1,703–5,332, avg 3,604. Framing a new opening: HW frame_skylight_opening 505–955.
- Roof framing, per sf of roof:
  - [WEAK] LatestCost https://latestcost.com/roof-truss-cost-per-square-foot-installation-prices/ : trusses 4/7/12, excludes decking and roofing.
  - Fixr 2025-01-31 https://www.fixr.com/costs/frame-new-roof : 1,700 sf 9,828–17,882, avg 13,650 = 5.78 / 8.03 / 10.52 per sf.
  - **4 / 7 / 12**.

#### SNIPPET ONLY (not read, do not cite)
- Ductless 7 zones 13,800–19,750; 6 zones 11,100–16,200; 8 zones 15,000–22,500 (Fixr mirror; connection failed).
- Wood furring behind rainscreen ~2.00/sf or more (Mataverde vendor blog; not opened).
- Topographic survey 2,000–6,500; CO/smoke combination prices (HomeAdvisor/Angi; not opened).
- Tub-shower combo ~2,400–8,000 (LatestCost; page now 404).

#### NO READABLE FIGURE
1. Refinishing an existing plywood floor.
2. Rainscreen-specific battens (generic furring only).
3. A 7-head ductless system (extrapolation only).
4. Hardwired CO or combination alarm, separately.
5. Code special inspection per visit.
6. Owner's construction-to-permanent loan rate and fees.
7. Manual J/S/D national average (one vendor only).
8. Stand-alone blower door test.

#### WEAKEST ITEMS, flag in the program
Half-bath rough-in, furring, vapor barrier, grading, catch basin, drain pipe, silt fence, temporary fence, laundry sink, 7-head ductless.

## Framed shell, for comparison

- NAHB, Cost of Constructing a Home 2024 (report of January 20, 2025; 41 builders; 2,647 sq ft finished on average; total construction cost $428,215, about $162 a sq ft). Lines used: framing including roof $49,763, trusses $12,903, sheathing $6,513, general metal and steel $1,718; excavation, foundation, concrete, retaining walls and backfill $43,002; exterior wall finish $24,450; roofing $16,732. Builders' costs without overhead and profit. https://www.nahb.org/-/media/AB4EFC742624475A97A0A62189986FF8.ashx
- ThePricer (August 30, 2026): full house framing $7 to $16 a sq ft, sheathing $2 to $8. Low end used. https://www.thepricer.org/house-framing-cost/
- LatestCost (December 18, 2025): cold-formed steel $6 / $11 / $22 a sq ft, studs and connectors only. Not used: no floor, roof or sheathing in it. https://latestcost.com/wood-frame-steel-frame-cost-pricing/
- Design Transition Studio (August 12, 2026): insulated panels $12.50 / $19 / $29.50 a sq ft installed, without saying of what area. Not used. https://designtransitionstudio.com/building-sips-cost-clear-price-ranges-what-impacts-them/
- Angi and HomeGuide refused to be read.

## Courtyard surface and drains

- Inch Calculator (updated July 17, 2023; says it uses 2027 prices): patios with material, labor and equipment: gravel $6 to $16, poured concrete $5 to $15, pavers $8 to $25 a sq ft. https://www.inchcalculator.com/cost-to-install-patio
- LawnStarter (December 28, 2026), with installation: gravel 2 to 3 in $2.35 to $6.20, plain slab $4 to $9, concrete pavers $8.70 to $16.70 a sq ft. https://lawnstarter.com/blog/cost/patio-price
- Homewyse (May 2026): concrete patio $10.30 to $12.64 a sq ft, without excavation, gravel base and overhead. https://www.homewyse.com/services/cost_to_install_concrete_patio.html
- ThePricer (July 15, 2026): catch basin installed at a home $590 to $2,100, from reports of two cities; buried yard drains $8 to $15 a foot, quoted from HomeGuide. https://www.thepricer.org/how-much-does-a-concrete-catch-basin-cost/
- Landscaping Network (no date): drains with inlets below ground $8 to $10 a foot, installation. https://landscapingnetwork.com/drainage/cost.html
- HomeAdvisor refused to be read. No installed price was found for an outdoor pump, planting or an overflow: those stay without a price.

## Optional upgrades

Every page was read on 2027-01-01. Prices are installed, before incentives.

- Outdoor faucet: LawnStarter (December 28, 2026) $190 / $360 / $415; Fixr (January 31, 2025) $150 to $500, average about $200. Used 150 / 280 / 500. https://www.lawnstarter.com/blog/cost/outdoor-spigot-price https://www.fixr.com/costs/outdoor-spigot-install
- Filter for the whole home: Modernize (November 3, 2026) $850 / $2,270 / $5,400. Bob Vila (2022) has an average of $2,078, not used for its age. https://modernize.com/water-treatment/water-filtration-system-cost
- Rainwater tank: Fixr (January 31, 2025), dry system with a 5,000 gallon plastic tank, $1,000 to $5,000, many about $2,500. https://www.fixr.com/costs/rainwater-collection-system
- Car charger: Qmerit (October 2026) $749 / $1,700 / $2,500 with the charger. EnergySage (June 22, 2026): $800 to $3,000 before equipment. https://qmerit.com/blog/understanding-your-ev-home-charging-station-costs-for-installation/ https://energysage.com/ev-charging/how-much-does-ev-charger-installation-cost/
- Standby generator: Inch Calculator (August 7, 2023) about $7,500, from $4,000; homeyou (September 24, 2026) $7,882 to $15,050, average $10,941. Used 4,000 / 9,200 / 15,050. https://www.inchcalculator.com/backup-generator-cost-guide/ https://www.homeyou.com/generator-installation-cost
- Solar panels, a watt: EnergySage (June 30, 2026) $2.60, by state $2.12 to $3.73; SolarReviews (December 2026) $3.03. Used 2.12 / 2.80 / 3.73. https://www.energysage.com/local-data/solar-panel-cost/ https://www.solarreviews.com/blog/solar-panel-cost
- Home battery, a kWh: EnergySage (July 13, 2026) $15,647 for 13.5 kWh, so $1,159; Solar.com (January 1, 2027) $950 to $2,050 with new panels. Used 950 / 1,330 / 2,050. https://www.energysage.com/local-data/energy-storage-cost/ https://solar.com/learn/solar-battery-price/
- Network cable with outlet: LatestCost (October 9, 2026) $100 to $200 in open walls; Fixr (January 31, 2025) $125 to $250. Used 100 / 170 / 250. https://latestcost.com/how-much-does-it-cost-run-cat6-cable-house/ https://www.fixr.com/costs/upgrading-to-cat6-cabling
- Wired cameras: Fixr (January 31, 2025), four installed $600 to $2,000. A quarter used for one. https://www.fixr.com/costs/install-video-surveillance-cameras
- Video doorbell, wired: eufy, a maker (December 1, 2026), $210 to $530. https://www.eufy.com/blogs/video-doorbell/how-much-does-it-cost-to-install-a-doorbell
- No installed price could be read: recirculation pump (HomeServe refused, LatestCost page gone), automatic leak shut-off (only the price of one device, $623.99). Not looked for: network cabinet, access points, alarm panel, door reader, speakers, theater wiring, smart switches, sensors, meters, battery for the cabinet. All of these have no price until the owner enters one.
- Angi, HomeGuide and ConsumerAffairs refused to be read.

## Heating, ducts, humidity and fresh air

Read on 2027-01-02.

- Central heat pump on ducts that are there: Fixr (January 22, 2026) $5,000 to $15,000, average $8,350; This Old House (October 14, 2026) $8,042 on average, a replacement; EnergySage (March 19, 2026) $14,529 before incentives. Used 5,000 / 10,300 / 15,000. https://www.fixr.com/costs/heat-pump https://www.thisoldhouse.com/heating-cooling/heat-pump-cost https://www.energysage.com/green-heating-and-cooling/air-source-heat-pumps/costs-and-benefits-air-source-heat-pumps/
- Ducts in a home without any: Fixr (August 29, 2025), insulated flexible $5.43 to $26 a foot; sheet metal $19.51 to $58.95. Its figures for a whole house do not agree with each other and are not used. https://www.fixr.com/costs/ductwork
- Dehumidifier for the whole home: Carrier, a maker (October 27, 2026) $1,000 to $2,800; ThePricer (July 30, 2026) $1,300 to $2,800; Homewyse (May 2026) $2,774 to $3,285. Mean of the middles 2,325. Bob Vila (2023) not used: it calls the same range installed and unit only. https://www.carrier.com/us/en/residential/hvac-resources/dehumidifiers/cost-whole-house-dehumidifier/ https://www.thepricer.org/whole-house-dehumidifier-cost/ https://www.homewyse.com/services/cost_to_install_whole_house_dehumidifier.html
- No price could be read for a hidden ducted mini-split.
- Fresh air, ASHRAE 62.2: 0.03 cfm a square foot and 7.5 for each bedroom and one more; bathroom 50 cfm on demand or 20 always; kitchen 100 on demand. US Department of Energy. https://www.energy.gov/sites/default/files/2014/12/f19/ba_innovations_2014_ASHRAE%2062_2.pdf

## Service lives and upkeep

Read on 2027-01-02.

- Service lives in years: InterNACHI, Standard Estimated Life Expectancy Chart for Homes (changed January 8, 2025): heat pump 10 to 15; conventional water heater 6 to 12, on demand 10; refrigerator 9 to 13; electric range 13 to 15, gas 15 to 17; dishwasher 9; washing machine 5 to 15; dryer 13; range hood 14; smoke detector under 10; paint outside 7 to 10, inside 10 to 15; carpet 8 to 10; laminate 15 to 25; vinyl 25; TPO 7 to 20, EPDM 15 to 25; metal roof 40 to 80. Not in it: heat pump water heater, fresh air unit, bathroom fan. https://www.nachi.org/life-expectancy.htm
- Service of heating and cooling: Fixr (January 30, 2026) $150 to $350, about $275. https://www.fixr.com/costs/hvac-maintenance
- Pest prevention by the year: Fixr (January 31, 2025) $471 to $867; the middle, $669. https://www.fixr.com/costs/pest-control
- No figure could be read for sealing joints again or for cleaning drains.

## Time to build (section 61), read 2027-01-02

- Census Bureau and HUD, Survey of Construction, United States, 2025, buildings with one unit: permit to start 1.4 months contractor-built, 1.7 owner-built (https://www.census.gov/construction/nrc/xls/avg_authtostart_cust.xlsx); start to completion 10.5 contractor-built, 12.8 owner-built, 6.1 built for sale (https://www.census.gov/construction/nrc/xls/avg_starttocomp_cust.xlsx). Values read from the workbooks.
- NAHB, Eye on Housing, 2026-11-02, survey of October 2026, detached homes built for sale by builders on finished lots (https://eyeonhousing.org/2026/11/interior-finishes-the-most-time-consuming-stage-of-single-family-construction/): interior finishes 6.4 weeks, framing 3.7, rough-ins of the major systems 3.7, final steps 3.6, exterior finishes 3.4, site work and foundation "a little over two weeks each", together 25.3 weeks. None is for container homes.
