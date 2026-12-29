/**
 * Standing the things of a bedroom so that people can use them (directive 2026-12-28, section 7): the bed with
 * its head at a wall and both sides free where the room allows it, then what else stands there. Same items,
 * same sizes: nothing is exchanged or left out. Always the same answer for the same room.
 */
import { FURNITURE_DEFS, furnitureFront, inFrontOf, type Design, type FurnitureEntity, type FurnitureType, type OpeningEntity, type Rotation } from '@contain3r/model/v4';
import { containerRect, entityRect, intersectionArea, openingHost, openingPlacement, unionRect, wallObstacle, type Rect } from '@contain3r/geometry';
import { swingRect } from '@contain3r/engine';
import type { Facts, RoomFacts } from '../checks/facts.js';
import { furnitureFit } from './fit.js';

const TURNS: readonly Rotation[] = [0, 90, 180, 270];
/** behind a thing: also past the steel corner posts, which stand 34 mm out of the lining where containers are joined */
const GAP = 40;
const POST_MM = 180;
const STEP = 150;
/** kept free before a door, both sides */
const DOOR_MM = 760;
const NIGHT = 'nightstand';
/** beds tried with everything else; the rest is only looked at on its own */
const BEDS = 10;

export interface Arrangement {
  items: FurnitureEntity[];
  /** higher is better */
  worth: number;
}
const hit = (a: Rect, b: Rect) => intersectionArea(a, b) > 1;
const across = (t: FurnitureType, rot: Rotation) => {
  const { widthMm: w, depthMm: h } = FURNITURE_DEFS[t];
  return rot % 180 ? { x: h, y: w } : { x: w, y: h };
};
const POINTS = { good: 2, tight: 1, poor: -2 } as const;

/** How well a room's things can be used, with the bed counting most. */
export function roomFit(f: Facts, r: RoomFacts, items: readonly FurnitureEntity[]): number {
  const fit = furnitureFit(f, { ...r, furniture: [...items] });
  let n = 0;
  for (const x of fit) {
    const bed = /^bed/.test(x.type);
    // between two that are both tight the one with more room is better
    const gap = x.short.reduce((m, s) => m + Math.min(1, s.mm / s.goodMm), 0) - x.short.length;
    n += (bed ? 3 : 1) * (POINTS[x.state] + gap * 0.5);
  }
  return n;
}

