/**
 * What the pipe runs do not say by themselves (cost directive, section 41): how long hot water takes, and how the traps
 * could share vents. Worked out from the schematic runs; PLANNING only: a licensed plumber designs both.
 */
import { containerDims, type Design } from '@contain3r/model/v4';
import { containersOnLevel, type Pt } from '@contain3r/geometry';
import type { PlumbingFixture, PlumbingPlan } from './plumbing.js';

/** inside diameter of PEX tube (CTS, SDR 9) by its usual size, inches */
const PEX_ID: Readonly<Record<string, number>> = { 0.5: 0.475, 0.75: 0.671 };
/** US gallons in one foot of it: π/4 × d² × 12 in ÷ 231 in³ */
export const galPerFt = (sizeIn: number): number => ((Math.PI / 4) * (PEX_ID[sizeIn] ?? sizeIn) ** 2 * 12) / 231;
/** the most a new faucet and shower head may give by federal law (10 CFR 430.32), gallons a minute: with less it takes longer */
export const FLOW_GPM = { faucet: 2.2, shower: 2.5 } as const;
/** EPA WaterSense homes: no more than this stands in the pipe between the heater and any fixture, gallons */
export const WAIT_GAL = 0.5;
const RISER_MM = 2896;

export interface HotWait { fixture: PlumbingFixture; lengthMm: number; gallons: number; /** at the largest flow allowed: it does not come sooner */ seconds: number }
const FAUCET = /^(sink|vanity)/;
const SHOWER = /shower/i;
/** From the heater to each basin, sink and shower along the hot runs; empty without a heater. */
export function hotWaits(w: PlumbingPlan): HotWait[] {
  const heater = w.fixtures.find((f) => f.type === 'waterHeater' || f.type === 'tanklessHeater');
  if (!heater) return [];
  type Way = { mm: number; gal: number };
  const MM_FT = 304.8;
  const near = (p: Pt, a: Pt, b: Pt) => p.x >= Math.min(a.x, b.x) - 1 && p.x <= Math.max(a.x, b.x) + 1 && p.y >= Math.min(a.y, b.y) - 1 && p.y <= Math.max(a.y, b.y) + 1;
  const out: HotWait[] = [];
  /** where the stack of the heater's floor is reached, from the heater */
  let toStack: Way = { mm: 0, gal: 0 };
  const levels = [...new Set(w.fixtures.map((f) => f.levelId))].sort((a, b) => Number(b === heater.levelId) - Number(a === heater.levelId));
  for (const level of levels) {
    const segs: { a: Pt; b: Pt; at: Way; sizeIn: number }[] = [];
    const along = (p: Pt): Way | null => {
      const s = segs.find((q) => near(p, q.a, q.b));
      if (!s) return null;
      const mm = Math.abs(p.x - s.a.x) + Math.abs(p.y - s.a.y);
      return { mm: s.at.mm + mm, gal: s.at.gal + (mm / MM_FT) * galPerFt(s.sizeIn) };
    };
    const start: Way = level === heater.levelId ? { mm: 0, gal: 0 } : { mm: toStack.mm + RISER_MM, gal: toStack.gal + (RISER_MM / MM_FT) * galPerFt(0.75) };
    for (const r of w.runs) {
      if (r.system !== 'hot' || r.levelId !== level) continue;
      let at = along(r.pts[0]!) ?? start;
      for (let i = 1; i < r.pts.length; i++) {
        const [a, b] = [r.pts[i - 1]!, r.pts[i]!];
        segs.push({ a, b, at, sizeIn: r.sizeIn });
        const mm = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
        at = { mm: at.mm + mm, gal: at.gal + (mm / MM_FT) * galPerFt(r.sizeIn) };
      }
    }
    if (level === heater.levelId && w.stack) {
      // no run is drawn to the stack for its own sake: the nearest pipe, and square from there
      const ways = segs.flatMap((s) => { const q = { x: Math.max(Math.min(s.a.x, s.b.x), Math.min(Math.max(s.a.x, s.b.x), w.stack!.x)), y: Math.max(Math.min(s.a.y, s.b.y), Math.min(Math.max(s.a.y, s.b.y), w.stack!.y)) }; const more = Math.abs(q.x - w.stack!.x) + Math.abs(q.y - w.stack!.y); const to = along(q)!; return [{ mm: to.mm + more, gal: to.gal + (more / MM_FT) * galPerFt(0.75), more }]; });
      const straight = Math.abs(heater.at.x - w.stack.x) + Math.abs(heater.at.y - w.stack.y);
      toStack = ways.sort((a, b) => a.more - b.more || a.mm - b.mm)[0] ?? { mm: straight, gal: (straight / MM_FT) * galPerFt(0.75) };
    }
    for (const f of w.fixtures) {
      if (f.levelId !== level || !f.hot || f === heater || !(FAUCET.test(f.type) || SHOWER.test(f.type))) continue;
      // hot pipes are drawn 40 mm beside the fixture, on a side that turns with the home
      const way = [[40, 40], [-40, 40], [-40, -40], [40, -40]].map(([x, y]) => along({ x: Math.round(f.at.x + x!), y: Math.round(f.at.y + y!) })).find((q) => q);
      if (!way) continue;
      out.push({ fixture: f, lengthMm: way.mm, gallons: way.gal, seconds: (way.gal / (SHOWER.test(f.type) ? FLOW_GPM.shower : FLOW_GPM.faucet)) * 60 });
    }
  }
  return out.sort((a, b) => b.gallons - a.gallons || (a.fixture.mark < b.fixture.mark ? -1 : 1));
}

