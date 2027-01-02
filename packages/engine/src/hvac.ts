/**
 * Heating, cooling and ventilation planning (owner request 2026-12-23): lays out ductless indoor
 * units, or supply and return grilles when the design has an air handler, the outdoor units and a
 * range hood; and draws and measures the line sets, ducts and exhaust runs for the plans.
 *
 * PLANNING only. Nothing is sized: capacities, duct sizes and ventilation rates come from a load
 * calculation and the equipment chosen, by a licensed contractor. Positions follow the conventions
 * in HVAC_PLAN, which are not a statement of any code or of a manufacturer's instructions.
 */
import { SERVICE_MM, heaterZone, zoneTest } from './service.js';
import { DEVICE_DEFS, FURNITURE_DEFS, withinReach, OPENING_DEFS, OUTDOOR_DEFS, deviceDef, levelHeightsMm, type ContainerEntity, type Design, type DeviceEntity, type DeviceType, type FurnitureEntity, type OutdoorEntity, type Rotation } from '@contain3r/model/v4';
import { containerRect, cornerPosts, detectRooms, detectSpaces, entityRect, facing, furnitureRect, nearestRun, openingHost, openingPlacement, runPoint, runsClearOfPockets, type Pt, type Rect, type Room, type WallRunPiece } from '@contain3r/geometry';
import { placeName, roomKind, roomOf } from './electrical.js';
import { atService, outdoorsMm, pipeRoute } from './pipe-route.js';
import { plumbingPlan } from './plumbing.js';
import { designSnapshot } from './snapshot.js';

export const HVAC_NOTICE =
  'Preliminary heating, cooling and ventilation plan. Positions and runs are schematic; no load calculation was made and no equipment, duct or fan is sized. A licensed HVAC contractor must calculate the loads, choose the equipment and design the work.';

/** planning conventions of the layout, mm unless named otherwise */
export const HVAC_PLAN = {
  /** a room this large gets a second indoor unit or grille, mm² */
  secondUnitAreaMm2: 45e6,
  secondGrilleAreaMm2: 20e6,
  /** smaller rooms and closets are served by the room they open to, mm² */
  smallestRoomMm2: 4.5e6,
  /** indoor units drawn on one outdoor unit; the product chosen decides */
  headsPerOutdoorUnit: 4,
  /** between an outdoor unit and the wall behind it, and clear floor in front of it */
  outdoorBehind: 300,
  outdoorFront: 900,
  /** exhaust that ends nearer than this to a window or door is pointed out: a planning value, not a code's */
  exhaustFromOpening: 900,
  /** outside air is taken in at least this far from any exhaust: a planning value (10 ft), not a code's */
  intakeFromExhaust: 3048,
  /** extra length of line set that shade for the outdoor unit is worth, mm: a planning value (13 ft) */
  shadeWorthMm: 4000,
  /** added to measured runs for bends and connections */
  slack: 0.1,
} as const;

const GROUP = (e: DeviceEntity) => deviceDef(e.type).group;
export const isHvac = (e: DeviceEntity) => GROUP(e) === 'hvac';
/** a dressing room or store no larger than this has no unit of its own; planning value, mm² */
const STORE_MM2 = 10e6;
/** Clothes and things are kept there and nobody stays: air reaches it through its door, and the plans say it has no unit. */
const onlyKeeps = (r: Room, furniture: readonly FurnitureEntity[]) => r.areaMm2 <= STORE_MM2 && furniture.length > 0 && furniture.every((e) => /^(closet|dresser|storageShelves|gunSafe)$/.test(e.type));
/** rooms where people spend time: heated and cooled directly */
export function needsConditioning(r: Room, furniture: readonly FurnitureEntity[]): boolean {
  // left without on purpose, or to get its air from the next room: decided, and said in the table of rooms
  if (r.tag.air === 'none' || r.tag.air === 'transfer') return false;
  const k = roomKind(r, furniture);
  return k !== 'bathroom' && k !== 'laundry' && r.areaMm2 >= HVAC_PLAN.smallestRoomMm2 && !onlyKeeps(r, furniture) && !['storage', 'utility', 'circulation', 'mudroom'].includes(r.tag.use);
}

const meets = (a: Rect, b: Rect) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
const grow = (r: Rect, d: number): Rect => ({ minX: r.minX - d, minY: r.minY - d, maxX: r.maxX + d, maxY: r.maxY + d });
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Straight stretches of outside wall of a level: a container's side that no other container touches. */
export interface OutsideRun {
  hostId: string;
  /** rotation that faces outdoors */
  rot: Rotation;
  horiz: boolean;
  at: number;
  from: number;
  to: number;
}
export function outsideRuns(d: Design, levelId: string): OutsideRun[] {
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === levelId);
  const rects = boxes.map(containerRect);
  const out: OutsideRun[] = [];
  boxes.forEach((c, i) => {
    const r = rects[i]!;
    const sides: [Rotation, boolean, number, number, number][] = [
      [0, true, r.minY, r.minX, r.maxX],
      [180, true, r.maxY, r.minX, r.maxX],
      [270, false, r.minX, r.minY, r.maxY],
      [90, false, r.maxX, r.minY, r.maxY],
    ];
    for (const [rot, horiz, at, from, to] of sides) {
      const f = facing(rot);
      // the parts with nothing within 300 mm in front
      const cover = rects
        .filter((q, k) => k !== i && (horiz ? q.minY < at + f.y * 150 + 151 && q.maxY > at + f.y * 150 - 151 && q.maxX > from && q.minX < to : q.minX < at + f.x * 150 + 151 && q.maxX > at + f.x * 150 - 151 && q.maxY > from && q.minY < to))
        .map((q) => (horiz ? [q.minX, q.maxX] : [q.minY, q.maxY]) as [number, number])
        .sort((a, b) => a[0] - b[0]);
      let s = from;
      for (const [a, b] of [...cover, [to, to] as [number, number]]) {
        if (a - s > 300) out.push({ hostId: c.id, rot, horiz, at, from: s, to: Math.min(a, to) });
        s = Math.max(s, b);
      }
    }
  });
  return out;
}
/** The nearest place on an outside wall, straight to it. */
/** a corner post and half a duct beside it, mm */
const POST_CLEAR_MM = 240;
export function nearestOutside(runs: readonly OutsideRun[], p: Pt): { run: OutsideRun; at: Pt; dist: number } | null {
  let best: { run: OutsideRun; at: Pt; dist: number } | null = null;
  for (const run of runs) {
    // clear of the corner posts, which are never cut
    const end = Math.min(POST_CLEAR_MM, (run.to - run.from) / 2);
    const t = Math.max(run.from + end, Math.min(run.to - end, run.horiz ? p.x : p.y));
    const at = run.horiz ? { x: t, y: run.at } : { x: run.at, y: t };
    const len = Math.abs(at.x - p.x) + Math.abs(at.y - p.y);
    if (!best || len < best.dist) best = { run, at, dist: len };
  }
  return best;
}

