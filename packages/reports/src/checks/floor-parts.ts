/**
 * An upper floor in separate parts (space-planning directive 2026-12-28, section 11): one gets from one to the other
 * only down one stair and up another. What joins them here is one more container on the roof of one that stands below
 * already, end to end between the parts, with an opening at both ends. Nothing is hung over a courtyard. Whether the
 * home works with it is for the full check in correct.ts to say; an engineer designs the openings and what carries it.
 */
import { FURNITURE_DEFS, OPENING_DEFS, stairUp, type ContainerEntity, type Design, type FurnitureEntity, type JoinEntity, type OpeningEntity, type OutdoorEntity, type Rotation } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, furnitureRect, interiorRect, intersectionArea, openingHost, openingPlacement, sharedFace, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import { keepTags } from './add-container.js';
import { designFacts, type Facts, type RoomFacts } from './facts.js';
import { indoorWay } from './indoor-way.js';
import { roomsIndoors } from './plan.js';
import { landings } from './stair-space.js';
import { resettled } from '../space/arrange.js';

export interface FloorParts {
  levelId: string;
  /** rooms that are connected on this floor, the largest part first */
  parts: RoomFacts[][];
  /** on foot from the head of a stair in the first part to that of the nearest one in another, flights included, mm; null when it cannot be worked out */
  walkMm: number | null;
  /** the two stair heads it goes between */
  heads: [Pt, Pt] | null;
}
const SMALL_MM2 = 1.5e6;
const ownHome = (g: readonly RoomFacts[]) => g.some((r) => r.furniture.some((e) => e.type === 'stove'));
const middle = (r: Rect): Pt => ({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 });
const inside = (r: RoomFacts, p: Pt) => r.room.rects.some((q) => containsPt(q, p));

/** Where a flight begins below and ends above, a step off it. */
export function stairEnds(s: OutdoorEntity, r: Rect): { foot: Pt; head: Pt; runMm: number } {
  const [up, c] = [stairUp(s.rot), middle(r)];
  const half = up.x ? (r.maxX - r.minX) / 2 : (r.maxY - r.minY) / 2;
  const at = (k: number): Pt => ({ x: c.x + up.x * k, y: c.y + up.y * k });
  return { foot: at(-half - 300), head: at(half + 300), runMm: 2 * half };
}

/** Floors above the lowest whose rooms are in parts that are joined indoors only by way of another floor. */
export function floorParts(f: Facts): FloorParts[] {
  const { d } = f;
  let indoors: RoomFacts[][] | null = null;
  return d.levels.slice(1).flatMap((l, n): FloorParts[] => {
    const rooms = f.rooms.filter((r) => r.room.levelId === l.id);
    const groups: RoomFacts[][] = [];
    const seen = new Set<RoomFacts>();
    for (const first of rooms) {
      if (seen.has(first)) continue;
      seen.add(first);
      const g = [first];
      for (const r of g) for (const o of r.openings) {
        if (!o.passage) continue;
        // through a door or an opening, or over a deck of that floor that both have a door to
        const deck = o.outside && o.beyond ? f.decks.find((k) => k.levelId === l.id && containsPt(k.rect, o.beyond!)) : null;
        const near = deck ? rooms.filter((q) => q.openings.some((w) => w.passage && w.beyond && containsPt(deck.rect, w.beyond))) : o.outside ? [] : rooms.filter((q) => q.room === o.a || q.room === o.b);
        for (const next of near) if (!seen.has(next)) {
          seen.add(next);
          g.push(next);
        }
      }
      groups.push(g);
    }
    const area = (g: readonly RoomFacts[]) => g.reduce((t, r) => t + r.areaMm2, 0);
    const parts = groups.filter((g) => area(g) >= SMALL_MM2).sort((a, b) => area(b) - area(a));
    // homes of their own on one floor are meant to be apart; what is reached outdoors only is said elsewhere
    if (parts.length < 2 || parts.filter(ownHome).length > 1) return [];
    indoors ??= roomsIndoors(f);
    if (!indoors.some((g) => parts.every((p) => p.some((r) => g.includes(r))))) return [];
    const below = d.levels[n]!.id;
    const stairs = Object.values(d.entities).flatMap((s) => {
      if (s.kind !== 'outdoor' || s.type !== 'stairsInterior' || s.levelId !== below) return [];
      const e = stairEnds(s, entityRect(d, s)!);
      const [part, foot] = [parts.findIndex((p) => p.some((r) => inside(r, e.head))), f.rooms.find((r) => r.room.levelId === below && inside(r, e.foot))];
      return part >= 0 && foot ? [{ part, foot, at: e.foot, head: e.head, runMm: e.runMm }] : [];
    });
    const walks = stairs.filter((s) => s.part === 0).flatMap((a) => stairs.filter((s) => s.part > 0).flatMap((b) => {
      const mm = indoorWay(f, a.foot, a.at, b.foot, b.at);
      return mm === null ? [] : [{ mm: mm + a.runMm + b.runMm, heads: [a.head, b.head] as [Pt, Pt] }];
    })).sort((a, b) => a.mm - b.mm);
    return [{ levelId: l.id, parts, walkMm: walks[0]?.mm ?? null, heads: walks[0]?.heads ?? null }];
  });
}

