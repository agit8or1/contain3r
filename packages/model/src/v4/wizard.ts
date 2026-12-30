/**
 * Design wizard (owner requests 2026-12-21: "a design wizard", then "wizard should cover all"): a
 * furnished home from a few choices: storeys (1–3), container length (20′, 40′, 45′) and height
 * (standard or high cube), bedrooms (1–8), bathrooms (1–5), study, laundry, porch, rear deck,
 * landscaping and a finish style.
 *
 * Every floor is a stack of the same ROWS, joined along their long sides from front (north) to
 * back (south). A row is one 40′ or 45′ container, or two 20′ containers joined end to end. On the
 * ground floor the front row holds the kitchen (west) and the living room (east) with the front
 * door between them. Every other row has a room at each end (bedrooms, bathrooms, study, laundry)
 * whose door opens onto the open middle; the middles run through all the rows as one hall, and the
 * dining table stands in the second row's middle. On two or three storeys an interior stair in the
 * last row rises from the ground floor (north side, east half) and, on three, from the upper floor
 * (south side, west half); the row ends where a stair starts or lands are left as stair halls, and
 * a stair never stands under the next one's stairwell. Bedrooms and bathrooms go upstairs first; the study, laundry and a guest shower room
 * stay on the ground floor.
 *
 * The number of containers is worked out from the rooms, or chosen (owner request 2026-12-22): the
 * design then has exactly that many. Floors above may be shorter than the ground floor, set back at
 * the front, so every total from the fewest that hold the rooms up to the limit can be built. The
 * first spare row end of each floor becomes a sitting room; the others stay open space.
 *
 * That is the side-by-side layout. The others (in a line, L, U, a square and a pinwheel round a
 * courtyard; owner request 2026-12-22) are in wizard-shapes.ts, and the kinds of bedroom and
 * bathroom, for all of them, in wizard-rooms.ts.
 *
 * Built with the same builder and room kits as the samples (samples.ts), so a wizard design is an
 * ordinary design. packages/render3d/test/wizard.test.ts checks the combinations the way the
 * samples are checked: valid, no furniture in walls or door swings, all of it reachable on foot.
 *
 * Like the samples, the result is a drawing to start from: joins, stacking and stair openings are
 * `preliminary-engineering`; no products or prices are attached.
 */
import { OUTDOOR_DEFAULTS, balconies, builtSideDoors, trimPorchRoofs, decks, normaliseOutdoor, roofOver, sideDecks, yard, type OutdoorOptions } from './wizard-outdoor.js';
import { kitchenBins } from './wizard-bins.js';
import { clearPockets, clearWindows } from './clearances.js';
import { SampleBuilder } from './samples.js';
import { CONTAINER_SPECS, type SpecId } from './specs.js';
import { finishesFor, type FinishId, type FinishSurface, type Finishes } from './finishes.js';
import type { Design, SpaceUse } from './types.js';
import type { DesignIntent, WizardAnswer } from './intent.js';
import { isAccessLevel, type AccessLevel } from './access.js';
import { CORE_ROWS, coreHome, corePlan, coreRooms, type CorePlan } from './wizard-core.js';
import { BATHROOM_SIZES, BATHROOM_TYPES, BEDROOM_TYPES, BIG_ROOMS, bathroomSizes, endRoom, isLargeBath, kitchenRow, largeBathRow, suite, SUITE_ROWS, SUITE_WIDER_MM, livingRow, smallLength, theaterRow, type BigRoom, isBedroom, isBathroom, roomName, type BathroomSize, type BathroomType, type BedroomType, type RoomSpec } from './wizard-rooms.js';
import { DESIGN_TYPES, mergeBuilding, smallBuilding, smallRooms, type DesignType, type SmallBuilding, type SmallInput } from './wizard-buildings.js';
import { COURTYARD_CHANGE_FT, COURTYARD_SHAPES, FRONT_DOOR_X, buildShape, courtyardOf, shapeBounds, shapeLayouts, shapeRooms, shortBoxes, type ShapeId, type ShapeInput, type ShapeLayout } from './wizard-shapes.js';

export type WizardLayout = 'side' | ShapeId;
export const WIZARD_LAYOUTS: Readonly<Record<WizardLayout, { label: string; about: string }>> = {
  side: { label: 'Side by side', about: 'Containers joined along their long sides: the most room for the fewest containers.' },
  line: { label: 'In a line', about: 'A long house: containers end to end, a hall along the back.' },
  l: { label: 'L-shape', about: 'Two wings at a right angle round a garden corner.' },
  t: { label: 'T-shape', about: 'A front wing with another running back from its middle.' },
  z: { label: 'Z-shape', about: 'Three wings stepping back and across, with a garden on either side.' },
  u: { label: 'U-shape', about: 'Three wings round a courtyard open at the back.' },
  h: { label: 'H-shape', about: 'A front and a back wing joined by one between them.' },
  e: { label: 'E-shape', about: 'Three wings running back from the front one, with two courtyards.' },
  square: { label: 'Square', about: 'Four wings closed round a courtyard.' },
  pinwheel: { label: 'Pinwheel', about: 'Four wings, each running past the next, round a square courtyard.' },
};

export type WizardStyle = 'modern' | 'coastal' | 'natural' | 'industrial';
export type WizardLength = 20 | 40 | 45;

export interface WizardOptions extends OutdoorOptions {
  /** what is built: one home, a tiny home, two homes, or a home with a separate building */
  type: DesignType;
  /** how the containers are arranged */
  layout: WizardLayout;
  /** the kind of each bedroom and bathroom in turn; 'auto' or missing: the wizard's choice */
  bedroomTypes: readonly (BedroomType | 'auto')[];
  bathroomTypes: readonly (BathroomType | 'auto')[];
  /** the size of each bathroom in turn; missing: standard. A size its kind does not come in is changed to standard. */
  bathroomSizes: readonly BathroomSize[];
  /** project name; a descriptive default when empty */
  name?: string;
  /** 1–3 */
  storeys: number;
  /** container length in feet; a 20′ row is two containers end to end */
  length: WizardLength;
  /**
   * how many containers to use, all floors together; null for the fewest the wizard needs with floors
   * of equal size. Raised to the fewest that hold the rooms, and to a pair with 20′ containers.
   */
  containers: number | null;
  /** a U or a square: the clear width of the courtyard between the side wings, in whole feet; null for the usual one */
  courtyard: number | null;
  /** high cube (9′6″) or standard (8′6″) containers */
  highCube: boolean;
  /** an L, T, U or E of 40′ or 45′ containers: wings of 20′ containers where their rooms fit, so that no floor is built that nobody has a use for */
  shortWings: boolean;
  /** 1–8 */
  bedrooms: number;
  /** 1–5; by default the first is a full bathroom with a bathtub, the others shower rooms */
  bathrooms: number;
  /**
   * side by side: the first bedroom and the first bathroom as a main suite, a king bedroom two containers wide with a
   * bathroom of its own beside it; at least one more bathroom is for everyone
   */
  suite: boolean;
  /** a plan that needs less of the containers' steel cut away, where there are two; the openings themselves are narrowed when the home is finished */
  steel?: 'keep';
  /** a study room */
  study: boolean;
  /** a laundry and mechanical room (washer, dryer, water heater) */
  laundry: boolean;
  /**
   * containers side by side that the living room, kitchen and dining share as one open space; 1: the
   * usual. In the shaped layouts 2 or more adds a large open family room.
   */
  living: number;
  /** 'large': two containers of kitchen, open to the living room, with an island, stools and pantries; in the shaped layouts a kitchen of its own beside the hall */
  kitchen: 'standard' | 'large';
  /** a home theater of this many containers side by side (at the end of the rows), 0 for none */
  theater: number;
  /** a large room left empty, of this many containers side by side, 0 for none */
  openRoom: number;
  /** side by side on two or three storeys: the upper floors set back, with a deck on the roof in front of them */
  roofTerrace: boolean;
  /** how easy it has to be to get about in: written down in the design and checked there; the plan is the same */
  access: 'none' | Exclude<AccessLevel, 'custom'>;
  style: WizardStyle;
  /** a finish of its own in place of the one of the style; empty: by the style */
  floorFinish: FinishId | '';
  wallFinish: FinishId | '';
  ceilingFinish: FinishId | '';
}

export const WIZARD_LIMITS = { living: [1, 4], theater: [2, 3], openRoom: [2, 4], storeys: [1, 3], bedrooms: [1, 8], bathrooms: [1, 5] } as const;
/** most rows on a floor, and most containers in all, when the number is chosen */
const MAX_ROWS = 12;
const MAX_CONTAINERS = 24;
export const WIZARD_LENGTHS: readonly WizardLength[] = [20, 40, 45];

