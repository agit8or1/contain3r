/**
 * Building elevations (the home from each side) and two sections through it, for the build plans.
 * Everything comes from the design's own sizes; ground, foundation and roof structure are not in it
 * and are not drawn. Sheet x runs left to right as the viewer sees it, heights up from the underside
 * of the lowest containers.
 */
import { designSteelCuts, interiorSize, roomOf } from '@contain3r/engine';
import { spaceUseWord, OPENING_DEFS, OUTDOOR_DEFS, containerDims, formatLength, levelElevationsMm, levelHeightsMm, stairRisers, type ContainerEntity, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { GUARD_HEIGHT_MM, POST_MM, outdoorSupports, supportIndex, type Supports, containerRect, entityRect, interiorRect, openingHost, openingPlacement, unionRect, wallKey, type Pt, type Rect, type Room } from '@contain3r/geometry';
import { blankSheet, dimensionString, type Prim, type Sheet } from '@contain3r/render2d';
import { CUT, INK, STEEL, floorOf, line, pickScale, text } from './sheetparts.js';

const DECK = '#efe6d6';
const ROOF = '#d1d5db';
const GLASS = '#dbeafe';
const STAIR = '#f3f4f6';
/** thickness decks and flat roofs are drawn at, as in 3D */
const DECK_MM = 150;
const ROOF_MM = 200;
/** rise of a pitched roof over its span, as in 3D */
const GABLE_RISE = 0.25;

/** A view: `u` is the viewer's left to right, `depth` grows away from the viewer. */
interface View {
  name: string;
  /** the side of an item that faces the viewer */
  normal: Pt;
}
const VIEWS: readonly View[] = [
  { name: 'North elevation', normal: { x: 0, y: -1 } },
  { name: 'South elevation', normal: { x: 0, y: 1 } },
  { name: 'East elevation', normal: { x: 1, y: 0 } },
  { name: 'West elevation', normal: { x: -1, y: 0 } },
];
/** plan point to the viewer's left-to-right axis: facing the north side, east is on the left */
const across = (v: View, p: Pt) => p.y * -v.normal.x + p.x * v.normal.y;
const depthOf = (v: View, p: Pt) => -(p.x * v.normal.x + p.y * v.normal.y);
const span = (f: (p: Pt) => number, r: Rect): [number, number] => {
  const [a, b] = [f({ x: r.minX, y: r.minY }), f({ x: r.maxX, y: r.maxY })];
  return a < b ? [a, b] : [b, a];
};
type Place = (u: number, h: number) => Pt;
const shape = (P: Place, pts: readonly (readonly [number, number])[], w: number, fill?: string, dash?: number[]): Prim => ({ t: 'poly', pts: pts.map(([u, h]) => P(u, h)), closed: true, w, stroke: INK, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) });
const rect = (P: Place, u0: number, u1: number, h0: number, h1: number, w: number, fill?: string) => shape(P, [[u0, h0], [u1, h0], [u1, h1], [u0, h1]], w, fill);

interface Heights {
  /** underside of each floor's containers */
  at: ReadonlyMap<string, number>;
  /** height of its tallest container */
  storey: ReadonlyMap<string, number>;
}
const heights = (d: Design): Heights => {
  const e = levelElevationsMm(d);
  const h = levelHeightsMm(d);
  return { at: new Map(d.levels.map((l, i) => [l.id, e[i]!])), storey: new Map(d.levels.map((l, i) => [l.id, h[i]!])) };
};
const built = (d: Design) => Object.values(d.entities).filter((e): e is ContainerEntity | OutdoorEntity => e.kind === 'container' || (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind !== 'site' && e.type !== 'stairsInterior'));

/** Height of a pitched roof above its eaves, `at` between the two eaves. */
export const gableAt = (r0: number, r1: number, at: number) => (r1 - r0) * GABLE_RISE * Math.max(0, 1 - Math.abs(at - (r0 + r1) / 2) / ((r1 - r0) / 2));

