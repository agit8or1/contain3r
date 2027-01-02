/**
 * Does a design work on foot and as a home? Checks promoted from the sample and wizard tests to the
 * plan check (owner request 2026-12-23): what the walker can reach with every door open, furniture
 * through walls, stairs or door leaves, and rooms that make no sense. Pure; drawn geometry only.
 */
import { isBedroomUse, OPENING_DEFS, isSiteItem, containerDims, doorOperation, levelElevationsMm, openingFrame, type Design, type Entity, type FurnitureEntity, type OpeningEntity } from '@contain3r/model/v4';
import { buildingsOf, containerRect, detectRooms, detectSpaces, entityRect, openingHost, openingPlacement, type Room } from '@contain3r/geometry';
import { roomMix, roomOf } from '@contain3r/engine';
import { DEFAULT_WALK, buildCollisionWorld, findStart, startPlaces, onBox, type Collider, type CollisionWorld } from './walk.js';

/** a room this large has a use, or it is empty */
export const LARGE_ROOM_MM2 = 25e6;
/** what a room can be for, by the thing nobody does it without */
export const ROOM_USES: readonly RegExp[] = [/^(sofa|loveseat|sectional|theaterSeats)/, /^(diningTable|barStool)/, /^stove$/, /^(bed|crib)/, /^desk/, /^(washer|dryer)$/, /^(toilet|shower|bathtub)/, /^(closet|bookshelf|pantry|storageShelves|filingCab|gunSafe)/];

export interface HomeProblem {
  text: string;
  /** the room it is about; null for the whole home */
  room: Room | null;
  /** its name, where the text has numbers in it that change */
  rule?: string;
}

const SOLID = new Set(['container', 'frame', 'lining', 'trim', 'door', 'window', 'wall', 'stair', 'furniture']);

function overlaps(a: Collider, b: Collider) {
  const e = 1; // touching is fine
  return (
    a.minX < b.maxX - e &&
    b.minX < a.maxX - e &&
    a.minZ < b.maxZ - e &&
    b.minZ < a.maxZ - e &&
    a.y0 < b.y1 - e &&
    b.y0 < a.y1 - e
  );
}

export function allDoors(d: Design) {
  return new Set(
    Object.values(d.entities)
      .filter((e) => e.kind === 'opening' && (doorOperation(e.type) !== null || e.type === 'cutout'))
      .map((e) => e.id),
  );
}

/** ground walked around the containers when only the inside is asked for, mm: the way in by a door, and past what stands before it */
const AROUND_MM = 600;
/**
 * Breadth-first search over a plan grid: where can the walker stand, starting from findStart? With `inside`, only the
 * containers and the ground close around them, and from every spot a walk with larger steps has reached already.
 */