export const WIZARD_DEFAULTS: WizardOptions = {
  type: 'home',
  layout: 'side',
  bedroomTypes: [],
  bathroomTypes: [],
  bathroomSizes: [],
  storeys: 1,
  length: 40,
  containers: null,
  courtyard: null,
  highCube: true,
  shortWings: false,
  bedrooms: 2,
  bathrooms: 1,
  suite: false,
  study: false,
  laundry: true,
  living: 1,
  kitchen: 'standard',
  theater: 0,
  openRoom: 0,
  ...OUTDOOR_DEFAULTS,
  roofTerrace: false,
  access: 'none',
  style: 'modern',
  floorFinish: '',
  wallFinish: '',
  ceilingFinish: '',
};

export const WIZARD_STYLES: Readonly<Record<WizardStyle, { label: string; finishes: Finishes }>> = {
  modern: {
    label: 'Modern: charcoal steel, oak floors, white walls',
    finishes: {
      exterior: { id: 'painted-steel', color: '#3b3f44' },
      floor: { id: 'hardwood' },
      interiorWalls: { id: 'drywall-painted', color: '#f4f1ea' },
      roof: { id: 'membrane' },
    },
  },
  coastal: {
    label: 'Coastal: pale steel, plank floors, bright walls',
    finishes: {
      exterior: { id: 'painted-steel', color: '#dfe7ea' },
      floor: { id: 'vinyl-plank' },
      interiorWalls: { id: 'drywall-painted', color: '#ffffff' },
      roof: { id: 'standing-seam', color: '#9aa5ab' },
    },
  },
  natural: {
    label: 'Natural: timber cladding, oak floors, warm walls',
    finishes: {
      exterior: { id: 'timber-cladding' },
      floor: { id: 'hardwood' },
      interiorWalls: { id: 'drywall-painted', color: '#efe6d8' },
      roof: { id: 'standing-seam', color: '#3f4238' },
    },
  },
  industrial: {
    label: 'Industrial: weathering steel, concrete floors',
    finishes: {
      exterior: { id: 'corten' },
      floor: { id: 'concrete-floor' },
      interiorWalls: { id: 'drywall-painted', color: '#e5e5e5' },
      roof: { id: 'membrane' },
    },
  },
};

const finishOr = (id: string, surface: FinishSurface): FinishId | '' => finishesFor(surface).find((x) => x === id) ?? '';

const LEVEL_NAMES = ['Ground', 'Upper', 'Third'];

const ROW_W = 2438;
/** cross walls of the end rooms, either side of the hall */
const WALL_X = 2400;
/** the stair in the last row: from x = STAIR_X0 to STAIR_X0 + STAIR_RUN, 900 wide */
const STAIR_X0 = 600;
const STAIR_RUN = 4000;
const STAIR_W = 900;
/** the dining table's west edge (clear of the 20′ joint at x = 0, of the back door and of the end room's door) */
const DINING_X = -1730;
const SF_PER_M2 = 10.7639;

const clampInt = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

/** The options with counts clamped to what the wizard offers. */
export function normaliseWizardOptions(options: Partial<WizardOptions>): WizardOptions {
  const m = { ...WIZARD_DEFAULTS, ...options };
  const bedrooms = clampInt(m.bedrooms, WIZARD_LIMITS.bedrooms);
  const shaped = m.layout !== 'side' && m.layout in WIZARD_LAYOUTS;
  const ownSuite = m.suite === true && m.type !== 'tiny' && !(shaped && (m.length === 20 || m.layout === 'pinwheel' || m.layout === 'square'));
  const bathrooms = Math.max(clampInt(m.bathrooms, WIZARD_LIMITS.bathrooms), ownSuite ? 2 : 1);
  // a shaped layout has one size of large room: a container beside the hall
  const bigSize = (v: number, lim: readonly [number, number]) => (m.type === 'tiny' || !(v > 0) ? 0 : shaped ? 2 : clampInt(v, lim));
  const o: WizardOptions = {
    ...m,
    ...normaliseOutdoor(options, !shaped || m.type === 'tiny', m.type !== 'tiny' && clampInt(m.storeys, WIZARD_LIMITS.storeys) > 1),
    type: m.type in DESIGN_TYPES ? m.type : 'home',
    layout: m.layout in WIZARD_LAYOUTS ? m.layout : 'side',
    bedroomTypes: Array.from({ length: bedrooms }, (_, i) => (m.bedroomTypes[i]! in BEDROOM_TYPES ? m.bedroomTypes[i]! : 'auto')),
    bathroomTypes: Array.from({ length: bathrooms }, (_, i) => (m.bathroomTypes[i]! in BATHROOM_TYPES ? m.bathroomTypes[i]! : 'auto')),
    bathroomSizes: Array.from({ length: bathrooms }, (_, i) => {
      const s = m.bathroomSizes[i]!;
      const t = m.bathroomTypes[i]! in BATHROOM_TYPES ? (m.bathroomTypes[i] as BathroomType) : i === 0 ? 'full' : 'shower';
      return m.type !== 'tiny' && s in BATHROOM_SIZES && bathroomSizes(t).includes(s) ? s : 'standard';
    }),
    kitchen: m.kitchen === 'large' && m.type !== 'tiny' ? 'large' : 'standard',
    containers: null,
    courtyard: null,
    storeys: m.type === 'tiny' ? 1 : clampInt(m.storeys, WIZARD_LIMITS.storeys),
    length: WIZARD_LENGTHS.includes(m.length) ? m.length : 40,
    roofTerrace: m.roofTerrace === true && m.type !== 'tiny' && !(m.layout !== 'side' && m.layout in WIZARD_LAYOUTS) && clampInt(m.storeys, WIZARD_LIMITS.storeys) > 1,
    highCube: m.highCube !== false,
    shortWings: m.shortWings === true && m.type !== 'tiny' && m.length !== 20 && ['l', 't', 'u', 'e'].includes(m.layout),
    living: m.type === 'tiny' ? 1 : Math.min(clampInt(m.living, WIZARD_LIMITS.living), shaped ? 2 : 4),
    theater: bigSize(m.theater, WIZARD_LIMITS.theater),
    openRoom: bigSize(m.openRoom, WIZARD_LIMITS.openRoom),
    bedrooms,
    bathrooms,
    suite: ownSuite,
    access: isAccessLevel(m.access) && (m.access as string) !== 'custom' ? m.access : 'none',
    style: m.style in WIZARD_STYLES ? m.style : 'modern',
    floorFinish: finishOr(m.floorFinish, 'floor'),
    wallFinish: finishOr(m.wallFinish, 'interiorWalls'),
    ceilingFinish: finishOr(m.ceilingFinish, 'ceiling'),
  };
  const yard = courtyardWidths(o);
  if (yard && typeof m.courtyard === 'number' && Number.isFinite(m.courtyard)) {
    const w = clampInt(m.courtyard, [yard.leastFt, yard.mostFt]);
    o.courtyard = w === yard.usualFt ? null : w;
  }
  if (typeof m.containers === 'number' && Number.isFinite(m.containers)) {
    const counts = wizardContainerCounts(o);
    o.containers = counts.find((n) => n >= m.containers!) ?? counts.at(-1) ?? null;
  }
  return o;
}

/** The courtyard of a U or a square: its usual clear width, how narrow and how wide it can be, and its depth, in feet; null for the other layouts. */
export function courtyardWidths(o: Pick<WizardOptions, 'type' | 'layout' | 'length' | 'highCube'>): { usualFt: number; leastFt: number; mostFt: number; depthFt: number } | null {
  if (o.type === 'tiny' || !COURTYARD_SHAPES.includes(o.layout as ShapeId)) return null;
  const c = courtyardOf(specOf(o), o.length === 20);
  const usualFt = Math.round(c.widthMm / 304.8);
  return { usualFt, leastFt: usualFt - COURTYARD_CHANGE_FT, mostFt: usualFt + COURTYARD_CHANGE_FT, depthFt: Math.round(c.depthMm / 304.8) };
}

const specOf = (o: Pick<WizardOptions, 'length' | 'highCube'>) => `${o.length}${o.highCube ? 'hc' : 'std'}` as SpecId;

/** An end-room slot: floor, row, end. */
interface Slot {
  floor: number;
  row: number;
  end: 'W' | 'E';
}

/** A large room across the ends of `rows` containers side by side, from row `row`. */
interface Block {
  /** a large bathroom, the main suite, or one of the big rooms */
  room: RoomSpec;
  floor: number;
  row: number;
  rows: number;
  end: 'W' | 'E';
}
const inBlock = (b: Block, f: number, r: number, end: 'W' | 'E') => f === b.floor && b.end === end && r >= b.row && r < b.row + b.rows;
/** where the cross wall of a block of rooms stands, from the middle of the hall */
const blockX = (b: Block) => (b.room.type === 'suite' ? WALL_X - SUITE_WIDER_MM : WALL_X);
const hasBig = (o: WizardOptions) => o.living > 1 || o.kitchen === 'large' || o.bathroomSizes.includes('large') || o.theater > 0 || o.openRoom > 0 || o.suite;

