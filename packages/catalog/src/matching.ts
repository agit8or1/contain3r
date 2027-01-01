/**
 * Material matching (data-sources directive item 7): takeoff quantities → suitable catalog
 * products, purchase quantities and current prices, with approval.
 *
 * - Each takeoff item maps to catalog categories (ITEM_CATEGORIES). Items that are labour,
 *   layout-dependent or sized by an engineer have no category and a stated reason; records
 *   classed preliminary-engineering are never matched automatically.
 * - Candidates are compared with compareOffers: requirement first, then purchase quantity in the
 *   offer's sell unit (coverage, content, minimums), then the price chosen by the owner's
 *   price-source priority. The quantity is already after waste (the takeoff applied it), so no
 *   second waste is added here.
 * - A recommendation is only a suggestion. An estimate line exists only for an APPROVED product
 *   (substitutions only with approval). An approved product that is no longer offered, no longer
 *   meets the requirement or has no current price stays approved and shows the problem: it is
 *   never swapped silently. Missing prices are "No price", never zero.
 */
import { compareOffers, type Candidate, type OfferOption } from './compare.js';
import type { CategoryPath } from './categories.js';
import { selectPrice, type PriceObservation, type PriceSelectionOptions, type PriceSource } from './price.js';
import type { Unit } from './units.js';
import type { Check, Requirement } from './requirements.js';
import { sheetRequirement, type SheetLayoutInput, type SheetUse } from './sheet-purchase.js';
import { openingUnitCategories, withOpeningRequirement } from './opening-units.js';
import { emptyAvailabilityCounts, lineAvailability, type AvailabilityCounts, type LineAvailability } from './availability.js';

/** Why an item has no product category. */
const LABOR = 'Labor or work, not a product to buy.';
const ENGINEER = 'Sized by the engineer: match it once the member or system is specified.';
const LAYOUT = 'Depends on the detailed layout: choose the products in the item itself.';
const MEASURE = 'A measurement used by other lines, not a product.';

