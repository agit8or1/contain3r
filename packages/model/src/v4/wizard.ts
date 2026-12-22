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
 * Built with the same builder and room kits as the samples (samples.ts), so a wizard design is an
 * ordinary design. packages/render3d/test/wizard.test.ts checks the combinations the way the
 * samples are checked: valid, no furniture in walls or door swings, all of it reachable on foot.
 *
 * Like the samples, the result is a drawing to start from: joins, stacking and stair openings are
 * `preliminary-engineering`; no products or prices are attached.
 */
import { SampleBuilder } from './samples.js';
import { CONTAINER_SPECS, type SpecId } from './specs.js';
import type { Finishes } from './finishes.js';
import type { Design, SpaceUse } from './types.js';

export type WizardStyle = 'modern' | 'coastal' | 'natural' | 'industrial';
export type WizardLength = 20 | 40 | 45;

export interface WizardOptions {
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
  /** high cube (9′6″) or standard (8′6″) containers */
  highCube: boolean;
  /** 1–8 */
  bedrooms: number;
  /** 1–5; the first is a full bathroom with a bathtub, the others shower rooms */
  bathrooms: number;
  /** a study room */
  study: boolean;
  /** a laundry and mechanical room (washer, dryer, water heater) */
  laundry: boolean;
  /** a deck at the front door */
  porch: boolean;
  /** a deck at the back door */
  rearDeck: boolean;
  /** a front walk with post lights, planting beds, trees, a driveway and a back fence (drawn only) */
  landscaping: boolean;
  style: WizardStyle;
}

export const WIZARD_LIMITS = { storeys: [1, 3], bedrooms: [1, 8], bathrooms: [1, 5] } as const;
/** most rows on a floor, and most containers in all, when the number is chosen */
const MAX_ROWS = 12;
const MAX_CONTAINERS = 24;
export const WIZARD_LENGTHS: readonly WizardLength[] = [20, 40, 45];