/** The same walk on the floor itself, in a design where its parts are joined; null when there is no such way. */
export function walkOnFloor(f: Facts, x: FloorParts): number | null {
  if (!x.heads) return null;
  const [a, b] = x.heads.map((p) => f.rooms.find((r) => r.room.levelId === x.levelId && inside(r, p)));
  return a && b ? indoorWay(f, a, x.heads[0], b, x.heads[1]) : null;
}

export interface FloorLink {
  next: Design;
  id: string;
  /** the container it stands on */
  on: ContainerEntity;
  moved: FurnitureEntity[];
  /** the narrower of its two openings, mm */
  wideMm: number;
}
/** off the steel, for the lining of the wall */
const LINING_MM = 80;
/** closets along the joining container */
export const CLOSETS = 3;
/** openings from the joining container into the parts, the widest first: planning values for walking, not structural ones */
const OPEN_MM = [1829, 1219, 914] as const;
const HEAD_MM = 2134;
/** steel left beside an opening at the corner posts */
const BESIDE_MM = 300;
/** clear floor before an opening */
const BEFORE_MM = 900;
const STEP_MM = 100;

/** A way through one end of the box, into container `c`: where, how wide, and what gives way to it. */
function mouth(d: Design, f: Facts, box: Rect, c: ContainerEntity, below: string, most: number): { offsetMm: number; wideMm: number; moved: FurnitureEntity[] } | null {
  const r = containerRect(c);
  const face = sharedFace(r, box);
  if (!face) return null;
  const here = Object.values(d.entities);
  const lying = face.axis === 'y'; // the face runs along x
  const rect = (a: number, b: number, lo: number, hi: number): Rect => (lying ? { minX: a, maxX: b, minY: lo, maxY: hi } : { minX: lo, maxX: hi, minY: a, maxY: b });
  const m = middle(r);
  const [lo, hi] = (lying ? m.y : m.x) < face.at ? [face.at - BEFORE_MM, face.at] : [face.at, face.at + BEFORE_MM];
  // no window or door of the part is built over
  if (here.some((o) => {
    const p = o.kind === 'opening' && o.levelId === c.levelId ? openingPlacement(o, openingHost(d, o)) : null;
    if (!p || Math.abs((lying ? p.center.y : p.center.x) - face.at) > 200) return false;
    const t = lying ? p.center.x : p.center.y;
    return t + p.widthMm / 2 > face.from && t - p.widthMm / 2 < face.to;
  })) return null;
  const fixed = here.flatMap((e) =>
    e.kind === 'wall' && e.levelId === c.levelId ? [wallObstacle(e, 0)] : e.kind === 'outdoor' && e.type === 'stairsInterior' && (e.levelId === c.levelId || e.levelId === below) ? [entityRect(d, e)!] : []);
  const items = here.flatMap((e) => (e.kind === 'furniture' && e.levelId === c.levelId ? [e] : []));
  // who comes up or goes down the stairs gets past what is moved
  const steps = here.flatMap((e) => (e.kind === 'outdoor' && e.type === 'stairsInterior' ? landings(d, e).filter((q) => q.levelId === c.levelId).map((q) => q.rect) : []));
  const tries: { score: number; offsetMm: number; wideMm: number; free: Rect; room: RoomFacts; inWay: FurnitureEntity[] }[] = [];
  for (const [k, wide] of OPEN_MM.entries()) {
    if (wide > most) continue;
    for (let a = face.from + BESIDE_MM; a + wide <= face.to - BESIDE_MM + 1; a += STEP_MM) {
      const free = rect(a, a + wide, lo, hi);
      if (fixed.some((q) => intersectionArea(q, free) > 1000)) continue;
      const room = f.rooms.find((q) => q.room.levelId === c.levelId && inside(q, middle(free)));
      if (!room || room.kind === 'bedroom' || room.kind === 'bathroom') continue;
      const inWay = items.filter((e) => intersectionArea(furnitureRect(e), free) > 1000);
      if (inWay.some((e) => e.locked)) continue;
      tries.push({ score: k * k * 1000 + inWay.length * 1500 + Math.abs(a + wide / 2 - (face.from + face.to) / 2) * 0.1, offsetMm: Math.round(a - face.from), wideMm: wide, free, room, inWay });
    }
  }
  for (const { offsetMm, wideMm, free, room, inWay } of tries.sort((p, q) => p.score - q.score)) {
    if (!inWay.length) return { offsetMm, wideMm, moved: [] };
    // a desk goes with its chair
    const with0 = inWay.some((e) => e.type === 'desk') ? room.furniture.filter((e) => /Chair$/.test(e.type) && inWay.some((k) => k.type === 'desk' && Math.hypot(k.cx - e.cx, k.cy - e.cy) < 1200)) : [];
    const moved = resettled(d, room, new Set([...inWay, ...with0].map((e) => e.id)), [free, ...steps]);
    if (moved) return { offsetMm, wideMm, moved };
  }
  return null;
}