/** Where things can stand in a room: on its floor, with their back to a wall, clear of walls, posts, stairs, doors and windows. */
export function placer(d: Design, r: RoomFacts) {
  const floor = r.finished?.rects ?? [];
  if (!floor.length) return null;
  const L = r.room.levelId;
  const es = Object.values(d.entities);
  const below = d.levels[d.levels.findIndex((l) => l.id === L) - 1]?.id;
  const solid = es.flatMap((e): Rect[] => (e.kind === 'wall' && e.levelId === L ? [wallObstacle(e, 0)] : e.kind === 'outdoor' && e.type === 'stairsInterior' && (e.levelId === L || e.levelId === below) ? [entityRect(d, e)!] : []));
  // the posts of joined containers stay, also in the middle of a room
  for (const e of es) if (e.kind === 'container' && r.room.containerIds.includes(e.id)) {
    const c = containerRect(e);
    for (const x of [c.minX, c.maxX - POST_MM]) for (const y of [c.minY, c.maxY - POST_MM]) solid.push({ minX: x, maxX: x + POST_MM, minY: y, maxY: y + POST_MM });
  }
  const ways = r.openings.flatMap(({ o, passage }): Rect[] => {
    if (o.hostId === null) return [];
    const p = openingPlacement(o, openingHost(d, o));
    if (!p || !passage) return [];
    const [dx, dy] = [Math.abs(p.normal.x) * DOOR_MM, Math.abs(p.normal.y) * DOOR_MM];
    const swing = swingRect(d, o as OpeningEntity & { hostId: string });
    return [{ minX: Math.min(p.a.x, p.b.x) - dx, maxX: Math.max(p.a.x, p.b.x) + dx, minY: Math.min(p.a.y, p.b.y) - dy, maxY: Math.max(p.a.y, p.b.y) + dy }, ...(swing ? [swing] : [])];
  });
  // every one of the floor: one that lies partly in this room is no opening of it
  const openings = es.filter((o): o is OpeningEntity & { hostId: string } => o.kind === 'opening' && o.levelId === L && o.hostId !== null);
  const size = (q: Rect) => (q.maxX - q.minX) * (q.maxY - q.minY);
  const inside = (q: Rect) => size(q) - floor.reduce((n, p) => n + intersectionArea(p, q), 0) < 200;
  const blocked = [...solid, ...ways];
  const allowed = (e: FurnitureEntity, taken: readonly Rect[]) => {
    const q = entityRect(d, e)!;
    return inside(q) && !blocked.some((b) => hit(b, q)) && !taken.some((b) => hit(b, q)) && !openings.some((o) => inFrontOf(d, o, [e], 0, true).length);
  };
  const b = unionRect(floor)!;
  const lines = { x: [...new Set(floor.flatMap((q) => [q.minX, q.maxX]))], y: [...new Set(floor.flatMap((q) => [q.minY, q.maxY]))] };
  /** every place with its back at a wall */
  const spots = (e: FurnitureEntity, taken: readonly Rect[]): FurnitureEntity[] => {
    const out: FurnitureEntity[] = [];
    for (const rot of TURNS) {
      const g = furnitureFront(e.type, rot);
      const s = across(e.type, rot);
      const [deep, wide] = g.x ? [s.x, s.y] : [s.y, s.x];
      const [lo, hi] = g.x ? [b.minY, b.maxY] : [b.minX, b.maxX];
      const at = new Set([(lo + hi) / 2, lo + wide / 2 + GAP, hi - wide / 2 - GAP]);
      for (let t = lo + wide / 2 + GAP; t <= hi - wide / 2; t += STEP) at.add(t);
      for (const wall of g.x ? lines.x : lines.y) for (const t of at) {
        const c = wall + (g.x + g.y) * (deep / 2 + GAP);
        const p: FurnitureEntity = { ...e, rot, cx: Math.round((g.x ? c : t) * 2) / 2, cy: Math.round((g.x ? t : c) * 2) / 2 };
        const q = entityRect(d, p)!;
        const behind = g.x ? { ...q, minX: g.x > 0 ? wall - 40 : wall, maxX: g.x > 0 ? wall : wall + 40 } : { ...q, minY: g.y > 0 ? wall - 40 : wall, maxY: g.y > 0 ? wall : wall + 40 };
        // its back is at a wall, not at open floor
        if (floor.reduce((n, k) => n + intersectionArea(k, behind), 0) > size(behind) * 0.1) continue;
        if (allowed(p, taken)) out.push(p);
      }
    }
    return out;
  };
  return { allowed, spots, size };
}

/** Has pipes, a duct or a wire of its own behind it: it stays where it is. A pantry cabinet has none. */
const PIPED = /^(washer|dryer|waterHeater|hvac|sauna|utilitySink)/;
export const isPiped = (e: FurnitureEntity) => e.type !== 'pantry' && (PIPED.test(e.type) || ['bath', 'kitchen', 'laundry'].includes(FURNITURE_DEFS[e.type].category));

