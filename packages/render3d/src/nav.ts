/**
 * Automatic walkthroughs (3D directive §8): clearance-aware paths through the walker's own
 * collision world, and a follower that walks them with the same physics as the keyboard.
 *
 * Why not a navigation mesh library: the directive asks for rendering, collision and navigation
 * from the same calculations. A navmesh (navcat, recast) would be built from a second copy of the
 * geometry and could disagree with what stops the walker. Here the planner asks the collision
 * world the same questions the walker does: is the body (radius + margin) free at this spot, what
 * is the floor under it (one step up at most), is there headroom between two spots. The search is
 * A* over a plan lattice anchored at the start, with the floor height as the third coordinate, so
 * stairs, decks and upper floors are found without special cases. See
 * docs/design/3D-OPEN-SOURCE-EVALUATION.md.
 *
 * Paths are never partial: an unreachable goal is rejected with a reason. Plans are made with all
 * doors open; doorsOnPath names the closed doors in the walker's real world that the route goes
 * through, so the view can open them (view state only) before walking.
 */
import { DEFAULT_WALK, blockedAt, groundAt, walkStep, type CollisionWorld, type WalkInput, type WalkParams, type WalkState } from './walk.js';

export interface NavPoint {
  x: number;
  z: number;
  /** floor height under the point (world mm) */
  feet: number;
}

/** A plan rectangle (mm). */
export interface NavBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The plan rectangle of every collider in a world, grown by `marginMm` (null when empty). */
export function worldBounds(w: CollisionWorld, marginMm = 5000): NavBounds | null {
  let b: NavBounds | null = null;
  for (const id of w.entityIds())
    for (const c of w.colliders(id)) {
      if (!b) b = { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ };
      else {
        b.minX = Math.min(b.minX, c.minX);
        b.maxX = Math.max(b.maxX, c.maxX);
        b.minZ = Math.min(b.minZ, c.minZ);
        b.maxZ = Math.max(b.maxZ, c.maxZ);
      }
    }
  return b && { minX: b.minX - marginMm, maxX: b.maxX + marginMm, minZ: b.minZ - marginMm, maxZ: b.maxZ + marginMm };
}

export type PathFailure = 'start-blocked' | 'goal-blocked' | 'unreachable' | 'search-limit';

export type PathResult =
  | { ok: true; points: NavPoint[]; lengthMm: number }
  | { ok: false; reason: PathFailure };

export interface NavOptions {
  /** lattice spacing (mm) */
  gridMm?: number;
  /** extra clearance beyond the body radius kept while planning (mm); retried without when nothing is found */
  marginMm?: number;
  /** most lattice nodes expanded before giving up */
  maxNodes?: number;
  /** how far around the start and goal the search may go (mm) */
  slackMm?: number;
}

/** nodes of the reverse search that detects a goal in a closed pocket */
const POCKET_NODES = 6000;
/** extra cost of a lattice point on the edge of a surface */
const EDGE_COST_MM = 400;
/** weight of the A* heuristic (1 = shortest routes) */
const HEURISTIC_WEIGHT = 1.5;

const DEFAULTS = { gridMm: 125, marginMm: 60, maxNodes: 300_000, slackMm: 15_000 };

/** What each failure means, for messages. */
export const PATH_FAILURE_TEXT: Record<PathFailure, string> = {
  'start-blocked': 'there is no room to stand where the walk is',
  'goal-blocked': 'there is no room to stand there',
  unreachable: 'there is no way to walk there',
  'search-limit': 'the route is too long to plan',
};

/** The floor a goal point stands on: the highest surface at or below `maxFeet`, if the body fits there. */
export function goalPoint(w: CollisionWorld, x: number, z: number, maxFeet: number, p: WalkParams = DEFAULT_WALK): NavPoint | null {
  const feet = groundAt(w, x, z, maxFeet, p.radiusMm * 0.6);
  return blockedAt(w, x, z, feet, p) ? null : { x, z, feet };
}

/* ------------------------------------------------------------------ search */

