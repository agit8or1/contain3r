/**
 * Where the cable of each circuit could run (directive 2026-12-27 part 2, sections 9.4 and 26): from the panel to
 * the nearest device and on to the next, square to the walls, over the ceiling. A sketch for planning, from which
 * lengths and crossings are read: the electrician chooses the real route.
 */
import type { Design, DeviceEntity } from '@contain3r/model/v4';
import { containerRect, cornerPosts, entityRect, type Pt, type Rect } from '@contain3r/geometry';
import { circuits, type Circuit } from './electrical.js';
import { outdoorsMm } from './pipe-route.js';

export interface WireRun {
  circuit: string;
  levelId: string;
  pts: Pt[];
  /** the devices it joins; a riser between floors belongs to the run on the floor it arrives on */
  from: string;
  to: string;
}
/** a square run passes through a rectangle */
export const runMeets = (pts: readonly Pt[], r: Rect): boolean =>
  pts.some((p, i) => {
    const q = pts[i - 1];
    return !!q && Math.max(p.x, q.x) > r.minX && Math.min(p.x, q.x) < r.maxX && Math.max(p.y, q.y) > r.minY && Math.min(p.y, q.y) < r.maxY;
  });
/** aside by this much to get past something, the least first, mm */
const ASIDE = [300, -300, 900, -900, 1800, -1800] as const;
const lengthOf = (pts: readonly Pt[]) => pts.reduce((n, p, i) => (i ? n + Math.abs(p.x - pts[i - 1]!.x) + Math.abs(p.y - pts[i - 1]!.y) : 0), 0);

/** kept free beside a post, and what a turn and a thing in the way weigh in the search, mm */
const BESIDE_POST_MM = 50;
const TURN_MM = 100;
const MEETS_MM = 5000;
/**
 * The cheapest square run between two points of a floor with any number of turns, corners only: for runs that one
 * step aside does not lead past everything. Outdoors and what is in the way weigh as they do for the simple runs.
 */
function searched(boxes: readonly Rect[], avoid: readonly Rect[], a: Pt, b: Pt): Pt[] | null {
  const lines = (of: (p: Pt) => number, lo: (r: Rect) => number, hi: (r: Rect) => number) =>
    [...new Set([of(a), of(b), ...avoid.flatMap((r) => [lo(r) - BESIDE_POST_MM, hi(r) + BESIDE_POST_MM])])].sort((p, q) => p - q);
  const xs = lines((p) => p.x, (r) => r.minX, (r) => r.maxX);
  const ys = lines((p) => p.y, (r) => r.minY, (r) => r.maxY);
  const W = xs.length;
  const N = W * ys.length;
  const at = (i: number): Pt => ({ x: xs[i % W]!, y: ys[Math.floor(i / W)]! });
  // two states a place: arrived along x (0) or along y (1)
  const cost = new Float64Array(N * 2).fill(Infinity);
  const prev = new Int32Array(N * 2).fill(-1);
  const done = new Uint8Array(N * 2);
  const [from, to] = [ys.indexOf(a.y) * W + xs.indexOf(a.x), ys.indexOf(b.y) * W + xs.indexOf(b.x)];
  const weigh = new Map<number, number>();
  const step = (i: number, j: number) => {
    const key = Math.min(i, j) * 2 + (Math.abs(i - j) === 1 ? 0 : 1);
    const known = weigh.get(key);
    if (known !== undefined) return known;
    const seg = [at(i), at(j)];
    const n = lengthOf(seg) + 10 * outdoorsMm(boxes, seg) + avoid.reduce((k, r) => k + (runMeets(seg, r) ? MEETS_MM : 0), 0);
    weigh.set(key, n);
    return n;
  };
  /** never more than what is still to go, so the first way that arrives is the cheapest */
  const left = (i: number) => Math.abs(xs[i % W]! - b.x) + Math.abs(ys[Math.floor(i / W)]! - b.y);
  const open = new Set<number>([from * 2, from * 2 + 1]);
  cost[from * 2] = cost[from * 2 + 1] = 0;
  while (open.size) {
    let s = -1;
    let least = Infinity;
    for (const q of open) {
      const n = cost[q]! + left(q >> 1);
      if (n < least) [s, least] = [q, n];
    }
    open.delete(s);
    done[s] = 1;
    const i = s >> 1;
    if (i === to) {
      const pts: Pt[] = [];
      for (let q = s; q >= 0; q = prev[q]!) pts.unshift(at(q >> 1));
      return pts.filter((p, k) => {
        const [u, v] = [pts[k - 1], pts[k + 1]];
        return !u || !v || !((u.x === p.x && p.x === v.x) || (u.y === p.y && p.y === v.y));
      });
    }
    const x = i % W;
    for (const [j, along] of [[x > 0 ? i - 1 : -1, 0], [x < W - 1 ? i + 1 : -1, 0], [i - W, 1], [i + W < N ? i + W : -1, 1]] as const) {
      if (j < 0 || done[j * 2 + along]) continue;
      const n = cost[s]! + step(i, j) + ((s & 1) !== along && i !== from ? TURN_MM : 0);
      if (n >= cost[j * 2 + along]!) continue;
      cost[j * 2 + along] = n;
      prev[j * 2 + along] = s;
      open.add(j * 2 + along);
    }
  }
  return null;
}

