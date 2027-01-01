/**
 * The shape of the building in figures (cost directive, section 50), and what the area of a roof covering is made of
 * (section 34). Measured at the outside of the containers. A compact shape is one matter among others: no score is made.
 */
import { designSnapshot } from '@contain3r/engine';
import { containerRect } from '@contain3r/geometry';
import { containerDims, formatArea, formatLength, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { roofQuantities, type PlanCost } from './costs.js';
import type { Cell, Section } from './doc.js';

export interface BuildingShape {
  /** outside walls that look outwards, and into a courtyard, mm, on all levels */
  outerMm: number;
  courtyardMm: number;
  /** those of a square on each level with the same floor */
  squareMm: number;
  wallMm2: number;
  roofMm2: number;
  footprintMm2: number;
  /** share of wall length above the square's; 0.58 is 58 % */
  more: number;
}
const SF = 92903.04;

export function buildingShape(d: Design): BuildingShape | null {
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  if (!boxes.length) return null;
  const yards = designSnapshot(d).courtyards;
  const out = { outerMm: 0, courtyardMm: 0, squareMm: 0, wallMm2: 0, roofMm2: 0, footprintMm2: 0 };
  d.levels.forEach((level, k) => {
    const mine = boxes.filter((b) => b.levelId === level.id).map((b) => ({ r: containerRect(b), h: containerDims(b).heightMm }));
    if (!mine.length) return;
    const above = boxes.filter((b) => b.levelId === d.levels[k + 1]?.id).map((b) => containerRect(b));
    const yard = yards.filter((y) => y.levelId === level.id).flatMap((y) => y.rects);
    const all = [...mine.map((m) => m.r), ...yard, ...above];
    // containers that touch stand a few millimetres apart: their sides are one line
    const lines = (v: number[]) => v.sort((a, b) => a - b).reduce<number[]>((t, x) => (t.length && x - t.at(-1)! < 60 ? t : [...t, x]), []);
    const [xs, ys] = [lines(all.flatMap((r) => [r.minX, r.maxX])), lines(all.flatMap((r) => [r.minY, r.maxY]))];
    const inside = (r: { minX: number; maxX: number; minY: number; maxY: number }, x: number, y: number) => x > r.minX && x < r.maxX && y > r.minY && y < r.maxY;
    const cell = (i: number, j: number): { h: number; yard: boolean } => {
      if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return { h: 0, yard: false };
      const [x, y] = [(xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2];
      return { h: mine.find((m) => inside(m.r, x, y))?.h ?? 0, yard: yard.some((r) => inside(r, x, y)) };
    };
    let floor = 0;
    for (let i = 0; i < xs.length - 1; i++)
      for (let j = 0; j < ys.length - 1; j++) {
        const c = cell(i, j);
        if (!c.h) continue;
        const [w, l] = [xs[i + 1]! - xs[i]!, ys[j + 1]! - ys[j]!];
        floor += w * l;
        if (!above.some((r) => inside(r, (xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2))) out.roofMm2 += w * l;
        for (const [n, len] of [[cell(i - 1, j), l], [cell(i + 1, j), l], [cell(i, j - 1), w], [cell(i, j + 1), w]] as const) {
          if (n.h) continue;
          out[n.yard ? 'courtyardMm' : 'outerMm'] += len;
          out.wallMm2 += len * c.h;
        }
      }
    out.footprintMm2 += floor;
    out.squareMm += 4 * Math.sqrt(floor);
  });
  return { ...out, more: (out.outerMm + out.courtyardMm) / out.squareMm - 1 };
}

/** What is paid for the finish of the outside walls that a square would not have; null: none of it has a price. */
export function shapeCents(s: BuildingShape, c: PlanCost): number | null {
  const cents = c.rows.filter((r) => /^plan\.(out[A-Z]\w*)$/.test(r.key)).reduce((t, r) => t + r.cents, 0);
  return cents && s.more > 0 ? Math.round((cents * s.more) / (1 + s.more)) : null;
}

export function shapeSection(d: Design, c: PlanCost | null): Section | null {
  const s = buildingShape(d);
  if (!s) return null;
  const len = (mm: number) => formatLength(mm, d.units);
  const cents = c && shapeCents(s, c);
  return {
    heading: 'Shape of the building',
    level: 2,
    paragraphs: [
      `The outside walls are ${Math.round(Math.abs(s.more) * 100)}% ${s.more < 0 ? 'shorter' : 'longer'} than those of ${d.levels.length > 1 ? 'square floors' : 'a square'} of the same size. Every foot of them has to be insulated, sealed, finished and looked after, and loses and gains heat.${cents ? ` Of the finish of the outside walls about $${(Math.round(cents / 10000) * 100).toLocaleString('en-US')} is for the longer walls; the steel of the containers is there either way.` : ''}`,
      ...(s.courtyardMm > 0 ? ['Walls round a courtyard are outside walls too. For them one has daylight and a door to the open from more rooms, a place out of the wind and out of sight, and shade for a part of the day.'] : []),
    ],
    table: {
      columns: [{ key: 'w', label: 'Measure', kind: 'text', width: 44 }, { key: 'v', label: 'Figure', kind: 'text', width: 24 }],
      rows: [
        ['Outside walls that look outwards', len(s.outerMm)], ...(s.courtyardMm > 0 ? [['Walls round courtyards', len(s.courtyardMm)], ['Together', len(s.outerMm + s.courtyardMm)]] : []),
        [d.levels.length > 1 ? 'Square floors of the same size would have' : 'A square of the same size would have', len(s.squareMm)],
        ['Outside walls, doors and windows in them', formatArea(s.wallMm2, d.units)], ['Roof, from above', formatArea(s.roofMm2, d.units)],
        ['Walls and roof for each square foot of floor', ((s.wallMm2 + s.roofMm2) / s.footprintMm2).toFixed(2)],
      ] as Cell[][],
    },
  };
}

/** The steps from the roof seen from above to the covering that is counted and priced; empty when no new covering is. */
export function roofAreaSteps(d: Design): { label: string; sf: number }[] {
  const q = roofQuantities(d);
  if (q.sf <= 0) return [];
  const yard = q.sf - q.parts.total;
  return [
    { label: 'Containers, seen from above', sf: q.parts.plan }, ...(q.parts.overhang ? [{ label: 'Overhang past the walls', sf: q.parts.overhang }] : []), ...(q.parts.openings ? [{ label: 'Openings in the roof', sf: -q.parts.openings }] : []),
    ...(q.parts.slope ? [{ label: 'Longer because of the slope', sf: q.parts.slope }] : []), ...(yard > 0.01 ? [{ label: 'Over courtyards', sf: yard }] : []), { label: 'Covering in place, as priced', sf: q.sf },
  ];
}
export function roofAreaSection(d: Design): Section | null {
  const steps = roofAreaSteps(d);
  if (!steps.length) return null;
  const [from, to] = [steps[0]!.sf, steps.at(-1)!.sf];
  return {
    heading: 'What the roof covering is made of',
    level: 2,
    paragraphs: [`The covering is ${Math.round((to / from - 1) * 100)}% more than the containers seen from above. Overlaps, cutting loss and spare pieces are not in this area: the material list adds them once, and the price by the square foot is for the area in place.`],
    table: { columns: [{ key: 'w', label: 'Part', kind: 'text', width: 44 }, { key: 'v', label: 'Area', kind: 'text', width: 24 }], rows: steps.map((x): Cell[] => [x.label, `${x.sf < 0 ? '−' : ''}${formatArea(Math.abs(x.sf) * SF, d.units)}`]) },
  };
}
