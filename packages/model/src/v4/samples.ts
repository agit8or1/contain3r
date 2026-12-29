/**
 * Sample designs: furnished, walkable layouts to open from File → Sample designs.
 *
 * Every sample is built in code from the same small builder and room kits, so each one is a
 * valid v4 design that the editor, takeoff and 3D walkthrough treat like any user design.
 * `packages/render3d/test/samples.test.ts` checks that each validates, that no furniture
 * overlaps walls, stairs, door leaves or other furniture, and that every container and
 * every furniture item can be reached on foot from the front door (with the doors open).
 *
 * The layouts are drawings for exploring the application: joins, cantilevers, stairs and decks
 * are engineering-dependent and stay `preliminary-engineering`. Sizes come from the catalog
 * (packages/model/src/v4/catalog.ts); no products or prices are attached.
 */
import {
  FURNITURE_DEFS,
  OPENING_DEFS,
  type FurnitureType,
  type OpeningType,
  type OutdoorType,
  type WallType,
} from './catalog.js';
import { emptyDesign } from './schema.js';
import { CONTAINER_SPECS, type SpecId } from './specs.js';
import type { Finishes, SiteGroundFinish } from './finishes.js';
import type { Design, Entity, JoinRemoval, Rotation, Side, SpaceUse } from './types.js';

/** Finished lining inside the steel (render3d shell.ts LINING_MM); the clear room is inset by it. */
export const LINING_MM = 64;
/** Gap kept between furniture and walls or other furniture. */
const GAP = 10;
/**
 * Free floor beside a toilet and the gap behind it, mm: 381 (15 in) from its middle to a wall or
 * another fixture on each side, and 533 (21 in) in front where it faces a 3 ft shower. A drawing
 * choice that agrees with the plumbing rule in data/rules (P2705.1, a draft until a person checks it).
 */
export const TOILET_SIDE = 125;
export const TOILET_BACK = 2;
/** from the wall beside a toilet to what stands past it */
export const PAST_TOILET = 2 * TOILET_SIDE + 518;

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
/** A coordinate inside a room: a number is measured from the room's min side, [n] from its max side. */
export type At = number | [number];
type Dir = 'N' | 'E' | 'S' | 'W';

/**
 * Furniture whose 3D model faces along the catalog footprint's long side turned a quarter (the
 * catalog lists their long side in y). Mirrors render3d's `furnitureTurned` for the drawn models;
 * packages/render3d/test/samples.test.ts checks that the two agree.
 */
export const FRONT_TURNED: ReadonlySet<FurnitureType> = new Set<FurnitureType>([
  'closet',
  'dresser',
  'diningTable4',
  'diningTable6',
  'bathtub',
  'vanity',
  'desk',
]);
/** The size of an item as seen from its front: across it, and from front to back. */
export function frontSize(type: FurnitureType): { acrossMm: number; deepMm: number } {
  const d = FURNITURE_DEFS[type];
  return FRONT_TURNED.has(type) ? { acrossMm: d.depthMm, deepMm: d.widthMm } : { acrossMm: d.widthMm, deepMm: d.depthMm };
}
/** Within this distance of a wall on its front axis, an item faces away from that wall. */
const FACE_AWAY_MM = 600;

/** The plan direction an item's front faces (render3d furnitureModelParts): rot 0 → −y, 90 → +x, … */
export function furnitureFront(type: FurnitureType, rot: Rotation): { x: number; y: number } {
  const r = (rot + (FRONT_TURNED.has(type) ? 90 : 0)) % 360;
  return r === 0 ? { x: 0, y: -1 } : r === 90 ? { x: 1, y: 0 } : r === 180 ? { x: 0, y: 1 } : { x: -1, y: 0 };
}

/** from the end of a wall across a container to the finished face of the steel wall, mm */
const POCKET_END = 110;

/** Builds a design from containers placed at rotation 0 (length along x). */
export class SampleBuilder {
  readonly d: Design;
  private n = 0;
  private readonly boxes = new Map<string, { level: string; spec: SpecId; cx: number; cy: number; rot: 0 | 90 }>();

  constructor(name: string, levelNames: readonly string[] = ['Ground'], now = new Date()) {
    this.d = emptyDesign(name, now);
    this.d.levels = levelNames.map((nm, i) => ({ id: i === 0 ? 'ground' : `level-${i + 1}`, name: nm }));
  }

  lvl(i: number): string {
    return this.d.levels[i]!.id;
  }
  add(e: Entity): string {
    if (this.d.entities[e.id]) throw new Error(`duplicate id ${e.id}`);
    this.d.entities[e.id] = e;
    return e.id;
  }
  next(p: string) {
    return `${p}-${++this.n}`;
  }

  box(id: string, level: number, spec: SpecId, cx: number, cy: number, label?: string, rot: 0 | 90 = 0): string {
    this.boxes.set(id, { level: this.lvl(level), spec, cx, cy, rot });
    return this.add({
      id,
      levelId: this.lvl(level),
      kind: 'container',
      spec,
      cx,
      cy,
      rot,
      ...(label ? { label } : {}),
    });
  }
  /** A container turned 90° (length along y). Openings still name WORLD faces (see `opening`). */
  boxNS(id: string, level: number, spec: SpecId, cx: number, cy: number, label?: string): string {
    return this.box(id, level, spec, cx, cy, label, 90);
  }
  /** `removal`: a doorway through both walls instead of the whole shared wall */
  join(a: string, b: string, removal?: JoinRemoval): string {
    return this.add({
      id: `join-${a}-${b}`,
      levelId: this.boxes.get(a)!.level,
      kind: 'join',
      a,
      b,
      status: 'preliminary-engineering',
      ...(removal ? { removal } : {}),
    });
  }
  /** Leave the steel between two joined containers standing from a cross wall to their `end`: rooms on both sides need a wall there anyway. */
  keepSteel(a: string, b: string, end: 'W' | 'E', x: number) {
    const j = this.d.entities[`join-${a}-${b}`];
    if (j?.kind !== 'join') return;
    const r = this.ext(b);
    const at = end === 'W' ? -x : x;
    const now = j.removal ?? { offsetMm: 0, widthMm: r.maxX - r.minX, sillMm: 0, headMm: CONTAINER_SPECS[this.boxes.get(b)!.spec].interior.heightMm };
    const [from, to] = [r.minX + now.offsetMm, r.minX + now.offsetMm + now.widthMm];
    const [lo, hi] = end === 'W' ? [Math.max(from, at), to] : [from, Math.min(to, at)];
    this.d.entities[j.id] = { ...j, removal: { ...now, offsetMm: Math.round(lo - r.minX), widthMm: Math.round(hi - lo) } };
  }
  levelOf(box: string): string {
    return this.boxes.get(box)!.level;
  }
  ext(box: string): Rect {
    const b = this.boxes.get(box)!;
    const s = CONTAINER_SPECS[b.spec].external;
    const [hx, hy] = b.rot === 90 ? [s.widthMm / 2, s.lengthMm / 2] : [s.lengthMm / 2, s.widthMm / 2];
    return { minX: b.cx - hx, maxX: b.cx + hx, minY: b.cy - hy, maxY: b.cy + hy };
  }
  /** The clear room inside the lining. */
  room(box: string): Rect {
    const b = this.boxes.get(box)!;
    const s = CONTAINER_SPECS[b.spec].interior;
    const hl = s.lengthMm / 2 - LINING_MM;
    const hw = s.widthMm / 2 - LINING_MM;
    const [hx, hy] = b.rot === 90 ? [hw, hl] : [hl, hw];
    return { minX: b.cx - hx, maxX: b.cx + hx, minY: b.cy - hy, maxY: b.cy + hy };
  }

  /**
   * An opening on a container's WORLD face `side` (N = min y, E = max x, S = max y, W = min x),
   * centred at the world coordinate `at` along that face. On a box turned 90° the face is stored
   * as the container's own side (its N side faces east, E south, S west, W north); the offset
   * runs the same way along the face either way.
   */
  opening(box: string, side: Side, at: number, type: OpeningType = 'door', widthMm?: number): string {
    const r = this.ext(box);
    const offsetMm = side === 'N' ? at - r.minX : side === 'E' ? at - r.minY : side === 'S' ? r.maxX - at : r.maxY - at;
    if (this.boxes.get(box)!.rot === 90) side = ({ E: 'N', S: 'E', W: 'S', N: 'W' } as const)[side];
    const def = OPENING_DEFS[type];
    return this.add({
      id: this.next(def.kind),
      levelId: this.levelOf(box),
      kind: 'opening',
      type,
      hostId: box,
      side,
      offsetMm,
      widthMm: widthMm ?? def.widthMm,
      heightMm: def.heightMm,
      sillMm: def.sillMm,
    });
  }
  wall(level: string, x1: number, y1: number, x2: number, y2: number, type: WallType = 'interior'): string {
    return this.add({
      id: this.next('wall'),
      levelId: level,
      kind: 'wall',
      type,
      x1,
      y1,
      x2,
      y2,
      thicknessMm: type === 'interior' ? 102 : 52,
    });
  }
  /** A door in a wall; `side` 'N' swings to the left of x1→x2 on screen (+y down), 'S' to the right. */
  wallDoor(wall: string, offsetMm: number, side: 'N' | 'S', widthMm = 864, type: OpeningType = 'door'): string {
    const w = this.d.entities[wall]!;
    const def = OPENING_DEFS[type];
    // a pocket door needs its own width of wall beside it, clear of the steel and its lining. It slides
    // towards the wall's start, or its end where only that has room; where neither has, it gets the
    // catalog's width and moves over
    let hinge: 'end' | undefined;
    if (type === 'pocketDoor' && w.kind === 'wall') {
      const long = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const need = () => widthMm * 1.5 + POCKET_END;
      if (offsetMm < need() && offsetMm > long - need()) widthMm = Math.min(widthMm, Math.round(OPENING_DEFS.pocketDoor.widthMm));
      if (offsetMm < need()) {
        if (offsetMm <= long - need()) hinge = 'end';
        else offsetMm = Math.round(need());
      }
    }
    return this.add({
      id: this.next('door'),
      levelId: w.levelId,
      kind: 'opening',
      type,
      hostId: wall,
      side,
      offsetMm,
      widthMm,
      heightMm: def.heightMm,
      sillMm: def.sillMm,
      ...(hinge ? { door: { hinge } } : {}),
    });
  }

  /** Plan size of a furniture item at a rotation. */
  static furnSize(type: FurnitureType, rot: Rotation): { x: number; y: number } {
    const f = FURNITURE_DEFS[type];
    return rot === 90 || rot === 270 ? { x: f.depthMm, y: f.widthMm } : { x: f.widthMm, y: f.depthMm };
  }
  /**
   * Furniture in a container's room, its corner `ax`, `ay` from the room's sides (see At).
   * The footprint is fixed by `rot`; unless `exactRot`, the item is turned half round when that
   * makes its front face away from the nearer wall on its front axis (within 600 mm), and dining
   * chairs face the nearest dining table.
   */
  furn(box: string, type: FurnitureType, rot: Rotation, ax: At, ay: At, exactRot = false): string {
    const r = this.room(box);
    const s = SampleBuilder.furnSize(type, rot);
    const x0 = typeof ax === 'number' ? r.minX + ax : r.maxX - ax[0] - s.x;
    const y0 = typeof ay === 'number' ? r.minY + ay : r.maxY - ay[0] - s.y;
    const cx = Math.round(x0 + s.x / 2);
    const cy = Math.round(y0 + s.y / 2);
    let turn = false;
    if (!exactRot) {
      const f = furnitureFront(type, rot);
      if (type === 'diningChair') {
        const t = this.nearestTable(this.levelOf(box), cx, cy);
        if (t) turn = f.x * (t.cx - cx) + f.y * (t.cy - cy) < 0;
      } else {
        // distance to the wall in front of the item and to the wall behind it
        const ahead = f.x > 0 ? r.maxX - (x0 + s.x) : f.x < 0 ? x0 - r.minX : f.y > 0 ? r.maxY - (y0 + s.y) : y0 - r.minY;
        const behind = f.x > 0 ? x0 - r.minX : f.x < 0 ? r.maxX - (x0 + s.x) : f.y > 0 ? y0 - r.minY : r.maxY - (y0 + s.y);
        turn = ahead < behind && ahead <= FACE_AWAY_MM;
      }
    }
    return this.add({
      id: this.next(type),
      levelId: this.levelOf(box),
      kind: 'furniture',
      type,
      cx,
      cy,
      rot: turn ? (((rot + 180) % 360) as Rotation) : rot,
    });
  }
  private nearestTable(level: string, x: number, y: number) {
    let best: { cx: number; cy: number } | null = null;
    let bd = Infinity;
    for (const e of Object.values(this.d.entities)) {
      if (e.kind !== 'furniture' || e.levelId !== level || (e.type !== 'diningTable4' && e.type !== 'diningTable6')) continue;
      const dd = Math.hypot(e.cx - x, e.cy - y);
      if (dd < bd) [best, bd] = [e, dd];
    }
    return best;
  }
  outdoor(level: string, type: OutdoorType, r: Rect): string {
    return this.add({
      id: this.next(type),
      levelId: level,
      kind: 'outdoor',
      type,
      cx: (r.minX + r.maxX) / 2,
      cy: (r.minY + r.maxY) / 2,
      rot: 0,
      widthMm: r.maxX - r.minX,
      depthMm: r.maxY - r.minY,
    });
  }
  /** A straight flight occupying `r`, rising towards `up`, one floor-to-floor height. */
  stair(level: string, interior: boolean, r: Rect, up: Dir, risers = 16): string {
    const rot: Rotation = up === 'S' ? 0 : up === 'E' ? 90 : up === 'N' ? 180 : 270;
    const along = rot === 0 || rot === 180;
    const sx = r.maxX - r.minX;
    const sy = r.maxY - r.minY;
    return this.add({
      id: this.next('stair'),
      levelId: level,
      kind: 'outdoor',
      type: interior ? 'stairsInterior' : 'stairs',
      cx: (r.minX + r.maxX) / 2,
      cy: (r.minY + r.maxY) / 2,
      rot,
      widthMm: along ? sx : sy,
      depthMm: along ? sy : sx,
      risers,
    });
  }
  tag(boxes: readonly string[], use: SpaceUse, name: string) {
    this.d.spaces[[...boxes].sort().join('+')] = { use, name };
  }
  /** Surface finishes of containers, walls, decks or stairs (drawing choices: no product, no quantity). */
  finish(ids: readonly string[], f: Finishes) {
    for (const id of ids) {
      const e = this.d.entities[id];
      if (e && (e.kind === 'container' || e.kind === 'wall' || e.kind === 'outdoor')) e.finishes = { ...f };
    }
  }
  /** The same finishes on every container placed so far that has none yet. */
  finishAll(f: Finishes) {
    for (const e of Object.values(this.d.entities)) if (e.kind === 'container' && !e.finishes) e.finishes = { ...f };
  }
  ground(g: SiteGroundFinish) {
    this.d.site = { ground: g };
  }

  // ---- room kits ----------------------------------------------------------------------------

