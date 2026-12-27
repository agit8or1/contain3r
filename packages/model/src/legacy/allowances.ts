/**
 * Allowances: one rate per element of the classic takeoff (containers, doors and windows, walls,
 * outdoor areas, roofs, interior finish).
 *
 * Until 2026-12-18 these were the rates hardcoded in the original Oasis Container Home Studio,
 * with no supplier, date or location (ADR 0002). At the owner's request (2026-12-18: "search
 * online and update pricing for containers, etc. average pricing, not low, not high") they are now
 * PUBLISHED MARKET AVERAGES (ADR 0023): for each line, the middle of the typical United States
 * price in cost guides and dealer price lists read on 2026-12-18, with the low and high of the
 * range, what the price includes and every source (MARKET_AVERAGES). They are national averages,
 * not a quote and not a supplier price: local prices differ, and the owner can edit any rate.
 *
 * Money is integer US cents.
 */
import { CONTAINERS, OPENINGS, OUTDOOR, WALLS } from './catalog.js';

export type AllowanceUnit = 'ea' | 'lf' | 'sf';
/** market-average: researched published average (MARKET_AVERAGES); legacy-placeholder: the original tool's unsourced rate (files from before 2026-12-18); user: edited */
export type AllowanceSource = 'market-average' | 'legacy-placeholder' | 'user';

export interface Allowance {
  label: string;
  unit: AllowanceUnit;
  rateCents: number;
  source: AllowanceSource;
  /** ISO timestamp of the last user edit */
  updatedAt?: string;
}
export type AllowanceTable = Record<string, Allowance>;

export interface MarketSource {
  title: string;
  url: string;
  /** the date the page states (published or updated) */
  date: string;
}
export interface MarketAverage {
  /** typical low and high, in dollars per unit */
  low: number;
  high: number;
  /** the rate used, in dollars per unit: the middle of the typical prices */
  mid: number;
  /** what the price includes */
  includes: string;
  /** how the middle was set */
  method: string;
  sources: MarketSource[];
  /** fewer than two independent sources, or interpolated to this size */
  weak?: string;
}

/** When the averages were researched, and where they apply. */
export const MARKET_RESEARCHED = '2026-12-18';
export const MARKET_REGION = 'United States, national';

