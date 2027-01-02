/**
 * The design snapshot (directive 2026-12-26 §1–§5): every measurement of a design that a drawing, schedule,
 * estimate or check prints, computed once from the design document in exact millimetres. Nothing here is
 * rounded; `formatDimension` and `formatArea` round for print only.
 *
 * What each size means:
 *   nominal   the name of the box (40 ft × 8 ft), used for trade areas only
 *   exterior  ISO 668 size over the corner castings: what the layout and the dimension strings use
 *   interior  typical published size inside the steel, unverified
 *   finished  between the finished faces: the interior less the insulation design's build-up, or less an
 *             assumed lining when no insulation design is entered (`basis: 'assumed'`)
 * Field-measured sizes are entered as a custom container.
 *
 * Memoised on the design object: the store replaces the object on every change, so a changed design
 * is always measured again and an unchanged one never twice.
 */
import { inText,
  CONTAINER_SPECS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  ROOM_SORTS,
  containerDims,
  containerLabel,
  formatArea,
  formatDimension,
  type ContainerEntity,
  type Design,
  type DrawingPrecision,
  type FurnitureEntity,
  type OpeningEntity,
  type OutdoorEntity,
  type RoomSort,
  type SpaceUse,
  type WallEntity,
} from '@contain3r/model/v4';
import {
  buildingsOf,
  ASSUMED_BUILD,
  containerRect,
  detectRooms,
  detectSpaces,
  entityRect,
  envelope,
  finishedHeightMm,
  finishedRect,
  floorUse,
  hostSpan,
  interiorHeightMm,
  interiorRect,
  intersectionArea,
  mainPart,
  narrowestMm,
  openingHost,
  openingPlacement,
  outdoorFloor,
  roomAt,
  sharedFace,
  spaceFloor,
  unionArea,
  unionRect,
  type Courtyard,
  type FaceBuild,
  type FloorHall,
  type FloorUse,
  type Pt,
  type Rect,
  type Room,
} from '@contain3r/geometry';
import { roomMix } from './room-use.js';
import { insulationSurvey } from './insulation.js';
import { designSteelCuts } from './structure-plan.js';

/* ------------------------------------------------------------------ finished faces */

const builds = new WeakMap<Design, ReadonlyMap<string, FaceBuild>>();
/** The build-up on every face of every container: the insulation design's, else the assumed lining. */
export function faceBuilds(d: Design): ReadonlyMap<string, FaceBuild> {
  const hit = builds.get(d);
  if (hit) return hit;
  const out = new Map<string, FaceBuild>();
  if (d.insulation) {
    for (const s of insulationSurvey(d).containers) {
      const c = d.entities[s.id];
      if (c?.kind !== 'container') continue;
      const R = containerRect(c);
      const b = s.finished.build;
      const xLong = R.maxX - R.minX >= R.maxY - R.minY;
      out.set(c.id, xLong ? { minY: b.long1, maxY: b.long2, minX: b.end1, maxX: b.end2, floor: b.floor, ceiling: b.ceiling } : { minX: b.long1, maxX: b.long2, minY: b.end1, maxY: b.end2, floor: b.floor, ceiling: b.ceiling });
    }
  } else for (const id in d.entities) if (d.entities[id]!.kind === 'container') out.set(id, ASSUMED_BUILD);
  builds.set(d, out);
  return out;
}

/* ------------------------------------------------------------------ marks */

/** Doors D1…, windows W1…, cut-outs O1…: by floor, then left to right and front to back. */
export function openingMarks(d: Design): Map<string, string> {
  const at = (o: OpeningEntity) => openingPlacement(o, openingHost(d, o))?.center ?? { x: 0, y: 0 };
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const all = Object.values(d.entities)
    .filter((e): e is OpeningEntity => e.kind === 'opening')
    .sort((a, b) => (level.get(a.levelId) ?? 0) - (level.get(b.levelId) ?? 0) || at(a).y - at(b).y || at(a).x - at(b).x);
  const n = { D: 0, W: 0, O: 0 };
  return new Map(all.map((o) => {
    const k = o.type === 'cutout' ? 'O' : OPENING_DEFS[o.type].kind === 'door' ? 'D' : 'W';
    return [o.id, `${k}${++n[k]}`];
  }));
}
const numbered = (ids: readonly string[], p: string) => new Map(ids.map((id, i) => [id, `${p}${i + 1}`]));

/* ------------------------------------------------------------------ rooms */

export const USE_LABELS: Readonly<Record<SpaceUse, string>> = {
  unassigned: 'Room',
  living: 'Living room',
  great: 'Great room',
  bedroom: 'Bedroom',
  kitchen: 'Kitchen',
  bathroom: 'Bathroom',
  dining: 'Dining room',
  office: 'Office',
  laundry: 'Laundry',
  utility: 'Utility room',
  mechanical: 'Mechanical room',
  closet: 'Closet',
  pantry: 'Pantry',
  storage: 'Storage',
  circulation: 'Hallway',
  guest: 'Guest bedroom',
  mudroom: 'Mudroom',
  multi: 'Multi-purpose room',
};
/** living, sleeping, eating and cooking; baths, halls, closets, storage and utility spaces are not */
export const HABITABLE: ReadonlySet<SpaceUse> = new Set(['living', 'great', 'bedroom', 'kitchen', 'dining', 'office', 'guest', 'multi']);
/** what floor counts as; the parts of all rooms add up to the finished floor */
export type FloorClass = 'habitable' | 'circulation' | 'storage' | 'mechanical' | 'wet' | 'unknown';
const CLASS_OF = (use: SpaceUse): FloorClass =>
  HABITABLE.has(use) ? 'habitable' : use === 'circulation' || use === 'mudroom' ? 'circulation' : use === 'mechanical' || use === 'utility' ? 'mechanical' : use === 'bathroom' || use === 'laundry' ? 'wet' : use === 'unassigned' ? 'unknown' : 'storage';

/** what a piece of furniture says about where it stands, strongest first */
const SIGNS: readonly [SpaceUse, RegExp][] = [
  ['bathroom', /^(toilet|bathtub|shower|vanity|tubFreestanding|bidet)/i],
  ['bedroom', /^(bed|crib|bunk)/i],
  ['kitchen', /^(stove|fridge|dishwasher|island|sink$|counter)/i],
  ['dining', /^dining/i],
  ['living', /^(sofa|loveseat|sectional|tvStand|coffeeTable|theater|recliner)/i],
  ['laundry', /^(washer|dryer)/i],
  ['office', /^(desk|officeChair|filingCab)/i],
  ['mechanical', /^(waterHeater|hvac)/i],
  ['pantry', /^pantry/i],
  ['storage', /^(storageShelves|gunSafe)/],
];
const signOf = (f: FurnitureEntity) => SIGNS.find(([, re]) => re.test(f.type))?.[0] ?? null;
const signs = (fs: readonly FurnitureEntity[]) => SIGNS.filter(([, re]) => fs.some((f) => re.test(f.type))).map(([u]) => u);