export const reachable = (w: CollisionWorld, d: Design, gridMm = 125, inside?: readonly Stood[]): Stood[] => explore(w, d, gridMm, inside).out;
type Stood = { x: number; z: number; feet: number };
interface Explored {
  out: Stood[];
  /** what is reached besides once these items are gone; null when the walk has to be done anew to know */
  besides(ids: readonly string[]): Stood[] | null;
}
function explore(w: CollisionWorld, d: Design, gridMm: number, inside?: readonly Stood[]): Explored {
  const p = DEFAULT_WALK;
  const s = findStart(w, d);
  // past everything solid the ground is open all the way round: a strip of it is enough to walk about
  // the garden is not walked: trees and fences still stand in the way, and there is room to go round them
  const garden = (id: string) => { const e = d.entities[id]; return !!e && isSiteItem(e); };
  const OPEN = [...w.entityIds()].some(garden) ? 3000 : 1500;
  let [minX, maxX, minZ, maxZ] = [s.x, s.x, s.z, s.z];
  for (const id of w.entityIds())
    if (!garden(id)) for (const c of w.colliders(id)) {
      minX = Math.min(minX, c.minX);
      maxX = Math.max(maxX, c.maxX);
      minZ = Math.min(minZ, c.minZ);
      maxZ = Math.max(maxZ, c.maxZ);
    }
  minX -= OPEN;
  maxX += OPEN;
  minZ -= OPEN;
  maxZ += OPEN;
  // the solids near each spot of the walk, and near the points halfway between two spots, found once:
  // most spots are open ground with nothing near them
  const half = gridMm / 2;
  const r = p.radiusMm;
  const i0 = Math.ceil((minX - s.x) / half) - 2;
  const j0 = Math.ceil((minZ - s.z) / half) - 2;
  const W = Math.floor((maxX - s.x) / half) - i0 + 3;
  const H = Math.floor((maxZ - s.z) / half) - j0 + 3;
  // which solids: thousands of spots have the same few beside them, so each different list is kept once, by number
  const lists: Collider[][] = [[]];
  const near = new Int32Array(W * H);
  /** spots that are left out: far from the home, when only the inside is asked for */
  const beyond = inside ? new Uint8Array(W * H).fill(1) : null;
  if (beyond)
    for (const e of Object.values(d.entities)) {
      if (e.kind !== 'container') continue;
      const q = containerRect(e);
      const [x0, x1] = [Math.max(0, Math.floor((q.minX - AROUND_MM - s.x) / half) - i0), Math.min(W - 1, Math.ceil((q.maxX + AROUND_MM - s.x) / half) - i0)];
      const [z0, z1] = [Math.max(0, Math.floor((q.minY - AROUND_MM - s.z) / half) - j0), Math.min(H - 1, Math.ceil((q.maxY + AROUND_MM - s.z) / half) - j0)];
      for (let j = z0; j <= z1; j++) beyond.fill(0, j * W + x0, j * W + x1 + 1);
    }
  for (const id of w.entityIds())
    for (const c of w.colliders(id)) {
      /** the list with this solid added, by the number of the list without it */
      const withIt = new Map<number, number>();
      let [last, lastWith] = [-1, -1];
      const square = Math.abs(c.s) < 1e-9 || Math.abs(c.c) < 1e-9;
      const [x0, x1] = [Math.max(0, Math.floor((c.minX - r - s.x) / half) - i0), Math.min(W - 1, Math.ceil((c.maxX + r - s.x) / half) - i0)];
      const [z0, z1] = [Math.max(0, Math.floor((c.minZ - r - s.z) / half) - j0), Math.min(H - 1, Math.ceil((c.maxZ + r - s.z) / half) - j0)];
      for (let j = z0; j <= z1; j++)
        for (let i = x0; i <= x1; i++) {
          if ((i + i0) & 1 && (j + j0) & 1) continue; // never stood on and never passed
          const k = j * W + i;
          if (beyond && beyond[k]) continue;
          const x = s.x + (i + i0) * half;
          const z = s.z + (j + j0) * half;
          // well inside its box, as most spots over a floor are, there is no distance to measure
          if (!(square && x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) && !onBox(c, x, z, r)) continue;
          const n = near[k]!;
          if (n !== last) {
            last = n;
            lastWith = withIt.get(n) ?? -1;
            if (lastWith < 0) withIt.set(n, (lastWith = lists.push([...lists[n]!, c]) - 1));
          }
          near[k] = lastWith;
        }
    }
  // spots as numbers in the grid of half steps, which has a margin all round: no spot walked on is at its edge
  const xOf = (k: number) => s.x + ((k % W) + i0) * half;
  const zOf = (k: number) => s.z + (Math.floor(k / W) + j0) * half;
  const blocked = (cs: readonly Collider[], feet: number) => {
    for (const c of cs) if (c.y1 > feet + p.stepMm && c.y0 < feet + p.heightMm) return true;
    return false;
  };
  /** walk on from `spots`, past the solids of `gone`; `seen` is what was walked before, by height */
  const flood = (spots: number[], feets: number[], seen: Map<number, Uint8Array>, gone: ReadonlySet<string> | null) => {
    // the same lists come back at thousands of spots: what each means for a walker at a height is worked out once
    const there = gone ? lists.map((l) => (l.some((c) => gone.has(c.entityId)) ? l.filter((c) => !gone.has(c.entityId)) : l)) : lists;
    const heights = new Map<number, { stand: Float64Array; head: Uint8Array }>();
    const at = (feet: number) => {
      let h = heights.get(feet);
      if (!h) heights.set(feet, (h = { stand: new Float64Array(lists.length).fill(NaN), head: new Uint8Array(lists.length) }));
      return h;
    };
    /** where the feet are after a step from `was` onto a spot with these solids; -1 when there is no room */
    const stand = (n: number, was: number, memo: Float64Array) => {
      const known = memo[n]!;
      if (!Number.isNaN(known)) return known;
      let feet = 0;
      for (const q of there[n]!) if (q.y1 <= was + p.stepMm && q.y1 > feet) feet = q.y1;
      return (memo[n] = blocked(there[n]!, feet) ? -1 : feet);
    };
    const headRoom = (n: number, feet: number, memo: Uint8Array) => (memo[n] ||= blocked(there[n]!, feet) ? 2 : 1) === 1;
    const visit = (k: number, feet: number) => {
      const f = Math.round(feet / 40);
      let m = seen.get(f);
      if (!m) seen.set(f, (m = new Uint8Array(W * H)));
      if (m[k]) return false;
      m[k] = 1;
      return true;
    };
    const out: Stood[] = [];
    spots.forEach((k, i) => visit(k, feets[i]!));
    const steps = [1, -1, W, -W];
    while (spots.length) {
      const c = spots.pop()!;
      const was = feets.pop()!;
      out.push({ x: xOf(c), z: zOf(c), feet: was });
      const here = at(was);
      for (const step of steps) {
        const k = c + 2 * step;
        const x = xOf(k);
        const z = zOf(k);
        if (x < minX || x > maxX || z < minZ || z > maxZ || (beyond && beyond[k])) continue;
        const feet = stand(near[k]!, was, here.stand);
        if (feet < 0) continue;
        // head room over the whole move (a ceiling between the two points)
        if (!(feet > was ? headRoom(near[c + step]!, feet, at(feet).head) : headRoom(near[c + step]!, was, here.head))) continue;
        if (visit(k, feet)) {
          spots.push(k);
          feets.push(feet);
        }
      }
    }
    return out;
  };
  const spotOf = (q: Stood) => (Math.round((q.z - s.z) / half) - j0) * W + Math.round((q.x - s.x) / half) - i0;
  const seen = new Map<number, Uint8Array>();
  // of a walk with larger steps, the spots that are spots of this one too
  const from = (inside ?? []).filter((q) => !(((q.x - s.x) / half) % 2 || ((q.z - s.z) / half) % 2 || beyond![spotOf(q)]));
  const out = flood([-j0 * W - i0, ...from.map(spotOf)], [s.feet, ...from.map((q) => q.feet)], seen, null);
  return {
    out,
    besides(ids) {
      const cs = ids.flatMap((id) => [...w.colliders(id)]);
      // the walk could start elsewhere, or be over other ground
      const reach = r + 2 * gridMm;
      const beside = (c: Collider, x: number, z: number) => x > c.minX - reach && x < c.maxX + reach && z > c.minZ - reach && z < c.maxZ + reach;
      if (cs.some((c) => c.minX - OPEN <= minX || c.maxX + OPEN >= maxX || c.minZ - OPEN <= minZ || c.maxZ + OPEN >= maxZ)) return null;
      for (const q of startPlaces(d)) if (cs.some((c) => beside(c, q.x, q.z))) return null;
      // taking something away only opens ways: the walk goes on from the spots around it
      const edge = out.filter((q) => cs.some((c) => beside(c, q.x, q.z)));
      // but one that is low enough to step on from there carries the walk
      if (edge.some((q) => cs.some((c) => c.y1 > q.feet - 1 && c.y1 <= q.feet + p.stepMm && beside(c, q.x, q.z)))) return null;
      const more = flood(edge.map(spotOf), edge.map((q) => q.feet), new Map([...seen].map(([f, m]) => [f, m.slice()])), new Set(ids));
      return more.filter((q) => !seen.get(Math.round(q.feet / 40))?.[spotOf(q)]);
    },
  };
}