/** Posts of a deck or roof, and the guard of an upper deck. */
function supportShapes(s: Supports, f: (p: Pt) => number, P: Place, base: number): Prim[] {
  const out = s.posts.map((p) => {
    const u = f(p);
    return rect(P, u - POST_MM / 2, u + POST_MM / 2, base + p.y0, base + p.y1, 0.18, DECK);
  });
  for (const g of s.guards) {
    const [a, b] = [f({ x: g.x1, y: g.y1 }), f({ x: g.x2, y: g.y2 })].sort((x, y) => x - y) as [number, number];
    if (b - a < 1) continue; // seen from its end
    const top = base + DECK_MM + GUARD_HEIGHT_MM;
    for (const h of [top, top - 350, top - 700]) out.push(shape(P, [[a, h], [b, h]], 0.18));
    for (const u of [a, b]) out.push(shape(P, [[u, base + DECK_MM], [u, top]], 0.18));
  }
  return out;
}

/** A roof, deck or stair as outlines across `u`; `cutAt`: where a section plane goes through it, a pitched roof is lower away from its ridge. */
function outdoorShape(e: OutdoorEntity, r: Rect, f: (p: Pt) => number, P: Place, H: Heights, floor = 0, cutAt?: number): Prim[] {
  const [a, b] = span(f, r);
  const base = (H.at.get(e.levelId) ?? 0) + floor;
  const storey = H.storey.get(e.levelId) ?? 0;
  const kind = OUTDOOR_DEFS[e.type].kind;
  if (kind === 'deck') return [rect(P, a, b, base, base + DECK_MM, 0.3, DECK)];
  if (kind === 'stairs') {
    const n = stairRisers(e, storey).risers;
    const foot = { x: e.cx, y: e.cy };
    // the flight rises along +y at rotation 0, turning clockwise
    const dir = { 0: { x: 0, y: 1 }, 90: { x: 1, y: 0 }, 180: { x: 0, y: -1 }, 270: { x: -1, y: 0 } }[e.rot];
    const way = Math.sign(Math.round(f({ x: foot.x + dir.x, y: foot.y + dir.y }) - f(foot)));
    if (!way) return Array.from({ length: n }, (_, i) => rect(P, a, b, base + (i * storey) / n, base + ((i + 1) * storey) / n, 0.18, STAIR));
    const pts: [number, number][] = [[way > 0 ? a : b, base]];
    const step = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const u0 = way > 0 ? a + i * step : b - i * step;
      const h = base + ((i + 1) * storey) / n;
      pts.push([u0, h], [u0 + way * step, h]);
    }
    pts.push([way > 0 ? b : a, base]);
    return [shape(P, pts, 0.3, STAIR)];
  }
  if (e.type !== 'roofPitched') return [rect(P, a, b, base + storey, base + storey + ROOF_MM, 0.35, ROOF)];
  const [w, dp] = [r.maxX - r.minX, r.maxY - r.minY];
  const rise = Math.min(w, dp) * GABLE_RISE;
  const eave = base + storey;
  // the ridge runs along the longer side: seen along it a triangle, from the eaves a rectangle
  const alongX = w >= dp;
  const seesRidge = (f({ x: 1, y: 0 }) !== f({ x: 0, y: 0 })) === alongX;
  const [r0, r1] = alongX ? [r.minY, r.maxY] : [r.minX, r.maxX];
  const high = cutAt === undefined ? rise : gableAt(r0, r1, cutAt);
  return [seesRidge ? rect(P, a, b, eave, eave + high, 0.35, ROOF) : shape(P, [[a, eave], [b, eave], [(a + b) / 2, eave + rise]], 0.35, ROOF)];
}
const topOf = (e: ContainerEntity | OutdoorEntity, r: Rect, H: Heights, cut?: Pick<Cut, 'axis' | 'at'>): number => {
  const base = H.at.get(e.levelId) ?? 0;
  if (e.kind === 'container') return base + containerDims(e).heightMm;
  const storey = H.storey.get(e.levelId) ?? 0;
  const kind = OUTDOOR_DEFS[e.type].kind;
  // cut along its ridge, a pitched roof is as high as it is there
  if (e.type === 'roofPitched' && cut && cut.axis === (r.maxX - r.minX >= r.maxY - r.minY ? 'y' : 'x')) return base + storey + gableAt(...coord(r, cut.axis), cut.at);
  return kind === 'deck' ? base + DECK_MM : kind === 'stairs' ? base + storey : base + storey + (e.type === 'roofPitched' ? Math.min(r.maxX - r.minX, r.maxY - r.minY) * GABLE_RISE : ROOF_MM);
};

