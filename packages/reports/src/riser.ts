/**
 * Plumbing riser diagrams: the schematic runs of the plumbing plan at an angle, floors above each
 * other. Nothing is added to the runs; what is not designed (vents, cleanouts, fall) is said.
 */
import { PLUMBING_NOTICE, type PlumbingPlan } from '@contain3r/engine';
import { levelElevationsMm, type Design } from '@contain3r/model/v4';
import { type Pt } from '@contain3r/geometry';
import { blankSheet, type Prim, type Sheet } from '@contain3r/render2d';
import { INK, line, text } from './sheetparts.js';

const COLOR = { cold: '#1d4ed8', hot: '#c2410c', drain: '#374151' } as const;
const NAME = { cold: 'Cold water', hot: 'Hot water', drain: 'Drain' } as const;
/** floors are drawn further apart than they are, so their pipes stay readable */
const SPREAD = 1.8;
/** supply rises to the fixture; a drain rises to its trap */
const STUB = { cold: 700, hot: 700, drain: 350 } as const;
/** the plumbing plan draws its three systems side by side by this much */
const SHIFT = { cold: -40, hot: 40, drain: 120 } as const;

const inch = (n: number) => {
  const w = Math.floor(n);
  const f = { 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' }[n - w];
  return `${[w || (f ? '' : 0), f].filter((x) => x !== '' && x !== undefined).join('-')} in`;
};
/** the segment a–b touches the box */
const crosses = (a: Pt, b: Pt, r: { x0: number; x1: number; y0: number; y1: number }) => {
  let [lo, hi] = [0, 1];
  for (const [p, d, min, max] of [[a.x, b.x - a.x, r.x0, r.x1], [a.y, b.y - a.y, r.y0, r.y1]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < min || p > max) return false;
      continue;
    }
    const [s, t] = [(min - p) / d, (max - p) / d].sort((x, y) => x - y) as [number, number];
    lo = Math.max(lo, s);
    hi = Math.min(hi, t);
  }
  return lo <= hi;
};