interface Layout {
  /** rows of the ground floor, the longest */
  rows: number;
  /** the first (front) row of each floor: 0 unless the floor is set back; every floor ends at the last row */
  first: number[];
  /** the room in each slot, keyed `floor:row:end` */
  rooms: Map<string, RoomSpec>;
  /** large rooms: consecutive rows at one end of the ground floor */
  blocks: Block[];
  /** spare row ends furnished as a sitting room, and those left open (only when the number of containers is chosen) */
  lounges: Slot[];
  open: Slot[];
}
const slotKey = (f: number, r: number, end: 'W' | 'E') => `${f}:${r}:${end}`;

/** Slots of a floor from row `first` to the last of `rows`, in fill order (front to back, west then east). */
function slots(o: WizardOptions, floor: number, rows: number, first = 0): Slot[] {
  const out: Slot[] = [];
  const top = o.storeys - 1;
  // the last row's ends kept as stair halls: a stair's foot or head is there
  const freeE = (floor % 2 === 0 && floor < top) || floor % 2 === 1;
  const freeW = (floor % 2 === 1 && floor < top) || (floor % 2 === 0 && floor >= 2);
  for (let r = floor === 0 ? 1 : first; r < rows; r++)
    for (const end of ['W', 'E'] as const) {
      if (r === rows - 1 && (end === 'E' ? freeE : freeW)) continue;
      out.push({ floor, row: r, end });
    }
  return out;
}

/** containers in a row */
const perRow = (o: WizardOptions) => (o.length === 20 ? 2 : 1);

/** Rows of each floor for a chosen number of containers: as equal as they go, the larger floors below; then with ever larger ground floors. */
function* rowsFor(o: WizardOptions, containers: number): Generator<number[]> {
  const all = containers / perRow(o);
  if (!Number.isInteger(all)) return;
  // the ground floor needs the kitchen, dining and, with a floor above, the stair row
  for (let ground = Math.max(o.storeys > 1 ? 3 : 2, Math.ceil(all / o.storeys)); ground <= Math.min(all, MAX_ROWS); ground++) {
    const out = [ground];
    let left = all - ground;
    for (let f = 1; f < o.storeys; f++) {
      out.push(Math.ceil(left / (o.storeys - f)));
      left -= out[f]!;
    }
    if (left !== 0 || out.at(-1)! < 1) return;
    // a roof terrace: at least a row set back, and two rows or more on every floor above
    if (!o.roofTerrace) yield out;
    else if (out.at(-1)! < 2) return;
    else if (out[1]! < ground) yield out;
  }
}

/** The rooms placed in a number of containers. Only a large room makes a ground floor larger than the even split. */
function placeIn(o: WizardOptions, containers: number): Layout | null {
  for (const floors of rowsFor(o, containers)) {
    const l = place(o, floors);
    if (l) return l;
    if (!hasBig(o)) return null;
  }
  return null;
}

/** The bedrooms and bathrooms asked for, with the wizard's choice where none was made. */
export function wizardRoomTypes(options: Partial<WizardOptions>): { bedrooms: BedroomType[]; bathrooms: BathroomType[]; sizes: BathroomSize[] } {
  const o = normaliseWizardOptions({ ...options, containers: null });
  // the suite has a bedroom and a bathroom of its own kind; what was chosen for them is kept for when it is taken out again
  const first = <T,>(own: T, t: T, i: number) => (o.suite && i === 0 ? own : t);
  return {
    bedrooms: o.bedroomTypes.map((t, i) => first<BedroomType | 'auto'>('king', t, i)).map((t, i) => (t !== 'auto' ? t : i === 0 ? (o.bedrooms > 1 ? 'king' : 'queen') : i === 1 ? 'queen' : 'twin')),
    bathrooms: o.bathroomTypes.map((t, i) => first<BathroomType | 'auto'>('walkIn', t, i)).map((t, i) => (t !== 'auto' ? t : i === 0 ? 'full' : 'shower')),
    sizes: o.bathroomSizes.map((s, i) => first<BathroomSize>('standard', s, i)),
  };
}

/** The rooms asked for, those that go upstairs first and those of the ground floor. */
function roomLists(o: WizardOptions): { upper: RoomSpec[]; ground: RoomSpec[] } {
  const t = wizardRoomTypes(o);
  const beds = t.bedrooms.map((type, i): RoomSpec => (i === 0 ? { type, main: true } : { type }));
  const baths = t.bathrooms.map((type, i): RoomSpec => (t.sizes[i] === 'standard' ? { type } : { type, size: t.sizes[i]! }));
  // the suite is placed as one block: its bedroom and bathroom are not in the lists
  if (o.suite) {
    beds.shift();
    baths.shift();
  }
  const extras: RoomSpec[] = [...(o.study ? [{ type: 'study' } as const] : []), ...(o.laundry ? [{ type: 'laundry' } as const] : [])];
  // one storey: everything on the ground floor, the main bath next to the main bedroom
  if (o.storeys === 1) return { upper: [], ground: [...beds.slice(0, 1), ...baths.slice(0, 1), ...beds.slice(1), ...baths.slice(1), ...extras] };
  // more storeys: bedrooms and bathrooms upstairs; with two or more baths one stays down for guests (a half bath if there is one)
  const half = baths.findLastIndex((b, i) => i > 0 && b.type === 'half');
  const guest = baths.length > 1 ? baths.splice(half > 0 ? half : baths.length - 1, 1) : [];
  return { upper: [...beds.slice(0, 1), ...baths.slice(0, 1), ...beds.slice(1), ...baths.slice(1)], ground: [...guest, ...extras] };
}

/** What the shaped layouts need to know. */
function shapeInput(o: WizardOptions): ShapeInput {
  const l = roomLists(o);
  const big: RoomSpec[] = [...(o.kitchen === 'large' ? [{ type: 'kitchen' } as const] : []), ...(o.living > 1 ? [{ type: 'familyRoom' } as const] : []), ...(o.theater ? [{ type: 'theater' } as const] : []), ...(o.openRoom ? [{ type: 'studio' } as const] : [])];
  if (o.suite) l.ground.unshift({ type: 'suite', main: true });
  // on one floor the rooms beside a hall are deep: the washer and dryer stand in the bathroom on the hall
  const shared = o.suite && o.storeys === 1 ? l.ground.findIndex((r) => r.type === 'full' || r.type === 'shower') : -1;
  if (shared >= 0 && o.laundry) {
    l.ground = l.ground.filter((r) => r.type !== 'laundry');
    l.ground[shared] = { ...l.ground[shared]!, laundry: true };
  }
  return { ...(o.shortWings ? { shortWings: true } : {}), livingWing: o.layout === 'e' || o.storeys > 1, ...(o.access === 'none' ? {} : { hallMm: 1220 }), shape: o.layout as ShapeId, storeys: o.storeys, spec: specOf(o), pair: o.length === 20, upper: l.upper, ground: [...big, ...l.ground], widerMm: o.courtyard === null ? 0 : Math.round((o.courtyard - courtyardWidths(o)!.usualFt) * 304.8) };
}
/** The shaped layout for the options; null when the rooms do not fit that shape. */
function shapeLayout(o: WizardOptions): ShapeLayout | null {
  const all = shapeLayouts(shapeInput(o), MAX_CONTAINERS);
  const few = all.values().next().value ?? null;
  // not chosen: the fewest
  return (o.containers !== null ? all.get(o.containers) : undefined) ?? few;
}