export const ITEM_CATEGORIES: Readonly<Record<string, readonly CategoryPath[] | { none: string }>> = {
  'adhesive.construction': ['hardware/general'],
  'adhesive.flooring': ['hardware/general', 'finishes/flooring'],
  'appliance.sauna-connection': { none: 'Depends on the heater chosen; done by the electrician.' },
  'appliance.water-heater-connection': { none: 'Depends on the water heater chosen; done by the licensed trades.' },
  'appliance.range-connection': {
    none: 'Depends on fuel and the range chosen; priced with the appliance and its connection.',
  },
  'cabinet.base': ['finishes/cabinets'],
  'cabinet.wall': ['finishes/cabinets'],
  'cabinet.layout': { none: LAYOUT },
  'ceiling.porch': ['finishes/panels'],
  'coating.exterior': ['finishes/paint'],
  'coating.exterior-primer': ['finishes/paint'],
  'coating.roof': ['finishes/paint', 'roofing/membranes'],
  'concrete.control-joint': { none: LABOR },
  'concrete.edge-form': ['foundations/forms'],
  'concrete.reinforcement': ['foundations/rebar'],
  'concrete.slab': ['foundations/concrete'],
  'concrete.vapor-retarder': ['foundations/vapor-drainage'],
  'container.panel-removed': { none: MEASURE },
  // cutting and fabrication (directive 2026-12-18 §3)
  'fabrication.cutting-method': { none: LABOR },
  'fabrication.panel-handling': { none: MEASURE },
  'fabrication.temporary-support': { none: ENGINEER },
  'disposal.steel-scrap': ['site/disposal'],
  'credit.steel-scrap': { none: 'A credit from the scrap recycler: enter their rate at pricing (nothing to buy).' },
  'subcontract.steel-cutting': { none: 'Priced from the fabricator’s quote (Contractors), not a product.' },
  // structural members and connections (directive 2026-12-18 §4, §5; sections entered by the user)
  'steel.structural-weight': { none: MEASURE },
  'steel.connection-plate': ['structural/plate'],
  'weld.joints': { none: MEASURE },
  'weld.segments': { none: MEASURE },
  'welding.wire': ['structural/welding'],
  'welding.wire-flux-core': ['structural/welding'],
  'welding.electrode': ['structural/welding'],
  'welding.filler': ['structural/welding'],
  'welding.shielding-gas': ['structural/welding'],
  'inspection.weld': { none: 'Inspection, priced from the inspector’s rate (rate library), not a product.' },
  'coating.weld-repair': ['finishes/paint'],
  'fastener.structural-bolt': ['structural/connectors'],
  'connector.container': ['structural/connectors'],
  'connection.custom-materials': { none: ENGINEER },
  'container.skin-roof': { none: MEASURE },
  'container.skin-walls': { none: MEASURE },
  'countertop.area': ['finishes/countertops'],
  'countertop.edge': { none: 'Fabrication, priced with the countertop.' },
  'decking.boards': ['framing/dimensional'],
  'drainage.downspout': ['roofing/gutters'],
  'drainage.gutter': ['roofing/gutters'],
  'drywall.gypsum-board': ['envelope/drywall'],
  'drywall.joint-compound': ['hardware/general'],
  'drywall.joint-tape': ['hardware/general'],
  'fastener.deck-screw': ['hardware/fasteners', 'framing/fasteners'],
  'fastener.door-install': ['hardware/fasteners', 'framing/fasteners'],
  'fastener.drywall-screw': ['hardware/fasteners', 'framing/fasteners'],
  'fastener.furring-screw': ['hardware/fasteners', 'framing/fasteners'],
  'fastener.plate-anchor': ['hardware/fasteners', 'foundations/anchors'],
  'fastener.roofing': ['hardware/fasteners'],
  'fastener.window-install': ['hardware/fasteners', 'framing/fasteners'],
  'fixture.shower-valve': ['plumbing/fixtures', 'plumbing/valves-fittings'],
  'fixture.tub-valve': ['plumbing/fixtures', 'plumbing/valves-fittings'],
  'flashing.sill-pan': ['windows/flashing-install'],
  'flashing.tape': ['windows/flashing-install'],
  'flooring.finish': ['finishes/flooring'],
  'flooring.transition': ['finishes/trim', 'finishes/flooring'],
  'flooring.underlayment': ['finishes/flooring'],
  // floor systems by floor finish (MATERIAL-ESTIMATING.md §11): each type its own product
  'flooring.vinyl-plank': ['finishes/flooring'],
  'flooring.laminate': ['finishes/flooring'],
  'flooring.hardwood': ['finishes/flooring'],
  'flooring.carpet': ['finishes/flooring'],
  'flooring.carpet-pad': ['finishes/flooring'],
  'flooring.tack-strip': ['finishes/flooring', 'hardware/general'],
  'flooring.rubber': ['finishes/flooring'],
  'flooring.concrete-topping': ['foundations/concrete', 'finishes/flooring'],
  'coating.floor-sealer': ['finishes/paint'],
  'fastener.flooring': ['hardware/fasteners', 'finishes/flooring'],
  'tile.floor-porcelain': ['finishes/flooring'],
  'framing.furring-strip': ['framing/dimensional'],
  'framing.header': ['framing/dimensional', 'framing/engineered'],
  'hardware.barn-hangers': ['doors/hardware'],
  'hardware.barn-pull': ['doors/hardware'],
  'hardware.barn-track': ['doors/hardware'],
  'hardware.bifold-knob': ['doors/hardware'],
  'hardware.bifold-track': ['doors/hardware'],
  'hardware.door-stop': ['doors/hardware'],
  'hardware.flush-bolt': ['doors/hardware'],
  'hardware.hinge': ['doors/hardware'],
  'hardware.lockset': ['doors/hardware'],
  'hardware.pocket-frame': ['doors/frames', 'doors/hardware'],
  'hardware.pocket-pull': ['doors/hardware'],
  'hardware.threshold': ['doors/weatherstripping', 'doors/hardware'],
  'hardware.weatherstrip': ['doors/weatherstripping'],
  'insulation.batt': ['envelope/mineral-wool', 'envelope/fiberglass'],
  'insulation.rigid-board': ['envelope/rigid'],
  'insulation.spray-foam': ['envelope/spray-foam'],
  'paint.door': ['finishes/paint'],
  'paint.exterior-trim': ['finishes/paint'],
  'paint.interior': ['finishes/paint'],
  'paint.primer-door': ['finishes/paint'],
  'paint.primer-interior': ['finishes/paint'],
  'stain.wood': ['finishes/paint'],
  'finish.clear-coat': ['finishes/paint'],
  'plumbing.supply-line': ['plumbing/valves-fittings'],
  'plumbing.supply-stop': ['plumbing/valves-fittings'],
  'plumbing.main-valve': ['plumbing/valves-fittings'],
  'plumbing.washer-hose': ['plumbing/valves-fittings'],
  'railing.guard': { none: 'Guard design depends on the height above grade and the code: choose it with the design.' },
  'roofing.area': { none: MEASURE },
  'roofing.container-drainage': { none: ENGINEER },
  'roofing.covering': ['roofing/metal', 'roofing/shingles'],
  'roofing.eave-trim': ['roofing/flashing'],
  'roofing.edge-trim': ['roofing/flashing'],
  'roofing.membrane': ['roofing/membranes'],
  'roofing.rake-trim': ['roofing/flashing'],
  'roofing.ridge-cap': ['roofing/flashing'],
  'roofing.underlayment': ['roofing/membranes'],
  'sealant.caulk-interior': ['waterproofing/sealants'],
  'sealant.exterior': ['waterproofing/sealants'],
  'sealant.interior-air-seal': ['waterproofing/sealants', 'envelope/spray-foam'],
  'sealant.roof-seam': ['waterproofing/sealants', 'roofing/membranes'],
  'sealant.silicone': ['waterproofing/sealants'],
  'sheathing.subfloor': ['framing/sheathing'],
  'stairs.exterior': { none: ENGINEER },
  'stairs.interior': { none: ENGINEER },
  'steel.cut-perimeter': { none: LABOR },
  'steel.opening-frame': { none: ENGINEER },
  'steel.removal-beam': { none: ENGINEER },
  'steel.removal-post': { none: ENGINEER },
  'structure.ceiling-framing': { none: ENGINEER },
  'structure.container-anchor': { none: ENGINEER },
  'structure.deck-framing': { none: ENGINEER },
  'structure.floor-framing': { none: ENGINEER },
  'structure.porch-framing': { none: ENGINEER },
  'structure.roof-framing': { none: ENGINEER },
  'tile.backer-board': ['finishes/panels'],
  'tile.backsplash': ['finishes/flooring'],
  'tile.floor': ['finishes/flooring'],
  'tile.wall': ['finishes/flooring'],
  'tile.grout': ['finishes/flooring', 'hardware/general'],
  'tile.thinset': ['finishes/flooring', 'hardware/general'],
  'trim.baseboard': ['finishes/trim'],
  'trim.casing': ['finishes/trim'],
  'trim.crown': ['finishes/trim'],
  'trim.exterior': ['finishes/trim', 'envelope/siding'],
  'waterproofing.membrane': ['waterproofing/membranes'],
  // weatherproofing design (directive 2026-12-18 §6, §7): fixed keys; the rest by prefix below
  'sealant.backer-rod': ['waterproofing/sealants'],
  'tape.butyl': ['waterproofing/sealants', 'waterproofing/membranes'],
  'gasket.epdm': ['waterproofing/sealants'],
  'fastener.flashing': ['hardware/fasteners'],
  'membrane.self-adhered': ['waterproofing/membranes'],
  'membrane.self-adhered-area': { none: MEASURE },
  'membrane.liquid': ['waterproofing/membranes'],
  'membrane.liquid-area': { none: MEASURE },
  'abrasive.blast-media': ['tools/cutting-consumables'],
  // roofing design: fixed keys
  'roof.membrane-fastener': ['roofing/membranes', 'hardware/fasteners'],
  'roof.membrane-plate': ['roofing/membranes', 'hardware/fasteners'],
  'roof.membrane-adhesive': ['roofing/membranes'],
  'roof.ballast': ['site/aggregate'],
  'roof.termination-bar': ['roofing/flashing'],
  'roof.panel': ['roofing/metal'],
  'roof.panel-count': { none: `${MEASURE} Panels are bought by length (the panel line).` },
  'roof.clip': ['roofing/metal', 'hardware/fasteners'],
  'roof.clip-fastener': ['hardware/fasteners'],
  'roof.ridge-cap': ['roofing/metal', 'roofing/flashing'],
  'roof.coated-area': { none: MEASURE },
  'roof.insulation-area': { none: `${MEASURE} Boards are bought by the board line.` },
  'roof.insulation-board': ['envelope/rigid'],
  'roof.insulation-fastener': ['hardware/fasteners', 'roofing/membranes'],
  'roof.cover-board': ['envelope/rigid', 'envelope/drywall'],
  'roof.cover-board-fastener': ['hardware/fasteners'],
  'roof.deck-sheet': ['framing/sheathing'],
  'roof.underlayment-roll': ['roofing/membranes'],
  'roof.edge-fastener': ['hardware/fasteners'],
  'roof.wall-flashing': ['roofing/flashing'],
  'roof.opening': { none: 'Skylights, hatches and curbs: choose the unit as a product.' },
  'roof.opening-flashing': ['roofing/flashing'],
  'roof.not-designed': { none: MEASURE },
  'structure.over-roof-supports': { none: ENGINEER },
  // foundation design: fixed keys
  'foundation.pier-concrete': ['foundations/concrete'],
  'foundation.pier-form': ['foundations/forms'],
  'foundation.pier-rebar': ['foundations/rebar'],
  'foundation.footing-concrete': ['foundations/concrete'],
  'foundation.footing-rebar': ['foundations/rebar'],
  'foundation.crawlspace-wall-concrete': ['foundations/concrete'],
  'foundation.crawlspace-vent': { none: 'Crawlspace vents: chosen for the wall and the free area the design asks for.' },
  'foundation.crawlspace-access': { none: 'Crawlspace access door: chosen for the opening in the wall.' },
  'foundation.grade-beam-concrete': ['foundations/concrete'],
  'foundation.grade-beam-rebar': ['foundations/rebar'],
  'foundation.slab-concrete': ['foundations/concrete'],
  'foundation.slab-edge-concrete': ['foundations/concrete'],
  'foundation.slab-base': ['site/aggregate'],
  'foundation.slab-mesh': ['foundations/rebar'],
  'foundation.slab-rebar': ['foundations/rebar'],
  'foundation.vapor-retarder': ['foundations/vapor-drainage', 'envelope/membranes'],
  'foundation.ground-cover': ['foundations/vapor-drainage', 'envelope/membranes'],
  'foundation.anchor-plate': { none: `${MEASURE} The plates are bought by their steel weight line.` },
  'foundation.anchor-plate-steel': ['structural/plate'],
  'foundation.anchor-bolt': ['foundations/anchors', 'structural/connectors'],
  'foundation.casting-clamp': ['structural/connectors'],
  'foundation.termite-barrier': { none: 'Physical termite barrier: by the installer’s quote.' },
  'subfloor.encapsulant': ['finishes/paint', 'finishes/flooring'],
  'subfloor.sheet': ['framing/sheathing'],
  'subfloor.fastener': ['hardware/fasteners', 'framing/fasteners'],
  'subfloor.leveling': ['finishes/flooring', 'foundations/concrete'],
  'floor.bridge-plate-steel': ['structural/plate'],
  'framing.stud-2x4': ['framing/dimensional'],
  'framing.plate-2x4': ['framing/dimensional'],
  'framing.stud-steel': ['framing/metal-studs'],
  'framing.track-steel': ['framing/metal-studs'],
  'fixture.kitchen-sink': ['plumbing/fixtures'],
  'fixture.faucet-kitchen': ['plumbing/fixtures'],
  'fixture.faucet-lavatory': ['plumbing/fixtures'],
  'fixture.toilet': ['plumbing/fixtures'],
  'fixture.vanity': ['finishes/cabinets', 'plumbing/fixtures'],
  'fixture.vanity-small': ['finishes/cabinets', 'plumbing/fixtures'],
  'fixture.basin-wall': ['plumbing/fixtures'],
  'fixture.bathtub-shower': ['plumbing/fixtures'],
  'fixture.sink-laundry': ['plumbing/fixtures'],
  'fixture.sink-utility': ['plumbing/fixtures'],
  'fixture.sink-bar': ['plumbing/fixtures'],
  'fixture.faucet-utility': ['plumbing/fixtures'],
  'fixture.vanity-double': ['finishes/cabinets', 'plumbing/fixtures'],
  'fixture.shower-tile-kit': ['plumbing/fixtures'],
  'fixture.shower-glass': ['plumbing/fixtures'],
  'fixture.tub-freestanding': ['plumbing/fixtures'],
  'shower.waterproofing': ['waterproofing/membranes'],
  'tile.shower': ['finishes/flooring'],
  'cabinet.tall': ['finishes/cabinets'],
  'appliance.sauna': { none: 'Sauna cabins are sold as kits by specialist makers: get a quote for the one chosen.' },
  'fixture.shower': ['plumbing/fixtures'],
  'fixture.bathtub': ['plumbing/fixtures'],
  'plumbing.sink-drain-kit': ['plumbing/drain-vent-septic', 'plumbing/valves-fittings'],
  'plumbing.dishwasher-kit': ['plumbing/valves-fittings'],
  'plumbing.ice-maker-kit': ['plumbing/valves-fittings'],
  'plumbing.wax-ring': ['plumbing/drain-vent-septic', 'plumbing/valves-fittings'],
  'plumbing.closet-bolts': ['plumbing/drain-vent-septic', 'plumbing/valves-fittings'],
  'plumbing.shower-drain': ['plumbing/drain-vent-septic'],
  'plumbing.tub-drain': ['plumbing/drain-vent-septic'],
  'appliance.disposer': ['appliances/kitchen'],
  'appliance.dishwasher': ['appliances/kitchen'],
  'appliance.range': ['appliances/kitchen'],
  'appliance.refrigerator': ['appliances/kitchen'],
  'appliance.washer': ['appliances/laundry'],
  'appliance.water-heater': ['plumbing/water-heaters'],
};