  /**
   * A wall across a container at x = wallX with a 34" door at the container's centre line, the
   * room on the `into` side. `close` adds a wall along that long side of the container (towards
   * a joined neighbour) from the cross wall to the container's end. Returns the room's length.
   */
  partition(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S', doorAt = 0.5, doorType: OpeningType = 'door', width = 864): number {
    const e = this.ext(box);
    const lv = this.levelOf(box);
    const w = this.wall(lv, wallX, e.minY, wallX, e.maxY);
    this.wallDoor(w, (e.maxY - e.minY) * doorAt, into === 'E' ? 'N' : 'S', width, doorType);
    if (close) {
      const y = close === 'N' ? e.minY : e.maxY;
      this.wall(lv, wallX, y, into === 'E' ? e.maxX : e.minX, y);
    }
    const r = this.room(box);
    return into === 'E' ? r.maxX - wallX - 51 : wallX - 51 - r.minX;
  }

  /**
   * Bathroom at one end of a container: toilet, shower and a vanity, a small one where the room is
   * short; `door` 'pocketDoor' (always in the shortest rooms) frees the floor a swing would take.
   */
  bathroom(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S', door: OpeningType = 'door') {
    const room = this.room(box);
    const clear = into === 'E' ? room.maxX - wallX - 51 : wallX - 51 - room.minX;
    const pocket = door === 'pocketDoor' || clear < 864 + PAST_TOILET + 610 + GAP;
    const len = this.partition(box, wallX, into, close, 0.5, pocket ? 'pocketDoor' : door);
    const far = (n: number): At => (into === 'E' ? [n] : n);
    this.furn(box, 'toilet', 0, far(TOILET_SIDE), TOILET_BACK);
    this.furn(box, 'shower', 0, far(GAP), [GAP]);
    if (len >= PAST_TOILET + 1219 + (pocket ? GAP : 851)) this.furn(box, 'vanity', 90, far(PAST_TOILET), GAP);
    else this.furn(box, 'vanitySmall', 180, far(PAST_TOILET), GAP);
  }

  /** Bedroom at one end of a container: bed against the end wall, nightstand, closet when it fits. */
  bedroom(box: string, wallX: number, into: 'E' | 'W', bed: FurnitureType = 'bedQueen', close?: 'N' | 'S') {
    const len = this.partition(box, wallX, into, close);
    const far = (n: number): At => (into === 'E' ? [n] : n);
    const b = SampleBuilder.furnSize(bed, 90);
    this.furn(box, bed, 90, far(GAP), GAP);
    if (b.y + 518 + 3 * GAP <= this.room(box).maxY - this.room(box).minY)
      this.furn(box, 'nightstand', 0, far(GAP), [GAP]);
    // beside a twin bed there is floor for the closet on the other wall where a person can still pass
    // between them; in a narrower room, or past a wider bed, it stands at the bed's foot
    const passage = this.room(box).maxY - this.room(box).minY - b.y - 610 - 2 * GAP;
    if (bed === 'bedTwin' && passage >= 650) this.furn(box, 'closet', 90, far(2 * GAP + 518 + 100), [GAP]);
    else if (len >= 851 + b.x + 2 * GAP + 610) this.furn(box, 'closet', 0, far(2 * GAP + b.x), GAP);
  }

  /** A kitchen run along the N or S wall from `ax`: fridge, counter, range, sink, dishwasher. */
  kitchen(
    box: string,
    ax: number,
    wall: 'N' | 'S',
    items: readonly FurnitureType[] = ['fridge', 'counter', 'stove', 'sink', 'dishwasher'],
  ): number {
    let x = ax;
    for (const t of items) {
      this.furn(box, t, 0, x, wall === 'N' ? GAP : [GAP]);
      x += SampleBuilder.furnSize(t, 0).x + GAP;
    }
    return x;
  }

  /** Sofa against the wall, a coffee table in front of it when there is room, an armchair beside it. */
  living(box: string, ax: number, wall: 'N' | 'S', table = true) {
    const ay = (n: number): At => (wall === 'N' ? n : [n]);
    this.furn(box, 'sofa', 0, ax, ay(GAP));
    if (table) this.furn(box, 'coffeeTable', 0, ax + 457, ay(GAP + 914 + 300));
    this.furn(box, 'armchair', 0, ax + 2134 + 300, ay(GAP));
  }

  /**
   * A full bathroom at one end of a container (needs about 2.1 m of length): a bathtub across the
   * end wall, a vanity on the N wall facing a toilet on the S wall, a pocket door by default so the
   * floor by the door stays clear.
   */
  fullBath(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S', door: OpeningType = 'pocketDoor') {
    this.partition(box, wallX, into, close, 0.5, door);
    const far = (n: number): At => (into === 'E' ? [n] : n);
    this.furn(box, 'bathtub', 0, far(GAP), GAP);
    this.furn(box, 'vanity', 90, far(2 * GAP + 762), GAP);
    this.furn(box, 'toilet', 0, far(2 * GAP + 762 + 250), [GAP]);
  }

  /**
   * A spa bathroom at one end of a container (needs about 4 m of length): a bathtub across the end
   * wall beside a separate shower, two vanities on the N wall facing a toilet, a pocket door.
   */
  spaBath(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S') {
    this.partition(box, wallX, into, close, 0.5, 'pocketDoor');
    const far = (n: number): At => (into === 'E' ? [n] : n);
    this.furn(box, 'bathtub', 90, far(GAP), GAP);
    this.furn(box, 'shower', 0, far(GAP), [GAP]);
    this.furn(box, 'vanity', 90, far(2 * GAP + 1524), GAP);
    this.furn(box, 'vanity', 90, far(3 * GAP + 1524 + 1219), GAP);
    this.furn(box, 'toilet', 0, far(2 * GAP + 914 + 400), [GAP]);
  }

  /** A study at one end of a container: filing cabinet and desk against the end wall, chair, bookshelf on the N wall. */
  study(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S') {
    this.partition(box, wallX, into, close);
    const far = (n: number): At => (into === 'E' ? [n] : n);
    this.furn(box, 'filingCab', 0, far(GAP), GAP);
    this.furn(box, 'desk', 0, far(GAP), 640);
    this.furn(box, 'officeChair', 0, far(GAP + 762 + 150), 1100);
    this.furn(box, 'bookshelf', 0, far(GAP + 762 + 150 + 610 + 100), GAP);
  }

  /** A laundry and mechanical room at one end of a container: washer, dryer and water heater on the end wall. */
  laundryRoom(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S') {
    this.partition(box, wallX, into, close);
    const far = (n: number): At => (into === 'E' ? [n] : n);
    this.furn(box, 'washer', 90, far(GAP), GAP);
    this.furn(box, 'dryer', 90, far(GAP), GAP + 701 + GAP);
    this.furn(box, 'waterHeater', 0, far(GAP), [GAP]);
  }

  /**
   * A living room at the `end` of a container: a TV stand on the end wall, a loveseat facing it
   * across a coffee table, against the N wall so a walkway stays open along the S side.
   */
  livingEnd(box: string, end: 'E' | 'W') {
    const at = (n: number): At => (end === 'E' ? [n] : n);
    this.furn(box, 'tvStand', 90, at(GAP), GAP);
    this.furn(box, 'coffeeTable', 90, at(GAP + 457 + 900), GAP + 150);
    this.furn(box, 'loveseat', end === 'E' ? 90 : 270, at(GAP + 457 + 900 + 610 + 450), GAP, true);
  }

  /** The same at the east end with the end wall left free for a door: the TV on the N wall, the loveseat facing it. */
  livingBesideDoor(box: string) {
    this.furn(box, 'tvStand', 0, [700], GAP);
    this.furn(box, 'loveseat', 180, [700], [GAP]);
  }

  /** A wall along a container's long side `side`, from x1 to x2 (closes rooms towards a joined neighbour). */
  sideWall(box: string, side: 'N' | 'S', x1: number, x2: number): string {
    const e = this.ext(box);
    const y = side === 'N' ? e.minY : e.maxY;
    return this.wall(this.levelOf(box), x1, y, x2, y);
  }

  /** Dining table for four with its long side along y, two chairs at each long side. */
  diningEnd(box: string, ax: number, ay: number) {
    this.furn(box, 'diningTable4', 0, ax, ay);
    for (const dy of [150, 150 + 457 + 300]) {
      this.furn(box, 'diningChair', 90, ax - 457 - GAP, ay + dy);
      this.furn(box, 'diningChair', 90, ax + 1067 + GAP, ay + dy);
    }
  }

  /** Dining table for four (long side along x) with a chair on each long side. */
  dining(box: string, ax: number, ay: number) {
    this.furn(box, 'diningTable4', 90, ax, ay);
    for (const dx of [150, 150 + 457 + 300]) {
      this.furn(box, 'diningChair', 0, ax + dx, ay - 457 - GAP);
      this.furn(box, 'diningChair', 0, ax + dx, ay + 1067 + GAP);
    }
  }
}

// ---- the samples ----------------------------------------------------------------------------

/** The furnished demonstration home of the 3D walkthrough directive (§13). */
function demonstrationHome(): Design {
  const b = new SampleBuilder('Demonstration home', ['Ground', 'Upper']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  // ground: kitchen and dining (a) joined to living (b); a separate office box (d)
  b.box('a', 0, '40hc', 0, 0, 'Kitchen and dining');
  b.box('b', 0, '40hc', 0, 2438, 'Living');
  b.join('a', 'b');
  b.box('d', 0, '20hc', 12500, 0, 'Office');
  b.opening('a', 'N', 600, 'door'); // front door
  b.opening('a', 'N', -3800, 'window');
  b.opening('a', 'N', 5000, 'window');
  b.opening('b', 'S', 2500, 'slidingDoor');
  b.opening('b', 'S', -5000, 'largeWindow');
  b.opening('b', 'W', 2438, 'window');
  b.kitchen('a', GAP, 'N');
  b.furn('a', 'island', 0, 1800, 1839); // 3 ft 6 in from the stove, over the joint
  b.dining('a', 7020, 579);
  b.bathroom('a', 3500, 'E', 'S');
  // living: interior stair along the south wall rising west to the upper floor
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.furn('b', 'sofa', 0, 9580, [GAP]);
  b.furn('b', 'coffeeTable', 0, 10040, 650);
  b.furn('b', 'tvStand', 0, 9890, GAP + 50);
  b.furn('b', 'armchair', 0, 8300, 680);
  // office
  b.opening('d', 'N', 11300, 'door');
  b.opening('d', 'S', 11000, 'window');
  b.opening('d', 'E', 0, 'window');
  b.furn('d', 'desk', 0, [GAP], 300);
  b.furn('d', 'officeChair', 0, [900], 750);
  b.furn('d', 'bookshelf', 0, 2500, [GAP]);
  b.furn('d', 'filingCab', 0, GAP, [GAP]);
  // porch, roof deck over it, outdoor stair up to the roof deck
  b.outdoor(g, 'deck', { minX: -4000, maxX: 4000, minY: 3657, maxY: 6095 });
  b.outdoor(u, 'deck', { minX: -4000, maxX: 4000, minY: 3657, maxY: 6095 });
  b.stair(g, false, { minX: 4000, maxX: 8000, minY: 5195, maxY: 6095 }, 'W');
  // site (drawn only, never a quantity): a walk to the front door between post lights and
  // planting, a driveway by the office, trees, a hedge, a front picket fence and a back fence
  b.outdoor(g, 'walkway', { minX: 67, maxX: 1133, minY: -9000, maxY: -1250 });
  b.outdoor(g, 'postLight', { minX: -450, maxX: -145, minY: -6200, maxY: -5895 });
  b.outdoor(g, 'postLight', { minX: 1345, maxX: 1650, minY: -6200, maxY: -5895 });
  b.outdoor(g, 'gardenBed', { minX: -5800, maxX: -2752, minY: -2600, maxY: -1380 });
  b.outdoor(g, 'gardenBed', { minX: 2000, maxX: 5048, minY: -2600, maxY: -1380 });
  b.outdoor(g, 'shrub', { minX: -1900, maxX: -681, minY: -2700, maxY: -1481 });
  b.outdoor(g, 'shrub', { minX: 1881, maxX: 3100, minY: -4400, maxY: -3181 });
  b.outdoor(g, 'driveway', { minX: 10800, maxX: 14458, minY: -12000, maxY: -2000 });
  b.outdoor(g, 'treeShade', { minX: -11500, maxX: -5404, minY: -9500, maxY: -3404 });
  b.outdoor(g, 'treePalm', { minX: 5500, maxX: 9158, minY: -8000, maxY: -4342 });
  b.outdoor(g, 'treeConifer', { minX: 16500, maxX: 19548, minY: 3000, maxY: 6048 });
  b.outdoor(g, 'treeConifer', { minX: -12500, maxX: -9452, minY: 4000, maxY: 7048 });
  b.outdoor(g, 'hedge', { minX: -9000, maxX: -5342, minY: 6800, maxY: 7562 });
  b.outdoor(g, 'fencePicket', { minX: -12000, maxX: -500, minY: -12076, maxY: -11924 });
  b.outdoor(g, 'fencePicket', { minX: 1700, maxX: 10200, minY: -12076, maxY: -11924 });
  b.outdoor(g, 'fencePrivacy', { minX: -14000, maxX: 20000, minY: 9924, maxY: 10076 });
  // upper: two bedrooms (e) and a bathroom off the landing and hall (f)
  b.box('e', 1, '40hc', 0, 0, 'Bedrooms');
  b.box('f', 1, '40hc', 0, 2438, 'Hall and bath');
  b.join('e', 'f');
  const hall = b.wall(u, -6096, 1219, 6096, 1219);
  b.wallDoor(hall, 3096, 'N');
  b.wallDoor(hall, 7596, 'N');
  b.wall(u, 0, -1219, 0, 1219, 'partition');
  b.opening('e', 'N', -4500, 'window');
  b.opening('e', 'N', 3500, 'window');
  b.opening('f', 'S', 1500, 'slidingDoor');
  b.furn('e', 'bedQueen', 0, 200, GAP);
  b.furn('e', 'nightstand', 0, 200 + 1524 + GAP, GAP);
  b.furn('e', 'dresser', 90, 3600, GAP);
  b.furn('e', 'closet', 0, 5250, GAP);
  b.furn('e', 'bedTwin', 0, [GAP], GAP);
  b.furn('e', 'desk', 90, 6100, GAP);
  b.furn('e', 'officeChair', 0, 6500, 800);
  const bath = b.wall(u, 3000, 1219, 3000, 3657);
  b.wallDoor(bath, 1081, 'N');
  // the hall: a chair and books at its west end, clear of the stair
  b.furn('f', 'armchair', 90, GAP, 200);
  b.furn('f', 'bookshelf', 0, 4500, GAP);
  b.furn('f', 'bathtub', 90, [GAP], [GAP]);
  b.furn('f', 'toilet', 0, [TOILET_SIDE], TOILET_BACK);
  b.furn('f', 'vanity', 90, [PAST_TOILET], GAP);
  b.tag(['a', 'b'], 'living', 'Kitchen, dining and living');
  b.tag(['d'], 'office', 'Office');
  b.tag(['e', 'f'], 'bedroom', 'Bedrooms and bath');
  return b.d;
}

function gardenStudio(): Design {
  const b = new SampleBuilder('Garden studio (20′ high cube)');
  b.box('s', 0, '20hc', 0, 0, 'Studio');
  b.opening('s', 'S', 600, 'door');
  b.opening('s', 'N', 750, 'window');
  b.opening('s', 'S', -600, 'window');
  // the bed across the west end, the kitchenette beyond its foot with the sink under the window
  b.furn('s', 'bedQueen', 0, GAP, GAP);
  b.kitchen('s', 1560, 'N', ['fridge', 'stove', 'sink']);
  b.bathroom('s', 1300, 'E');
  b.tag(['s'], 'living', 'Studio');
  return b.d;
}

function oneBedroom(): Design {
  const b = new SampleBuilder('One-bedroom home (one 40′ high cube)');
  b.box('a', 0, '40hc', 0, 0, 'Home');
  b.opening('a', 'S', 1500, 'door');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'N', 4800, 'window');
  b.opening('a', 'S', -1000, 'window');
  b.bedroom('a', -2400, 'W');
  b.kitchen('a', 3700, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('a', 'sofa', 0, 4220, [GAP]);
  b.bathroom('a', 3100, 'E');
  b.tag(['a'], 'living', 'Home');
  return b.d;
}

function twoBedroom(): Design {
  const b = new SampleBuilder('Two-bedroom home (two joined 40′ high cubes)');
  b.box('a', 0, '40hc', 0, 0, 'Kitchen and bath');
  b.box('b', 0, '40hc', 0, 2438, 'Bedrooms and living');
  b.join('a', 'b');
  b.opening('a', 'N', 2700, 'door');
  b.opening('a', 'N', -3000, 'window');
  b.opening('b', 'S', 1450, 'slidingDoor');
  b.opening('b', 'S', -4500, 'window');
  b.opening('b', 'S', 4500, 'window');
  b.kitchen('a', GAP, 'N');
  b.dining('a', 6100, 579);
  b.bathroom('a', 3600, 'E', 'S');
  b.bedroom('b', -2400, 'W', 'bedQueen', 'N');
  b.bedroom('b', 2400, 'E', 'bedTwin', 'N');
  // the sofa backs onto the kitchen and faces the TV on the south wall
  b.furn('b', 'sofa', 0, 4300, GAP);
  b.furn('b', 'tvStand', 0, 4600, [GAP]);
  b.tag(['a', 'b'], 'living', 'Home');
  return b.d;
}

function threeBedroom(): Design {
  const b = new SampleBuilder('Three-bedroom family home (three joined 40′ high cubes)');
  b.box('a', 0, '40hc', 0, 0, 'Main bedroom and kitchen');
  b.box('b', 0, '40hc', 0, 2438, 'Living and dining');
  b.box('c', 0, '40hc', 0, 4876, 'Bedrooms and laundry');
  b.join('a', 'b');
  b.join('b', 'c');
  b.opening('c', 'S', -1000, 'door');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'N', 1000, 'window');
  b.opening('c', 'S', -4300, 'window');
  b.opening('c', 'S', 4300, 'window');
  b.opening('b', 'E', 2438, 'doubleDoor');
  b.bedroom('a', -2400, 'W', 'bedKing', 'S');
  b.bathroom('a', 3600, 'E', 'S');
  b.kitchen('a', 3700, 'N');
  b.dining('b', 7000, 579);
  b.furn('b', 'sofa', 0, 4200, GAP);
  b.furn('b', 'tvStand', 0, 4500, [GAP]);
  b.furn('b', 'desk', 0, GAP, 350);
  b.furn('b', 'officeChair', 0, 900, 800);
  b.bedroom('c', -2400, 'W', 'bedTwin', 'N');
  b.bedroom('c', 2400, 'E', 'bedTwin', 'N');
  b.furn('c', 'washer', 0, 6800, [GAP]);
  b.furn('c', 'dryer', 0, 6800 + 701 + GAP, [GAP]);
  b.tag(['a', 'b', 'c'], 'living', 'Home');
  return b.d;
}