/**
 * Where containers are joined, the bottom rails stay in the floor, their tops a little above the plywood: the
 * floor is levelled over them (the floor bridge of the foundation design), so things stand across the line.
 * Posts and walls are higher and stay in the way.
 */
const LEVELLED_MM = 25;
/** Furniture that overlaps a wall, stair, open door leaf or other furniture ("a × b (bucket)"). */
export function furnitureClashes(d: Design): string[] {
  const w = buildCollisionWorld(d, { openDoors: allDoors(d), guards: true });
  const bad: string[] = [];
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'furniture') continue;
    for (const c of w.colliders(e.id))
      for (const o of w.query((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2, Math.max(c.maxX - c.minX, c.maxZ - c.minZ)))
        if (o.entityId !== e.id && SOLID.has(o.bucket) && !(o.bucket === 'frame' && o.y1 - c.y0 <= LEVELLED_MM) && overlaps(c, o)) bad.push(`${e.id} × ${o.entityId} (${o.bucket})`);
  }
  return bad;
}

/** A sliding or French door to the outside gives daylight and a way out like a window. */
const glassDoor = (d: Design, o: OpeningEntity) => (o.type === 'slidingDoor' || o.type === 'frenchDoor') && o.hostId !== null && d.entities[o.hostId]?.kind === 'container';

