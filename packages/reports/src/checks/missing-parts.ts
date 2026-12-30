/**
 * What a design lacks after it was changed by hand (owner's request 2026-12-30: Auto-Correct has to reach every kind of
 * problem it can): a wall that no longer meets another, a TV with no seat before it, a kitchen without one of its three
 * appliances. Only ways are made here; each is judged on the whole design in correct.ts, and nothing locked moves.
 */
import { FURNITURE_DEFS, formatLength, frontSize, furnitureFront, type Design, type FurnitureEntity, type FurnitureType, type WallEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, furnitureRect, interiorRect, sharedFace, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import { isPiped, placer } from '../space/arrange.js';
import type { Facts, RoomFacts } from './facts.js';
import { withWallMoved } from './move-wall.js';

export interface Way {
  next: Design;
  label: string;
  score: number;
}

/** a gap in the walls wider than this was not made by moving one of them */
const GAP_MM = 1200;
/** an end this near to another wall or to the shell meets it */
const MEETS_MM = 60;
const SHELL_MM = 160;
const put = (d: Design, e: Design['entities'][string]): Design => ({ ...d, entities: { ...d.entities, [e.id]: e } });
const grown = (r: Rect, mm: number): Rect => ({ minX: r.minX - mm, maxX: r.maxX + mm, minY: r.minY - mm, maxY: r.maxY + mm });

/** Inner walls that end in the open near another one: made longer up to it, or the other one moved back to them. */
export function closedGaps(d: Design, levels: ReadonlySet<string>): Way[] {
  const out: Way[] = [];
  const len = (mm: number) => formatLength(mm, d.units);
  const walls = Object.values(d.entities).filter((e): e is WallEntity => e.kind === 'wall' && levels.has(e.levelId));
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' && levels.has(e.levelId) ? [{ L: e.levelId, i: interiorRect(e), r: containerRect(e) }] : []));
  for (const w of walls) {
    const flat = Math.abs(w.y1 - w.y2) < 1;
    if (!flat && Math.abs(w.x1 - w.x2) >= 1) continue;
    const others = walls.filter((v) => v !== w && v.levelId === w.levelId);
    for (const end of [1, 2] as const) {
      const p: Pt = end === 1 ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 };
      const q: Pt = end === 1 ? { x: w.x2, y: w.y2 } : { x: w.x1, y: w.y1 };
      const u = flat ? { x: Math.sign(p.x - q.x), y: 0 } : { x: 0, y: Math.sign(p.y - q.y) };
      if (others.some((v) => containsPt(grown(wallObstacle(v, 0), MEETS_MM), p))) continue;
      const home = boxes.find((b) => b.L === w.levelId && containsPt(b.r, p));
      if (!home) continue;
      const edge = u.x > 0 ? home.i.maxX - p.x : u.x < 0 ? p.x - home.i.minX : u.y > 0 ? home.i.maxY - p.y : p.y - home.i.minY;
      if (edge < SHELL_MM) continue;
      // what lies ahead of it: another wall, or the shell
      const ahead = others.flatMap((v) => {
        const r = wallObstacle(v, 0);
        const over = flat ? p.y > r.minY - MEETS_MM && p.y < r.maxY + MEETS_MM : p.x > r.minX - MEETS_MM && p.x < r.maxX + MEETS_MM;
        const far = u.x > 0 ? r.minX - p.x : u.x < 0 ? p.x - r.maxX : u.y > 0 ? r.minY - p.y : p.y - r.maxY;
        return over && far > 0 && far <= GAP_MM ? [{ v, far }] : [];
      }).sort((a, b) => a.far - b.far)[0];
      const by = ahead?.far ?? (edge <= GAP_MM ? edge : null);
      if (by === null) continue;
      if (!w.locked) {
        const to = { x: Math.round(p.x + u.x * by), y: Math.round(p.y + u.y * by) };
        let next = put(d, end === 1 ? { ...w, x1: to.x, y1: to.y } : { ...w, x2: to.x, y2: to.y });
        // a door is measured from the first end
        if (end === 1) for (const o of Object.values(d.entities)) if (o.kind === 'opening' && o.hostId === w.id) next = put(next, { ...o, offsetMm: o.offsetMm + Math.round(by) });
        out.push({ next, label: `Close the gap between two walls: one becomes ${len(by)} longer`, score: by });
      }
      if (ahead) {
        const line = flat ? ahead.v.x1 : ahead.v.y1;
        const mm = Math.round((flat ? p.x : p.y) - line);
        const next = Math.abs(flat ? ahead.v.x1 - ahead.v.x2 : ahead.v.y1 - ahead.v.y2) < 1 ? withWallMoved(d, ahead.v.id, mm) : null;
        if (next) out.push({ next, label: `Move a wall ${len(Math.abs(mm))} back to the wall that ended on it`, score: Math.abs(mm) + 100 });
      }
    }
  }
  // several gaps left by one moved wall: all of them at once
  return out.sort((a, b) => a.score - b.score);
}