/** Dimension lines, floor lines and the title under one drawing. */
function frame(p: Prim[], d: Design, H: Heights, name: string, u: [number, number], stops: number[], top: number, P: Place, floors: ReadonlySet<string>, edges: readonly number[] = []) {
  const X = (v: number) => P(v, 0).x;
  const Y = (h: number) => P(0, h).y;
  p.push(line(X(u[0]) - 8, Y(0), X(u[1]) + 8, Y(0), 0.5));
  const xs = [...new Set(stops.map((v) => Math.round(v)))].sort((a, b) => a - b);
  // container edges behind one size: each is rounded to a millimetre, see acrossBoxes
  const boxes = Math.max(xs.length, new Set(edges.map(Math.round)).size) - 1;
  dimensionString(p, xs, X, Y(0) + 6, 'x', d.units, { boxes });
  if (xs.length > 2) dimensionString(p, [xs[0]!, xs.at(-1)!], X, Y(0) + 11, 'x', d.units, { boxes });
  const used = d.levels.filter((l) => floors.has(l.id));
  const hs = [...new Set([0, ...used.map((l) => H.at.get(l.id)! + H.storey.get(l.id)!)].map((v) => Math.round(v)))].sort((a, b) => a - b);
  if (top - hs.at(-1)! > 2 * ROOF_MM) hs.push(Math.round(top)); // not for the drawn thickness of a flat roof
  dimensionString(p, hs, Y, X(u[0]) - 12, 'y', d.units);
  for (const l of used) {
    const y = Y(H.at.get(l.id)!);
    p.push(line(X(u[1]) + 3, y, X(u[1]) + 10, y, 0.13, undefined, [1.5, 1]), text(X(u[1]) + 11, y + 0.7, `${l.name}, ${H.at.get(l.id) ? formatLength(H.at.get(l.id)!, d.units) : '0'}`, 1.9, 'start'));
  }
  p.push(text((X(u[0]) + X(u[1])) / 2, Y(0) + 17.5, name, 2.8, 'middle', true));
}

const MARGIN_X = 60;
const MARGIN_Y = 32;

/** The home seen from its four sides, two to a sheet. Nearer parts cover those behind them. */
export function elevationSheets(d: Design, marks: ReadonlyMap<string, string>, date: string): Sheet[] {
  const H = heights(d);
  const items = built(d).flatMap((e) => {
    const r = entityRect(d, e);
    return r ? [{ e, r }] : [];
  });
  const boxes = items.flatMap(({ e, r }) => (e.kind === 'container' ? [r] : []));
  const all = unionRect(items.map((i) => i.r));
  if (!all || !boxes.length) return [];
  const held = supportIndex(d);
  const top = Math.max(...items.map((i) => topOf(i.e, i.r, H) + (i.e.kind === 'outdoor' && outdoorSupports(d, i.e, held).guards.length ? GUARD_HEIGHT_MM : 0)));
  const openings = Object.values(d.entities).flatMap((o) => {
    if (o.kind !== 'opening' || o.hostId === null) return [];
    const host = d.entities[o.hostId];
    const at = openingPlacement(o, openingHost(d, o));
    return at && host?.kind === 'container' ? [{ o, at, host }] : [];
  });
  return [0, 2].map((first, n) => {
    const number = `A-${201 + n}`;
    const views = VIEWS.slice(first, first + 2);
    const A = blankSheet(d, { title: '', scale: '', number, date, ratio: 1 }).area;
    const rowH = (A.maxY - A.minY) / 2;
    const wide = Math.max(...views.map((v) => { const [a, b] = span((q) => across(v, q), all); return b - a; }));
    const scale = pickScale(d, wide, top, A.maxX - A.minX - MARGIN_X, rowH - MARGIN_Y);
    const k = 1 / scale.ratio;
    const s = blankSheet(d, { title: 'Building elevations', scale: scale.label, number, date, ratio: scale.ratio });
    views.forEach((v, row) => {
      const f = (q: Pt) => across(v, q);
      const u = span(f, all);
      const mid = (A.minX + A.maxX) / 2;
      const baseY = A.minY + (row + 1) * rowH - 21;
      const P: Place = (x, h) => ({ x: mid + (x - (u[0] + u[1]) / 2) * k, y: baseY - h * k });
      // the far side first, so what is nearer covers it
      const near = (r: Rect) => span((q) => depthOf(v, q), r)[0];
      for (const { e, r } of [...items].sort((a, b) => near(b.r) - near(a.r))) {
        if (e.kind === 'outdoor') {
          s.prims.push(...supportShapes(outdoorSupports(d, e, held), f, P, H.at.get(e.levelId) ?? 0), ...outdoorShape(e, r, f, P, H));
          continue;
        }
        const base = H.at.get(e.levelId) ?? 0;
        const [a, b] = span(f, r);
        s.prims.push(rect(P, a, b, base, base + containerDims(e).heightMm, 0.35, STEEL));
        const floor = base + floorOf(e);
        for (const { o, at, host } of openings) {
          if (host.id !== e.id || at.normal.x * v.normal.x + at.normal.y * v.normal.y < 0.5) continue;
          const c = f(at.center);
          const [h0, h1] = [floor + o.sillMm, floor + o.sillMm + o.heightMm];
          const m = P(c, (h0 + h1) / 2);
          s.prims.push(rect(P, c - o.widthMm / 2, c + o.widthMm / 2, h0, h1, 0.25, OPENING_DEFS[o.type].kind === 'door' ? CUT : GLASS));
          // what a nearer container hides is not named
          const hidden = items.some((q) => q.e.kind === 'container' && near(q.r) < near(r) - 1 && ((w: [number, number], y: number) => c > w[0] && c < w[1] && (h0 + h1) / 2 > y && (h0 + h1) / 2 < y + containerDims(q.e as ContainerEntity).heightMm)(span(f, q.r), H.at.get(q.e.levelId) ?? 0));
          if (!hidden) s.prims.push(text(m.x, m.y + 0.7, marks.get(o.id) ?? '', 1.9, 'middle', true));
        }
      }
      const own = span(f, unionRect(boxes)!);
      frame(s.prims, d, H, v.name, u, [...u, ...own], top, P, new Set(items.flatMap(({ e }) => (e.kind === 'container' ? [e.levelId] : []))), boxes.flatMap((r) => span(f, r)));
    });
    return s;
  });
}

