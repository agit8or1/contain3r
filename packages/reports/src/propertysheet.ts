/** The site plan: the lot with north up, its setbacks, what stands there, and the home on it (cost directive, sections 37 and 38). */
import { LOT_EDGE_LABELS, LOT_THINGS, CONDITION_SOURCE_LABELS, formatArea, type Design, type LotPt } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import { craneStands, freeCells, onLot, propertyCheck, thingShape } from '@contain3r/engine';
import { atOne, type Part, type Prim } from '@contain3r/render2d';
import type { Column, Section } from './doc.js';
import { INK, STEEL, line, text } from './sheetparts.js';

export const PROPERTY_NOTICE = 'Preliminary site plan from the entries in this design. It is not a survey and does not show that the lot can be built on.';
const COLORS: Partial<Record<string, string>> = { tree: '#15803d', easement: '#b45309', septic: '#7c3aed', well: '#1d4ed8', protected: '#15803d', flood: '#1d4ed8', crane: '#b91c1c', truck: '#b91c1c', staging: '#b91c1c' };

export function propertyPart(d: Design): Part | null {
  const p = d.property;
  if (!p) return null;
  const c = propertyCheck(d)!;
  const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
  const f = onLot(p.home, c.turnDeg);
  const quads = boxes.map((b) => { const r = containerRect(b); return [f(r.minX, r.minY), f(r.maxX, r.minY), f(r.maxX, r.maxY), f(r.minX, r.maxY)]; });
  const every = [...p.corners, ...quads.flat(), ...p.things.flatMap(thingShape)];
  const [e0, e1] = [Math.min(...every.map((q) => q.e)), Math.max(...every.map((q) => q.e))];
  const [n0, n1] = [Math.min(...every.map((q) => q.n)), Math.max(...every.map((q) => q.n))];
  const free = c.freeMm2 === null ? null : freeCells(p);
  return { id: 'property', draw: atOne((k) => {
    const out: Prim[] = [];
    const P = (q: LotPt) => ({ x: (q.e - e0) * k, y: (n1 - q.n) * k });
    const poly = (pts: LotPt[], w: number, stroke: string, fill?: string, dash?: number[]): Prim => ({ t: 'poly', pts: pts.map(P), closed: true, w, stroke, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) });
    // free ground in rows of squares, each row one strip
    if (free) {
      const rows = new Map<number, number[]>();
      for (const q of free.cells) rows.set(q.n, [...(rows.get(q.n) ?? []), q.e]);
      const h = free.cellMm / 2;
      for (const [n, es] of rows) {
        es.sort((a, b) => a - b);
        for (let i = 0; i < es.length; ) {
          let j = i;
          while (j + 1 < es.length && es[j + 1]! - es[j]! < free.cellMm * 1.5) j++;
          out.push(poly([{ e: es[i]! - h, n: n - h }, { e: es[j]! + h, n: n - h }, { e: es[j]! + h, n: n + h }, { e: es[i]! - h, n: n + h }], 0, '#dcfce7', '#dcfce7'));
          i = j + 1;
        }
      }
    }
    out.push(poly(p.corners, 0.5, INK, undefined, [6, 1.2, 1.2, 1.2]));
    for (const t of p.things) {
      const color = COLORS[t.kind] ?? '#374151';
      const m = P(t.at);
      if (t.widthMm || t.depthMm) out.push(poly(thingShape(t), 0.3, color, undefined, [1.5, 1]));
      else out.push(line(m.x - 1.2, m.y, m.x + 1.2, m.y, 0.4, color), line(m.x, m.y - 1.2, m.x, m.y + 1.2, 0.4, color));
      out.push(text(m.x, m.y - 1.8, `${LOT_THINGS[t.kind].label}${t.note ? `: ${t.note}` : ''}${t.heightMm !== undefined ? ` ${(t.heightMm / 304.8).toFixed(1)} ft` : ''}`, 1.8, 'middle', false, color));
    }
    for (const q of quads) out.push(poly(q, 0.35, INK, STEEL));
    if (quads.length) { const all = quads.flat(); const m = P({ e: all.reduce((t, q) => t + q.e, 0) / all.length, n: all.reduce((t, q) => t + q.n, 0) / all.length }); out.push(text(m.x, m.y + 0.8, 'HOME', 2.4, 'middle', true)); }
    const mid = P({ e: p.corners.reduce((t, q) => t + q.e, 0) / p.corners.length, n: p.corners.reduce((t, q) => t + q.n, 0) / p.corners.length });
    for (const e of c.edges) {
      const [a, b] = [P(p.corners[e.index]!), P(p.corners[(e.index + 1) % p.corners.length]!)];
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const away = Math.hypot(m.x - mid.x, m.y - mid.y) || 1;
      // outside the line: to the left or right of an upright side the words start or end there
      const o = { x: m.x + ((m.x - mid.x) / away) * 3, y: m.y + ((m.y - mid.y) / away) * 3.5 };
      const upright = Math.abs(a.y - b.y) > Math.abs(a.x - b.x) * 0.12;
      out.push(text(o.x, o.y + 0.8, `${e.index + 1}: ${(e.lengthMm / 304.8).toFixed(1)} ft, ${e.edge}`, 2, upright ? (o.x < m.x ? 'end' : 'start') : 'middle'));
    }
    const [w] = [(e1 - e0) * k];
    const y = (n1 - n0) * k + 14;
    out.push(line(w / 2, y, w / 2, y - 8, 0.4), line(w / 2, y - 8, w / 2 - 1.4, y - 5.2, 0.4), line(w / 2, y - 8, w / 2 + 1.4, y - 5.2, 0.4), text(w / 2 + 3, y - 3, 'N', 3, 'start', true));
    if (free) out.push({ t: 'poly', pts: [{ x: 0, y: y - 3 }, { x: 4, y: y - 3 }, { x: 4, y }, { x: 0, y }], closed: true, w: 0.1, stroke: '#15803d', fill: '#dcfce7' }, text(5.5, y - 0.6, 'inside every limit entered', 1.9, 'start'));
    return out;
  }) };
}

