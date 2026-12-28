/**
 * Walkthrough physics on real design entities: walls, doors, windows, joins and stairs block or
 * let the walker through exactly as drawn.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, levelElevationsMm, type Design, type Entity } from '@contain3r/model/v4';
import { DEFAULT_WALK, blockedAt, buildCollisionWorld, doorInReach, findStart, standAt, updateCollisionWorld, walkStep, type CollisionWorld, type WalkInput, type WalkState } from '../src/index.js';

/**
 * Two 40' HC boxes side by side (a: y −1219…1219, b: y 1219…3657), joined; a front door on a's
 * N face at x = 0; a window on b's S face; a sofa in a; an interior stair in a (x 1000…5000,
 * along +x, rot 90) up to box c on level 2 above a; a separate, unjoined box d far east.
 */
function home(): Design {
  const d = emptyDesign('walk');
  d.levels = [
    { id: 'g', name: 'Ground' },
    { id: 'up', name: 'Upper' },
  ] as Design['levels'];
  const add = (e: Entity) => (d.entities[e.id] = e);
  add({ id: 'a', levelId: 'g', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 });
  add({ id: 'b', levelId: 'g', kind: 'container', spec: '40hc', cx: 0, cy: 2438, rot: 0 });
  add({ id: 'j', levelId: 'g', kind: 'join', a: 'a', b: 'b', status: 'preliminary-engineering' });
  add({ id: 'door', levelId: 'g', kind: 'opening', type: 'door', hostId: 'a', side: 'N', offsetMm: 6096, widthMm: 914, heightMm: 2032, sillMm: 0 });
  add({ id: 'win', levelId: 'g', kind: 'opening', type: 'window', hostId: 'b', side: 'S', offsetMm: 6096, widthMm: 1200, heightMm: 1200, sillMm: 900 });
  add({ id: 'sofa', levelId: 'g', kind: 'furniture', type: 'sofa', cx: -3000, cy: 0, rot: 0 });
  add({ id: 'st', levelId: 'g', kind: 'outdoor', type: 'stairsInterior', cx: 3000, cy: 300, rot: 90, widthMm: 900, depthMm: 4000, risers: 16 });
  add({ id: 'c', levelId: 'up', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 });
  add({ id: 'd', levelId: 'g', kind: 'container', spec: '20std', cx: 20000, cy: 0, rot: 0 });
  return d;
}

const idle: WalkInput = { forward: 0, strafe: 0, run: false, yaw: 0 };
/** yaw for heading towards +x, −x, +z (plan +y), −z */
const EAST = -Math.PI / 2;
const WEST = Math.PI / 2;
const SOUTH = Math.PI; // plan +y

function run(w: CollisionWorld, s: WalkState, yaw: number, seconds: number, fps = 60, extra: Partial<WalkInput> = {}): WalkState {
  for (let t = 0; t < seconds; t += 1 / fps) s = walkStep(w, s, { ...idle, forward: 1, yaw, ...extra }, 1 / fps);
  return s;
}
const at = (x: number, z: number, feet: number): WalkState => ({ x, z, feet, vx: 0, vz: 0, vy: 0, grounded: true });