/** the devices of a full layout, around the devices already there; deterministic */
export function hvacLayout(d: Design): DeviceEntity[] {
  const out: DeviceEntity[] = [];
  const all = Object.values(d.entities);
  const { rooms } = detectRooms(d, detectSpaces(d));
  const used = new Set<string>();
  // named after what it serves or where it is, so an edit elsewhere does not rename it
  const put = (type: DeviceType, levelId: string, p: Pt, rot: Rotation, circuit?: string, serves?: string) => {
    const stem = `hvac-${type}-${serves ?? placeName(all, levelId, p)}`;
    let id = stem;
    for (let n = 2; used.has(id) || d.entities[id]; n++) id = `${stem}-${n}`;
    used.add(id);
    const e: DeviceEntity = { id, levelId, kind: 'device', type, cx: Math.round(p.x), cy: Math.round(p.y), rot, heightMm: DEVICE_DEFS[type].heightMm, ...(circuit ? { circuit } : {}), auto: true };
    out.push(e);
    return e;
  };
  const central = all.some((e) => e.kind === 'furniture' && e.type === 'hvac');
  const there = all.filter((e): e is DeviceEntity => e.kind === 'device');
  let hoods = 0;
  // sorted by room once: this layout is made again for every change the checks try
  const floors = d.levels.map(({ id: L }) => {
    const here = rooms.filter((r) => r.levelId === L);
    const furniture = all.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId === L);
    const runs = here.length ? runsClearOfPockets(d, L, false) : [];
    const inRoom = new Map<Room, FurnitureEntity[]>(here.map((r) => [r, []]));
    for (const f of furniture) {
      const r = roomOf(here, L, { x: f.cx, y: f.cy });
      if (r) inRoom.get(r)!.push(f);
    }
    const kinds = new Map(here.map((r) => [r, roomKind(r, inRoom.get(r)!)]));
    return { L, here, furniture, rects: new Map(furniture.map((f) => [f.id, furnitureRect(f)])), runs, inRoom, kinds };
  });

  for (const { L, here, rects, runs, inRoom, kinds } of floors) {
    if (!here.length) continue;
    const runsOf = new Map<Room, WallRunPiece[]>(here.map((r) => [r, []]));
    for (const w of runs) {
      const p = runPoint(w, (w.from + w.to) / 2);
      const f = facing(w.rot);
      const r = roomOf(here, L, { x: p.x + f.x * 150, y: p.y + f.y * 150 });
      if (r) runsOf.get(r)!.push(w);
    }
    const outside = outsideRuns(d, L);
    const ceiling = there.filter((e) => e.levelId === L && deviceDef(e.type).mount === 'ceiling');
    const onWall = there.filter((e) => e.levelId === L && deviceDef(e.type).mount === 'wall' && e.heightMm > 1700);

    for (const room of here) {
      const fs = inRoom.get(room)!;
      const kind = kinds.get(room)!;
      const rs = runsOf.get(room)!;

      /* a hood over the stove, where a wall is behind it */
      for (const f of fs.filter((x) => x.type === 'stove')) {
        const run = nearestRun(rs, { x: f.cx, y: f.cy }, 700);
        if (!run || run.run.windows.some((w) => run.t > w.from - 380 && run.t < w.to + 380)) continue;
        put('rangeHood', L, runPoint(run.run, run.t), run.run.rot, `Range hood${hoods++ ? ` ${hoods}` : ''}`, f.id);
      }

      if (central) {
        if (!needsConditioning(room, fs) && kind !== 'bathroom') continue;
        const count = room.areaMm2 > HVAC_PLAN.secondGrilleAreaMm2 ? 2 : 1;
        const b = room.bounds;
        const wide = b.maxX - b.minX >= b.maxY - b.minY;
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count;
          const c = count === 1 ? room.labelAt : { x: wide ? b.minX + (b.maxX - b.minX) * t : room.labelAt.x, y: wide ? room.labelAt.y : b.minY + (b.maxY - b.minY) * t };
          const free = [[0, 0], [450, 0], [-450, 0], [0, 450], [0, -450], [650, 450], [-650, -450]].map(([x, y]) => ({ x: c.x + x!, y: c.y + y! })).filter((p) => roomOf(here, L, p) === room);
          put('supplyGrille', L, free.find((p) => ceiling.every((e) => dist({ x: e.cx, y: e.cy }, p) > (e.type === 'ceilingFan' ? 800 : 350))) ?? free[0] ?? room.labelAt, 0);
        }
        continue;
      }

      if (!needsConditioning(room, fs)) continue;
      /* ductless: high on a clear stretch of wall, an outside wall first */
      const count = room.areaMm2 > HVAC_PLAN.secondUnitAreaMm2 ? 2 : 1;
      const [w, , deep] = DEVICE_DEFS.miniSplit.size;
      const tall = fs.filter((f) => FURNITURE_DEFS[f.type].heightMm > 1900).map((f) => rects.get(f.id)!);
      const spots: { run: WallRunPiece; t: number; p: Pt; score: number }[] = [];
      for (const run of rs) {
        const f = facing(run.rot);
        const isOutside = outside.some((o) => o.hostId === run.hostId && o.horiz === run.horiz && Math.abs(o.at - run.at) < 300);
        for (let t = run.from + w / 2 + 120; t <= run.to - w / 2 - 120; t += 150) {
          if (run.windows.some((v) => t > v.from - w / 2 - 60 && t < v.to + w / 2 + 60)) continue;
          const p = runPoint(run, t);
          const box: Rect = run.horiz ? { minX: t - w / 2, maxX: t + w / 2, minY: Math.min(p.y, p.y + f.y * deep), maxY: Math.max(p.y, p.y + f.y * deep) } : { minY: t - w / 2, maxY: t + w / 2, minX: Math.min(p.x, p.x + f.x * deep), maxX: Math.max(p.x, p.x + f.x * deep) };
          if (tall.some((r) => meets(grow(r, 40), box)) || onWall.some((e) => dist({ x: e.cx, y: e.cy }, p) < 650) || out.some((e) => e.levelId === L && dist({ x: e.cx, y: e.cy }, p) < 1200)) continue;
          // not over a bed's head or the cooking, and blowing along the room
          const over = fs.some((q) => (/^bed/.test(q.type) && meets(grow(rects.get(q.id)!, 100), box)) || (/^(stove|fridge|counter(Medium|Small)?|sink|dishwasher)$/.test(q.type) && meets(grow(rects.get(q.id)!, 300), box)));
          const ahead = run.horiz ? room.bounds.maxY - room.bounds.minY : room.bounds.maxX - room.bounds.minX;
          spots.push({ run, t, p, score: (isOutside ? 0 : 2500) + (over ? 3000 : 0) - Math.min(ahead, 6000) / 4 + dist(p, room.labelAt) / 20 });
        }
      }
      spots.sort((a, b) => a.score - b.score);
      const taken: Pt[] = [];
      while (taken.length < count) {
        // a second unit as far off as the room allows
        const s = spots
          .filter((q) => taken.every((t) => dist(t, q.p) >= 3500))
          .map((q) => ({ q, v: q.score - Math.min(...taken.map((t) => dist(t, q.p)), 1e5) * (taken.length ? 1 : 0) }))
          .sort((a, b) => a.v - b.v)[0]?.q;
        if (!s) break;
        taken.push(s.p);
        put('miniSplit', L, s.p, s.run.rot);
      }
    }

    /* one return on the storey, in the hall or the largest open room */
    if (central) {
      const r = here.filter((x) => kinds.get(x) !== 'bathroom').sort((a, b) => Number(b.tag.use === 'circulation') - Number(a.tag.use === 'circulation') || b.areaMm2 - a.areaMm2)[0];
      if (r) put('returnGrille', L, [[900, 500], [-900, 500], [900, -500], [0, 0]].map(([x, y]) => ({ x: r.labelAt.x + x!, y: r.labelAt.y + y! })).find((p) => roomOf(here, L, p) === r && [...ceiling, ...out.filter((e) => e.levelId === L)].every((e) => dist({ x: e.cx, y: e.cy }, p) > 600)) ?? r.labelAt, 0);
    }
  }

  /* hot water where nothing makes it: a wall-hung heater in a wet or utility room, nearest the ground */
  const water = plumbingPlan(d);
  if (water.noHeater && water.fixtures.some((f) => f.hot)) {
    const [w, , deep] = DEVICE_DEFS.tanklessHeater.size;
    const RANK = { laundry: 0, bathroom: 1, other: 2, kitchen: 3, living: 9, theater: 9, bedroom: 9 } as const;
    const best = floors
      .flatMap(({ L, here, furniture, rects, runs, kinds }, n) => {
        const near = [...there, ...out].filter((e) => e.levelId === L && deviceDef(e.type).mount === 'wall');
        const free = zoneTest(d, L);
        const posts = Object.values(d.entities).flatMap((c) => (c.kind === 'container' && c.levelId === L ? cornerPosts(containerRect(c)) : []));
        return runs.flatMap((run) => {
          const f = facing(run.rot);
          const spots: { p: Pt; rot: Rotation; levelId: string; score: number }[] = [];
          for (let t = run.from + w / 2 + 60; t <= run.to - w / 2 - 60; t += 100) {
            const p = runPoint(run, t);
            const room = roomOf(here, L, { x: p.x + f.x * 150, y: p.y + f.y * 150 });
            if (!room || run.windows.some((v) => t > v.from - w / 2 - 50 && t < v.to + w / 2 + 50) || near.some((e) => dist({ x: e.cx, y: e.cy }, p) < 420)) continue;
            const kind = kinds.get(room)!;
            const [a, b] = [{ x: p.x - f.y * (w / 2), y: p.y - f.x * (w / 2) }, { x: p.x + f.x * deep + f.y * (w / 2), y: p.y + f.y * deep + f.x * (w / 2) }];
            const box: Rect = { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
            const under = furniture.filter((x) => meets(rects.get(x.id)!, box));
            // its underside is at waist height: nothing taller below it, and not in a shower or over a stove
            if (under.some((x) => FURNITURE_DEFS[x.type].heightMm > 1000 || /^(shower|bathtub|tub|sauna|stove|bed)/.test(x.type))) continue;
            // someone has to stand in front of it to service it; over a corner post it hangs only where nothing else is left
            const far = roomOf(here, L, { x: p.x + f.x * SERVICE_MM, y: p.y + f.y * SERVICE_MM }) === room && free(heaterZone(p, run.rot));
            spots.push({ p, rot: run.rot, levelId: L, score: (room.tag.use === 'utility' || room.tag.use === 'storage' ? 0 : RANK[kind]) * 1000 + n * 500 + (under.length ? 200 : 0) + (far ? 0 : 2500) + (posts.some((q) => meets(q, box)) ? 5000 : 0) });
          }
          return spots;
        });
      })
      .sort((a, b) => a.score - b.score)[0];
    if (best) put('tanklessHeater', best.levelId, best.p, best.rot);
  }

  /* outdoor units on the ground, by the outside wall nearest what they serve */
  const heads = out.filter((e) => e.type === 'miniSplit');
  const units = central ? 1 : Math.ceil(heads.length / HVAC_PLAN.headsPerOutdoorUnit);
  const served = central ? [all.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'hvac')] : null;
  outdoorPlaces(d, served ? [served] : units ? groupings(heads, units) : []).forEach((s, i) => put('heatPump', d.levels[0]!.id, s.p, s.rot, `Heat pump${units > 1 ? ` ${i + 1}` : ''}`));
  return out;
}