/** Ways to stand the things of a room with one bed, the best first; `add`: something it does not have yet. */
export function arrangeBedroom(d: Design, f: Facts, r: RoomFacts, add: FurnitureType | null = null, most = 3): Arrangement[] {
  const beds = r.furniture.filter((e) => /^bed/.test(e.type));
  const rest = r.furniture.filter((e) => !beds.includes(e));
  // a bathtub or a stove has pipes behind it: such a room is not rearranged here
  if (beds.length !== 1 || r.furniture.some((e) => e.locked) || rest.some(isPiped) || rest.length > 7) return [];
  const bed = beds[0]!;
  const place = placer(d, r);
  if (!place) return [];
  const { allowed, spots, size } = place;
  const L = r.room.levelId;
  const night = rest.filter((e) => e.type === NIGHT);
  const others: FurnitureEntity[] = [...rest.filter((e) => e.type !== NIGHT && !/Chair$/.test(e.type)), ...(add ? [{ id: `${add}-${bed.id}`, levelId: L, kind: 'furniture', type: add, cx: 0, cy: 0, rot: 0 } as FurnitureEntity] : [])].sort((p, q) => size(entityRect(d, q)!) - size(entityRect(d, p)!) || (p.id < q.id ? -1 : 1));
  const chairs = rest.filter((e) => /Chair$/.test(e.type));
  if (chairs.length > 1 || (chairs.length && !others.some((e) => e.type === 'desk'))) return [];
  const starts = [...(allowed(bed, []) ? [bed] : []), ...spots(bed, [])].map((e) => ({ e, w: roomFit(f, r, [e]) })).sort((p, q) => q.w - p.w).slice(0, BEDS);
  const out: Arrangement[] = [];
  for (const { e: at } of starts) {
    const items: FurnitureEntity[] = [at];
    const taken = () => items.map((e) => entityRect(d, e)!);
    const g = furnitureFront(at.type, at.rot);
    const q = entityRect(d, at)!;
    let ok = true;
    for (const [i, e] of night.entries()) {
      const s = across(e.type, at.rot);
      const beside = (side: 1 | -1): FurnitureEntity =>
        g.x ? { ...e, rot: at.rot, cx: (g.x > 0 ? q.minX : q.maxX) + (g.x * s.x) / 2, cy: side > 0 ? q.maxY + s.y / 2 + 10 : q.minY - s.y / 2 - 10 } : { ...e, rot: at.rot, cy: (g.y > 0 ? q.minY : q.maxY) + (g.y * s.y) / 2, cx: side > 0 ? q.maxX + s.x / 2 + 10 : q.minX - s.x / 2 - 10 };
      const p = (i % 2 ? [-1, 1] : [1, -1]).map((k) => beside(k as 1 | -1)).find((x) => allowed(x, taken()));
      if (!p) ok = false;
      else items.push(p);
    }
    if (!ok) continue;
    for (const e of others) {
      const best = spots(e, taken()).filter((p, i, all) => i % Math.max(1, Math.ceil(all.length / 40)) === 0).map((p) => ({ p, w: roomFit(f, r, [...items, p]) })).sort((x, y) => y.w - x.w)[0];
      if (!best) {
        ok = false;
        break;
      }
      items.push(best.p);
      const chair = e.type === 'desk' ? chairs[0] : undefined;
      if (chair) {
        const c = chairAt(best.p, chair);
        if (!allowed(c, taken())) {
          ok = false;
          break;
        }
        items.push(c);
      }
    }
    if (ok) out.push({ items, worth: roomFit(f, r, items) });
  }
  return out.sort((p, q) => q.worth - p.worth).slice(0, most);
}

/** A TV with the seats before it, and what stands between them: they only make sense together. */
export function viewingGroups(d: Design, furniture: readonly FurnitureEntity[]): { tv: FurnitureEntity; with: FurnitureEntity[] }[] {
  const taken = new Set<string>();
  return furniture.filter((e) => e.type === 'tvStand').flatMap((tv) => {
    const g = furnitureFront(tv.type, tv.rot);
    const t = entityRect(d, tv)!;
    const wide = g.x ? t.maxY - t.minY : t.maxX - t.minX;
    const seen = furniture.filter((e) => {
      if (taken.has(e.id) || !/^(sofa|loveseat|sectional|armchair|recliner|coffeeTable)/.test(e.type)) return false;
      const [x, y] = [e.cx - tv.cx, e.cy - tv.cy];
      const ahead = x * g.x + y * g.y;
      return ahead > 0 && ahead < 5000 && Math.abs(x * g.y) + Math.abs(y * g.x) < wide / 2 + 1500;
    });
    if (!seen.some((e) => e.type !== 'coffeeTable')) return [];
    for (const e of seen) taken.add(e.id);
    return [{ tv, with: seen }];
  });
}

/** more room between a TV and its seats, where they stand too close or a better wall is farther away */
const FARTHER = [0, 300, 600, 900, 1500] as const;
/** the group at another place of its TV: the same arrangement, turned with it */
function turned(group: { tv: FurnitureEntity; with: FurnitureEntity[] }, to: FurnitureEntity, farther: number): FurnitureEntity[] {
  const [f, g] = [furnitureFront(group.tv.type, group.tv.rot), furnitureFront(to.type, to.rot)];
  return [to, ...group.with.map((e) => {
    const [x, y] = [e.cx - group.tv.cx, e.cy - group.tv.cy];
    const ahead = x * f.x + y * f.y + (e.type === 'coffeeTable' ? farther / 2 : farther);
    const aside = y * f.x - x * f.y;
    return { ...e, rot: ((e.rot + to.rot - group.tv.rot + 360) % 360) as Rotation, cx: Math.round(to.cx + ahead * g.x - aside * g.y), cy: Math.round(to.cy + ahead * g.y + aside * g.x) };
  })];
}

/**
 * New places for things of a room that something else now stands on: each to the nearest free place with its
 * back at a wall and room before it, a desk with its chair, a TV with its seats; `not`: floor to keep free. Null when one of them has none, or has pipes behind it.
 */