/** The rooms placed on floors of the given rows, or null when they do not fit. */
function place(o: WizardOptions, floors: readonly number[]): Layout | null {
  const lists = roomLists(o);
  const upper = lists.upper.filter((r) => !isLargeBath(r));
  const ground = lists.ground.filter((r) => !isLargeBath(r));
  const rows = floors[0]!;
  const first = floors.map((n) => rows - n);
  let up = floors.slice(1).flatMap((_, i) => slots(o, i + 1, rows, first[i + 1]));
  // the large living room keeps its rows open; with floors above, the stair row is behind it
  if (o.living > rows - (o.storeys > 1 ? 1 : 0)) return null;
  let down = slots(o, 0, rows).filter((s) => s.row >= o.living && !(o.kitchen === 'large' && s.row === 1 && s.end === 'W'));
  const blocks: Block[] = [];
  for (const [type, n] of [['theater', o.theater], ['studio', o.openRoom]] as const) {
    if (!n) continue;
    const spots = (['W', 'E'] as const).flatMap((end) =>
      Array.from({ length: Math.max(0, rows - n + 1) }, (_, row): Block => ({ room: { type }, floor: 0, row, rows: n, end })).filter((b) => Array.from({ length: n }, (_, k) => b.row + k).every((r) => down.some((s) => s.row === r && s.end === end))),
    );
    // a theater needs no outside wall: leave the back row to rooms with windows; an open room likes it
    const back = (b: Block) => Number(b.row + b.rows === rows);
    spots.sort((a, b) => (type === 'theater' ? back(a) - back(b) : back(b) - back(a)) || a.row - b.row);
    if (!spots[0]) return null;
    blocks.push(spots[0]);
    down = down.filter((s) => !inBlock(spots[0]!, 0, s.row, s.end));
  }
  // the main suite: three rows at one end. Then the large bathrooms: two rows. Upstairs with the bedrooms where there is room
  const main: RoomSpec[] = o.suite ? [{ type: 'suite', main: true }] : [];
  for (const room of [...main, ...[...lists.upper, ...lists.ground].filter(isLargeBath)]) {
    const n = room.type === 'suite' ? SUITE_ROWS : 2;
    const from = (free: readonly Slot[]) => free.find((s) => Array.from({ length: n }, (_, k) => s.row + k).every((r) => free.some((x) => x.floor === s.floor && x.end === s.end && x.row === r)));
    const s = (room.type === 'suite' || lists.upper.includes(room) ? from(up) : undefined) ?? from(down);
    if (!s) return null;
    const b: Block = { room, floor: s.floor, row: s.row, rows: n, end: s.end };
    blocks.push(b);
    up = up.filter((x) => !inBlock(b, x.floor, x.row, x.end));
    down = down.filter((x) => !inBlock(b, x.floor, x.row, x.end));
  }
  // upper rooms that do not fit upstairs overflow to the ground floor
  const over = upper.slice(up.length);
  if (down.length < ground.length + over.length) return null;
  const rooms = new Map<string, RoomSpec>();
  upper.slice(0, up.length).forEach((k, i) => rooms.set(slotKey(up[i]!.floor, up[i]!.row, up[i]!.end), k));
  [...over, ...ground].forEach((k, i) => rooms.set(slotKey(down[i]!.floor, down[i]!.row, down[i]!.end), k));
  // bedrooms go where a long side is an outside wall, the widest beds first; rooms that need no window go between
  const need = (k: RoomSpec) => (k.type === 'king' || k.type === 'twoTwins' ? 2 : isBedroom(k.type) ? 1 : 0);
  for (const level of [2, 1])
    for (const [key, k] of rooms) {
      const [f, r] = key.split(':').map(Number) as [number, number];
      const outside = (row: number) => row === first[f] || row === rows - 1;
      if (need(k) !== level || outside(r)) continue;
      const swap = [...rooms].find(([q, x]) => Number(q.split(':')[0]) === f && outside(Number(q.split(':')[1])) && need(x) < level);
      if (!swap) continue;
      rooms.set(key, swap[1]);
      rooms.set(swap[0], k);
    }
  groupWetRooms(rooms, blocks, first, rows);
  const lounges: Slot[] = [];
  const open: Slot[] = [];
  if (o.containers !== null || hasBig(o))
    for (const x of [...down, ...up]) {
      if (rooms.has(slotKey(x.floor, x.row, x.end))) continue;
      (lounges.some((l) => l.floor === x.floor) ? open : lounges).push(x);
    }
  return { rows, first, rooms, blocks, lounges, open };
}

const isWet = (k: RoomSpec) => isBathroom(k.type) || k.type === 'laundry';
/**
 * Rooms with water change places with others of their floor while that brings them nearer to each other, to the
 * kitchen (front row, west) and, upstairs, to the water below. Bedrooms stay at an outside wall, and the first
 * bathroom beside the main bedroom.
 */
function groupWetRooms(rooms: Map<string, RoomSpec>, blocks: readonly Block[], first: readonly number[], rows: number) {
  const at = (key: string) => { const [f, r, end] = key.split(':'); return { f: Number(f), r: Number(r), x: end === 'W' ? -1 : 1 }; };
  type Place = ReturnType<typeof at>;
  // rows are 2.4 m apart, the ends of a row about 9 m
  const apart = (a: Place, b: Place) => Math.abs(a.r - b.r) * ROW_W + (a.x === b.x ? 0 : 9000);
  const main = [...rooms.values()].find((k) => k.main);
  const bath = [...rooms.values()].find((k) => isBathroom(k.type));
  const cost = () => {
    let sum = 0;
    let below: Place[] = [{ f: 0, r: 0, x: -1 }];
    for (let f = 0; f < first.length; f++) {
      const left = [...[...rooms].filter(([, k]) => isWet(k)).map(([key]) => at(key)), ...blocks.filter((b) => isWet(b.room)).map((b) => ({ f: b.floor, r: b.row, x: b.end === 'W' ? -1 : 1 }))].filter((p) => p.f === f);
      if (!left.length) continue;
      // the shortest tree that joins them, from what is below (on the ground floor: the kitchen)
      const tree = [...below];
      const here: Place[] = f === 0 ? [...below] : [];
      while (left.length) {
        let best = { i: 0, d: Infinity };
        left.forEach((p, i) => { const d = Math.min(...(here.length ? here : tree).map((q) => apart(p, q))); if (d < best.d) best = { i, d }; });
        sum += best.d;
        here.push(...left.splice(best.i, 1));
      }
      below = here;
    }
    return sum;
  };
  const outside = (p: Place) => p.r === first[p.f] || p.r === rows - 1;
  /** rows between the main bedroom and the first bathroom; 0 when they are on different floors */
  const rowsApart = () => {
    const [m, b] = [main, bath].map((k) => [...rooms].find(([, x]) => x === k)?.[0]);
    return m && b && at(m).f === at(b).f ? Math.abs(at(m).r - at(b).r) : 0;
  };
  const near = Math.max(1, rowsApart());
  const keys = [...rooms.keys()];
  for (let now = cost(), better = true; better; ) {
    better = false;
    for (const a of keys)
      for (const b of keys) {
        const [p, q, k, l] = [at(a), at(b), rooms.get(a)!, rooms.get(b)!];
        if (p.f !== q.f || !isWet(k) || isWet(l)) continue;
        if (isBedroom(l.type) && outside(q) && !outside(p)) continue;
        rooms.set(a, l);
        rooms.set(b, k);
        const then = cost();
        if (then < now - 1 && rowsApart() <= near) [now, better] = [then, true];
        else { rooms.set(a, k); rooms.set(b, l); }
      }
  }
}

/** Rows per floor and the room in each end slot. */
function layout(o: WizardOptions): Layout {
  if (o.containers !== null) {
    const l = placeIn(o, o.containers);
    if (l) return l;
  }
  if (o.roofTerrace || hasBig(o)) {
    for (const n of homeCounts(o)) {
      const l = placeIn(o, n)!;
      // no single container as a whole upper floor
      if (o.storeys === 1 || (l.rows - l.first.at(-1)!) * perRow(o) > 1) return l;
    }
  }
  for (let rows = o.storeys > 1 ? 3 : 2; ; rows++) {
    const l = place(o, Array.from({ length: o.storeys }, () => rows));
    if (l) return l;
    if (rows > MAX_ROWS + 8) throw new Error('These rooms do not fit this layout.');
  }
}

/** The numbers of containers one home with the rooms asked for can be built with. */
function homeCounts(o: WizardOptions): number[] {
  if (o.layout !== 'side') return [...shapeLayouts(shapeInput(o), MAX_CONTAINERS).keys()];
  const out: number[] = [];
  for (let n = perRow(o); n <= MAX_CONTAINERS; n += perRow(o)) {
    if (placeIn(o, n)) out.push(n);
  }
  return out;
}

/** The numbers of containers the design can be built with, all buildings together, fewest first; none when the rooms do not fit the layout. */
export function wizardContainerCounts(options: Partial<WizardOptions>): number[] {
  const o = normaliseWizardOptions({ ...options, containers: null });
  if (o.type === 'tiny') return [1];
  return homeCounts(o)
    .map((n) => (o.type === 'duplex' ? 2 * n : o.type === 'home' ? n : n + 1))
    .filter((n) => n <= MAX_CONTAINERS);
}

/** The options of the home itself, without the other building. */
function homeOf(o: WizardOptions): WizardOptions {
  const n = o.containers;
  return { ...o, type: 'home', containers: n === null || o.type === 'home' ? n : o.type === 'duplex' ? n / 2 : n - 1 };
}
/** A one-container building for the options. */
function smallInput(o: WizardOptions, kind: SmallBuilding): SmallInput {
  const t = wizardRoomTypes(o);
  const own = kind === 'tiny';
  return { kind, spec: specOf(o), short: o.length === 20, bed: own ? t.bedrooms[0]! : 'queen', bath: own ? t.bathrooms[0]! : 'shower' };
}

const loungeName = (s: Slot) => (s.floor === 0 ? 'Family room' : 'Lounge');

export interface WizardPlan {
  containers: number;
  rows: number;
  /** rows of each floor, ground floor first */
  rowsByFloor: number[];
  /** gross floor area of the containers (outside dimensions), all floors */
  areaM2: number;
  areaSf: number;
  rooms: string[];
}

function area(o: WizardOptions, containers: number, short = 0) {
  const s = CONTAINER_SPECS[specOf(o)].external;
  const areaM2 = (((containers - short) * s.lengthMm + short * CONTAINER_SPECS['20hc'].external.lengthMm) * s.widthMm) / 1e6;
  return { areaM2: Math.round(areaM2 * 10) / 10, areaSf: Math.round(areaM2 * SF_PER_M2) };
}