/** Places for the outdoor units by the best of the ways to share out what they serve: the longest way first, then all of them together. */
function outdoorPlaces(d: Design, shares: readonly (readonly (readonly { cx: number; cy: number }[])[])[]): { p: Pt; rot: Rotation }[] {
  const spots = outdoorSpots(d);
  const sun = inTheSun(d);
  const plan = (groups: readonly (readonly { cx: number; cy: number }[])[]) => {
    const at: { p: Pt; rot: Rotation }[] = [];
    let [longest, all] = [0, 0];
    for (const mine of groups) {
      if (!mine.length) continue;
      let best: { q: (typeof spots)[number]; cost: number; max: number; sum: number } | null = null;
      for (const q of spots) {
        if (at.some((o) => dist(o.p, q.p) <= 1300)) continue;
        const ways = mine.map((e) => Math.abs(e.cx - q.p.x) + Math.abs(e.cy - q.p.y));
        const [max, sum] = [Math.max(...ways), ways.reduce((n, w) => n + w, 0)];
        // half the longest and half the usual way, so that shade is worth as many feet of line as it says
        const cost = (max + sum / ways.length) / 2 + sun(q.rot);
        if (!best || cost < best.cost - 1) best = { q, cost, max, sum };
      }
      if (!best) continue;
      at.push(best.q);
      longest = Math.max(longest, best.max);
      all += best.sum;
    }
    return { at, longest, all };
  };
  // a way more than a foot shorter is worth another grouping
  return shares.map(plan).sort((a, b) => b.at.length - a.at.length || Math.round(a.longest / 300) - Math.round(b.longest / 300) || a.all - b.all)[0]?.at ?? [];
}

