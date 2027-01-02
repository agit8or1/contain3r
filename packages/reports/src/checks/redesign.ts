/**
 * Redesign this area (directive 2026-12-27, phase 25): other layouts for the furniture and fixtures of one or more
 * rooms, with everything outside them left as it is. What belongs together stays together: a table with its
 * chairs, a bed with its nightstands, a kitchen run. Only layouts are made here; whether one may be offered is for
 * the full check of the whole home to say (`redesignProposals` in correct.ts). Deterministic.
 */
import { inText, FURNITURE_DEFS, UNDER_WINDOW, formatLength, frontSize, furnitureFront, inFrontOf, levelElevationsMm, type Design, type FurnitureEntity, type HostedOpening, type Rotation } from '@contain3r/model/v4';
import { entityRect, expand, furnitureRect, intersectionArea, joinCut, openingHost, openingPlacement, unionRect, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import { buildCollisionWorld } from '@contain3r/render3d';
import { swingRect, zonesOf } from '@contain3r/engine';
import { SMALLER, follow, judging, newProblems, type Candidate, type CorrectionOptions, type CorrectionResult } from './correct.js';
import { designFacts, standingPlaces, type Facts, type RoomFacts } from './facts.js';
import { findings, fixtureLimits, type Finding } from './findings.js';
import { containersBeside } from './add-container.js';
import { wallMoves } from './move-wall.js';

/** what a layout is good for; each gives one alternative */
export const REDESIGN_AIMS = {
  near: 'close to how it is, pipes where they are',
  open: 'open floor in the middle',
  other: 'as different as it can be',
  pipes: 'fixtures next to the pipes of the next room',
} as const;
export type RedesignAim = keyof typeof REDESIGN_AIMS;

interface Group {
  /** the first is the one that stands against the wall */
  items: FurnitureEntity[];
  backed: boolean;
  wet: boolean;
  area: number;
}
interface Pose {
  items: FurnitureEntity[];
  rects: Rect[];
  /** those that are not chairs */
  heavy: Rect[];
  /** for each item, places to stand at it; one has to stay free */
  stand: Rect[][];
  /** clear floor a toilet needs, never built over */
  zones: Rect[];
  moved: number;
  turned: boolean;
  score: number;
}
const TURNS: readonly Rotation[] = [0, 90, 180, 270];
const FREE = /^(diningTable|island|coffeeTable|poolTable|pingPong)/;
const SEAT = /^(sofa|loveseat|sectional|armchair|recliner|theaterSeat)/i;
/** fixtures with pipes */
const WET = /^(sink|dishwasher|washer|waterHeater)/;
export const isWet = (e: FurnitureEntity): boolean => FURNITURE_DEFS[e.type].category === 'bath' || WET.test(e.type);
const KITCHEN = /^(fridge|stove|sink|dishwasher|counter|pantry)/;
const STEP = 100;
const NET = 200;
/** poses kept for a group, layouts kept while groups are added, and layouts handed over */
const POSES = 60;
const BEAM = 40;
const KEEP = 6;
/** layouts of a room tried when rooms are arranged one after the other */
const ROOM_TRIES = 4;
/** room kept in front of doorways, mm */
const DOORWAY = 900;
/** widest opening between containers that people use as a doorway; past a wider one furniture may stand in part of it */
const WAY_MM = 2500;

const cut = (a: Rect, b: Rect) => a.minX < b.maxX - 0.5 && b.minX < a.maxX - 0.5 && a.minY < b.maxY - 0.5 && b.minY < a.maxY - 0.5;
const gapOf = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minY - b.maxY, b.minY - a.maxY));
const size = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const outside = (floor: readonly Rect[], q: Rect) => size(q) - floor.reduce((s, p) => s + intersectionArea(p, q), 0);