describe('walking through the demonstration layout', () => {
  const d = home();
  const open = new Set<string>();
  const w = buildCollisionWorld(d, { openDoors: open });

  it('starts outside in front of the front door, on the ground, facing it', () => {
    const s = findStart(w, d);
    expect(s.feet).toBe(0);
    expect(s.z).toBeLessThan(-1219 - 1000); // north of box a
    expect(Math.abs(s.x)).toBeLessThan(1);
    // facing south (+y): forward = (−sin yaw, −cos yaw) = (0, 1)
    expect(-Math.cos(s.yaw)).toBeCloseTo(1, 6);
  });

  it('a solid wall stops the walker (sliding, no tunnelling even at 5 fps)', () => {
    let s = at(-3000, -3000, 0);
    s = run(w, s, SOUTH, 3);
    expect(s.z).toBeLessThan(-1199 - DEFAULT_WALK.radiusMm + 5); // stopped at a's N face (steel recessed 20 mm)
    let slow = at(-3000, -3000, 0);
    slow = run(w, slow, SOUTH, 3, 5);
    expect(slow.z).toBeLessThan(-1199 - DEFAULT_WALK.radiusMm + 5);
  });

  it('the closed front door blocks; opened, the walker steps up onto the floor and goes inside', () => {
    let s = run(w, at(0, -3000, 0), SOUTH, 3);
    expect(s.z).toBeLessThan(-1219);
    expect(doorInReach(w, s, SOUTH)).toBe('door');
    open.add('door');
    updateCollisionWorld(w, d, ['door'], { openDoors: open });
    s = run(w, s, SOUTH, 1.6);
    expect(s.z).toBeGreaterThan(-1100); // inside a
    expect(s.feet).toBe(148); // on the container floor
  });

  it('walks from a into b through the removed shared wall', () => {
    const s = run(w, at(-1000, 0, 148), SOUTH, 2.5);
    expect(s.z).toBeGreaterThan(1219 + 300); // in b
    expect(s.feet).toBe(148);
  });

  it('without the join, the same neighbours keep both walls: the walker stays in a', () => {
    const u = home();
    delete u.entities['j'];
    const wu = buildCollisionWorld(u);
    const s = run(wu, at(-1000, 0, 148), SOUTH, 2.5);
    expect(s.z).toBeLessThan(1219 - DEFAULT_WALK.radiusMm); // stopped at a's own S wall
    expect(s.feet).toBe(148);
  });

  it('the separate, unjoined box is closed: walking at it from outside stops at its wall', () => {
    // d (20' std) at x = 20000; its W end wall is at x ≈ 20000 − 3029
    const s = run(w, at(14000, 0, 0), EAST, 4);
    expect(s.x).toBeLessThan(20000 - 3029);
    expect(s.feet).toBe(0);
  });

  it('cannot walk through appliances, cabinets, a bathtub or a corner post', () => {
    for (const type of ['fridge', 'stove', 'counter', 'washer', 'waterHeater', 'bathtub'] as const) {
      const q = home();
      q.entities.sofa = { ...q.entities.sofa!, type } as Entity;
      const s = run(buildCollisionWorld(q, { openDoors: open }), at(-1000, 0, 148), WEST, 4);
      expect(s.x, type).toBeGreaterThan(-3000);
    }
    // straight at the north-west post of the first container, from the west
    const post = run(w, at(-8000, -1150, 0), EAST, 4);
    expect(post.x).toBeLessThan(-6096);
  });

  it('cannot walk through the sofa', () => {
    // sofa in a at x = −3000: walking west along y = 0 from x = −1000 stops before it
    const s = run(w, at(-1000, 0, 148), WEST, 3);
    expect(s.x).toBeGreaterThan(-3000);
    expect(blockedAt(w, -3000, 0, 148)?.entityId).toBe('sofa');
  });

  it('the window lets the eye see out but blocks the body', () => {
    const s = run(w, at(6096 - 6096, 3000, 148), SOUTH, 3);
    expect(s.z).toBeLessThan(3657 - 100); // stopped inside b at the S wall
    expect(blockedAt(w, 0, 3657 - 107 - 10, 148)?.bucket).toMatch(/window|trim|container|lining/);
  });

  it('climbs the interior stair to the upper level and comes back down, without floating or falling through', () => {
    // the flight runs along +x from x = 1000 to 5000 (y −150…750), base on a's floor (148)
    let s = at(500, 300, 148);
    const top = levelElevationsMm(d)[1]! + 148;
    const feet: number[] = [];
    for (let t = 0; t < 6; t += 1 / 60) {
      s = walkStep(w, s, { ...idle, forward: 1, yaw: EAST }, 1 / 60);
      feet.push(s.feet);
    }
    expect(s.feet).toBe(top); // 2896 + 148: the upper container floor
    expect(s.x).toBeGreaterThan(5000);
    // never higher than the upper floor, never below a's floor
    expect(Math.max(...feet)).toBeLessThanOrEqual(top + 1e-6);
    expect(Math.min(...feet)).toBeGreaterThanOrEqual(148 - 1e-6);
    // and back down
    s = run(w, s, WEST, 6);
    expect(s.feet).toBe(148);
    expect(s.x).toBeLessThan(1000);
  });

  it('standing up on the upper floor away from the stair opening is supported (no fall)', () => {
    let s = at(-3000, 0, levelElevationsMm(d)[1]! + 148);
    s = walkStep(w, s, idle, 1);
    expect(s.feet).toBe(levelElevationsMm(d)[1]! + 148);
  });

  it('a start point picked on the plan lands on the floor under it; inside a wall it is refused', () => {
    expect(standAt(w, -1000, 0, 0)).toEqual({ x: -1000, z: 0, feet: 148 });
    expect(standAt(w, -3000, -1219 + 30, 0)).toBeNull();
    expect(standAt(w, 30000, 0, 0)?.feet).toBe(0); // open ground
  });

  it('gravity: dropped from above the floor, the walker lands on it', () => {
    let s: WalkState = { ...at(-1000, 0, 1000), grounded: false };
    for (let i = 0; i < 60; i++) s = walkStep(w, s, idle, 1 / 30);
    expect(s.feet).toBe(148);
    expect(s.grounded).toBe(true);
  });
});