/** Beds in a room without a window: no window of the container is in a straight line, clear of walls. */
export function bedsWithoutWindow(d: Design): string[] {
  const es = Object.values(d.entities);
  const side = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
  return es.flatMap((b) => {
    if (b.kind !== 'furniture' || !b.type.startsWith('bed')) return [];
    const seen = es.some((o) => {
      if (o.kind !== 'opening' || o.hostId === null || o.levelId !== b.levelId || (OPENING_DEFS[o.type].kind !== 'window' && !glassDoor(d, o))) return false;
      const p = openingFrame(d, o)!;
      const x = p.cx - p.nx * 200;
      const y = p.cy - p.ny * 200;
      if (Math.hypot(x - b.cx, y - b.cy) > 5000) return false;
      return !es.some(
        (w) =>
          w.kind === 'wall' &&
          w.levelId === b.levelId &&
          side(w.x1, w.y1, w.x2, w.y2, x, y) !== side(w.x1, w.y1, w.x2, w.y2, b.cx, b.cy) &&
          side(x, y, b.cx, b.cy, w.x1, w.y1) !== side(x, y, b.cx, b.cy, w.x2, w.y2),
      );
    });
    return seen ? [] : [b.id];
  });
}

/** the answers for the last few designs: a plan with only its outlets changed is walked the same way */
interface Walked { missing: string[]; indoors: IndoorPart[]; spots: WalkSpot[]; besides: Explored['besides'] }
const walked: (Walked & { levels: Design['levels']; solids: readonly Entity[] })[] = [];
const WALKED = 12;
/** Floor inside the containers a person can walk all over without stepping outdoors: where they can stand, by level. */
export interface IndoorPart {
  spots: { levelId: string; x: number; y: number }[];
}
/** a place the walk reached; levelId: the floor it is on inside a container, null outdoors */
export interface WalkSpot {
  x: number;
  z: number;
  feet: number;
  levelId: string | null;
}
/** Everywhere one can stand, 125 mm apart, starting in front of the home. */
export const walkSpots = (d: Design): readonly WalkSpot[] => walkThrough(d).spots;
/**
 * Containers and furniture the walker cannot reach on foot from the walk start, doors open. What the usual steps miss is
 * looked for again with small ones: a narrow doorway can lie between two of the usual steps. And once more with no door
 * leaves in the way: in a small bathroom the door is closed behind one before the toilet is reached.
 */