/** Items whose key is completed per design ('container.{spec}'; door and window units are by type and size). */
const ITEM_PREFIXES: readonly [string, readonly CategoryPath[] | { none: string }][] = [
  [
    'opening.',
    {
      none: 'This door or window line has no type and size (a file from an earlier version): take off the design again, or choose the product in the opening (Inspector → Product).',
    },
  ],
  ['container.', ['containers/iso', 'containers/modified']],
  ['labor.', { none: LABOR }],
  ['crew.', { none: LABOR }],
  ['equipment.', ['tools/rental', 'tools/tools']],
  ['consumable.', ['tools/cutting-consumables']],
  // structural members by the section entered ('steel.member.hss-4x4x1-4', 'steel.plate.pl-1-2')
  ['steel.member.', ['structural/tube', 'structural/beams', 'structural/channel', 'structural/angle']],
  ['steel.plate.', ['structural/plate']],
  ['fabrication.member-', { none: LABOR }],
  // weld length by category and place ('weld.container-joining.site')
  ['weld.', { none: 'Weld length: priced per foot of weld in the rate library or by the fabricator’s quote, not a product.' }],
  // weatherproofing design: joint lengths and areas are measures; sealant is bought by the cartridge
  ['seal.', { none: MEASURE }],
  ['sealant.joint-', { none: `${MEASURE} Sealant is bought by the cartridge line.` }],
  ['sealant.cartridge-', ['waterproofing/sealants']],
  ['flashing.metal-', ['roofing/flashing']],
  ['flashing.flexible', ['windows/flashing-install', 'waterproofing/membranes']],
  ['penetration.boot-', ['roofing/flashing', 'waterproofing/membranes']],
  ['protection.area-', { none: MEASURE }],
  ['prep.', { none: 'Surface preparation: labor and equipment, priced per square foot in the rate library or by the coating contractor’s quote.' }],
  ['coating.', ['finishes/paint']],
  // roofing design (directive 2026-12-18 §10): areas and lengths are measures; the rest by product
  ['roof.area-', { none: MEASURE }],
  ['roof.membrane-roll-', ['roofing/membranes']],
  ['roof.membrane-', { none: `${MEASURE} The membrane is bought by the roll line.` }],
  ['roof.edge-metal-piece', ['roofing/flashing']],
  ['roof.edge-metal', { none: `${MEASURE} Edge metal is bought by the piece line.` }],
  ['roof.gutter-none', { none: MEASURE }],
  ['roof.gutter', ['roofing/gutters']],
  ['roof.downspout', ['roofing/gutters']],
  ['roof.drain', ['plumbing/drain-vent-septic', 'roofing/gutters']],
  ['roof.overflow-', ['plumbing/drain-vent-septic', 'roofing/gutters']],
  ['roof.uplift-design', { none: ENGINEER }],
  // foundation design (directive 2026-12-18 §11)
  ['foundation.not-designed', { none: MEASURE }],
  ['foundation.support-point', { none: `${MEASURE} Each support is priced by its pier, footing or pile lines, or as an engineering allowance in the rate library.` }],
  ['foundation.footing-length', { none: MEASURE }],
  ['foundation.crawlspace-wall-area', { none: MEASURE }],
  ['foundation.grade-beam-length', { none: MEASURE }],
  ['foundation.pile-length', { none: MEASURE }],
  ['foundation.slab-area', { none: MEASURE }],
  ['foundation.ground-cover-area', { none: MEASURE }],
  ['foundation.pile-', { none: ENGINEER }],
  ['foundation.casting-weld', { none: 'Weld length: priced per foot of weld in the rate library or by the fabricator’s quote, not a product.' }],
  ['foundation.termit', { none: 'Pest treatment: priced by the applicator’s quote or per square or linear foot in the rate library.' }],
  ['foundation.termite-bait', { none: 'Bait stations: by the pest-control contractor.' }],
  ['subfloor.retain', { none: MEASURE }],
  ['subfloor.encapsulate', { none: MEASURE }],
  ['subfloor.replace', { none: MEASURE }],
  ['subfloor.removal', { none: LABOR }],
  ['floor.bridge-steel-plate', { none: `${MEASURE} The plate is bought by its weight line.` }],
  ['floor.bridge-', ['finishes/flooring', 'structural/plate']],
];