/** The longest line set of the home, and what it would be with one more outdoor unit; null where there is none. No product's limit is known here. */
export function longestLineSet(d: Design, h: HvacPlan = hvacPlan(d)): { mark: string; outdoor: string; lengthMm: number; oneMoreMm: number | null } | null {
  const lines = h.units.filter((u) => u.type === 'miniSplit' && u.runMm);
  const top = [...lines].sort((a, b) => b.runMm! - a.runMm!)[0];
  if (!top?.outdoor) return null;
  const pumps = Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device' && e.type === 'heatPump');
  let oneMoreMm: number | null = null;
  if (lines.length > pumps.length && d.levels[0]) {
    const heads = lines.map((u) => ({ cx: u.at.x, cy: u.at.y }));
    const at = outdoorPlaces(d, groupings(heads, pumps.length + 1));
    if (at.length > pumps.length) {
      const entities = { ...d.entities };
      for (const e of pumps) delete entities[e.id];
      at.forEach((s, i) => (entities[`more-${i}`] = { ...pumps[0]!, id: `more-${i}`, levelId: d.levels[0]!.id, cx: s.p.x, cy: s.p.y, rot: s.rot }));
      const mm = Math.max(...hvacPlan({ ...d, entities }).units.map((u) => (u.type === 'miniSplit' ? (u.runMm ?? 0) : 0)));
      if (mm < top.runMm! - 300) oneMoreMm = mm;
    }
  }
  return { mark: top.mark, outdoor: top.outdoor, lengthMm: top.runMm!, oneMoreMm };
}

/**
 * How much longer a line set may get to keep the outdoor unit out of the afternoon sun, mm: where it is hot (the climate
 * of the insulation design) and once the direction of the plan is entered; else 0. North of the equator.
 */
function inTheSun(d: Design): (rot: Rotation) => number {
  const top = d.conditions?.facingDeg?.value;
  const climate = d.insulation?.climate;
  if (typeof top !== 'number' || !climate || !HOT.has(climate)) return () => 0;
  return (rot) => {
    const faces = (top + rot) % 360;
    return faces >= 157.5 && faces <= 315 ? HVAC_PLAN.shadeWorthMm : 0;
  };
}
const HOT: ReadonlySet<string> = new Set(['hot-humid', 'mixed-humid', 'dry']);

/** Ways to share indoor units out between outdoor units, neighbours together: along the home, and round it from every start. */
function groupings<T extends { cx: number; cy: number }>(heads: readonly T[], units: number): T[][][] {
  const per = Math.ceil(heads.length / units);
  const cut = (sorted: readonly T[]) => Array.from({ length: units }, (_, i) => sorted.slice(i * per, (i + 1) * per));
  const by = (f: (h: T) => number, g: (h: T) => number) => [...heads].sort((a, b) => f(a) - f(b) || g(a) - g(b));
  const out = [cut(by((h) => h.cx, (h) => h.cy)), cut(by((h) => h.cy, (h) => h.cx))];
  if (units < 2) return out.slice(0, 1);
  const [mx, my] = [heads.reduce((n, h) => n + h.cx, 0) / heads.length, heads.reduce((n, h) => n + h.cy, 0) / heads.length];
  const round = by((h) => Math.atan2(h.cy - my, h.cx - mx), (h) => h.cx);
  for (let i = 0; i < heads.length; i++) out.push(cut([...round.slice(i), ...round.slice(0, i)]));
  return out;
}