/** What the wizard will build for these options, without building it; no containers when the rooms do not fit the layout. */
export function wizardPlan(options: Partial<WizardOptions>): WizardPlan {
  const given = normaliseWizardOptions(options);
  if (given.type === 'tiny') return { containers: 1, rows: 1, rowsByFloor: [1], ...area(given, 1), rooms: smallRooms(smallInput(given, 'tiny')) };
  if (given.type !== 'home') {
    const home = wizardPlan(homeOf(given));
    const n = !wizardContainerCounts(given).length ? 0 : given.type === 'duplex' ? 2 * home.containers : home.containers + 1;
    const other = given.type === 'duplex' ? ['and the same again in the second home'] : smallRooms(smallInput(given, given.type)).map((r, i) => (i === 0 ? `and separately: ${r}` : r));
    return { ...home, containers: n, ...area(given, n), rooms: n ? [...home.rooms, ...other] : [] };
  }
  const o = given;
  const wide = (n: number) => `${8 * n}′ × ${o.length}′`;
  const bigKitchen = o.kitchen === 'large' && o.layout === 'side';
  const common = [...(o.living > 1 && o.layout === 'side' ? [`${bigKitchen ? 'Large kitchen' : 'Kitchen'}, dining and large living room, one open space (${wide(o.living)})`] : [...(o.kitchen === 'large' && !bigKitchen ? [] : [bigKitchen ? 'Large open kitchen (2 containers wide)' : 'Kitchen']), 'Living room', 'Dining']), ...(o.storeys > 1 ? [o.storeys === 2 ? 'Stair' : 'Stairs'] : [])];
  if (o.layout !== 'side') {
    const sl = shapeLayout(o);
    const n = sl?.containers ?? 0;
    return { containers: n, rows: 0, rowsByFloor: [], ...area(o, n, sl ? shortBoxes(sl) : 0), rooms: sl ? [...common, ...shapeRooms(sl, specOf(o))] : [] };
  }
  const l = layout(o);
  const containers = l.first.reduce((n, first) => n + (l.rows - first) * perRow(o), 0);
  const core = coreOf(o, l);
  const named = [...l.blocks.map((b) => blockName(o, b)), ...[...l.rooms.values()].map(roomName)];
  return {
    containers,
    rows: l.rows,
    rowsByFloor: l.first.map((first) => l.rows - first),
    ...area(o, containers),
    rooms: core ? [...common, ...coreRooms(core)] : [...common, ...named, ...l.lounges.map(loungeName), ...(l.open.length ? [l.open.length === 1 ? 'an open row end' : `${l.open.length} open row ends`] : [])],
  };
}

/** a large room with its clear size, to the foot */
function blockName(o: WizardOptions, b: Block): string {
  const s = CONTAINER_SPECS[specOf(o)].interior;
  const long = ((o.length === 20 ? 2 * s.lengthMm : s.lengthMm) / 2 - blockX(b)) / 304.8;
  return `${b.room.type in BIG_ROOMS ? BIG_ROOMS[b.room.type as BigRoom].label : roomName(b.room)} (about ${Math.floor(b.rows * 8 - 0.5)}′ × ${Math.floor(long)}′)`;
}

function defaultName(o: WizardOptions): string {
  const n = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][o.bedrooms];
  const st = o.storeys === 1 ? '' : o.storeys === 2 ? 'two-storey ' : 'three-storey ';
  if (o.type === 'tiny') return `Tiny home, ${o.length}′ (wizard)`;
  const shape = { side: '', line: 'long ', l: 'L-shaped ', t: 'T-shaped ', z: 'Z-shaped ', u: 'U-shaped ', h: 'H-shaped ', e: 'E-shaped ', square: 'courtyard ', pinwheel: 'pinwheel ' }[o.layout];
  const extra = { home: 'home', duplex: 'homes, a pair', guest: 'home and guest house', office: 'home and office', workshop: 'home and workshop' }[o.type];
  return `${n}-bedroom ${st}${shape}${extra} (wizard)`;
}

/** Build the furnished design for the options. Throws when the rooms do not fit the layout (`wizardContainerCounts` is empty). */
export function wizardDesign(options: Partial<WizardOptions>, now = new Date()): Design {
  const o = normaliseWizardOptions(options);
  const d = furnishedDesign(o, now);
  d.intent = wizardIntent(o, !!options.containers);
  if (o.access !== 'none') d.access = { level: o.access };
  return d;
}
/** What the answers ask for. Only what was chosen: a number of containers the wizard worked out is not a wish. */
function wizardIntent(o: WizardOptions, containers: boolean): DesignIntent {
  const must = (want: number) => ({ want, must: true });
  const homes = o.type === 'duplex' ? 2 : 1;
  const own = o.type !== 'tiny';
  return {
    needs: {
      floors: must(own ? o.storeys : 1),
      ...(own ? { bedrooms: must(o.bedrooms * homes), bathrooms: must(o.bathrooms * homes) } : {}),
      ...(own && containers && o.containers ? { containers: must(o.containers) } : {}),
      ...(own && o.laundry ? { laundry: must(1) } : {}),
      ...(own && o.study ? { study: must(1) } : {}),
      ...(own && o.theater ? { theater: must(1) } : {}),
      ...(own && (o.layout === 'square' || o.layout === 'pinwheel') ? { courtyard: must(1) } : {}),
    },
    wizard: Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'name')) as Record<string, WizardAnswer>,
  };
}
function furnishedDesign(o: WizardOptions, now: Date): Design {
  const d = buildDesign(o, now, false);
  // an office or a workshop in a building of its own is reached outdoors: that is what was chosen
  if (o.type === 'office' || o.type === 'workshop') d.outdoorRoutes = true;
  const east = o.sideDoor && (o.sideDeck === 'E' || o.sideDeck === 'both') && o.layout === 'side' && (o.type === 'home' || o.type === 'duplex');
  if (!east || builtSideDoors(d) >= (o.sideDeck === 'both' ? 2 : 1)) return d;
  // the television stands where the door to the side deck would be: turn the sitting group
  const free = buildDesign(o, now, true); // homes and duplexes only
  return builtSideDoors(free) > builtSideDoors(d) ? free : d;
}
function buildDesign(o: WizardOptions, now: Date, freeEnd: boolean): Design {
  const name = o.name?.trim() || defaultName(o);
  const finish = (b: SampleBuilder, doors: readonly number[]) => {
    kitchenBins(b);
    clearWindows(b.d);
    clearPockets(b.d);
    const boxes = Object.keys(b.d.entities).filter((id) => b.d.entities[id]!.kind === 'container');
    // each home of a pair has its own balconies
    for (const home of [boxes.filter((id) => !id.startsWith('b-')), boxes.filter((id) => id.startsWith('b-'))]) balconies(b, o, new Set(home));
    sideDecks(b, o);
    trimPorchRoofs(b);
    if (o.landscaping) yard(b, o, shapeBounds(b), doors);
    b.finishAll({
      ...WIZARD_STYLES[o.style].finishes,
      ...(o.floorFinish ? { floor: { id: o.floorFinish } } : {}),
      ...(o.wallFinish ? { interiorWalls: { id: o.wallFinish } } : {}),
      ...(o.ceilingFinish ? { ceiling: { id: o.ceilingFinish } } : {}),
    });
    b.ground('grass');
    return b.d;
  };
  if (o.type === 'tiny') {
    const { b, doorX } = smallBuilding(smallInput(o, 'tiny'), name, now);
    decks(b, o, -ROW_W / 2, ROW_W / 2, doorX);
    roofOver(b, o);
    if (o.rearDeck) b.opening('unit', 'S', b.room('unit').maxX - (o.length === 20 ? 2800 : BACK_WINDOW), 'window');
    return finish(b, [doorX]);
  }
  const home = homeOf(o);
  const build = () => (o.layout === 'side' ? sideHome(home, name, now, freeEnd) : shapeHome(home, name, now));
  if (!wizardContainerCounts(o).length) throw new Error('These rooms do not fit this layout.');
  const b = build();
  if (o.type === 'home') return finish(b, [FRONT_DOOR_X]);
  // the second building stands east of the first, front walls in line
  const at = shapeBounds(b);
  if (o.type === 'duplex') {
    const dx = at.maxX - at.minX + PASSAGE_MM;
    mergeBuilding(b, build(), 'b-', dx, 0);
    return finish(b, [FRONT_DOOR_X, FRONT_DOOR_X + dx]);
  }
  const s = CONTAINER_SPECS[specOf(o)].external;
  const small = smallBuilding(smallInput(o, o.type), '', now);
  const dx = Math.round(at.maxX + PASSAGE_MM + s.lengthMm / 2);
  roofOver(small.b, o);
  mergeBuilding(b, small.b, 'b-', dx, at.minY + ROW_W / 2);
  return finish(b, [FRONT_DOOR_X, small.doorX + dx]);
}

