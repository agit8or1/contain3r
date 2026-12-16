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
import type { Design, Entity, Rotation, Side, SpaceUse } from './types.js';

/** Finished lining inside the steel (render3d shell.ts LINING_MM); the clear room is inset by it. */
const LINING_MM = 64;
/** Gap kept between furniture and walls or other furniture. */
const GAP = 10;

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
/** A coordinate inside a room: a number is measured from the room's min side, [n] from its max side. */
export type At = number | [number];
type Dir = 'N' | 'E' | 'S' | 'W';

/** Builds a design from containers placed at rotation 0 (length along x). */
export class SampleBuilder {
  readonly d: Design;
  private n = 0;
  private readonly boxes = new Map<string, { level: string; spec: SpecId; cx: number; cy: number }>();

  constructor(name: string, levelNames: readonly string[] = ['Ground'], now = new Date()) {
    this.d = emptyDesign(name, now);
    this.d.levels = levelNames.map((nm, i) => ({ id: i === 0 ? 'ground' : `level-${i + 1}`, name: nm }));
  }

  lvl(i: number): string {
    return this.d.levels[i]!.id;
  }
  private add(e: Entity): string {
    if (this.d.entities[e.id]) throw new Error(`duplicate id ${e.id}`);
    this.d.entities[e.id] = e;
    return e.id;
  }
  private next(p: string) {
    return `${p}-${++this.n}`;
  }

  box(id: string, level: number, spec: SpecId, cx: number, cy: number, label?: string): string {
    this.boxes.set(id, { level: this.lvl(level), spec, cx, cy });
    return this.add({
      id,
      levelId: this.lvl(level),
      kind: 'container',
      spec,
      cx,
      cy,
      rot: 0,
      ...(label ? { label } : {}),
    });
  }
  join(a: string, b: string): string {
    return this.add({
      id: `join-${a}-${b}`,
      levelId: this.boxes.get(a)!.level,
      kind: 'join',
      a,
      b,
      status: 'preliminary-engineering',
    });
  }
  levelOf(box: string): string {
    return this.boxes.get(box)!.level;
  }
  ext(box: string): Rect {
    const b = this.boxes.get(box)!;
    const s = CONTAINER_SPECS[b.spec].external;
    return {
      minX: b.cx - s.lengthMm / 2,
      maxX: b.cx + s.lengthMm / 2,
      minY: b.cy - s.widthMm / 2,
      maxY: b.cy + s.widthMm / 2,
    };
  }
  /** The clear room inside the lining. */
  room(box: string): Rect {
    const b = this.boxes.get(box)!;
    const s = CONTAINER_SPECS[b.spec].interior;
    const hx = s.lengthMm / 2 - LINING_MM;
    const hy = s.widthMm / 2 - LINING_MM;
    return { minX: b.cx - hx, maxX: b.cx + hx, minY: b.cy - hy, maxY: b.cy + hy };
  }