/** as in render3d/src/sense.ts */
const SEAT = /^(sofa|loveseat|armchair|theaterSeats)$/;
/** between a TV and the seat before it, planning values for looking at it, mm */
const VIEW_MM: readonly [number, number] = [700, 4500];
const VIEW_GOOD_MM = 2400;
/** A TV where a seat looks at it, or a seat where it looks at the TV: moved only. */
export function facingSeat(f: Facts, rooms: readonly RoomFacts[]): Way[] {
  const { d } = f;
  const out: Way[] = [];
  const faces = (tv: FurnitureEntity, seat: FurnitureEntity): number | null => {
    const [g, h] = [furnitureFront(tv.type, tv.rot), furnitureFront(seat.type, seat.rot)];
    if (g.x !== -h.x || g.y !== -h.y) return null;
    const [dx, dy] = [seat.cx - tv.cx, seat.cy - tv.cy];
    const aside = Math.abs(g.x ? dy : dx);
    const far = (g.x ? dx * g.x : dy * g.y) - (frontSize(tv.type).deepMm + frontSize(seat.type).deepMm) / 2;
    return aside <= 700 && far >= VIEW_MM[0] && far <= VIEW_MM[1] ? Math.abs(far - VIEW_GOOD_MM) + aside : null;
  };
  for (const r of rooms)
    for (const tv of r.furniture.filter((e) => e.type === 'tvStand' && !e.locked)) {
      const tries: { next: Design; label: string; score: number }[] = [];
      // in its own room first; without a seat there, in one that has some
      for (const q of [r, ...f.rooms.filter((x) => x !== r && x.room.levelId === r.room.levelId && ['living', 'theater', 'kitchen'].includes(x.kind))]) {
        const seats = q.furniture.filter((e) => SEAT.test(e.type));
        const place = seats.length ? placer(d, q) : null;
        if (!place) continue;
        const taken = q.furniture.filter((e) => e !== tv).map(furnitureRect);
        for (const s of place.spots(tv, taken)) {
          const best = Math.min(...seats.map((e) => faces(s, e) ?? Infinity));
          if (best < Infinity) tries.push({ next: put(d, s), label: `Move the ${FURNITURE_DEFS.tvStand.label.toLowerCase()}${q === r ? '' : ` to ${q.name},`} to where a seat looks at it`, score: best + Math.hypot(s.cx - tv.cx, s.cy - tv.cy) / 4 + (q === r ? 0 : 3000) });
        }
        if (q !== r) continue;
        for (const e of seats.filter((x) => !x.locked))
          for (const s of place.spots(e, q.furniture.filter((x) => x !== e).map(furnitureRect))) {
            const good = faces(tv, s);
            if (good !== null) tries.push({ next: put(d, s), label: `Move the ${FURNITURE_DEFS[e.type].label.toLowerCase()} to where it looks at the TV`, score: good + 400 + Math.hypot(s.cx - e.cx, s.cy - e.cy) / 4 });
          }
        // a seat may also stand free in the room, right before it
        const g = furnitureFront(tv.type, tv.rot);
        for (const e of seats.filter((x) => !x.locked)) {
          const others = q.furniture.filter((x) => x !== e).map(furnitureRect);
          const rot = ([0, 90, 180, 270] as const).find((t) => { const h = furnitureFront(e.type, t); return h.x === -g.x && h.y === -g.y; })!;
          for (let gap = VIEW_MM[0] + 20; gap <= VIEW_MM[1]; gap += 200) {
            const far = gap + (frontSize(tv.type).deepMm + frontSize(e.type).deepMm) / 2;
            const s: FurnitureEntity = { ...e, rot, cx: Math.round(tv.cx + g.x * far), cy: Math.round(tv.cy + g.y * far) };
            if (place.allowed(s, others)) tries.push({ next: put(d, s), label: `Move the ${FURNITURE_DEFS[e.type].label.toLowerCase()} to where it looks at the TV`, score: Math.abs(gap - VIEW_GOOD_MM) + 300 + Math.hypot(s.cx - e.cx, s.cy - e.cy) / 4 });
          }
        }
      }
      out.push(...apartFrom(tries, 5));
    }
  return out;
}
/** the best of them, each at a place of its own; labels tell them apart */
function apartFrom(tries: Way[], most: number): Way[] {
  const kept: Way[] = [];
  for (const t of tries.sort((a, b) => a.score - b.score)) {
    if (kept.length >= most) break;
    if (kept.some((k) => Math.abs(k.score - t.score) < 40)) continue;
    kept.push(kept.some((k) => k.label === t.label) ? { ...t, label: `${t.label}, place ${kept.length + 1}` } : t);
  }
  return kept;
}