/** What stands together: groups with their main item first. One locked item holds its whole group. `machines`: a dryer stays beside its washer. */
export function furnitureGroups(items: readonly FurnitureEntity[], machines = false): Group[] {
  const left = [...items].sort((a, b) => a.id.localeCompare(b.id));
  const take = (test: (e: FurnitureEntity) => boolean) => {
    const out = left.filter(test);
    for (const e of out) left.splice(left.indexOf(e), 1);
    return out;
  };
  const near = (a: FurnitureEntity, mm: number) => (e: FurnitureEntity) => gapOf(furnitureRect(a), furnitureRect(e)) <= mm;
  const out: FurnitureEntity[][] = [];
  const lead = (main: RegExp, mates: RegExp, mm: number) => {
    for (const m of left.filter((e) => main.test(e.type))) {
      if (!left.includes(m)) continue;
      left.splice(left.indexOf(m), 1);
      out.push([m, ...take((e) => mates.test(e.type) && near(m, mm)(e))]);
    }
  };
  lead(/^diningTable/, /^diningChair/, 500);
  lead(/^desk/, /^officeChair/, 500);
  lead(/^bed/, /^nightstand/, 150);
  if (machines) lead(/^washer/, /^dryer/, 300);
  lead(/^(sofa|loveseat|sectional)/, /^coffeeTable/, 900);
  // a kitchen run: side by side, facing the same way
  for (let first = left.find((e) => KITCHEN.test(e.type)); first; first = left.find((e) => KITCHEN.test(e.type))) {
    const run = [first];
    left.splice(left.indexOf(first), 1);
    for (let grew = true; grew; ) {
      const more = take((e) => KITCHEN.test(e.type) && e.rot === first!.rot && run.some((q) => near(q, 40)(e)));
      run.push(...more);
      grew = more.length > 0;
    }
    out.push(run);
  }
  for (const e of left) out.push([e]);
  return out.map((g) => ({
    items: g,
    backed: !FREE.test(g[0]!.type),
    wet: g.some(isWet),
    area: g.reduce((s, e) => s + size(furnitureRect(e)), 0),
  }));
}

/** A group turned about its main item, which then stands at a place. */
function turned(g: Group, at: Pt, turn: Rotation): FurnitureEntity[] {
  const [m] = g.items as [FurnitureEntity];
  return g.items.map((e) => {
    let [x, y] = [e.cx - m.cx, e.cy - m.cy];
    for (let k = 0; k < turn / 90; k++) [x, y] = [-y, x];
    return { ...e, cx: Math.round((at.x + x) * 2) / 2, cy: Math.round((at.y + y) * 2) / 2, rot: ((e.rot + turn) % 360) as Rotation };
  });
}

export interface RoomLayout {
  aim: RedesignAim;
  /** the items that stand elsewhere */
  items: FurnitureEntity[];
}
/**
 * Layouts of one room, for each aim the best first. `toilet` is the clear floor planned beside the middle of a toilet and
 * before it. `machines`: a dryer stays beside its washer; `doorwayMm`: floor kept free before doors. Empty when nothing in it may move or nothing else fits.
 */
