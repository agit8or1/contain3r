/**
 * What is right and wrong with a place while something is being put there (directive 2026-12-27, phase 22):
 * a quick look at one item among those around it, on every move of the pointer. It says less than the full
 * check, which walks through the home; it never says that a place is approved by anyone.
 */
import { DEVICE_DEFS, FURNITURE_DEFS, OPENING_DEFS, UNDER_WINDOW, containerLabel, furnitureFront, inFrontOf, type Design, type DeviceEntity, type Entity, type FurnitureEntity, type HostedOpening, type OpeningEntity } from '@contain3r/model/v4';
import { closetDoor, containerRect, entityRect, intersectionArea, type Rect } from '@contain3r/geometry';
import { placeTest } from './device-places.js';
import { LIGHT, STAND_MM, standingPlaces, swingRect, zonesOf } from './standing.js';

export type PlaceState = 'valid' | 'concern' | 'conflict';
export interface PlaceIssue {
  state: Exclude<PlaceState, 'valid'>;
  text: string;
  /** what it is in conflict with */
  by: string | null;
}
export interface PlaceAdvice {
  state: PlaceState;
  issues: PlaceIssue[];
  /** floor it needs to be used, or that a door swings over */
  needs: Rect[];
}
/** room beside and in front of a toilet, mm: the smallest of the code draft the checks use (a test compares them) */
export const TOILET_ROOM = { sideMm: 381, frontMm: 533.4 } as const;

/** a floor to stand on: a room between its finished faces */
export interface PlaceFloor {
  levelId: string;
  name: string;
  rects: readonly Rect[];
}
export interface PlaceWorld {
  d: Design;
  levelId: string;
  /** everything on the level but what is being moved */
  furniture: { e: FurnitureEntity; r: Rect; stands: Rect[] }[];
  walls: { id: string; r: Rect }[];
  openings: { o: HostedOpening; swing: Rect | null }[];
  boxes: { id: string; r: Rect; label: string }[];
  /** containers of the level below; null on the lowest */
  below: Rect[] | null;
  floors: PlaceFloor[];
}

const cut = (a: Rect, b: Rect, by = 20) => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > by && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > by;
const areaOf = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const outside = (floor: readonly Rect[], r: Rect) => areaOf(r) - floor.reduce((n, p) => n + intersectionArea(p, r), 0);
const hosted = (e: Entity): e is HostedOpening => e.kind === 'opening' && e.hostId !== null;
const word = (e: OpeningEntity) => OPENING_DEFS[e.type].label.toLowerCase();
const name = (e: Pick<FurnitureEntity, 'type'>) => FURNITURE_DEFS[e.type].label.toLowerCase();
/** has its top over what is pushed under it */
const TOPS = /^(diningTable|desk|counter|island|coffeeTable|sinkBar|sink$)/;

/** What stands on a level, once per drag: `without` are the items on the move. */
export function placeWorld(d: Design, levelId: string, floors: readonly PlaceFloor[], without: ReadonlySet<string> = new Set()): PlaceWorld {
  const es = Object.values(d.entities).filter((e) => !without.has(e.id));
  const here = es.filter((e) => e.levelId === levelId);
  const i = d.levels.findIndex((l) => l.id === levelId);
  const under = i > 0 ? d.levels[i - 1]!.id : null;
  return {
    d,
    levelId,
    furniture: here.flatMap((e) => (e.kind === 'furniture' ? [{ e, r: entityRect(d, e)!, stands: standingPlaces(e) }] : [])),
    walls: here.flatMap((e) => (e.kind === 'wall' && (e.x1 === e.x2 || e.y1 === e.y2) ? [{ id: e.id, r: entityRect(d, e)! }] : [])),
    openings: here.filter(hosted).map((o) => ({ o, swing: swingRect(d, o) })),
    boxes: here.flatMap((e) => (e.kind === 'container' ? [{ id: e.id, r: containerRect(e), label: containerLabel(e) }] : [])),
    below: under === null ? null : es.flatMap((e) => (e.kind === 'container' && e.levelId === under ? [containerRect(e)] : [])),
    floors: floors.filter((f) => f.levelId === levelId),
  };
}