const AM = { title: 'AM Shipping Containers: How much does a shipping container cost in 2026?', url: 'https://amshippingcontainers.com/blog/how-much-does-a-shipping-container-cost-in-2026', date: '2026-07-17' };
const TP = { title: 'TP Trailers: How much does a shipping container cost? (2026 prices)', url: 'https://tptrailersinc.com/blog/how-much-does-a-shipping-container-cost', date: '2026-10' };
const SIMPLEBOX = { title: 'SimpleBox Container Price Index', url: 'https://getsimplebox.com/container-price-index-report/', date: '2026-11' };
const BOXHUB = { title: 'BoxHub: new shipping containers (listing)', url: 'https://www.boxhub.com/buy-shipping-containers/new', date: 'undated, read 2026-12-18' };
const EVEON = { title: 'Eveon Containers: How much does a shipping container cost?', url: 'https://eveoncontainers.com/en-US/news/market-insights/how-much-does-a-shipping-container-cost', date: '2026-11-19' };
const FIXR_ENTRY = { title: 'Fixr: entry door installation cost', url: 'https://www.fixr.com/costs/entry-door-installation', date: '2025-01-31' };
const HW_EXT_DOOR = { title: 'Homewyse: cost to install an exterior door', url: 'https://www.homewyse.com/services/cost_to_install_exterior_door.html', date: '2026-05' };
const DOORNMORE = { title: 'Doornmore: door installation cost in 2026', url: 'https://www.doornmore.com/blog/door-installation-cost-in-2026', date: '2026-03-30' };
const HW_FRENCH = { title: 'Homewyse: cost to install French doors', url: 'https://www.homewyse.com/services/cost_to_install_french_doors.html', date: '2026-05' };
const BV_FRENCH = { title: 'Bob Vila: cost to install French doors', url: 'https://www.bobvila.com/articles/cost-to-install-french-doors/', date: '2023-03' };
const FIXR_SLIDING = { title: 'Fixr: sliding patio door installation cost', url: 'https://www.fixr.com/costs/sliding-patio-door-installation', date: '2025-01-31' };
const TOH_SLIDING = { title: 'This Old House: sliding patio door cost', url: 'https://www.thisoldhouse.com/windows/sliding-patio-door-cost', date: '2026-11-02' };
const BV_DOOR = { title: 'Bob Vila: door installation cost', url: 'https://www.bobvila.com/articles/door-installation-cost/', date: '2024-04' };
const FIXR_VINYL = { title: 'Fixr: vinyl window installation cost', url: 'https://www.fixr.com/costs/vinyl-window-installation', date: '2026-01-21' };
const TOH_WINDOW = { title: 'This Old House: window replacement cost', url: 'https://www.thisoldhouse.com/windows/window-replacement-cost', date: '2026-12-09' };
const HW_VINYL = { title: 'Homewyse: cost to install vinyl windows', url: 'https://www.homewyse.com/services/cost_to_install_vinyl_windows.html', date: '2026-05' };
const FIXR_PICTURE = { title: 'Fixr: picture window installation cost', url: 'https://www.fixr.com/costs/picture-window-installation', date: '2025-01-31' };
const TH_PICTURE = { title: 'Today’s Homeowner: picture window cost', url: 'https://todayshomeowner.com/windows/cost/picture-window-cost/', date: '2025-09-03' };
const MODERNIZE = { title: 'Modernize: window prices', url: 'https://modernize.com/windows/prices', date: '2026-08-12' };
const LC_WALL = { title: 'LatestCost: cost to build a wall per foot (U.S.)', url: 'https://latestcost.com/cost-build-wall-per-foot-u-s/', date: '2026-10-22' };
const LC_PARTITION = { title: 'LatestCost: cost to build a partition wall 2026', url: 'https://latestcost.com/cost-build-partition-wall/', date: '2026-09-14' };
const COUNTBRICKS = { title: 'CountBricks: cost of building an interior wall', url: 'https://www.countbricks.com/post/cost-of-building-interior-wall', date: '2026-02-02' };
const ERGEON = { title: 'Ergeon: how much does a deck cost?', url: 'https://www.ergeon.com/blog/post/how-much-does-a-deck-cost', date: '2026-12-17' };
const ADV_LUMBER = { title: 'Advantage Lumber blog: deck cost per square foot', url: 'https://blog.advantagelumber.com/', date: '2026-03-04' };
const FIXR_DECK = { title: 'Fixr: cost to build a deck', url: 'https://www.fixr.com/costs/build-deck', date: '2023-01-11' };
const LAWNSTARTER = { title: 'LawnStarter: concrete patio price', url: 'https://www.lawnstarter.com/blog/cost/concrete-patio-price/', date: '2026-10-23' };
const LAWNLOVE = { title: 'LawnLove: concrete patio cost', url: 'https://lawnlove.com/blog/concrete-patio-cost/', date: '2026-10-05' };
const HW_PATIO = { title: 'Homewyse: cost to install a concrete patio', url: 'https://www.homewyse.com/services/cost_to_install_concrete_patio.html', date: '2026-05' };
const LC_DECKSTAIRS = { title: 'LatestCost: deck stair building cost guide 2026', url: 'https://latestcost.com/', date: '2026-01-18' };
const LC_EXTSTAIRS = { title: 'LatestCost: exterior staircase cost to second floor', url: 'https://latestcost.com/', date: '2026-01-16' };
const IC_STAIRS = { title: 'Inch Calculator: deck stairs cost guide', url: 'https://www.inchcalculator.com/deck-stairs-cost-guide/', date: '2023-07-17' };
const FIXR_FLAT = { title: 'Fixr: flat roof installation cost', url: 'https://www.fixr.com/costs/flat-roof-installation', date: '2026-01-27' };
const TOH_FLAT = { title: 'This Old House: flat roof replacement cost', url: 'https://www.thisoldhouse.com/roofing/flat-roof-replacement-cost', date: '2026-11-12' };
const FIXR_SHINGLE = { title: 'Fixr: asphalt roof shingles installation cost', url: 'https://www.fixr.com/costs/asphalt-roof-shingles-installation', date: '2026-01-21' };
const FIXR_METAL = { title: 'Fixr: guide to metal roofing', url: 'https://www.fixr.com/articles/guide-to-metal-roofing', date: '2026-01-23' };
const TOH_ROOF = { title: 'This Old House: shingles vs. metal roof cost', url: 'https://www.thisoldhouse.com/roofing/shingles-vs-metal-roof-cost', date: '2026-12-09' };
const CONEXWEST = { title: 'Conexwest: shipping container home cost vs traditional home (2026)', url: 'https://www.conexwest.com/blog', date: '2026' };
const LC_CONTAINER = { title: 'LatestCost: container home cost per square foot', url: 'https://latestcost.com/container-home-cost-per-square-foot/', date: '2026-10-09' };
const BV_CONTAINER = { title: 'Bob Vila: container home cost', url: 'https://www.bobvila.com/articles/container-home-cost', date: '2024-06-27' };