/** what stands at the side of a landing without making it a room of its own */
const BESIDE_THE_WAY = /^(bookshelf|storageShelves|armchair|closet)$/;
/** an empty room larger than this may be waiting for its furniture */
const ENTRY_MM2 = 6e6;
/** a room of closets larger than this may be a bedroom whose bed is not drawn yet */
const WALK_IN_MM2 = 8e6;

/** What a space is used for, from what stands in it and its shape; `unassigned` when nothing says. */
export function inferUse(fs: readonly FurnitureEntity[], areaMm2: number, narrowMm: number, longMm: number): SpaceUse {
  const s = signs(fs);
  const mix = roomMix(fs, areaMm2);
  if (mix.openBeds) return 'great';
  if (mix.beds) return 'bedroom';
  if (s.includes('bathroom') && !mix.cooks) return 'bathroom';
  if (s.includes('living') && s.includes('kitchen')) return 'great';
  if (mix.cooks) return s.includes('dining') ? 'great' : 'kitchen';
  // a counter alone is a kitchen; beside a desk or a sofa it is a counter
  const plain = s.filter((u) => u !== 'kitchen' || fs.some((f) => !f.type.startsWith('counter') && signOf(f) === 'kitchen'));
  if (s.length) return (plain[0] ?? s[0])!;
  if (areaMm2 < 3.2e6 && fs.length && fs.every((f) => /closet|wardrobe|shelf|bookshelf/i.test(f.type))) return 'closet';
  // a walk-in closet is larger, and has a dresser in it at times
  if (areaMm2 < WALK_IN_MM2 && fs.some((f) => /closet|wardrobe/i.test(f.type)) && fs.every((f) => /closet|wardrobe|dresser|shelf/i.test(f.type))) return 'closet';
  if (!fs.length && narrowMm < 1700 && longMm > 2 * narrowMm) return 'circulation';
  return 'unassigned';
}

export interface SnapZone {
  containerId: string;
  /** the container's own name, as the person wrote it */
  label: string;
  use: SpaceUse;
  /** everything done in this part, by what stands in it; empty where nothing says more than the room does */
  uses: SpaceUse[];
  areaMm2: number;
}
/** rooms people walk through on their way to others; the strip beside a bed is no hall */
/** rooms with places for more than one thing */
const MIXED: ReadonlySet<SpaceUse> = new Set(['unassigned', 'great', 'kitchen', 'dining', 'multi']);
const SHARED: ReadonlySet<SpaceUse> = new Set(['unassigned', 'living', 'great', 'kitchen', 'dining', 'circulation', 'mudroom', 'multi']);
export interface SnapHall extends FloorHall {
  /** “Entry hall”, “Hall 2” */
  name: string;
}
/** How the finished floor of a room is used, from what stands in it and how wide it is (geometry/floor-use.ts). */
export interface SnapFloor extends Omit<FloorUse<SpaceUse>, 'halls'> {
  halls: SnapHall[];
}

export interface SnapRoom {
  key: string;
  mark: string;
  levelId: string;
  name: string;
  use: SpaceUse;
  /** a closer word than the use: said by a person, or a theater, an entry … by what is in it */
  sort: RoomSort | null;
  /** user: named or classified by a person; inferred: from the furniture and shape; none: not known */
  basis: 'user' | 'inferred' | 'none';
  /** inside the steel (typical interior), the room as rooms.ts finds it */
  room: Room;
  /** between the finished faces; null when the finishes leave no floor */
  finished: Room | null;
  rawMm2: number;
  /** finished floor a person can use: less the openings in it over stairs below */
  usableMm2: number;
  /** of the finished floor, what stands on it: furniture, fixtures and appliances, overlapping ones once */
  furnishedMm2: number;
  /** clear between finishes: exact for a rectangle, else the size of the outline around it */
  widthMm: number;
  depthMm: number;
  rectangular: boolean;
  /** narrowest way through, between finishes */
  narrowMm: number;
  /** shorter side of the part it is used as: a recess or the end of an L does not count (geometry: mainPart) */
  mainMm: number;
  /** finished floor to finished ceiling, the lowest of its containers; beams and ducts are not in it */
  ceilingMm: number;
  furniture: FurnitureEntity[];
  /** an open room over several containers: each container's share of its floor. They sum to the room less the strips through removed walls. */
  zones: SnapZone[];
  /** null when the finishes leave no floor */
  floor: SnapFloor | null;
  conditioned: boolean;
}

/* ------------------------------------------------------------------ containers and openings */

export interface Size {
  L: number;
  W: number;
  H: number;
}
export interface SnapContainer {
  id: string;
  mark: string;
  label: string;
  levelId: string;
  spec: string;
  /** null for a custom box */
  nominalFt: { L: number; W: number } | null;
  exterior: Size;
  interior: Size;
  finished: Size;
  build: FaceBuild;
  rect: Rect;
  interiorSource: string;
}
export type PlanSide = 'north' | 'south' | 'east' | 'west';
export interface SnapOpening {
  id: string;
  mark: string;
  type: OpeningEntity['type'];
  levelId: string;
  hostId: string | null;
  hostKind: 'container' | 'wall' | null;
  /** side of the building plan a container wall faces */
  side: PlanSide | null;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  headMm: number;
  /** along the wall to the near edge, the middle and the far edge, from `datum` */
  from: { near: number; centre: number; far: number };
  /** what the distances are measured from */
  datum: string;
  /** the middle, from the building datum (the north-west outside corner of the lowest floor): east and south */
  plan: Pt | null;
  /** cut in container steel */
  steel: boolean;
  /** rough opening of the chosen product */
  rough: { widthMm: number; heightMm: number; source: string } | null;
}

/** One physical opening in container steel; the steel cuts for it are counted separately. */
export interface SnapStructural {
  id: string;
  mark: string;
  kind: 'removal' | 'opening';
  label: string;
  levelId: string;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  /** as drawn: the size entered, or the whole shared wall */
  drawn: { widthMm: number; heightMm: number };
  /** open through every wall it is cut in, bare steel to bare steel; null when the cuts do not meet */
  clear: { widthMm: number; heightMm: number } | null;
  /** one per container wall cut: two where the wall is shared. `id`: the mark, with a letter where there are more */
  cuts: SnapCut[];
  /** touches the floor or the interior top: the rails are next to it */
  atBottomRail: boolean;
  atTopRail: boolean;
  /** members entered from an engineer's design */
  reinforcement: number;
  engineering: 'unresolved' | 'entered' | 'documented';
}
/** One cut in one wall of one container. */
export interface SnapCut {
  id: string;
  containerId: string;
  containerMark: string;
  side: PlanSide;
  fromMm: number;
  toMm: number;
  wallMm: number;
  removedPct: number;
  /** above the container floor */
  h0: number;
  h1: number;
  /** wall left between the cut and the corner post at either end, from the west or north one; typical inside sizes, not measured */
  toPostsMm: [number, number];
  /** wall left under the inside top */
  toTopMm: number;
}
/** One steel wall and all that is cut from it. */
export interface SnapWall {
  containerId: string;
  containerMark: string;
  side: PlanSide;
  lengthMm: number;
  cutMm: number;
  removedPct: number;
  /** what is left standing between the cuts, from its start corner */
  remaining: { from: number; to: number }[];
}

