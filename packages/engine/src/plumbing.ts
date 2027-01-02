/**
 * Plumbing planning (owner request 2026-12-22: "full pdf of what all is needed … plumbing"): the
 * fixtures of a design, the pipe each usually takes, and a schematic of the supply and drain runs
 * with their lengths.
 *
 * PLANNING only: pipe sizes are the usual ones for such fixtures, not calculated and not taken from
 * a code edition; runs are drawn square to the containers, and slopes, vents, cleanouts and the
 * service connections are left to a licensed plumber.
 */
import { atService, outdoorsMm, outsideNear, pipeRoute, supportsNear } from './pipe-route.js';
import { supportPlan } from './foundation.js';
import { DEVICE_DEFS, FURNITURE_DEFS, waterHeaterDef, type Design, type Entity, type FurnitureEntity, type Rotation } from '@contain3r/model/v4';
import { containerRect, entityRect, unionRect, type Pt, type Rect } from '@contain3r/geometry';

export const PLUMBING_NOTICE =
  'Preliminary plumbing plan. Fixture locations are from the design; pipe sizes are usual sizes, not calculated, and the runs are schematic. Vents, slopes, cleanouts, traps and service connections are not designed here. A licensed plumber must design, size and approve the work.';

export interface PlumbingNeed {
  cold: boolean;
  hot: boolean;
  /** usual drain, inches; 0 for none */
  drainIn: number;
  note?: string;
}
const n = (cold: boolean, hot: boolean, drainIn: number, note?: string): PlumbingNeed => ({ cold, hot, drainIn, ...(note ? { note } : {}) });
export const PLUMBING_NEEDS: Readonly<Record<string, PlumbingNeed>> = {
  sink: n(true, true, 1.5),
  dishwasher: n(false, true, 1.5, 'Drains to the kitchen sink'),
  fridge: n(true, false, 0, 'Water for an ice maker, if fitted'),
  toilet: n(true, false, 3),
  shower: n(true, true, 2),
  showerMedium: n(true, true, 2),
  showerWalkIn: n(true, true, 2),
  showerLarge: n(true, true, 2, 'Two heads may need a larger supply and drain'),
  showerExtraLarge: n(true, true, 2, 'Two heads may need a larger supply and drain'),
  bathtub: n(true, true, 1.5),
  tubFreestanding: n(true, true, 1.5),
  bathtubShower: n(true, true, 2, 'With a shower the drain is usually larger than for a tub alone'),
  vanity: n(true, true, 1.25),
  vanitySmall: n(true, true, 1.25),
  vanityDouble: n(true, true, 1.5, 'Two basins'),
  vanityWall: n(true, true, 1.25, 'Hangs on the wall: blocking in the wall'),
  sinkLaundry: n(true, true, 1.5),
  sinkUtility: n(true, true, 1.5),
  sinkBar: n(true, true, 1.5),
  washer: n(true, true, 2),
  waterHeater: n(true, true, 0, 'Relief valve discharge and drain pan by the plumber'),
};

