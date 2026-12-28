/**
 * Roof plan: every roof open to the sky, which way it drains, gutters, and the courtyards between
 * them. Without a roofing design it shows the containers' own roofs and says that nothing about
 * their drainage is designed: no slope is assumed.
 */
import { downspoutPlaces, drainageArrows, roofingSurvey, type RoofPlan } from '@contain3r/engine';
import { ROOF_CONFIG_LABELS, ROOF_OPENING_LABELS, ROOF_SYSTEM_LABELS, formatArea, type Design } from '@contain3r/model/v4';
import { roofSurvey, unionRect, type Pt, type Rect } from '@contain3r/geometry';
import { blankSheet, dimensionString, type Prim, type Sheet } from '@contain3r/render2d';
import type { Column, Section } from './doc.js';
import { INK, STEEL, line, pickScale, text } from './sheetparts.js';

const WATER = '#1d4ed8';
const OPEN = '#b91c1c';
const DIR = { minX: { x: -1, y: 0 }, maxX: { x: 1, y: 0 }, minY: { x: 0, y: -1 }, maxY: { x: 0, y: 1 } } as const;
const COMPASS = { minX: 'west', maxX: 'east', minY: 'north', maxY: 'south' } as const;
export const ROOF_NOTICE = 'Preliminary roof plan. Slopes, structure, fastening against wind, flashing and drain sizes are designed by the roofer and the engineer.';

const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text'): Column => ({ key, label, kind, width });