/* ------------------------------------------------------------------ sections */

interface Cut {
  mark: 'A' | 'B';
  /** the plane: y = at (A, looking north) or x = at (B, looking west) */
  axis: 'x' | 'y';
  at: number;
}
const coord = (r: Rect, axis: 'x' | 'y'): [number, number] => (axis === 'x' ? [r.minX, r.maxX] : [r.minY, r.maxY]);

/** Where the two sections go: through every storey if one plane can, then the most containers, clear of walls that run along them, near the middle. */
export function sectionCuts(d: Design): Cut[] {
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ ...containerRect(e), level: e.levelId }] : []));
  const bb = unionRect(boxes);
  if (!bb) return [];
  const walls = Object.values(d.entities).flatMap((e) => (e.kind === 'wall' ? [e] : []));
  const stairs = Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && e.type === 'stairsInterior' ? [entityRect(d, e)!] : []));
  return (['y', 'x'] as const).map((axis): Cut => {
    const [lo, hi] = coord(bb, axis);
    let best = { at: (lo + hi) / 2, score: -Infinity };
    for (let at = lo + 300; at <= hi - 300; at += 100) {
      const inside = (r: Rect, gap: number) => { const [a, b] = coord(r, axis); return at > a + gap && at < b - gap; };
      const grazed = boxes.some((r) => coord(r, axis).some((v) => Math.abs(v - at) < 200)) || walls.some((w) => (axis === 'x' ? Math.abs(w.x1 - w.x2) < 1 && Math.abs(w.x1 - at) < 200 : Math.abs(w.y1 - w.y2) < 1 && Math.abs(w.y1 - at) < 200));
      const through = boxes.filter((r) => inside(r, 200));
      const score = through.length + 10 * new Set(through.map((b) => b.level)).size + (stairs.some((r) => inside(r, 100)) ? 0.5 : 0) - (grazed ? 100 : 0) - Math.abs(at - (lo + hi) / 2) / (hi - lo + 1);
      if (score > best.score) best = { at, score };
    }
    return { mark: axis === 'y' ? 'A' : 'B', axis, at: best.at };
  });
}