/** farthest a trap of this size stands from its vent in the International Plumbing Code, ft; the Uniform Plumbing Code allows much less */
export const TRAP_ARM_FT: Readonly<Record<string, number>> = { 1.25: 5, 1.5: 6, 2: 8, 3: 12 };
export interface VentGroup { mark: string; levelId: string; at: Pt; fixtures: PlumbingFixture[]; /** up to above the roof, mm */ riseMm: number }
/**
 * Traps near enough to each other that one vent could serve them, each at most its usual distance from the place of the
 * vent. Every group is one pipe up, and one hole in a roof unless they are joined below it.
 */
export function ventGroups(d: Design, w: PlumbingPlan): VentGroup[] {
  const sink = (f: PlumbingFixture) => w.fixtures.some((q) => q.levelId === f.levelId && /^sink(?!Laundry|Utility)/.test(q.type));
  const left = w.fixtures.filter((f) => f.drainIn > 0 && !(f.type === 'dishwasher' && sink(f)));
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const high = d.levels.map((l) => Math.max(0, ...containersOnLevel(d, l.id).map((c) => containerDims(c).heightMm)));
  const reach = (f: PlumbingFixture) => (TRAP_ARM_FT[f.drainIn] ?? 5) * 304.8;
  const far = (a: Pt, b: Pt) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const out: VentGroup[] = [];
  while (left.length) {
    // the place that serves most of what is left; ties by mark, so that the same home gives the same answer
    const best = left.map((c) => ({ c, take: left.filter((f) => f.levelId === c.levelId && far(f.at, c.at) <= reach(f)) })).sort((a, b) => b.take.length - a.take.length || a.c.mark.localeCompare(b.c.mark, 'en', { numeric: true }))[0]!;
    for (const f of best.take) left.splice(left.indexOf(f), 1);
    const i = level.get(best.c.levelId) ?? 0;
    out.push({ mark: '', levelId: best.c.levelId, at: best.c.at, fixtures: best.take, riseMm: high.slice(i).reduce((t, h) => t + h, 0) + 152 });
  }
  return out.sort((a, b) => (level.get(a.levelId) ?? 0) - (level.get(b.levelId) ?? 0) || a.at.y - b.at.y || a.at.x - b.at.x).map((g, i) => ({ ...g, mark: `VT${i + 1}` }));
}