export function roofSheet(d: Design, marks: ReadonlyMap<string, string>, yards: readonly { rects: readonly Rect[]; mark: string }[], date: string, number: string): Sheet {
  const { parts } = roofSurvey(d);
  const all = unionRect([...parts.map((p) => p.bounds), ...yards.flatMap((y) => y.rects)]) ?? { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  const t = { title: 'Roof plan', number, date, notice: ROOF_NOTICE };
  const { area } = blankSheet(d, { ...t, scale: '', ratio: 1 });
  const room = { w: area.maxX - area.minX - 44, h: area.maxY - area.minY - 44 };
  const scale = pickScale(d, all.maxX - all.minX, all.maxY - all.minY, room.w, room.h);
  const s = blankSheet(d, { ...t, scale: scale.label, ratio: scale.ratio });
  const [w, h] = [(all.maxX - all.minX) / scale.ratio, (all.maxY - all.minY) / scale.ratio];
  const ox = (area.minX + area.maxX - w) / 2 + 8;
  const oy = (area.minY + area.maxY - h) / 2 + 4;
  const P = (x: number, y: number): Pt => ({ x: ox + (x - all.minX) / scale.ratio, y: oy + (y - all.minY) / scale.ratio });
  const put = (...p: Prim[]) => s.prims.push(...p);
  const area4 = (r: Rect, fill: string | undefined, dash?: number[]): Prim => {
    const [a, b] = [P(r.minX, r.minY), P(r.maxX, r.maxY)];
    return { t: 'poly', pts: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], closed: true, w: 0.25, stroke: INK, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) };
  };
  const survey = roofingSurvey(d);
  const planOf = new Map<string, RoofPlan>(survey?.plans.map((p) => [p.part.containerId, p]) ?? []);
  for (const y of yards) for (const r of y.rects) put(area4(r, '#ffffff', [1.5, 1]));
  // lower roofs first: a higher one is drawn over their edge
  for (const p of [...parts].sort((a, b) => a.topMm - b.topMm)) {
    put(area4(p.bounds, p.levelIndex ? '#f3f4f6' : STEEL, p.rectangular ? undefined : [2, 1]));
    const m = P((p.bounds.minX + p.bounds.maxX) / 2, (p.bounds.minY + p.bounds.maxY) / 2);
    const pl = planOf.get(p.containerId);
    const small = pl ? (pl.pitchIn12 === undefined ? 'slope missing' : pl.pitchIn12 ? `${pl.pitchIn12} in 12` : 'flat') : 'factory roof';
    const alongX = p.bounds.maxX - p.bounds.minX >= p.bounds.maxY - p.bounds.minY;
    const at = alongX ? { x: m.x - w * 0.08, y: m.y } : { x: m.x, y: m.y - h * 0.08 };
    put(text(at.x, at.y - 0.3, marks.get(p.containerId) ?? '', 2.6, 'middle', true), text(at.x, at.y + 2.5, small, 1.6));
    if (survey && pl)
      for (const e of p.edges) {
        if (!pl.eaveSides.includes(e.side) || (e.against !== 'outside' && e.against !== 'courtyard')) continue;
        const flat = e.side === 'minY' || e.side === 'maxY';
        const [a, b] = flat ? [P(e.from, e.at), P(e.to, e.at)] : [P(e.at, e.from), P(e.at, e.to)];
        put(line(a.x, a.y, b.x, b.y, 0.9, d.roofing?.gutters?.enabled ? WATER : '#93c5fd', d.roofing?.gutters?.enabled ? undefined : [2, 1]));
      }
  }
  for (const a of drainageArrows(d)) {
    const c = P(a.x, a.y);
    const v = DIR[a.side];
    const color = a.bad ? OPEN : WATER;
    const tip = { x: c.x + v.x * 5, y: c.y + v.y * 5 };
    put(line(c.x, c.y, tip.x, tip.y, 0.35, color), { t: 'poly', pts: [tip, { x: tip.x - v.x * 1.6 - v.y * 0.8, y: tip.y - v.y * 1.6 - v.x * 0.8 }, { x: tip.x - v.x * 1.6 + v.y * 0.8, y: tip.y - v.y * 1.6 + v.x * 0.8 }], closed: true, w: 0.1, stroke: color, fill: color });
  }
  for (const y of yards) {
    const r = [...y.rects].sort((a, b) => (b.maxX - b.minX) * (b.maxY - b.minY) - (a.maxX - a.minX) * (a.maxY - a.minY))[0]!;
    const m = P((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2);
    const covered = !!d.roofing?.courtyards?.covered;
    put(text(m.x, m.y - 1, y.mark, 2.6, 'middle', true), text(m.x, m.y + 1.8, covered ? 'covered by a roof' : 'open to the sky', 1.7), ...(covered ? [] : [text(m.x, m.y + 4.2, 'needs a drain', 1.7, 'middle', false, OPEN)]));
  }
  const spouts = downspoutPlaces(d);
  for (const q of spouts) {
    const c = P(q.x, q.y);
    const v = DIR[q.side];
    const m = { x: c.x + v.x * 1.4, y: c.y + v.y * 1.4 };
    put({ t: 'poly', pts: [{ x: m.x - 1.1, y: m.y - 1.1 }, { x: m.x + 1.1, y: m.y - 1.1 }, { x: m.x + 1.1, y: m.y + 1.1 }, { x: m.x - 1.1, y: m.y + 1.1 }], closed: true, w: 0.35, stroke: q.over ? OPEN : WATER, fill: '#ffffff' });
  }
  // overall sizes, above and to the left
  const seams = (vs: number[]) => new Set(vs.map(Math.round)).size - 1;
  dimensionString(s.prims, [all.minX, all.maxX], (v) => P(v, 0).x, oy - 6, 'x', d.units, { boxes: seams(parts.flatMap((p) => [p.bounds.minX, p.bounds.maxX])) });
  dimensionString(s.prims, [all.minY, all.maxY], (v) => P(0, v).y, ox - 6, 'y', d.units, { boxes: seams(parts.flatMap((p) => [p.bounds.minY, p.bounds.maxY])) });
  // north, as on the plans
  const n = { x: area.minX + 5, y: area.minY + 14 };
  put({ t: 'poly', pts: [{ x: n.x, y: n.y - 7 }, { x: n.x + 2, y: n.y }, { x: n.x, y: n.y - 1.4 }, { x: n.x - 2, y: n.y }], closed: true, w: 0.1, stroke: INK, fill: INK }, text(n.x, n.y - 8, 'N', 3, 'middle', true));
  const y = area.maxY - 1;
  if (survey) put(line(area.minX, y, area.minX + 10, y, 0.9, WATER), text(area.minX + 12, y + 0.8, 'gutter', 2, 'start'), line(area.minX + 34, y, area.minX + 44, y, 0.9, '#93c5fd', [2, 1]), text(area.minX + 46, y + 0.8, 'eave without a gutter', 2, 'start'), line(area.minX + 88, y, area.minX + 96, y, 0.35, WATER), text(area.minX + 98, y + 0.8, 'drains this way', 2, 'start'), line(area.minX + 128, y, area.minX + 136, y, 0.35, OPEN), text(area.minX + 138, y + 0.8, 'drains to a courtyard, a wall or a valley', 2, 'start'));
  if (spouts.length) put({ t: 'poly', pts: [{ x: area.minX, y: y - 6.1 }, { x: area.minX + 2.2, y: y - 6.1 }, { x: area.minX + 2.2, y: y - 3.9 }, { x: area.minX, y: y - 3.9 }], closed: true, w: 0.35, stroke: WATER, fill: '#ffffff' }, text(area.minX + 12, y - 4.2, 'downspout, place for planning', 2, 'start'));
  if (!survey) put(text(area.minX, y + 0.8, 'No roofing design is entered: the drainage of these roofs is not known.', 2.2, 'start', true, OPEN));
  return s;
}

