/**
 * Where a water pipe crosses a drain, and on which side of it there is room (directive 2026-12-27, section 8).
 * Both are taken as hung under the steel frame of their floor. A drain falls, so near its fixture it leaves no
 * room above it and further on it does: the water pipe passes over it where it fits, else under it.
 */
import type { Pt } from '@contain3r/geometry';
import { DRAIN_OD_MM, type PipeRun, type PlumbingPlan } from './plumbing.js';

/** outside size of a water pipe by its usual size: copper and PEX alike */
const WATER_OD_MM: Readonly<Record<string, number>> = { 0.5: 16, 0.75: 22, 1: 29 };
/** planning values of this program: insulation around a water pipe, and free space between it and a drain, mm */
export const WATER_INSULATION_MM = 13;
export const CROSSING_GAP_MM = 25;

export interface PipeCrossing {
  levelId: string;
  at: Pt;
  water: 'cold' | 'hot';
  /** the fixture at the far end of the drain */
  drain?: string;
  /** below the frame, mm */
  drainTopMm: number;
  drainBottomMm: number;
  passes: 'over' | 'under';
  /** bottom of the water pipe with its insulation below the frame, mm */
  waterBottomMm: number;
}

const segments = (r: PipeRun) => {
  let along = 0;
  return r.pts.slice(1).map((b, i) => {
    const a = r.pts[i]!;
    const s = { a, b, along };
    along += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    return s;
  });
};
const within = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b);

export function pipeCrossings(w: Pick<PlumbingPlan, 'runs'>): PipeCrossing[] {
  const out: PipeCrossing[] = [];
  for (const drain of w.runs) {
    if (drain.system !== 'drain' || !drain.belowMm) continue;
    const legs = segments(drain);
    const whole = legs.reduce((s, l) => s + Math.abs(l.b.x - l.a.x) + Math.abs(l.b.y - l.a.y), 0) || 1;
    const seen: { at: Pt; water: string }[] = [];
    for (const water of w.runs) {
      if (water.system === 'drain' || water.levelId !== drain.levelId) continue;
      for (const p of segments(water))
        for (const q of legs) {
          // runs are square: they cross where one goes along x and the other along y
          const flat = p.a.y === p.b.y;
          if (flat === (q.a.y === q.b.y)) continue;
          const at = flat ? { x: q.a.x, y: p.a.y } : { x: p.a.x, y: q.a.y };
          if (!within(at.x, p.a.x, p.b.x) || !within(at.y, p.a.y, p.b.y) || !within(at.x, q.a.x, q.b.x) || !within(at.y, q.a.y, q.b.y)) continue;
          // a corner belongs to two pieces of the same pipe
          if (seen.some((s) => s.water === water.system && Math.abs(s.at.x - at.x) + Math.abs(s.at.y - at.y) < 50)) continue;
          seen.push({ at, water: water.system });
          const share = (q.along + Math.abs(at.x - q.a.x) + Math.abs(at.y - q.a.y)) / whole;
          const bottom = drain.belowMm.from + (drain.belowMm.to - drain.belowMm.from) * share;
          const top = bottom - (DRAIN_OD_MM[drain.sizeIn] ?? 114);
          const pipe = (WATER_OD_MM[water.sizeIn] ?? 29) + 2 * WATER_INSULATION_MM;
          const over = top >= pipe + CROSSING_GAP_MM;
          out.push({
            levelId: drain.levelId,
            at,
            water: water.system,
            ...(drain.fixture ? { drain: drain.fixture } : {}),
            drainTopMm: Math.round(top),
            drainBottomMm: Math.round(bottom),
            passes: over ? 'over' : 'under',
            waterBottomMm: Math.round(over ? pipe : bottom + CROSSING_GAP_MM + pipe),
          });
        }
    }
  }
  return out;
}