/** What a floor is for: an upper one without a bed is a place to live in, not a bedroom. */
const useOf = (b: SampleBuilder, f: number): SpaceUse =>
  f > 0 && Object.values(b.d.entities).some((e) => e.kind === 'furniture' && e.type.startsWith('bed') && e.levelId === b.lvl(f)) ? 'bedroom' : 'living';

/** The plan with its water in the middle (wizard-core.ts) for these options; null where something is chosen that it does not have. */
function coreOf(o: WizardOptions, l: Layout): CorePlan | null {
  // its rooms lie across the seams of the containers: more is cut there than in the plan with a room in each
  if (o.steel === 'keep') return null;
  if (!(CORE_ROWS as readonly number[]).includes(l.rows) || o.length !== 40 || o.storeys !== 1 || (l.rows === 3 ? o.bathrooms !== 1 : o.bathrooms < 2) || o.suite || o.study || o.openRoom || o.living !== 1 || o.kitchen !== 'standard' || o.access !== 'none') return null;
  const t = wizardRoomTypes(o);
  if (t.bedrooms[0] !== 'king' || !['auto', 'full', o.bathrooms === 1 ? 'shower' : 'walkIn'].includes(o.bathroomTypes[0] ?? 'auto') || t.sizes.some((x) => x !== 'standard')) return null;
  const beds = t.bedrooms.slice(1);
  // the main bathroom has a walk-in shower: a tub that was asked for is in the next one
  const baths = t.bathrooms.slice(1).map((x, i) => (i === 0 && x === 'shower' && t.bathrooms[0] === 'full' ? 'full' : x));
  if (!beds.every((x) => x === 'queen' || x === 'twin') || !baths.every((x) => x === 'full' || x === 'shower')) return null;
  // with one bathroom it is everybody's, with the tub or shower that was asked for
  if (o.bathrooms === 1) {
    const own = t.bathrooms[0]!;
    return own === 'full' || own === 'shower' ? corePlan({ beds, baths: [own], theater: o.theater === 2, laundry: o.laundry }, l.rows) : null;
  }
  return corePlan({ beds: [...beds].reverse(), baths, theater: o.theater === 2, laundry: o.laundry }, l.rows);
}
/** The same home with one hall and its rooms sized by what they are for. */
function coreSideHome(o: WizardOptions, plan: CorePlan, name: string, now: Date): SampleBuilder {
  const b = new SampleBuilder(name, LEVEL_NAMES.slice(0, 1), now);
  const labels = plan.three ? [`Kitchen, ${plan.three === 'laundry' ? 'laundry' : 'storage'}`, 'Living room, main bedroom', 'Bedroom, bathroom, main bedroom'] : plan.four ? ['Kitchen and dining', 'Living room, bathroom', 'Main bedroom and shower room, bedroom', 'Main bedroom, dressing room, bedroom'] : [
    'Kitchen and dining',
    plan.theater ? 'Living room and theater' : 'Living room',
    ...(plan.nook ? ['Living room, theater'] : []),
    `Main bathroom, ${plan.theater && !plan.nook ? 'theater' : 'bedroom'}`,
    'Main bedroom, bedroom',
    'Main bedroom, dressing room, bedroom',
  ];
  const boxes = labels.map((label, r) => { b.box(`f1-r${r + 1}`, 0, specOf(o), 0, r * ROW_W, label); return `f1-r${r + 1}`; });
  coreHome(b, boxes, specOf(o), FRONT_DOOR_X, plan);
  decks(b, o, -ROW_W / 2, (boxes.length - 1) * ROW_W + ROW_W / 2, FRONT_DOOR_X);
  roofOver(b, o);
  b.tag(boxes, 'living', 'Home');
  return b;
}
/** One home of containers side by side; `freeEnd`: the living room's end wall is left free for a door. */
function sideHome(o: WizardOptions, name: string, now: Date, freeEnd = false): SampleBuilder {
  const plan = layout(o);
  const core = coreOf(o, plan);
  if (core) return coreSideHome(o, core, name, now);
  const { rows, first, rooms, blocks, lounges, open } = plan;
  const blockAt = (f: number, r: number, end: 'W' | 'E') => blocks.find((x) => inBlock(x, f, r, end));
  const spec = specOf(o);
  const s = CONTAINER_SPECS[spec].external;
  const pair = o.length === 20;
  const rowHalf = pair ? s.lengthMm : s.lengthMm / 2; // half the row's length
  const b = new SampleBuilder(name, LEVEL_NAMES.slice(0, o.storeys), now);
  const room = (f: number, r: number, end: 'W' | 'E') => rooms.get(slotKey(f, r, end));

  // containers: rows joined front to back on every floor; a 20′ row is two boxes joined end to end
  const boxW = (f: number, r: number) => (pair ? `f${f + 1}-r${r + 1}-w` : `f${f + 1}-r${r + 1}`);
  const boxE = (f: number, r: number) => (pair ? `f${f + 1}-r${r + 1}-e` : `f${f + 1}-r${r + 1}`);
  const boxAt = (f: number, r: number, x: number) => (x < 0 ? boxW(f, r) : boxE(f, r));
  for (let f = 0; f < o.storeys; f++) {
    for (let r = first[f]!; r < rows; r++) {
      const names = (['W', 'E'] as const).flatMap((e) => {
        const k = room(f, r, e);
        const big = blockAt(f, r, e);
        return big ? [roomName(big.room)] : k ? [roomName(k)] : lounges.filter((x) => x.floor === f && x.row === r && x.end === e).map(loungeName);
      });
      const label =
        f === 0 && r === 0
          ? 'Kitchen and living'
          : f === 0 && r < o.living
          ? 'Large living room'
          : f === 0 && r === 1 && o.kitchen === 'large'
          ? 'Kitchen island and dining'
          : [...names, ...(f === 0 && r === 1 ? ['dining'] : []), ...(o.storeys > 1 && r === rows - 1 && f < o.storeys - 1 ? ['stair'] : [])].join(', ') || 'Hall';
      const y = r * ROW_W;
      if (pair) {
        b.box(boxW(f, r), f, spec, -s.lengthMm / 2, y, label);
        b.box(boxE(f, r), f, spec, s.lengthMm / 2, y, label);
        b.join(boxW(f, r), boxE(f, r));
      } else b.box(boxW(f, r), f, spec, 0, y, label);
      if (r > first[f]!) {
        b.join(boxW(f, r - 1), boxW(f, r));
        if (pair) b.join(boxE(f, r - 1), boxE(f, r));
      }
    }
  }
  const last = rows - 1;
  const backY = last * ROW_W + ROW_W / 2;

  // ground floor front row: kitchen west, living east, the front door between
  b.kitchen(boxW(0, 0), 10, 'N');
  if (freeEnd) b.livingBesideDoor(boxE(0, 0));
  else b.livingEnd(boxE(0, 0), 'E');
  b.opening(boxE(0, 0), 'N', 1100, 'door');
  b.opening(boxW(0, 0), 'N', -3000, 'window');
  b.opening(boxE(0, 0), 'N', freeEnd ? 2700 : b.room(boxE(0, 0)).maxX - 1670, 'largeWindow'); // over the coffee table, or between the door and the TV

  if (o.kitchen === 'large') {
    kitchenRow(b, boxW(0, 1));
    if (last === 1 && o.living < 2) b.opening(boxW(0, 1), 'S', 2600 - rowHalf, 'window');
  }
  // a large living room: the next rows open too, with windows at both ends
  for (let r = 1; r < o.living; r++) {
    livingRow(b, boxE(0, r), boxW(0, r), r, o.kitchen === 'large');
    for (const end of ['W', 'E'] as const) {
      // the pantries stand at the west end of a large kitchen
      if (!(o.kitchen === 'large' && r === 1 && end === 'W')) b.opening(end === 'W' ? boxW(0, r) : boxE(0, r), end, r * ROW_W, 'window');
      if (r === last) b.opening(end === 'W' ? boxW(0, r) : boxE(0, r), 'S', end === 'W' ? 1100 - rowHalf : rowHalf - 1100, 'window');
    }
  }
  // a theater or an open room: one door, no walls between its rows
  for (const x of blocks) {
    if (x.room.type === 'suite') {
      const boxes = Array.from({ length: x.rows }, (_, k) => (x.end === 'W' ? boxW : boxE)(x.floor, x.row + k));
      // the bedroom towards the back of the home when the suite stands there: more of its walls are outside walls
      const bathFirst = x.row + x.rows === rows;
      suite(b, boxes, x.end, x.end === 'W' ? -blockX(x) : blockX(x), bathFirst);
      boxes.forEach((box, k) => {
        if (k !== (bathFirst ? 0 : x.rows - 1)) b.opening(box, x.end, (x.row + k) * ROW_W, 'window');
      });
      continue;
    }
    for (let r = x.row; r < x.row + x.rows; r++) {
      const box = x.end === 'W' ? boxW(x.floor, r) : boxE(x.floor, r);
      const at = x.end === 'W' ? -WALL_X : WALL_X;
      if (r === x.row) b.partition(box, at, x.end, undefined, 0.5, 'pocketDoor');
      else b.wall(b.levelOf(box), at, b.ext(box).minY, at, b.ext(box).maxY);
      if (isBathroom(x.room.type)) largeBathRow(b, box, x.end, x.room, r - x.row);
      else if (x.room.type === 'theater') theaterRow(b, box, x.end, r - x.row, x.rows);
      else {
        b.opening(box, x.end, r * ROW_W, 'window');
        if (r === last) b.opening(box, 'S', x.end === 'W' ? 1100 - rowHalf : rowHalf - 1100, 'window');
      }
    }
  }

  /** the cross wall of a room at a row's end: a small bathroom's stands nearer the end */
  const roomX = (box: string, end: 'W' | 'E', k: RoomSpec | undefined) => {
    const len = k ? smallLength(k) : null;
    // a sauna, a shower and a toilet one past the other need the length
    const wall = k?.type === 'sauna' ? WALL_X - SUITE_WIDER_MM : WALL_X;
    if (len === null) return end === 'W' ? -wall : wall;
    return Math.round(end === 'W' ? b.room(box).minX + len + 51 : b.room(box).maxX - len - 51);
  };
  // end rooms: a cross wall with a door onto the hall, windows in the outside walls
  for (const [key, kind] of rooms) {
    const [fs, rs, end] = key.split(':') as [string, string, 'W' | 'E'];
    const f = Number(fs);
    const r = Number(rs);
    const box = end === 'W' ? boxW(f, r) : boxE(f, r);
    const x = roomX(box, end, kind);
    endRoom(b, box, x, end, kind, r !== first[f] && r !== last);
    // no end window behind a shower, a toilet or the laundry machines
    if (isBedroom(kind.type) || kind.type === 'study' || (kind.type === 'full' && kind.size !== 'small')) b.opening(box, end, r * ROW_W, 'window');
    // a side window near the outer end of front and back bedrooms and studies (clear of closets and shelves)
    const side = r === first[f] ? 'N' : r === last ? 'S' : null;
    const sx = rowHalf - 1100;
    if (side && (isBedroom(kind.type) || kind.type === 'study')) b.opening(box, side, end === 'W' ? -sx : sx, 'window');
  }
  // spare row ends: a sitting room without a cross wall, or open space with an end window
  for (const x of lounges) b.livingEnd(x.end === 'W' ? boxW(x.floor, x.row) : boxE(x.floor, x.row), x.end);
  for (const x of [...lounges, ...open]) {
    const box = x.end === 'W' ? boxW(x.floor, x.row) : boxE(x.floor, x.row);
    const side = x.row === first[x.floor] ? 'N' : x.row === last ? 'S' : null;
    const sx = rowHalf - 1100;
    if (side) b.opening(box, side, x.end === 'W' ? -sx : sx, 'window');
    if (open.includes(x)) b.opening(box, x.end, x.row * ROW_W, 'window'); // the sitting room's TV stands at the end wall
  }
  // the end rooms are closed off from the neighbouring row by the steel that is there: it is cut only
  // between the cross walls (one wall per shared side: row r's north side, when a room is on either side of it)
  for (let f = 0; f < o.storeys; f++)
    for (let r = first[f]! + 1; r < rows; r++)
      for (const end of ['W', 'E'] as const) {
        const here = blockAt(f, r, end);
        if (here && here === blockAt(f, r - 1, end)) continue;
        if (!here && !blockAt(f, r - 1, end) && room(f, r, end) === undefined && room(f, r - 1, end) === undefined) continue;
        // from the longer of the two rooms' cross walls
        const box = end === 'W' ? boxW(f, r) : boxE(f, r);
        const at = [r - 1, r].flatMap((q) => (blockAt(f, q, end) ? [blockX(blockAt(f, q, end)!)] : room(f, q, end) ? [Math.abs(roomX(box, end, room(f, q, end)))] : []));
        const from = Math.min(...at);
        b.keepSteel(end === 'W' ? boxW(f, r - 1) : boxE(f, r - 1), box, end, from);
      }

  // dining in the ground floor's second row; the back door in the last row
  const dw = boxW(0, 1);
  // clear of the door of a sauna bathroom beside it, whose wall stands farther in
  b.dining(dw, DINING_X + (room(0, 1, 'W')?.type === 'sauna' ? SUITE_WIDER_MM : 0) - b.room(dw).minX, 579);
  b.opening(boxAt(0, last, 1300), 'S', 1300, 'slidingDoor');

  // stairs in the last row: from the ground floor along the north side of the east half rising
  // east; from the upper floor along the south side of the west half rising west. Each lands at a
  // row end kept free, beside (not under) the next one, with the hall open past both.
  const risers = Math.round(s.heightMm / 181);
  const lr = b.room(boxW(0, last));
  for (let f = 0; f < o.storeys - 1; f++) {
    const north = f % 2 === 0;
    const y = north ? { minY: lr.minY + 10, maxY: lr.minY + 10 + STAIR_W } : { minY: lr.maxY - 10 - STAIR_W, maxY: lr.maxY - 10 };
    const x = north ? { minX: STAIR_X0, maxX: STAIR_X0 + STAIR_RUN } : { minX: -STAIR_X0 - STAIR_RUN, maxX: -STAIR_X0 };
    b.stair(b.lvl(f), true, { ...x, ...y }, north ? 'E' : 'W', risers);
  }

  // decks and site
  decks(b, o, -ROW_W / 2, backY, FRONT_DOOR_X);
  roofOver(b, o);
  if (o.roofTerrace && first[1]! > 0) {
    // the roof in front of the upper floor, reached from its hall
    b.outdoor(b.lvl(1), 'deck', { minX: -rowHalf, maxX: rowHalf, minY: -ROW_W / 2, maxY: -ROW_W / 2 + first[1]! * ROW_W });
    b.opening(boxAt(1, first[1]!, 1300), 'N', 1300, 'slidingDoor');
  }

  for (let f = 0; f < o.storeys; f++) {
    const ids: string[] = [];
    for (let r = first[f]!; r < rows; r++) ids.push(...new Set([boxW(f, r), boxE(f, r)]));
    const use = useOf(b, f);
    b.tag(ids, use, o.storeys === 1 ? 'Home' : `${LEVEL_NAMES[f]} floor`);
  }
  return b;
}