export function roomLayouts(d: Design, r: RoomFacts, toilet: { sideMm: number; frontMm: number }, fixed: ReadonlySet<string> = new Set(), o: { machines?: boolean; doorwayMm?: number } = {}): RoomLayout[] {
  const doorway = o.doorwayMm ?? DOORWAY;
  const floor = r.finished?.rects ?? [];
  const groups = furnitureGroups(r.furniture, o.machines);
  const free = groups.filter((g) => !g.items.some((e) => e.locked || fixed.has(e.id))).sort((a, b) => b.area - a.area || a.items[0]!.id.localeCompare(b.items[0]!.id));
  if (!floor.length || !free.length) return [];
  const mine = new Set(free.flatMap((g) => g.items.map((e) => e.id)));
  const b = unionRect(floor)!;
  const mid = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const L = r.room.levelId;
  const below = d.levels[d.levels.findIndex((l) => l.id === L) - 1]?.id;
  const openings = r.openings.flatMap((o) => (o.o.hostId !== null ? [o.o as HostedOpening] : []));
  const solid = Object.values(d.entities).flatMap((e): Rect[] => {
    if (e.kind === 'wall' && e.levelId === L) return [wallObstacle(e, 0)];
    if (e.kind === 'furniture' && e.levelId === L && !mine.has(e.id)) return [furnitureRect(e)];
    // stairs of this floor and those that arrive on it, with room to step on and off
    if (e.kind === 'outdoor' && e.type === 'stairsInterior' && (e.levelId === L || e.levelId === below)) return [expand(entityRect(d, e)!, 300)];
    return [];
  });
  const ways = r.openings.filter((o) => o.passage).flatMap((o) => {
    const p = o.o.hostId === null ? null : openingPlacement(o.o, openingHost(d, o.o));
    if (!p) return [];
    const [x, y] = [Math.abs(p.normal.x) * doorway, Math.abs(p.normal.y) * doorway];
    return [{ minX: Math.min(p.a.x, p.b.x) - x, maxX: Math.max(p.a.x, p.b.x) + x, minY: Math.min(p.a.y, p.b.y) - y, maxY: Math.max(p.a.y, p.b.y) + y }];
  });
  // an opening between two containers that is no wider than a way through is kept free like a door
  for (const j of Object.values(d.entities)) {
    if (j.kind !== 'join' || j.levelId !== L || !j.removal || j.removal.widthMm > WAY_MM || !r.room.containerIds.includes(j.a) || !r.room.containerIds.includes(j.b)) continue;
    const [p, q] = [d.entities[j.a], d.entities[j.b]];
    const c = p?.kind === 'container' && q?.kind === 'container' ? joinCut(p, q, j) : null;
    if (!c || (c.sillMm ?? 0) > 2) continue;
    ways.push(c.axis === 'x' ? { minX: c.at - DOORWAY, maxX: c.at + DOORWAY, minY: c.from, maxY: c.to } : { minX: c.from, maxX: c.to, minY: c.at - DOORWAY, maxY: c.at + DOORWAY });
  }
  // posts, frames and linings, wherever they reach into the room
  const base = (levelElevationsMm(d)[d.levels.findIndex((l) => l.id === L)] ?? 0) + 200;
  const world = buildCollisionWorld(d);
  for (const id of r.room.containerIds)
    for (const c of world.colliders(id)) {
      if (c.y1 < base || c.y0 > base + 1500) continue;
      const q = { minX: c.minX, maxX: c.maxX, minY: c.minZ, maxY: c.maxZ };
      if (floor.some((p) => cut(p, q))) solid.push(q);
    }
  const never = [...solid, ...ways, ...openings.flatMap((o) => swingRect(d, o) ?? [])];
  const wetAt = r.furniture.filter(isWet);
  const inside = new Set(r.furniture.map((e) => e.id));
  // pipes of the rooms beside this one and, from an upper floor, of those below it
  const pipesAt = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && isWet(e) && !inside.has(e.id) && (e.levelId === L || e.levelId === below));

  const pose = (g: Group, at: Pt, turn: Rotation): Pose | null => {
    const items = turned(g, at, turn);
    const rects = items.map((e) => furnitureRect(e));
    // finishes may already cover a sliver of what stands at a wall
    if (rects.some((q) => outside(floor, q) > size(q) * 0.01 || never.some((s) => cut(s, q)))) return null;
    const type = new Map(items.map((e) => [e.id, e.type]));
    if (openings.some((o) => inFrontOf(d, o, items, 0, true).some((q) => q.kind === 'door' || !UNDER_WINDOW.has(type.get(q.furnitureId)!)))) return null;
    // a chair is pulled away with one hand
    const heavy = rects.filter((_, i) => !/Chair$|^barStool/.test(items[i]!.type));
    const own = (q: Rect) => heavy.some((s) => cut(s, q));
    const stand = items.map((e) => standingPlaces(e).filter((q) => outside(floor, q) < 1000 && !solid.some((s) => cut(s, q)) && !own(q)));
    if (items.some((e, i) => standingPlaces(e).length > 0 && !stand[i]!.length)) return null;
    const zones = items.flatMap((e) => (e.type === 'toilet' ? zonesOf(e, toilet.sideMm, toilet.frontMm) : []));
    if (zones.some((z) => outside(floor, z) > 1 || solid.some((s) => cut(s, z)))) return null;
    const moved = Math.hypot(at.x - g.items[0]!.cx, at.y - g.items[0]!.cy);
    return { items, rects, heavy, stand: stand.filter((q) => q.length), zones, moved, turned: turn !== 0, score: 0 };
  };
  const posesOf = (g: Group): Pose[] => {
    const out = new Map<string, Pose>();
    const m = g.items[0]!;
    const add = (x: number, y: number, turn: Rotation) => {
      const at = { x: Math.round(x), y: Math.round(y) };
      const k = `${at.x},${at.y},${turn}`;
      if (out.has(k)) return;
      const p = pose(g, at, turn);
      if (p) out.set(k, p);
    };
    add(m.cx, m.cy, 0);
    for (const turn of TURNS) {
      const block = unionRect(turned(g, { x: 0, y: 0 }, turn).map((e) => furnitureRect(e)))!;
      if (!g.backed) {
        for (let x = b.minX - block.minX; x <= b.maxX - block.maxX; x += NET) for (let y = b.minY - block.minY; y <= b.maxY - block.maxY; y += NET) add(x, y, turn);
        continue;
      }
      const f = furnitureFront(m.type, ((m.rot + turn) % 360) as Rotation);
      const deep = frontSize(m.type).deepMm / 2;
      for (const k of floor) {
        // its back at the finished wall, with a finger's room
        const wall = f.x > 0 ? k.minX : f.x < 0 ? k.maxX : f.y > 0 ? k.minY : k.maxY;
        const line = wall + (f.x + f.y) * (deep + 10);
        const [lo, hi] = f.x ? [k.minY - block.minY, k.maxY - block.maxY] : [k.minX - block.minX, k.maxX - block.maxX];
        const behind = { x: f.x ? wall - f.x * 20 : 0, y: f.y ? wall - f.y * 20 : 0 };
        for (const s of [hi, ...Array.from({ length: Math.max(0, Math.floor((hi - lo) / STEP) + 1) }, (_, n) => lo + n * STEP)]) {
          if (s < lo - 0.5) continue;
          // not open floor behind it
          if (floor.some((q) => (f.x ? behind.x > q.minX && behind.x < q.maxX && s > q.minY && s < q.maxY : behind.y > q.minY && behind.y < q.maxY && s > q.minX && s < q.maxX))) continue;
          add(f.x ? line : s, f.x ? s : line, turn);
        }
      }
    }
    return [...out.values()];
  };

  const all = free.map((g) => ({ g, poses: posesOf(g) }));
  // what has no good place, not even its own, stays where it is, and the rest is arranged round it
  const stuck = all.filter((q) => !q.poses.length).flatMap((q) => q.g.items.map((e) => e.id));
  if (stuck.length) return roomLayouts(d, r, toilet, new Set([...fixed, ...stuck]), o);
  // the largest first; among those of a size what has the fewest places
  const hits = (p: Pose, q: Pose) =>
    p.rects.some((s) => q.rects.some((t) => cut(s, t)) || q.zones.some((z) => cut(s, z))) ||
    p.zones.some((z) => q.rects.some((t) => cut(z, t))) ||
    p.stand.some((ps) => ps.every((s) => q.heavy.some((t) => cut(s, t)))) ||
    q.stand.some((qs) => qs.every((s) => p.heavy.some((t) => cut(s, t))));
  const far = Math.hypot(b.maxX - b.minX, b.maxY - b.minY);
  const worth = (aim: RedesignAim, g: Group, p: Pose): number => {
    const c = p.items[0]!;
    // seats and beds away from doors, everything a little nearer to where it is: fewer things change for nothing
    let s = -0.05 * p.moved;
    if (aim === 'near' && g.wet) s -= 2 * Math.min(...wetAt.map((e) => Math.hypot(e.cx - c.cx, e.cy - c.cy)));
    if (aim === 'pipes' && g.wet) s -= 2 * Math.min(...pipesAt.map((e) => Math.abs(e.cx - c.cx) + Math.abs(e.cy - c.cy)));
    if (aim === 'open') s += 0.6 * Math.hypot(c.cx - mid.x, c.cy - mid.y);
    if (aim === 'other') s += (p.turned ? 0.5 * far : 0) + 0.6 * Math.min(p.moved, far / 2);
    if (aim === 'near') s -= 0.3 * p.moved + (p.turned ? 500 : 0);
    // a bed or seat right beside a door is a poor place
    if (/^(bed|sofa|loveseat|sectional)/.test(c.type)) s += 0.2 * Math.min(2000, ...ways.map((w) => gapOf(w, p.rects[0]!)));
    return s;
  };
  /** a TV has a seat in front of it, as the check of the home wants it, and best straight ahead */
  const together = (ps: readonly Pose[], p: Pose): number => {
    let s = 0;
    for (const q of ps)
      for (const [a, z] of [[p, q], [q, p]] as const)
        for (const tv of z.items) {
          if (tv.type !== 'tvStand') continue;
          const t = furnitureRect(tv);
          const f = furnitureFront(tv.type, tv.rot);
          for (const [i, seat] of a.items.entries()) {
            if (!SEAT.test(seat.type)) continue;
            const c = a.rects[i]!;
            const ahead = f.x ? (f.x > 0 ? c.minX - t.maxX : t.minX - c.maxX) : f.y > 0 ? c.minY - t.maxY : t.minY - c.maxY;
            const aside = f.x ? Math.abs(seat.cy - tv.cy) : Math.abs(seat.cx - tv.cx);
            const g = furnitureFront(seat.type, seat.rot);
            if (ahead >= 700 && ahead <= 5000) s += Math.max(0, 9000 - 6 * aside) * (g.x === -f.x && g.y === -f.y ? 1 : 0.5);
          }
        }
    return s;
  };
  const out: RoomLayout[] = [];
  // one that differs by less than a step or two is the same layout to a person
  const like = (ps: readonly FurnitureEntity[]) => ps.map((e) => `${Math.round(e.cx / 400)},${Math.round(e.cy / 400)},${e.rot}`).join('|');
  const seen = new Set<string>();
  for (const aim of Object.keys(REDESIGN_AIMS) as RedesignAim[]) {
    if (aim === 'pipes' && (!pipesAt.length || !all.some((q) => q.g.wet))) continue;
    let beam: { ps: Pose[]; score: number }[] = [{ ps: [], score: 0 }];
    for (const { g, poses } of all) {
      const ranked = poses.map((p) => ({ ...p, score: worth(aim, g, p) })).sort((p, q) => q.score - p.score || p.items[0]!.cx - q.items[0]!.cx || p.items[0]!.cy - q.items[0]!.cy || p.items[0]!.rot - q.items[0]!.rot);
      // the best, and a spread of the rest, so every wall stays possible
      const some = ranked.length <= POSES ? ranked : [...ranked.slice(0, POSES / 2), ...ranked.slice(POSES / 2).filter((_, i) => i % Math.ceil((ranked.length - POSES / 2) / (POSES / 2)) === 0)];
      beam = beam
        .flatMap((q) => some.filter((p) => !q.ps.some((o) => hits(o, p))).map((p) => ({ ps: [...q.ps, p], score: q.score + p.score + together(q.ps, p) })))
        .sort((p, q) => q.score - p.score)
        .slice(0, BEAM);
      if (!beam.length) break;
    }
    let kept = 0;
    for (const q of beam) {
      if (kept >= KEEP) break;
      const items = q.ps.flatMap((p) => p.items).filter((e) => {
        const was = d.entities[e.id] as FurnitureEntity;
        return was.cx !== e.cx || was.cy !== e.cy || was.rot !== e.rot || was.type !== e.type;
      });
      const k = like(q.ps.map((p) => p.items[0]!));
      if (q.ps.every((p, i) => !p.turned && p.moved < 300 && all[i]!.g.items[0]!.type === (d.entities[p.items[0]!.id] as FurnitureEntity).type)) continue;
      if (!items.length || seen.has(k)) continue;
      seen.add(k);
      out.push({ aim, items });
      kept++;
    }
  }
  return out;
}