interface Mouth { c: ContainerEntity; offsetMm: number; wideMm: number; moved: FurnitureEntity[] }
interface Bay { on: ContainerEntity; r: Rect; id: string; ma: Mouth; mb: Mouth }
/** Containers below that lie free between the first part of a floor and another one, with a way into both; again for narrower ways. */
function* bays(d: Design, f: Facts, x: FloorParts, prefix: string, widths: readonly number[]): Generator<Bay> {
  const i = d.levels.findIndex((l) => l.id === x.levelId);
  const below = d.levels[i - 1]!.id;
  const all = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const here = all.filter((c) => c.levelId === x.levelId);
  const taken = [...here.map((c) => containerRect(c)), ...Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && e.levelId === x.levelId ? [entityRect(d, e)!] : []))];
  const part = (c: ContainerEntity) => x.parts.findIndex((p) => p.some((r) => r.room.containerIds.includes(c.id)));
  for (const on of all) {
    if (on.levelId !== below || on.spec === 'custom') continue;
    const r = containerRect(on);
    if (taken.some((q) => intersectionArea(q, r) > 1000)) continue;
    const next = here.filter((c) => part(c) >= 0 && (sharedFace(containerRect(c), r)?.length ?? 0) > OPEN_MM.at(-1)! + 2 * BESIDE_MM);
    const [a, b] = [next.filter((c) => part(c) === 0), next.filter((c) => part(c) > 0)];
    const id = `${prefix}-${on.id}`.slice(0, 50);
    if (d.entities[id]) continue;
    // wide openings first, and narrow ones where furniture would close another way
    const seen = new Set<string>();
    for (const most of widths) {
      const [ma, mb] = [a, b].map((cs) => cs.flatMap((c): Mouth[] => { const m = mouth(d, f, r, c, below, most); return m ? [{ c, ...m }] : []; }).sort((p, q) => p.moved.length - q.moved.length || q.wideMm - p.wideMm)[0]);
      if (!ma || !mb) continue;
      const key = [ma, mb].map((m) => `${m.c.id} ${m.offsetMm} ${m.wideMm}`).join();
      if (seen.has(key)) continue;
      seen.add(key);
      yield { on, r, id, ma, mb };
    }
  }
}