export interface PlumbingFixture extends PlumbingNeed {
  id: string;
  /** mark on the drawings: P1, P2 … */
  mark: string;
  levelId: string;
  label: string;
  type: FurnitureEntity['type'] | 'tanklessHeater';
  at: Pt;
}
export type PipeSystem = 'cold' | 'hot' | 'drain';
export interface PipeRun {
  system: PipeSystem;
  levelId: string;
  sizeIn: number;
  pts: Pt[];
  /** how much of it lies on open ground, mm; absent when all of it is within the home */
  outdoorsMm?: number;
  /** drains: how far the bottom of the pipe is below the frame of its floor at both ends, at the usual slope and hung right under the frame */
  belowMm?: { from: number; to: number };
  /** drains: the fixture at its far end */
  fixture?: string;
  /** drains: the other fixtures whose water this pipe takes along, by mark; its size is that of the largest of them */
  carries?: string[];
  /** drains: the one that leads to the sewer, or to the stack */
  main?: boolean;
}
export type FittingKind = 'elbow' | 'tee' | 'stop' | 'mainValve' | 'trap' | 'closetFlange';
export const FITTING_LABELS: Readonly<Record<FittingKind, string>> = {
  elbow: 'Elbow, 90°',
  tee: 'Tee (drains: sanitary tee or wye)',
  stop: 'Stop valve at a fixture',
  mainValve: 'Shut-off valve',
  trap: 'Trap',
  closetFlange: 'Toilet flange',
};
export interface PipeFitting {
  kind: FittingKind;
  system: PipeSystem;
  sizeIn: number;
  qty: number;
}
export interface PlumbingPlan {
  fixtures: PlumbingFixture[];
  runs: PipeRun[];
  /** where water comes in and waste goes out, a place on the ground floor to be confirmed */
  service: Pt | null;
  /** where the riser and the stack to the floors above stand */
  stack: Pt | null;
  /** pipe by system and size, mm, with the drops at fixtures and risers between floors */
  pipe: { system: PipeSystem; sizeIn: number; lengthMm: number }[];
  /** counted from the runs and fixtures; no vents, cleanouts, couplings or reducers */
  fittings: PipeFitting[];
  /** the longest way from a fixture of the lowest floor to where the drain leaves, and the fall it needs at the usual slope */
  drain: { longestMm: number; fallMm: number } | null;
  /** no water heater is drawn: hot water starts at the service point */
  noHeater: boolean;
}
/** supply pipe behind each fixture and up to the floor above, mm */
const DROP_MM = 900;
const RISER_MM = 2896;
/** outside size of a drain by its usual size: plastic pipe, schedule 40 */
export const DRAIN_OD_MM: Readonly<Record<string, number>> = { 1.25: 42, 1.5: 48, 2: 60, 3: 89, 4: 114 };
/** usual planning slope of a drain up to 3 in: 1/4 in a foot */
export const DRAIN_SLOPE = 1 / 48;

/** how far a pipe keeps from the opening over a stair, mm */
const STAIR_CLEAR_MM = 100;
/** a strip of floor narrower than this holds no pipe: beside it is the steel of the wall, mm */
const STRIP_MM = 200;
/** rectangles without the holes in them, in pieces that a pipe fits in */
function without(boxes: readonly Rect[], holes: readonly Rect[]): readonly Rect[] {
  let parts = boxes;
  for (const q of holes) {
    const h = { minX: q.minX - STAIR_CLEAR_MM, maxX: q.maxX + STAIR_CLEAR_MM, minY: q.minY - STAIR_CLEAR_MM, maxY: q.maxY + STAIR_CLEAR_MM };
    parts = parts.flatMap((r) => {
      if (h.minX >= r.maxX || h.maxX <= r.minX || h.minY >= r.maxY || h.maxY <= r.minY) return [r];
      const [y0, y1] = [Math.max(r.minY, h.minY), Math.min(r.maxY, h.maxY)];
      return [{ ...r, maxY: y0 }, { ...r, minY: y1 }, { minX: r.minX, maxX: h.minX, minY: y0, maxY: y1 }, { minX: h.maxX, maxX: r.maxX, minY: y0, maxY: y1 }].filter((p) => p.maxX - p.minX > STRIP_MM && p.maxY - p.minY > STRIP_MM);
    });
  }
  return parts;
}

const isHeater = (f: PlumbingFixture) => f.type === 'waterHeater' || f.type === 'tanklessHeater';

/** the last few plans, by all that decides them: one check of a home asks for the same plan several times */
const plans = new Map<string, PlumbingPlan>();
const PLANS = 24;
export function plumbingPlan(d: Design): PlumbingPlan {
  const parts = Object.values(d.entities).filter((e) => e.kind === 'container' || (e.kind === 'furniture' && e.type in PLUMBING_NEEDS) || (e.kind === 'device' && e.type === 'tanklessHeater') || (e.kind === 'outdoor' && e.type === 'stairsInterior'));
  const key = JSON.stringify([d.levels, d.foundation ?? null, d.energy ?? null, d.waterHeater ?? null, parts]);
  let plan = plans.get(key);
  if (plan) plans.delete(key); // the latest used last
  else plan = facingAny(d, parts);
  plans.set(key, plan);
  if (plans.size > PLANS) plans.delete(plans.keys().next().value!);
  return plan;
}
/**
 * The plan of a home that faces any way: planned as if its first container lay along x, and turned back. A corner taken
 * one way first would otherwise give a home that was turned other lengths and other heights under its drains.
 */
