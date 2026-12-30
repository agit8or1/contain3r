/**
 * Automatic walkthroughs (§8): paths planned through the walker's collision world are walked to
 * the end by the walker physics, in every sample design; unreachable goals are rejected, never
 * walked part way; closed doors on a route are named; tours plan every leg first and play with
 * turns, waits, pause and resume.
 */
import { describe, expect, it } from 'vitest';
import { CONTAINER_SPECS, SAMPLE_DESIGNS, emptyDesign, levelElevationsMm, sampleDesign, type Design, type Viewpoint } from '@contain3r/model/v4';
import {
  DEFAULT_WALK,
  TourPlayer,
  blockedAt,
  buildCollisionWorld,
  clearSegment,
  doorsOnPath,
  findPath,
  findStart,
  goalPoint,
  planTour,
  simulateRoute,
  standAt,
  turnTowards,
  viewpointLook,
  viewpointStand,
  type CollisionWorld,
  type NavPoint,
  type WalkState,
} from '../src/index.js';

function allDoors(d: Design) {
  return new Set(Object.values(d.entities).filter((e) => e.kind === 'opening' && e.type.toLowerCase().includes('door')).map((e) => e.id));
}
const walker = (p: NavPoint): WalkState => ({ x: p.x, z: p.z, feet: p.feet, vx: 0, vz: 0, vy: 0, grounded: true });
const startOf = (w: CollisionWorld, d: Design): NavPoint => {
  const s = findStart(w, d);
  return { x: s.x, z: s.z, feet: s.feet };
};

/** Standing points near (x, z) on the floor of a level, nearest first (spiral search). */
function* standNearAll(w: CollisionWorld, x: number, z: number, elev: number): Generator<NavPoint> {
  for (let r = 0; r <= 1500; r += 100)
    for (let a = 0; a < (r ? 16 : 1); a++) {
      const s = standAt(w, x + r * Math.cos((a * Math.PI) / 8), z + r * Math.sin((a * Math.PI) / 8), elev);
      if (s && s.feet >= elev && s.feet < elev + 600) yield s;
    }
}
const standNear = (w: CollisionWorld, x: number, z: number, elev: number) => standNearAll(w, x, z, elev).next().value ?? null;

/** Every container: its middle and level elevation. */
function containers(d: Design) {
  const elev = levelElevationsMm(d);
  const lvl = new Map(d.levels.map((l, i) => [l.id, elev[i]!]));
  return Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ id: e.id, x: e.cx, z: e.cy, elev: lvl.get(e.levelId)! }] : []));
}