export function resettled(d: Design, r: RoomFacts, ids: ReadonlySet<string>, not: readonly Rect[] = []): FurnitureEntity[] | null {
  const place = placer(d, r);
  if (!place) return null;
  const moved = r.furniture.filter((e) => ids.has(e.id));
  const groups = viewingGroups(d, r.furniture).filter((g) => [g.tv, ...g.with].some((e) => ids.has(e.id)));
  const grouped = new Set(groups.flatMap((g) => [g.tv, ...g.with]).map((e) => e.id));
  if ([...grouped].some((id) => !ids.has(id))) return resettled(d, r, new Set([...ids, ...grouped]), not);
  const fixed = (e: FurnitureEntity) => e.locked || isPiped(e);
  if (moved.some((e) => fixed(e) || (!grouped.has(e.id) && /^(diningTable|coffeeTable|tvStand|theater)/.test(e.type)))) return null;
  const chairs = moved.filter((e) => /Chair$/.test(e.type));
  const out: FurnitureEntity[] = [];
  const taken = [...r.furniture.filter((e) => !ids.has(e.id)).map((e) => entityRect(d, e)!), ...not];
  const before = (e: FurnitureEntity, mm: number): Rect => {
    const q = entityRect(d, e)!;
    const g = furnitureFront(e.type, e.rot);
    return { minX: q.minX - (g.x < 0 ? mm : 0), maxX: q.maxX + (g.x > 0 ? mm : 0), minY: q.minY - (g.y < 0 ? mm : 0), maxY: q.maxY + (g.y > 0 ? mm : 0) };
  };
  const fronts = r.furniture.filter((e) => !ids.has(e.id) && !/Chair$|Table/.test(e.type)).map((e) => before(e, 610));
  const clear = (q: Rect) => !fronts.some((x) => hit(x, q));
  const far = (p: FurnitureEntity, e: FurnitureEntity) => Math.hypot(p.cx - e.cx, p.cy - e.cy) + (p.rot === e.rot ? 0 : 300);
  for (const g of groups) {
    const at = place.spots(g.tv, taken).flatMap((p) => FARTHER.map((mm) => ({ items: turned(g, p, mm), mm })))
      .filter(({ items }) => items.every((e) => place.allowed(e, taken) && clear(entityRect(d, e)!)) && !taken.some((q) => hit(q, before(items[0]!, 760))))
      .map((o) => ({ ...o, w: o.items.reduce((n, e) => n + far(e, r.furniture.find((x) => x.id === e.id)!), 0) / o.items.length + o.mm }))
      .sort((a, b) => a.w - b.w || a.items[0]!.cx - b.items[0]!.cx || a.items[0]!.cy - b.items[0]!.cy)[0];
    if (!at) return null;
    out.push(...at.items);
    taken.push(...at.items.map((e) => before(e, e.type === 'coffeeTable' ? 0 : 610)));
  }
  for (const e of moved.filter((x) => !chairs.includes(x) && !grouped.has(x.id)).sort((p, q) => place.size(entityRect(d, q)!) - place.size(entityRect(d, p)!) || (p.id < q.id ? -1 : 1))) {
    // a desk only where its chair has a place too
    const with0 = e.type === 'desk' ? chairs[0] : undefined;
    const seated = (p: FurnitureEntity) => !with0 || place.allowed(chairAt(p, with0), taken);
    const at = place.spots(e, taken).filter((p) => !taken.some((q) => hit(q, before(p, 760))) && clear(entityRect(d, p)!) && seated(p)).sort((p, q) => far(p, e) - far(q, e) || p.cx - q.cx || p.cy - q.cy)[0];
    if (!at) return null;
    out.push(at);
    taken.push(before(at, 610));
    const chair = e.type === 'desk' ? chairs.shift() : undefined;
    if (chair) out.push(chairAt(at, chair));
  }
  return chairs.length ? null : out;
}
/** a chair before its desk */
function chairAt(desk: FurnitureEntity, chair: FurnitureEntity): FurnitureEntity {
  const n = furnitureFront(desk.type, desk.rot);
  const [ds, cs] = [across(desk.type, desk.rot), across(chair.type, chair.rot)];
  return { ...chair, rot: ((desk.rot + 180) % 360) as Rotation, cx: desk.cx + n.x * ((ds.x + cs.x) / 2 + 30), cy: desk.cy + n.y * ((ds.y + cs.y) / 2 + 30) };
}