/** Containers that would join the first part of a floor with another one, each on top of one below, the best first. */
export function floorLinks(d: Design, f: Facts, x: FloorParts): FloorLink[] {
  const all = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const here = all.filter((c) => c.levelId === x.levelId);
  const centre = middle({ minX: Math.min(...all.map((c) => containerRect(c).minX)), maxX: Math.max(...all.map((c) => containerRect(c).maxX)), minY: Math.min(...all.map((c) => containerRect(c).minY)), maxY: Math.max(...all.map((c) => containerRect(c).maxY)) });
  const out: (FloorLink & { score: number })[] = [];
  for (const { on, r, id, ma, mb } of bays(d, f, x, 'link', OPEN_MM)) {
    const box: ContainerEntity = { id, kind: 'container', levelId: x.levelId, spec: on.spec, cx: on.cx, cy: on.cy, rot: on.rot, label: 'Gallery', ...(here[0]?.finishes ? { finishes: here[0].finishes } : on.finishes ? { finishes: on.finishes } : {}) };
    const ways = [ma, mb].map((m, n): JoinEntity => ({ id: `${id}-way-${n + 1}`, kind: 'join', levelId: x.levelId, a: m.c.id, b: id, status: 'preliminary-engineering', removal: { offsetMm: m.offsetMm, widthMm: m.wideMm, sillMm: 0, headMm: HEAD_MM } }));
    // daylight from the side that looks into the home
    const L = Math.max(r.maxX - r.minX, r.maxY - r.minY);
    const light = (side: 'N' | 'S', n: number, at: number): OpeningEntity => ({ id: `${id}-window-${n}`, levelId: x.levelId, kind: 'opening', type: 'window', hostId: id, side, offsetMm: Math.round(at), widthMm: 1219, heightMm: 1219, sillMm: 914 }) as OpeningEntity;
    const far = (side: 'N' | 'S') => { const p = openingPlacement(light(side, 0, L / 2), box)!; return Math.hypot(p.center.x - centre.x, p.center.y - centre.y); };
    const side = far('N') < far('S') ? 'N' : 'S';
    const moved = [...ma.moved, ...mb.moved];
    // it is 40 ft of hall: closets stand along its other side, clear of both ends
    const [q, lying] = [interiorRect(box), r.maxX - r.minX > r.maxY - r.minY];
    const back = middle(q);
    const low = lying ? openingPlacement(light(side, 0, L / 2), box)!.center.y > back.y : openingPlacement(light(side, 0, L / 2), box)!.center.x > back.x;
    // its doors are on a long side
    const rot: Rotation = lying ? (low ? 90 : 270) : low ? 0 : 180;
    const { widthMm: deep, depthMm: long } = FURNITURE_DEFS.closet;
    const off = deep / 2 + LINING_MM;
    const closets = Array.from({ length: CLOSETS }, (_, n): FurnitureEntity => {
      const s = (n - (CLOSETS - 1) / 2) * (long + 50);
      const [cx, cy] = lying ? [back.x + s, low ? q.minY + off : q.maxY - off] : [low ? q.minX + off : q.maxX - off, back.y + s];
      return { id: `${id}-closet-${n + 1}`, kind: 'furniture', levelId: x.levelId, type: 'closet', cx: Math.round(cx), cy: Math.round(cy), rot };
    });
    const parts = [box, ...ways, light(side, 1, L / 4), light(side, 2, (3 * L) / 4), ...closets, ...moved];
    out.push({ id, on, moved, wideMm: Math.min(ma.wideMm, mb.wideMm), score: moved.length * 100 - Math.min(ma.wideMm, mb.wideMm) / 100, next: keepTags(d, f, { ...d, entities: { ...d.entities, ...Object.fromEntries(parts.map((e) => [e.id, e])) } }) });
  }
  return out.sort((p, q) => p.score - q.score);
}