/* ------------------------------------------------------------------ areas */

export interface LevelAreas {
  levelId: string;
  name: string;
  /** nominal length × width of the boxes, the trade's “2,560 sq ft”; custom boxes at their real size */
  nominalMm2: number;
  /** outside faces, overlaps once */
  grossMm2: number;
  /** inside the steel, partitions included */
  enclosedMm2: number;
  /** rooms between the finished faces */
  finishedMm2: number;
  /** steel walls and their linings: gross less the floor between the finished faces */
  shellMm2: number;
  /** interior walls */
  partitionMm2: number;
  /** open to the floor below, over a stair */
  stairVoidMm2: number;
  /** rooms in containers that are insulated and not marked as unheated: the thermal envelope, not what a unit serves (served.ts) */
  thermalMm2: number;
  habitableMm2: number;
  /** hallways, entries and mudrooms, and the halls through open rooms */
  circulationMm2: number;
  /** storage, closets, pantry, garage */
  storageMm2: number;
  /** mechanical and utility rooms */
  mechanicalMm2: number;
  /** bathrooms and laundry */
  wetMm2: number;
  /** rooms nobody named and nothing explains; with the five above and the habitable floor this is the finished floor */
  unknownMm2: number;
  /** finished floor under furniture, fixtures and appliances */
  furnishedMm2: number;
  /** finished floor with nothing on it */
  freeMm2: number;
  courtyardMm2: number;
  /** decks and patios outside the boxes (in a courtyard they lie on its area) */
  deckMm2: number;
  /** patios: part of deckMm2 */
  patioMm2: number;
  /** decks on the roof of the floor below: part of deckMm2 */
  terraceMm2: number;
  /** under a separate roof, outside the boxes */
  coveredMm2: number;
  /** ground this floor covers that no floor below it does: over all floors, the footprint of the building */
  groundMm2: number;
}
export type AreaKey = Exclude<keyof LevelAreas, 'levelId' | 'name'>;

/** 7 ft: below this the finished ceiling of a room to live in is pointed out */
export const LOW_CEILING_MM = 2134;
/** below this a room to live in is pointed out as narrow; a planning value of this program */
export const NARROW_ROOM_MM = 2000;
export interface GeometryIssue {
  code: 'chain' | 'overlap' | 'gap' | 'corner-post' | 'opening-head' | 'area' | 'finish' | 'broken-join' | 'number' | 'low-ceiling' | 'narrow';
  severity: 'error' | 'warning';
  levelId: string | null;
  ids: string[];
  text: string;
  /** the room it is about, and where that is */
  roomKey?: string;
  at?: Pt;
  measured?: { what: string; mm: number; requiredMm: number };
  /** tells apart what has no part of its own: the side of a floor, the name of a figure */
  about?: string;
}

export interface Snapshot {
  /** the north-west outside corner of the lowest floor's containers */
  datum: Pt;
  /** where the finished faces come from */
  finishBasis: 'insulation-design' | 'assumed';
  containers: SnapContainer[];
  rooms: SnapRoom[];
  openings: SnapOpening[];
  structural: SnapStructural[];
  walls: SnapWall[];
  /** cuts in steel walls: a shared opening is one opening and two cuts */
  steelCuts: number;
  courtyards: (Courtyard & { levelId: string; mark: string; name: string })[];
  levels: LevelAreas[];
  total: LevelAreas;
  marks: { containers: ReadonlyMap<string, string>; walls: ReadonlyMap<string, string>; openings: ReadonlyMap<string, string>; structural: ReadonlyMap<string, string> };
  issues: GeometryIssue[];
}

/** “12 ft” sizes as the drawings and schedules print them: metric lengths are whole millimetres. */
export const printed = (d: Pick<Design, 'units'>, precision?: DrawingPrecision) => (mm: number): string => `${formatDimension(mm, d.units, precision)}${d.units === 'metric' ? ' mm' : ''}`;
/** Clear size of a room between finishes; the outline and the narrowest way through where it is not a rectangle. */
export const roomSize = (r: SnapRoom, len: (mm: number) => string): string => (r.rectangular ? `${len(r.widthMm)} × ${len(r.depthMm)}` : `irregular, narrowest ${len(r.narrowMm)}`);
/** What the plans write in each room and courtyard. */
export function planLabels(d: Design, precision?: DrawingPrecision): { levelId: string; lines: string[]; mark?: string; rects: readonly Rect[]; at: Pt }[] {
  const s = designSnapshot(d);
  const len = (mm: number) => formatDimension(mm, d.units, precision);
  return [
    ...s.rooms.flatMap((r) => (r.finished ? [{ levelId: r.levelId, lines: [`${r.mark} ${r.name}${r.basis === 'none' ? ': use not said' : ''}`, formatArea(r.usableMm2, d.units), roomSize(r, len)], mark: r.mark, rects: r.finished.rects, at: r.finished.labelAt }] : [])),
    ...s.courtyards.map((y) => ({ levelId: y.levelId, lines: [`${y.mark} ${y.name}`, `${formatArea(y.areaMm2, d.units)}, outside`], mark: y.mark, rects: y.rects, at: { x: (y.bounds.minX + y.bounds.maxX) / 2, y: (y.bounds.minY + y.bounds.maxY) / 2 } })),
  ];
}

const rectArea = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const clip = (a: Rect, b: Rect): Rect | null => {
  const r = { minX: Math.max(a.minX, b.minX), minY: Math.max(a.minY, b.minY), maxX: Math.min(a.maxX, b.maxX), maxY: Math.min(a.maxY, b.maxY) };
  return r.maxX > r.minX && r.maxY > r.minY ? r : null;
};
const sum = <T,>(xs: Iterable<T>, f: (x: T) => number) => {
  let t = 0;
  for (const x of xs) t += f(x);
  return t;
};
export const sideOf = (axis: 'x' | 'y', low: boolean): PlanSide => (axis === 'y' ? (low ? 'north' : 'south') : low ? 'west' : 'east');
/** the corner on the left of someone outside looking at that side */
const LEFT: Readonly<Record<PlanSide, string>> = { north: 'north-east', south: 'south-west', east: 'south-east', west: 'north-west' };

/** C2 before C10; one for all, because localeCompare with options makes a new one for every two names */
const byNumber = new Intl.Collator('en', { numeric: true });

const snaps = new WeakMap<Design, Snapshot>();
export function designSnapshot(d: Design): Snapshot {
  const hit = snaps.get(d);
  if (hit) return hit;
  const s = measure(d);
  snaps.set(d, s);
  return s;
}