const ONE_TRIP = 'One-trip (new) container, per unit, before delivery. Used cargo-worthy or wind-and-watertight boxes cost less (a 40 ft high cube about $2,200–3,700); prices are lower near ports and higher inland.';

/** Researched published averages, per allowance key (US dollars per unit). */
export const MARKET_AVERAGES: Readonly<Record<string, MarketAverage>> = {
  'container.20std': { low: 2800, high: 4600, mid: 3500, includes: ONE_TRIP, method: 'Mean of the dealers’ averages (4,000; 3,600; 2,900 and 3,700 by region; 2,710).', sources: [AM, TP, SIMPLEBOX, BOXHUB] },
  'container.20hc': { low: 3700, high: 5000, mid: 3850, includes: ONE_TRIP, method: 'The 20 ft standard average plus the high-cube premium (about $350) one dealer publishes.', sources: [AM], weak: 'One source only.' },
  'container.40std': { low: 3700, high: 6200, mid: 4950, includes: ONE_TRIP, method: 'Mean of two dealers’ averages (5,450; 4,450).', sources: [AM, TP, EVEON] },
  'container.40hc': { low: 4000, high: 6500, mid: 5000, includes: ONE_TRIP, method: 'Mean of the dealers’ averages (5,700; 4,800; 4,250 and 5,000 by region).', sources: [AM, TP, SIMPLEBOX, EVEON] },
  'opening.door': { low: 950, high: 1775, mid: 1350, includes: 'Exterior prehung entry door about 36 × 80 in, steel or fiberglass, mid-grade, installed (unit and labour).', method: 'National average of one guide ($1,353), checked against two others ($1,450; $1,208).', sources: [FIXR_ENTRY, DOORNMORE, HW_EXT_DOOR, BV_DOOR] },
  'opening.doubleDoor': { low: 1500, high: 4000, mid: 2400, includes: 'Exterior pair or French door about 72 × 80 in, installed.', method: 'Mean of three guides’ midpoints (2,165; 2,150; 2,875).', sources: [HW_FRENCH, DOORNMORE, BV_FRENCH] },
  'opening.slidingDoor': { low: 1200, high: 3250, mid: 1950, includes: 'Sliding patio door about 72 × 80 in, vinyl or aluminium, mid-grade, installed.', method: 'Mean of four guides (1,650; 1,260; 2,150; 2,756).', sources: [FIXR_SLIDING, TOH_SLIDING, DOORNMORE, BV_DOOR] },
  'opening.window': { low: 450, high: 800, mid: 575, includes: 'Vinyl single- or double-hung window about 36 × 48 in, double-pane, installed.', method: 'National average of one guide ($575), checked against two others ($472–551; $601).', sources: [FIXR_VINYL, TOH_WINDOW, HW_VINYL] },
  'opening.largeWindow': { low: 500, high: 1300, mid: 900, includes: 'Window about 60 × 60 in, installed.', method: 'Guides price nearby sizes (24–32 sf $487–886; 71 × 47 in $1,050; 47 × 53 in $850); the middle of those.', sources: [FIXR_PICTURE, TH_PICTURE], weak: 'Interpolated: no source prices this exact size.' },
  'opening.picWindow': { low: 600, high: 2500, mid: 1300, includes: 'Picture (fixed) window about 96 × 60 in, installed. Framing a wide opening in container steel is not included.', method: 'Between one guide’s 33–44 sf range ($580–1,056) and a large picture unit plus labour ($1,300–3,300), weighted to the first.', sources: [FIXR_PICTURE, MODERNIZE, TH_PICTURE], weak: 'Interpolated: no source prices this exact size.' },
  'wall.interior': { low: 20, high: 60, mid: 35, includes: 'Interior wall about 8 ft tall: studs, 1/2 in drywall both sides, taped and painted, per linear foot. Insulated: about $45.', method: 'The stated average of one guide ($35), within two others’ ranges ($20–40; $20–30).', sources: [LC_WALL, LC_PARTITION, COUNTBRICKS] },
  'wall.partition': { low: 15, high: 40, mid: 28, includes: 'Light partition: studs and drywall both sides, basic finish, no insulation, per linear foot.', method: 'Mean of two guides’ midpoints (30; 25).', sources: [LC_PARTITION, COUNTBRICKS] },
  'outdoor.deck': { low: 25, high: 75, mid: 42, includes: 'Deck installed, per square foot: the middle of pressure-treated (about $35) and composite (about $50).', method: 'Mean of the guides’ midpoints for each material, then the middle of the two.', sources: [ERGEON, ADV_LUMBER, FIXR_DECK] },
  'outdoor.patio': { low: 5, high: 12, mid: 8, includes: 'Concrete patio, 4 in slab, broom finish, per square foot.', method: 'Mean of four stated figures (6.60; 5.35; 11.47; 10).', sources: [LAWNSTARTER, LAWNLOVE, HW_PATIO] },
  'outdoor.stairs': { low: 2500, high: 8000, mid: 4750, includes: 'One flight of exterior wood stairs (8–9 ft rise, about 14 risers) with railing.', method: 'Mean of three figures (3,150; 6,700; 4,460 scaled to 14 steps with railing).', sources: [LC_DECKSTAIRS, LC_EXTSTAIRS, IC_STAIRS], weak: 'Few sources for this item.' },
  'outdoor.roofFlat': { low: 4.5, high: 13, mid: 8, includes: 'Low-slope membrane roof (TPO or EPDM), installed, per square foot. Without added insulation.', method: 'Between one guide’s average ($7.13) and another’s midpoints ($9.50–11).', sources: [FIXR_FLAT, TOH_FLAT] },
  'outdoor.roofPitched': { low: 4, high: 30, mid: 8.5, includes: 'Roof covering only (asphalt architectural shingles about $6, metal about $11), per square foot. Framing over the containers is NOT included.', method: 'The middle of the shingle and metal averages.', sources: [FIXR_SHINGLE, FIXR_METAL, TOH_ROOF] },
  'finish.interior': { low: 20, high: 65, mid: 40, includes: 'Container-home interior finish per square foot of floor: insulation, wall and ceiling linings, flooring, trim and paint. Kitchen and bath fixtures not included.', method: 'Mean of a build-up from per-sf prices (about $35) and a builder’s guide midpoint ($45).', sources: [CONEXWEST, LC_CONTAINER, BV_CONTAINER] },
};