/** stands outdoors as well as indoors: bins, a water heater or an air handler in its own housing, a sauna */
const OUTDOORS_TOO = /^(trashBins|waterHeater|hvac|sauna|storageRack)/;
/** Things of the house that ended up beside it: in no room or container, and on no deck, porch or patio. */
export function outsideItems(f: Facts): FurnitureEntity[] {
  const es = Object.values(f.d.entities);
  const on = es.flatMap((e) => (e.kind === 'container' ? [{ L: e.levelId, r: containerRect(e) }] : e.kind === 'outdoor' ? [{ L: e.levelId, r: entityRect(f.d, e)! }] : []));
  return es.filter((e): e is FurnitureEntity => {
    if (e.kind !== 'furniture' || OUTDOORS_TOO.test(e.type)) return false;
    const p = { x: e.cx, y: e.cy };
    return on.some((q) => q.L === e.levelId) && !on.some((q) => q.L === e.levelId && containsPt(q.r, p)) && !f.rooms.some((r) => r.room.levelId === e.levelId && r.room.rects.some((q) => containsPt(q, p)));
  });
}
/** Any free place at a wall of its own room, the nearest first: for what no arrangement of the whole room was found for. */
export function elsewhereInRoom(f: Facts, ids: readonly string[]): Way[] {
  return f.rooms.flatMap((r) => {
    const items = r.furniture.filter((e) => ids.includes(e.id) && !e.locked && !isPiped(e));
    const place = items.length ? placer(f.d, r) : null;
    if (!place) return [];
    return items.flatMap((e) => apartFrom(place.spots(e, r.furniture.filter((x) => x !== e).map(furnitureRect)).map((s): Way => ({ next: put(f.d, s), label: `Move the ${FURNITURE_DEFS[e.type].label.toLowerCase()} to a free wall of ${r.name}`, score: Math.hypot(s.cx - e.cx, s.cy - e.cy) })), 6));
  });
}
/** A bed that is too large for its room, as a twin: the owner's choice, and the last one. */
export function twinInstead(f: Facts, ids: readonly string[]): Way[] {
  return f.rooms.flatMap((r) => r.furniture.filter((e) => ids.includes(e.id) && !e.locked && /^bed(King|Queen|Full)$/.test(e.type)).flatMap((e) => {
    const place = placer(f.d, r);
    const twin: FurnitureEntity = { ...e, type: 'bedTwin' };
    return apartFrom((place?.spots(twin, r.furniture.filter((x) => x !== e).map(furnitureRect)) ?? []).map((s): Way => ({ next: put(f.d, s), label: `Use a twin bed instead of the ${FURNITURE_DEFS[e.type].label.toLowerCase()} in ${r.name}`, score: Math.hypot(s.cx - e.cx, s.cy - e.cy) })), 5);
  }));
}
const BELONGS: readonly [RegExp, RegExp][] = [
  [/^(stove|fridge|sink|dishwasher|counter|island|pantry|rangeHood)/, /^(stove|fridge|sink|dishwasher|counter)/],
  [/^(toilet|vanity|shower|bathtub)/, /^(toilet|vanity|shower|bathtub)/],
  [/^(washer|dryer|utilitySink)/, /^(washer|dryer)/],
  [/^(bed|nightstand|dresser|closet)/, /^bed/],
  [/^dining/, /^dining|^stove/],
];
/** An item that stands outside the home, back in the room with the things it belongs to. */
export function broughtIn(f: Facts, items: readonly FurnitureEntity[]): Way[] {
  const { d } = f;
  return items.filter((e) => !e.locked).flatMap((e) => {
    const with_ = BELONGS.find(([t]) => t.test(e.type))?.[1] ?? /^(sofa|loveseat|armchair|tvStand|desk)/;
    const ways = f.rooms.filter((r) => r.room.levelId === e.levelId).flatMap((r) => {
      const near = r.furniture.filter((x) => with_.test(x.type));
      const place = near.length ? placer(d, r) : null;
      if (!place) return [];
      return place.spots(e, r.furniture.map(furnitureRect)).map((s): Way => ({ next: put(d, s), label: `Bring the ${FURNITURE_DEFS[e.type].label.toLowerCase()} back in, to ${r.name}`, score: Math.min(...near.map((n) => Math.hypot(n.cx - s.cx, n.cy - s.cy))) + Math.hypot(s.cx - e.cx, s.cy - e.cy) / 2 }));
    });
    return apartFrom(ways, 6);
  });
}