function measure(d: Design): Snapshot {
  const es = Object.values(d.entities);
  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container');
  const walls = es.filter((e): e is WallEntity => e.kind === 'wall');
  const furniture = es.filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const outdoor = es.filter((e): e is OutdoorEntity => e.kind === 'outdoor');
  const issues: GeometryIssue[] = [];
  const build = faceBuilds(d);
  const order = new Map(d.levels.map((l, i) => [l.id, i]));
  const levelName = new Map(d.levels.map((l) => [l.id, l.name]));
  const cMark = numbered(boxes.map((c) => c.id), 'C');
  const wMark = numbered(walls.map((w) => w.id), 'IW');
  const oMark = openingMarks(d);
  const base = unionRect(boxes.filter((c) => order.get(c.levelId) === Math.min(...boxes.map((b) => order.get(b.levelId) ?? 0))).map(containerRect));
  const datum = base ? { x: base.minX, y: base.minY } : { x: 0, y: 0 };

  /* containers */
  const containers = boxes.map((c): SnapContainer => {
    const e = containerDims(c);
    const i = interiorRect(c);
    const b = build.get(c.id)!;
    const f = finishedRect(c, b);
    const turned = c.rot === 90 || c.rot === 270;
    const lw = (r: Rect) => (turned ? { L: r.maxY - r.minY, W: r.maxX - r.minX } : { L: r.maxX - r.minX, W: r.maxY - r.minY });
    const spec = c.spec === 'custom' ? null : CONTAINER_SPECS[c.spec];
    return {
      id: c.id,
      mark: cMark.get(c.id)!,
      label: containerLabel(c),
      levelId: c.levelId,
      spec: spec?.label ?? 'Custom container',
      nominalFt: spec ? { L: spec.nominalFt, W: 8 } : null,
      exterior: { L: e.lengthMm, W: e.widthMm, H: e.heightMm },
      interior: { ...lw(i), H: interiorHeightMm(c) },
      finished: { ...lw(f), H: finishedHeightMm(c, b) },
      build: b,
      rect: containerRect(c),
      interiorSource: spec ? 'typical published size, not measured' : 'custom size less usual wall depths',
    };
  });
  const byId = new Map(containers.map((c) => [c.id, c]));

  /* rooms, inside the steel and between the finishes: the same walls give the same keys */
  const spaces = detectSpaces(d);
  const raw = detectRooms(d, spaces).rooms;
  const inside = (c: ContainerEntity) => finishedRect(c, build.get(c.id));
  // the same room both ways: by its key, else by the floor they share (a wall standing in the lining bounds
  // the room inside the steel but not the one between the finishes, which changes the key)
  const between = detectRooms(d, spaces, inside).rooms;
  const fin = new Map<string, Room>();
  const taken = new Set<Room>();
  const pair = (r: Room, f: Room | undefined) => {
    if (!f) return;
    fin.set(r.key, f);
    taken.add(f);
  };
  const byKey = new Map(between.map((r) => [r.key, r]));
  const common = (a: Room, b: Room) => a.rects.reduce((t, p) => t + b.rects.reduce((u, q) => u + intersectionArea(p, q), 0), 0);
  // keys count the parts of a space in order: another part that comes first gives a neighbour's key, so the floor has to agree
  for (const r of raw) {
    const f = byKey.get(r.key);
    if (f && common(r, f) > f.areaMm2 / 2) pair(r, f);
  }
  for (const r of raw) {
    if (fin.has(r.key)) continue;
    const near = between.filter((f) => !taken.has(f) && f.levelId === r.levelId).map((f) => ({ f, a: common(r, f) })).sort((x, y) => y.a - x.a)[0];
    if (near && near.a > 0) pair(r, near.f);
  }
  const uncon = new Set(d.insulation?.unconditioned ?? []);
  const voids = (levelId: string) => {
    const below = d.levels[(order.get(levelId) ?? 0) - 1]?.id;
    return below ? outdoor.filter((e) => e.type === 'stairsInterior' && e.levelId === below).map((e) => entityRect(d, e)!) : [];
  };
  const inRoom = new Map<string, FurnitureEntity[]>();
  for (const f of furniture) {
    const r = roomAt(raw, f.levelId, { x: f.cx, y: f.cy });
    if (r) (inRoom.get(r.key) ?? inRoom.set(r.key, []).get(r.key)!).push(f);
  }
  const voidIn = (r: Room | null, levelId: string) => (r ? unionArea(voids(levelId).flatMap((v) => r.rects.flatMap((q) => clip(q, v) ?? []))) : 0);
  // floor just inside each outside door
  const ways = new Map<string, Pt[]>();
  const entries = new Map<string, Pt[]>();
  for (const o of es) {
    const p = o.kind === 'opening' && o.hostId !== null && OPENING_DEFS[o.type].kind === 'door' ? openingPlacement(o, openingHost(d, o)) : null;
    if (!p || !p.normal) continue;
    const [a, b] = [500, -500].map((s) => ({ x: p.center.x + p.normal.x * s, y: p.center.y + p.normal.y * s })) as [Pt, Pt];
    const isIn = (q: Pt) => containers.some((c) => c.levelId === o.levelId && q.x > c.rect.minX && q.x < c.rect.maxX && q.y > c.rect.minY && q.y < c.rect.maxY);
    if (isIn(a) === isIn(b)) continue;
    (entries.get(o.levelId) ?? entries.set(o.levelId, []).get(o.levelId)!).push(isIn(a) ? a : b);
    if (o.levelId === d.levels[0]?.id) (ways.get(o.levelId) ?? ways.set(o.levelId, []).get(o.levelId)!).push(isIn(a) ? a : b);
  }
  // 101, 102 … on the first floor, 201 … on the next
  const count = new Map<string, number>();
  const rooms = raw.map((room): SnapRoom => {
    const n = (count.get(room.levelId) ?? 0) + 1;
    count.set(room.levelId, n);
    const f = fin.get(room.key) ?? null;
    const fs = inRoom.get(room.key) ?? [];
    const narrow = f ? narrowestMm(f.rects) : 0;
    const [w, h] = f ? [f.widthMm, f.depthMm] : [0, 0];
    const members = room.containerIds.filter((id) => (room.floorByContainer[id] ?? 0) > 1);
    const said = room.tag.use !== 'unassigned';
    const guess = said ? room.tag.use : inferUse(fs, room.areaMm2, narrow, Math.max(w, h));
    // a room the stairs arrive in, with no more in it than shelves or a chair, is where people walk on from
    const landing = guess === 'unassigned' && fs.every((x) => BESIDE_THE_WAY.test(x.type)) && !!f && voidIn(f, room.levelId) > 0;
    // and a small one with nothing but doors, one of them to the outside
    const entry = !landing && guess === 'unassigned' && !fs.length && room.areaMm2 < ENTRY_MM2 && (entries.get(room.levelId) ?? []).some((q) => room.rects.some((r) => q.x > r.minX && q.x < r.maxX && q.y > r.minY && q.y < r.maxY));
    const use = landing || entry ? 'circulation' : guess;
    const sort: RoomSort | null = room.tag.sort ?? (said ? null : entry ? 'entry' : use === 'living' && fs.some((x) => /^theater/.test(x.type)) ? 'theater' : use === 'living' && worksIn(fs) ? 'study' : null);
    const zones = members.length < 2 ? [] : members.map((id): SnapZone => {
      const box = byId.get(id)!;
      const here = fs.filter((x) => x.cx >= box.rect.minX && x.cx <= box.rect.maxX && x.cy >= box.rect.minY && x.cy <= box.rect.maxY);
      const share = f?.floorByContainer[id] ?? 0;
      // half a bedroom with no bed in it is still bedroom; only a room for many things is told apart by its parts
      const own = !MIXED.has(use);
      return { containerId: id, label: box.label, use: own ? use : inferUse(here, share, box.finished.W, share / Math.max(1, box.finished.W)), uses: own ? [] : signs(here), areaMm2: share };
    });
    if (!f) issues.push({ code: 'finish', severity: 'error', levelId: room.levelId, ids: room.containerIds, text: 'The wall build-up leaves no floor in a room.', roomKey: room.key, at: room.labelAt });
    return {
      key: room.key,
      mark: `${(order.get(room.levelId) ?? 0) + 1}${String(n).padStart(2, '0')}`,
      levelId: room.levelId,
      name: room.tag.name ?? (landing ? 'Landing' : entry ? 'Entry' : ''),
      use,
      sort,
      basis: room.tag.name || said ? 'user' : use === 'unassigned' ? 'none' : 'inferred',
      room,
      finished: f,
      rawMm2: room.areaMm2,
      usableMm2: f ? Math.max(0, f.areaMm2 - voidIn(f, room.levelId)) : 0,
      furnishedMm2: f ? unionArea(fs.flatMap((e) => { const q = entityRect(d, e); return q ? f.rects.flatMap((r) => clip(r, q) ?? []) : []; })) : 0,
      widthMm: w,
      depthMm: h,
      rectangular: f?.rectangular ?? false,
      narrowMm: narrow,
      mainMm: f ? (mainPart(f.rects)?.widthMm ?? 0) : 0,
      ceilingMm: Math.min(...members.map((id) => byId.get(id)!.finished.H), ...(members.length ? [] : room.containerIds.map((id) => byId.get(id)!.finished.H))),
      furniture: fs,
      zones,
      floor: f && floorOfRoom(d, f, fs, SHARED.has(use), [...voids(room.levelId), ...outdoor.filter((e) => e.type === 'stairsInterior' && e.levelId === room.levelId).map((e) => entityRect(d, e)!)], ways.get(room.levelId) ?? []),
      conditioned: !members.some((id) => uncon.has(id)),
    };
  });
  nameRooms(rooms, levelName, d.levels.length > 1, buildingsOf(d));

  /* openings */
  const wallById = new Map(walls.map((w) => [w.id, w]));
  const openings = es.filter((e): e is OpeningEntity => e.kind === 'opening').map((o): SnapOpening => {
    const host = openingHost(d, o);
    const p = openingPlacement(o, host);
    const ro = Object.values(d.selections ?? {}).find((x) => x.slot === 'main' && x.entityId === o.id)?.product.roughOpening ?? null;
    const half = o.widthMm / 2;
    let side: PlanSide | null = null;
    let centre = 0;
    let from = 'not in a wall';
    if (p && host?.kind === 'container') {
      const r = containerRect(host);
      side = Math.abs(p.normal.x) > 0.5 ? sideOf('x', p.normal.x < 0) : sideOf('y', p.normal.y < 0);
      centre = side === 'north' ? r.maxX - p.center.x : side === 'south' ? p.center.x - r.minX : side === 'east' ? r.maxY - p.center.y : p.center.y - r.minY;
      from = `${cMark.get(host.id)}, ${LEFT[side]} outside corner`;
    } else if (p && host?.kind === 'wall') {
      const w = wallById.get(host.id)!;
      centre = o.hostId !== null ? o.offsetMm : 0;
      const [dx, dy] = [w.x2 - w.x1, w.y2 - w.y1];
      from = `${wMark.get(host.id)}, ${Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'west' : 'east') : dy >= 0 ? 'north' : 'south'} end`;
    }
    if (host && o.hostId !== null) {
      const [lo, hi] = hostSpan(host, o.side);
      if (o.offsetMm - half < lo - 2 || o.offsetMm + half > hi + 2)
        issues.push({ code: 'corner-post', severity: host.kind === 'container' ? 'error' : 'warning', levelId: o.levelId, ids: [o.id], text: host.kind === 'container' ? `${oMark.get(o.id)} runs into a corner post of ${cMark.get(host.id)}.` : `${oMark.get(o.id)} runs past the end of ${wMark.get(host.id)}.` });
      if (host.kind === 'container' && o.sillMm + o.heightMm > interiorHeightMm(host) + 1) issues.push({ code: 'opening-head', severity: 'error', levelId: o.levelId, ids: [o.id], text: `The top of ${oMark.get(o.id)} is above the inside of ${cMark.get(host.id)}: it would cut the top rail.` });
    }
    return {
      id: o.id,
      mark: oMark.get(o.id)!,
      type: o.type,
      levelId: o.levelId,
      hostId: o.hostId,
      hostKind: host?.kind ?? null,
      side,
      widthMm: o.widthMm,
      heightMm: o.heightMm,
      sillMm: o.sillMm,
      headMm: o.sillMm + o.heightMm,
      from: { near: centre - half, centre, far: centre + half },
      datum: from,
      plan: p ? { x: p.center.x - datum.x, y: p.center.y - datum.y } : null,
      steel: host?.kind === 'container',
      rough: ro ? { widthMm: ro.widthMm, heightMm: ro.heightMm, source: ro.source } : null,
    };
  });

  /* structural openings */
  const cuts = designSteelCuts(d);
  const members = Object.values(d.structure?.members ?? {});
  const docs = Object.values(d.structure?.documents ?? {});
  const rank = (id: string) => [order.get(d.entities[id]!.levelId) ?? 0, d.entities[id]!.kind === 'join' ? 0 : 1, oMark.get(id) ?? ''] as const;
  const physical = cuts.filter((c) => d.entities[c.ownerId] && c.pieces.some((p) => p.rect.to - p.rect.from > 1 && p.rect.h1 - p.rect.h0 > 1)).sort((a, b) => {
    const [p, q] = [rank(a.ownerId), rank(b.ownerId)];
    return p[0] - q[0] || p[1] - q[1] || byNumber.compare(p[2], q[2]);
  });
  const sMark = numbered(physical.map((c) => c.ownerId), 'S');
  const wallOf = (key: string) => {
    const [id, face] = key.split('|') as [string, string];
    const c = byId.get(id)!;
    const alongX = face[0] === 'y';
    const inside = interiorRect(d.entities[id] as ContainerEntity);
    return { c, posts: alongX ? [inside.minX, inside.maxX] as const : [inside.minY, inside.maxY] as const, side: sideOf(alongX ? 'y' : 'x', face[1] === '-'), lo: alongX ? c.rect.minX : c.rect.minY, len: alongX ? c.rect.maxX - c.rect.minX : c.rect.maxY - c.rect.minY };
  };
  const structural = physical.map((c): SnapStructural => {
    const e = d.entities[c.ownerId]!;
    const main = c.pieces.reduce((a, b) => (b.rect.to - b.rect.from > a.rect.to - a.rect.from ? b : a)).rect;
    const mine = members.filter((m) => m.elementId === c.ownerId);
    const top = Math.min(...c.pieces.map((p) => wallOf(p.wall).c.interior.H));
    const [a, b] = e.kind === 'join' ? [d.entities[e.a], d.entities[e.b]] : [];
    const whole = a?.kind === 'container' && b?.kind === 'container' ? sharedFace(containerRect(a), containerRect(b)) : null;
    const drawn = e.kind === 'opening' ? { widthMm: e.widthMm, heightMm: e.heightMm } : e.kind === 'join' && e.removal ? { widthMm: e.removal.widthMm, heightMm: e.removal.headMm - e.removal.sillMm } : { widthMm: whole ? whole.to - whole.from : main.to - main.from, heightMm: main.h1 - main.h0 };
    const both = { widthMm: Math.min(...c.pieces.map((p) => p.rect.to)) - Math.max(...c.pieces.map((p) => p.rect.from)), heightMm: Math.min(...c.pieces.map((p) => p.rect.h1)) - Math.max(...c.pieces.map((p) => p.rect.h0)) };
    const label = e.kind === 'join' ? `Wall removed between ${cMark.get(e.a)} and ${cMark.get(e.b)}` : `${oMark.get(c.ownerId)}, ${inText(OPENING_DEFS[(e as OpeningEntity).type].label)} in ${cMark.get((e as { hostId: string }).hostId)}`;
    return {
      id: c.ownerId,
      mark: sMark.get(c.ownerId)!,
      kind: c.kind,
      label,
      levelId: e.levelId,
      widthMm: main.to - main.from,
      heightMm: main.h1 - main.h0,
      sillMm: main.h0,
      drawn,
      clear: both.widthMm > 1 && both.heightMm > 1 ? both : null,
      cuts: c.pieces.map((p, n) => {
        const w = wallOf(p.wall);
        return { id: `${sMark.get(c.ownerId)!}${c.pieces.length > 1 ? 'abcdef'[n] : ''}`, h0: p.rect.h0, h1: p.rect.h1, toPostsMm: [Math.max(0, p.rect.from - w.posts[0]), Math.max(0, w.posts[1] - p.rect.to)], toTopMm: Math.max(0, w.c.interior.H - p.rect.h1), containerId: w.c.id, containerMark: w.c.mark, side: w.side, fromMm: p.rect.from - w.lo, toMm: p.rect.to - w.lo, wallMm: w.len, removedPct: ((p.rect.to - p.rect.from) / w.len) * 100 };
      }),
      atBottomRail: main.h0 <= 1,
      atTopRail: main.h1 >= top - 1,
      reinforcement: mine.length,
      // an approval is the engineer's, never this program's: a document on file is only “documented”
      engineering: !mine.length ? 'unresolved' : docs.length && mine.every((m) => m.sectionId) ? 'documented' : 'entered',
    };
  });
  const perWall = new Map<string, { from: number; to: number }[]>();
  for (const c of physical) for (const p of c.pieces) (perWall.get(p.wall) ?? perWall.set(p.wall, []).get(p.wall)!).push({ from: p.rect.from, to: p.rect.to });
  const steelWalls = [...perWall].map(([key, xs]): SnapWall => {
    const w = wallOf(key);
    const remaining: { from: number; to: number }[] = [];
    let at = w.lo;
    let cut = 0;
    for (const x of xs.sort((a, b) => a.from - b.from)) {
      if (x.from > at + 1) remaining.push({ from: at - w.lo, to: x.from - w.lo });
      if (x.to > at) cut += x.to - Math.max(at, x.from);
      at = Math.max(at, x.to);
    }
    if (w.lo + w.len > at + 1) remaining.push({ from: at - w.lo, to: w.len });
    return { containerId: w.c.id, containerMark: w.c.mark, side: w.side, lengthMm: w.len, cutMm: cut, removedPct: (cut / w.len) * 100, remaining };
  }).sort((a, b) => byNumber.compare(a.containerMark, b.containerMark) || a.side.localeCompare(b.side));

  /* areas */
  const courtyards: Snapshot['courtyards'] = [];
  const levels = d.levels.map((l): LevelAreas => {
    const mine = containers.filter((c) => c.levelId === l.id);
    const env = envelope(d, l.id);
    const here = rooms.filter((r) => r.levelId === l.id);
    const sp = spaces.filter((x) => x.levelId === l.id);
    const joined = (f?: (c: ContainerEntity) => Rect) => unionArea(sp.flatMap((x) => spaceFloor(d, x, undefined, f)));
    const enclosed = joined();
    const floor = joined(inside);
    const inRooms = sum(here, (r) => r.finished?.areaMm2 ?? 0);
    const stair = sum(here, (r) => (r.finished?.areaMm2 ?? 0) - r.usableMm2);
    const shells = mine.map((c) => c.rect);
    const outside = (rs: Rect[]) => unionArea([...rs, ...shells]) - unionArea(shells);
    const under = order.get(l.id)!;
    const below = containers.filter((c) => order.get(c.levelId)! < under).map((c) => c.rect);
    const at = (kind: string) => outdoor.filter((e) => e.levelId === l.id && OUTDOOR_DEFS[e.type].kind === kind).map((e) => entityRect(d, e)!);
    const roofs = containers.filter((c) => order.get(c.levelId) === under - 1).map((c) => c.rect);
    // a balcony hangs beside the floor below; what lies on that floor's roof is a terrace
    const onRoof = at('deck').flatMap((q) => roofs.flatMap((r) => clip(r, q) ?? []));
    for (const y of env.courtyards) courtyards.push({ ...y, levelId: l.id, mark: `CY${courtyards.length + 1}`, name: d.levels.length > 1 ? `Courtyard, ${l.name}` : 'Courtyard' });
    const partition = floor - inRooms;
    if (partition < -1000) issues.push({ code: 'area', severity: 'error', levelId: l.id, ids: [], text: `The rooms on ${l.name} are larger than the floor they stand on: overlapping containers are counted twice.` });
    return {
      levelId: l.id,
      name: l.name,
      nominalMm2: sum(mine, (c) => (c.nominalFt ? c.nominalFt.L * c.nominalFt.W * 92903.04 : c.exterior.L * c.exterior.W)),
      grossMm2: env.grossMm2,
      enclosedMm2: enclosed,
      finishedMm2: sum(here, (r) => r.usableMm2),
      shellMm2: env.grossMm2 - floor,
      partitionMm2: partition,
      stairVoidMm2: stair,
      thermalMm2: sum(here, (r) => (r.conditioned ? r.usableMm2 : 0)),
      habitableMm2: sum(here, (r) => floorClasses(r).habitable),
      circulationMm2: sum(here, (r) => floorClasses(r).circulation),
      storageMm2: sum(here, (r) => floorClasses(r).storage),
      mechanicalMm2: sum(here, (r) => floorClasses(r).mechanical),
      wetMm2: sum(here, (r) => floorClasses(r).wet),
      unknownMm2: sum(here, (r) => floorClasses(r).unknown),
      furnishedMm2: sum(here, (r) => r.furnishedMm2),
      freeMm2: sum(here, (r) => Math.max(0, r.usableMm2 - r.furnishedMm2)),
      courtyardMm2: sum(env.courtyards, (y) => y.areaMm2),
      deckMm2: outside(outdoor.filter((e) => e.levelId === l.id && OUTDOOR_DEFS[e.type].kind === 'deck').map((e) => outdoorFloor(d, e, shells).rect)),
      patioMm2: outside(outdoor.filter((e) => e.levelId === l.id && e.type === 'patio').map((e) => outdoorFloor(d, e, shells).rect)),
      terraceMm2: onRoof.length ? unionArea(onRoof) : 0,
      coveredMm2: outside(at('roof')),
      groundMm2: unionArea([...below, ...shells]) - unionArea(below),
    };
  });
  const total = levels.reduce<LevelAreas>((t, l) => {
    for (const k of Object.keys(t) as (keyof LevelAreas)[]) if (typeof t[k] === 'number') (t as unknown as Record<string, number>)[k]! += l[k] as number;
    return t;
  }, { levelId: '', name: 'Whole building', nominalMm2: 0, grossMm2: 0, enclosedMm2: 0, finishedMm2: 0, shellMm2: 0, partitionMm2: 0, stairVoidMm2: 0, thermalMm2: 0, habitableMm2: 0, circulationMm2: 0, storageMm2: 0, mechanicalMm2: 0, wetMm2: 0, unknownMm2: 0, furnishedMm2: 0, freeMm2: 0, courtyardMm2: 0, deckMm2: 0, patioMm2: 0, terraceMm2: 0, coveredMm2: 0, groundMm2: 0 });

  /* consistency */
  const say = printed(d);
  checkBoxes(d, containers, issues);
  for (const e of es) if (e.kind === 'join' && !cuts.some((c) => c.ownerId === e.id && c.pieces.length)) issues.push({ code: 'broken-join', severity: 'error', levelId: e.levelId, ids: [e.id, e.a, e.b], text: `${cMark.get(e.a)} and ${cMark.get(e.b)} are marked as joined but share no wall.` });
  for (const r of rooms) {
    if (r.usableMm2 > r.rawMm2 + 1) issues.push({ code: 'area', severity: 'error', levelId: r.levelId, ids: r.room.containerIds, text: `${r.name}: the finished floor is larger than the space inside the steel.`, roomKey: r.key, at: r.room.labelAt });
    if (HABITABLE.has(r.use) && r.ceilingMm < LOW_CEILING_MM) issues.push({ code: 'low-ceiling', severity: 'warning', levelId: r.levelId, ids: r.room.containerIds, text: `${r.name}: the finished ceiling is only ${say(r.ceilingMm)} above the floor with this build-up.`, roomKey: r.key, at: r.room.labelAt, measured: { what: 'Finished ceiling above the floor', mm: r.ceilingMm, requiredMm: LOW_CEILING_MM } });
    if (r.basis !== 'none' && ['bedroom', 'guest', 'living', 'great', 'office', 'multi'].includes(r.use) && r.mainMm > 0 && r.mainMm < NARROW_ROOM_MM) issues.push({ code: 'narrow', severity: 'warning', levelId: r.levelId, ids: r.room.containerIds, text: `${r.name}: only ${say(r.mainMm)} clear between finishes in the part it is used as.`, roomKey: r.key, at: r.room.labelAt, measured: { what: 'Clear width of the main part', mm: r.mainMm, requiredMm: NARROW_ROOM_MM } });
  }
  for (const [k, v] of Object.entries(total)) if (typeof v === 'number' && !Number.isFinite(v)) issues.push({ code: 'number', severity: 'error', levelId: null, ids: [], text: `The ${k} could not be measured.`, about: k });

  return { datum, finishBasis: d.insulation ? 'insulation-design' : 'assumed', containers, rooms, openings, structural, walls: steelWalls, steelCuts: sum(structural, (x) => x.cuts.length), courtyards, levels, total, marks: { containers: cMark, walls: wMark, openings: oMark, structural: sMark }, issues };
}