/** The roof schedule beside the plan, and what about the roof is open. */
export function roofSection(d: Design, marks: ReadonlyMap<string, string>, len: (mm: number) => string, heading: string): Section {
  const { parts, planMm2, courtyards } = roofSurvey(d);
  const survey = roofingSurvey(d);
  const rf = d.roofing;
  const planOf = new Map<string, RoofPlan>(survey?.plans.map((p) => [p.part.containerId, p]) ?? []);
  const open = courtyards.filter((c) => c.areaMm2 - c.coveredAboveMm2 > 1);
  const openings = Object.values(rf?.openings ?? {});
  const spouts = downspoutPlaces(d);
  const longest = Math.max(0, ...spouts.map((q) => q.servesMm));
  const limit = (rf?.gutters?.maxRunPerDownspoutFt ?? 0) * 304.8;
  const over = spouts.filter((q) => q.over).length;
  return {
    heading,
    pageBreak: true,
    paragraphs: [
      ROOF_NOTICE,
      rf ? `System: ${ROOF_SYSTEM_LABELS[rf.system]}.` : 'No roofing design is entered. The drawing shows the containers’ own steel roofs. They are nearly flat, and water that stands on them or in the seams between them rusts them: choose a roof, its slope and where it drains (Quantities → Roofing).',
      `Roof area seen from above: ${formatArea(planMm2, d.units)}.${open.length ? ` ${open.length === 1 ? 'The courtyard is' : `${open.length} courtyards are`} ${rf?.courtyards?.covered ? 'covered by a roof and counted apart' : 'open to the sky and not in it'}.` : ''}`,
      ...(open.length && !rf?.courtyards?.covered ? [`Open: how rain leaves ${open.length === 1 ? 'the courtyard' : 'each courtyard'}. It is enclosed on all sides, so it needs a drain and an overflow with a way out under or between the containers.${rf?.drainage?.drains ? ` ${rf.drainage.drains} drain${rf.drainage.drains === 1 ? ' is' : 's are'} entered by number; where they stand is not known.` : ''}`] : []),
      ...(spouts.length ? [`${spouts.length} downspout${spouts.length === 1 ? '' : 's'}, by the longest gutter run entered for one; marked at places clear of doors and windows. The roofer sets them, and where the water goes on the ground is part of the site drainage.${longest > limit + 1 ? ` Moved aside, one of them serves ${len(longest)}, more than the ${len(limit)} entered: add one there.` : ''}${over ? ` ${over} of them ${over === 1 ? 'has' : 'have'} no place clear of a door or window.` : ''}`] : rf?.gutters?.enabled && !rf.gutters.maxRunPerDownspoutFt ? ['Downspouts are not placed: the longest gutter run one of them serves is not entered (Quantities → Roofing).'] : []),
      ...(openings.length ? [`Roof openings, entered by number and not placed on the drawing: ${openings.map((o) => `${o.count} × ${o.label ?? ROOF_OPENING_LABELS[o.kind]} in ${marks.get(o.containerId) ?? 'a container'}`).join(', ')}.`] : []),
    ],
    table: {
      columns: [col('c', 'Container', 10), col('a', 'Area from above', 16), col('h', 'Top of steel above the lowest floor', 24), col('t', 'Shape', 24), col('p', 'Slope', 14), col('w', 'Drains to', 20)],
      rows: parts.map((p) => {
        const pl = planOf.get(p.containerId);
        return [marks.get(p.containerId) ?? '', formatArea(p.planMm2, d.units), len(p.topMm), pl ? ROOF_CONFIG_LABELS[pl.config] : 'Factory roof', pl ? (pl.pitchIn12 === undefined ? 'Missing' : `${pl.pitchIn12} in 12`) : 'Not known', pl ? pl.eaveSides.map((x) => COMPASS[x]).join(' and ') || 'As designed' : 'Not designed'];
      }),
    },
  };
}