const LABELS: Record<string, [string, AllowanceUnit]> = {
  'container.20std': [CONTAINERS['20std'].label, 'ea'],
  'container.20hc': [CONTAINERS['20hc'].label, 'ea'],
  'container.40std': [CONTAINERS['40std'].label, 'ea'],
  'container.40hc': [CONTAINERS['40hc'].label, 'ea'],
  'opening.door': [OPENINGS.door.label, 'ea'],
  'opening.doubleDoor': [OPENINGS.doubleDoor.label, 'ea'],
  'opening.slidingDoor': [OPENINGS.slidingDoor.label, 'ea'],
  'opening.window': [OPENINGS.window.label, 'ea'],
  'opening.largeWindow': [OPENINGS.largeWindow.label, 'ea'],
  'opening.picWindow': [OPENINGS.picWindow.label, 'ea'],
  'wall.interior': [WALLS.interior.label, 'lf'],
  'wall.partition': [WALLS.partition.label, 'lf'],
  'outdoor.deck': [OUTDOOR.deck.label, 'sf'],
  'outdoor.patio': [OUTDOOR.patio.label, 'sf'],
  'outdoor.stairs': [OUTDOOR.stairs.label, 'ea'],
  'outdoor.roofFlat': [OUTDOOR.roofFlat.label, 'sf'],
  'outdoor.roofPitched': [OUTDOOR.roofPitched.label, 'sf'],
  'finish.interior': ['Interior finish (per sf of container footprint)', 'sf'],
};