export const unreachable = (d: Design): string[] => {
  const { missing } = walkThrough(d);
  if (!missing.length) return [];
  const still = missingFrom(d, buildCollisionWorld(d, { openDoors: allDoors(d), guards: true }), walkSpotsFine(d), new Set(missing));
  if (!still.length || !Object.values(d.entities).some(swings)) return still;
  const open: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => [id, swings(e) ? ({ ...e, type: 'cutout' } as Entity) : e])) };
  const w = buildCollisionWorld(open, { openDoors: allDoors(open), guards: true });
  return missingFrom(open, w, reachable(w, open, FINE_MM), new Set(still));
};
const swings = (e: Entity): boolean => e.kind === 'opening' && /swing/.test(doorOperation(e.type) ?? '');
/** The parts of a home that are connected indoors, the largest first. Two parts: one goes outdoors between them. */
export const indoorParts = (d: Design): readonly IndoorPart[] => walkThrough(d).indoors;
/** The step of a walk that finds every gap a person fits through with 50 mm to spare; the usual one, 125 mm, may miss gaps up to 625 mm wide. */
export const FINE_MM = 50;
const fine: { of: { indoors: IndoorPart[] }; spots: WalkSpot[] }[] = [];
const fineIn: { of: { indoors: IndoorPart[] }; indoors: IndoorPart[] }[] = [];
/** The same found with small steps: slow, for making sure before a way is called closed. */
export function indoorPartsFine(d: Design): readonly IndoorPart[] {
  const of = walkThrough(d);
  const known = fineIn.find((x) => x.of === of);
  if (known) return known.indoors;
  const indoors = connected(placed(d, reachable(buildCollisionWorld(d, { openDoors: allDoors(d), guards: true }), d, FINE_MM, of.spots)), FINE_MM);
  fineIn.unshift({ of, indoors });
  fineIn.length = Math.min(fineIn.length, 4);
  return indoors;
}
/** Everywhere one can stand, 50 mm apart: slow, as above. */
export const walkSpotsFine = (d: Design): readonly WalkSpot[] => finely(d).spots;
function finely(d: Design): { spots: WalkSpot[] } {
  const of = walkThrough(d);
  const known = fine.find((x) => x.of === of);
  if (known) return known;
  const spots = placed(d, reachable(buildCollisionWorld(d, { openDoors: allDoors(d), guards: true }), d, FINE_MM));
  const found = { of, spots };
  fine.unshift(found);
  fine.length = Math.min(fine.length, 4);
  return found;
}
/** The parts of the home that would be connected indoors without these items. */
export function indoorPartsWithout(d: Design, ids: readonly string[]): readonly IndoorPart[] {
  const now = walkThrough(d);
  const more = now.besides(ids);
  if (more) return more.length ? connected([...now.spots, ...placed(d, more)]) : now.indoors;
  return indoorParts({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([id]) => !ids.includes(id))) });
}
function walkThrough(d: Design): Walked {
  const solids = Object.values(d.entities).filter((e) => e.kind !== 'device'); // plates and lights never stop a walk
  const known = walked.find((w) => w.levels === d.levels && w.solids.length === solids.length && w.solids.every((e, i) => e === solids[i]));
  if (known) return known;
  const found = walkedPast(d);
  const entry = { levels: d.levels, solids, ...found };
  walked.unshift(entry);
  walked.length = Math.min(walked.length, WALKED);
  return entry;
}
function walkedPast(d: Design): Walked {
  const w = buildCollisionWorld(d, { openDoors: allDoors(d), guards: true });
  const { out: pts, besides } = explore(w, d, 125);
  const missing = missingFrom(d, w, pts);
  const spots = placed(d, pts);
  return { missing, indoors: connected(spots), spots, besides };
}
/** a nightstand no farther than this from the bed is at the bed */
const AT_BED_MM = 150;
/** what an arm does not reach through; an open door leaf is reached past */
const WALLS = new Set(['container', 'frame', 'lining', 'wall', 'window']);
/** Is there a wall, at the height of a hand, between where someone stands and the nearest side of an item? */
function wallBetween(w: CollisionWorld, q: { x: number; z: number; feet: number }, item: Collider): boolean {
  const y = q.feet + 1000;
  const [dx, dz] = [Math.max(item.minX, Math.min(item.maxX, q.x)) - q.x, Math.max(item.minZ, Math.min(item.maxZ, q.z)) - q.z];
  const far = Math.hypot(dx, dz);
  if (far < 1) return false;
  return w.query(q.x + dx / 2, q.z + dz / 2, far / 2).some((c) => {
    if (!WALLS.has(c.bucket) || c.y1 <= y || c.y0 >= y) return false;
    // the way of the arm against the box, along each of its two directions
    let [t0, t1] = [0, 1];
    const [px, pz] = [q.x - c.cx, q.z - c.cz];
    for (const [at, by, h] of [[px * c.c - pz * c.s, dx * c.c - dz * c.s, c.hx], [px * c.s + pz * c.c, dx * c.s + dz * c.c, c.hz]] as const) {
      if (Math.abs(by) < 1e-6) {
        if (Math.abs(at) >= h) return false;
        continue;
      }
      const [a, b] = [(-h - at) / by, (h - at) / by];
      [t0, t1] = [Math.max(t0, Math.min(a, b)), Math.min(t1, Math.max(a, b))];
    }
    return t1 - t0 > 1e-6;
  });
}
/** The containers and furniture (all, or only those asked about) that no spot is near enough to, on the same side of the walls. */
function missingFrom(d: Design, w: ReturnType<typeof buildCollisionWorld>, pts: readonly { x: number; z: number; feet: number }[], only?: ReadonlySet<string>): string[] {
  const elev = levelElevationsMm(d);
  const lvl = new Map(d.levels.map((l, i) => [l.id, elev[i]!]));
  const missing: string[] = [];
  // spots by half metre: an item is looked for near it, not in the whole yard
  const CELL = 500;
  const cells = new Map<number, (typeof pts)[number][]>();
  for (const q of pts) {
    const k = Math.floor(q.x / CELL) * 65536 + Math.floor(q.z / CELL);
    const l = cells.get(k);
    if (l) l.push(q);
    else cells.set(k, [q]);
  }
  const near = (x0: number, x1: number, z0: number, z1: number, ok: (q: (typeof pts)[number]) => boolean) => {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) if (cells.get(i * 65536 + j)?.some(ok)) return true;
    return false;
  };
  for (const e of Object.values(d.entities)) {
    if (only && !only.has(e.id)) continue;
    const base = lvl.get(e.levelId)!;
    const onFloor = (f: number) => f >= base && f < base + 600;
    if (e.kind === 'container') {
      const s = containerDims(e);
      const [sx, sy] = e.rot === 90 || e.rot === 270 ? [s.widthMm, s.lengthMm] : [s.lengthMm, s.widthMm];
      const hit = near(e.cx - sx / 2, e.cx + sx / 2, e.cy - sy / 2, e.cy + sy / 2, (q) => onFloor(q.feet) && Math.abs(q.x - e.cx) < sx / 2 - 300 && Math.abs(q.z - e.cy) < sy / 2 - 300);
      if (!hit) missing.push(e.id);
    }
    if (e.kind === 'furniture') {
      const c = w.colliders(e.id)[0];
      if (!c) continue;
      const reach = 600;
      const hit = near(c.minX - reach, c.maxX + reach, c.minZ - reach, c.maxZ + reach, (q) => onFloor(q.feet) && q.x > c.minX - reach && q.x < c.maxX + reach && q.z > c.minZ - reach && q.z < c.maxZ + reach && !wallBetween(w, q, c));
      if (!hit) missing.push(e.id);
    }
  }
  // a nightstand is reached from the bed it stands at, between two beds only so
  const lost = new Set(missing);
  const beds = missing.length ? Object.values(d.entities).filter((e) => e.kind === 'furniture' && /^bed/.test(e.type) && !lost.has(e.id)) : [];
  return missing.filter((id) => {
    const e = d.entities[id]!;
    const c = e.kind === 'furniture' && e.type === 'nightstand' ? w.colliders(id)[0] : undefined;
    return !c || !beds.some((b) => {
      const q = b.levelId === e.levelId ? w.colliders(b.id)[0] : undefined;
      return !!q && q.minX < c.maxX + AT_BED_MM && q.maxX > c.minX - AT_BED_MM && q.minZ < c.maxZ + AT_BED_MM && q.maxZ > c.minZ - AT_BED_MM;
    });
  });
}
/** Which floor each spot of the walk is on, inside a container; standing on a roof or in a yard is outdoors. */
function placed(d: Design, pts: readonly { x: number; z: number; feet: number }[]): WalkSpot[] {
  const elev = levelElevationsMm(d);
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ levelId: e.levelId, r: containerRect(e), base: elev[d.levels.findIndex((l) => l.id === e.levelId)] ?? 0, h: containerDims(e).heightMm }] : []));
  const all = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const { r } of boxes) [all.minX, all.maxX, all.minY, all.maxY] = [Math.min(all.minX, r.minX), Math.max(all.maxX, r.maxX), Math.min(all.minY, r.minY), Math.max(all.maxY, r.maxY)];
  const floorAt = (p: { x: number; z: number; feet: number }): string | null => {
    if (p.x < all.minX - 1 || p.x > all.maxX + 1 || p.z < all.minY - 1 || p.z > all.maxY + 1) return null; // in the yard, as most are
    for (const b of boxes) if (p.x >= b.r.minX - 1 && p.x <= b.r.maxX + 1 && p.z >= b.r.minY - 1 && p.z <= b.r.maxY + 1 && p.feet >= b.base - 50 && p.feet < b.base + b.h - 200) return b.levelId;
    return null;
  };
  return pts.map((p) => ({ x: p.x, z: p.z, feet: p.feet, levelId: floorAt(p) }));
}
const SIDE_I = [1, -1, 0, 0] as const;
const SIDE_J = [0, 0, 1, -1] as const;
/** Spots of the walk inside containers, in parts that hang together without a step outdoors. */
function connected(pts: readonly WalkSpot[], gridMm = 125): IndoorPart[] {
  if (!pts.length) return [];
  const [x0, z0] = [pts[0]!.x, pts[0]!.z];
  // cells as one number: far more than a lot is wide
  const key = (i: number, j: number) => i * 65536 + j;
  const all = pts.flatMap((p) => (p.levelId ? [{ levelId: p.levelId, x: p.x, y: p.z, feet: p.feet, i: Math.round((p.x - x0) / gridMm), j: Math.round((p.z - z0) / gridMm), seen: false }] : []));
  const at = new Map<number, typeof all>();
  for (const s of all) {
    const l = at.get(key(s.i, s.j));
    if (l) l.push(s);
    else at.set(key(s.i, s.j), [s]);
  }
  const parts: IndoorPart[] = [];
  for (const s of all) {
    if (s.seen) continue;
    s.seen = true;
    const todo = [s];
    const spots: IndoorPart['spots'] = [];
    while (todo.length) {
      const c = todo.pop()!;
      spots.push({ levelId: c.levelId, x: c.x, y: c.y });
      for (let k = 0; k < 4; k++) {
        const beside = at.get(key(c.i + SIDE_I[k]!, c.j + SIDE_J[k]!));
        if (beside) for (const n of beside) if (!n.seen && Math.abs(n.feet - c.feet) <= DEFAULT_WALK.stepMm) {
          n.seen = true;
          todo.push(n);
        }
      }
    }
    parts.push({ spots });
  }
  return parts.sort((a, b) => b.spots.length - a.spots.length);
}