export function riserSheet(d: Design, w: PlumbingPlan, what: 'supply' | 'drain', date: string, number: string): Sheet {
  const systems = what === 'supply' ? (['cold', 'hot'] as const) : (['drain'] as const);
  const s = blankSheet(d, { title: what === 'supply' ? 'Water riser diagram' : 'Drain riser diagram', scale: 'Not to scale', number, date, ratio: 1, notice: PLUMBING_NOTICE });
  const z = new Map(d.levels.map((l, i) => [l.id, (levelElevationsMm(d)[i] ?? 0) * SPREAD]));
  const iso = (p: Pt, h: number): Pt => ({ x: (p.x - p.y) * 0.866, y: (p.x + p.y) * 0.5 - h });
  const lead = (f: PlumbingPlan['fixtures'][number]) => (what === 'drain' ? 'drain' : f.cold ? 'cold' : 'hot');
  const segs: { a: Pt; b: Pt; color: string; w: number; dash?: number[]; size?: string }[] = [];
  const tags: { at: Pt; s: string; vent: boolean }[] = [];
  const used = w.fixtures.filter((f) => (what === 'supply' ? f.cold || f.hot : f.drainIn > 0));
  for (const k of systems) {
    const dash = k === 'hot' ? { dash: [2, 1] } : {};
    for (const r of w.runs) {
      if (r.system !== k) continue;
      const pts = r.pts.map((p) => iso(p, z.get(r.levelId)!));
      // the size on the longest piece only
      const long = pts.slice(1).reduce((b, p, i) => (Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y) > Math.hypot(pts[b + 1]!.x - pts[b]!.x, pts[b + 1]!.y - pts[b]!.y) ? i : b), 0);
      pts.slice(1).forEach((p, i) => segs.push({ a: pts[i]!, b: p, color: COLOR[k], w: k === 'drain' ? 0.55 : 0.4, ...dash, ...(i === long ? { size: inch(r.sizeIn) } : {}) }));
    }
    for (const f of used) {
      if (k === 'drain' ? !f.drainIn : !f[k]) continue;
      const p = { x: f.at.x + SHIFT[k], y: f.at.y + SHIFT[k] };
      segs.push({ a: iso(p, z.get(f.levelId)!), b: iso(p, z.get(f.levelId)! + STUB[k]), color: COLOR[k], w: 0.4, ...dash });
    }
    // between floors
    const floors = [...new Set(w.runs.filter((r) => r.system === k).map((r) => r.levelId))].sort((a, b) => z.get(a)! - z.get(b)!);
    if (w.stack && floors.length > 1) {
      const p = { x: w.stack.x + SHIFT[k], y: w.stack.y + SHIFT[k] };
      segs.push({ a: iso(p, z.get(floors[0]!)!), b: iso(p, z.get(floors.at(-1)!)!), color: COLOR[k], w: k === 'drain' ? 0.7 : 0.5, ...dash });
    }
  }
  for (const f of used) tags.push({ at: iso({ x: f.at.x + SHIFT[lead(f)], y: f.at.y + SHIFT[lead(f)] }, z.get(f.levelId)! + (what === 'supply' ? STUB.cold : STUB.drain)), s: `${f.mark} ${f.label}`, vent: what === 'drain' && f.type !== 'dishwasher' });
  const base = w.fixtures[0]?.levelId;
  const by = SHIFT[what === 'drain' ? 'drain' : 'cold'];
  const entry = w.service && base ? iso({ x: w.service.x + by, y: w.service.y + by }, z.get(base)!) : null;
  const all = [...segs.flatMap((g) => [g.a, g.b]), ...tags.map((t) => t.at), ...(entry ? [entry] : [])];
  if (!all.length) return s;
  const box = { x0: Math.min(...all.map((p) => p.x)), x1: Math.max(...all.map((p) => p.x)), y0: Math.min(...all.map((p) => p.y)), y1: Math.max(...all.map((p) => p.y)) };
  const { area } = s;
  const [W, H] = [area.maxX - area.minX - 90, area.maxY - area.minY - 44];
  const k = Math.min(W / Math.max(1, box.x1 - box.x0), H / Math.max(1, box.y1 - box.y0));
  const ox = (area.minX + area.maxX) / 2 - ((box.x0 + box.x1) / 2) * k;
  const oy = (area.minY + area.maxY) / 2 - ((box.y0 + box.y1) / 2) * k;
  const P = (p: Pt): Pt => ({ x: ox + p.x * k, y: oy + p.y * k });
  const out: Prim[] = [];
  const drawn = segs.map((g) => [P(g.a), P(g.b)] as const);
  const taken: { x0: number; x1: number; y0: number; y1: number }[] = [];
  /** puts words where none stand yet, trying outwards; joined by a thin line when moved */
  const label = (p: Pt, words: string, size: number, color?: string, bold = false) => {
    const wide = words.length * size * 0.56;
    for (const [dx, dy] of [[1.5, -1], [1.5, 3], [-wide - 1.5, -1], [-wide - 1.5, 3], [1.5, -5], [1.5, 7], [-wide - 1.5, -5], [-wide - 1.5, 7], [6, -9], [-wide - 6, -9], [6, 11], [-wide - 6, 11], [10, -14], [-wide - 10, -14], [10, 16], [-wide - 10, 16]] as const) {
      const r = { x0: p.x + dx, x1: p.x + dx + wide, y0: p.y + dy - size, y1: p.y + dy + 0.4 };
      if (taken.some((t) => r.x0 < t.x1 && r.x1 > t.x0 && r.y0 < t.y1 && r.y1 > t.y0) || r.x0 < area.minX || r.x1 > area.maxX || drawn.some(([a, b]) => crosses(a, b, r))) continue;
      taken.push(r);
      if (Math.abs(dy) > 4) out.push(line(p.x, p.y, dx > 0 ? r.x0 : r.x1, p.y + dy - size / 3, 0.1, '#888'));
      out.push(text(r.x0, p.y + dy, words, size, 'start', bold, color));
      return;
    }
  };
  for (const g of segs) {
    const [a, b] = [P(g.a), P(g.b)];
    out.push(line(a.x, a.y, b.x, b.y, g.w, g.color, g.dash));
  }
  for (const t of tags) {
    const p = P(t.at);
    out.push({ t: 'poly', pts: Array.from({ length: 12 }, (_, i) => ({ x: p.x + Math.cos((i * Math.PI) / 6) * 0.8, y: p.y + Math.sin((i * Math.PI) / 6) * 0.8 })), closed: true, w: 0.2, stroke: INK, fill: '#fff' });
    label(p, t.vent ? `${t.s}: vent not designed` : t.s, 2, undefined, true);
  }
  if (entry) {
    const p = P(entry);
    out.push({ t: 'poly', pts: [{ x: p.x - 1.4, y: p.y - 1.4 }, { x: p.x + 1.4, y: p.y - 1.4 }, { x: p.x + 1.4, y: p.y + 1.4 }, { x: p.x - 1.4, y: p.y + 1.4 }], closed: true, w: 0.3, stroke: INK, fill: COLOR[what === 'supply' ? 'cold' : 'drain'] });
    label(p, what === 'supply' ? 'Water in (place to be confirmed)' : 'To sewer or septic (place and depth to be confirmed)', 2.2, COLOR[what === 'supply' ? 'cold' : 'drain'], true);
  }
  for (const g of segs) if (g.size) {
    const [a, b] = [P(g.a), P(g.b)];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 8) label({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, g.size, 1.6, g.color);
  }
  const y = area.maxY - 1;
  systems.forEach((q, i) => out.push(line(area.minX + i * 40, y, area.minX + 12 + i * 40, y, 0.5, COLOR[q], q === 'hot' ? [2, 1] : undefined), text(area.minX + 14 + i * 40, y + 0.8, NAME[q], 2, 'start')));
  out.push(text(area.maxX, y + 0.8, 'Pipe sizes are the usual ones; the plumber decides them.', 2, 'end'));
  s.prims.push(...out);
  return s;
}
