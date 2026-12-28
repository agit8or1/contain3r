/**
 * What shades the glass, from the drawing alone (directive 2026-12-27, section 24): how high the building
 * opposite stands before each window, a courtyard's other side for one, and how far down the shade of what is
 * over it comes. Two angles above the horizon, straight out from the window. Hours of sun and heat depend on the
 * place, the season and the direction, and are not worked out.
 */
import { OPENING_DEFS, OUTDOOR_DEFS, containerDims, formatLength, levelElevationsMm, levelHeightsMm, type Design } from '@contain3r/model/v4';
import { containerRect, entityRect, type Pt, type Rect } from '@contain3r/geometry';
import { floorOf } from '../sheetparts.js';
import type { Section } from '../doc.js';
import { glassMm2, type Facts, type OpeningFacts } from './facts.js';

export interface GlassShade {
  o: OpeningFacts;
  /** what stands straight opposite: how far, and the angle to its top from the middle of the window; null for open sky */
  opposite: { farMm: number; deg: number } | null;
  /** what is over it: how far it reaches out, and the height of the sun from which the whole window is in its shade */
  over: { reachMm: number; deg: number } | null;
}
const deg = (rise: number, run: number) => (Math.atan2(rise, run) * 180) / Math.PI;
/** a straight line from p along n: where it enters and leaves a rectangle; null when it misses */
function along(p: Pt, n: Pt, r: Rect): [number, number] | null {
  const [a, b, c, lo, hi] = Math.abs(n.x) > 0.5 ? [r.minX - p.x, r.maxX - p.x, p.y, r.minY, r.maxY] : [r.minY - p.y, r.maxY - p.y, p.x, r.minX, r.maxX];
  if (c <= lo || c >= hi) return null;
  const s = Math.abs(n.x) > 0.5 ? n.x : n.y;
  return s > 0 ? [a, b] : [-b, -a];
}

export function glassShade(d: Design, f: Facts): GlassShade[] {
  const [elev, high] = [levelElevationsMm(d), levelHeightsMm(d)];
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const es = Object.values(d.entities);
  const boxes = es.flatMap((e) => (e.kind === 'container' ? [{ n: level.get(e.levelId)!, r: containerRect(e), top: elev[level.get(e.levelId)!]! + containerDims(e).heightMm }] : []));
  const covers = [
    ...boxes.map((b) => ({ r: b.r, under: elev[b.n]! })),
    ...es.flatMap((e) => {
      if (e.kind !== 'outdoor') return [];
      const [kind, n] = [OUTDOOR_DEFS[e.type].kind, level.get(e.levelId)!];
      return kind === 'roof' ? [{ r: entityRect(d, e)!, under: elev[n]! + high[n]! }] : kind === 'deck' && n ? [{ r: entityRect(d, e)!, under: elev[n]! }] : [];
    }),
  ];
  return f.openings.flatMap((o): GlassShade[] => {
    const host = o.o.hostId === null ? undefined : d.entities[o.o.hostId];
    if (!o.outside || !o.beyond || host?.kind !== 'container' || glassMm2(o.o) <= 0) return [];
    const l = Math.hypot(o.beyond.x - o.at.x, o.beyond.y - o.at.y);
    const n = { x: (o.beyond.x - o.at.x) / l, y: (o.beyond.y - o.at.y) / l };
    const sill = elev[level.get(o.o.levelId)!]! + floorOf(host) + o.o.sillMm;
    const [mid, head] = [sill + o.o.heightMm / 2, sill + o.o.heightMm];
    let opposite: GlassShade['opposite'] = null;
    for (const b of boxes) {
      const w = along(o.at, n, b.r);
      if (!w || w[0] < 300 || b.top <= mid) continue;
      const a = deg(b.top - mid, w[0]);
      if (!opposite || a > opposite.deg) opposite = { farMm: w[0], deg: a };
    }
    let over: GlassShade['over'] = null;
    for (const under of new Set(covers.map((c) => c.under))) {
      if (under < head) continue;
      // pieces beside each other are one overhang
      const ways = covers.filter((c) => c.under === under).flatMap((c) => { const w = along(o.at, n, c.r); return w ? [w] : []; }).sort((a, b) => a[0] - b[0]);
      let reach = 100;
      for (const [a, b] of ways) if (a <= reach + 50 && b > reach) reach = b;
      if (reach <= 150) continue;
      const a = deg(under - sill, reach);
      if (!over || a < over.deg) over = { reachMm: reach, deg: a };
    }
    return [{ o, opposite, over }];
  });
}

export function shadeSection(d: Design, f: Facts, marks: ReadonlyMap<string, string>, heading: string): Section | null {
  const list = glassShade(d, f);
  if (!list.length) return null;
  const bare = list.filter((x) => !x.over && !x.opposite).length;
  const room = (o: OpeningFacts) => f.rooms.find((r) => r.room === o.a || r.room === o.b)?.name ?? '';
  return {
    heading,
    level: 2,
    paragraphs: [
      `Angles above the horizon, straight out from each window, from the containers, decks and roofs as drawn. Trees, fences and other houses are not in them, nor is the sun’s path: at what hours the sun reaches a window depends on the place and the season.${bare ? ` ${bare} of ${list.length} windows and glass doors have nothing over them and nothing opposite.` : ''}`,
    ],
    table: {
      columns: [{ key: 'm', label: 'Mark', kind: 'text', width: 8 }, { key: 'k', label: 'Window or door', kind: 'text', width: 24 }, { key: 'r', label: 'Room', kind: 'text', width: 26 }, { key: 'o', label: 'Opposite: no direct sun from lower than', kind: 'text', width: 36 }, { key: 'v', label: 'Over it: all in shade when the sun is higher than', kind: 'text', width: 40 }],
      rows: list.map((x) => [marks.get(x.o.o.id) ?? '', OPENING_DEFS[x.o.o.type].label, room(x.o), x.opposite ? `${Math.round(x.opposite.deg)}°, a wall ${formatLength(x.opposite.farMm, d.units)} away` : 'open', x.over ? `${Math.round(x.over.deg)}°, reaches out ${formatLength(x.over.reachMm, d.units)}` : 'nothing over it']),
    },
  };
}