export const WIZARD_DEFAULTS: WizardOptions = {
  storeys: 1,
  length: 40,
  containers: null,
  highCube: true,
  bedrooms: 2,
  bathrooms: 1,
  study: false,
  laundry: true,
  porch: true,
  rearDeck: false,
  landscaping: false,
  style: 'modern',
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

type RoomKind = 'mainBedroom' | 'bedroom' | 'kidsBedroom' | 'fullBath' | 'showerRoom' | 'study' | 'laundry';
const ROOM_NAMES: Record<RoomKind, string> = {
  mainBedroom: 'Main bedroom',
  bedroom: 'Bedroom',
  kidsBedroom: 'Bedroom',
  fullBath: 'Bathroom',
  showerRoom: 'Shower room',
  study: 'Study',
  laundry: 'Laundry',
};
const LEVEL_NAMES = ['Ground', 'Upper', 'Third'];

const ROW_W = 2438;
/** cross walls of the end rooms, either side of the hall */
const WALL_X = 2400;
/** the stair in the last row: from x = STAIR_X0 to STAIR_X0 + STAIR_RUN, 900 wide */
const STAIR_X0 = 600;
const STAIR_RUN = 4000;
const STAIR_W = 900;
/** the dining table's west edge (clear of the 20′ joint at x = 0 and of the back door) */
const DINING_X = -1824;
const SF_PER_M2 = 10.7639;

const clampInt = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

/** The options with counts clamped to what the wizard offers. */
export function normaliseWizardOptions(options: Partial<WizardOptions>): WizardOptions {
  const m = { ...WIZARD_DEFAULTS, ...options };
  const o: WizardOptions = {
    ...m,
    containers: null,
    storeys: clampInt(m.storeys, WIZARD_LIMITS.storeys),
    length: WIZARD_LENGTHS.includes(m.length) ? m.length : 40,
    highCube: m.highCube !== false,
    bedrooms: clampInt(m.bedrooms, WIZARD_LIMITS.bedrooms),
    bathrooms: clampInt(m.bathrooms, WIZARD_LIMITS.bathrooms),
    style: m.style in WIZARD_STYLES ? m.style : 'modern',
  };
  if (typeof m.containers === 'number' && Number.isFinite(m.containers)) {
    const counts = wizardContainerCounts(o);
    o.containers = counts.find((n) => n >= m.containers!) ?? counts.at(-1)!;
  }
  return o;
}

const specOf = (o: WizardOptions) => `${o.length}${o.highCube ? 'hc' : 'std'}` as SpecId;

/** An end-room slot: floor, row, end. */
interface Slot {
  floor: number;
  row: number;
  end: 'W' | 'E';
}

interface Layout {
  /** rows of the ground floor, the longest */
  rows: number;
  /** the first (front) row of each floor: 0 unless the floor is set back; every floor ends at the last row */
  first: number[];
  /** the room in each slot, keyed `floor:row:end` */
  rooms: Map<string, RoomKind>;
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

/** Rows of each floor for a chosen number of containers: as equal as they go, the larger floors below; null when too few. */
function rowsFor(o: WizardOptions, containers: number): number[] | null {
  let left = containers / perRow(o);
  if (!Number.isInteger(left)) return null;
  const out: number[] = [];
  for (let f = 0; f < o.storeys; f++) {
    // the ground floor needs the kitchen, dining and, with a floor above, the stair row
    const n = Math.max(f > 0 ? 1 : o.storeys > 1 ? 3 : 2, Math.ceil(left / (o.storeys - f)));
    out.push(n);
    left -= n;
  }
  return left === 0 && out[0]! <= MAX_ROWS ? out : null;
}

/** The rooms asked for, those that go upstairs first and those of the ground floor. */
function roomLists(o: WizardOptions): { upper: RoomKind[]; ground: RoomKind[] } {
  const beds: RoomKind[] = ['mainBedroom'];
  for (let i = 1; i < o.bedrooms; i++) beds.push(i === 1 ? 'bedroom' : 'kidsBedroom');
  const baths: RoomKind[] = ['fullBath'];
  for (let i = 1; i < o.bathrooms; i++) baths.push('showerRoom');
  const extras: RoomKind[] = [...(o.study ? (['study'] as const) : []), ...(o.laundry ? (['laundry'] as const) : [])];
  // one storey: everything on the ground floor, the main bath next to the main bedroom
  // more storeys: bedrooms and bathrooms upstairs (a guest shower room stays down when there are two or more baths)
  const multi = o.storeys > 1;
  const guest = multi && baths.length > 1 ? [baths.pop()!] : [];
  const upper = multi ? [beds[0]!, baths[0]!, ...beds.slice(1), ...baths.slice(1)] : [];
  const ground = multi ? [...guest, ...extras] : [beds[0]!, baths[0]!, ...beds.slice(1), ...baths.slice(1), ...extras];
  return { upper, ground };
}

/** The rooms placed on floors of the given rows, or null when they do not fit. */
function place(o: WizardOptions, floors: readonly number[]): Layout | null {
  const { upper, ground } = roomLists(o);
  const rows = floors[0]!;
  const first = floors.map((n) => rows - n);
  const up = floors.slice(1).flatMap((_, i) => slots(o, i + 1, rows, first[i + 1]));
  const down = slots(o, 0, rows);
  // upper rooms that do not fit upstairs overflow to the ground floor
  const over = upper.slice(up.length);
  if (down.length < ground.length + over.length) return null;
  const rooms = new Map<string, RoomKind>();
  upper.slice(0, up.length).forEach((k, i) => rooms.set(slotKey(up[i]!.floor, up[i]!.row, up[i]!.end), k));
  [...over, ...ground].forEach((k, i) => rooms.set(slotKey(down[i]!.floor, down[i]!.row, down[i]!.end), k));
  const lounges: Slot[] = [];
  const open: Slot[] = [];
  if (o.containers !== null)
    for (const x of [...down, ...up]) {
      if (rooms.has(slotKey(x.floor, x.row, x.end))) continue;
      (lounges.some((l) => l.floor === x.floor) ? open : lounges).push(x);
    }
  return { rows, first, rooms, lounges, open };
}

/** Rows per floor and the room in each end slot. */
function layout(o: WizardOptions): Layout {
  if (o.containers !== null) {
    const floors = rowsFor(o, o.containers);
    const l = floors && place(o, floors);
    if (l) return l;
  }
  for (let rows = o.storeys > 1 ? 3 : 2; ; rows++) {
    const l = place(o, Array.from({ length: o.storeys }, () => rows));
    if (l) return l;
  }
}

/** The numbers of containers the rooms asked for can be built with, fewest first. */
export function wizardContainerCounts(options: Partial<WizardOptions>): number[] {
  const o = normaliseWizardOptions({ ...options, containers: null });
  const out: number[] = [];
  for (let n = perRow(o); n <= MAX_CONTAINERS; n += perRow(o)) {
    const floors = rowsFor(o, n);
    if (floors && place(o, floors)) out.push(n);
  }
  return out;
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

/** What the wizard will build for these options, without building it. */
export function wizardPlan(options: Partial<WizardOptions>): WizardPlan {
  const o = normaliseWizardOptions(options);
  const l = layout(o);
  const s = CONTAINER_SPECS[specOf(o)].external;
  const containers = l.first.reduce((n, first) => n + (l.rows - first) * perRow(o), 0);
  const areaM2 = (containers * s.lengthMm * s.widthMm) / 1e6;
  const named = [...l.rooms.values()].map((r) => ROOM_NAMES[r]);
  return {
    containers,
    rows: l.rows,
    rowsByFloor: l.first.map((first) => l.rows - first),
    areaM2: Math.round(areaM2 * 10) / 10,
    areaSf: Math.round(areaM2 * SF_PER_M2),
    rooms: ['Kitchen', 'Living room', 'Dining', ...(o.storeys > 1 ? [o.storeys === 2 ? 'Stair' : 'Stairs'] : []), ...named, ...l.lounges.map(loungeName), ...(l.open.length ? [l.open.length === 1 ? 'an open row end' : `${l.open.length} open row ends`] : [])],
  };
}

function defaultName(o: WizardOptions): string {
  const n = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][o.bedrooms];
  const st = o.storeys === 1 ? '' : o.storeys === 2 ? 'two-storey ' : 'three-storey ';
  return `${n}-bedroom ${st}home (wizard)`;
}

/** Build the furnished design for the options. */
export function wizardDesign(options: Partial<WizardOptions>, now = new Date()): Design {
  const o = normaliseWizardOptions(options);
  const { rows, first, rooms, lounges, open } = layout(o);
  const spec = specOf(o);
  const s = CONTAINER_SPECS[spec].external;
  const pair = o.length === 20;
  const rowHalf = pair ? s.lengthMm : s.lengthMm / 2; // half the row's length
  const b = new SampleBuilder(o.name?.trim() || defaultName(o), LEVEL_NAMES.slice(0, o.storeys), now);
  const room = (f: number, r: number, end: 'W' | 'E') => rooms.get(slotKey(f, r, end));

  // containers: rows joined front to back on every floor; a 20′ row is two boxes joined end to end
  const boxW = (f: number, r: number) => (pair ? `f${f + 1}-r${r + 1}-w` : `f${f + 1}-r${r + 1}`);
  const boxE = (f: number, r: number) => (pair ? `f${f + 1}-r${r + 1}-e` : `f${f + 1}-r${r + 1}`);
  const boxAt = (f: number, r: number, x: number) => (x < 0 ? boxW(f, r) : boxE(f, r));
  for (let f = 0; f < o.storeys; f++) {
    for (let r = first[f]!; r < rows; r++) {
      const names = (['W', 'E'] as const).flatMap((e) => {
        const k = room(f, r, e);
        return k ? [ROOM_NAMES[k]] : lounges.filter((x) => x.floor === f && x.row === r && x.end === e).map(loungeName);
      });
      const label =
        f === 0 && r === 0
          ? 'Kitchen and living'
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
  b.livingEnd(boxE(0, 0), 'E');
  b.opening(boxE(0, 0), 'N', 1100, 'door');
  b.opening(boxW(0, 0), 'N', -3000, 'window');
  b.opening(boxE(0, 0), 'N', b.room(boxE(0, 0)).maxX - 1670, 'largeWindow'); // over the coffee table

  // end rooms: a cross wall with a door onto the hall, windows in the outside walls
  for (const [key, kind] of rooms) {
    const [fs, rs, end] = key.split(':') as [string, string, 'W' | 'E'];
    const f = Number(fs);
    const r = Number(rs);
    const box = end === 'W' ? boxW(f, r) : boxE(f, r);
    const x = end === 'W' ? -WALL_X : WALL_X;
    if (kind === 'mainBedroom') b.bedroom(box, x, end, o.bedrooms > 1 ? 'bedKing' : 'bedQueen');
    else if (kind === 'bedroom') b.bedroom(box, x, end, 'bedQueen');
    else if (kind === 'kidsBedroom') b.bedroom(box, x, end, 'bedTwin');
    else if (kind === 'fullBath') b.fullBath(box, x, end);
    else if (kind === 'showerRoom') b.bathroom(box, x, end, undefined, 'pocketDoor');
    else if (kind === 'study') b.study(box, x, end);
    else b.laundryRoom(box, x, end);
    // no end window behind a shower or the laundry machines
    if (kind !== 'showerRoom' && kind !== 'laundry') b.opening(box, end, r * ROW_W, 'window');
    // a side window near the outer end of front and back bedrooms and studies (clear of closets and shelves)
    const side = r === first[f] ? 'N' : r === last ? 'S' : null;
    const sx = rowHalf - 1100;
    if (side && (kind.endsWith('edroom') || kind === 'study')) b.opening(box, side, end === 'W' ? -sx : sx, 'window');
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
  // walls along the joined long sides that close the end rooms off from the neighbouring row
  // (one wall per shared side: row r's north side, when a room is on either side of it)
  for (let f = 0; f < o.storeys; f++)
    for (let r = first[f]! + 1; r < rows; r++)
      for (const end of ['W', 'E'] as const) {
        if (room(f, r, end) === undefined && room(f, r - 1, end) === undefined) continue;
        b.sideWall(end === 'W' ? boxW(f, r) : boxE(f, r), 'N', end === 'W' ? -WALL_X : WALL_X, end === 'W' ? -rowHalf : rowHalf);
      }

  // dining in the ground floor's second row; the back door in the last row
  const dw = boxW(0, 1);
  b.dining(dw, DINING_X - b.room(dw).minX, 579);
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
  const g = b.lvl(0);
  const frontY = -ROW_W / 2;
  if (o.porch) b.outdoor(g, 'deck', { minX: -700, maxX: 2900, minY: frontY - 1829, maxY: frontY });
  if (o.rearDeck) b.outdoor(g, 'deck', { minX: -2700, maxX: 5300, minY: backY, maxY: backY + 3048 });
  if (o.landscaping) {
    const walkTop = o.porch ? frontY - 1829 : frontY;
    b.outdoor(g, 'walkway', { minX: 567, maxX: 1633, minY: -9000, maxY: walkTop });
    b.outdoor(g, 'postLight', { minX: 50, maxX: 355, minY: -6200, maxY: -5895 });
    b.outdoor(g, 'postLight', { minX: 1845, maxX: 2150, minY: -6200, maxY: -5895 });
    b.outdoor(g, 'gardenBed', { minX: -4800, maxX: -1752, minY: frontY - 2420, maxY: frontY - 1200 });
    b.outdoor(g, 'gardenBed', { minX: 3400, maxX: 6448, minY: frontY - 2420, maxY: frontY - 1200 });
    b.outdoor(g, 'shrub', { minX: -1500, maxX: -281, minY: -4400, maxY: -3181 });
    b.outdoor(g, 'treeShade', { minX: -rowHalf - 7500, maxX: -rowHalf - 1404, minY: -9500, maxY: -3404 });
    b.outdoor(g, 'treeConifer', { minX: rowHalf + 1500, maxX: rowHalf + 4548, minY: backY - 3000, maxY: backY + 48 });
    b.outdoor(g, 'driveway', { minX: rowHalf + 1200, maxX: rowHalf + 4858, minY: -12000, maxY: -2000 });
    b.outdoor(g, 'fencePrivacy', { minX: -rowHalf - 8000, maxX: rowHalf + 8000, minY: backY + 6000, maxY: backY + 6152 });
  }

  for (let f = 0; f < o.storeys; f++) {
    const ids: string[] = [];
    for (let r = first[f]!; r < rows; r++) ids.push(...new Set([boxW(f, r), boxE(f, r)]));
    const use: SpaceUse = f === 0 ? 'living' : 'bedroom';
    b.tag(ids, use, o.storeys === 1 ? 'Home' : `${LEVEL_NAMES[f]} floor`);
  }
  b.finishAll(WIZARD_STYLES[o.style].finishes);
  b.ground('grass');
  return b.d;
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
  return out;
}