/** Binary min-heap of (node, priority) entries; a node may be pushed again with a lower priority. */
class Heap {
  private ids: number[] = [];
  private pr: number[] = [];
  get size() {
    return this.ids.length;
  }
  push(id: number, f: number) {
    const { ids, pr } = this;
    let k = ids.length;
    ids.push(id);
    pr.push(f);
    while (k > 0) {
      const pk = (k - 1) >> 1;
      if (pr[pk]! <= f) break;
      ids[k] = ids[pk]!;
      pr[k] = pr[pk]!;
      k = pk;
    }
    ids[k] = id;
    pr[k] = f;
  }
  pop(): number {
    const { ids, pr } = this;
    const top = ids[0]!;
    const lid = ids.pop()!;
    const lf = pr.pop()!;
    if (ids.length) {
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        if (l >= ids.length) break;
        const r = l + 1;
        const c = r < ids.length && pr[r]! < pr[l]! ? r : l;
        if (pr[c]! >= lf) break;
        ids[k] = ids[c]!;
        pr[k] = pr[c]!;
        k = c;
      }
      ids[k] = lid;
      pr[k] = lf;
    }
    return top;
  }
}

const MOVES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * The walkable lattice of one collision world, discovered lazily and kept: each node is a lattice
 * point (on a fixed global grid) and the floor it stands on; its walkable moves to the eight
 * neighbours are worked out once, the first time any search reaches it, with the walker's own
 * rules (walkableMove). Later searches, and tours, reuse them without asking the collision world
 * again, so a planner kept for a walk answers in milliseconds once warm (see warm()).
 * Rebuild it when the world changes (a design edit); doors are planned open, so opening or
 * closing one in the view does not change it.
 */
export class NavGraph {
  readonly g: number;
  private readonly foot: number;
  private readonly centre: number;
  private xs: number[] = [];
  private zs: number[] = [];
  private fs: number[] = [];
  private is: number[] = [];
  private js: number[] = [];
  private adj: (Int32Array | null)[] = [];
  private cost: (Float32Array | null)[] = [];
  private index = new Map<string, number>();
  /** nodes whose moves are known */
  expanded = 0;
  /** true once the node cap stopped the graph growing */
  full = false;
  private warmQueue: number[] = [];
  private warmSeen = new Set<number>();