function townhouse(): Design {
  const b = new SampleBuilder('Stacked townhouse (two 40′ high cubes)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  b.box('a', 0, '40hc', 0, 0, 'Living');
  b.box('b', 1, '40hc', 0, 0, 'Bedrooms');
  // hinged on the side away from the stairs: the open leaf leaves the way to them free
  const front = b.opening('a', 'N', 1650, 'door');
  const leaf = b.d.entities[front]!;
  if (leaf.kind === 'opening') leaf.door = { ...leaf.door, hinge: 'end' };
  b.opening('a', 'N', 3000, 'window');
  b.opening('a', 'S', 2200, 'window');
  b.opening('b', 'N', -4500, 'window');
  b.opening('b', 'N', 4500, 'window');
  b.stair(g, true, { minX: -3700, maxX: 300, minY: -1102, maxY: -202 }, 'W');
  b.kitchen('a', 6100, 'S', ['fridge', 'stove', 'sink', 'dishwasher']);
  b.furn('a', 'sofa', 90, GAP, GAP);
  b.furn('a', 'coffeeTable', 90, 1240, [300]);
  b.bathroom('a', 3600, 'E');
  // at the end wall: beside the stairs only the way past them is left
  b.furn('b', 'desk', 0, GAP, [GAP]);
  b.furn('b', 'officeChair', 270, GAP + 762 + 60, [GAP + 457]);
  b.furn('b', 'bookshelf', 180, 6000, [GAP]);
  b.furn('b', 'armchair', 180, 6470, GAP);
  b.bedroom('b', 1500, 'E', 'bedQueen');
  b.tag(['a'], 'living', 'Living');
  b.tag(['b'], 'bedroom', 'Bedrooms');
  return b.d;
}

function courtyard(): Design {
  const b = new SampleBuilder('Twin pavilions around a courtyard deck');
  const g = b.lvl(0);
  b.box('a', 0, '40hc', 0, -3000, 'Living pavilion');
  b.box('b', 0, '40hc', 0, 3000, 'Sleeping pavilion');
  b.outdoor(g, 'deck', { minX: -6096, maxX: 6096, minY: -1781, maxY: 1781 });
  b.opening('a', 'N', 0, 'door');
  b.opening('a', 'S', 0, 'slidingDoor');
  b.opening('b', 'N', 0, 'slidingDoor');
  b.opening('a', 'N', -4000, 'window');
  b.opening('b', 'S', -4000, 'window');
  b.opening('b', 'S', 4000, 'window');
  b.kitchen('a', GAP, 'N', ['fridge', 'counter', 'stove', 'sink']);
  // living and a table for four east of the doors
  b.furn('a', 'sofa', 0, 7000, [GAP]);
  b.furn('a', 'tvStand', 0, 7300, GAP);
  b.diningEnd('a', 10340, GAP);
  b.bedroom('b', -2400, 'W', 'bedQueen');
  b.bathroom('b', 3600, 'E');
  b.furn('b', 'desk', 90, 4300, [GAP]);
  b.furn('b', 'officeChair', 0, 4750, [GAP + 762 + 60]);
  b.furn('b', 'armchair', 0, 7000, [GAP]);
  b.furn('b', 'bookshelf', 0, 8100, [GAP]);
  b.tag(['a'], 'living', 'Living pavilion');
  b.tag(['b'], 'bedroom', 'Sleeping pavilion');
  return b.d;
}

function officeAndGuest(): Design {
  const b = new SampleBuilder('Home office and guest suite (two 20′ boxes)');
  const g = b.lvl(0);
  b.box('o', 0, '20hc', -4500, 0, 'Office');
  b.box('s', 0, '20hc', 4500, 0, 'Guest suite');
  b.outdoor(g, 'deck', { minX: -1471, maxX: 1471, minY: -1219, maxY: 2400 });
  b.opening('o', 'E', 0, 'door');
  b.opening('s', 'W', 0, 'door');
  b.opening('o', 'N', -4500, 'largeWindow');
  b.opening('s', 'S', 4000, 'window');
  b.furn('o', 'desk', 0, GAP, 300);
  b.furn('o', 'officeChair', 0, 900, 750);
  b.furn('o', 'bookshelf', 0, 2000, [GAP]);
  b.furn('o', 'filingCab', 0, 3400, [GAP]);
  b.furn('s', 'bedQueen', 90, 1000, [GAP]);
  b.bathroom('s', 5800, 'E');
  b.tag(['o'], 'office', 'Office');
  b.tag(['s'], 'bedroom', 'Guest suite');
  return b.d;
}

function cantilever(): Design {
  const b = new SampleBuilder('Cantilevered two-storey (engineering-dependent)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  b.box('a', 0, '40hc', 0, 0, 'Living');
  b.box('b', 1, '40hc', 3000, 0, 'Bedroom (cantilevered 3 m)');
  b.opening('a', 'S', -550, 'door');
  b.opening('a', 'N', -3500, 'window');
  b.opening('a', 'S', -4000, 'largeWindow');
  b.kitchen('a', GAP, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('a', 'sofa', 0, 2720, [GAP]);
  b.diningEnd('a', 7300, GAP);
  b.bathroom('a', 3600, 'E');
  // outdoor stair along the north face to a landing at the upper door
  b.stair(g, false, { minX: 900, maxX: 4900, minY: -2119, maxY: -1219 }, 'E');
  b.outdoor(u, 'deck', { minX: 4900, maxX: 6500, minY: -2419, maxY: -1219 });
  b.opening('b', 'N', 5700, 'door');
  b.opening('b', 'S', 2000, 'picWindow');
  // the bedroom and its own shower room either side of a small hall
  b.bedroom('b', 4700, 'W', 'bedQueen');
  b.bathroom('b', 6600, 'E');
  b.furn('b', 'desk', 90, 4400, [GAP]);
  b.furn('b', 'officeChair', 0, 4850, [GAP + 762 + 60]);
  b.tag(['a'], 'living', 'Living');
  b.tag(['b'], 'bedroom', 'Bedroom');
  return b.d;
}

function largeResidence(): Design {
  const b = new SampleBuilder('Large residence (six 40′ high cubes, two storeys)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  for (const [i, id] of ['a', 'b', 'c'].entries()) b.box(id, 0, '40hc', 0, i * 2438);
  for (const [i, id] of ['d', 'e', 'f'].entries()) b.box(id, 1, '40hc', 0, i * 2438);
  b.join('a', 'b');
  b.join('b', 'c');
  b.join('d', 'e');
  b.join('e', 'f');
  b.opening('a', 'N', 0, 'doubleDoor');
  b.opening('c', 'S', -1400, 'slidingDoor');
  b.opening('a', 'N', -4000, 'largeWindow');
  b.opening('c', 'S', -4000, 'largeWindow');
  b.opening('d', 'N', -4500, 'window');
  b.opening('d', 'N', 4500, 'window');
  b.opening('f', 'S', -4500, 'window');
  b.opening('f', 'S', 4500, 'window');
  // ground: kitchen and dining (a), living with the stair (b), guest room, bath and living (c)
  b.kitchen('a', 6950, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('a', 'island', 0, 7400, 1839);
  b.dining('a', 1700, 579);
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.furn('b', 'sofa', 180, 6900, [260], true);
  b.bedroom('c', -2400, 'W', 'bedQueen', 'N');
  b.bathroom('c', 3600, 'E', 'N');
  // the living room across b and c: the TV on the south wall, the sofa facing it from b
  b.furn('c', 'tvStand', 0, 6650, [GAP]);
  b.furn('c', 'coffeeTable', 0, 6450, 250);
  b.furn('c', 'armchair', 270, 7720, 150, true);
  // upper: three bedrooms and a bath around the hall over b
  b.bedroom('d', -2400, 'W', 'bedKing', 'S');
  b.bedroom('d', 2400, 'E', 'bedQueen', 'S');
  b.furn('d', 'desk', 90, 4100, GAP);
  b.furn('d', 'officeChair', 0, 4550, 850);
  // a lounge at the south end of the hall
  b.furn('f', 'sofa', 0, 5900, [GAP]);
  b.furn('f', 'coffeeTable', 0, 6360, [GAP + 914 + 350]);
  b.furn('f', 'armchair', 0, 4700, [GAP]);
  b.bedroom('f', 2400, 'E', 'bedTwin', 'N');
  b.bathroom('f', -2400, 'W', 'N');
  b.furn('e', 'bookshelf', 0, 8900, GAP);
  b.furn('e', 'loveseat', 90, [GAP], 400);
  b.tag(['a', 'b', 'c'], 'living', 'Ground floor');
  b.tag(['d', 'e', 'f'], 'bedroom', 'Upper floor');
  return b.d;
}

function workshopCabin(): Design {
  const b = new SampleBuilder('Workshop and cabin (40′ and 20′ standard)');
  const g = b.lvl(0);
  b.box('w', 0, '40std', 0, 0, 'Workshop');
  b.box('c', 0, '20std', 0, 5000, 'Cabin');
  b.outdoor(g, 'patio', { minX: -3029, maxX: 3029, minY: 1600, maxY: 3600 });
  b.opening('w', 'S', -2000, 'doubleDoor');
  b.opening('w', 'N', 3500, 'picWindow');
  b.opening('c', 'N', 600, 'door');
  b.opening('c', 'N', -300, 'window');
  b.opening('c', 'S', 590, 'window');
  b.furn('w', 'counter', 0, GAP, GAP);
  b.furn('w', 'counter', 0, 2448 + GAP, GAP);
  b.furn('w', 'bookshelf', 0, 5000, GAP);
  b.furn('w', 'filingCab', 0, 6000, GAP);
  b.furn('w', 'desk', 0, [GAP], 300);
  b.furn('c', 'bedTwin', 0, GAP, GAP);
  b.furn('c', 'armchair', 0, 1150, GAP);
  b.kitchen('c', 1400, 'S', ['fridge', 'stove', 'sink']);
  b.bathroom('c', 1300, 'E');
  b.tag(['w'], 'utility', 'Workshop');
  b.tag(['c'], 'bedroom', 'Cabin');
  return b.d;
}

// ---- more samples: small homes, L and U plans, two- and three-storey homes -----------------

function tinyHome(): Design {
  const b = new SampleBuilder('Tiny home (one 20′ standard)');
  b.box('t', 0, '20std', 0, 0, 'Tiny home');
  b.opening('t', 'N', 700, 'door');
  b.opening('t', 'W', 0, 'window');
  b.opening('t', 'S', -400, 'window');
  b.furn('t', 'bedTwin', 0, GAP, GAP);
  b.furn('t', 'desk', 90, 1050, GAP);
  b.kitchen('t', 1050, 'S', ['fridge', 'stove', 'sink']);
  b.bathroom('t', 1300, 'E');
  b.tag(['t'], 'living', 'Tiny home');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#2f5d50' },
    floor: { id: 'laminate' },
    interiorWalls: { id: 'plywood' },
  });
  b.ground('gravel');
  return b.d;
}

function backyardAdu(): Design {
  const b = new SampleBuilder('Backyard ADU (one 40′ high cube with porch)');
  const g = b.lvl(0);
  b.box('a', 0, '40hc', 0, 0, 'ADU');
  b.opening('a', 'S', 240, 'door');
  b.opening('a', 'W', 0, 'window');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'S', 2067, 'window');
  b.opening('a', 'N', 4800, 'window');
  b.bedroom('a', -2400, 'W', 'bedQueen');
  b.bathroom('a', 3600, 'E');
  b.kitchen('a', 3652, 'N', ['fridge', 'stove', 'sink', 'dishwasher', 'counter']);
  b.furn('a', 'washer', 0, 4220, [GAP]);
  b.furn('a', 'dryer', 0, 4220 + 701 + GAP, [GAP]);
  b.furn('a', 'sofa', 0, 6750, [GAP]);
  b.outdoor(g, 'porch', { minX: -3000, maxX: 3000, minY: 1219, maxY: 3657 });
  b.tag(['a'], 'living', 'ADU');
  b.finishAll({
    exterior: { id: 'fibre-cement', color: '#5f7f8f' },
    floor: { id: 'vinyl-plank' },
    interiorWalls: { id: 'drywall-painted', color: '#efe9df' },
    roof: { id: 'standing-seam', color: '#3b3f45' },
  });
  return b.d;
}

function lShapedHome(): Design {
  const b = new SampleBuilder('L-shaped home (one 40′ and two 20′ high cubes)');
  const g = b.lvl(0);
  b.box('a', 0, '40hc', 0, 0, 'Kitchen, living and main bedroom');
  b.box('b', 0, '20hc', -3067, 2438, 'Dining');
  b.box('c', 0, '20hc', -3067, 4876, 'Bedroom and bath');
  b.join('a', 'b');
  b.join('b', 'c');
  b.opening('b', 'W', 2438, 'door'); // front door
  b.opening('b', 'E', 2438, 'door'); // to the deck
  b.opening('a', 'S', 1200, 'slidingDoor');
  b.opening('a', 'N', 4500, 'window');
  b.opening('a', 'N', -1500, 'window');
  b.opening('a', 'E', 0, 'window');
  b.opening('c', 'S', -1000, 'window');
  b.opening('c', 'W', 4876, 'window');
  b.outdoor(g, 'deck', { minX: -38, maxX: 6096, minY: 1219, maxY: 4800 });
  // a: kitchen run, sofa, main bedroom at the east end
  b.kitchen('a', GAP, 'N');
  b.furn('a', 'sofa', 0, 5652, GAP);
  b.bedroom('a', 2400, 'E', 'bedKing');
  // b: dining and an armchair
  b.dining('b', 1500, 579);
  b.furn('b', 'armchair', 0, 3752, [GAP]);
  // c: bath and bedroom behind a wall with two doors
  const w = b.wall(g, -6096, 3657, -38, 3657);
  b.wallDoor(w, 1596, 'S');
  b.wallDoor(w, 3696, 'S');
  b.wall(g, -3067, 3657, -3067, 6095);
  b.furn('c', 'toilet', 0, TOILET_SIDE, [GAP]);
  b.furn('c', 'vanitySmall', 0, PAST_TOILET, [GAP]);
  b.furn('c', 'shower', 0, PAST_TOILET + 610 + GAP, [GAP]);
  b.furn('c', 'bedQueen', 0, [GAP], [GAP]);
  b.furn('c', 'nightstand', 0, [GAP + 1524 + GAP], [GAP]);
  b.tag(['a', 'b', 'c'], 'living', 'Home');
  b.finishAll({ exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  return b.d;
}

function uShapedCourtyard(): Design {
  const b = new SampleBuilder('U-shaped courtyard home (one 40′ and four 10′ high cubes)');
  const g = b.lvl(0);
  b.box('a', 0, '40hc', 0, 0, 'Kitchen, dining and living');
  b.box('w1', 0, '10hc', -4600, 2438, 'Laundry');
  b.box('w2', 0, '10hc', -4600, 4876, 'Bedroom');
  b.box('e1', 0, '10hc', 4600, 2438, 'Bathroom');
  b.box('e2', 0, '10hc', 4600, 4876, 'Study');
  b.join('a', 'w1');
  b.join('a', 'e1');
  b.join('w1', 'w2');
  b.outdoor(g, 'deck', { minX: -3104, maxX: 3104, minY: 1219, maxY: 6095 });
  b.opening('a', 'E', 0, 'door'); // front door
  b.opening('a', 'S', -1800, 'slidingDoor');
  b.opening('a', 'N', -1500, 'window');
  b.opening('a', 'N', 3500, 'window');
  b.opening('w1', 'E', 2200, 'door');
  b.opening('w2', 'E', 5000, 'window');
  // the bedroom, behind a wall with a door from the laundry
  const wl = b.wall(g, -6096, 3657, -3105, 3657);
  b.wallDoor(wl, 2350, 'S', 864, 'pocketDoor');
  b.opening('w2', 'S', -3900, 'window');
  b.opening('e1', 'E', 2438, 'window');
  b.opening('e2', 'W', 4600, 'door');
  b.opening('e2', 'E', 4876, 'window');
  b.opening('e2', 'S', 4200, 'window');
  // a: kitchen, table for four, living at the east end
  b.kitchen('a', GAP, 'N');
  b.diningEnd('a', 6552, GAP);
  b.furn('a', 'sofa', 0, 8452, GAP);
  b.furn('a', 'tvStand', 0, 8752, [GAP]);
  // w1 laundry, w2 bedroom
  b.furn('w1', 'washer', 90, GAP, GAP);
  b.furn('w1', 'dryer', 90, GAP, 721);
  b.furn('w1', 'waterHeater', 0, GAP, [GAP]);
  b.furn('w2', 'bedQueen', 0, GAP, [GAP]);
  b.furn('w2', 'nightstand', 0, 1544, [GAP]);
  // e1 bathroom behind a wall with a door from the living room
  const w = b.wall(g, 3105, 1219, 6096, 1219);
  b.wallDoor(w, 1995, 'S');
  b.furn('e1', 'bathtub', 90, [GAP], [GAP]);
  b.furn('e1', 'toilet', 0, TOILET_SIDE, [GAP]);
  b.furn('e1', 'vanity', 90, GAP, GAP);
  // e2 study
  b.furn('e2', 'desk', 0, [GAP], GAP);
  b.furn('e2', 'officeChair', 0, 1312, 200);
  b.furn('e2', 'bookshelf', 0, [GAP], [GAP]);
  b.furn('e2', 'filingCab', 0, GAP, [GAP]);
  b.tag(['a', 'e1', 'w1'], 'living', 'Main wing');
  b.tag(['w2'], 'bedroom', 'Bedroom');
  b.tag(['e2'], 'office', 'Study');
  b.finishAll({
    exterior: { id: 'stucco', color: '#e8dcc8' },
    floor: { id: 'tile-porcelain' },
    roof: { id: 'membrane' },
  });
  b.ground('paving');
  return b.d;
}

function guestHouse(): Design {
  const b = new SampleBuilder('Main house and guest house around a large deck');
  const g = b.lvl(0);
  b.box('m', 0, '40hc', 0, 0, 'Main house');
  b.box('h', 0, '20hc', 10000, 0, 'Guest house');
  b.outdoor(g, 'deck', { minX: -6096, maxX: 13029, minY: 1219, maxY: 5500 });
  b.opening('m', 'N', 1800, 'door');
  b.opening('m', 'S', -1800, 'slidingDoor');
  b.opening('m', 'S', 4400, 'window');
  b.opening('m', 'N', -1465, 'window');
  b.opening('h', 'S', 9600, 'door');
  b.opening('h', 'E', -400, 'window');
  b.opening('h', 'N', 10000, 'window');
  // main: bath at the west end, kitchen and living, a bedroom at the east end
  b.bathroom('m', -3600, 'W');
  b.kitchen('m', 2410, 'N', ['fridge', 'stove', 'sink', 'dishwasher']);
  b.furn('m', 'loveseat', 0, 5300, [GAP]);
  b.bedroom('m', 2400, 'E', 'bedQueen');
  // guest house: shower room, bed, armchair
  b.bathroom('h', 8700, 'W');
  b.furn('h', 'bedQueen', 90, [GAP], GAP);
  b.furn('h', 'nightstand', 0, [GAP], [GAP]);
  b.furn('h', 'armchair', 0, 1685, GAP);
  b.tag(['m'], 'living', 'Main house');
  b.tag(['h'], 'bedroom', 'Guest house');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#f2f2ee' },
    floor: { id: 'tile-porcelain' },
    roof: { id: 'membrane' },
  });
  b.ground('grass');
  return b.d;
}

function sideBySideDuplex(): Design {
  const b = new SampleBuilder('Side-by-side duplex (two 40′ high cubes, two units)');
  b.box('a', 0, '40hc', 0, 0, 'Unit A');
  b.box('b', 0, '40hc', 0, 2438, 'Unit B');
  // unit A faces north
  b.opening('a', 'N', 1500, 'door');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'N', 4800, 'window');
  b.opening('a', 'W', 0, 'window');
  b.bedroom('a', -2400, 'W', 'bedQueen');
  b.kitchen('a', 3700, 'S', ['counter', 'stove', 'sink', 'fridge']);
  b.furn('a', 'loveseat', 0, 4220, GAP);
  b.bathroom('a', 3100, 'E');
  // unit B faces south
  b.opening('b', 'S', 1500, 'door');
  b.opening('b', 'S', -4300, 'window');
  b.opening('b', 'S', 4800, 'window');
  b.opening('b', 'E', 2438, 'window');
  b.bedroom('b', 2400, 'E', 'bedQueen');
  b.kitchen('b', 2913, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('b', 'loveseat', 0, 4400, [GAP]);
  b.bathroom('b', -3100, 'W');
  b.tag(['a'], 'living', 'Unit A');
  b.tag(['b'], 'living', 'Unit B');
  b.finish(['a'], { exterior: { id: 'painted-steel', color: '#c8553d' }, floor: { id: 'laminate' } });
  b.finish(['b'], { exterior: { id: 'painted-steel', color: '#3d7ea6' }, floor: { id: 'vinyl-plank' } });
  return b.d;
}

function fourBedroomRanch(): Design {
  const b = new SampleBuilder('Four-bedroom single-storey home (four joined 40′ high cubes)');
  for (const [i, id] of ['a', 'b', 'c', 'd'].entries()) b.box(id, 0, '40hc', 0, i * 2438);
  b.join('a', 'b');
  b.join('b', 'c');
  b.join('c', 'd');
  b.opening('d', 'S', 0, 'door');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'N', 1000, 'window');
  b.opening('b', 'E', 2438, 'doubleDoor');
  b.opening('c', 'W', 4876, 'window');
  b.opening('c', 'E', 4876, 'window');
  b.opening('d', 'S', -4300, 'window');
  b.opening('d', 'S', 4300, 'window');
  // a: main bedroom, kitchen, bath
  b.bedroom('a', -2400, 'W', 'bedKing', 'S');
  b.bathroom('a', 3600, 'E', 'S');
  b.kitchen('a', 3700, 'N');
  // b: dining and living
  b.dining('b', 7000, 579);
  b.furn('b', 'sofa', 0, 4200, GAP);
  b.furn('b', 'tvStand', 0, 4500, [GAP]);
  b.furn('b', 'desk', 0, GAP, 380);
  b.furn('b', 'officeChair', 0, 900, 850);
  b.furn('b', 'bookshelf', 0, GAP, GAP);
  // c: two bedrooms off the hall; d: bedroom, bath, laundry
  b.bedroom('c', -2400, 'W', 'bedTwin', 'N');
  b.bedroom('c', 2400, 'E', 'bedTwin', 'N');
  b.bedroom('d', -2400, 'W', 'bedQueen', 'N');
  b.bathroom('d', 2400, 'E', 'N');
  b.furn('d', 'washer', 0, 6800, [GAP]);
  b.furn('d', 'dryer', 0, 6800 + 701 + GAP, [GAP]);
  b.tag(['a', 'b', 'c', 'd'], 'living', 'Home');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#6b705c' },
    floor: { id: 'hardwood' },
    interiorWalls: { id: 'drywall-painted', color: '#f4f1ea' },
    roof: { id: 'standing-seam', color: '#3f4238' },
  });
  return b.d;
}