const worst = (issues: readonly PlaceIssue[]): PlaceState => (issues.some((i) => i.state === 'conflict') ? 'conflict' : issues.length ? 'concern' : 'valid');

/** null: nothing is looked at for this kind of thing. */
export function placeAdvice(w: PlaceWorld, e: Entity): PlaceAdvice | null {
  const issues: PlaceIssue[] = [];
  const say = (state: PlaceIssue['state'], text: string, by: string | null = null) => void (issues.some((i) => i.text === text) || issues.push({ state, text, by }));
  const done = (needs: Rect[] = []): PlaceAdvice => ({ state: worst(issues), issues: issues.sort((a, b) => Number(b.state === 'conflict') - Number(a.state === 'conflict')), needs });
  if (e.kind === 'furniture') return furniture(w, e, say, done);
  if (e.kind === 'container') {
    const r = containerRect(e);
    for (const b of w.boxes) if (b.id !== e.id && cut(b.r, r, 2)) say('conflict', `Overlaps ${b.label}`, b.id);
    if (w.below) {
      const inset = 150;
      const free = [[r.minX + inset, r.minY + inset], [r.maxX - inset, r.minY + inset], [r.minX + inset, r.maxY - inset], [r.maxX - inset, r.maxY - inset]].filter(([x, y]) => !w.below!.some((q) => x! > q.minX && x! < q.maxX && y! > q.minY && y! < q.maxY)).length;
      if (free) say('concern', `${free} of 4 corners have no container below: an engineer must design the support`);
    }
    return done();
  }
  if (e.kind === 'opening') {
    if (!hosted(e)) {
      say('concern', `Not on a wall: a ${word(e)} is put into a container side or an interior wall`);
      return done();
    }
    const d: Design = { ...w.d, entities: { ...w.d.entities, [e.id]: e } };
    for (const { o } of w.openings)
      if (o.id !== e.id && o.hostId === e.hostId && o.side === e.side && Math.abs(o.offsetMm - e.offsetMm) < (o.widthMm + e.widthMm) / 2 - 1 && o.sillMm + o.heightMm > e.sillMm + 2 && e.sillMm + e.heightMm > o.sillMm + 2) say('conflict', `Overlaps the ${word(o)} in the same wall`, o.id);
    const items = w.furniture.map((f) => f.e);
    const byId = new Map(items.map((f) => [f.id, f]));
    const swing = swingRect(d, e);
    for (const p of inFrontOf(d, e, items, 0, true)) {
      const f = byId.get(p.furnitureId)!;
      if (p.kind === 'window' && UNDER_WINDOW.has(f.type)) continue;
      if (closetDoor(d, f, 0)?.opening.id === e.id) continue;
      say(p.kind === 'door' ? 'conflict' : 'concern', `The ${name(f)} stands in front of it`, f.id);
    }
    if (swing) {
      for (const f of w.furniture) if (cut(f.r, swing)) say('conflict', `The door swings into the ${name(f.e)}`, f.e.id);
      for (const o of w.openings) if (o.o.id !== e.id && o.swing && cut(o.swing, swing, 60)) say('concern', 'Two doors swing over the same floor', o.o.id);
    }
    return done(swing ? [swing] : []);
  }
  if (e.kind === 'device') {
    if (DEVICE_DEFS[e.type].group === 'hvac') return null;
    const bad = placeTest(w.d, w.levelId)(e as DeviceEntity);
    const by = bad?.by ? w.d.entities[bad.by] : undefined;
    if (bad?.fault === 'hidden') say('concern', `Hidden behind the ${by?.kind === 'furniture' ? name(by) : 'item'}`, bad.by);
    else if (bad?.fault === 'opening') say('conflict', `In the ${by?.kind === 'opening' ? word(by) : 'opening'}`, bad.by);
    else if (bad?.fault === 'pocket') say('conflict', 'In the wall a pocket door slides into', bad.by);
    else if (bad) say('concern', DEVICE_DEFS[e.type].mount === 'ceiling' ? 'Not under a ceiling' : 'Not on a wall');
    return done();
  }
  if (e.kind === 'wall') {
    if (e.x1 !== e.x2 && e.y1 !== e.y2) return null;
    const r = entityRect(w.d, e)!;
    for (const f of w.furniture) if (cut(f.r, r)) say('conflict', `Goes through the ${name(f.e)}`, f.e.id);
    return done();
  }
  return null;
}