export function wiringRuns(d: Design, cs: readonly Circuit[] = circuits(d)): WireRun[] {
  const es = Object.values(d.entities);
  const panel = es.find((e): e is DeviceEntity => e.kind === 'device' && e.type === 'panel');
  const on = new Map(d.levels.map((l, i) => {
    const boxes = es.flatMap((e) => (e.kind === 'container' && e.levelId === l.id ? [containerRect(e)] : []));
    const above = d.levels[i + 1]?.id;
    // the ceiling is open over a stair that starts here, when a floor is above it
    const holes = above ? es.flatMap((e) => { const r = e.kind === 'outdoor' && e.type === 'stairsInterior' && e.levelId === l.id ? entityRect(d, e) : null; return r ? [r] : []; }) : [];
    return [l.id, { boxes, avoid: [...boxes.flatMap(cornerPosts), ...holes] }] as const;
  }));
  const out: WireRun[] = [];
  for (const c of cs) {
    if (c.name === 'Unassigned') continue;
    let at: DeviceEntity | undefined = panel ?? c.route[0];
    for (const next of c.route) {
      if (!at || next === at) continue;
      const [a, b] = [{ x: at.cx, y: at.cy }, { x: next.cx, y: next.cy }];
      const ways: Pt[][] = [
        [a, { x: b.x, y: a.y }, b],
        [a, { x: a.x, y: b.y }, b],
        ...ASIDE.flatMap((s) => [[a, { x: a.x, y: a.y + s }, { x: b.x, y: a.y + s }, b], [a, { x: a.x + s, y: a.y }, { x: a.x + s, y: b.y }, b]]),
      ];
      const { boxes, avoid } = on.get(next.levelId)!;
      let [best, least]: [Pt[], number] = [ways[0]!, Infinity];
      for (const w of ways) {
        // what is dearer by its length alone, or by what it meets, is not measured further
        let n = lengthOf(w);
        if (n >= least - 0.5) continue;
        for (const r of avoid) if (runMeets(w, r)) n += MEETS_MM;
        if (n >= least - 0.5) continue;
        n += 10 * outdoorsMm(boxes, w);
        if (n < least - 0.5) [best, least] = [w, n];
      }
      if (avoid.some((r) => runMeets(best, r)) || outdoorsMm(boxes, best) > 0) {
        const w = searched(boxes, avoid, a, b);
        const weight = w ? lengthOf(w) + 10 * outdoorsMm(boxes, w) + avoid.reduce((n, r) => n + (runMeets(w, r) ? MEETS_MM : 0), 0) : Infinity;
        if (w && weight < least - 0.5) best = w;
      }
      const pts = best.filter((p, i, all) => !i || p.x !== all[i - 1]!.x || p.y !== all[i - 1]!.y);
      // straight up to the same place of another floor: a run of one point
      out.push({ circuit: c.name, levelId: next.levelId, pts, from: at.id, to: next.id });
      at = next;
    }
  }
  return out;
}

export interface WireCrossing {
  /** circuits whose sketched run goes from one container into another */
  between: string[];
  /** the containers they go through */
  containers: string[];
  /** still through a corner post, with no way round found */
  posts: { circuit: string; containerId: string; at: Pt; /** the devices that sit on the post itself: no cable gets round it */ devices: string[] }[];
  /** still over the opening of a stair */
  stairs: { circuit: string; stairId: string }[];
}
/** What the sketched runs of one floor go through. */
export function wireCrossings(d: Design, levelId: string, runs: readonly WireRun[]): WireCrossing {
  const es = Object.values(d.entities);
  const boxes = es.flatMap((e) => (e.kind === 'container' && e.levelId === levelId ? [{ id: e.id, r: containerRect(e) }] : []));
  const storey = d.levels.findIndex((l) => l.id === levelId);
  const stairs = d.levels[storey + 1] ? es.flatMap((e) => { const r = e.kind === 'outdoor' && e.type === 'stairsInterior' && e.levelId === levelId ? entityRect(d, e) : null; return r ? [{ id: e.id, r }] : []; }) : [];
  const [between, containers] = [new Set<string>(), new Set<string>()];
  const posts = new Map<string, WireCrossing['posts'][number]>();
  const over = new Map<string, WireCrossing['stairs'][number]>();
  for (const w of runs) {
    if (w.levelId !== levelId) continue;
    const through = boxes.filter((b) => runMeets(w.pts, b.r));
    if (through.length > 1) {
      between.add(w.circuit);
      for (const b of through) containers.add(b.id);
    }
    for (const b of through) for (const p of cornerPosts(b.r)) if (runMeets(w.pts, p)) posts.set(`${w.circuit}|${b.id}|${p.minX}|${p.minY}`, { circuit: w.circuit, containerId: b.id, at: { x: (p.minX + p.maxX) / 2, y: (p.minY + p.maxY) / 2 }, devices: [...new Set([...(posts.get(`${w.circuit}|${b.id}|${p.minX}|${p.minY}`)?.devices ?? []), ...[w.from, w.to].filter((id) => { const e = d.entities[id]; return e?.kind === 'device' && e.levelId === levelId && e.cx >= p.minX && e.cx <= p.maxX && e.cy >= p.minY && e.cy <= p.maxY; })])] });
    for (const s of stairs) if (runMeets(w.pts, s.r)) over.set(`${w.circuit}|${s.id}`, { circuit: w.circuit, stairId: s.id });
  }
  return { between: [...between], containers: [...containers], posts: [...posts.values()], stairs: [...over.values()] };
}