/** The lines on a floor plan where the sections are cut, with the way they look. */
export function sectionLines(d: Design, P: (x: number, y: number) => Pt, within?: Rect): Prim[] {
  const bb = unionRect(Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [containerRect(e)] : [])));
  if (!bb) return [];
  return sectionCuts(d).flatMap((c) => {
    const ends = c.axis === 'y' ? [P(bb.minX, c.at), P(bb.maxX, c.at)] : [P(c.at, bb.minY), P(c.at, bb.maxY)];
    const [a, b] = ends as [Pt, Pt];
    const dir = c.axis === 'y' ? { x: 1, y: 0 } : { x: 0, y: 1 };
    const look = c.axis === 'y' ? { x: 0, y: -1 } : { x: -1, y: 0 };
    return [{ q: a, s: -1 }, { q: b, s: 1 }].flatMap(({ q, s }): Prim[] => {
      // short strokes outside the walls, beyond the dimension lines
      // nearer to them on a small sheet, never past its border or into its title block
      const room = !within ? 36 : (c.axis === 'y' ? (s < 0 ? q.x - within.minX : within.maxX - q.x) : s < 0 ? q.y - within.minY : within.maxY - q.y) - 12.5;
      const off = Math.max(1, Math.min(36, room));
      const from = { x: q.x + dir.x * s * off, y: q.y + dir.y * s * off };
      const to = { x: from.x + dir.x * s * 7, y: from.y + dir.y * s * 7 };
      const tip = { x: to.x + look.x * 5, y: to.y + look.y * 5 };
      return [
        line(from.x, from.y, to.x, to.y, 0.6),
        line(to.x, to.y, tip.x, tip.y, 0.35),
        { t: 'poly', pts: [tip, { x: tip.x - look.x * 2.4 + look.y, y: tip.y - look.y * 2.4 + look.x }, { x: tip.x - look.x * 2.4 - look.y, y: tip.y - look.y * 2.4 - look.x }], closed: true, w: 0.1, stroke: INK, fill: INK },
        text(to.x + dir.x * s * 3.4, to.y + dir.y * s * 3.4 + 1, c.mark, 2.6, 'middle', true),
      ];
    });
  });
}