/** The stove, fridge or sink a kitchen lacks, at a free wall as near to the others as can be. */
export function missingAppliance(f: Facts, rooms: readonly RoomFacts[], type: Extract<FurnitureType, 'stove' | 'fridge' | 'sink'>): Way[] {
  const { d } = f;
  // the one that stands outside comes back before another is bought
  const back = broughtIn(f, outsideItems(f).filter((e) => e.type === type));
  if (back.length) return back;
  return rooms.flatMap((r) => {
    const near = r.furniture.filter((e) => /^(stove|fridge|sink|dishwasher|counter)/.test(e.type));
    const place = placer(d, r);
    const by = near[0];
    if (!place || !by || r.furniture.some((e) => e.type === type)) return [];
    const taken = r.furniture.map(furnitureRect);
    const e = { id: `${type}-by-${by.id}`, kind: 'furniture', levelId: r.room.levelId, type, cx: 0, cy: 0, rot: 0 } as FurnitureEntity;
    const spots = place.spots(e, taken).map((s): Way => ({ next: put(d, s), label: `Add a ${FURNITURE_DEFS[type].label.toLowerCase()} in ${r.name}`, score: Math.min(...near.map((n) => Math.hypot(n.cx - s.cx, n.cy - s.cy))) }));
    return apartFrom(spots, 6);
  });
}

/** Inner walls moved past the place where they close a room: back to the end of an opening between containers, or of the walls that stand square to them. */
export function closingLines(d: Design, levels: ReadonlySet<string>): Way[] {
  const out: Way[] = [];
  const es = Object.values(d.entities);
  const walls = es.filter((e): e is WallEntity => e.kind === 'wall' && levels.has(e.levelId));
  const joins = es.flatMap((e) => {
    if (e.kind !== 'join' || !levels.has(e.levelId) || !e.removal) return [];
    const [a, b] = [d.entities[e.a], d.entities[e.b]];
    const face = a?.kind === 'container' && b?.kind === 'container' ? sharedFace(containerRect(a), containerRect(b)) : null;
    // the edge of the opening runs square to the face, so a wall square to the face can end on it
    return face ? [{ L: e.levelId, axis: face.axis, at: face.at, ends: [face.from + e.removal.offsetMm, face.from + e.removal.offsetMm + e.removal.widthMm] }] : [];
  });
  for (const w of walls) {
    const flat = Math.abs(w.y1 - w.y2) < 1;
    if (w.locked || (!flat && Math.abs(w.x1 - w.x2) >= 1)) continue;
    const line = flat ? w.y1 : w.x1;
    const [lo, hi] = flat ? [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)] : [Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)];
    const near = (v: number) => v > lo - SHELL_MM && v < hi + SHELL_MM;
    const lines = new Set([
      ...joins.flatMap((j) => (j.L === w.levelId && (j.axis === 'x') === flat && near(j.at) ? j.ends : [])),
      ...walls.flatMap((v) => (v === w || v.levelId !== w.levelId || (flat ? Math.abs(v.x1 - v.x2) >= 1 || !near(v.x1) : Math.abs(v.y1 - v.y2) >= 1 || !near(v.y1)) ? [] : flat ? [v.y1, v.y2] : [v.x1, v.x2])),
    ].map(Math.round));
    for (const to of lines) {
      const by = to - line;
      if (Math.abs(by) < 20 || Math.abs(by) > GAP_MM) continue;
      const next = withWallMoved(d, w.id, by);
      if (next) out.push({ next, label: `Move an inner wall ${formatLength(Math.abs(by), d.units)} ${flat ? (by > 0 ? 'down' : 'up') : by > 0 ? 'right' : 'left'}, to where it closes the room`, score: Math.abs(by) });
    }
  }
  return out.sort((a, b) => a.score - b.score).slice(0, 12);
}