/** whether two items may share floor: a chair under a table */
const under = (a: FurnitureEntity, b: FurnitureEntity) => (LIGHT.has(a.type) && TOPS.test(b.type)) || (LIGHT.has(b.type) && TOPS.test(a.type));

function furniture(w: PlaceWorld, e: FurnitureEntity, say: (state: PlaceIssue['state'], text: string, by?: string | null) => void, done: (needs?: Rect[]) => PlaceAdvice): PlaceAdvice {
  const r = entityRect(w.d, e)!;
  const others = w.furniture.filter((f) => f.e.id !== e.id);
  for (const f of others) if (cut(f.r, r) && !under(e, f.e)) say('conflict', `Stands in the ${name(f.e)}`, f.e.id);
  for (const x of w.walls) if (cut(x.r, r)) say('conflict', 'Stands in an interior wall', x.id);
  const room = w.floors.find((f) => f.rects.some((q) => e.cx > q.minX && e.cx < q.maxX && e.cy > q.minY && e.cy < q.maxY));
  const box = w.boxes.find((b) => cut(b.r, r));
  if (!room && !box) say('concern', 'Outside the home');
  else if (!room || outside(room.rects, r) > 25 * (r.maxX - r.minX + r.maxY - r.minY)) say('conflict', 'Stands in a wall', box?.id ?? null);
  const at = new Map<string, HostedOpening>(w.openings.map(({ o }) => [o.id, o]));
  for (const { o, swing } of w.openings) {
    for (const p of inFrontOf(w.d, o, [e], 0, true)) {
      if (p.kind === 'window' && UNDER_WINDOW.has(e.type)) continue;
      if (closetDoor(w.d, e, 0)?.opening.id === o.id) continue;
      say(p.kind === 'door' ? 'conflict' : 'concern', `In front of the ${word(at.get(p.openingId)!)}`, o.id);
    }
    if (swing && cut(swing, r)) say('conflict', `The ${word(o)} swings into it`, o.id);
  }
  // the floor it needs, and the floor it takes from others
  const floor = room?.rects ?? [];
  const heavy = LIGHT.has(e.type) ? [] : [r];
  const blocks = [...others.filter((f) => !LIGHT.has(f.e.type)).map((f) => ({ r: f.r, text: `the ${name(f.e)}`, id: f.e.id })), ...w.walls.map((x) => ({ r: x.r, text: 'a wall', id: x.id }))];
  const free = (q: Rect, bs: readonly { r: Rect }[]) => outside(floor, q) < 1000 && !bs.some((b) => intersectionArea(b.r, q) > 1000);
  const places = room ? standingPlaces(e) : [];
  const good = places.find((q) => free(q, blocks));
  if (places.length && !good && !closetDoor(w.d, e, STAND_MM)) say('concern', `Nowhere to stand at it (${Math.round(STAND_MM / 25.4)} in)`);
  if (room)
    for (const f of others) {
      if (!f.stands.length || !heavy.length || !room.rects.some((q) => f.e.cx > q.minX && f.e.cx < q.maxX && f.e.cy > q.minY && f.e.cy < q.maxY)) continue;
      const rest = blocks.filter((b) => b.id !== f.e.id);
      if (f.stands.some((q) => free(q, rest)) && !f.stands.some((q) => free(q, [...rest, { r }]))) say('concern', `Takes the place to stand at the ${name(f.e)}`, f.e.id);
    }
  const zones = room && e.type === 'toilet' ? zonesOf(e, TOILET_ROOM.sideMm, TOILET_ROOM.frontMm) : [];
  zones.forEach((q, i) => {
    const by = blocks.find((b) => cut(b.r, q, 2));
    if (by || outside(floor, q) > 2 * (q.maxX - q.minX + q.maxY - q.minY)) say('conflict', `Too little room ${i ? 'in front' : 'beside'}: ${i ? 21 : 15} in are needed${by ? `, ${by.text} is nearer` : ''}`, by?.id ?? null);
  });
  if (heavy.length)
    for (const f of others)
      if (f.e.type === 'toilet' && zonesOf(f.e, TOILET_ROOM.sideMm, TOILET_ROOM.frontMm).some((q) => cut(q, r, 2)) && !cut(f.r, r)) say('conflict', 'Too close to the toilet', f.e.id);
  return done(zones.length ? zones : good ? [good] : places.slice(0, 1));
}