  constructor(
    readonly world: CollisionWorld,
    readonly p: WalkParams,
    gridMm = DEFAULTS.gridMm,
    readonly maxNodes = 400_000,
  ) {
    this.g = gridMm;
    this.foot = p.radiusMm * 0.6;
    this.centre = p.radiusMm * 0.25;
  }
  get size() {
    return this.xs.length;
  }
  point(id: number): NavPoint {
    return { x: this.xs[id]!, z: this.zs[id]!, feet: this.fs[id]! };
  }
  private node(i: number, j: number, f: number): number {
    const k = `${i},${j},${Math.round(f / 40)}`;
    let id = this.index.get(k);
    if (id !== undefined) return id;
    if (this.xs.length >= this.maxNodes) {
      this.full = true;
      return -1;
    }
    id = this.xs.length;
    this.xs.push(i * this.g);
    this.zs.push(j * this.g);
    this.fs.push(f);
    this.is.push(i);
    this.js.push(j);
    this.adj.push(null);
    this.cost.push(null);
    this.index.set(k, id);
    return id;
  }
  /** Where the walker stands at lattice point (x, z) coming from floor `fromFeet`, or null. */
  private landing(x: number, z: number, fromFeet: number): number | null {
    const { world: w, p } = this;
    const f = groundAt(w, x, z, fromFeet + p.stepMm, this.foot);
    if (fromFeet - f > p.stepMm) return null; // no jumping off edges
    if (blockedAt(w, x, z, f, p)) return null;
    return f;
  }
  /** Extra cost of standing on the edge of a surface (thresholds and stair noses stay passable). */
  private edgeCost(x: number, z: number, fromFeet: number, f: number): number {
    return Math.abs(groundAt(this.world, x, z, fromFeet + this.p.stepMm, this.centre) - f) > 1 ? EDGE_COST_MM : 0;
  }
  /** The walkable moves from a node (worked out once). */
  moves(id: number): { ids: Int32Array; costs: Float32Array } {
    const known = this.adj[id];
    if (known) return { ids: known, costs: this.cost[id]! };
    const ids: number[] = [];
    const costs: number[] = [];
    const ci = this.is[id]!;
    const cj = this.js[id]!;
    const cx = this.xs[id]!;
    const cz = this.zs[id]!;
    const cf = this.fs[id]!;
    for (const [di, dj] of MOVES) {
      const x = (ci + di) * this.g;
      const z = (cj + dj) * this.g;
      const f = this.landing(x, z, cf);
      if (f === null) continue;
      // walk the move as the walker would: the floor felt along the way, never a drop of more than
      // a step, the body free before and after each change of height, ending on the expected floor
      if (!walkableMove(this.world, cx, cz, cf, x, z, f, this.p, this.foot)) continue;
      const n = this.node(ci + di, cj + dj, f);
      if (n < 0) continue;
      ids.push(n);
      costs.push(Math.hypot(x - cx, z - cz) + Math.abs(f - cf) + this.edgeCost(x, z, cf, f));
    }
    const a = Int32Array.from(ids);
    const c = Float32Array.from(costs);
    // a full graph may not have made every neighbour: do not remember an incomplete answer
    if (!this.full) {
      this.adj[id] = a;
      this.cost[id] = c;
      this.expanded++;
    }
    return { ids: a, costs: c };
  }
  /**
   * Lattice nodes next to a free point that the walker reaches from it (`out`) or reaches it from
   * (`in`), with the cost of that short move; nearest first.
   */
  attach(pt: NavPoint, dir: 'out' | 'in'): { id: number; cost: number }[] {
    const out: { id: number; cost: number; d: number }[] = [];
    const i0 = Math.round(pt.x / this.g);
    const j0 = Math.round(pt.z / this.g);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const x = (i0 + di) * this.g;
        const z = (j0 + dj) * this.g;
        const f = this.landing(x, z, pt.feet);
        if (f === null || Math.abs(f - pt.feet) > this.p.stepMm) continue;
        const ok = dir === 'out' ? walkableMove(this.world, pt.x, pt.z, pt.feet, x, z, f, this.p, this.foot) : walkableMove(this.world, x, z, f, pt.x, pt.z, pt.feet, this.p, this.foot);
        if (!ok) continue;
        const id = this.node(i0 + di, j0 + dj, f);
        if (id < 0) continue;
        const d = Math.hypot(x - pt.x, z - pt.z);
        out.push({ id, cost: d + Math.abs(f - pt.feet), d });
      }
    return out.sort((a, b) => a.d - b.d);
  }
  /**
   * Discover the lattice around `from` breadth first, at most `budget` nodes per call (spread
   * the work over idle moments). Returns true when there is nothing more to discover.
   */
  warm(from: NavPoint | null, budget: number, bounds?: NavBounds): boolean {
    if (from && !this.warmSeen.size)
      for (const a of this.attach(from, 'out'))
        if (!this.warmSeen.has(a.id)) {
          this.warmSeen.add(a.id);
          this.warmQueue.push(a.id);
        }
    let n = 0;
    while (this.warmQueue.length && n < budget) {
      const id = this.warmQueue.shift()!;
      n++;
      for (const m of this.moves(id).ids) {
        if (this.warmSeen.has(m)) continue;
        this.warmSeen.add(m);
        const x = this.xs[m]!;
        const z = this.zs[m]!;
        if (bounds && (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ)) continue;
        this.warmQueue.push(m);
      }
    }
    return !this.warmQueue.length;
  }
}

