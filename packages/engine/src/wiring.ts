/**
 * Where the cable of each circuit could run (directive 2026-12-27 part 2, sections 9.4 and 26): from the panel to
 * the nearest device and on to the next, square to the walls, over the ceiling. A sketch for planning, from which
 * lengths and crossings are read: the electrician chooses the real route.
 */
import type { Design, DeviceEntity } from '@contain3r/model/v4';
import { containerRect, entityRect, type Pt, type Rect } from '@contain3r/geometry';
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
/** a corner post with its weld is about 7 in each way, mm */
export const CORNER_POST_MM = 178;
export const cornerPosts = (r: Rect): Rect[] => [r.minX, r.maxX - CORNER_POST_MM].flatMap((x) => [r.minY, r.maxY - CORNER_POST_MM].map((y) => ({ minX: x, maxX: x + CORNER_POST_MM, minY: y, maxY: y + CORNER_POST_MM })));

/** a square run passes through a rectangle */
export const runMeets = (pts: readonly Pt[], r: Rect): boolean =>
  pts.some((p, i) => {
    const q = pts[i - 1];
    return !!q && Math.max(p.x, q.x) > r.minX && Math.min(p.x, q.x) < r.maxX && Math.max(p.y, q.y) > r.minY && Math.min(p.y, q.y) < r.maxY;
  });
/** aside by this much to get past something, the least first, mm */
const ASIDE = [300, -300, 900, -900, 1800, -1800] as const;
const lengthOf = (pts: readonly Pt[]) => pts.reduce((n, p, i) => (i ? n + Math.abs(p.x - pts[i - 1]!.x) + Math.abs(p.y - pts[i - 1]!.y) : 0), 0);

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
      let [best, least] = [ways[0]!, Infinity];
      for (const w of ways) {
        // what is dearer by its length alone, or by what it meets, is not measured further
        let n = lengthOf(w);
        if (n >= least - 0.5) continue;
        for (const r of avoid) if (runMeets(w, r)) n += 5000;
        if (n >= least - 0.5) continue;
        n += 10 * outdoorsMm(boxes, w);
        if (n < least - 0.5) [best, least] = [w, n];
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
  posts: { circuit: string; containerId: string; at: Pt }[];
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
    for (const b of through) for (const p of cornerPosts(b.r)) if (runMeets(w.pts, p)) posts.set(`${w.circuit}|${b.id}|${p.minX}|${p.minY}`, { circuit: w.circuit, containerId: b.id, at: { x: (p.minX + p.maxX) / 2, y: (p.minY + p.maxY) / 2 } });
    for (const s of stairs) if (runMeets(w.pts, s.r)) over.set(`${w.circuit}|${s.id}`, { circuit: w.circuit, stairId: s.id });
  }
  return { between: [...between], containers: [...containers], posts: [...posts.values()], stairs: [...over.values()] };
}