  /** An opening on a container side, centred at the world coordinate `at` along that side. */
  opening(box: string, side: Side, at: number, type: OpeningType = 'door', widthMm?: number): string {
    const r = this.ext(box);
    const offsetMm = side === 'N' ? at - r.minX : side === 'E' ? at - r.minY : side === 'S' ? r.maxX - at : r.maxY - at;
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
    });
  }

  /** Plan size of a furniture item at a rotation. */
  static furnSize(type: FurnitureType, rot: Rotation): { x: number; y: number } {
    const f = FURNITURE_DEFS[type];
    return rot === 90 || rot === 270 ? { x: f.depthMm, y: f.widthMm } : { x: f.widthMm, y: f.depthMm };
  }
  /** Furniture in a container's room, its corner `ax`, `ay` from the room's sides (see At). */
  furn(box: string, type: FurnitureType, rot: Rotation, ax: At, ay: At): string {
    const r = this.room(box);
    const s = SampleBuilder.furnSize(type, rot);
    const x0 = typeof ax === 'number' ? r.minX + ax : r.maxX - ax[0] - s.x;
    const y0 = typeof ay === 'number' ? r.minY + ay : r.maxY - ay[0] - s.y;
    return this.add({
      id: this.next(type),
      levelId: this.levelOf(box),
      kind: 'furniture',
      type,
      cx: Math.round(x0 + s.x / 2),
      cy: Math.round(y0 + s.y / 2),
      rot,
    });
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

  // ---- room kits ----------------------------------------------------------------------------

  /**
   * A wall across a container at x = wallX with a 34" door at the container's centre line, the
   * room on the `into` side. `close` adds a wall along that long side of the container (towards
   * a joined neighbour) from the cross wall to the container's end. Returns the room's length.
   */
  private partition(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S', doorAt = 0.5): number {
    const e = this.ext(box);
    const lv = this.levelOf(box);
    const w = this.wall(lv, wallX, e.minY, wallX, e.maxY);
    this.wallDoor(w, (e.maxY - e.minY) * doorAt, into === 'E' ? 'N' : 'S');
    if (close) {
      const y = close === 'N' ? e.minY : e.maxY;
      this.wall(lv, wallX, y, into === 'E' ? e.maxX : e.minX, y);
    }
    const r = this.room(box);
    return into === 'E' ? r.maxX - wallX - 51 : wallX - 51 - r.minX;
  }

  /** Bathroom at one end of a container: toilet, shower and (when it fits) a vanity. */
  bathroom(box: string, wallX: number, into: 'E' | 'W', close?: 'N' | 'S') {
    const len = this.partition(box, wallX, into, close);
    const far = (n: number): At => (into === 'E' ? [n] : n);
    this.furn(box, 'toilet', 0, far(GAP), GAP);
    this.furn(box, 'shower', 0, far(GAP), [GAP]);
    if (len >= 851 + 1219 + 548) this.furn(box, 'vanity', 90, far(2 * GAP + 518 + 20), GAP);
  }

  /** Bedroom at one end of a container: bed against the end wall, nightstand, closet when it fits. */
  bedroom(box: string, wallX: number, into: 'E' | 'W', bed: FurnitureType = 'bedQueen', close?: 'N' | 'S') {
    const len = this.partition(box, wallX, into, close);
    const far = (n: number): At => (into === 'E' ? [n] : n);
    const b = SampleBuilder.furnSize(bed, 90);
    this.furn(box, bed, 90, far(GAP), GAP);
    if (b.y + 518 + 3 * GAP <= this.room(box).maxY - this.room(box).minY)
      this.furn(box, 'nightstand', 0, far(GAP), [GAP]);
    if (len >= 851 + b.x + 2 * GAP + 610) this.furn(box, 'closet', 0, far(2 * GAP + b.x), GAP);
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
  b.furn('a', 'island', 0, 1800, 1350);
  b.dining('a', 6600, 579);
  b.bathroom('a', 3500, 'E', 'S');
  // living: interior stair along the south wall rising west to the upper floor
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.furn('b', 'sofa', 0, 9580, [GAP]);
  b.furn('b', 'coffeeTable', 0, 10040, 650);
  b.furn('b', 'tvStand', 0, 9890, GAP + 50);
  b.furn('b', 'armchair', 0, 8300, 700);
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
  b.furn('f', 'bathtub', 90, [GAP], [GAP]);
  b.furn('f', 'toilet', 0, [GAP], GAP);
  b.furn('f', 'vanity', 90, [538], GAP);
  b.tag(['a', 'b'], 'living', 'Kitchen, dining and living');
  b.tag(['d'], 'office', 'Office');
  b.tag(['e', 'f'], 'bedroom', 'Bedrooms and bath');
  return b.d;
}

function gardenStudio(): Design {
  const b = new SampleBuilder('Garden studio (20′ high cube)');
  b.box('s', 0, '20hc', 0, 0, 'Studio');
  b.opening('s', 'S', 600, 'door');
  b.opening('s', 'N', -1600, 'window');
  b.opening('s', 'W', 0, 'window');
  b.kitchen('s', GAP, 'N', ['counter', 'fridge']);
  b.furn('s', 'bedQueen', 90, GAP, [GAP]);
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
  b.furn('a', 'sofa', 0, 3700, [GAP]);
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
  b.opening('b', 'S', 0, 'slidingDoor');
  b.opening('b', 'S', -4500, 'window');
  b.opening('b', 'S', 4500, 'window');
  b.kitchen('a', GAP, 'N');
  b.dining('a', 6100, 579);
  b.bathroom('a', 3600, 'E', 'S');
  b.bedroom('b', -2400, 'W', 'bedQueen', 'N');
  b.bedroom('b', 2400, 'E', 'bedTwin', 'N');
  b.furn('b', 'sofa', 0, 4700, [GAP + 900]);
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
  b.furn('b', 'sofa', 0, 4200, 700);
  b.furn('b', 'tvStand', 0, 3700 + 300, [GAP]);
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
  b.opening('a', 'N', 1000, 'door');
  b.opening('a', 'N', 2500, 'window');
  b.opening('a', 'S', 2000, 'window');
  b.opening('b', 'N', -4500, 'window');
  b.opening('b', 'N', 4500, 'window');
  b.stair(g, true, { minX: -4000, maxX: 0, minY: -1102, maxY: -202 }, 'W');
  b.kitchen('a', 6100, 'S', ['fridge', 'counter']);
  b.furn('a', 'sofa', 90, GAP, GAP);
  b.bathroom('a', 3600, 'E');
  b.furn('b', 'desk', 90, GAP, [GAP]);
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
  b.living('a', 7000, 'S', false);
  b.bedroom('b', -2400, 'W', 'bedQueen');
  b.bathroom('b', 3600, 'E');
  b.furn('b', 'desk', 0, 4800, [GAP]);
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
  b.opening('a', 'S', 0, 'door');
  b.opening('a', 'N', -3500, 'window');
  b.opening('a', 'S', -4000, 'largeWindow');
  b.kitchen('a', GAP, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('a', 'sofa', 0, 7000, [GAP]);
  b.bathroom('a', 3600, 'E');
  // outdoor stair along the north face to a landing at the upper door
  b.stair(g, false, { minX: 3500, maxX: 7500, minY: -2119, maxY: -1219 }, 'E');
  b.outdoor(u, 'deck', { minX: 7500, maxX: 9096, minY: -2419, maxY: -1219 });
  b.opening('b', 'N', 8300, 'door');
  b.opening('b', 'S', 3000, 'picWindow');
  b.bedroom('b', 6000, 'W', 'bedQueen');
  b.furn('b', 'desk', 90, 6000, [GAP]);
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
  b.opening('c', 'S', 2000, 'slidingDoor');
  b.opening('a', 'N', -4000, 'largeWindow');
  b.opening('c', 'S', -4000, 'largeWindow');
  b.opening('d', 'N', -4500, 'window');
  b.opening('d', 'N', 4500, 'window');
  b.opening('f', 'S', -4500, 'window');
  b.opening('f', 'S', 4500, 'window');
  // ground: kitchen and dining (a), living with the stair (b), guest room, bath and living (c)
  b.kitchen('a', 6950, 'N', ['fridge', 'counter', 'stove', 'sink']);
  b.furn('a', 'island', 0, 7400, 1350);
  b.dining('a', 1700, 579);
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.furn('b', 'sofa', 0, 6500, 700);
  b.furn('b', 'armchair', 0, 9500, 700);
  b.bedroom('c', -2400, 'W', 'bedQueen', 'N');
  b.bathroom('c', 3600, 'E', 'N');
  b.furn('c', 'sofa', 0, 4000, [GAP]);
  // upper: three bedrooms and a bath around the hall over b
  b.bedroom('d', -2400, 'W', 'bedKing', 'S');
  b.bedroom('d', 2400, 'E', 'bedQueen', 'S');
  b.furn('d', 'desk', 90, 4100, GAP);
  b.bedroom('f', 2400, 'E', 'bedTwin', 'N');
  b.bathroom('f', -2400, 'W', 'N');
  b.furn('e', 'bookshelf', 0, 7000, GAP);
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
  b.opening('c', 'N', -1500, 'door');
  b.opening('c', 'S', 0, 'window');
  b.furn('w', 'counter', 0, GAP, GAP);
  b.furn('w', 'counter', 0, 2448 + GAP, GAP);
  b.furn('w', 'bookshelf', 0, 5000, GAP);
  b.furn('w', 'filingCab', 0, 6000, GAP);
  b.furn('w', 'desk', 0, [GAP], 300);
  b.furn('c', 'bedTwin', 90, [GAP], GAP);
  b.furn('c', 'armchair', 0, GAP, [GAP]);
  b.furn('c', 'stove', 0, 1100, [GAP]);
  b.tag(['w'], 'utility', 'Workshop');
  b.tag(['c'], 'bedroom', 'Cabin');
  return b.d;
}

export interface SampleDesign {
  id: string;
  name: string;
  description: string;
  build: () => Design;
}

export const SAMPLE_DESIGNS: readonly SampleDesign[] = [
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
    description: 'One 20′ high cube: kitchenette, bed and a shower room.',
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
      'An upper bedroom box cantilevered 3 m past the one below, reached by an outdoor stair. Cantilevers need an engineer.',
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
    description: 'A 40′ standard workshop and a 20′ standard cabin around a patio.',
    build: workshopCabin,
  },
];

/** A fresh copy of a sample (new design id and dates). */
export function sampleDesign(id: string, now = new Date()): Design | null {
  const s = SAMPLE_DESIGNS.find((x) => x.id === id);
  if (!s) return null;
  const d = s.build();
  d.createdAt = d.updatedAt = now.toISOString();
  return d;
}
