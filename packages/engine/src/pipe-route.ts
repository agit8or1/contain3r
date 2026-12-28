/**
 * Where a pipe can go (owner's directive of 2026-12-27, section 8): square runs that stay within the home. Open
 * ground between containers, a courtyard for one, is crossed only when there is no way around, by the shortest
 * crossing, and its length is given so that nobody takes it for a finished route.
 */
import type { Pt, Rect } from '@contain3r/geometry';

/** containers side by side leave a joint: still at the home. A pipe along the outside of a wall is not */
const EDGE_MM = 50;
/** what comes in stands this far outside the wall */
const OUT_MM = 150;
/** pipes beside each other from there through the wall: the connection itself, not a run outdoors */
export const atService = (p: Pt): Rect => ({ minX: p.x - 250, minY: p.y - 250, maxX: p.x + 250, maxY: p.y + 250 });

/**
 * The nearest place just outside the walls that is open to the lot: not in the joint between two containers, nor in
 * a yard with the home all around it, where nothing can come in from the street.
 */
export function outsideNear(boxes: readonly Rect[], p: Pt): Pt | null {
  const mid = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  // nothing of the home between the wall and the edge of the lot
  const free = (r: Rect) => !boxes.some((q) => q.maxX > r.minX && q.minX < r.maxX && q.maxY > r.minY && q.minY < r.maxY);
  const all = boxes.flatMap((r) => {
    const [x, y] = [mid(p.x, r.minX, r.maxX), mid(p.y, r.minY, r.maxY)];
    return [
      { at: { x: r.minX - OUT_MM, y }, way: { minX: -Infinity, maxX: r.minX - 1, minY: y - 1, maxY: y + 1 } },
      { at: { x: r.maxX + OUT_MM, y }, way: { minX: r.maxX + 1, maxX: Infinity, minY: y - 1, maxY: y + 1 } },
      { at: { x, y: r.minY - OUT_MM }, way: { minY: -Infinity, maxY: r.minY - 1, minX: x - 1, maxX: x + 1 } },
      { at: { x, y: r.maxY + OUT_MM }, way: { minY: r.maxY + 1, maxY: Infinity, minX: x - 1, maxX: x + 1 } },
    ];
  });
  return all.filter((q) => free(q.way)).map((q) => q.at).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? null;
}
/** a bend costs as much as this much pipe, so a run does not climb in steps */
const BEND_MM = 400;
/** one metre outdoors is taken only to save this many indoors */
const OUTDOORS = 25;
const INSET_MM = 200;
/** beside pipes that are there already a run costs a quarter less: one way to open and to close, not two */
const SHARED = 0.75;
const BESIDE_MM = 260;

const within = (boxes: readonly Rect[], x: number, y: number) => boxes.some((r) => x > r.minX - EDGE_MM && x < r.maxX + EDGE_MM && y > r.minY - EDGE_MM && y < r.maxY + EDGE_MM);

/** a drain keeps this far from the middle of a support: footings and piers stand there */
export const SUPPORT_CLEAR_MM = 300;
/** past a support only to save this much pipe */
const SUPPORT_MM = 6000;
const passes = (s: Pt, a: Pt, b: Pt) => {
  const dx = Math.max(Math.min(a.x, b.x) - s.x, 0, s.x - Math.max(a.x, b.x));
  const dy = Math.max(Math.min(a.y, b.y) - s.y, 0, s.y - Math.max(a.y, b.y));
  return Math.hypot(dx, dy) < SUPPORT_CLEAR_MM;
};
/** how many supports a run comes too near to */
export const supportsNear = (supports: readonly Pt[], pts: readonly Pt[]): number => supports.filter((s) => pts.some((p, i) => i > 0 && passes(s, pts[i - 1]!, p))).length;

/** how much of a square run lies on open ground, mm */
export function outdoorsMm(boxes: readonly Rect[], pts: readonly Pt[]): number {
  let out = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    const flat = a.y === b.y;
    const [lo, hi] = flat ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const cuts = [lo, hi, ...boxes.flatMap((r) => (flat ? [r.minX - EDGE_MM, r.maxX + EDGE_MM] : [r.minY - EDGE_MM, r.maxY + EDGE_MM])).filter((v) => v > lo && v < hi)].sort((p, q) => p - q);
    for (let k = 1; k < cuts.length; k++) {
      const m = (cuts[k - 1]! + cuts[k]!) / 2;
      if (!(flat ? within(boxes, m, a.y) : within(boxes, a.x, m))) out += cuts[k]! - cuts[k - 1]!;
    }
  }
  return out;
}

/**
 * The cheapest square run from anywhere on the pipes there are to a point, corners only; null when there is none.
 * `beside`: pipes of other systems it had better follow; `lane`: how far this system keeps from the line of the others.
 */