/** The original tool's unsourced rates (index.html @ fdb21fb), kept to recognise them in old files. */
export const LEGACY_PLACEHOLDER_DOLLARS: Readonly<Record<string, number>> = {
  'container.20std': 3500, 'container.20hc': 4200, 'container.40std': 5500, 'container.40hc': 6500,
  'opening.door': 800, 'opening.doubleDoor': 1600, 'opening.slidingDoor': 1900, 'opening.window': 500,
  'opening.largeWindow': 900, 'opening.picWindow': 1800, 'wall.interior': 55, 'wall.partition': 35,
  'outdoor.deck': 35, 'outdoor.patio': 18, 'outdoor.stairs': 1200, 'outdoor.roofFlat': 12,
  'outdoor.roofPitched': 18, 'finish.interior': 80,
};

const DEFAULTS: Record<string, Allowance> = Object.fromEntries(
  Object.entries(LABELS).map(([k, [label, unit]]) => [k, { label, unit, rateCents: Math.round(MARKET_AVERAGES[k]!.mid * 100), source: 'market-average' as const }]),
);

export const ALLOWANCE_KEYS = Object.freeze(Object.keys(DEFAULTS));

export function defaultAllowances(): AllowanceTable {
  return JSON.parse(JSON.stringify(DEFAULTS)) as AllowanceTable;
}

/** Tag of an allowance's source, for tables and the PDF. */
export function allowanceSourceText(a: Pick<Allowance, 'source' | 'updatedAt'>): string {
  if (a.source === 'user') return `user-entered${a.updatedAt ? ` ${a.updatedAt.slice(0, 10)}` : ''}`;
  if (a.source === 'legacy-placeholder') return 'unsourced placeholder';
  return `published average ${MARKET_RESEARCHED}`;
}

export const ALLOWANCE_DISCLAIMER =
  `Published average prices (${MARKET_REGION}), researched ${MARKET_RESEARCHED} from cost guides and dealer price lists: the middle of the typical range, not the low or the high. ` +
  'They are NOT an estimate, a quote or a supplier price: local prices, grades and site conditions differ. ' +
  'Edit any rate, or replace it with supplier quotes, before relying on a total.';