/**
 * Places for an outdoor unit: on the ground by an outside wall, clear of doors, windows, decks, stairs and planting; at
 * the outer edge of a deck, porch or patio where these leave no such place all around the home.
 */
function outdoorSpots(d: Design): { p: Pt; rot: Rotation }[] {
  const g = d.levels[0]?.id;
  if (!g) return [];
  const [w, , deep] = DEVICE_DEFS.heatPump.size;
  const all = Object.values(d.entities).filter((e) => e.levelId === g);
  const solid = all.flatMap((e) => (e.kind === 'container' ? [containerRect(e)] : e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind !== 'roof' ? [grow(entityRect(d, e as OutdoorEntity)!, 50)] : []));
  const openings = all.flatMap((e) => {
    if (e.kind !== 'opening') return [];
    const p = openingPlacement(e, openingHost(d, e));
    return p ? [{ c: p.center, half: e.widthMm / 2 + (OPENING_DEFS[e.type].kind === 'door' ? 700 : 100) }] : [];
  });
  const along = (runs: readonly Pick<OutsideRun, 'horiz' | 'at' | 'from' | 'to' | 'rot'>[]) => runs.flatMap((run) => {
    const out: { p: Pt; rot: Rotation }[] = [];
    const f = facing(run.rot);
    const off = HVAC_PLAN.outdoorBehind + deep;
    for (let t = run.from + w / 2 + 200; t <= run.to - w / 2 - 200; t += 200) {
      const at = run.horiz ? { x: t, y: run.at } : { x: run.at, y: t };
      const far = HVAC_PLAN.outdoorBehind + deep + HVAC_PLAN.outdoorFront;
      const a = { x: at.x + f.x * 20, y: at.y + f.y * 20 };
      const b = { x: at.x + f.x * far, y: at.y + f.y * far };
      const box: Rect = { minX: Math.min(a.x, b.x) - (run.horiz ? w / 2 : 0), maxX: Math.max(a.x, b.x) + (run.horiz ? w / 2 : 0), minY: Math.min(a.y, b.y) - (run.horiz ? 0 : w / 2), maxY: Math.max(a.y, b.y) + (run.horiz ? 0 : w / 2) };
      if (solid.some((r) => meets(r, box)) || openings.some((o) => dist(o.c, at) < o.half + w / 2 && Math.abs(run.horiz ? o.c.y - at.y : o.c.x - at.x) < 400)) continue;
      // a device's position is its back
      out.push({ p: { x: at.x + f.x * (off - deep), y: at.y + f.y * (off - deep) }, rot: run.rot });
    }
    return out;
  });
  const walls = along(outsideRuns(d, g));
  if (walls.length) return walls;
  // clear of the strip kept around the deck itself
  const gap = 60;
  return along(all.flatMap((e) => {
    const r = e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' ? entityRect(d, e) : null;
    return r ? [
      { horiz: true, at: r.minY - gap, from: r.minX, to: r.maxX, rot: 0 as const },
      { horiz: false, at: r.maxX + gap, from: r.minY, to: r.maxY, rot: 90 as const },
      { horiz: true, at: r.maxY + gap, from: r.minX, to: r.maxX, rot: 180 as const },
      { horiz: false, at: r.minX - gap, from: r.minY, to: r.maxY, rot: 270 as const },
    ] : [];
  }));
}

/** The design with its HVAC layout made (again); devices placed or edited by hand stay. */
export function withHvac(d: Design): Design {
  const entities = { ...d.entities };
  for (const id in entities) {
    const e = entities[id]!;
    if (e.kind === 'device' && e.auto && isHvac(e)) delete entities[id];
  }
  const base = { ...d, entities };
  const kept = Object.values(entities).filter((e): e is DeviceEntity => e.kind === 'device' && isHvac(e));
  const { rooms } = detectRooms(base, detectSpaces(base));
  const room = (e: DeviceEntity) => roomOf(rooms, e.levelId, { x: e.cx + facing(e.rot).x * 150, y: e.cy + facing(e.rot).y * 150 })?.key;
  for (const e of hvacLayout(base)) {
    // a unit placed by hand in a room (outdoors: anywhere) stands in for one of the layout's
    const i = kept.findIndex((k) => k.type === e.type && (e.type === 'heatPump' || (k.levelId === e.levelId && room(k) === room(e))));
    if (i >= 0) kept.splice(i, 1);
    else entities[e.id] = withinReach(d.access, e);
  }
  return base;
}

/* ------------------------------------------------------------------ runs and schedule */

/** a line this near to a wall runs along it, not across a yard */
const ALONG_WALL_MM = 900;

export type AirSystem = 'lineset' | 'condensate' | 'supply' | 'return' | 'exhaust' | 'intake';
export const AIR_LABELS: Readonly<Record<AirSystem, string>> = {
  lineset: 'Refrigerant line set, with power and control',
  condensate: 'Condensate drain',
  supply: 'Supply duct',
  return: 'Return duct',
  exhaust: 'Exhaust to outdoors',
  intake: 'Outside air to the fresh air unit',
};
export interface AirRun {
  system: AirSystem;
  levelId: string;
  pts: Pt[];
  lengthMm: number;
  /** what it serves */
  from: string;
}
export interface HvacUnit {
  id: string;
  mark: string;
  type: DeviceType | 'hvac' | 'dryer';
  label: string;
  levelId: string;
  at: Pt;
  room: string;
  areaMm2: number | null;
  /** the outdoor unit it is on */
  outdoor?: string;
  /** its line set or run outdoors, mm */
  runMm?: number;
  /** how far its line set goes up or down between the two units, mm */
  liftMm?: number;
}
export interface HvacPlan {
  units: HvacUnit[];
  runs: AirRun[];
  central: boolean;
  /** rooms people use with no unit or grille in them */
  unserved: Room[];
  /** bathrooms with no fan, and stoves with no hood */
  unvented: { levelId: string; room: string; roomKey: string; what: 'bathroom' | 'range' }[];
  /** rooms with a unit or grille of their own, by the marks of these */
  zones: { room: Room; name: string; marks: string[] }[];
  /** rooms with neither: warmed and cooled only by air that gets in, so not behind a closed door */
  indirect: { room: Room; name: string }[];
  /** where exhaust air and condensate leave the building: always on an outside wall */
  ends: { mark: string; what: 'exhaust' | 'condensate' | 'intake'; levelId: string; at: Pt; side: string; nearOpening: string | null; /** outside air taken in: how far from the nearest exhaust of its floor, mm */ fromExhaustMm?: number }[];
  totals: { system: AirSystem; lengthMm: number }[];
}
const TAG: Partial<Record<DeviceType, string>> = { miniSplit: 'AH', heatPump: 'HP', rangeHood: 'RH', exhaustFan: 'EF', supplyGrille: 'SA', returnGrille: 'RA', freshAir: 'FA' };