const lastFloors = new Map<string, FloorUse<SpaceUse>>();
function floorOfRoom(d: Design, f: Room, fs: readonly FurnitureEntity[], shared: boolean, stairs: readonly Rect[], doors: readonly Pt[]): SnapFloor {
  const items = [...fs.flatMap((x) => [{ rect: entityRect(d, x)!, use: signOf(x) }]), ...stairs.map((rect) => ({ rect, use: null }))];
  // rooms seldom change between two looks at a design: the last ones are remembered by what they are made of
  const key = JSON.stringify([shared, f.rects.map((r) => [r.minX, r.maxX, r.minY, r.maxY]), items.map(({ rect: r, use }) => [r.minX, r.maxX, r.minY, r.maxY, use])]);
  const u = lastFloors.get(key) ?? floorUse<SpaceUse>(f.rects, items, shared);
  lastFloors.delete(key);
  lastFloors.set(key, u);
  if (lastFloors.size > 200) lastFloors.delete(lastFloors.keys().next().value!);
  const entry = u.halls.find((h) => doors.some((p) => h.rects.some((r) => p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY)));
  let n = 0;
  const others = u.halls.length - (entry ? 1 : 0);
  return { ...u, halls: u.halls.map((h) => ({ ...h, name: h === entry ? 'Entry hall' : others > 1 ? `Hall ${++n}` : 'Hall' })) };
}