export function pipeRoute(boxes: readonly Rect[], from: readonly (readonly [Pt, Pt])[], to: Pt, beside: readonly (readonly [Pt, Pt])[] = [], lane = 0, supports: readonly Pt[] = []): Pt[] | null {
  const shared = (p: Pt, q: Pt) => {
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    return beside.some(([a, b]) => (p.x === q.x ? a.x === b.x && Math.abs(a.x - m.x) <= BESIDE_MM && m.y >= Math.min(a.y, b.y) && m.y <= Math.max(a.y, b.y) : a.y === b.y && Math.abs(a.y - m.y) <= BESIDE_MM && m.x >= Math.min(a.x, b.x) && m.x <= Math.max(a.x, b.x)));
  };
  const lines = (of: (p: Pt) => number, lo: (r: Rect) => number, hi: (r: Rect) => number) =>
    [...new Set([of(to), ...from.flatMap(([a, b]) => [of(a), of(b)]), ...beside.flatMap(([a, b]) => (of(a) === of(b) ? [of(a) + (lane || 80)] : [])), ...supports.flatMap((s) => [of(s) - SUPPORT_CLEAR_MM - 20, of(s) + SUPPORT_CLEAR_MM + 20]), ...boxes.flatMap((r) => [lo(r) - EDGE_MM, lo(r) + INSET_MM + lane, hi(r) - INSET_MM - lane, hi(r) + EDGE_MM])])].sort((a, b) => a - b);
  const xs = lines((p) => p.x, (r) => r.minX, (r) => r.maxX);
  const ys = lines((p) => p.y, (r) => r.minY, (r) => r.maxY);
  const W = xs.length;
  const N = W * ys.length;
  // two states a place: arrived along x (0) or along y (1)
  const cost = new Float64Array(N * 2).fill(Infinity);
  const prev = new Int32Array(N * 2).fill(-1);
  const heap: [number, number][] = [];
  const push = (c: number, s: number) => {
    let i = heap.push([c, s]) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        if (l >= heap.length) break;
        const m = l + 1 < heap.length && heap[l + 1]![0] < heap[l]![0] ? l + 1 : l;
        if (heap[i]![0] <= heap[m]![0]) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  for (const [a, b] of from)
    ys.forEach((y, j) => {
      if (y < Math.min(a.y, b.y) || y > Math.max(a.y, b.y)) return;
      xs.forEach((x, i) => {
        if (x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) return;
        for (const s of [0, 1]) {
          const k = (j * W + i) * 2 + s;
          if (cost[k] !== 0) {
            cost[k] = 0;
            push(0, k);
          }
        }
      });
    });
  const goal = ys.indexOf(to.y) * W + xs.indexOf(to.x);
  // every edge of a container is a line of the grid, so a piece between two lines is indoors or not as a whole
  const open = new Int8Array(N * 2);
  const outdoors = (a: number, b: number, dir: number) => {
    const k = Math.min(a, b) * 2 + dir;
    if (!open[k]) {
      const [p, q] = [at(a), at(b)];
      open[k] = within(boxes, (p.x + q.x) / 2, (p.y + q.y) / 2) ? 1 : 2;
    }
    return open[k] === 2;
  };
  const at = (n: number): Pt => ({ x: xs[n % W]!, y: ys[Math.floor(n / W)]! });
  while (heap.length) {
    const [c, s] = pop();
    if (c > cost[s]!) continue;
    const n = s >> 1;
    if (n === goal) {
      const path: Pt[] = [];
      for (let k = s; k >= 0; k = prev[k]!) path.unshift(at(k >> 1));
      return path.filter((p, i) => i === 0 || i === path.length - 1 || !((path[i - 1]!.x === p.x && p.x === path[i + 1]!.x) || (path[i - 1]!.y === p.y && p.y === path[i + 1]!.y)));
    }
    const p = at(n);
    const i = n % W;
    for (const [m, dir] of [[i > 0 ? n - 1 : -1, 0], [i < W - 1 ? n + 1 : -1, 0], [n - W, 1], [n + W < N ? n + W : -1, 1]] as const) {
      if (m < 0) continue;
      const q = at(m);
      const len = Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
      const next = c + len * (outdoors(n, m, dir) ? 1 + OUTDOORS : beside.length && shared(p, q) ? SHARED : 1) + (dir === (s & 1) || prev[s] === -1 ? 0 : BEND_MM) + (supports.length ? supports.filter((z) => passes(z, p, q)).length * SUPPORT_MM : 0);
      const k = m * 2 + dir;
      if (next < cost[k]!) {
        cost[k] = next;
        prev[k] = s;
        push(next, k);
      }
    }
  }
  return null;
}