function search(G: NavGraph, from: NavPoint, goal: NavPoint, o: typeof DEFAULTS, limit = o.maxNodes): PathResult {
  const { world: w, p } = G;
  if (blockedAt(w, from.x, from.z, from.feet, p)) return { ok: false, reason: 'start-blocked' };
  if (blockedAt(w, goal.x, goal.z, goal.feet, p)) return { ok: false, reason: 'goal-blocked' };
  const foot = p.radiusMm * 0.6;
  // close enough to walk straight there
  if (Math.hypot(goal.x - from.x, goal.z - from.z) <= G.g * 1.5 && walkableMove(w, from.x, from.z, from.feet, goal.x, goal.z, goal.feet, p, foot)) {
    const pts = [{ ...from }, { ...goal }];
    return { ok: true, points: pts, lengthMm: pathLength(pts) };
  }
  const starts = G.attach(from, 'out');
  const ends = new Map(G.attach(goal, 'in').map((a) => [a.id, a.cost]));
  if (!starts.length || !ends.size) return { ok: false, reason: 'unreachable' };
  const minX = Math.min(from.x, goal.x) - o.slackMm;
  const maxX = Math.max(from.x, goal.x) + o.slackMm;
  const minZ = Math.min(from.z, goal.z) - o.slackMm;
  const maxZ = Math.max(from.z, goal.z) + o.slackMm;
  // slightly greedy (weighted A*): far fewer nodes, routes within HEURISTIC_WEIGHT of the shortest, then smoothed
  const h = (q: NavPoint) => HEURISTIC_WEIGHT * (Math.hypot(q.x - goal.x, q.z - goal.z) + Math.abs(q.feet - goal.feet));
  const gs = new Map<number, number>();
  const parent = new Map<number, number>();
  const closed = new Set<number>();
  const heap = new Heap();
  for (const s of starts) {
    gs.set(s.id, s.cost);
    parent.set(s.id, -1);
    heap.push(s.id, s.cost + h(G.point(s.id)));
  }
  let popped = 0;
  while (heap.size) {
    const c = heap.pop();
    if (closed.has(c)) continue;
    closed.add(c);
    if (ends.has(c)) {
      const pts: NavPoint[] = [{ ...goal }];
      for (let k = c; k >= 0; k = parent.get(k)!) pts.push(G.point(k));
      pts.push({ ...from });
      pts.reverse();
      return { ok: true, points: pts, lengthMm: pathLength(pts) };
    }
    if (++popped > limit) return { ok: false, reason: 'search-limit' };
    const gc = gs.get(c)!;
    const { ids, costs } = G.moves(c);
    for (let k = 0; k < ids.length; k++) {
      const n = ids[k]!;
      if (closed.has(n)) continue;
      const q = G.point(n);
      if (q.x < minX || q.x > maxX || q.z < minZ || q.z > maxZ) continue;
      const ng = gc + costs[k]!;
      const old = gs.get(n);
      if (old !== undefined && old <= ng) continue;
      gs.set(n, ng);
      parent.set(n, c);
      heap.push(n, ng + h(q));
    }
  }
  return { ok: false, reason: G.full ? 'search-limit' : 'unreachable' };
}

/** Is the goal shut in (a pocket boxed in by furniture, a closed room)? A small search from its side. */
function pocketed(G: NavGraph, goal: NavPoint, budget: number): boolean {
  const ends = G.attach(goal, 'in');
  if (!ends.length) return true;
  const seen = new Set(ends.map((e) => e.id));
  const queue = [...seen];
  while (queue.length) {
    if (seen.size > budget) return false;
    for (const m of G.moves(queue.shift()!).ids)
      if (!seen.has(m)) {
        seen.add(m);
        queue.push(m);
      }
  }
  return true;
}

/**
 * Plans walks in one collision world, keeping what it learns (two lattices: with a clearance
 * margin, and with the bare body radius for tight spots). Keep one per walk; make a new one when
 * the design changes.
 */
export class NavPlanner {
  readonly graphs: NavGraph[];
  private readonly o: typeof DEFAULTS;
  constructor(
    readonly world: CollisionWorld,
    readonly p: WalkParams = DEFAULT_WALK,
    opts: NavOptions = {},
  ) {
    this.o = { ...DEFAULTS, ...opts };
    const margins = this.o.marginMm > 0 ? [this.o.marginMm, 0] : [0];
    this.graphs = margins.map((m) => new NavGraph(world, m ? { ...p, radiusMm: p.radiusMm + m } : p, this.o.gridMm));
  }
  /**
   * A walkable path from `from` to `goal` (both standing points), smoothed. Tries with the
   * clearance margin first, so the follower has room to round corners, then with the bare radius.
   */
  find(from: NavPoint, goal: NavPoint): PathResult {
    let last: PathResult = { ok: false, reason: 'unreachable' };
    for (const G of this.graphs) {
      if (pocketed(G, goal, POCKET_NODES) && !blockedAt(this.world, goal.x, goal.z, goal.feet, G.p)) {
        last = { ok: false, reason: 'unreachable' };
        continue;
      }
      const r = search(G, from, goal, this.o);
      if (r.ok) {
        const points = smoothPath(this.world, r.points, G.p);
        return { ok: true, points, lengthMm: pathLength(points) };
      }
      // a start or goal tight against a wall fits the body but not the margin: retry bare
      last = r;
      if (r.reason === 'search-limit') break;
    }
    return last;
  }
  /** Discover the walkable lattice around a point in small steps (idle time), within bounds; true when done. */
  warm(from: NavPoint, budget = 500, bounds?: NavBounds): boolean {
    return this.graphs[0]!.warm(from, budget, bounds);
  }
}