/** clear ground between two buildings */
const PASSAGE_MM = 3048;
/** a tiny home's back window, from its east end: beyond the bedroom */
const BACK_WINDOW = 4300;

/** A home in one of the shaped layouts. */
function shapeHome(o: WizardOptions, name: string, now: Date): SampleBuilder {
  const input = shapeInput(o);
  const l = shapeLayout(o);
  if (!l) throw new Error('These rooms do not fit this layout.');
  const b = new SampleBuilder(name, LEVEL_NAMES.slice(0, o.storeys), now);
  buildShape(b, input, l, Math.round(CONTAINER_SPECS[input.spec].external.heightMm / 181));
  // the deck lies in the courtyard, or behind the first wing
  decks(b, o, shapeBounds(b).minY, ROW_W / 2, FRONT_DOOR_X);
  roofOver(b, o);
  for (let f = 0; f < o.storeys; f++) {
    const ids = Object.values(b.d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === b.lvl(f) ? [e.id] : []));
    b.tag(ids, useOf(b, f), o.storeys === 1 ? 'Home' : `${LEVEL_NAMES[f]} floor`);
  }
  return b;
}

/**
 * Combinations for tests: every bedroom and bathroom count with and without a study and laundry
 * (one storey, 40′ high cube), and every storey count, container length and height with a few
 * room mixes.
 */