export function hvacPlan(d: Design): HvacPlan {
  const { rooms } = detectRooms(d, detectSpaces(d));
  const all = Object.values(d.entities);
  const furniture = all.filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const inRoom = new Map(rooms.map((r) => [r, furniture.filter((f) => f.levelId === r.levelId && roomOf(rooms, r.levelId, { x: f.cx, y: f.cy }) === r)]));
  const known = designSnapshot(d).rooms;
  const names = new Map(known.map((r) => [r.key, r.name]));
  // the floor between the finished walls, as in the room schedule
  const areas = new Map(known.map((r) => [r.key, r.usableMm2]));
  const roomName = (r: Room | null) => (r ? (names.get(r.key) ?? (r.tag.name || 'Room')) : 'Outdoors');
  const heights = levelHeightsMm(d);
  const idx = new Map(d.levels.map((l, i) => [l.id, i]));
  const units: HvacUnit[] = [];
  const runs: AirRun[] = [];
  const count: Record<string, number> = {};
  const devices = all.filter((e): e is DeviceEntity => e.kind === 'device' && e.type in TAG).sort((a, b) => (idx.get(a.levelId) ?? 0) - (idx.get(b.levelId) ?? 0) || a.cy - b.cy || a.cx - b.cx);
  const roomAt = new Map<string, Room | null>();
  for (const e of devices) {
    const f = deviceDef(e.type).mount === 'wall' ? facing(e.rot) : { x: 0, y: 0 };
    const r = e.type === 'heatPump' ? null : roomOf(rooms, e.levelId, { x: e.cx + f.x * 150, y: e.cy + f.y * 150 });
    roomAt.set(e.id, r);
    const t = TAG[e.type]!;
    units.push({ id: e.id, mark: `${t}${(count[t] = (count[t] ?? 0) + 1)}`, type: e.type, label: deviceDef(e.type).label, levelId: e.levelId, at: { x: e.cx, y: e.cy }, room: roomName(r), areaMm2: r ? (areas.get(r.key) ?? r.areaMm2) : null });
  }
  const handler = furniture.find((f) => f.type === 'hvac');
  if (handler) units.push({ id: handler.id, mark: 'AHU', type: 'hvac', label: 'Air handler (HVAC unit)', levelId: handler.levelId, at: { x: handler.cx, y: handler.cy }, room: roomName(roomOf(rooms, handler.levelId, { x: handler.cx, y: handler.cy })), areaMm2: null });
  for (const f of furniture) if (f.type === 'dryer') units.push({ id: f.id, mark: `DV${(count.DV = (count.DV ?? 0) + 1)}`, type: 'dryer', label: 'Dryer vent', levelId: f.levelId, at: { x: f.cx, y: f.cy }, room: roomName(roomOf(rooms, f.levelId, { x: f.cx, y: f.cy })), areaMm2: null });

  const rise = (a: string, b: string) => {
    const [i, j] = [idx.get(a) ?? 0, idx.get(b) ?? 0].sort((x, y) => x - y) as [number, number];
    return heights.slice(i, j).reduce((s, h) => s + h, 0);
  };
  const square = (a: Pt, b: Pt): Pt[] => [a, ...(Math.abs(a.x - b.x) > 1 && Math.abs(a.y - b.y) > 1 ? [{ x: b.x, y: a.y }] : []), b];
  const add = (system: AirSystem, u: HvacUnit, b: Pt, extra: number) => {
    const lengthMm = Math.round((Math.abs(u.at.x - b.x) + Math.abs(u.at.y - b.y) + extra) * (1 + HVAC_PLAN.slack));
    runs.push({ system, levelId: u.levelId, pts: square(u.at, b), lengthMm, from: u.mark });
    u.runMm = lengthMm;
  };

  /** Line sets run in or along the home. The straight way is kept unless it crosses a yard or the ground between two wings. */
  const addLineSet = (u: HvacUnit, o: HvacUnit, extra: number) => {
    const home = all.flatMap((e) => (e.kind === 'container' && (e.levelId === u.levelId || e.levelId === o.levelId) ? [containerRect(e)] : []));
    const near = home.map((r) => grow(r, ALONG_WALL_MM));
    const long = (pts: readonly Pt[]) => pts.reduce((n, p, i) => (i ? n + Math.abs(p.x - pts[i - 1]!.x) + Math.abs(p.y - pts[i - 1]!.y) : 0), 0);
    let best = square(u.at, o.at);
    let open = outdoorsMm(near, best);
    for (const way of [() => square(o.at, u.at).reverse(), () => pipeRoute([...home, atService(o.at)], [[u.at, u.at]], o.at)]) {
      if (!open) break;
      const pts = way();
      const mm = pts ? outdoorsMm(near, pts) : Infinity;
      if (pts && mm < open) [best, open] = [pts, mm];
    }
    const lengthMm = Math.round((long(best) + extra) * (1 + HVAC_PLAN.slack));
    // drawn from the indoor unit, whichever way it was looked for
    const starts = Math.hypot(best[0]!.x - u.at.x, best[0]!.y - u.at.y) < 1;
    runs.push({ system: 'lineset', levelId: u.levelId, pts: starts ? best : [...best].reverse(), lengthMm, from: u.mark });
    u.runMm = lengthMm;
  };

  const outdoor = units.filter((u) => u.type === 'heatPump');
  const heads = units.filter((u) => u.type === 'miniSplit');
  const drop = DEVICE_DEFS.miniSplit.heightMm;
  // each outdoor unit takes its nearest heads, up to its share
  const share = Math.ceil(heads.length / Math.max(1, outdoor.length));
  const load = new Map(outdoor.map((o) => [o, 0]));
  const pairs = heads.flatMap((h) => outdoor.map((o) => ({ h, o, len: Math.abs(h.at.x - o.at.x) + Math.abs(h.at.y - o.at.y) }))).sort((a, b) => a.len - b.len);
  for (const { h, o } of pairs) {
    if (h.outdoor || load.get(o)! >= share) continue;
    h.outdoor = o.mark;
    load.set(o, load.get(o)! + 1);
  }
  // nearest first can leave the last one a long way to go: two change places, or one moves, where the longer of the ways gets shorter
  const unitOf = (h: HvacUnit) => outdoor.find((o) => o.mark === h.outdoor)!;
  const way = (h: HvacUnit, o: HvacUnit) => Math.abs(h.at.x - o.at.x) + Math.abs(h.at.y - o.at.y);
  for (let again = outdoor.length > 1, n = 0; again && n < 50; n++) {
    again = false;
    for (const a of heads) {
      const from = unitOf(a);
      const to = outdoor.find((o) => o !== from && load.get(o)! < HVAC_PLAN.headsPerOutdoorUnit && way(a, o) < way(a, from) - 300);
      if (to) {
        a.outdoor = to.mark;
        load.set(from, load.get(from)! - 1);
        load.set(to, load.get(to)! + 1);
        again = true;
        continue;
      }
      const b = heads.find((x) => x.outdoor !== a.outdoor && Math.max(way(a, unitOf(x)), way(x, unitOf(a))) < Math.max(way(a, unitOf(a)), way(x, unitOf(x))) - 300);
      if (b) {
        [a.outdoor, b.outdoor] = [b.outdoor!, a.outdoor!];
        again = true;
      }
    }
  }
  for (const h of heads) {
    if (!h.outdoor) continue;
    h.liftMm = drop + rise(h.levelId, unitOf(h).levelId);
    addLineSet(h, unitOf(h), h.liftMm);
  }
  if (handler) {
    const a = units.find((u) => u.id === handler.id)!;
    const o = outdoor[0];
    if (o) {
      a.outdoor = o.mark;
      addLineSet(a, o, 1000 + rise(a.levelId, o.levelId));
    }
    for (const u of units) if (u.type === 'supplyGrille' || u.type === 'returnGrille') add(u.type === 'supplyGrille' ? 'supply' : 'return', u, a.at, rise(u.levelId, a.levelId));
  }
  const walls = new Map(d.levels.map((l) => [l.id, outsideRuns(d, l.id)]));
  const ends: HvacPlan['ends'] = [];
  const openings = all.flatMap((o) => {
    const p = o.kind === 'opening' && o.hostId !== null ? openingPlacement(o, openingHost(d, o)) : null;
    return o.kind === 'opening' && p ? [{ o, at: p.center }] : [];
  });
  const endOf = (u: HvacUnit, what: HvacPlan['ends'][number]['what'], o: { run: OutsideRun; at: Pt }): HvacPlan['ends'][number] => {
    const near = openings.find((q) => q.o.levelId === u.levelId && Math.abs(o.run.horiz ? q.at.y - o.at.y : q.at.x - o.at.x) < 300 && Math.abs(o.run.horiz ? q.at.x - o.at.x : q.at.y - o.at.y) < q.o.widthMm / 2 + HVAC_PLAN.exhaustFromOpening);
    return { mark: u.mark, what, levelId: u.levelId, at: o.at, side: SIDES[o.run.rot], nearOpening: near?.o.id ?? null };
  };
  /** through the wall chosen for it, or the nearest where there is none that faces that way */
  const wayOut = (u: HvacUnit) => {
    const runs = walls.get(u.levelId)!;
    const e = d.entities[u.id];
    const chosen = e?.kind === 'device' && e.outRot !== undefined ? nearestOutside(runs.filter((r) => r.rot === e.outRot), u.at) : null;
    return chosen ?? nearestOutside(runs, u.at);
  };
  for (const u of units) {
    if (!['exhaustFan', 'rangeHood', 'dryer', 'freshAir'].includes(u.type)) continue;
    const o = wayOut(u);
    if (!o) continue;
    add('exhaust', u, o.at, u.type === 'dryer' ? 600 : 0);
    ends.push(endOf(u, 'exhaust', o));
  }
  // outside air comes in away from all that is blown out: on the nearest wall that is far enough, else the one farthest from it
  for (const u of units) {
    if (u.type !== 'freshAir') continue;
    const bad = ends.filter((e) => e.what === 'exhaust' && e.levelId === u.levelId);
    const far = (p: Pt) => Math.min(...bad.map((e) => Math.hypot(e.at.x - p.x, e.at.y - p.y)));
    const spots = walls.get(u.levelId)!.flatMap((run) => { const o = nearestOutside([run], u.at); return o ? [{ o, far: far(o.at) }] : []; });
    const ok = (s: { far: number }) => Number(s.far >= HVAC_PLAN.intakeFromExhaust);
    const [best] = spots.sort((a, b) => ok(b) - ok(a) || (ok(a) ? a.o.dist - b.o.dist : b.far - a.far));
    if (!best) continue;
    const lengthMm = Math.round((best.o.dist) * (1 + HVAC_PLAN.slack));
    runs.push({ system: 'intake', levelId: u.levelId, pts: square(u.at, best.o.at), lengthMm, from: u.mark });
    ends.push({ ...endOf(u, 'intake', best.o), ...(bad.length ? { fromExhaustMm: Math.round(best.far) } : {}) });
  }
  // water from cooling: from each indoor unit out through the nearest outside wall
  for (const u of units) {
    if (u.type !== 'miniSplit' && u.type !== 'hvac') continue;
    const o = wayOut(u);
    if (!o) continue;
    const lengthMm = Math.round((Math.abs(u.at.x - o.at.x) + Math.abs(u.at.y - o.at.y) + 300) * (1 + HVAC_PLAN.slack));
    runs.push({ system: 'condensate', levelId: u.levelId, pts: square(u.at, o.at), lengthMm, from: u.mark });
    ends.push(endOf(u, 'condensate', o));
  }

  const servedBy = new Set(units.filter((u) => u.type === 'miniSplit' || u.type === 'supplyGrille').map((u) => roomAt.get(u.id)));
  const unserved = rooms.filter((r) => needsConditioning(r, inRoom.get(r)!) && !servedBy.has(r));
  const fans = new Set(devices.filter((e) => e.type === 'exhaustFan').map((e) => roomAt.get(e.id)));
  const hoods = new Set(devices.filter((e) => e.type === 'rangeHood').map((e) => roomAt.get(e.id)));
  const unvented: HvacPlan['unvented'] = rooms.flatMap((r) => {
    const fs = inRoom.get(r)!;
    return [
      ...(roomKind(r, fs) === 'bathroom' && !fans.has(r) ? [{ levelId: r.levelId, room: roomName(r), roomKey: r.key, what: 'bathroom' as const }] : []),
      ...(fs.some((f) => f.type === 'stove') && !hoods.has(r) ? [{ levelId: r.levelId, room: roomName(r), roomKey: r.key, what: 'range' as const }] : []),
    ];
  });
  const totals = (Object.keys(AIR_LABELS) as AirSystem[]).map((system) => ({ system, lengthMm: runs.filter((r) => r.system === system).reduce((s, r) => s + r.lengthMm, 0) })).filter((t) => t.lengthMm > 0);
  const zones: HvacPlan['zones'] = [];
  const indirect: HvacPlan['indirect'] = [];
  for (const r of rooms) {
    const marks = units.filter((u) => (u.type === 'miniSplit' || u.type === 'supplyGrille') && roomAt.get(u.id) === r).map((u) => u.mark);
    if (marks.length) zones.push({ room: r, name: roomName(r), marks });
    else indirect.push({ room: r, name: roomName(r) });
  }
  return { units, runs, central: !!handler, unserved, unvented, zones, indirect, ends, totals };
}
/** the outside walls by the way they face */
export const SIDES: Readonly<Record<Rotation, string>> = { 0: 'North', 90: 'East', 180: 'South', 270: 'West' };