/** Samples along one lattice move checked by walkableMove. */
const MOVE_SAMPLES = 3;

/** Does the walker get from (ax, az) on floor af to (bx, bz) on floor bf, following the floor? */
function walkableMove(w: CollisionWorld, ax: number, az: number, af: number, bx: number, bz: number, bf: number, p: WalkParams, foot: number): boolean {
  let feet = af;
  for (let k = 1; k <= MOVE_SAMPLES; k++) {
    const t = k / MOVE_SAMPLES;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    // horizontal first, at the height the walker is still at
    if (k < MOVE_SAMPLES && blockedAt(w, x, z, feet, p)) return false;
    const g = k === MOVE_SAMPLES ? bf : groundAt(w, x, z, feet + p.stepMm, foot);
    if (feet - g > p.stepMm) return false;
    if (g !== feet && blockedAt(w, x, z, g, p)) return false; // headroom and the body at the new height
    if (k === MOVE_SAMPLES && blockedAt(w, x, z, feet, p) && Math.abs(g - feet) > 1) return false; // reached before climbing
    feet = g;
  }
  return true;
}

export function pathLength(pts: readonly NavPoint[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z, pts[i]!.feet - pts[i - 1]!.feet);
  return l;
}

/** Can the body walk straight from a to b on one floor height (no steps)? */
export function clearSegment(w: CollisionWorld, a: NavPoint, b: NavPoint, p: WalkParams = DEFAULT_WALK, sampleMm = 50): boolean {
  if (Math.abs(a.feet - b.feet) > 1) return false;
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(d / sampleMm));
  const foot = p.radiusMm * 0.6;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    if (Math.abs(groundAt(w, x, z, a.feet + p.stepMm, foot) - a.feet) > 1) return false;
    if (blockedAt(w, x, z, a.feet, p)) return false;
  }
  return true;
}

/** Drop lattice points that a straight walk can skip (string pulling, same floor height only). */
export function smoothPath(w: CollisionWorld, pts: readonly NavPoint[], p: WalkParams = DEFAULT_WALK, lookahead = 96): NavPoint[] {
  if (pts.length <= 2) return [...pts];
  const out: NavPoint[] = [pts[0]!];
  let i = 0;
  while (i < pts.length - 1) {
    let j = Math.min(pts.length - 1, i + lookahead);
    while (j > i + 1 && !clearSegment(w, pts[i]!, pts[j]!, p)) j--;
    out.push(pts[j]!);
    i = j;
  }
  return out;
}

/** A walkable path from `from` to `goal` with a fresh planner (see NavPlanner to keep one). */
export function findPath(w: CollisionWorld, from: NavPoint, goal: NavPoint, p: WalkParams = DEFAULT_WALK, opts: NavOptions = {}): PathResult {
  return new NavPlanner(w, p, opts).find(from, goal);
}

/**
 * Closed doors along a route in the walker's real world (in route order): the entities of
 * `doorIds` whose colliders stop the body at a point of the path.
 */
export function doorsOnPath(w: CollisionWorld, pts: readonly NavPoint[], doorIds: ReadonlySet<string>, p: WalkParams = DEFAULT_WALK, sampleMm = 100): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / sampleMm));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const feet = Math.max(a.feet, b.feet);
      for (const c of w.query(x, z, p.radiusMm)) {
        if (seen.has(c.entityId) || !doorIds.has(c.entityId)) continue;
        if (c.y1 <= feet + p.stepMm || c.y0 >= feet + p.heightMm) continue;
        if (blockedAtBy(w, x, z, feet, p, c.entityId)) {
          seen.add(c.entityId);
          out.push(c.entityId);
        }
      }
    }
  }
  return out;
}