/** Categories to search for an item, or why there are none. Unknown (custom) items: none. */
export function categoriesFor(itemKey: string): { categories: readonly CategoryPath[] } | { none: string } {
  const unit = openingUnitCategories(itemKey);
  if (unit) return { categories: unit };
  const m = ITEM_CATEGORIES[itemKey] ?? ITEM_PREFIXES.find(([p]) => itemKey.startsWith(p))?.[1];
  if (!m)
    return {
      none: 'No product category is defined for this item yet: choose a product in the catalog and approve it.',
    };
  return Array.isArray(m) ? { categories: m as readonly CategoryPath[] } : (m as { none: string });
}

/**
 * What pricing an item needs (cost dashboard): a product to buy, a member or system the engineer
 * sizes, a service, something to choose first; or nothing of its own, because it is a measurement
 * other lines use or work priced by its hours.
 */
export type ItemScope = 'product' | 'engineering' | 'service' | 'choose' | 'measure' | 'work';
export function itemScope(itemKey: string): ItemScope {
  const c = categoriesFor(itemKey);
  if ('categories' in c) return 'product';
  if (c.none.startsWith(MEASURE) || itemKey.startsWith('credit.')) return 'measure';
  if (c.none === LABOR || itemKey === 'countertop.edge' || itemKey.startsWith('weld.') || itemKey === 'foundation.casting-weld') return 'work';
  if (c.none === ENGINEER) return 'engineering';
  if (/^(prep|inspection|subcontract)\.|^foundation\.termit/.test(itemKey)) return 'service';
  return 'choose';
}