const STEP = 76.2;
/** stands with its back to a wall wherever it can */
const FREE_STANDING = /^(diningTable|coffeeTable|island|diningChair|officeChair|barStool|tubFreestanding|poolTable)/;

/**
 * The nearest place where it is right: against walls and beside other items first, turned only when that is nearer.
 * null when there is none within `reachMm`, or for things that go on a wall or outdoors.
 */
export function nearestPlace(w: PlaceWorld, e: Entity, reachMm = 1500): FurnitureEntity | null {
  if (e.kind !== 'furniture') return null;
  const rooms = w.floors.filter((f) => f.rects.some((q) => q.maxX > e.cx - reachMm && q.minX < e.cx + reachMm && q.maxY > e.cy - reachMm && q.minY < e.cy + reachMm));
  if (!rooms.length) return null;
  const edges = [...rooms.flatMap((f) => f.rects), ...w.walls.map((x) => x.r), ...w.furniture.map((f) => f.r)];
  const found: { e: FurnitureEntity; score: number }[] = [];
  for (const turn of [0, 90, 180, 270]) {
    const rot = ((e.rot + turn) % 360) as FurnitureEntity['rot'];
    const q = entityRect(w.d, { ...e, rot })!;
    const [hx, hy] = [(q.maxX - q.minX) / 2, (q.maxY - q.minY) / 2];
    const f = furnitureFront(e.type, rot);
    const axis = (c: number, h: number, lo: (r: Rect) => number, hi: (r: Rect) => number) => {
      const out = new Set<number>();
      for (let k = -Math.floor(reachMm / STEP); k <= reachMm / STEP; k++) out.add(Math.round(c + k * STEP));
      for (const r of edges) for (const v of [lo(r) + h, lo(r) - h, hi(r) + h, hi(r) - h]) if (Math.abs(v - c) <= reachMm) out.add(Math.round(v));
      return [...out];
    };
    const xs = axis(e.cx, hx, (r) => r.minX, (r) => r.maxX);
    const ys = axis(e.cy, hy, (r) => r.minY, (r) => r.maxY);
    for (const cx of xs)
      for (const cy of ys) {
        const far = Math.hypot(cx - e.cx, cy - e.cy);
        if (far > reachMm) continue;
        const room = rooms.find((p) => p.rects.some((s) => cx > s.minX && cx < s.maxX && cy > s.minY && cy < s.maxY));
        if (!room) continue;
        const back = { minX: cx - hx - (f.x > 0 ? 40 : 0), maxX: cx + hx + (f.x < 0 ? 40 : 0), minY: cy - hy - (f.y > 0 ? 40 : 0), maxY: cy + hy + (f.y < 0 ? 40 : 0) };
        const against = outside(room.rects, back) > 0.5 * 40 * (f.x ? hy : hx) * 2;
        found.push({ e: { ...e, rot, cx, cy }, score: far + (turn ? 400 : 0) + (against || FREE_STANDING.test(e.type) ? 0 : 500) });
      }
  }
  found.sort((a, b) => a.score - b.score);
  // a rectangle test first: most places fail on it
  const solid = [...w.furniture.filter((f) => !under(e, f.e)).map((f) => f.r), ...w.walls.map((x) => x.r)];
  let tries = 0;
  for (const c of found) {
    const r = entityRect(w.d, c.e)!;
    if (solid.some((s) => cut(s, r))) continue;
    if (++tries > 1500) break;
    if (placeAdvice(w, c.e)?.state === 'valid') return c.e;
  }
  return null;
}