export function wizardCombinations(): WizardOptions[] {
  const out: WizardOptions[] = [];
  const all = { ...WIZARD_DEFAULTS, porch: true, rearDeck: true, landscaping: true };
  for (let bed = WIZARD_LIMITS.bedrooms[0]; bed <= WIZARD_LIMITS.bedrooms[1]; bed++)
    for (let bath = WIZARD_LIMITS.bathrooms[0]; bath <= WIZARD_LIMITS.bathrooms[1]; bath++)
      for (const study of [false, true])
        for (const laundry of [false, true]) out.push({ ...all, bedrooms: bed, bathrooms: bath, study, laundry });
  // with a main suite: one and more floors, every length, beside the large rooms
  for (const storeys of [1, 2, 3]) for (const length of WIZARD_LENGTHS) out.push({ ...all, suite: true, storeys, length, bedrooms: 3, bathrooms: 2 });
  out.push({ ...all, suite: true, bedrooms: 1, bathrooms: 2 }, { ...all, suite: true, bedrooms: 4, bathrooms: 2, kitchen: 'large', theater: 3 }, { ...all, suite: true, bedrooms: 4, bathrooms: 3, storeys: 2, roofTerrace: true });
  const mixes = [
    { bedrooms: 1, bathrooms: 1, study: false, laundry: false },
    { bedrooms: 3, bathrooms: 2, study: true, laundry: true },
    { bedrooms: 6, bathrooms: 4, study: true, laundry: false },
    { bedrooms: 8, bathrooms: 5, study: true, laundry: true },
  ];
  for (let storeys = 1; storeys <= 3; storeys++)
    for (const length of WIZARD_LENGTHS)
      for (const highCube of [true, false])
        for (const m of mixes) {
          if (storeys === 1 && length === 40 && highCube) continue; // covered above
          out.push({ ...all, ...m, storeys, length, highCube });
        }
  // chosen numbers of containers: the fewest, some in between and the most, for every storey count
  for (let storeys = 1; storeys <= 3; storeys++)
    for (const length of [20, 40] as const)
      for (const m of [mixes[0]!, mixes[1]!, mixes[3]!]) {
        const o = { ...all, ...m, storeys, length };
        const counts = wizardContainerCounts(o);
        const pick = new Set([0, 1, 2, 3, Math.floor(counts.length / 2), counts.length - 1].map((i) => counts[Math.min(i, counts.length - 1)]!));
        for (const containers of pick) out.push({ ...o, containers });
      }
  // every kind of bedroom and bathroom, side by side, in each container length; the bathrooms in two lots
  const beds = Object.keys(BEDROOM_TYPES) as BedroomType[];
  const baths = Object.keys(BATHROOM_TYPES) as BathroomType[];
  const lot = (types: BathroomType[]) => ({ bedrooms: beds.length, bathrooms: types.length, bedroomTypes: beds, bathroomTypes: types });
  const kinds = lot(['full', 'shower', 'spa', 'half']);
  for (const length of WIZARD_LENGTHS) for (const storeys of [1, 2]) for (const k of [kinds, lot(['walkIn', 'wet', 'family', 'sauna', 'openFloor'])]) out.push({ ...all, ...k, length, storeys });
  // every kind and size of bathroom, side by side and beside a hall
  for (const t of baths)
    for (const size of bathroomSizes(t))
      for (const layout of ['side', 'l'] as const)
        for (const storeys of [1, 2]) out.push({ ...all, bedrooms: 2, bathrooms: 2, study: false, laundry: true, layout, storeys, bathroomTypes: ['shower', t], bathroomSizes: ['small', size], length: storeys === 2 ? 20 : 40 });
  // a large kitchen, alone and with the other large rooms (6 containers with a theater: the owner's request)
  for (const x of [{}, { theater: 2, containers: 6 }, { theater: 3 }, { living: 2 }, { living: 3, theater: 2, openRoom: 2 }] as Partial<WizardOptions>[])
    for (const length of WIZARD_LENGTHS)
      for (const storeys of [1, 2]) out.push({ ...all, bedrooms: 2, bathrooms: 1, study: false, laundry: true, kitchen: 'large', length, storeys, ...x, ...(x.containers && (length !== 40 || storeys > 1) ? { containers: null } : {}) });
  // every shape, length and storey count with a few room mixes and every kind of room: the fewest and the most containers
  const usual = { bedrooms: WIZARD_DEFAULTS.bedrooms, bathrooms: WIZARD_DEFAULTS.bathrooms, study: WIZARD_DEFAULTS.study, laundry: WIZARD_DEFAULTS.laundry };
  const layouts = (Object.keys(WIZARD_LAYOUTS) as WizardLayout[]).filter((x) => x !== 'side');
  for (const layout of layouts)
    for (const length of WIZARD_LENGTHS)
      for (let storeys = 1; storeys <= 3; storeys++)
        for (const m of [mixes[0]!, usual, mixes[1]!, { ...mixes[1]!, ...kinds }]) {
          const o = { ...all, ...m, layout, length, storeys, highCube: length !== 45 };
          const counts = wizardContainerCounts(o);
          for (const containers of new Set([counts[0], m === mixes[0] || m === usual ? counts[0] : counts.at(-1)])) if (containers !== undefined) out.push({ ...o, containers });
        }
  // longer wings: every number of containers of the shapes that have them, and a large kitchen in every shape
  for (const layout of layouts) {
    for (const containers of wizardContainerCounts({ ...all, ...usual, layout })) out.push({ ...all, ...usual, layout, containers });
    for (const length of [20, 40] as const) {
      const o = { ...all, ...usual, layout, length, kitchen: 'large' as const, theater: 2 };
      if (wizardContainerCounts(o).length) out.push(o);
    }
  }
  // large open rooms in every container length and storey count, side by side and in the shapes
  const big = [{ living: 2 }, { living: 3, theater: 2 }, { theater: 2 }, { theater: 3, openRoom: 2 }, { living: 4 }, { openRoom: 3 }, { living: 2, theater: 3, openRoom: 4 }];
  for (const length of WIZARD_LENGTHS)
    for (let storeys = 1; storeys <= 3; storeys++)
      big.forEach((x, k) => {
        out.push({ ...all, ...(k % 2 ? mixes[1]! : usual), ...x, length, storeys });
        if (k > 3) return;
        for (const layout of layouts.filter((_, i) => i % 4 === k)) {
          const o = { ...all, ...usual, ...x, layout, length, storeys };
          if (wizardContainerCounts(o).length) out.push(o);
        }
      });
  // the outdoor options, in every layout and design type
  const outside: Partial<WizardOptions>[] = [
    { porchKind: 'porch', porchWidth: 0, porchDepth: 8, rearKind: 'patio', rearWidth: 0, rearDepth: 20, sideDeck: 'both', roof: 'pitched' },
    { porchKind: 'patio', porchWidth: 24, porchDepth: 12, rearKind: 'porch', rearWidth: 16, rearDepth: 12, sideDeck: 'W', sideKind: 'patio', sideWidth: 12, sideDepth: 10, roof: 'flat' },
    { porchWidth: 8, porchDepth: 4, rearWidth: 40, rearDepth: 16, sideDeck: 'E', sideKind: 'porch', sideWidth: 8, sideDepth: 12, fence: 'picket', yard: ['trees', 'driveway'] },
  ];
  for (const layout of layouts) for (const x of outside) for (const length of [20, 40] as const) {
    const o = { ...all, ...usual, ...x, layout, length };
    if (wizardContainerCounts(o).length) out.push(o);
  }
  for (const type of ['tiny', 'duplex', 'guest', 'office', 'workshop'] as const) for (const x of outside) out.push(normaliseWizardOptions({ ...all, ...usual, ...x, type, ...(type === 'tiny' ? { bedrooms: 1 } : {}) }));
  for (const x of outside) out.push(normaliseWizardOptions({ ...all, ...usual, ...x, storeys: 2, roofTerrace: true }));
  // balconies in every layout, on two and three storeys, and with the other outdoor options
  const upstairs: Partial<WizardOptions>[] = [
    { balcony: 'both', balconyWidth: 0, balconyDepth: 6, porchKind: 'porch', porchWidth: 0, porchDepth: 10, sideDeck: 'both', sideKind: 'porch' },
    { balcony: 'both', balconyWidth: 12, balconyDepth: 4, porchKind: 'porch', porchWidth: 24, porchDepth: 8, rearKind: 'porch', sideDeck: 'E', sideWidth: 8 },
    { balcony: 'front', balconyWidth: 8, balconyDepth: 10 },
    { balcony: 'back', balconyWidth: 24, balconyDepth: 8, sideDeck: 'W', sideDoor: false },
  ];
  for (const layout of ['side', ...layouts] as WizardLayout[]) for (const x of upstairs) for (const storeys of [2, 3]) for (const length of [20, 40] as const) {
    const o = { ...all, ...usual, ...x, layout, length, storeys };
    if (wizardContainerCounts(o).length) out.push(o);
  }
  for (const type of ['duplex', 'guest'] as const) out.push(normaliseWizardOptions({ ...all, ...usual, ...upstairs[0]!, type, storeys: 2 }));
  for (const x of upstairs) out.push(normaliseWizardOptions({ ...all, ...usual, ...x, storeys: 2, roofTerrace: true }), normaliseWizardOptions({ ...all, ...mixes[2]!, ...x, storeys: 3 }));
  // the other design types, and a roof terrace, in every container length
  for (const length of WIZARD_LENGTHS) {
    for (const type of Object.keys(DESIGN_TYPES) as DesignType[]) {
      if (type === 'home') continue;
      if (type === 'tiny') for (const bed of beds) for (const bath of baths) out.push({ ...all, type, length, bedrooms: 1, bathrooms: 1, bedroomTypes: [bed], bathroomTypes: [bath] });
      else for (const layout of ['side', 'l'] as const) for (const storeys of [1, 2]) out.push({ ...all, ...mixes[0]!, bedrooms: 2, type, length, layout, storeys });
    }
    for (const storeys of [2, 3]) for (const m of [mixes[0]!, mixes[1]!]) out.push({ ...all, ...m, length, storeys, roofTerrace: true });
  }
  return out;
}