/** Sections A and B: what the two planes cut through, with inside heights. */
export function sectionSheet(d: Design, rooms: readonly Room[], date: string): Sheet {
  const H = heights(d);
  const cuts = sectionCuts(d);
  const steel = designSteelCuts(d);
  const items = built(d).flatMap((e) => { const r = entityRect(d, e); return r ? [{ e, r }] : []; });
  const stairs = Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && e.type === 'stairsInterior' ? [{ e, r: entityRect(d, e)! }] : []));
  const views = cuts.map((c) => {
    const f = (q: Pt) => (c.axis === 'y' ? q.x : -q.y);
    const hit = items.filter(({ r }) => { const [a, b] = coord(r, c.axis); return c.at > a && c.at < b; });
    const us = hit.map(({ r }) => span(f, r));
    return { c, f, hit, u: [Math.min(...us.map((x) => x[0])), Math.max(...us.map((x) => x[1]))] as [number, number], top: Math.max(...hit.map((i) => topOf(i.e, i.r, H, c))) };
  });
  const number = 'A-203';
  const A = blankSheet(d, { title: '', scale: '', number, date, ratio: 1 }).area;
  const rowH = (A.maxY - A.minY) / 2;
  const scale = pickScale(d, Math.max(...views.map((v) => v.u[1] - v.u[0])), Math.max(...views.map((v) => v.top)), A.maxX - A.minX - MARGIN_X, rowH - MARGIN_Y);
  const k = 1 / scale.ratio;
  const s = blankSheet(d, { title: 'Building sections', scale: scale.label, number, date, ratio: scale.ratio });
  const p = s.prims;
  views.forEach(({ c, f, hit, u, top }, row) => {
    const mid = (A.minX + A.maxX) / 2;
    const baseY = A.minY + (row + 1) * rowH - 21;
    const P: Place = (x, h) => ({ x: mid + (x - (u[0] + u[1]) / 2) * k, y: baseY - h * k });
    const cutsIt = (r: Rect) => { const [a, b] = coord(r, c.axis); return c.at > a && c.at < b; };
    const on = (x: number): Pt => (c.axis === 'y' ? { x, y: c.at } : { x: c.at, y: -x });
    const stops: number[] = [...u];
    for (const { e, r } of hit) if (e.kind === 'outdoor') p.push(...outdoorShape(e, r, f, P, H, 0, c.at));
    const labels: Prim[] = [];
    for (const { e, r } of hit) {
      if (e.kind !== 'container') continue;
      const base = H.at.get(e.levelId) ?? 0;
      const [a, b] = span(f, r);
      const [ia, ib] = span(f, interiorRect(e));
      const floor = base + floorOf(e);
      const roof = base + containerDims(e).heightMm;
      const ceiling = Math.min(roof, floor + interiorSize(e).H);
      p.push(rect(P, a, b, base, roof, 0.13, CUT), rect(P, a, b, base, floor, 0.25, '#9ca3af'), rect(P, a, b, ceiling, roof, 0.25, '#9ca3af'));
      // the two end or side walls the plane goes through, less what is cut out of them
      const other = c.axis === 'y' ? 'x' : 'y';
      for (const at of coord(r, other)) {
        const x = c.axis === 'y' ? at : -at;
        const [w0, w1] = Math.abs(x - a) < 1 ? [a, ia] : [ib, b];
        const holes = steel.flatMap((q) => q.pieces.filter((h) => h.wall === wallKey(e, other, at) && c.at > h.rect.from && c.at < h.rect.to).map((h) => [floor + h.rect.h0, floor + h.rect.h1] as const)).sort((m, n) => m[0] - n[0]);
        let h = floor;
        for (const [h0, h1] of [...holes, [ceiling, ceiling] as const]) {
          if (h0 > h + 1) p.push(rect(P, w0, w1, h, h0, 0.1, INK));
          h = Math.max(h, h1);
        }
      }
      stops.push(a, b);
      // interior walls the plane crosses
      const inside: number[] = [ia, ib];
      for (const w of Object.values(d.entities)) {
        if (w.kind !== 'wall' || w.levelId !== e.levelId) continue;
        const [s0, s1] = c.axis === 'y' ? [w.y1, w.y2] : [w.x1, w.x2];
        if (Math.abs(s1 - s0) < 1 || c.at < Math.min(s0, s1) || c.at > Math.max(s0, s1)) continue;
        const t = (c.at - s0) / (s1 - s0);
        const x = f({ x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t });
        if (x < a || x > b) continue;
        const along = t * Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        const door = Object.values(d.entities).find((o) => o.kind === 'opening' && o.hostId === w.id && Math.abs(o.offsetMm - along) < o.widthMm / 2);
        const hole = door?.kind === 'opening' ? [floor + door.sillMm, floor + door.sillMm + door.heightMm] : [ceiling, ceiling];
        for (const [h0, h1] of [[floor, hole[0]!], [hole[1]!, ceiling]]) if (h1! > h0! + 1) p.push(rect(P, x - w.thicknessMm / 2, x + w.thicknessMm / 2, h0!, h1!, 0.13, '#6b7280'));
        inside.push(x);
      }
      inside.sort((m, n) => m - n);
      for (let i = 0; i + 1 < inside.length; i++) {
        const [x0, x1] = [inside[i]!, inside[i + 1]!];
        if ((x1 - x0) * k < 12) continue;
        const room = roomOf(rooms, e.levelId, on((x0 + x1) / 2));
        const m = P((x0 + x1) / 2, (floor + ceiling) / 2);
        const name = room ? room.tag.name || (room.tag.use === 'unassigned' ? '' : spaceUseWord(room.tag.use)) : '';
        if (name && name.length * 1.1 < (x1 - x0) * k) labels.push(text(m.x, m.y - 1, name, 1.8));
        labels.push(text(m.x, m.y + 2, `${formatLength(ceiling - floor, d.units)} high`, 1.6));
      }
    }
    // an inside stair stands on its container's floor
    const under = (e: OutdoorEntity) => hit.find((i) => i.e.kind === 'container' && i.e.levelId === e.levelId && e.cx >= i.r.minX && e.cx <= i.r.maxX && e.cy >= i.r.minY && e.cy <= i.r.maxY)?.e;
    for (const { e, r } of stairs) if (cutsIt(r)) for (const q of outdoorShape(e, r, f, P, H, under(e)?.kind === 'container' ? floorOf(under(e) as ContainerEntity) : 0)) p.push(q.t === 'poly' ? { ...q, dash: [1.5, 1] } : q);
    p.push(...labels);
    frame(p, d, H, `Section ${c.mark}, looking ${c.axis === 'y' ? 'north' : 'west'}`, u, stops, top, P, new Set(hit.flatMap(({ e }) => (e.kind === 'container' ? [e.levelId] : []))));
  });
  return s;
}