const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text'): Column => ({ key, label, kind, width });
export function propertySections(d: Design, len: (mm: number) => string): Section[] {
  const c = propertyCheck(d);
  const p = d.property;
  if (!c || !p) return [];
  const area = (v: number) => formatArea(v, d.units);
  const cranes = craneStands(d);
  return [
    {
      heading: 'The home on its lot',
      level: 2,
      paragraphs: [
        `Lot of ${area(c.lotMm2)}, by the corners entered (${CONDITION_SOURCE_LABELS[p.source].toLowerCase()}${p.reference ? `: ${p.reference}` : ''}). The containers cover ${area(c.homeMm2)}, ${c.coverPct.toFixed(1)}%; decks and roofs beyond them are not in it, and what counts is a local rule. ${c.freeMm2 === null ? 'How much is free to build on is not known: a setback is missing.' : `About ${d.units === 'metric' ? `${Math.round(c.freeMm2 / 1e6)} m²` : `${(Math.round(c.freeMm2 / 929030.4) * 10).toLocaleString('en-US')} sq ft`} lies inside every limit entered.`}`,
        ...(c.problems.length ? [`Not kept: ${c.problems.join(' ')}`] : ['No limit that was entered is broken.']),
        ...(c.open.length ? [`Open: ${c.open.join('; ')}.`] : []),
        'Whether the lot can be built on, and how, is for the building department and the surveyor to say.',
      ],
      table: {
        columns: [col('s', 'Side', 8), col('k', 'Kind', 26), col('l', 'Length', 16), col('n', 'Asked', 16), col('h', 'Home stands', 18), col('o', 'Kept', 16)],
        rows: c.edges.map((e) => [`${e.index + 1}`, LOT_EDGE_LABELS[e.edge], len(e.lengthMm), e.needMm === null ? 'Not entered' : len(e.needMm), Number.isFinite(e.haveMm) ? len(e.haveMm) : 'No container', c.outside ? 'Partly outside' : e.ok === null ? 'Not known' : e.ok ? 'Yes' : 'No']),
      },
    },
    ...(p.things.length
      ? [{ heading: 'On the lot', level: 2, table: { columns: [col('k', 'What', 26), col('n', 'Note', 26), col('h', 'From the home', 16), col('f', 'To keep free', 14), col('s', 'Source', 28)], rows: p.things.map((t) => { const x = c.things.find((q) => q.thing.id === t.id); return [LOT_THINGS[t.kind].label, t.note ?? (t.heightMm !== undefined ? len(t.heightMm) : '—'), x && Number.isFinite(x.haveMm) ? len(x.haveMm) : '—', t.awayMm ? len(t.awayMm) : '—', CONDITION_SOURCE_LABELS[t.source]]; }) } } satisfies Section]
      : []),
    ...cranes.map((s, n): Section => ({
      heading: `Setting the containers from crane place ${n + 1}`,
      level: 2,
      paragraphs: [
        `Level distance from the middle of the crane to the middle of each container, floor by floor and the farthest first. The farthest is ${len(s.farthestMm)}.${s.onHome ? ' This place is on the home itself: the crane would have to leave before the last ones are set.' : ''} A crane lifts less the farther it reaches: which crane, how it is rigged, what the ground has to carry and the order are in the lifting plan of the crane company. One visit for all of them is not promised here.`,
      ],
      table: { columns: [col('o', 'Order', 8), col('c', 'Container', 34), col('l', 'Floor', 8), col('r', 'Reach', 14), col('w', 'Passes over containers already set', 30)], rows: s.lifts.map((l, i) => [`${i + 1}`, l.label, `${l.level + 1}`, len(l.reachMm), l.over.length ? `${l.over.length}` : 'None']) },
    })),
  ];
}