/** Units a takeoff quantity can have (the takeoff's units; all are catalog units). */
export const TAKEOFF_MATCH_UNITS = ['ea', 'lf', 'sf', 'bf', 'cy', 'cf', 'gal', 'lb', 'sq'] as const;

export interface MatchItem {
  itemKey: string;
  label: string;
  unit: Unit;
  /** after waste and rounding (takeoff withWaste) */
  quantity: number;
  /** weakest confidence among the item's records */
  confidence?: string;
  /** what the product must meet (from the design); unknown data never meets it */
  requirement?: Requirement;
  /**
   * Sheet goods: the design's sheet count per stock size, sent only when every boarded surface
   * has a known size. Offers whose product records a laid-out size are bought by that count.
   */
  sheetLayout?: SheetLayoutInput;
}

export interface ApprovedMatch {
  productId: string;
  offerId: string;
}

export interface MatchOption {
  productId: string;
  productName: string;
  manufacturer?: string;
  model?: string;
  offerId: string;
  supplierId: string;
  supplierSku?: string;
  /** the supplier's product page (from the offer), for links and QR codes */
  url?: string;
  preferred: boolean;
  eligible: boolean;
  requirement: string;
  /** each requirement check with its evidence (empty without requirements) */
  checks: Check[];
  sellUnit: string;
  packs: number | null;
  /** what the packs provide, and how much more than needed, in the item's unit */
  purchased: number | null;
  overage: number | null;
  packPriceCents: number | null;
  extendedCents: number | null;
  price: { basis: string; text: string; source: PriceSource; sourceLabel: string; rank: number; stale: boolean; observationId: string; observedAt: string } | null;
  gaps: string[];
  steps: string[];
  /** the supplier's latest stock report against the packs needed (absent in older snapshots) */
  availability?: LineAvailability;
  /** bought by the sheet layout for this product's size (absent: bought by area) */
  sheetLayout?: SheetUse;
}