/** The widest round piece of floor with nothing on it, mm across: what a room feels like. */
export function openCircle(r: RoomFacts, items: readonly FurnitureEntity[] = r.furniture): number {
  const floor = r.finished?.rects ?? [];
  if (!floor.length) return 0;
  const b = unionRect(floor)!;
  const rects = items.map((e) => furnitureRect(e));
  // the edge of the floor: small squares round the room that are no floor
  const N = 100;
  const [nx, ny] = [Math.ceil((b.maxX - b.minX) / N), Math.ceil((b.maxY - b.minY) / N)];
  const shut: Pt[] = [];
  const openAt: Pt[] = [];
  for (let i = -1; i <= nx; i++)
    for (let j = -1; j <= ny; j++) {
      const p = { x: b.minX + (i + 0.5) * N, y: b.minY + (j + 0.5) * N };
      const isFloor = floor.some((q) => p.x > q.minX && p.x < q.maxX && p.y > q.minY && p.y < q.maxY);
      if (!isFloor || rects.some((q) => p.x > q.minX && p.x < q.maxX && p.y > q.minY && p.y < q.maxY)) shut.push(p);
      else openAt.push(p);
    }
  let most = 0;
  for (const p of openAt) {
    let near = Infinity;
    for (const q of shut) {
      near = Math.min(near, (p.x - q.x) ** 2 + (p.y - q.y) ** 2);
      if (near <= most) break;
    }
    most = Math.max(most, near);
  }
  return Math.max(0, Math.round(2 * Math.sqrt(most) - N));
}