const BED = /^bed/;
const SEAT = /^(sofa|loveseat|armchair|theaterSeats)$/;

/**
 * Does the home make sense to live in? (owner request 2026-12-23) Rooms by their furniture and how
 * they connect: a basin in every toilet room, a whole kitchen, bedrooms with walls, a toilet indoors
 * for every bed, no way to a bedroom only through another one, a TV with seats at a distance, a
 * table to eat at, enough toilets, and no large room left empty.
 */
export function homeProblems(d: Design): HomeProblem[] {
  const out: HomeProblem[] = [];
  const say = (text: string, room: Room | null) => out.push({ text, room });
  const rooms = detectRooms(d, detectSpaces(d)).rooms;
  const es = Object.values(d.entities);
  const inside = new Map<Room, FurnitureEntity[]>(rooms.map((r) => [r, []]));
  for (const e of es) if (e.kind === 'furniture') { const r = roomOf(rooms, e.levelId, { x: e.cx, y: e.cy }); if (r) inside.get(r)!.push(e); }
  const has = (r: Room, t: RegExp | string) => inside.get(r)!.some((f) => (typeof t === 'string' ? f.type === t : t.test(f.type)));
  const beds = rooms.filter((r) => has(r, BED));
  const toilets = rooms.filter((r) => has(r, 'toilet'));

  for (const r of toilets) if (!has(r, /^vanity/)) say(`toilet without a basin`, r);
  for (const r of rooms) if (has(r, 'stove') || has(r, 'fridge')) for (const t of ['stove', 'fridge', 'sink']) if (!has(r, t)) say(`kitchen without ${t}`, r);
  const mix = new Map(rooms.map((r) => [r, roomMix(inside.get(r)!, r.areaMm2)]));
  // a small building of one room is a studio: its bed belongs there, whatever else stands on the lot
  const building = buildingsOf(d);
  const on = (r: Room) => building.get(r.containerIds[0]!);
  const studio = (r: Room) => r.areaMm2 <= 15e6 && !beds.some((o) => o !== r && on(o) === on(r));
  for (const r of beds) if (mix.get(r)!.openBeds && !isBedroomUse(r.tag.use) && r.tag.use !== 'multi' && !studio(r)) say(`bed standing in the open`, r);
  for (const r of rooms) if (mix.get(r)!.openToilet) say(`toilet without a room of its own`, r);
  // people who sleep apart: a room for each bedroom, and each bed that stands in the open
  const sleepers = beds.reduce((n, r) => n + (mix.get(r)!.openBeds ? inside.get(r)!.filter((e) => BED.test(e.type)).length : 1), 0);
  if (toilets.length < Math.ceil(sleepers / 3)) out.push({ text: `${toilets.length} ${toilets.length === 1 ? 'toilet' : 'toilets'} for ${sleepers} ${sleepers === beds.length ? 'bedrooms' : 'bedrooms and beds in the open'}`, room: null, rule: 'toilets-for-bedrooms' });

  // a TV has a seat in front of it, neither pressed against it nor across the house
  for (const [r, fs] of inside)
    for (const tv of fs.filter((f) => f.type === 'tvStand')) {
      const a = entityRect(d, tv)!;
      const wide = a.maxX - a.minX >= a.maxY - a.minY;
      const gaps = fs.filter((f) => SEAT.test(f.type)).flatMap((f) => {
        const b = entityRect(d, f)!;
        const beside = wide ? Math.max(a.minX, b.minX) < Math.min(a.maxX, b.maxX) : Math.max(a.minY, b.minY) < Math.min(a.maxY, b.maxY);
        return beside ? [wide ? Math.max(b.minY - a.maxY, a.minY - b.maxY) : Math.max(b.minX - a.maxX, a.minX - b.maxX)] : [];
      });
      if (!gaps.some((g) => g >= 700 && g <= 5000)) say('TV without a seat in front of it', r);
    }
  // what people do in it, not how many things stand there: a large room has a use, one of the size of two rooms has two
  for (const r of rooms) if (r.areaMm2 > LARGE_ROOM_MM2 && ROOM_USES.filter((u) => inside.get(r)!.some((f) => u.test(f.type))).length < (r.areaMm2 > 50e6 ? 2 : 1)) say('large and nearly empty', r);

  // how the rooms connect: doors in walls and shared container walls, and interior stairs
  const links: [Room, Room][] = [];
  const entries = new Set<Room>();
  const boxes = es.flatMap((e) => (e.kind === 'container' ? [{ level: e.levelId, r: containerRect(e) }] : []));
  for (const o of es) {
    if (o.kind !== 'opening' || OPENING_DEFS[o.type].kind !== 'door') continue;
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) continue;
    const [a, b] = [450, -450].map((s) => {
      const q = { x: p.center.x + p.normal.x * s, y: p.center.y + p.normal.y * s };
      return boxes.some((x) => x.level === o.levelId && q.x > x.r.minX && q.x < x.r.maxX && q.y > x.r.minY && q.y < x.r.maxY) ? roomOf(rooms, o.levelId, q) : null;
    });
    if (a && b && a !== b) links.push([a, b]);
    else if (a !== b) entries.add((a ?? b)!);
  }
  for (const e of es) {
    if (e.kind !== 'outdoor' || e.type !== 'stairsInterior') continue;
    const up = d.levels[d.levels.findIndex((l) => l.id === e.levelId) + 1]?.id;
    const at = [roomOf(rooms, e.levelId, { x: e.cx, y: e.cy }), up ? roomOf(rooms, up, { x: e.cx, y: e.cy }) : null];
    if (at[0] && at[1]) links.push([at[0], at[1]]);
  }
  const from = (start: readonly Room[], through: (r: Room) => boolean) => {
    const seen = new Set(start);
    const todo = [...start];
    while (todo.length) {
      const r = todo.pop()!;
      if (!start.includes(r) && !through(r)) continue;
      for (const [a, b] of links) for (const [p, q] of [[a, b], [b, a]] as const) if (p === r && !seen.has(q)) { seen.add(q); todo.push(q); }
    }
    return seen;
  };
  // a common room with a bed in the open is no private room: one may walk through it
  const bedroom = (r: Room) => has(r, BED) && !mix.get(r)!.openBeds;
  // one place to eat for a home of more than 30 m2 with more than one bed, whichever room it is in; a guest house is not part of it
  const kitchen = rooms.find((r) => mix.get(r)!.cooks);
  const indoors = kitchen ? [...from([kitchen], () => true)] : [];
  if (indoors.flatMap((r) => inside.get(r)!).filter((e) => BED.test(e.type)).length > 1 && indoors.reduce((t, r) => t + r.areaMm2, 0) > 30e6 && !rooms.some((r) => has(r, /^diningTable|^barStool/))) say(`no table or bar to eat at in this home`, null);
  for (const r of beds) {
    const home = from([r], () => true);
    if (![...home].some((x) => has(x, 'toilet'))) say(`no toilet without going outdoors`, r);
    if (entries.has(r) && home.size > 1) continue;
    const doors = [...entries].filter((x) => home.has(x) && !bedroom(x));
    if (home.size > 1 && doors.length && !from(doors, (x) => !bedroom(x) && !has(x, 'toilet')).has(r)) say(`reached only through another bedroom or a bathroom`, r);
  }
  // a bathroom shared by several bedrooms is not inside one of them
  if (beds.length > 1) for (const r of beds) {
    const home = from([r], () => true);
    const free = from([r], (x) => x === r || !bedroom(x));
    if ([...home].some((x) => has(x, 'toilet')) && ![...free].some((x) => has(x, 'toilet'))) say(`its toilet is through another bedroom`, r);
  }
  return out;
}