export type MatchStatus =
  | 'approved'
  | 'approved-problem'
  | 'suggested'
  | 'no-priced-candidate'
  | 'no-eligible-candidate'
  | 'no-candidates'
  | 'not-matchable'
  | 'engineering';

export interface MatchResult {
  itemKey: string;
  label: string;
  unit: Unit;
  quantity: number;
  status: MatchStatus;
  reason?: string;
  categories: readonly CategoryPath[];
  approved: MatchOption | null;
  /** problem with the approved product (gone, fails requirement, no price, unit) */
  approvedProblem?: string;
  recommended: MatchOption | null;
  /** up to `limit` options: eligible priced (cheapest first), eligible unpriced, ineligible */
  options: MatchOption[];
  /** the cheapest eligible priced option of each supplier that `options` leaves out (absent: none) */
  otherSuppliers?: MatchOption[];
  candidates: number;
  /** when the approved product is out of stock or short: the cheapest eligible priced option
   * reported in stock for the whole quantity (a suggestion; never applied without approval) */
  availableAlternative?: MatchOption;
}

export interface MatchSummary {
  items: number;
  approved: number;
  /** approved lines with a current price */
  priced: number;
  /** approved lines without a usable price (shown as "No price") */
  approvedUnpriced: number;
  suggested: number;
  unmatched: number;
  notMatchable: number;
  /** sum of approved priced lines; null when nothing is priced */
  approvedTotalCents: number | null;
  /** price sources used by the approved priced lines */
  sourceMix: Partial<Record<PriceSource, number>>;
  /** approved priced lines for which a cheaper eligible offer exists (not used unless approved) */
  withLowerPrice: number;
  possibleSavingsCents: number;
  /** availability of the approved products (lines with an approved option) */
  availability: AvailabilityCounts;
}

export interface MatchContext {
  /** candidates per category (products with their offers) */
  candidates: (category: CategoryPath) => readonly Candidate[];
  /** the candidate for an approved offer outside the item's categories (a product the user chose) */
  offerCandidate?: (offerId: string) => Candidate | undefined;
  prices: readonly PriceObservation[];
  now: Date;
  priceOpts?: PriceSelectionOptions;
  approved?: Readonly<Record<string, ApprovedMatch>>;
  preferredSuppliers?: ReadonlySet<string>;
  limit?: number;
  /** availability reports older than this many days are marked out of date (default 7) */
  availabilityStaleDays?: number;
}