/** What the plan holds, in words, from the units that are there: nothing is described that is not drawn. */
export function hvacSummary(h: HvacPlan): string[] {
  const has = (t: HvacUnit['type']) => h.units.some((u) => u.type === t);
  const out: string[] = [];
  if (h.central) out.push(has('supplyGrille') ? 'Drawn with an air handler and ducts. Duct runs are straight lines to each grille; how they pass through the ceilings and steel is not designed.' : 'There is an air handler, and no supply grille is placed yet.');
  if (has('miniSplit')) out.push(has('heatPump') ? 'Drawn with ductless indoor units. Each is joined to an outdoor unit by a line set; how many units one outdoor unit serves depends on the product.' : 'Drawn with ductless indoor units. No outdoor unit is placed for them yet.');
  if (!h.central && !has('miniSplit')) out.push('No heating or cooling equipment is in this design. What follows is ventilation only.');
  if (has('dryer')) out.push('A dryer vent only carries away the air of the dryer: it is not counted as ventilation of a room or of the home.');
  return out;
}

export interface LoadInput {
  room: Room;
  name: string;
  areaMm2: number;
  ceilingMm: number;
  /** windows and doors in outside walls, by the side of the plan they face, mm² */
  outsideOpenings: Readonly<Record<'North' | 'East' | 'South' | 'West', number>>;
}
/**
 * What the design knows for a load calculation, for each room between its finished walls. No load is worked
 * out: outdoor design temperatures, the values of windows and doors and air leakage are not known here.
 */