/** What the finished floor of a room counts as: the halls through an open room are circulation, its laundry or shelves are not habitable. */
export function floorClasses(r: Pick<SnapRoom, 'use' | 'usableMm2' | 'floor'>): Record<FloorClass, number> {
  const out: Record<FloorClass, number> = { habitable: 0, circulation: 0, storage: 0, mechanical: 0, wet: 0, unknown: 0 };
  const own = CLASS_OF(r.use);
  let left = r.usableMm2;
  const take = (c: FloorClass, mm2: number) => {
    const x = Math.min(left, mm2);
    out[c] += x;
    left -= x;
  };
  if (own === 'habitable' && r.floor) {
    for (const h of r.floor.halls) take('circulation', h.areaMm2);
    for (const z of r.floor.zones) if (CLASS_OF(z.use) !== 'habitable') take(CLASS_OF(z.use), z.areaMm2);
  }
  out[own] += left;
  return out;
}

/** Names for rooms nobody named: “Primary bedroom”, “Bathroom 2”. A person's own names are kept as they are. */
const worksIn = (fs: readonly { type: string }[]): boolean => fs.some((x) => /^desk/.test(x.type)) && !fs.some((x) => /^(sofa|sectional|tv|theater)/.test(x.type));

function nameRooms(rooms: SnapRoom[], levelName: ReadonlyMap<string, string>, floors: boolean, building: ReadonlyMap<string, number>) {
  // what a person chose from the list comes before what the furniture says
  for (const sort of Object.keys(ROOM_SORTS) as RoomSort[]) {
    const mine = rooms.filter((r) => !r.name && r.room.tag.sort === sort);
    mine.forEach((r, i) => (r.name = mine.length > 1 ? `${ROOM_SORTS[sort].label} ${i + 1}` : ROOM_SORTS[sort].label));
  }
  // a room for watching films is a living space with a name of its own
  const theater = rooms.filter((r) => !r.name && r.use === 'living' && r.furniture.some((f) => /^theater/.test(f.type)));
  theater.forEach((r, i) => (r.name = theater.length > 1 ? `Theater ${i + 1}` : 'Theater'));
  // a room with desks and no television or sofa is where people work, when they have another room to live in
  const study = rooms.filter((r) => !r.name && r.use === 'living' && worksIn(r.furniture) && rooms.some((o) => o !== r && (o.use === 'great' || o.use === 'living') && !worksIn(o.furniture)));
  study.forEach((r, i) => (r.name = study.length > 1 ? `${ROOM_SORTS.study.label} ${i + 1}` : ROOM_SORTS.study.label));
  // the only room people live in in its building, with their bed in it: a studio
  const lived = rooms.filter((r) => HABITABLE.has(r.use) || r.use === 'unassigned');
  const on = (r: SnapRoom) => building.get(r.room.containerIds[0]!);
  for (const r of lived) if (!r.name && r.use === 'great' && !lived.some((o) => o !== r && on(o) === on(r)) && roomMix(r.furniture, r.rawMm2).openBeds) r.name = 'Studio';
  // a toilet and no place to wash oneself: a half bathroom (a room with neither says too little)
  const half = rooms.filter((r) => !r.name && r.use === 'bathroom' && r.furniture.some((f) => /^toilet/i.test(f.type)) && !r.furniture.some((f) => /^(bathtub|shower|tubFreestanding)/i.test(f.type)));
  half.forEach((r, i) => (r.name = half.length > 1 ? `Half bathroom ${i + 1}` : 'Half bathroom'));
  const groups = new Map<SpaceUse, SnapRoom[]>();
  for (const r of rooms) if (!r.name) (groups.get(r.use) ?? groups.set(r.use, []).get(r.use)!).push(r);
  for (const [use, rs] of groups) {
    if (use === 'bedroom' && !rooms.some((r) => r.use === 'bedroom' && r.name)) {
      const sorted = [...rs].sort((a, b) => Number(b.furniture.some((f) => f.type === 'bedKing')) - Number(a.furniture.some((f) => f.type === 'bedKing')) || b.usableMm2 - a.usableMm2);
      sorted.forEach((r, i) => (r.name = rs.length === 1 ? 'Bedroom' : i ? `Bedroom ${i + 1}` : 'Primary bedroom'));
    } else rs.forEach((r, i) => (r.name = rs.length > 1 ? `${USE_LABELS[use]} ${i + 1}` : USE_LABELS[use]));
  }
  // the same name written on two rooms: told apart by floor, then by number
  const same = new Map<string, SnapRoom[]>();
  for (const r of rooms) (same.get(r.name) ?? same.set(r.name, []).get(r.name)!).push(r);
  for (const rs of same.values()) {
    if (rs.length < 2) continue;
    const perFloor = new Set(rs.map((r) => r.levelId)).size === rs.length && floors;
    rs.forEach((r, i) => (r.name = perFloor ? `${r.name} (${levelName.get(r.levelId)})` : `${r.name} ${i + 1}`));
  }
}