function toOption(o: OfferOption, ctx: MatchContext, item: MatchItem, sheets?: SheetUse): MatchOption {
  // bought in sheets: what the packs provide is shown in sheets (sheetLayout), not in the item's
  // unit, and there is no "over" against the takeoff's area (its flat allowance does not apply)
  const inItemUnit = o.purchase.required.unit === item.unit;
  const sel = o.purchase.price ? selectPrice(o.offer.id, ctx.prices, ctx.now, ctx.priceOpts ?? {}) : null;
  return {
    productId: o.product.id,
    productName: o.product.name,
    ...(o.product.manufacturer ? { manufacturer: o.product.manufacturer } : {}),
    ...(o.product.model ? { model: o.product.model } : {}),
    offerId: o.offer.id,
    supplierId: o.offer.supplierId,
    ...(o.offer.supplierSku ? { supplierSku: o.offer.supplierSku } : {}),
    ...(o.offer.url ? { url: o.offer.url } : {}),
    preferred: !!ctx.preferredSuppliers?.has(o.offer.supplierId),
    eligible: o.eligible,
    requirement: o.requirement.result,
    checks: o.requirement.checks,
    sellUnit: o.offer.sellUnit.unit,
    packs: o.purchase.packs,
    purchased: inItemUnit ? (o.purchase.purchased?.value ?? null) : null,
    overage: inItemUnit && !sheets ? (o.purchase.overage?.value ?? null) : null,
    packPriceCents: o.purchase.packPriceCents,
    extendedCents: o.purchase.extendedCents,
    price:
      o.purchase.price && sel
        ? {
            basis: o.purchase.price.basis,
            text: o.purchase.price.text,
            source: sel.source,
            sourceLabel: sel.sourceLabel,
            rank: sel.rank,
            stale: sel.stale,
            observationId: sel.observation.id,
            observedAt: sel.observation.observedAt,
          }
        : null,
    gaps: o.purchase.gaps.map((g) => g.message),
    steps: o.purchase.steps,
    availability: lineAvailability(o.offer.id, ctx.prices, o.purchase.packs, ctx.now, ctx.availabilityStaleDays),
    ...(sheets ? { sheetLayout: sheets } : {}),
  };
}