/** one may stop on the strip over a joint in the floor, a little above the goal beside it */
const STRIP_MM = 15;
describe('path planning through the collision world', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: every container is planned to from the walk start and walked to by the physics', (id) => {
    const d = sampleDesign(id)!;
    const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
    const start = startOf(w, d);
    const bad: string[] = [];
    for (const c of containers(d)) {
      // the nearest spot near the middle that a path reaches (spots boxed in by furniture are rejected)
      let r: ReturnType<typeof findPath> | null = null;
      let goal: NavPoint | null = null;
      let tried = 0;
      for (const g of standNearAll(w, c.x, c.z, c.elev)) {
        r = findPath(w, start, g);
        goal = g;
        if (r.ok || ++tried >= 8) break;
      }
      if (!r || !goal) {
        bad.push(`${c.id}: nowhere to stand`);
        continue;
      }
      if (!r.ok) {
        bad.push(`${c.id}: ${r.reason}`);
        continue;
      }
      // the route never asks for more than one step up or down between points
      for (let i = 1; i < r.points.length; i++) expect(Math.abs(r.points[i]!.feet - r.points[i - 1]!.feet)).toBeLessThanOrEqual(DEFAULT_WALK.stepMm + 1);
      const sim = simulateRoute(w, walker(start), r.points);
      const end = sim.walker;
      if (sim.status !== 'arrived' || Math.hypot(end.x - goal.x, end.z - goal.z) > 300 || Math.abs(end.feet - goal.feet) > STRIP_MM) bad.push(`${c.id}: ${sim.status} at ${Math.round(end.x)},${Math.round(end.z)},${Math.round(end.feet)}`);
    }
    expect(bad.join('; ')).toBe('');
  }, 60_000);

  it('goes up the interior stair to the upper floor of the demonstration home', () => {
    const d = sampleDesign('demonstration-home')!;
    const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
    const elev = levelElevationsMm(d);
    const goal = standAt(w, -2000, 0, elev[1]!)!; // the upper bedroom, beside the bed
    expect(goal.feet).toBeGreaterThanOrEqual(elev[1]!);
    const r = findPath(w, startOf(w, d), goal);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Math.max(...r.points.map((q) => q.feet))).toBeGreaterThanOrEqual(elev[1]!);
    // smoothing kept the route short: far fewer points than lattice steps
    expect(r.points.length).toBeLessThan(r.lengthMm / 125 / 2);
    expect(simulateRoute(w, walker(r.points[0]!), r.points).status).toBe('arrived');
  });

  it('names the closed doors on the way; with them open the walk arrives', () => {
    const d = sampleDesign('demonstration-home')!;
    const doors = allDoors(d);
    const open = buildCollisionWorld(d, { openDoors: doors });
    const closed = buildCollisionWorld(d, { openDoors: new Set() });
    const start = startOf(closed, d);
    const a = Object.values(d.entities).find((e) => e.kind === 'container' && e.levelId === d.levels[0]!.id)!;
    if (a.kind !== 'container') throw new Error('no box');
    const goal = standNear(open, a.cx, a.cy, 0)!;
    expect(findPath(closed, start, goal).ok).toBe(false); // the doors are shut
    const r = findPath(open, start, goal);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const need = doorsOnPath(closed, r.points, doors);
    expect(need.length).toBeGreaterThanOrEqual(1);
    for (const id of need) expect(doors.has(id)).toBe(true);
    expect(doorsOnPath(open, r.points, doors)).toEqual([]);
    const opened = buildCollisionWorld(d, { openDoors: new Set(need) });
    expect(simulateRoute(opened, walker(start), r.points).status).toBe('arrived');
    expect(simulateRoute(closed, walker(start), r.points).status).toBe('stuck'); // and blocked without
  });

  it('rejects a spot boxed in by furniture quickly (the demonstration home office corner)', () => {
    const d = sampleDesign('demonstration-home')!;
    const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
    const pocket = standAt(w, 277, 115, 2896)!;
    expect(pocket).not.toBeNull(); // the body fits there…
    const t = performance.now();
    expect(findPath(w, startOf(w, d), pocket)).toEqual({ ok: false, reason: 'unreachable' }); // …but no way leads in
    expect(performance.now() - t).toBeLessThan(1500);
  });

  it('rejects a goal with no room to stand and one that cannot be reached, never a partial path', () => {
    const d = emptyDesign('nav');
    const g = d.levels[0]!.id;
    d.entities.box = { id: 'box', levelId: g, kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0 }; // no doors
    const w = buildCollisionWorld(d);
    const out: NavPoint = { x: 0, z: 5000, feet: 0 };
    const inside = standAt(w, 0, 0, 0)!;
    expect(inside.feet).toBeGreaterThan(0);
    const r = findPath(w, out, inside, DEFAULT_WALK, { slackMm: 4000 });
    expect(r).toEqual({ ok: false, reason: 'unreachable' });
    expect(findPath(w, out, { x: 0, z: 1219, feet: 0 })).toMatchObject({ ok: false, reason: 'goal-blocked' }); // in the side wall
    expect(findPath(w, { x: 0, z: 1219, feet: 0 }, out)).toMatchObject({ ok: false, reason: 'start-blocked' });
    expect(goalPoint(w, 0, 1219, 400)).toBeNull();
    expect(findPath(w, out, { x: 9000, z: 5000, feet: 0 }, DEFAULT_WALK, { maxNodes: 50 })).toMatchObject({ ok: false, reason: 'search-limit' });
  });

  it('walks around an obstacle, and a straight segment check sees walls', () => {
    const d = emptyDesign('nav');
    const g = d.levels[0]!.id;
    d.entities.box = { id: 'box', levelId: g, kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0 };
    const w = buildCollisionWorld(d);
    const a: NavPoint = { x: -6000, z: 0, feet: 0 };
    const b: NavPoint = { x: 6000, z: 0, feet: 0 };
    expect(clearSegment(w, a, b)).toBe(false);
    const r = findPath(w, a, b);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.lengthMm).toBeGreaterThan(12000);
    expect(r.lengthMm).toBeLessThan(12000 + 2 * CONTAINER_SPECS['20std'].external.widthMm);
    for (const q of r.points) expect(blockedAt(w, q.x, q.z, q.feet)).toBeNull();
    expect(simulateRoute(w, walker(a), r.points).status).toBe('arrived');
  });
});

