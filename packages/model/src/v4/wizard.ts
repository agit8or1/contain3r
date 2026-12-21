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
export const WIZARD_LENGTHS: readonly WizardLength[] = [20, 40, 45];

export const WIZARD_DEFAULTS: WizardOptions = {
  storeys: 1,
  length: 40,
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
export function normaliseWizardOptions(o: Partial<WizardOptions>): WizardOptions {
  const m = { ...WIZARD_DEFAULTS, ...o };
  return {
    ...m,
    storeys: clampInt(m.storeys, WIZARD_LIMITS.storeys),
    length: WIZARD_LENGTHS.includes(m.length) ? m.length : 40,
    highCube: m.highCube !== false,
    bedrooms: clampInt(m.bedrooms, WIZARD_LIMITS.bedrooms),
    bathrooms: clampInt(m.bathrooms, WIZARD_LIMITS.bathrooms),
    style: m.style in WIZARD_STYLES ? m.style : 'modern',
  };
}

const specOf = (o: WizardOptions) => `${o.length}${o.highCube ? 'hc' : 'std'}` as SpecId;

/** An end-room slot: floor, row, end. */
interface Slot {
  floor: number;
  row: number;
  end: 'W' | 'E';
}

interface Layout {
  rows: number;
  /** the room in each slot, keyed `floor:row:end` */
  rooms: Map<string, RoomKind>;
}
const slotKey = (f: number, r: number, end: 'W' | 'E') => `${f}:${r}:${end}`;

/** Slots of a floor with `rows` rows, in fill order (front to back, west then east). */
function slots(o: WizardOptions, floor: number, rows: number): Slot[] {
  const out: Slot[] = [];
  const top = o.storeys - 1;
  // the last row's ends kept as stair halls: a stair's foot or head is there
  const freeE = (floor % 2 === 0 && floor < top) || floor % 2 === 1;
  const freeW = (floor % 2 === 1 && floor < top) || (floor % 2 === 0 && floor >= 2);
  for (let r = floor === 0 ? 1 : 0; r < rows; r++)
    for (const end of ['W', 'E'] as const) {
      if (r === rows - 1 && (end === 'E' ? freeE : freeW)) continue;
      out.push({ floor, row: r, end });
    }
  return out;
}

/** Rows per floor and the room in each end slot. */
function layout(o: WizardOptions): Layout {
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
  for (let rows = multi ? 3 : 2; ; rows++) {
    const up = Array.from({ length: o.storeys - 1 }, (_, i) => slots(o, i + 1, rows)).flat();
    const down = slots(o, 0, rows);
    // upper rooms that do not fit upstairs overflow to the ground floor
    const over = upper.slice(up.length);
    if (down.length < ground.length + over.length) continue;
    const rooms = new Map<string, RoomKind>();
    upper.slice(0, up.length).forEach((k, i) => rooms.set(slotKey(up[i]!.floor, up[i]!.row, up[i]!.end), k));
    [...over, ...ground].forEach((k, i) => rooms.set(slotKey(down[i]!.floor, down[i]!.row, down[i]!.end), k));
    return { rows, rooms };
  }
}

export interface WizardPlan {
  containers: number;
  rows: number;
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
  const perRow = o.length === 20 ? 2 : 1;
  const containers = l.rows * perRow * o.storeys;
  const areaM2 = (containers * s.lengthMm * s.widthMm) / 1e6;
  const named = [...l.rooms.values()].map((r) => ROOM_NAMES[r]);
  return {
    containers,
    rows: l.rows,
    areaM2: Math.round(areaM2 * 10) / 10,
    areaSf: Math.round(areaM2 * SF_PER_M2),
    rooms: ['Kitchen', 'Living room', 'Dining', ...(o.storeys > 1 ? [o.storeys === 2 ? 'Stair' : 'Stairs'] : []), ...named],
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
  const { rows, rooms } = layout(o);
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
    for (let r = 0; r < rows; r++) {
      const names = (['W', 'E'] as const).map((e) => room(f, r, e)).filter((k): k is RoomKind => k !== undefined).map((k) => ROOM_NAMES[k]);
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
      if (r > 0) {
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
    const side = r === 0 ? 'N' : r === last ? 'S' : null;
    const sx = rowHalf - 1100;
    if (side && (kind.endsWith('edroom') || kind === 'study')) b.opening(box, side, end === 'W' ? -sx : sx, 'window');
  }
  // walls along the joined long sides that close the end rooms off from the neighbouring row
  // (one wall per shared side: row r's north side, when a room is on either side of it)
  for (let f = 0; f < o.storeys; f++)
    for (let r = 1; r < rows; r++)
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
    for (let r = 0; r < rows; r++) ids.push(...new Set([boxW(f, r), boxE(f, r)]));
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
  return out;
}