export function loadInputs(d: Design): LoadInput[] {
  const outside = new Map(d.levels.map((l) => [l.id, outsideRuns(d, l.id)]));
  const rooms = designSnapshot(d).rooms;
  const plain = rooms.map((r) => r.room);
  const by = new Map(rooms.map((r) => [r.key, { North: 0, East: 0, South: 0, West: 0 }]));
  for (const o of Object.values(d.entities)) {
    if (o.kind !== 'opening' || o.hostId === null) continue;
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) continue;
    const run = (outside.get(o.levelId) ?? []).find((w) => w.hostId === o.hostId && Math.abs(w.horiz ? p.normal.y : p.normal.x) > 0.5 && Math.abs((w.horiz ? p.center.y : p.center.x) - w.at) < 300 && (w.horiz ? p.center.x : p.center.y) > w.from && (w.horiz ? p.center.x : p.center.y) < w.to);
    if (!run) continue;
    const f = facing(run.rot);
    const r = roomOf(plain, o.levelId, { x: p.center.x - f.x * 400, y: p.center.y - f.y * 400 });
    if (r) by.get(r.key)![SIDES[run.rot] as 'North'] += o.widthMm * o.heightMm;
  }
  return rooms.map((r) => ({ room: r.room, name: r.name, areaMm2: r.usableMm2, ceilingMm: r.ceilingMm, outsideOpenings: by.get(r.key)! }));
}