/** `finding`: what was asked for, in the form the trial and the history of corrections use */
export type RedesignResult = CorrectionResult & { finding?: Finding };
/** The areas a person can have redesigned: a room, or all rooms of a container, a floor or the whole home. */
export function* redesigning(d: Design, keys: readonly string[], o: CorrectionOptions = {}, before?: readonly Finding[]): Generator<string, RedesignResult> {
  yield 'the home as it is';
  const f = o.facts ?? designFacts(d);
  const list0 = before ?? findings(d, { ...o, facts: f });
  const rooms = f.rooms.filter((r) => keys.includes(r.room.key));
  const none = (reason: string): CorrectionResult => ({ proposals: [], reason });
  if (!rooms.length) return none('This room is not in the design any more.');
  const names = rooms.length > 3 ? `${rooms.length} rooms` : rooms.map((r) => r.name).join(', ');
  if (!rooms.some((r) => r.furniture.length)) return none(`There is nothing in ${names} to arrange. Place furniture first.`);
  if (!rooms.some((r) => r.furniture.some((e) => !e.locked))) return none(`Everything in ${names} is locked. Unlock what may move.`);
  const x = asked(d, rooms, names);
  // one for each aim
  const { work, out, worst } = judging({ d, f, o: { max: Object.keys(REDESIGN_AIMS).length, ...o }, x }, list0);
  const lim = fixtureLimits(o);
  let made = 0;
  const put = (base: Design, items: readonly FurnitureEntity[]): Design => ({ ...base, entities: { ...base.entities, ...Object.fromEntries(items.map((e) => [e.id, e])) } });
  /** what a person gains or loses in floor */
  const space = (g: Facts, items: readonly FurnitureEntity[]) =>
    rooms.flatMap((r) => {
      const n = g.rooms.find((q) => q.furniture.some((e) => r.furniture.some((w) => w.id === e.id))) ?? r;
      const [was, is] = [openCircle(r), openCircle(n, n.furniture.map((e) => items.find((q) => q.id === e.id) ?? e))];
      return Math.abs(was - is) < 100 ? [] : [`The widest open piece of floor in ${r.name} is about ${formatLength(is, d.units)} across, was ${formatLength(was, d.units)}.`];
    });
  /** layouts of all the rooms together, by aim; the k-th of each room, a room without one stays as it is */
  const together = (base: Design, g: Facts, rs: readonly RoomFacts[], label: string, more: Partial<Candidate> = {}): Candidate[] => {
    const each = rs.map((r) => roomLayouts(base, r, lim));
    return (Object.keys(REDESIGN_AIMS) as RedesignAim[]).flatMap((aim) =>
      Array.from({ length: KEEP }, (_, k) => k).flatMap((k): Candidate[] => {
        const items = each.flatMap((ls) => {
          const mine = ls.filter((l) => l.aim === aim);
          return mine[Math.min(k, mine.length - 1)]?.items ?? [];
        });
        if (!items.length) return [];
        made++;
        return [{ next: put(base, items), label: `${label}${REDESIGN_AIMS[aim]}`, score: k, once: aim, ...more, affects: [...(more.affects ?? []), ...space(g, items)] }];
      }),
    );
  };
  /** the room with another container beside it, everything where it is or in another layout */
  function* larger(room: RoomFacts): Generator<string, void> {
    const affects = ['One more container: its foundation, steel work, insulation, transport and crane. An engineer designs the opening between the two.', 'It has no window or door of its own yet: add them where you want light and a way out.'];
    for (const m of containersBeside(d, f, room)) {
      const said = m.moved ? [m.moved, ...affects] : affects;
      yield `${names} with another container`;
      const g = designFacts(m.next);
      const r = g.rooms.find((q) => room.furniture.some((e) => q.furniture.some((w) => w.id === e.id)));
      if (!r) continue;
      made++;
      work([...(m.clear ? [{ next: m.next, label: m.label, score: 0, asks: true, once: m.id, affects: [...said, ...space(g, [])] }] : []), ...together(m.next, g, [r], `${m.label}, then ${names}: `, { asks: true, affects: said, once: m.id })], 7);
    }
  }
  if (o.grow) {
    const [room] = rooms;
    if (rooms.length !== 1 || !room) return none('Choose one room to make larger.');
    yield* larger(room);
    if (out.length) return { proposals: out, reason: null, finding: x };
    return none(made ? `A container beside ${names} fits on the plan, but the home does not work with it${worst() ? `, for example: ${worst()}` : ''}.` : `There is no free place for another container beside ${names}: it needs a long side on the lowest floor without windows, doors, decks or roofs along at least 10 ft.`);
  }
  yield `layouts of ${names}`;
  const plain = together(d, f, rooms, `${names}: `);
  for (const aim of Object.keys(REDESIGN_AIMS)) {
    yield `${names}, ${REDESIGN_AIMS[aim as RedesignAim]}`;
    work(plain.filter((c) => c.once === aim), KEEP);
  }
  // several rooms at once fail for one of them: then one after the other, each only as far as the home still works
  const many = rooms.filter((r) => r.furniture.some((e) => !e.locked));
  if (many.length > 1)
    for (const aim of Object.keys(REDESIGN_AIMS) as RedesignAim[]) {
      if (out.some((p) => p.label.endsWith(REDESIGN_AIMS[aim]))) continue;
      let cur = d;
      let now = list0;
      const stays: string[] = [];
      const done: FurnitureEntity[] = [];
      for (const r of many) {
        yield `${r.name}, ${REDESIGN_AIMS[aim]}`;
        // the room as it is by now: what else was moved does not stand in it
        const g = designFacts(cur).rooms.find((q) => q.furniture.some((e) => r.furniture.some((w) => w.id === e.id)));
        let held = false;
        for (const l of g ? roomLayouts(cur, g, lim).filter((q) => q.aim === aim).slice(0, ROOM_TRIES) : []) {
          made++;
          yield `${r.name}, ${REDESIGN_AIMS[aim]}`;
          const next = put(cur, l.items);
          const judged = follow(d, next);
          if (newProblems(list0, findings(judged, { ...o, facts: undefined, still: true, trial: true })).length) continue;
          const after = findings(judged, { ...o, facts: undefined, trial: true });
          if (newProblems(list0, after).length) continue;
          [cur, now, held] = [next, after, true];
          done.push(...l.items);
          break;
        }
        if (!held) stays.push(r.name);
      }
      if (now === list0) continue;
      work([{ next: cur, label: `${names}, one after the other: ${REDESIGN_AIMS[aim]}`, score: 0, once: aim, affects: [...(stays.length ? [`Stays as it is, because no other layout of it holds: ${stays.join(', ')}.`] : []), ...space(designFacts(cur), done)] }], 1);
    }
  const [room] = rooms;
  if (!out.length && rooms.length === 1 && room) {
    // a smaller fixture of the same use, for the owner to agree to
    for (const e of room.furniture) for (const t of e.locked ? [] : (SMALLER[e.type] ?? [])) {
      if (out.length) break;
      yield `${names} with a ${inText(FURNITURE_DEFS[t].label)}`;
      const r = { ...room, furniture: room.furniture.map((q) => (q.id === e.id ? { ...q, type: t } : q)) };
      work(together(d, f, [r], `${names} with a ${inText(FURNITURE_DEFS[t].label)}: `, { asks: true }), KEEP);
    }
    // then more room
    const walls = new Set<string>();
    for (const m of wallMoves(d, f, room).filter((q) => q.by >= 229)) {
      if (out.length || walls.size >= 4) break;
      const g = designFacts(m.next);
      const r = g.rooms.find((q) => room.furniture.some((e) => q.furniture.some((w) => w.id === e.id)));
      if (!r) continue;
      walls.add(`${m.wall}|${m.by}`);
      yield `${names} with a wall moved`;
      work(together(m.next, g, [r], `${m.label}, then ${names}: `, { asks: true, affects: ['An interior wall is built at another place: its studs, linings and doors, and the size of the room beyond.'] }), 4);
    }
    // the last resort: another container beside it
    if (!out.length) yield* larger(room);
  }
  if (out.length) return { proposals: out, reason: null, finding: x };
  return none(
    !made
      ? `No other layout of ${names} was found that keeps doors, windows and the room to stand at everything free. A larger room, or fewer or smaller items, would make one possible.`
      : `None of the ${made} other layouts of ${names} holds in the whole home${worst() ? `, for example: ${worst()}` : ''}.`,
  );
}
export function redesign(d: Design, keys: readonly string[], o: CorrectionOptions = {}, before?: readonly Finding[]): RedesignResult {
  const run = redesigning(d, keys, o, before);
  for (;;) {
    const s = run.next();
    if (s.done) return s.value;
  }
}

/** what a person asked for, in the form of a finding: it goes through the same trial and history as a correction */
function asked(d: Design, rooms: readonly RoomFacts[], names: string): Finding {
  return {
    id: `redesign:${rooms.map((r) => r.room.key).join('+')}`,
    rule: 'redesign',
    ruleVersion: 1,
    category: 'furniture',
    severity: 'info',
    area: 'Redesign this area',
    text: `You asked for another layout of ${names}.`,
    ids: rooms.flatMap((r) => r.furniture.map((e) => e.id)).filter((id) => d.entities[id]),
    containerIds: [...new Set(rooms.flatMap((r) => r.room.containerIds))],
    rooms: rooms.map((r) => ({ key: r.room.key, name: r.name })),
    levelId: rooms[0]?.room.levelId ?? null,
    where: names,
    at: null,
    measured: null,
    source: { title: 'Asked for by you', verified: false, status: '' },
    why: 'You asked for it.',
    correction: 'redesign',
    professional: false,
    action: null,
  };
}