function blockedAtBy(w: CollisionWorld, x: number, z: number, feet: number, p: WalkParams, entityId: string) {
  // blockedAt over this entity's colliders only
  const sub = { query: (qx: number, qz: number, r: number) => w.query(qx, qz, r).filter((c) => c.entityId === entityId) } as CollisionWorld;
  return !!blockedAt(sub, x, z, feet, p);
}

/* ------------------------------------------------------------------ following */

export interface FollowState {
  /** index of the route point being walked to */
  i: number;
  /** best plan distance to it so far, and seconds since it improved */
  best: number;
  stall: number;
}

export type FollowStatus = 'walking' | 'arrived' | 'stuck';

export const ARRIVE_MM = 150;
/** seconds without getting closer before the follower gives up */
export const STALL_S = 2.5;

export function startFollow(): FollowState {
  return { i: 1, best: Infinity, stall: 0 };
}

/** Heading (walk camera convention) from one plan point towards another. */
export function headingTo(fromX: number, fromZ: number, toX: number, toZ: number): number {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

/**
 * One frame of walking a route: the input to give walkStep (null when done), the follow state and
 * whether the walker arrived or got stuck. `speed` (0…1) scales the walking speed.
 */
export function followInput(st: WalkState, route: readonly NavPoint[], f: FollowState, dt: number, speed = 1, p: WalkParams = DEFAULT_WALK): { input: WalkInput | null; state: FollowState; status: FollowStatus } {
  let { i, best, stall } = f;
  const last = route.length - 1;
  if (last < 1) return { input: null, state: f, status: 'arrived' };
  const d = (k: number) => Math.hypot(route[k]!.x - st.x, route[k]!.z - st.z);
  // pass points already reached (and look past a point once it is close, for smooth corners)
  // a point counts as reached only on its own floor height (each stair tread is stood on in turn)
  const level = (k: number) => Math.abs(route[k]!.feet - st.feet) <= 40;
  while (i < last && level(i) && (d(i) < Math.max(ARRIVE_MM, p.radiusMm) || (d(i) < p.radiusMm * 1.6 && d(i + 1) < Math.hypot(route[i + 1]!.x - route[i]!.x, route[i + 1]!.z - route[i]!.z)))) {
    i++;
    best = Infinity;
    stall = 0;
  }
  const t = route[i]!;
  const dist = d(i);
  if (i === last && dist < ARRIVE_MM && Math.abs(t.feet - st.feet) <= p.stepMm) return { input: null, state: { i, best, stall }, status: 'arrived' };
  if (dist < best - 20) {
    best = dist;
    stall = 0;
  } else stall += dt;
  if (stall > STALL_S) return { input: null, state: { i, best, stall }, status: 'stuck' };
  // slow down for the last metre so the walker stops on the point
  const ease = i === last ? Math.max(0.25, Math.min(1, dist / 900)) : 1;
  return { input: { forward: Math.max(0.05, Math.min(1, speed)) * ease, strafe: 0, run: false, yaw: headingTo(st.x, st.z, t.x, t.z) }, state: { i, best, stall }, status: 'walking' };
}

/** Walk a whole route by simulation (tests, and checking a route before a tour plays). */
export function simulateRoute(w: CollisionWorld, start: WalkState, route: readonly NavPoint[], p: WalkParams = DEFAULT_WALK, dt = 1 / 30, maxS = 600): { status: FollowStatus | 'timeout'; walker: WalkState; seconds: number } {
  let st = start;
  let f = startFollow();
  for (let t = 0; t < maxS; t += dt) {
    const r = followInput(st, route, f, dt, 1, p);
    f = r.state;
    if (r.status !== 'walking') return { status: r.status, walker: st, seconds: t };
    st = walkStep(w, st, r.input!, dt, p);
  }
  return { status: 'timeout', walker: st, seconds: maxS };
}

/** Turn an angle towards a target by at most `maxStep` radians (shortest way round). */
export function turnTowards(a: number, target: number, maxStep: number): number {
  let d = (target - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d) <= maxStep ? target : a + Math.sign(d) * maxStep;
}
