/**
 * Water, drains, air and cables as construction layers (cost directive, section 68): the same sketched runs the sheets of
 * the trades draw. Drains lie as deep as their slope takes them. For the rest the design says the way in plan only: their
 * height here is a symbol (water at the floor, air under the ceiling, cables over it), and so is their thickness.
 */
import { circuits } from './electrical.js';
import { AIR_LABELS, hvacPlan } from './hvac.js';
import { plumbingPlan, type PipeSystem } from './plumbing.js';
import { wiringRuns } from './wiring.js';
import type { LayerBox, LayerPart } from './layers.js';
import type { Design } from '@contain3r/model/v4';
import type { Pt } from '@contain3r/geometry';

const IN = 25.4;
const PIPES: Readonly<Record<PipeSystem, string>> = { cold: 'Cold water', hot: 'Hot water', drain: 'Drain' };
/** a run as boxes; `z`: heights of its bottom at both ends, falling evenly between them */
function along(pts: readonly Pt[], wide: number, z: readonly [number, number]): LayerBox[] {
  const long = (i: number) => Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  const all = pts.slice(1).reduce((s, _, i) => s + long(i + 1), 0);
  let done = 0;
  return pts.slice(1).flatMap((q, i): LayerBox[] => {
    const p = pts[i]!;
    const mm = long(i + 1);
    if (mm < 1) return [];
    const at = (t: number) => z[0] + ((z[1] - z[0]) * t) / all;
    const [a, b] = [at(done), at(done + mm)];
    done += mm;
    // a sloped piece in steps, so that it is drawn where it is
    const steps = Math.max(1, Math.ceil(Math.abs(b - a) / 25));
    return Array.from({ length: steps }, (_, k) => {
      const [f, g] = [k / steps, (k + 1) / steps];
      const m = (f + g) / 2;
      const low = a + (b - a) * m;
      return { cx: p.x + (q.x - p.x) * m, cy: p.y + (q.y - p.y) * m, hx: (mm * (g - f)) / 2 + wide / 2, hy: wide / 2, rot: Math.atan2(q.y - p.y, q.x - p.x), z0: low, z1: low + wide };
    });
  });
}
/** `floor`, `ceiling`: of a storey, above the lowest one; `frame`: the underside of its floor */
export function serviceLayers(d: Design, height: (levelId: string) => { frame: number; floor: number; ceiling: number }): Omit<LayerPart, 'recordIds'>[] {
  const out: Omit<LayerPart, 'recordIds'>[] = [];
  const water = plumbingPlan(d);
  const named = new Map(water.fixtures.map((f) => [f.mark, f]));
  for (const system of ['cold', 'hot', 'drain'] as const) for (const l of d.levels) {
    water.runs.filter((r) => r.system === system && r.levelId === l.id && r.pts.length > 1).forEach((r, i) => {
      const h = height(l.id);
      const wide = Math.max(20, r.sizeIn * IN);
      const f = r.fixture ? named.get(r.fixture) : undefined;
      const z: [number, number] = system === 'drain' ? (r.belowMm ? [h.frame - r.belowMm.from, h.frame - r.belowMm.to] : [h.frame - wide, h.frame - wide]) : [h.floor + (system === 'hot' ? 60 : 20), h.floor + (system === 'hot' ? 60 : 20)];
      out.push({
        id: `${system}:${l.id}:${i}`, layer: system === 'drain' ? 'drains' : 'water', label: `${PIPES[system]}, ${r.sizeIn} in${f ? `: ${f.label}` : r.main ? ': main drain' : ''}`,
        details: [system === 'drain' ? (r.belowMm ? 'At the usual slope, hung right under the floor frame. A licensed plumber designs it.' : 'Its depth is not known.') : 'The way in plan as sketched. Its height here is a symbol.'],
        levelId: l.id, entityIds: f ? [f.id] : [], boxes: along(r.pts, wide, z),
      });
    });
  }
  const air = hvacPlan(d);
  for (const l of d.levels) air.runs.filter((r) => r.levelId === l.id && r.pts.length > 1).forEach((r, i) => {
    const wide = ['supply', 'return', 'exhaust', 'intake'].includes(r.system) ? 150 : 50;
    const low = height(l.id).ceiling - wide - (r.system === 'condensate' ? 60 : 0);
    out.push({ id: `air:${l.id}:${i}`, layer: 'air', label: AIR_LABELS[r.system], details: ['The way in plan as sketched. Its size and height are not designed: what is shown is a symbol.'], levelId: l.id, entityIds: [], boxes: along(r.pts, wide, [low, low]) });
  });
  const cs = circuits(d);
  const wires = wiringRuns(d, cs);
  for (const l of d.levels) for (const c of cs) {
    const mine = wires.filter((r) => r.levelId === l.id && r.circuit === c.name && r.pts.length > 1);
    const top = height(l.id).ceiling;
    if (mine.length) out.push({ id: `cable:${l.id}:${c.name}`, layer: 'cables', label: `Cables: ${c.name}`, details: ['Over the ceiling from the panel to the nearest device and on, as sketched. An electrician designs the circuits.'], levelId: l.id, entityIds: c.devices.filter((e) => e.levelId === l.id).map((e) => e.id), boxes: mine.flatMap((r) => along(r.pts, 20, [top, top])) });
  }
  return out;
}