/** Overlaps, boxes that nearly touch, and strings of dimensions that do not close. */
function checkBoxes(d: Design, cs: readonly SnapContainer[], issues: GeometryIssue[]) {
  for (const l of d.levels) {
    const here = cs.filter((c) => c.levelId === l.id).sort((a, b) => a.rect.minX - b.rect.minX);
    for (let i = 0; i < here.length; i++)
      for (let j = i + 1; j < here.length && here[j]!.rect.minX <= here[i]!.rect.maxX + 60; j++) {
        const [a, b] = [here[i]!, here[j]!];
        const over = clip({ minX: a.rect.minX + 2, minY: a.rect.minY + 2, maxX: a.rect.maxX - 2, maxY: a.rect.maxY - 2 }, b.rect);
        if (over && intersectionArea(a.rect, b.rect) > 1) {
          issues.push({ code: 'overlap', severity: 'error', levelId: l.id, ids: [a.id, b.id], text: `${a.mark} and ${b.mark} overlap by ${formatArea(rectArea(clip(a.rect, b.rect)!), d.units)}.` });
          continue;
        }
        if (sharedFace(a.rect, b.rect)) continue;
        const gx = Math.max(a.rect.minX, b.rect.minX) - Math.min(a.rect.maxX, b.rect.maxX);
        const gy = Math.max(a.rect.minY, b.rect.minY) - Math.min(a.rect.maxY, b.rect.maxY);
        const gap = gx > 2 && gy < -300 ? gx : gy > 2 && gx < -300 ? gy : 0;
        if (gap > 2 && gap < 60) issues.push({ code: 'gap', severity: 'warning', levelId: l.id, ids: [a.id, b.id], text: `${a.mark} and ${b.mark} stand ${printed(d)(gap)} apart: they do not touch, so no wall is shared. Move them together, or further apart if a gap is meant.` });
      }
    for (const axis of ['x', 'y'] as const) {
      const c = containerChain(here.map((q) => q.rect), axis);
      if (c.length > 1 && Math.abs(sum(c.slice(1), (v) => v) - (Math.max(...here.map((q) => (axis === 'x' ? q.rect.maxX : q.rect.maxY))) - c[0]!)) > 1e-3 * c.length) issues.push({ code: 'chain', severity: 'error', levelId: l.id, ids: [], text: `The dimensions along ${axis === 'x' ? 'the north side' : 'the west side'} of ${l.name} do not add up to the overall size.`, about: axis });
    }
  }
}
/** start of the string, then the length of each part, from the faces of the boxes along an axis */
function containerChain(rs: readonly Rect[], axis: 'x' | 'y'): number[] {
  const at = chainStops(rs, axis);
  return at.length ? [at[0]!, ...at.slice(1).map((v, i) => v - at[i]!)] : [];
}
/** Faces of boxes along an axis, each once: where a dimension string has its ticks. Faces within 0.5 mm are one. */
export function chainStops(rs: readonly Rect[], axis: 'x' | 'y'): number[] {
  const s = rs.flatMap((r) => (axis === 'x' ? [r.minX, r.maxX] : [r.minY, r.maxY])).sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of s) if (!out.length || v - out[out.length - 1]! > 0.5) out.push(v);
  const last = s[s.length - 1];
  // the far face is the overall size: it is never merged away
  if (last !== undefined && out.length > 1) out[out.length - 1] = last;
  return out;
}