function facingAny(d: Design, parts: readonly Entity[]): PlumbingPlan {
  // by its name, not by its place in the file: the same home gives the same pipes
  const first = parts.filter((e) => e.kind === 'container' && e.levelId === d.levels[0]?.id).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))[0];
  const own = first?.kind === 'container' ? first.rot / 90 : 0;
  const one = facing(d, parts, own);
  // drains of an upper floor that are led another way round corners may hang less far under the rooms below
  if (!hangs(one)) return one;
  return [1, 2, 3].map((n) => facing(d, parts, (own + n) % 4)).reduce((best, other) => (hangs(other) < hangs(best) - TURN_MM ? other : best), one);
}
/** an inch and a half: a smaller gain does not lead every pipe another way while somebody edits */
const TURN_MM = 38;
/** the plan as if the home were turned back by so many quarters, and turned to its place again */
function facing(d: Design, parts: readonly Entity[], quarters: number): PlumbingPlan {
  if (!quarters) return planned(d);
  const spin = (p: Pt, n: number): Pt => { for (let i = 0; i < n; i++) p = { x: 0 - p.y, y: p.x }; return p; };
  const flat = (e: Entity): Entity => {
    if (!('cx' in e) || !('rot' in e)) return e;
    const { x, y } = spin({ x: e.cx, y: e.cy }, 4 - quarters);
    return { ...e, cx: x, cy: y, rot: ((e.rot + 360 - quarters * 90) % 360) as Rotation } as Entity;
  };
  const p = planned({ ...d, entities: Object.fromEntries(parts.map((e) => [e.id, flat(e)])) });
  const back = (q: Pt) => spin(q, quarters);
  return { ...p, fixtures: p.fixtures.map((f) => ({ ...f, at: back(f.at) })), runs: p.runs.map((r) => ({ ...r, pts: r.pts.map(back) })), service: p.service && back(p.service), stack: p.stack && back(p.stack) };
}
/** the stack leaves the toilet nearest the service point only for this much more room under the drains */
const LESS_MM = 75;
/** how far the drains of the floors above hang below the frames at the most, mm */
const hangs = (p: PlumbingPlan) => Math.max(0, ...p.runs.map((r) => (r.system === 'drain' && r.levelId !== p.fixtures[0]!.levelId && r.belowMm ? Math.max(r.belowMm.from, r.belowMm.to) : 0)));
function planned(d: Design, stackAt?: PlumbingFixture): PlumbingPlan {
  const made = waterHeaterDef(d.waterHeater);
  const heat = made ? `${made.label}, as chosen: sized by the plumber${made.energy === 'gas' ? ', with its gas pipe and vent' : ''}${made.condensate === 'yes' ? '; its condensate needs a drain too' : ''}` : d.energy?.water === 'gas' ? 'Gas, as chosen: gas pipe, vent and size by the licensed trades' : d.energy?.water === 'electric' ? 'Electric, as chosen: sized by the plumber' : 'Electric or gas is not chosen; sized by the plumber';
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const furniture = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.type in PLUMBING_NEEDS);
  furniture.sort((a, b) => (level.get(a.levelId) ?? 0) - (level.get(b.levelId) ?? 0) || a.cy - b.cy || a.cx - b.cx);
  const fixtures = furniture.map((f, i): PlumbingFixture => ({ ...PLUMBING_NEEDS[f.type]!, id: f.id, mark: `P${i + 1}`, levelId: f.levelId, label: FURNITURE_DEFS[f.type].label, type: f.type, at: { x: f.cx, y: f.cy }, ...(f.type === 'waterHeater' ? { note: `${heat}. ${PLUMBING_NEEDS.waterHeater!.note}` } : {}) }));
  // a wall-hung heater is a device (hvac.ts places it)
  for (const e of Object.values(d.entities))
    if (e.kind === 'device' && e.type === 'tanklessHeater' && fixtures.length)
      fixtures.push({ ...PLUMBING_NEEDS.waterHeater!, note: heat, id: e.id, mark: `P${fixtures.length + 1}`, levelId: e.levelId, label: DEVICE_DEFS[e.type].label, type: e.type, at: { x: e.cx, y: e.cy } });
  const runs: PipeRun[] = [];
  const total = new Map<string, { system: PipeSystem; sizeIn: number; lengthMm: number }>();
  const count = (system: PipeSystem, sizeIn: number, mm: number) => {
    const k = `${system}:${sizeIn}`;
    const t = total.get(k) ?? { system, sizeIn, lengthMm: 0 };
    t.lengthMm += mm;
    total.set(k, t);
  };
  const fits = new Map<string, PipeFitting>();
  const fit = (kind: FittingKind, system: PipeSystem, sizeIn: number, qty = 1) => {
    const k = `${kind}:${system}:${sizeIn}`;
    const f = fits.get(k) ?? { kind, system, sizeIn, qty: 0 };
    f.qty += qty;
    fits.set(k, f);
  };
  const ground = d.levels[0]?.id;
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === ground ? [containerRect(e)] : []));
  const bb = unionRect(boxes);
  if (!fixtures.length || !bb) return { fixtures, runs, service: null, stack: null, pipe: [], fittings: [], drain: null, noHeater: true };

  // the service point: outside the wall nearest the ground floor's fixtures
  const low = fixtures.filter((f) => f.levelId === fixtures[0]!.levelId);
  const mid = { x: low.reduce((s, f) => s + f.at.x, 0) / low.length, y: low.reduce((s, f) => s + f.at.y, 0) / low.length };
  const service = outsideNear(boxes, mid, supportPlan(d).points) ?? { x: bb.minX - 150, y: mid.y };
  const heater = fixtures.find(isHeater);
  // pipes of an upper floor may also run over the rooms below it
  const boxesOf = new Map(d.levels.map((l) => [l.id, Object.values(d.entities).flatMap((e) => (e.kind === 'container' && (e.levelId === l.id || e.levelId === d.levels[level.get(l.id)! - 1]?.id) ? [containerRect(e)] : []))]));
  // and not through the opening over a stair, where there is no floor to hang them from
  const holesOf = new Map(d.levels.map((l, i) => [l.id, Object.values(d.entities).flatMap((e) => (i > 0 && e.kind === 'outdoor' && e.type === 'stairsInterior' && e.levelId === d.levels[i - 1]!.id ? [entityRect(d, e)!] : []))]));
  let longest = 0;

  /** join every point to what is already connected by the shortest square run */
  const tree = (system: PipeSystem, levelId: string, root: Pt, to: { at: Pt; sizeIn: number; mark?: string }[], trunkIn: number, shift: number) => {
    const at = (p: Pt): Pt => ({ x: Math.round(p.x + shift), y: Math.round(p.y + shift) });
    const home = [...boxesOf.get(levelId)!, ...(levelId === low[0]!.levelId ? [atService(at(service))] : [])];
    const floor = without(home, holesOf.get(levelId)!);
    // under the ground floor a drain runs between the supports
    const supports = system === 'drain' && levelId === ground ? supportPlan(d).points : [];
    /** from, to, size, how far its start is from the root, and which pipe it is part of */
    const segs: [Pt, Pt, number, number, number][] = [[at(root), at(root), trunkIn, 0, -1]];
    /** every pipe in the order it is joined on: what it runs into comes before it */
    const made: { sizeIn: number; into: number; len: number; turns: number; mark?: string; run?: PipeRun }[] = [];
    const on = (q: Pt, [a, b]: (typeof segs)[number]) => q.x >= Math.min(a.x, b.x) && q.x <= Math.max(a.x, b.x) && q.y >= Math.min(a.y, b.y) && q.y <= Math.max(a.y, b.y);
    const left = [...to];
    const hung: { run: PipeRun; from: number; to: number }[] = [];
    let first = true;
    while (left.length) {
      let best: { i: number; from: Pt; len: number; on: number } | null = null;
      left.forEach((t, i) => {
        const p = at(t.at);
        for (const [a, b, wide] of segs) {
          const q = { x: Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), p.x)), y: Math.max(Math.min(a.y, b.y), Math.min(Math.max(a.y, b.y), p.y)) };
          const len = Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
          if (!best || len < best.len) best = { i, from: q, len, on: wide };
        }
      });
      const b = best! as { i: number; from: Pt; len: number; on: number };
      const t = left.splice(b.i, 1)[0]!;
      const p = at(t.at);
      const corner = { x: p.x, y: b.from.y };
      const sizeIn = first ? Math.max(trunkIn, t.sizeIn) : t.sizeIn;
      first = false;
      let pts = [b.from, corner, p].filter((q, i, all) => i === 0 || q.x !== all[i - 1]!.x || q.y !== all[i - 1]!.y);
      const other = [b.from, { x: b.from.x, y: p.y }, p].filter((q, i, all) => i === 0 || q.x !== all[i - 1]!.x || q.y !== all[i - 1]!.y);
      if (supports.length && !outdoorsMm(floor, other) && supportsNear(supports, other) < supportsNear(supports, pts)) pts = other;
      // not over open ground, nor through a support, while there is a way around it
      if (outdoorsMm(floor, pts) > 0 || supportsNear(supports, pts)) pts = pipeRoute(floor, segs.map(([a, c]) => [a, c] as const), p, runs.filter((r) => r.levelId === levelId && r.system !== system).flatMap((r) => r.pts.slice(1).map((q, i) => [r.pts[i]!, q] as const)), { cold: 0, hot: 80, drain: 160 }[system], supports) ?? pts;
      const start = segs.find((s) => on(pts[0]!, s)) ?? segs[0]!;
      let far = start[3] + Math.abs(pts[0]!.x - start[0].x) + Math.abs(pts[0]!.y - start[0].y);
      const starts = far;
      const len = pts.slice(1).reduce((s, q, i) => s + Math.abs(q.x - pts[i]!.x) + Math.abs(q.y - pts[i]!.y), 0);
      const outside = Math.round(outdoorsMm(home, pts));
      if (pts.length > 1) {
        runs.push({ system, levelId, sizeIn, pts, ...(outside > 0 ? { outdoorsMm: outside } : {}) });
        if (system === 'drain') hung.push({ run: runs.at(-1)!, from: starts, to: starts + len });
      }
      const id = made.push({ sizeIn, into: start[4], len, turns: pts.length > 2 ? pts.length - 2 : 0, ...(t.mark ? { mark: t.mark } : {}), ...(pts.length > 1 ? { run: runs.at(-1)! } : {}) }) - 1;
      if (pts.length < 2) segs.push([p, p, sizeIn, far, id]);
      for (let i = 1; i < pts.length; i++) {
        segs.push([pts[i - 1]!, pts[i]!, sizeIn, far, id]);
        far += Math.abs(pts[i]!.x - pts[i - 1]!.x) + Math.abs(pts[i]!.y - pts[i - 1]!.y);
      }
      if (system === 'drain' && levelId === low[0]!.levelId) longest = Math.max(longest, far);
    }
    // a drain never gets narrower on its way out: it has the size of the largest it takes along
    const carried = made.map((): string[] => []);
    if (system === 'drain')
      for (let i = made.length - 1; i >= 0; i--) {
        const m = made[i]!;
        const on = made[m.into];
        if (on) {
          on.sizeIn = Math.max(on.sizeIn, m.sizeIn);
          carried[m.into]!.push(...(m.mark ? [m.mark] : []), ...carried[i]!);
        }
        if (!m.run) continue;
        m.run.sizeIn = m.sizeIn;
        if (carried[i]!.length) m.run.carries = [...carried[i]!].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
        if (i === 0) m.run.main = true;
      }
    made.forEach((m, i) => {
      if (m.run && i > 0) fit('tee', system, made[m.into]?.sizeIn ?? trunkIn);
      if (m.run && m.turns) fit('elbow', system, m.sizeIn, m.turns);
      fit('elbow', system, m.sizeIn); // up to the fixture, or down from it
      count(system, m.sizeIn, m.len + (system === 'drain' ? 0 : DROP_MM));
    });
    // every branch meets the main at the main's height: the far end of the longest way is the highest
    const top = Math.max(0, ...hung.map((h) => h.to));
    for (const h of hung) {
      const below = (at: number) => Math.round((DRAIN_OD_MM[trunkIn] ?? 114) + (top - at) * DRAIN_SLOPE);
      h.run.belowMm = { from: below(h.from), to: below(h.to) };
      const end = h.run.pts.at(-1)!;
      const f = to.find((t) => at(t.at).x === end.x && at(t.at).y === end.y);
      if (f?.mark) h.run.fixture = f.mark;
    }
  };

  // one riser and one stack serve the floors above, at the toilet nearest the service point, or at the one with the
  // shortest way to the farthest drain up there where that hangs less far under the ceiling
  const upper = d.levels.map((l) => fixtures.filter((f) => f.drainIn > 0 && f.levelId === l.id && l.id !== low[0]!.levelId));
  /** the drains run from fixture to fixture, as `tree` leads them, but without its detours */
  const farthest = (root: Pt) =>
    Math.max(...upper.map((fs) => {
      const met = [{ p: root, way: 0 }];
      const left = [...fs];
      while (left.length) {
        let next = { i: 0, len: Infinity, way: 0 };
        left.forEach((f, i) => met.forEach((m) => { const len = Math.abs(f.at.x - m.p.x) + Math.abs(f.at.y - m.p.y); if (len < next.len) next = { i, len, way: m.way + len }; }));
        met.push({ p: left.splice(next.i, 1)[0]!.at, way: next.way });
      }
      return Math.max(...met.map((m) => m.way));
    }));
  const wcs = low.filter((f) => f.type === 'toilet').sort((a, b) => Math.hypot(a.at.x - service.x, a.at.y - service.y) - Math.hypot(b.at.x - service.x, b.at.y - service.y));
  if (!stackAt && wcs.length > 1 && upper.some((fs) => fs.length)) {
    const ways = new Map(wcs.map((f) => [f, farthest(f.at)]));
    const best = [...wcs].sort((a, b) => ways.get(a)! - ways.get(b)!)[0]!;
    const near = planned(d, wcs[0]!);
    if (best === wcs[0]) return near;
    const other = planned(d, best);
    return hangs(other) < hangs(near) - LESS_MM ? other : near;
  }
  const wc = stackAt ?? wcs[0];
  const stack = wc?.at ?? low[0]!.at;
  for (const l of d.levels) {
    const here = fixtures.filter((f) => f.levelId === l.id);
    if (!here.length) continue;
    const i = level.get(l.id)!;
    const base = l.id === low[0]!.levelId;
    const root = base ? service : stack;
    if (!base) {
      count('cold', 0.75, RISER_MM);
      count('hot', 0.75, RISER_MM);
      count('drain', 3, RISER_MM);
    }
    const hotRoot = heater && heater.levelId === l.id ? heater.at : root;
    const size = (f: PlumbingFixture) => (isHeater(f) ? 0.75 : 0.5);
    tree('cold', l.id, root, here.filter((f) => f.cold).map((f) => ({ at: f.at, sizeIn: size(f) })), 0.75, -40);
    tree('hot', l.id, hotRoot, here.filter((f) => f.hot && f !== heater).map((f) => ({ at: f.at, sizeIn: 0.5 })), 0.75, 40);
    // a dishwasher empties into the sink on its floor: only without one does it need a drain of its own
    const sink = here.some((f) => f.drainIn > 0 && f.type !== 'dishwasher' && /^sink(?!Laundry|Utility)/.test(f.type));
    const branch = here.filter((f) => f.drainIn > 0 && !(sink && f.type === 'dishwasher')).map((f) => ({ at: f.at, sizeIn: f.drainIn, mark: f.mark }));
    tree('drain', l.id, root, branch, i === 0 || base ? 4 : 3, 120);
  }
  // fixtures with their valve in the wall have no stops; a toilet has its own trap; a dishwasher drains to the sink
  const inWall = (f: PlumbingFixture) => /shower|tub/i.test(f.type);
  for (const f of fixtures) {
    if (isHeater(f)) {
      fit('mainValve', 'cold', 0.75);
      continue;
    }
    if (!inWall(f)) for (const s of ['cold', 'hot'] as const) if (f[s]) fit('stop', s, 0.5, f.type === 'vanityDouble' ? 2 : 1);
    if (f.type === 'toilet') fit('closetFlange', 'drain', f.drainIn);
    else if (f.drainIn && f.type !== 'dishwasher') fit('trap', 'drain', f.drainIn, f.type === 'vanityDouble' ? 2 : 1);
  }
  fit('mainValve', 'cold', 0.75); // where water comes in
  const order: PipeSystem[] = ['cold', 'hot', 'drain'];
  const pipe = [...total.values()].sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system) || b.sizeIn - a.sizeIn);
  const kinds = Object.keys(FITTING_LABELS);
  const fittings = [...fits.values()].sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system) || kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || b.sizeIn - a.sizeIn);
  return { fixtures, runs, service, stack, pipe, fittings, drain: longest ? { longestMm: Math.round(longest), fallMm: Math.round(longest * DRAIN_SLOPE) } : null, noHeater: !heater };
}