function stackedDuplex(): Design {
  const b = new SampleBuilder('Stacked duplex (two one-bedroom units)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  // ground unit
  b.box('a', 0, '40hc', 0, 0, 'Ground unit');
  b.opening('a', 'S', 1500, 'door');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'N', 4800, 'window');
  b.opening('a', 'S', -1000, 'window');
  b.bedroom('a', -2400, 'W');
  b.kitchen('a', 3700, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('a', 'sofa', 0, 4220, [GAP]);
  b.bathroom('a', 3100, 'E');
  // upper unit: its own outdoor stair to a landing at its door
  b.stair(g, false, { minX: -7600, maxX: -3600, minY: 1219, maxY: 2119 }, 'E');
  b.outdoor(u, 'deck', { minX: -3600, maxX: -1000, minY: 1219, maxY: 2419 });
  b.box('b', 1, '40hc', 0, 0, 'Upper unit');
  b.opening('b', 'S', -2200, 'door');
  b.opening('b', 'N', -4500, 'window');
  b.opening('b', 'N', 4500, 'window');
  b.opening('b', 'S', 4000, 'window');
  b.bathroom('b', -3600, 'W');
  b.kitchen('b', 2410, 'N', ['fridge', 'stove', 'sink', 'counter']);
  b.furn('b', 'loveseat', 0, 5552, [GAP]);
  b.bedroom('b', 2400, 'E', 'bedQueen');
  b.tag(['a'], 'living', 'Ground unit');
  b.tag(['b'], 'living', 'Upper unit');
  b.finishAll({ exterior: { id: 'corten' }, floor: { id: 'laminate' } });
  return b.d;
}

function liveWork(): Design {
  const b = new SampleBuilder('Live-work: shop below, apartment above', ['Ground', 'Upper']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  // ground: shop or studio with a washroom
  b.box('s', 0, '40hc', 0, 0, 'Shop');
  b.opening('s', 'N', 0, 'doubleDoor');
  b.opening('s', 'N', 3500, 'picWindow');
  b.opening('s', 'S', -2000, 'window');
  b.bathroom('s', -3800, 'W');
  b.furn('s', 'bookshelf', 0, 2252, GAP);
  b.furn('s', 'bookshelf', 0, 2252 + 914 + GAP, GAP);
  b.furn('s', 'counter', 0, 2952, [GAP]);
  b.furn('s', 'desk', 0, [GAP], GAP);
  b.furn('s', 'officeChair', 0, [800], 500);
  b.furn('s', 'filingCab', 0, [GAP], [GAP]);
  // outdoor stair to the apartment landing
  b.stair(g, false, { minX: 4000, maxX: 8000, minY: 1219, maxY: 2119 }, 'W');
  b.outdoor(u, 'deck', { minX: 1500, maxX: 4000, minY: 1219, maxY: 2419 });
  // upper: one-bedroom apartment
  b.box('a', 1, '40hc', 0, 0, 'Apartment');
  b.opening('a', 'S', 3000, 'door');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'S', -4000, 'window');
  b.opening('a', 'N', 4800, 'window');
  b.bedroom('a', -2400, 'W', 'bedQueen');
  b.bathroom('a', 3600, 'E');
  b.kitchen('a', 3652, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('a', 'loveseat', 0, 5052, [GAP]);
  b.tag(['s'], 'office', 'Shop');
  b.tag(['a'], 'living', 'Apartment');
  b.finish(['s'], { exterior: { id: 'painted-steel', color: '#9b2c2c' }, floor: { id: 'concrete-floor' } });
  b.finish(['a'], { exterior: { id: 'painted-steel', color: '#2b2d42' }, floor: { id: 'hardwood' } });
  b.ground('concrete');
  return b.d;
}

function roofTerrace(): Design {
  const b = new SampleBuilder('Two-storey home with roof terrace', ['Ground', 'Upper']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  b.box('a', 0, '40hc', 0, 0, 'Kitchen and dining');
  b.box('b', 0, '40hc', 0, 2438, 'Living and guest room');
  b.join('a', 'b');
  b.box('c', 1, '40hc', 0, 2438, 'Main suite');
  b.outdoor(u, 'deck', { minX: -6096, maxX: 6096, minY: -1219, maxY: 1219 });
  b.opening('a', 'N', 2700, 'door');
  b.opening('a', 'N', -3000, 'window');
  b.opening('b', 'S', 1200, 'slidingDoor');
  b.opening('b', 'S', -2000, 'window');
  b.opening('b', 'S', 4500, 'window');
  b.opening('b', 'W', 2438, 'window');
  b.opening('c', 'N', -5000, 'slidingDoor');
  b.opening('c', 'S', 1200, 'largeWindow');
  b.opening('c', 'N', 4800, 'window');
  // ground
  b.kitchen('a', GAP, 'N');
  b.dining('a', 6100, 579);
  b.bathroom('a', 3600, 'E', 'S');
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.bedroom('b', 2400, 'E', 'bedTwin', 'N');
  b.furn('b', 'sofa', 90, GAP, GAP);
  b.furn('b', 'armchair', 0, 1152, GAP);
  // upper: bedroom suite opening onto the roof terrace over a
  b.furn('c', 'closet', 90, 2152, GAP);
  b.furn('c', 'loveseat', 90, GAP, [GAP]);
  b.furn('c', 'dresser', 90, 4000, GAP);
  b.furn('c', 'bedQueen', 90, 6790, GAP);
  b.furn('c', 'nightstand', 0, 6790 + 2042 + GAP, GAP);
  b.bathroom('c', 3600, 'E');
  b.tag(['a', 'b'], 'living', 'Ground floor');
  b.tag(['c'], 'bedroom', 'Main suite');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#d9d4c7' },
    floor: { id: 'hardwood' },
    interiorWalls: { id: 'drywall-painted', color: '#f7f5f0' },
    roof: { id: 'membrane' },
  });
  return b.d;
}

function familyFourBedroom(): Design {
  const b = new SampleBuilder('Four-bedroom two-storey family home (four 40′ high cubes)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  b.box('a', 0, '40hc', 0, 0, 'Kitchen and dining');
  b.box('b', 0, '40hc', 0, 2438, 'Living and guest room');
  b.join('a', 'b');
  b.box('c', 1, '40hc', 0, 0, 'Bedrooms');
  b.box('d', 1, '40hc', 0, 2438, 'Bath, hall and bedroom');
  b.join('c', 'd');
  b.opening('a', 'N', 2700, 'door');
  b.opening('a', 'N', -3000, 'window');
  b.opening('b', 'S', -5000, 'window');
  b.opening('b', 'S', 4300, 'window');
  b.opening('b', 'E', 2438, 'window');
  b.opening('c', 'N', -4500, 'window');
  b.opening('c', 'N', 4500, 'window');
  b.opening('d', 'S', -4500, 'window');
  b.opening('d', 'S', 4500, 'window');
  // ground: stair rising east along the south wall of b
  b.kitchen('a', GAP, 'N');
  b.dining('a', 6100, 579);
  b.bathroom('a', 3600, 'E', 'S');
  b.stair(g, true, { minX: -3000, maxX: 1000, minY: 2640, maxY: 3540 }, 'E');
  b.furn('b', 'sofa', 90, GAP, GAP);
  b.furn('b', 'coffeeTable', 90, 1252, 464);
  b.furn('b', 'armchair', 0, 3252, GAP);
  b.bedroom('b', 2400, 'E', 'bedQueen', 'N');
  // upper: three bedrooms and a bath
  b.bedroom('c', -2400, 'W', 'bedQueen', 'S');
  b.bedroom('c', 2400, 'E', 'bedKing', 'S');
  b.furn('c', 'bookshelf', 0, 3900, GAP);
  b.furn('c', 'desk', 90, 5300, GAP);
  b.furn('c', 'officeChair', 0, 5750, 850);
  b.bathroom('d', -3900, 'W');
  b.bedroom('d', 3000, 'E', 'bedTwin');
  b.tag(['a', 'b'], 'living', 'Ground floor');
  b.tag(['c', 'd'], 'bedroom', 'Upper floor');
  b.finishAll({
    exterior: { id: 'fibre-cement', color: '#8a9a8c' },
    floor: { id: 'vinyl-plank' },
    roof: { id: 'standing-seam', color: '#2f3a3a' },
  });
  b.finish(['c', 'd'], { exterior: { id: 'timber-cladding' }, floor: { id: 'carpet' } });
  return b.d;
}

function cantileverStudio(): Design {
  const b = new SampleBuilder('Cantilevered studio (40′ over 20′, engineering-dependent)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  b.box('e', 0, '20hc', 0, 0, 'Entry and sitting room');
  b.box('u', 1, '40hc', 0, 0, 'Studio (cantilevered 3 m each end)');
  b.opening('e', 'N', 0, 'door');
  b.opening('e', 'W', 0, 'window');
  b.stair(g, true, { minX: -1750, maxX: 2250, minY: 202, maxY: 1102 }, 'W');
  b.furn('e', 'loveseat', 0, GAP, GAP);
  b.furn('e', 'bookshelf', 0, [GAP], GAP);
  b.furn('e', 'waterHeater', 0, GAP, [GAP]);
  b.opening('u', 'N', -500, 'window');
  b.opening('u', 'N', 4500, 'window');
  b.opening('u', 'S', 0, 'largeWindow');
  b.opening('u', 'E', 0, 'window');
  b.bathroom('u', -4250, 'W');
  // range and fridge stand past the head of the stairs: beside them there is no room for their depth
  b.kitchen('u', 1930, 'N', ['fridge', 'stove', 'counter', 'sink', 'dishwasher']);
  b.bedroom('u', 2600, 'E', 'bedQueen');
  b.tag(['e'], 'circulation', 'Entry');
  b.tag(['u'], 'living', 'Studio');
  b.finish(['e'], { exterior: { id: 'weathered-steel' }, floor: { id: 'concrete-floor' } });
  b.finish(['u'], { exterior: { id: 'painted-steel', color: '#1f2933' }, floor: { id: 'concrete-floor' } });
  b.ground('gravel');
  return b.d;
}

function cabinLoft(): Design {
  const b = new SampleBuilder('Cabin with sleeping loft (two 20′ standard)', ['Ground', 'Loft']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  b.box('c', 0, '20std', 0, 0, 'Cabin');
  b.box('l', 1, '20std', 0, 0, 'Sleeping loft');
  b.opening('c', 'S', -1800, 'door');
  b.opening('c', 'W', 600, 'window');
  b.opening('c', 'S', 400, 'window');
  b.bathroom('c', 1300, 'E');
  b.kitchen('c', GAP, 'N', ['fridge', 'stove', 'sink']);
  b.furn('c', 'loveseat', 0, 2000, [GAP]);
  // outdoor stair along the north face to a landing at the loft door
  b.stair(g, false, { minX: -4000, maxX: 0, minY: -2119, maxY: -1219 }, 'E');
  b.outdoor(u, 'deck', { minX: 0, maxX: 2000, minY: -2419, maxY: -1219 });
  b.opening('l', 'N', 600, 'door');
  b.opening('l', 'N', -600, 'window');
  b.furn('l', 'bedQueen', 90, GAP, [GAP]);
  b.furn('l', 'nightstand', 0, GAP, GAP);
  b.furn('l', 'dresser', 90, 2300, [GAP]);
  // its own shower room, over the one below
  b.bathroom('l', 1300, 'E');
  b.tag(['c'], 'living', 'Cabin');
  b.tag(['l'], 'bedroom', 'Sleeping loft');
  b.finishAll({
    exterior: { id: 'timber-cladding' },
    interiorWalls: { id: 'plywood' },
    floor: { id: 'hardwood' },
    roof: { id: 'standing-seam', color: '#5b3a29' },
  });
  b.ground('soil');
  return b.d;
}

function longHouse(): Design {
  const b = new SampleBuilder('Two-storey long house (two 45′ high cubes)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  b.box('a', 0, '45hc', 0, 0, 'Living and kitchen');
  b.box('b', 1, '45hc', 0, 0, 'Study and bedroom');
  b.opening('a', 'N', 2500, 'door');
    b.opening('a', 'N', -5000, 'window');
  b.opening('a', 'S', -5000, 'window');
  b.stair(g, true, { minX: -4000, maxX: 0, minY: -1102, maxY: -202 }, 'W');
  // the TV on the end wall, a loveseat facing it, the way past along the south side
  b.furn('a', 'tvStand', 90, GAP, GAP);
  b.furn('a', 'loveseat', 270, 1750, GAP, true);
  b.kitchen('a', 6794, 'S', ['fridge', 'counter', 'stove', 'sink']);
  b.bathroom('a', 5080, 'E');
  b.opening('b', 'N', -2000, 'window');
  b.opening('b', 'N', 5300, 'window');
  b.opening('b', 'S', 1000, 'window');
  b.opening('b', 'E', 0, 'window');
  b.bathroom('b', -4800, 'W');
  b.furn('b', 'desk', 90, 7014, GAP);
  b.furn('b', 'officeChair', 0, 7514, 862);
  b.furn('b', 'bookshelf', 0, 2914, [GAP]);
  b.bedroom('b', 2600, 'E', 'bedQueen');
  b.tag(['a'], 'living', 'Ground floor');
  b.tag(['b'], 'bedroom', 'Upper floor');
  b.finishAll({
    exterior: { id: 'galvanized' },
    floor: { id: 'hardwood' },
    interiorWalls: { id: 'timber-interior' },
  });
  b.ground('gravel');
  return b.d;
}

function studioOverLiving(): Design {
  const b = new SampleBuilder('Two-storey with studio and roof deck (40′ and 20′ high cubes)', ['Ground', 'Upper']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  b.box('a', 0, '40hc', 0, 0, 'Living, kitchen and bath');
  b.box('b', 1, '20hc', -3067, 0, 'Bedroom studio');
  b.outdoor(u, 'deck', { minX: -38, maxX: 6096, minY: -1219, maxY: 1219 });
  b.stair(g, false, { minX: 4000, maxX: 4900, minY: 1219, maxY: 5219 }, 'N');
  b.opening('a', 'S', -3000, 'door');
  b.opening('a', 'N', -1500, 'window');
  b.opening('a', 'S', 1000, 'window');
  b.opening('a', 'N', 4800, 'window');
  b.kitchen('a', GAP, 'N');
  b.furn('a', 'tvStand', 0, 5952, GAP);
  b.furn('a', 'sofa', 0, 5652, [GAP]);
  b.furn('a', 'armchair', 0, 7852, [GAP]);
  b.bathroom('a', 3600, 'E');
  b.opening('b', 'E', 0, 'door');
  b.opening('b', 'S', -2700, 'largeWindow');
  // its own shower room at the west end, the bed along the north wall
  b.bathroom('b', -4300, 'W');
  b.furn('b', 'nightstand', 0, 2010, GAP);
  b.furn('b', 'bedQueen', 90, 2540, GAP);
  b.tag(['a'], 'living', 'Living');
  b.tag(['b'], 'bedroom', 'Bedroom studio');
  b.finish(['a'], { exterior: { id: 'concrete-exterior' }, floor: { id: 'vinyl-plank' } });
  b.finish(['b'], { exterior: { id: 'corten' }, floor: { id: 'vinyl-plank' } });
  b.ground('gravel');
  return b.d;
}

function threeStoreyTower(): Design {
  const b = new SampleBuilder('Three-storey home (six 40′ high cubes)', ['Ground', 'Upper', 'Third']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  b.box('a', 0, '40hc', 0, 0, 'Kitchen and dining');
  b.box('b', 0, '40hc', 0, 2438, 'Living and guest room');
  b.box('c', 1, '40hc', 0, 0, 'Bath and bedroom');
  b.box('d', 1, '40hc', 0, 2438, 'Hall and bedroom');
  b.box('e', 2, '40hc', 0, 0, 'Main bath');
  b.box('f', 2, '40hc', 0, 2438, 'Main bedroom and lounge');
  b.join('a', 'b');
  b.join('c', 'd');
  b.join('e', 'f');
  b.opening('a', 'N', 2700, 'door');
  b.opening('a', 'N', -3000, 'window');
  b.opening('b', 'S', 1200, 'slidingDoor');
  b.opening('b', 'S', 4500, 'window');
  b.opening('b', 'W', 2438, 'window');
  b.opening('c', 'N', -5000, 'window');
  b.opening('c', 'N', 4500, 'window');
  b.opening('d', 'S', 4500, 'window');
  b.opening('d', 'S', -2000, 'window');
  b.opening('e', 'N', 4500, 'window');
  b.opening('e', 'N', -2000, 'picWindow');
  b.opening('f', 'S', -2000, 'window');
  b.opening('f', 'S', 4500, 'window');
  b.opening('f', 'E', 2438, 'window');
  // ground: stair 1 in b rising west
  b.kitchen('a', GAP, 'N');
  b.dining('a', 6100, 579);
  b.bathroom('a', 3600, 'E', 'S');
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.furn('b', 'sofa', 90, GAP, GAP);
  b.furn('b', 'armchair', 0, 1452, GAP);
  b.bedroom('b', 2400, 'E', 'bedQueen', 'N');
  // upper: stair 2 in c rising west; powder room, two bedrooms
  b.stair(u, true, { minX: -3500, maxX: 500, minY: -1102, maxY: -202 }, 'W');
  b.bathroom('c', -4340, 'W', 'S');
  b.bedroom('c', 2400, 'E', 'bedQueen', 'S');
  b.bedroom('d', 2400, 'E', 'bedTwin');
  b.furn('d', 'bookshelf', 0, 6552, GAP);
  // the hall is a study and sitting room
  b.furn('d', 'sofa', 90, GAP, GAP);
  b.furn('d', 'desk', 90, 6300, [GAP]);
  b.furn('d', 'officeChair', 0, 6750, [GAP + 762 + 60]);
  // third: main bath, main bedroom, lounge
  b.bathroom('e', 2400, 'E', 'S');
  b.bedroom('f', 2400, 'E', 'bedKing');
  b.furn('f', 'sofa', 0, 2952, [GAP]);
  b.furn('f', 'tvStand', 0, 3250, GAP);
  b.furn('e', 'loveseat', 90, GAP, 350);
  b.furn('e', 'bookshelf', 0, 6900, GAP);
  b.furn('f', 'armchair', 0, 5252, [GAP]);
  b.furn('f', 'desk', 0, GAP, [GAP]);
  b.furn('f', 'officeChair', 0, 900, [700]);
  b.tag(['a', 'b'], 'living', 'Ground floor');
  b.tag(['c', 'd'], 'bedroom', 'Upper floor');
  b.tag(['e', 'f'], 'bedroom', 'Third floor');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#34495e' },
    floor: { id: 'laminate' },
    roof: { id: 'membrane' },
  });
  b.finish(['e', 'f'], { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.ground('paving');
  return b.d;
}

function terraceTower(): Design {
  const b = new SampleBuilder('Three-storey home with top-floor terrace (five 40′ high cubes)', ['Ground', 'Upper', 'Third']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  const t = b.lvl(2);
  b.box('a', 0, '40hc', 0, 0, 'Office and laundry');
  b.box('b', 0, '40hc', 0, 2438, 'Guest suite');
  b.box('c', 1, '40hc', 0, 0, 'Kitchen');
  b.box('d', 1, '40hc', 0, 2438, 'Dining and living');
  b.box('e', 2, '40hc', 0, 0, 'Main bedroom');
  b.join('a', 'b');
  b.join('c', 'd');
  b.outdoor(t, 'deck', { minX: -6096, maxX: 6096, minY: 1219, maxY: 3657 });
  b.opening('a', 'N', 2000, 'door');
  b.opening('a', 'N', -2500, 'window');
  b.opening('b', 'S', -2000, 'window');
  b.opening('b', 'S', 4500, 'window');
  b.opening('c', 'N', 3000, 'window');
  b.opening('c', 'N', -5000, 'window');
  b.opening('d', 'S', 3800, 'window');
  b.opening('d', 'S', -2000, 'picWindow');
  b.opening('e', 'S', 1400, 'slidingDoor');
  b.opening('e', 'N', -1000, 'window');
  b.opening('e', 'N', 4500, 'window');
  // ground: laundry, office, shower room; guest bedroom and sitting area
  b.furn('a', 'washer', 0, GAP, GAP);
  b.furn('a', 'dryer', 0, 721, GAP);
  b.furn('a', 'waterHeater', 0, 1432, GAP);
  b.furn('a', 'desk', 90, 4452, GAP);
  b.furn('a', 'officeChair', 0, 4952, 862);
  b.furn('a', 'filingCab', 0, 6052, GAP);
  b.furn('a', 'bookshelf', 0, 6519, GAP);
  b.bathroom('a', 3600, 'E', 'S');
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.furn('b', 'loveseat', 90, GAP, GAP);
  b.bedroom('b', 2400, 'E', 'bedQueen', 'N');
  // upper: kitchen with island, dining and living
  b.stair(u, true, { minX: -3500, maxX: 500, minY: -1102, maxY: -202 }, 'W');
  b.bathroom('c', -4340, 'W', 'S');
  b.kitchen('c', 7252, 'N', ['fridge', 'stove', 'sink', 'dishwasher']);
  b.furn('c', 'island', 90, [GAP], GAP);
  b.dining('d', 6952, 579);
  b.furn('d', 'sofa', 0, 9152, [GAP]);
  b.furn('d', 'armchair', 0, [GAP], GAP);
  b.furn('d', 'coffeeTable', 0, 9152, 574);
  // third: main bedroom opening onto the terrace over d
  b.bedroom('e', 2400, 'E', 'bedKing');
  // beside the stairs only the way past them is left
  b.furn('e', 'loveseat', 90, GAP, GAP);
  b.furn('e', 'dresser', 90, GAP, [GAP]);
  b.furn('e', 'bookshelf', 180, 1600, [GAP]);
  b.furn('e', 'desk', 90, 6700, GAP);
  b.tag(['a', 'b'], 'bedroom', 'Ground floor');
  b.tag(['c', 'd'], 'living', 'Upper floor');
  b.tag(['e'], 'bedroom', 'Main bedroom');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#b7b7a4' },
    floor: { id: 'concrete-floor' },
    roof: { id: 'membrane' },
  });
  b.finish(['c', 'd', 'e'], { exterior: { id: 'painted-steel', color: '#b7b7a4' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.ground('grass');
  return b.d;
}

// ---- courtyard homes (owner request 2026-12-18: 6, 8 and 10 containers round a courtyard, up to ~6,000 sf)

/**
 * Six 40′ high cubes round a 24 × 40 ft courtyard: a two-deep north wing (kitchen, dining and
 * living), a two-deep south wing (bedrooms, bath, family room, laundry) and single east and west
 * wings turned 90° (main bedroom; study and guest room). The wings open off the living room.
 */
function courtyardSixGround(b: SampleBuilder, front = true) {
  const g = b.lvl(0);
  b.box('n1', 0, '40hc', 0, -9753, 'Kitchen and living');
  b.box('n2', 0, '40hc', 0, -7315, 'Dining and living');
  b.boxNS('w', 0, '40hc', -4877, 0, 'Main bedroom wing');
  b.boxNS('e', 0, '40hc', 4877, 0, 'Study and guest wing');
  b.box('s2', 0, '40hc', 0, 7315, 'Family room and bedroom');
  b.box('s1', 0, '40hc', 0, 9753, 'Bedroom, laundry and bath');
  b.join('n1', 'n2');
  b.join('n2', 'w');
  b.join('n2', 'e');
  b.join('s1', 's2');
  b.join('e', 's2'); // the east wing leads from the living room to the south wing
  b.outdoor(g, 'deck', { minX: -3658, maxX: 3658, minY: -6096, maxY: 6096 });
  // north wing: front door, kitchen, sofa; dining in n2
  if (front) b.opening('n1', 'N', 500, 'door');
  b.opening('n1', 'N', -3800, 'window');
  b.opening('n1', 'N', 4500, 'window');
  b.opening('n1', 'E', -9753, 'window');
  b.opening('n2', 'S', 0, 'slidingDoor');
  b.kitchen('n1', GAP, 'N');
  b.furn('n1', 'sofa', 0, 7452, GAP);
  b.furn('n1', 'armchair', 0, 9886, GAP);
  b.furn('n2', 'tvStand', 0, 7952, [GAP]);
  b.dining('n2', 2700, 579); // clear of the way to the west wing
  // west wing: main bedroom at the south end, closet and dresser, a door to the courtyard
  b.opening('w', 'W', -900, 'window');
  b.opening('w', 'W', 3500, 'window');
  b.opening('w', 'E', -900, 'frenchDoor');
  b.furn('w', 'bedKing', 0, GAP + 140, [GAP]);
  b.furn('w', 'closet', 0, GAP, [GAP + 2042 + 900]);
  b.furn('w', 'dresser', 0, [GAP], [GAP + 2042 + 900]);
  // its bathroom beside the passage from the living room, then a sitting room, then the bedroom door
  const wb = b.wall(g, -4640, -6096, -4640, -2900);
  b.wallDoor(wb, 2600, 'S', 700, 'pocketDoor');
  b.wall(g, -6096, -6096, -4640, -6096);
  b.wall(g, -6096, -2900, -4640, -2900);
  b.furn('w', 'shower', 0, GAP, 60);
  // the toilet past the floor one stands on to step into the shower
  b.furn('w', 'toilet', 90, TOILET_BACK, 60 + 914 + 540);
  b.furn('w', 'vanitySmall', 90, GAP, 60 + 914 + 540 + 518 + TOILET_SIDE);
  b.furn('w', 'armchair', 0, GAP, 3400);
  b.furn('w', 'bookshelf', 90, GAP, 5700);
  const wd = b.wall(g, -6096, 1200, -3658, 1200);
  b.wallDoor(wd, 1219, 'S');
  // east wing: a study and library on the way to the south wing
  b.opening('e', 'E', -1500, 'window');
  b.opening('e', 'E', 3500, 'window');
  b.opening('e', 'W', -3000, 'frenchDoor');
  // the desk past the French door: its leaves and a chair would close the way south
  b.furn('e', 'bookshelf', 90, [GAP], 2600);
  b.furn('e', 'desk', 0, [GAP], 4400);
  b.furn('e', 'officeChair', 0, [GAP + 762 + 60], 4850);
  b.furn('e', 'loveseat', 270, [GAP], 7600);
  b.furn('e', 'bookshelf', 90, [GAP], 9300);
  // south wing: two bedrooms at the west end, bath at the east end, family room and laundry between
  b.opening('s2', 'N', 0, 'slidingDoor');
  b.opening('s2', 'N', -4200, 'window');
  b.opening('s1', 'S', -4200, 'window');
  b.opening('s1', 'S', 0, 'window');
  b.bedroom('s2', -2400, 'W', 'bedQueen', 'S');
  b.bedroom('s1', -2400, 'W', 'bedTwin');
  b.bathroom('s1', 3600, 'E', 'N');
  b.furn('s2', 'sofa', 0, 7252, GAP);
  b.furn('s1', 'tvStand', 0, 7500, [GAP]);
  b.furn('s1', 'washer', 0, 4100, [GAP]);
  b.furn('s1', 'dryer', 0, 4811, [GAP]);
  b.tag(['n1', 'n2'], 'living', 'Kitchen, dining and living');
  b.tag(['w'], 'bedroom', 'Main bedroom');
  b.tag(['e'], 'office', 'Study and library');
  b.tag(['s1', 's2'], 'bedroom', 'South wing');
}

function courtyardSix(): Design {
  const b = new SampleBuilder('Courtyard home (six 40′ high cubes)');
  courtyardSixGround(b);
  b.finishAll({ exterior: { id: 'stucco', color: '#efe6d8' }, floor: { id: 'tile-porcelain' }, roof: { id: 'membrane' } });
  b.finish(['w', 'e'], { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.ground('grass');
  return b.d;
}

/**
 * The improved six-box courtyard (directive R2 2026-12-27, section 16): the same boxes and courtyard. The
 * north wing is kitchen, dining and living. West of it lies the main suite: bedroom, wardrobes, bath, one
 * behind the other, so it needs no corridor. The gallery to the east leads to a hall along the courtyard with
 * the other bedrooms. Only the two double wings lose their shared wall; doorways join them to the rest.
 */
function courtyardSixPlanned(bedrooms: 3 | 4): Design {
  const b = new SampleBuilder(`Courtyard home, ${bedrooms === 3 ? 'three' : 'four'} bedrooms (six 40′ high cubes)`);
  const g = b.lvl(0);
  b.box('n1', 0, '40hc', 0, -9753, 'Kitchen and living');
  b.box('n2', 0, '40hc', 0, -7315, 'Dining and living');
  b.boxNS('w', 0, '40hc', -4877, 0, 'Main suite');
  b.boxNS('e', 0, '40hc', 4877, 0, bedrooms === 3 ? 'Gallery and study' : 'Gallery and laundry');
  b.box('s2', 0, '40hc', 0, 7315, 'Hall and bedrooms');
  b.box('s1', 0, '40hc', 0, 9753, 'Bedrooms and bath');
  b.join('n1', 'n2');
  b.join('s1', 's2');
  const doorway = (from: number, widthMm: number) => ({ offsetMm: from, widthMm, sillMm: 0, headMm: 2134 });
  b.join('n2', 'w', doorway(1390, 914));
  b.join('n2', 'e', doorway(250, 1220));
  b.join('e', 's2', doorway(250, 1220));
  b.outdoor(g, 'deck', { minX: -3658, maxX: 3658, minY: -6096, maxY: 6096 });
  /** an item by its corner in the world and the way its front faces */
  const put = (box: string, type: FurnitureType, faces: Side, x: number, y: number) => {
    const want = ({ N: 0, E: 90, S: 180, W: 270 } as const)[faces];
    const rot = ((want + (FRONT_TURNED.has(type) ? 270 : 0)) % 360) as Rotation;
    const r = b.room(box);
    return b.furn(box, type, rot, x - r.minX, y - r.minY, true);
  };
  const R = { n1: b.room('n1'), n2: b.room('n2'), w: b.room('w'), e: b.room('e'), s1: b.room('s1'), s2: b.room('s2') };
  const deep = (t: FurnitureType) => frontSize(t).deepMm;
  const wide = (t: FurnitureType) => frontSize(t).acrossMm;

  // ---- north: living to the west, kitchen to the east, dining before it
  b.opening('n1', 'N', -1200, 'door');
  b.opening('n1', 'N', 1500, 'window');
  b.opening('n1', 'N', 4400, 'window');
  b.opening('n1', 'N', -4900, 'window');
  b.opening('n1', 'W', -9753, 'window');
  b.opening('n2', 'S', 0, 'slidingDoor');
  b.kitchen('n1', 5500, 'N');
  b.furn('n1', 'sofa', 0, 1950, GAP);
  b.furn('n1', 'armchair', 0, 900, GAP);
  b.furn('n2', 'tvStand', 0, 2500, [GAP]);
  // the table along the room's depth: room to pull out the chairs on both sides
  b.furn('n2', 'diningTable4', 0, 7930, 350);
  for (const y of [500, 1260]) {
    b.furn('n2', 'diningChair', 90, 7930 - GAP - 457, y);
    b.furn('n2', 'diningChair', 270, 7930 + 1067 + GAP, y);
  }

  // ---- west: the main suite
  // clear of the end wall and its lining
  const entry = b.wall(g, -6096, -5895, -3658, -5895);
  b.wallDoor(entry, 6096 - 4249, 'S', 864);
  // a headboard wall the width of the bed: beside it the way on to the wardrobes and the bath
  b.wall(g, -6096, -1000, -4465, -1000);
  const bath = b.wall(g, -6096, 2181, -3658, 2181);
  b.wallDoor(bath, 6096 - 4249, 'S', 864);
  b.opening('w', 'E', -4200, 'slidingDoor');
  b.opening('w', 'W', -5000, 'window');
  const wx = R.w.minX + GAP;
  put('w', 'dresser', 'E', wx, -5780);
  put('w', 'bedQueen', 'N', R.w.minX, -1051 - GAP - deep('bedQueen'));
  put('w', 'closet', 'E', wx, -939);
  put('w', 'closet', 'E', wx, -939 + wide('closet') + GAP);
  put('w', 'vanity', 'E', wx, 2242);
  put('w', 'toilet', 'E', R.w.minX + TOILET_BACK, 2242 + wide('vanity') + TOILET_SIDE);
  put('w', 'shower', 'E', wx, 2242 + wide('vanity') + PAST_TOILET);
  put('w', 'bathtub', 'N', wx, R.w.maxY - GAP - deep('bathtub'));

  // ---- south: a hall along the courtyard, the rooms behind it
  const hallY = R.s2.minY + 1000 + 51;
  const hall = b.wall(g, -6096, hallY, 6096, hallY);
  const top = hallY + 51;
  const cut = bedrooms === 3 ? [-2700, -500, 2850] : [-2850, -650, 2560];
  for (const x of cut) b.wall(g, x, hallY, x, 10972);
  const door = (x: number, type: OpeningType = 'door') => b.wallDoor(hall, x + 6096, 'S', 864, type);
  b.opening('s2', 'N', 0, 'slidingDoor');
  b.opening('s2', 'N', -4000, 'window');
  /** head at the west wall, the closet at the hall wall, the door at the other end of it */
  const sleep = (x0: number, x1: number, type: FurnitureType) => {
    put('s2', 'closet', 'S', x0 + GAP, top + GAP);
    put('s1', type, 'E', x0 + GAP, (R.s1.minY + R.s1.maxY - wide(type)) / 2);
    door(x1 - 560);
    b.opening('s1', 'S', x1 - 700, 'window');
  };
  sleep(R.s1.minX, cut[0]! - 51, 'bedQueen');
  sleep(cut[1]! + 51, cut[2]! - 51, 'bedQueen');
  // the bathroom between them
  const [bx0, bx1] = [cut[0]! + 51, cut[1]! - 51];
  door(bx1 - 500);
  put('s1', 'bathtub', 'N', bx0 + 200, R.s1.maxY - GAP - deep('bathtub'));
  put('s1', 'toilet', 'E', bx0 + TOILET_BACK, R.s1.maxY - deep('bathtub') - 900);
  put('s2', 'vanitySmall', 'S', bx0 + GAP, top + GAP);
  const [ux0, ux1] = [cut[2]! + 51, R.s1.maxX];
  if (bedrooms === 4) sleep(ux0, ux1, 'bedTwin');
  else {
    // laundry and utility: machines, water heater, a shelf wall for storage
    door(ux0 + 700);
    b.opening('s1', 'S', ux0 + 1000, 'window');
    put('s1', 'washer', 'W', ux1 - GAP - deep('washer'), R.s1.minY + GAP);
    put('s1', 'dryer', 'W', ux1 - GAP - deep('dryer'), R.s1.minY + 2 * GAP + wide('washer'));
    put('s1', 'waterHeater', 'W', ux1 - GAP - deep('waterHeater'), R.s1.maxY - GAP - wide('waterHeater'));
    put('s2', 'closet', 'S', ux1 - GAP - wide('closet'), top + GAP);
  }

  // ---- east: the gallery, wide enough to pass what stands along its outer wall
  b.opening('e', 'W', 2200, 'slidingDoor');
  put('e', 'pantry', 'W', R.e.maxX - GAP - deep('pantry'), -5000);
  if (bedrooms === 3) {
    b.opening('e', 'E', -600, 'window');
    b.opening('e', 'E', 3600, 'window');
    put('e', 'desk', 'W', R.e.maxX - GAP - deep('desk'), -1300);
    b.furn('e', 'officeChair', 270, [GAP + deep('desk') + 30], -1300 - R.e.minY + 450);
    put('e', 'bookshelf', 'W', R.e.maxX - GAP - deep('bookshelf'), 700);
    put('e', 'loveseat', 'W', R.e.maxX - GAP - deep('loveseat'), 2700);
  } else {
    b.opening('e', 'E', 3600, 'window');
    put('e', 'washer', 'W', R.e.maxX - GAP - deep('washer'), -2600);
    put('e', 'dryer', 'W', R.e.maxX - GAP - deep('dryer'), -2600 + wide('washer') + GAP);
    put('e', 'waterHeater', 'W', R.e.maxX - GAP - deep('waterHeater'), -700);
    put('e', 'closet', 'W', R.e.maxX - GAP - deep('closet'), 300);
    put('e', 'bookshelf', 'W', R.e.maxX - GAP - deep('bookshelf'), 3000);
  }
  b.finishAll({ exterior: { id: 'stucco', color: '#efe6d8' }, floor: { id: 'tile-porcelain' }, roof: { id: 'membrane' } });
  b.finish(['w', 'e'], { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.ground('grass');
  return b.d;
}

/** The six-box courtyard with four more upstairs over the north and south wings, each reached by an interior stair. */
function courtyardTen(): Design {
  const b = new SampleBuilder('Two-storey courtyard home (ten 40′ high cubes)', ['Ground', 'Upper']);
  courtyardSixGround(b);
  const g = b.lvl(0);
  b.box('nu1', 1, '40hc', 0, -9753, 'Upper north: bedrooms');
  b.box('nu2', 1, '40hc', 0, -7315, 'Upper north: lounge and bath');
  b.box('su2', 1, '40hc', 0, 7315, 'Upper south: hall and bath');
  b.box('su1', 1, '40hc', 0, 9753, 'Upper south: main suite');
  b.join('nu1', 'nu2');
  b.join('su1', 'su2');
  // stairs: north up from the living room (n2, along its north side), south up from the family room (s2)
  b.stair(g, true, { minX: -1300, maxX: 2358, minY: -8417, maxY: -7503 }, 'E');
  b.stair(g, true, { minX: -1700, maxX: 1958, minY: 7127, maxY: 8041 }, 'W');
  // upper north: two bedrooms in nu1 behind walls, a lounge and bath in nu2
  b.opening('nu1', 'N', -3800, 'window');
  b.opening('nu1', 'N', 3800, 'window');
  b.opening('nu2', 'S', 0, 'window');
  b.opening('nu2', 'S', -4000, 'window');
  b.bedroom('nu1', -2400, 'W', 'bedQueen', 'S');
  b.bedroom('nu1', 2400, 'E', 'bedQueen', 'S');
  b.bathroom('nu2', -2400, 'W', 'N');
  b.furn('nu2', 'sofa', 0, 9000, [GAP]);
  b.furn('nu2', 'tvStand', 0, 9300, GAP);
  // upper south: main suite (bed in su1, bath at the east end), study corner in su2
  b.opening('su1', 'S', -3800, 'window');
  b.opening('su1', 'S', 3800, 'window');
  b.opening('su2', 'N', -4000, 'window');
  b.opening('su2', 'N', 4000, 'window');
  b.bedroom('su1', -2400, 'W', 'bedKing', 'N');
  b.bathroom('su1', 3600, 'E', 'N');
  b.furn('su2', 'desk', 90, 9200, GAP);
  b.furn('su2', 'officeChair', 0, 9650, 850);
  b.furn('su2', 'sofa', 90, GAP, GAP);
  b.furn('su1', 'bookshelf', 0, 7000, [GAP]);
  b.tag(['nu1', 'nu2'], 'bedroom', 'Upper north');
  b.tag(['su1', 'su2'], 'bedroom', 'Upper south');
  b.finishAll({ exterior: { id: 'fibre-cement', color: '#d9d3c7' }, floor: { id: 'vinyl-plank' }, roof: { id: 'membrane' } });
  b.finish(['w', 'e'], { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.finish(['nu1', 'su1'], { floor: { id: 'carpet' } });
  b.ground('grass');
  return b.d;
}

/**
 * Eight 40′ high cubes as a pinwheel square round a 24 × 24 ft courtyard: four arms, each two
 * boxes deep, every arm's inner box joined to the next. North: kitchen and dining; east (turned):
 * great room; south: main suite; west (turned): two bedrooms and a bath.
 */
function pinwheelGround(b: SampleBuilder, level: number, upper = false) {
  const L = b.lvl(level);
  const k = (id: string) => (upper ? `${id}u` : id);
  b.box(k('na'), level, '40hc', -2438, -7315, upper ? 'Upper north' : 'Kitchen');
  b.box(k('nb'), level, '40hc', -2438, -4877, upper ? 'Upper north, inner' : 'Dining');
  b.boxNS(k('ea'), level, '40hc', 7315, -2438, upper ? 'Upper east' : 'Great room');
  b.boxNS(k('eb'), level, '40hc', 4877, -2438, upper ? 'Upper east, inner' : 'Great room, courtyard side');
  b.box(k('sa'), level, '40hc', 2438, 7315, upper ? 'Upper south' : 'Main suite');
  b.box(k('sb'), level, '40hc', 2438, 4877, upper ? 'Upper south, inner' : 'Main suite, courtyard side');
  b.boxNS(k('wa'), level, '40hc', -7315, 2438, upper ? 'Upper west' : 'Bedrooms');
  b.boxNS(k('wb'), level, '40hc', -4877, 2438, upper ? 'Upper west, inner' : 'Hall and bath');
  for (const [a, c] of [
    ['na', 'nb'],
    ['ea', 'eb'],
    ['sa', 'sb'],
    ['wa', 'wb'],
    ['nb', 'eb'],
    ['eb', 'sb'],
    ['sb', 'wb'],
    ['wb', 'nb'],
  ] as const)
    b.join(k(a), k(c));
  void L;
}

/**
 * The pinwheel's west arm on either floor: a wall between the outer rooms and the hall with two
 * doors, a wall between the two rooms, the north one a bedroom, and a bathroom at the hall's south end.
 */
function pinwheelWest(b: SampleBuilder, level: string, outer: string, inner: string) {
  const between = b.wall(level, -8534, 2438, -6096, 2438);
  void between;
  const hall = b.wall(level, -6096, -3658, -6096, 8534);
  b.wallDoor(hall, 2900, 'S');
  b.wallDoor(hall, 8900, 'S');
  b.furn(outer, 'bedQueen', 0, GAP, GAP);
  b.furn(outer, 'nightstand', 0, 1544, GAP);
  b.furn(outer, 'closet', 0, GAP, 4300);
  const bath = b.wall(level, -6096, 6096, -3658, 6096);
  b.wallDoor(bath, 1185, 'S', 864, 'pocketDoor'); // slides to the wall's far end, clear of the toilet
  b.furn(inner, 'shower', 0, GAP + 51, [GAP]);
  b.furn(inner, 'toilet', 0, [TOILET_SIDE], [GAP]);
  b.furn(inner, 'vanitySmall', 90, GAP + 51, [2 * GAP + 914 + 50]);
}

function pinwheelFurnishGround(b: SampleBuilder, front = true) {
  const g = b.lvl(0);
  b.outdoor(g, 'patio', { minX: -3658, maxX: 3658, minY: -3658, maxY: 3658 });
  // north: front door, kitchen along the north wall, dining in nb
  if (front) b.opening('na', 'N', 1500, 'door');
  b.opening('na', 'N', -4500, 'window');
  b.opening('nb', 'S', 0, 'slidingDoor');
  b.kitchen('na', GAP, 'N');
  b.dining('nb', 3200, 579);
  // east (turned): great room
  b.opening('ea', 'E', -5500, 'window');
  b.opening('ea', 'E', 0, 'picWindow');
  b.opening('ea', 'N', 7315, 'window');
  b.opening('eb', 'W', 0, 'slidingDoor');
  b.furn('ea', 'sofa', 90, [GAP], 300);
  b.furn('ea', 'coffeeTable', 90, [GAP + 914 + 450], 750);
  b.furn('ea', 'armchair', 270, [GAP], 2750);
  b.furn('eb', 'tvStand', 90, GAP, 300);
  // south: main suite, bed in sa, bath at the east end
  b.opening('sa', 'S', 0, 'window');
  b.opening('sa', 'S', 6500, 'window');
  b.opening('sa', 'E', 7315, 'window');
  b.opening('sb', 'N', 0, 'slidingDoor');
  b.bedroom('sa', 2400, 'W', 'bedKing', 'N');
  b.bathroom('sb', 6300, 'E', 'S', 'pocketDoor');
  b.furn('sa', 'bookshelf', 0, 8700, [GAP]);
  b.furn('sa', 'armchair', 0, 10100, [GAP]);
  // west (turned): two bedrooms, the hall with the laundry and a bathroom at its end
  b.opening('wa', 'W', 0, 'window');
  b.opening('wa', 'W', 5300, 'window');
  b.opening('wa', 'S', -7315, 'window');
  b.opening('wb', 'E', 0, 'slidingDoor');
  pinwheelWest(b, g, 'wa', 'wb');
  b.furn('wa', 'bedQueen', 0, GAP, [GAP]);
  b.furn('wa', 'nightstand', 0, 1544, [GAP]);
  b.furn('wa', 'closet', 0, GAP, 6200);
  b.furn('wb', 'washer', 90, [GAP], 4900);
  b.furn('wb', 'dryer', 90, [GAP], 4900 + 701 + GAP);
  b.tag(['na', 'nb'], 'living', 'Kitchen and dining');
  b.tag(['ea', 'eb'], 'living', 'Great room');
  b.tag(['sa', 'sb'], 'bedroom', 'Main suite');
  b.tag(['wa', 'wb'], 'bedroom', 'Bedrooms');
}

function pinwheelEight(): Design {
  const b = new SampleBuilder('Pinwheel courtyard home (eight 40′ high cubes)');
  pinwheelGround(b, 0);
  pinwheelFurnishGround(b);
  b.finishAll({ exterior: { id: 'painted-steel', color: '#3c4a3e' }, floor: { id: 'hardwood' }, roof: { id: 'standing-seam', color: '#2b2f33' } });
  b.ground('grass');
  return b.d;
}

/** The pinwheel on two storeys: sixteen 40′ high cubes (about 5,100 sf), two interior stairs. */
function pinwheelSixteen(): Design {
  const b = new SampleBuilder('Two-storey pinwheel courtyard home (sixteen 40′ high cubes)', ['Ground', 'Upper']);
  pinwheelGround(b, 0);
  pinwheelFurnishGround(b);
  pinwheelGround(b, 1, true);
  const g = b.lvl(0);
  const u = b.lvl(1);
  // stairs: in the dining room (nb) rising west, and in the great room (eb) rising south
  b.stair(g, true, { minX: -1500, maxX: 2158, minY: -5935, maxY: -5021 }, 'W');
  b.stair(g, true, { minX: 3801, maxX: 4715, minY: -6500, maxY: -2842 }, 'S');
  // upper north: family room
  b.opening('nau', 'N', -4500, 'window');
  b.opening('nau', 'N', 1500, 'window');
  b.opening('nbu', 'S', 0, 'window');
  b.furn('nau', 'sofa', 0, 6000, GAP);
  b.furn('nau', 'armchair', 0, 8400, GAP);
  b.furn('nau', 'tvStand', 0, 6300, [GAP]);
  b.furn('nau', 'desk', 0, GAP, 350);
  b.furn('nau', 'officeChair', 0, 900, 800);
  b.furn('nau', 'bookshelf', 0, 3900, GAP);
  // upper east: two bedrooms in the outer box, the inner one is the hall
  b.opening('eau', 'E', -5500, 'window');
  b.opening('eau', 'E', 1500, 'window');
  b.opening('ebu', 'W', 0, 'window');
  const eh = b.wall(u, 6096, -8534, 6096, 3658);
  b.wallDoor(eh, 4900, 'N');
  b.wallDoor(eh, 7300, 'N');
  b.wall(u, 6096, -2438, 8534, -2438);
  b.furn('eau', 'bedTwin', 0, [GAP], GAP);
  b.furn('eau', 'nightstand', 0, [1200], GAP);
  b.furn('eau', 'closet', 0, [GAP], 2100);
  b.furn('eau', 'bedQueen', 0, [GAP], [GAP]);
  b.furn('eau', 'nightstand', 0, [1544], [GAP]);
  b.furn('eau', 'closet', 0, [GAP], [2700]);
  // upper south: main bedroom and bath
  b.opening('sau', 'S', 0, 'window');
  b.opening('sau', 'S', 6000, 'window');
  b.opening('sbu', 'N', 0, 'window');
  b.bedroom('sau', 2400, 'W', 'bedKing', 'N');
  b.bathroom('sbu', 6300, 'E', 'S', 'pocketDoor');
  b.furn('sau', 'loveseat', 90, [GAP], [GAP]);
  b.furn('sau', 'bookshelf', 0, 8700, [GAP]);
  // a reading corner past the stair
  b.furn('ebu', 'armchair', 90, GAP, 6700);
  b.furn('ebu', 'bookshelf', 90, GAP, 8800);
  // a games table by the north stair, a desk and a reading chair in the south gallery, linen and a seat in the west hall
  b.dining('nbu', 3200, 579);
  b.furn('sbu', 'desk', 90, 5200, GAP);
  b.furn('sbu', 'officeChair', 0, 5650, GAP + 762 + 60);
  b.furn('sbu', 'armchair', 0, 7100, GAP);
  b.furn('sbu', 'bookshelf', 0, 8200, GAP);
  b.furn('wbu', 'closet', 0, [GAP], 4900);
  b.furn('wbu', 'loveseat', 90, [GAP], 900);
  // upper west: a guest room and a study, and a bathroom over the one below
  b.opening('wau', 'W', 0, 'window');
  b.opening('wau', 'W', 5300, 'window');
  b.opening('wbu', 'E', 0, 'window');
  pinwheelWest(b, u, 'wau', 'wbu');
  b.furn('wau', 'desk', 90, 350, [GAP]);
  b.furn('wau', 'officeChair', 0, 800, [GAP + 762 + 60]);
  b.furn('wau', 'bookshelf', 90, GAP, 6300);
  b.tag(['nau', 'nbu', 'eau', 'ebu', 'sau', 'sbu', 'wau', 'wbu'], 'bedroom', 'Upper floor');
  b.finishAll({ exterior: { id: 'painted-steel', color: '#e8e4dc' }, floor: { id: 'laminate' }, roof: { id: 'membrane' } });
  b.ground('grass');
  return b.d;
}

/**
 * A great room two containers wide (owner request 2026-12-21: better living rooms and bathrooms):
 * sofa and TV facing across 3 m with armchairs either side, a spa bath with tub, shower and two
 * vanities beside the main bedroom.
 */
function greatRoomSpa(): Design {
  const b = new SampleBuilder('Great-room home with spa bath (three joined 40′ high cubes)');
  b.box('a', 0, '40hc', 0, 0, 'Main suite');
  b.box('b', 0, '40hc', 0, 2438, 'Kitchen and great room');
  b.box('c', 0, '40hc', 0, 4876, 'Dining, great room and bedroom');
  b.join('a', 'b');
  b.join('b', 'c');
  b.opening('a', 'N', -300, 'door');
  b.opening('a', 'N', -4300, 'window');
  b.opening('a', 'W', 0, 'window');
  b.opening('b', 'E', 2438, 'window');
  b.opening('c', 'E', 5400, 'window');
  b.opening('c', 'S', 1000, 'slidingDoor');
  b.opening('c', 'S', -4300, 'window');
  b.opening('c', 'W', 4876, 'window');
  // main suite: bedroom west, spa bath east, the entry hall between
  b.bedroom('a', -2400, 'W', 'bedKing', 'S');
  b.spaBath('a', 1800, 'E', 'S');
  // kitchen along b's north side from the west end; dining in c's middle
  b.kitchen('b', GAP, 'N');
  b.dining('c', 4220, 579);
  b.bedroom('c', -2400, 'W', 'bedQueen', 'N');
  // great room across b and c, east: TV on the suite's wall, sofa on the south wall facing it
  b.furn('b', 'tvStand', 0, [1390], GAP);
  b.furn('c', 'sofa', 0, [1085], [GAP]);
  b.furn('c', 'coffeeTable', 0, [1542], [GAP + 914 + 450]);
  b.furn('c', 'armchair', 90, [5952 - 1700 - 914], [1174], true);
  b.furn('c', 'armchair', 270, [GAP], [1174], true);
  b.furn('c', 'bookshelf', 0, [138], [GAP]);
  b.outdoor(b.lvl(0), 'deck', { minX: -1000, maxX: 4000, minY: 6095, maxY: 9143 });
  b.tag(['a', 'b', 'c'], 'living', 'Home');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#2f3e46' },
    floor: { id: 'hardwood' },
    interiorWalls: { id: 'drywall-painted', color: '#f4f1ea' },
    roof: { id: 'standing-seam', color: '#3f4238' },
  });
  b.ground('grass');
  return b.d;
}

export interface SampleDesign {
  id: string;
  name: string;
  description: string;
  build: () => Design;
}

export const DRAWN_SAMPLES: readonly SampleDesign[] = [
  {
    id: 'demonstration-home',
    name: 'Demonstration home',
    description:
      'Two storeys: joined kitchen, dining and living; a separate office; bedrooms and bath upstairs; interior and outdoor stairs, porch and roof deck.',
    build: demonstrationHome,
  },
  {
    id: 'garden-studio',
    name: 'Garden studio',
    description: 'One 20′ high cube: a bed, a kitchenette with stove and sink, and a shower room.',
    build: gardenStudio,
  },
  {
    id: 'one-bedroom',
    name: 'One-bedroom home',
    description: 'One 40′ high cube: bedroom, kitchen and living, bathroom.',
    build: oneBedroom,
  },
  {
    id: 'two-bedroom',
    name: 'Two-bedroom home',
    description: 'Two joined 40′ high cubes: kitchen, dining, bath, two bedrooms and living.',
    build: twoBedroom,
  },
  {
    id: 'three-bedroom',
    name: 'Three-bedroom family home',
    description:
      'Three joined 40′ high cubes: main bedroom with bath, kitchen, living and dining, two bedrooms and laundry.',
    build: threeBedroom,
  },
  {
    id: 'townhouse',
    name: 'Stacked townhouse',
    description: 'Two stacked 40′ high cubes with an interior stair: living and bath below, bedroom and study above.',
    build: townhouse,
  },
  {
    id: 'courtyard',
    name: 'Courtyard pavilions',
    description: 'Two separate 40′ high cubes facing each other across a courtyard deck.',
    build: courtyard,
  },
  {
    id: 'office-guest',
    name: 'Home office and guest suite',
    description: 'Two separate 20′ high cubes with a deck between them.',
    build: officeAndGuest,
  },
  {
    id: 'cantilever',
    name: 'Cantilevered two-storey',
    description:
      'An upper bedroom with its own shower room, cantilevered 3 m past the box below and reached by an outdoor stair. Cantilevers need an engineer.',
    build: cantilever,
  },
  {
    id: 'large-residence',
    name: 'Large residence',
    description:
      'Six 40′ high cubes on two floors: open ground floor with guest room, three bedrooms and a bath upstairs.',
    build: largeResidence,
  },
  {
    id: 'workshop-cabin',
    name: 'Workshop and cabin',
    description: 'A 40′ standard workshop and a 20′ standard cabin with a kitchenette and shower room around a patio.',
    build: workshopCabin,
  },
  {
    id: 'tiny-home',
    name: 'Tiny home',
    description: 'One 20′ standard: twin bed, desk, galley kitchen and a shower room.',
    build: tinyHome,
  },
  {
    id: 'backyard-adu',
    name: 'Backyard ADU',
    description: 'One 40′ high cube with a covered porch: bedroom, kitchen, laundry, living and bath.',
    build: backyardAdu,
  },
  {
    id: 'l-shaped',
    name: 'L-shaped home',
    description:
      'A 40′ and two 20′ high cubes joined in an L around a deck: kitchen, living, dining, two bedrooms and a bath.',
    build: lShapedHome,
  },
  {
    id: 'u-shaped-courtyard',
    name: 'U-shaped courtyard home',
    description:
      'A 40′ high cube with four 10′ high cubes forming a U around a courtyard deck: living, bedroom, bath, laundry and study.',
    build: uShapedCourtyard,
  },
  {
    id: 'guest-house',
    name: 'Main house and guest house',
    description:
      'A one-bedroom 40′ house and a 20′ guest house sharing a large deck (pool-deck style; no pool is modelled).',
    build: guestHouse,
  },
  {
    id: 'side-by-side-duplex',
    name: 'Side-by-side duplex',
    description: 'Two one-bedroom units in two 40′ high cubes placed side by side (not joined), entered from opposite sides.',
    build: sideBySideDuplex,
  },
  {
    id: 'four-bedroom-ranch',
    name: 'Four-bedroom single-storey home',
    description: 'Four joined 40′ high cubes on one floor: four bedrooms, two baths, kitchen, dining, living and laundry.',
    build: fourBedroomRanch,
  },
  {
    id: 'stacked-duplex',
    name: 'Stacked duplex',
    description:
      'Two storeys, two units: a one-bedroom unit on each floor; the upper unit has its own outdoor stair and landing.',
    build: stackedDuplex,
  },
  {
    id: 'live-work',
    name: 'Live-work shop and apartment',
    description:
      'Two storeys: a shop or studio with a washroom below, a one-bedroom apartment above reached by an outdoor stair.',
    build: liveWork,
  },
  {
    id: 'roof-terrace',
    name: 'Two-storey home with roof terrace',
    description:
      'Two joined 40′ high cubes below, one 40′ suite above opening onto a roof deck; interior stair. Roof decks need an engineer.',
    build: roofTerrace,
  },
  {
    id: 'family-four-bedroom',
    name: 'Four-bedroom two-storey family home',
    description:
      'Four 40′ high cubes on two floors: kitchen, dining, living and guest room below; three bedrooms and a bath above.',
    build: familyFourBedroom,
  },
  {
    id: 'cantilever-studio',
    name: 'Cantilevered studio',
    description:
      'A 40′ studio over a 20′ entry, cantilevered 3 m at each end, with an interior stair. Cantilevers need an engineer.',
    build: cantileverStudio,
  },
  {
    id: 'cabin-loft',
    name: 'Cabin with sleeping loft',
    description: 'Two stacked 20′ standard boxes: cabin below, bedroom loft with its own shower room above, reached by an outdoor stair and landing.',
    build: cabinLoft,
  },
  {
    id: 'long-house-45',
    name: 'Two-storey long house (45′)',
    description: 'Two stacked 45′ high cubes with an interior stair: living, kitchen and bath below; study, bedroom and bath above.',
    build: longHouse,
  },
  {
    id: 'studio-roof-deck',
    name: 'Studio over living with roof deck',
    description:
      'A 40′ high cube below, a 20′ bedroom studio with its own shower room above beside a roof deck, reached by an outdoor stair. Roof decks need an engineer.',
    build: studioOverLiving,
  },
  {
    id: 'three-storey',
    name: 'Three-storey home',
    description:
      'Six 40′ high cubes on three floors with two interior stairs: living and guest room, two bedrooms, main suite and lounge.',
    build: threeStoreyTower,
  },
  {
    id: 'three-storey-terrace',
    name: 'Three-storey home with terrace',
    description:
      'Five 40′ high cubes on three floors: office, laundry and guest suite; kitchen and living; main bedroom opening onto a terrace.',
    build: terraceTower,
  },
  {
    id: 'courtyard-six',
    name: 'Courtyard home (6 containers)',
    description:
      'Six 40′ high cubes (about 1,900 sf) round a 24 × 40 ft courtyard deck: kitchen, dining and living to the north, the main suite to the west, a study and library to the east leading to two bedrooms, family room and bath to the south.',
    build: courtyardSix,
  },
  {
    id: 'courtyard-six-three',
    name: 'Courtyard home, three bedrooms (6 containers)',
    description:
      'Six 40′ high cubes round a courtyard, every room reached indoors: a private main suite with wardrobes and its own bath to the west, two bedrooms, a bathroom and a laundry and utility room along a hall to the south, and a study in the gallery to the east. Doorways join the wings, so more of the steel walls stays.',
    build: () => courtyardSixPlanned(3),
  },
  {
    id: 'courtyard-six-four',
    name: 'Courtyard home, four bedrooms (6 containers)',
    description:
      'The same home with a fourth bedroom in place of the utility room; laundry and water heater stand along the gallery. The bedrooms are a little narrower than with three, and there is no study.',
    build: () => courtyardSixPlanned(4),
  },
  {
    id: 'pinwheel-eight',
    name: 'Pinwheel courtyard home (8 containers)',
    description:
      'Eight 40′ high cubes (about 2,600 sf) as a pinwheel square, each arm two boxes deep, round a 24 × 24 ft courtyard: kitchen and dining, great room, main suite, two bedrooms and two baths.',
    build: pinwheelEight,
  },
  {
    id: 'courtyard-ten',
    name: 'Two-storey courtyard home (10 containers)',
    description:
      'The six-box courtyard home with four more upstairs over the north and south wings (about 3,200 sf), reached by two interior stairs: three more bedrooms, a lounge and two baths.',
    build: courtyardTen,
  },
  {
    id: 'pinwheel-sixteen',
    name: 'Two-storey pinwheel courtyard home (16 containers)',
    description:
      'The pinwheel home on two storeys: sixteen 40′ high cubes, about 5,100 sf, seven bedrooms and four baths, with two interior stairs. Large spans and stacked joins need an engineer.',
    build: pinwheelSixteen,
  },
  {
    id: 'great-room-spa',
    name: 'Great-room home with spa bath',
    description:
      'Three joined 40′ high cubes: a great room two containers wide (sofa, TV, armchairs), kitchen and dining, a main suite with a spa bath (tub, shower, two vanities) and a second bedroom.',
    build: greatRoomSpa,
  },
];

/**
 * Validation project of the construction estimating directive (owner, 2026-12-18 §19): six 40′
 * high cubes round an open courtyard, before openings. Two parallel containers on the left, two on
 * the right (length north–south), one across the front (south) and one across the rear (north).
 * Exact 40hc sizes (12,192 × 2,438 × 2,896 mm). The courtyard is x −6,096…6,096,
 * y −3,658…3,658 (40 × 24 ft); overall 21,944 × 12,192 mm (about 72 × 40 ft). Not one of the
 * Samples: it has no doors or furniture, only the shell the directive's figures describe.
 */
export function validationCourtyardSix(now = new Date()): Design {
  const b = new SampleBuilder('Validation: courtyard of six 40′ high cubes', ['Ground'], now);
  b.boxNS('left-outer', 0, '40hc', -9753, 0, 'Left, outer');
  b.boxNS('left-inner', 0, '40hc', -7315, 0, 'Left, inner');
  b.boxNS('right-inner', 0, '40hc', 7315, 0, 'Right, inner');
  b.boxNS('right-outer', 0, '40hc', 9753, 0, 'Right, outer');
  b.box('front', 0, '40hc', 0, 4877, 'Front');
  b.box('rear', 0, '40hc', 0, -4877, 'Rear');
  return b.d;
}