export interface FloorWalk {
  next: Design;
  on: ContainerEntity;
  moved: FurnitureEntity[];
  /** from stair head to stair head by way of it, and how much of that is outdoors, mm; null when it cannot be worked out */
  walkMm: number | null;
  outdoorsMm: number;
}
const GUARD_MM = 1067;
/** A door in the outside wall of a container, its middle at a point of the wall. */
function doorAt(id: string, c: ContainerEntity, at: Pt): OpeningEntity | null {
  const q = containerRect(c);
  const [widthMm, lengthMm] = [q.maxX - q.minX, q.maxY - q.minY].sort((a, b) => a - b) as [number, number];
  for (const side of ['N', 'S', 'E', 'W'] as const) {
    const long = side === 'N' || side === 'S' ? lengthMm : widthMm;
    const door = (offsetMm: number) => ({ id, levelId: c.levelId, kind: 'opening', type: 'door', hostId: c.id, side, offsetMm, widthMm: OPENING_DEFS.door.widthMm, heightMm: OPENING_DEFS.door.heightMm, sillMm: 0 }) as OpeningEntity;
    const p = openingPlacement(door(long / 2), c)!;
    const along = (at.x - p.center.x) * p.dir.x + (at.y - p.center.y) * p.dir.y;
    if (Math.abs((at.x - p.center.x) * p.normal.x + (at.y - p.center.y) * p.normal.y) > 200 || Math.abs(along) > long / 2) continue;
    for (const s of [1, -1]) {
      const o = door(Math.round(long / 2 + s * along));
      const q = openingPlacement(o, c)!;
      if (Math.hypot(q.center.x - at.x, q.center.y - at.y) < 200) return o;
    }
  }
  return null;
}
/** Covered decks on the roof of a container below, with a door into both parts: outdoors, without another container. */
export function floorWalks(d: Design, f: Facts, x: FloorParts): FloorWalk[] {
  return [...bays(d, f, x, 'gallery', [OPEN_MM.at(-1)!])].flatMap(({ on, r, id, ma, mb }): FloorWalk[] => {
    const at = [ma, mb].map((m): Pt => {
      const face = sharedFace(containerRect(m.c), r)!;
      const t = face.from + m.offsetMm + m.wideMm / 2;
      return face.axis === 'y' ? { x: t, y: face.at } : { x: face.at, y: t };
    }) as [Pt, Pt];
    const doors = [ma, mb].flatMap((m, n) => doorAt(`${id}-door-${n + 1}`, m.c, at[n]!) ?? []);
    if (doors.length < 2) return [];
    const slab = (type: 'deck' | 'roofFlat', name: string): OutdoorEntity => ({ id: name, kind: 'outdoor', type, levelId: x.levelId, cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, rot: 0, widthMm: Math.round(r.maxX - r.minX), depthMm: Math.round(r.maxY - r.minY), ...(type === 'deck' ? { guardMm: GUARD_MM } : {}) });
    const moved = [...ma.moved, ...mb.moved];
    const parts = [slab('deck', id), slab('roofFlat', `${id}-roof`), ...doors, ...moved];
    const next = keepTags(d, f, { ...d, entities: { ...d.entities, ...Object.fromEntries(parts.map((e) => [e.id, e])) } });
    const outdoorsMm = Math.hypot(at[0].x - at[1].x, at[0].y - at[1].y);
    const g = designFacts(next);
    // the heads belong to the two parts in the same order as the doors
    const legs = x.heads?.map((h, n) => {
      const room = g.rooms.find((q) => q.room.levelId === x.levelId && inside(q, h));
      const c = containerRect([ma, mb][n]!.c);
      const m = middle(c);
      const step = { x: at[n]!.x + Math.sign(m.x - at[n]!.x) * (sharedFace(c, r)!.axis === 'x' ? 400 : 0), y: at[n]!.y + (sharedFace(c, r)!.axis === 'y' ? Math.sign(m.y - at[n]!.y) * 400 : 0) };
      const to = g.rooms.find((q) => q.room.levelId === x.levelId && inside(q, step));
      return room && to ? indoorWay(g, room, h, to, step) : null;
    });
    const walkMm = legs && legs.every((l) => l !== null) ? legs.reduce((s: number, l) => s + l! + 400, 0) + outdoorsMm : null;
    return [{ next, on, moved, walkMm, outdoorsMm }];
  }).sort((p, q) => p.moved.length - q.moved.length);
}