describe('tours', () => {
  const d = sampleDesign('demonstration-home')!;
  const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
  const elev = levelElevationsMm(d);
  const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
  const vps: Viewpoint[] = boxes.slice(0, 3).map((b, i) => {
    if (b.kind !== 'container') throw new Error();
    const li = d.levels.findIndex((l) => l.id === b.levelId);
    const s = standNear(w, b.cx, b.cy, elev[li]!)!;
    return { id: `v${i}`, name: `Stop ${i}`, levelId: b.levelId, x: s.x, y: s.z, yawDeg: 90 * i, pitchDeg: -10 };
  });
  const stops = vps.map((v) => {
    const li = d.levels.findIndex((l) => l.id === v.levelId);
    const look = viewpointLook(v);
    return { point: viewpointStand(w, v, elev[li]!)!, yaw: look.yaw, pitch: look.pitch, dwellS: 1, label: v.name };
  });

  it('plays every stop: walks, turns to the saved view, waits, and finishes', () => {
    const start = startOf(w, d);
    const plan = planTour(w, start, stops);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const t = new TourPlayer(plan.legs);
    let v = { walker: walker(start), yaw: 0, pitch: 0 };
    const seen: number[] = [];
    for (let s = 0; s < 600 && t.status === 'playing'; s += 1 / 30) {
      v = t.step(w, v, 1 / 30);
      if (t.phase === 'dwell' && seen[seen.length - 1] !== t.leg) {
        seen.push(t.leg);
        const leg = plan.legs[t.leg]!;
        expect(Math.hypot(v.walker.x - leg.point.x, v.walker.z - leg.point.z)).toBeLessThan(300);
        expect(v.yaw).toBeCloseTo(leg.yaw!, 5);
        expect(v.pitch).toBeCloseTo(leg.pitch!, 5);
      }
    }
    expect(t.status).toBe('done');
    expect(seen).toEqual([0, 1, 2]);
  }, 30_000);

  it('pauses (the walker stops) and resumes from where the walker is', () => {
    const start = startOf(w, d);
    const plan = planTour(w, start, stops.slice(0, 1));
    if (!plan.ok) throw new Error(plan.reason);
    const t = new TourPlayer(plan.legs);
    let v = { walker: walker(start), yaw: 0, pitch: 0 };
    for (let i = 0; i < 30; i++) v = t.step(w, v, 1 / 30);
    t.pause();
    for (let i = 0; i < 60; i++) v = t.step(w, v, 1 / 30);
    const held = { ...v.walker };
    for (let i = 0; i < 30; i++) v = t.step(w, v, 1 / 30);
    expect(Math.hypot(v.walker.x - held.x, v.walker.z - held.z)).toBeLessThan(1);
    const ok = t.resume(
      (from, to) => {
        const r = findPath(w, from, to);
        return r.ok ? r.points : null;
      },
      { x: v.walker.x, z: v.walker.z, feet: v.walker.feet },
    );
    expect(ok).toBe(true);
    for (let s = 0; s < 300 && t.status === 'playing'; s += 1 / 30) v = t.step(w, v, 1 / 30);
    expect(t.status).toBe('done');
  }, 30_000);

  it('rejects the whole tour when a stop cannot be reached, naming the stop', () => {
    const closed = buildCollisionWorld(d, { openDoors: new Set() });
    const start = startOf(closed, d);
    const plan = planTour(closed, start, [{ point: start, yaw: null, pitch: null, dwellS: 0, label: 'Here' }, ...stops]);
    expect(plan).toMatchObject({ ok: false, stopIndex: 1, label: 'Stop 0', reason: 'unreachable' });
  }, 30_000);

  it('turns the shortest way round', () => {
    expect(turnTowards(3, -3, 0.1)).toBeCloseTo(3.1, 6);
    expect(turnTowards(0, 0.05, 0.1)).toBe(0.05);
    expect(turnTowards(0, -1, 0.1)).toBeCloseTo(-0.1, 6);
  });
});