/** Match one item. */
export function matchItem(item: MatchItem, ctx: MatchContext): MatchResult {
  const base = {
    itemKey: item.itemKey,
    label: item.label,
    unit: item.unit,
    quantity: item.quantity,
    approved: null,
    recommended: null,
    options: [],
    candidates: 0,
  };
  const approvedRef = ctx.approved?.[item.itemKey];
  const cats = categoriesFor(item.itemKey);
  const categories = 'categories' in cats ? cats.categories : [];
  if (item.confidence === 'preliminary-engineering' && !approvedRef)
    return {
      ...base,
      categories,
      status: 'engineering',
      reason: 'Preliminary engineering quantity: match it after the engineer specifies it.',
    };
  if (!('categories' in cats) && !approvedRef)
    return { ...base, categories, status: 'not-matchable', reason: cats.none };

  const seen = new Set<string>();
  const cands: Candidate[] = [];
  for (const c of categories)
    for (const x of ctx.candidates(c))
      if (!seen.has(x.offer.id)) {
        seen.add(x.offer.id);
        cands.push(x);
      }
  if (approvedRef && !seen.has(approvedRef.offerId)) {
    const x = ctx.offerCandidate?.(approvedRef.offerId);
    if (x) cands.push(x);
  }
  const sheetUse = new Map<string, SheetUse>();
  const layout = item.sheetLayout;
  const cmp = compareOffers(
    {
      id: item.itemKey,
      label: item.label,
      requirement: withOpeningRequirement(item.itemKey, item.requirement) ?? { ranges: [], certifications: [], minLevel: 'unverified' },
      required: { value: item.quantity, unit: item.unit },
      candidates: cands,
      ...(layout?.sizes.length
        ? {
            requiredFor: (c: Candidate) => {
              const r = sheetRequirement(layout, c);
              if (!('use' in r)) return { note: r.note };
              sheetUse.set(c.offer.id, r.use);
              return { required: r.required, offer: r.offer, note: r.note };
            },
          }
        : {}),
    },
    ctx.prices,
    ctx.now,
    ctx.priceOpts ?? {},
  );
  const options = cmp.options.map((o) => toOption(o, ctx, item, sheetUse.get(o.offer.id)));
  // preferred suppliers first among equally eligible priced options, then cheapest
  const priced = options.filter((o) => o.eligible && o.extendedCents !== null);
  const recommended = priced.find((o) => o.preferred) ?? priced[0] ?? null;
  const limit = ctx.limit ?? 5;
  const named = new Set(options.slice(0, limit).filter((o) => o.eligible && o.extendedCents !== null).map((o) => o.supplierId));
  const otherSuppliers = priced.filter((o) => !named.has(o.supplierId) && named.add(o.supplierId));
  const rest = otherSuppliers.length ? { otherSuppliers } : {};

  if (approvedRef) {
    const a = options.find((o) => o.offerId === approvedRef.offerId && o.productId === approvedRef.productId) ?? null;
    let problem: string | undefined;
    if (!a) problem = 'The approved product or supplier offer is no longer available in the catalog for this item.';
    else if (!a.eligible)
      problem = `The approved product ${a.requirement === 'fails' ? 'does not meet' : 'is not verified against'} the requirements: ${a.checks
        .filter((c) => c.result !== 'meets')
        .map((c) => `${c.what} ${c.detail}`)
        .join('; ')}.`;
    else if (a.extendedCents === null) problem = a.gaps.join(' ') || 'No price.';
    const alt =
      a?.availability?.level === 'problem'
        ? options.find((o) => o.offerId !== a.offerId && o.eligible && o.extendedCents !== null && o.availability?.level === 'ok' && o.availability.covers === 'yes')
        : undefined;
    return {
      ...base,
      categories,
      status: problem ? 'approved-problem' : 'approved',
      approved: a,
      ...(problem ? { approvedProblem: problem } : {}),
      recommended,
      options: options.slice(0, limit),
      ...rest,
      candidates: options.length,
      ...(alt ? { availableAlternative: alt } : {}),
    };
  }
  if (!options.length)
    return {
      ...base,
      categories,
      status: 'no-candidates',
      reason: `No catalog product in ${categories.join(' or ')} is offered by a supplier yet.`,
    };
  return {
    ...base,
    categories,
    status: recommended ? 'suggested' : options.some((o) => o.eligible) ? 'no-priced-candidate' : 'no-eligible-candidate',
    ...(recommended
      ? {}
      : options.some((o) => o.eligible)
        ? { reason: 'Products meet the requirements but none has a current price in a compatible unit: No price.' }
        : {
            reason: `No offered product meets the requirements (${options.filter((o) => o.requirement === 'fails').length} fail, ${options.filter((o) => o.requirement === 'unknown').length} need verified data).`,
          }),
    recommended,
    options: options.slice(0, limit),
    ...rest,
    candidates: options.length,
  };
}

/** Lower total available for an approved, priced line (a suggestion only), or 0. */
export function possibleSavingCents(r: MatchResult): number {
  const a = r.approved;
  const b = r.recommended;
  if (r.status !== 'approved' || !a || !b || a.extendedCents === null || b.extendedCents === null || b.offerId === a.offerId) return 0;
  return Math.max(0, a.extendedCents - b.extendedCents);
}

/** Summary of match results (also used to merge results checked in batches). */
export function summariseMatches(results: readonly MatchResult[]): MatchSummary {
  const approvedRows = results.filter((r) => r.status === 'approved' || r.status === 'approved-problem');
  const pricedRows = results.filter((r) => r.status === 'approved' && r.approved?.extendedCents !== null && r.approved?.extendedCents !== undefined);
  const sourceMix: Partial<Record<PriceSource, number>> = {};
  for (const r of pricedRows) if (r.approved?.price) sourceMix[r.approved.price.source] = (sourceMix[r.approved.price.source] ?? 0) + 1;
  const savings = results.map(possibleSavingCents);
  const availability = emptyAvailabilityCounts();
  for (const r of approvedRows) if (r.approved) availability[r.approved.availability?.level ?? 'unknown']++;
  return {
    items: results.length,
    approved: approvedRows.length,
    priced: pricedRows.length,
    approvedUnpriced: approvedRows.length - pricedRows.length,
    suggested: results.filter((r) => r.status === 'suggested').length,
    unmatched: results.filter((r) => r.status === 'no-candidates' || r.status === 'no-priced-candidate' || r.status === 'no-eligible-candidate').length,
    notMatchable: results.filter((r) => r.status === 'not-matchable' || r.status === 'engineering').length,
    approvedTotalCents: pricedRows.length ? pricedRows.reduce((s, r) => s + r.approved!.extendedCents!, 0) : null,
    sourceMix,
    withLowerPrice: savings.filter((x) => x > 0).length,
    possibleSavingsCents: savings.reduce((a, b) => a + b, 0),
    availability,
  };
}

export function matchItems(items: readonly MatchItem[], ctx: MatchContext): { results: MatchResult[]; summary: MatchSummary } {
  const results = items.map((i) => matchItem(i, ctx));
  return { results, summary: summariseMatches(results) };
}
