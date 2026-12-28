/**
 * Lays drawings out on sheets (owner directive 2026-12-28, "drawing space utilization"): every drawing is made at a
 * scale and measured as drawn, lettering and dimensions with it; then paper, way round and scale are tried, and
 * the drawings packed as rectangles. Fewest sheets first, then the least paper, then the largest scale. All
 * drawings of one call share one standard scale: geometry is never stretched to fill a sheet.
 */
import type { Design } from '@contain3r/model/v4';
import type { Rect } from '@contain3r/geometry';
import { chooseFrame, frameSheet, lettersFor, primBox, shifted, upright, type DrawingScale, type PaperSize, type Prim, type Sheet } from './drawing.js';

/** One drawing: made with k paper mm per real mm, anywhere on the paper, its lettering `letters` times that of a small sheet (see `atOne`). */
export interface Part {
  id: string;
  draw(k: number, letters: number): Prim[];
  /** other ways of arranging it, for a sheet they suit better */
  other?: readonly ((k: number, letters: number) => Prim[])[];
}
export interface ComposeInput {
  design: Pick<Design, 'name' | 'units'>;
  parts: readonly Part[];
  papers: readonly PaperSize[];
  /** largest first */
  scales: readonly DrawingScale[];
  /** no smaller scale than this ratio while a larger one can be used, even if that takes more sheets */
  readable: number;
  title: (ids: readonly string[], n: number, of: number) => string;
  number: (n: number) => string;
  date: string;
  notice?: string;
  /** beside every drawing, at lettering size 1 */
  gapMm?: number;
  /** drawn at the foot of every sheet, such as a key: paper mm at lettering size 1, from its upper left corner */
  foot?: { heightMm: number; draw: (ids: readonly string[], widthMm: number, scale: DrawingScale, k: number) => Prim[] };
}
export interface Composed {
  sheets: Sheet[];
  /** which sheet each drawing is on, from 0 */
  on: Map<string, number>;
  /** where each drawing is on its sheet, paper mm */
  at: Map<string, Rect>;
}

const boxOfPrims = (ps: readonly Prim[]): Rect => {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of ps) {
    const q = primBox(p, 1);
    b.minX = Math.min(b.minX, q.minX);
    b.minY = Math.min(b.minY, q.minY);
    b.maxX = Math.max(b.maxX, q.maxX);
    b.maxY = Math.max(b.maxY, q.maxY);
  }
  return b;
};
/** Everything that much larger; lines keep their weight. */
export const magnified = (ps: readonly Prim[], by: number): Prim[] =>
  by === 1
    ? [...ps]
    : ps.map((p) =>
        p.t === 'text' ? { ...p, x: p.x * by, y: p.y * by, size: p.size * by } : p.t === 'line' ? { ...p, x1: p.x1 * by, y1: p.y1 * by, x2: p.x2 * by, y2: p.y2 * by } : { ...p, pts: p.pts.map((q) => ({ x: q.x * by, y: q.y * by })) },
      );

/** A drawing laid out for a small sheet, on any: made smaller by as much as everything is then made larger. */
export const atOne = (draw: (k: number) => Prim[]) => (k: number, letters: number): Prim[] => magnified(draw(k / letters), letters);

export interface Placed { i: number; x: number; y: number; w: number; h: number }
/**
 * Rectangles on pages of W × H, each at the highest, then leftmost place that is free (skyline). One that finds
 * room on an earlier page goes there, so that no page is left with a single small one. null: one does not fit at all.
 */
export function packRects(rects: readonly { w: number; h: number }[], W: number, H: number, gap: number): Placed[][] | null {
  if (rects.some((r) => r.w > W + 1e-6 || r.h > H + 1e-6)) return null;
  const pages: { put: Placed[]; sky: { x: number; y: number; w: number }[] }[] = [];
  for (const [i, r] of rects.entries()) {
    const [w, h] = [Math.min(r.w + gap, W + gap), r.h + gap];
    const place = (sky: { x: number; y: number; w: number }[]) => {
      let best: { x: number; y: number } | null = null;
      for (const s of sky) {
        if (s.x + w > W + gap + 1e-6) continue;
        const y = Math.max(...sky.filter((q) => q.x < s.x + w - 1e-6 && q.x + q.w > s.x + 1e-6).map((q) => q.y));
        if (y + h <= H + gap + 1e-6 && (!best || y < best.y - 1e-6)) best = { x: s.x, y };
      }
      return best;
    };
    let page = pages.find((p) => place(p.sky));
    if (!page) pages.push((page = { put: [], sky: [{ x: 0, y: 0, w: W + gap }] }));
    const at = place(page.sky)!;
    page.put.push({ i, ...at, w: r.w, h: r.h });
    const end = at.x + w;
    page.sky = [
      ...page.sky.flatMap((s) => [...(s.x < at.x - 1e-6 ? [{ x: s.x, y: s.y, w: Math.min(s.w, at.x - s.x) }] : []), ...(s.x + s.w > end + 1e-6 ? [{ x: Math.max(s.x, end), y: s.y, w: s.x + s.w - Math.max(s.x, end) }] : [])]),
      { x: at.x, y: at.y + h, w },
    ].sort((a, b) => a.x - b.x);
  }
  return pages.map((p) => p.put);
}

/** Sheets with these drawings on them. */
export function composeSheets(o: ComposeInput): Composed {
  const none: Composed = { sheets: [], on: new Map(), at: new Map() };
  if (!o.parts.length) return none;
  const papers = o.papers.flatMap((p) => (p.id.endsWith('-upright') || p.widthMm === p.heightMm ? [p] : [p, upright(p)]));
  const ways = Math.max(1, ...o.parts.map((p) => 1 + (p.other?.length ?? 0)));
  const made = new Map<string, { prims: Prim[]; box: Rect }[]>();
  const drawn = (ratio: number, L: number, way: number) => {
    const key = `${ratio}|${L}|${way}`;
    let x = made.get(key);
    if (!x)
      made.set(key, (x = o.parts.map((p) => {
        const prims = (way ? (p.other?.[way - 1] ?? p.draw) : p.draw)(1 / ratio, L);
        return { prims, box: boxOfPrims(prims) };
      })));
    return x;
  };
  type Choice = { paper: PaperSize; scale: DrawingScale; way: number; L: number; pages: Placed[][]; room: Rect; order: number[] };
  let best: { c: Choice; cost: number[] } | null = null;
  for (const [n, paper] of papers.entries()) {
    const L = lettersFor(paper);
    const room = chooseFrame(paper, L);
    const [W, H] = [room.maxX - room.minX, room.maxY - room.minY - (o.foot ? o.foot.heightMm * L : 0)];
    const gap = (o.gapMm ?? 9) * L;
    const single = new Set<number>();
    for (const [si, scale] of o.scales.entries())
      for (let way = 0; way < ways; way++) {
        const small = scale.ratio > o.readable ? 1 : 0;
        // all of them on one sheet at a larger scale already: a smaller one is no better
        if (single.has(way)) continue;
        // a smaller scale than can be read only when nothing else fits
        if (best && small > best.cost[0]!) continue;
        const sizes = drawn(scale.ratio, L, way).map(({ box: b }) => ({ w: b.maxX - b.minX, h: b.maxY - b.minY }));
        const asGiven = sizes.map((_, i) => i);
        for (const order of [asGiven, [...asGiven].sort((a, b) => sizes[b]!.h - sizes[a]!.h || a - b)]) {
          const pages = packRects(order.map((i) => sizes[i]!), W, H, gap);
          if (!pages) continue;
          if (pages.length === 1) single.add(way);
          // where none can be read easily, the largest comes before the number of sheets
          const cost = [small, small ? si : 0, pages.length, Math.round((pages.length * paper.widthMm * paper.heightMm) / 1000), si, order === asGiven ? 0 : 1, n, way];
          const at = best ? cost.findIndex((v, i) => v !== best!.cost[i]) : 0;
          if (!best || (at >= 0 && cost[at]! < best.cost[at]!)) best = { c: { paper, scale, way, L, pages, room, order }, cost };
        }
      }
  }
  // nothing fits even at the smallest scale: one to a sheet, as large as there is
  if (!best) throw new Error(`These drawings fit on no sheet: ${o.parts.map((p) => p.id).join(', ')}`);
  const { paper, scale, way, L, room, order } = best.c;
  const all = drawn(scale.ratio, L, way);
  const foot = o.foot ? o.foot.heightMm * L : 0;
  const [W, H] = [room.maxX - room.minX, room.maxY - room.minY - foot];
  const gap = (o.gapMm ?? 9) * L;
  const sizes = order.map((i) => ({ w: all[i]!.box.maxX - all[i]!.box.minX, h: all[i]!.box.maxY - all[i]!.box.minY }));
  // the same number of sheets, filled evenly: none is left with the last small drawing alone
  let pages = best.c.pages;
  if (pages.length > 1) {
    const area = (i: number) => (sizes[i]!.w + gap) * (sizes[i]!.h + gap);
    const total = sizes.reduce((t, _, i) => t + area(i), 0);
    const groups: number[][] = pages.map(() => []);
    let sum = 0;
    for (const i of sizes.keys()) {
      groups[Math.min(pages.length - 1, Math.floor(((sum + area(i) / 2) / total) * pages.length))]!.push(i);
      sum += area(i);
    }
    const even = groups.map((g) => ({ g, put: packRects(g.map((i) => sizes[i]!), W, H, gap) }));
    if (even.every((e) => e.g.length && e.put?.length === 1)) pages = even.map(({ g, put }) => put![0]!.map((p) => ({ ...p, i: g[p.i]! })));
  }
  const out: Composed = { sheets: [], on: new Map(), at: new Map() };
  for (const [n, put] of pages.entries()) {
    const ids = put.map((p) => order[p.i]!).sort((a, b) => a - b).map((i) => o.parts[i]!.id);
    const s = frameSheet(o.design, paper, L, scale, { title: o.title(ids, n, pages.length), number: o.number(n), date: o.date, notice: o.notice });
    // the free space goes between the drawings, up to a point, and evenly round them
    const [w, h] = [Math.max(...put.map((p) => p.x + p.w)), Math.max(...put.map((p) => p.y + p.h))];
    const stretch = (free: number, starts: number) => (starts > 1e-6 ? 1 + Math.min(free * 0.7, gap * 5) / starts : 1);
    const [fx, fy] = [stretch(W - w, Math.max(...put.map((p) => p.x))), stretch(H - h, Math.max(...put.map((p) => p.y)))];
    const [w2, h2] = [Math.max(...put.map((p) => p.x * fx + p.w)), Math.max(...put.map((p) => p.y * fy + p.h))];
    const [ox, oy] = [room.minX + Math.max(0, W - w2) / 2, room.minY + Math.max(0, H - h2) / 2];
    for (const p of put) {
      const { prims, box } = all[order[p.i]!]!;
      const [x, y] = [ox + p.x * fx, oy + p.y * fy];
      const id = o.parts[order[p.i]!]!.id;
      s.prims.push(...prims.map((q) => shifted(q, x - box.minX, y - box.minY)));
      out.on.set(id, n);
      out.at.set(id, { minX: x, minY: y, maxX: x + p.w, maxY: y + p.h });
    }
    if (o.foot) s.prims.push(...magnified(o.foot.draw(ids, W / L, scale, 1 / (scale.ratio * L)), L).map((q) => shifted(q, room.minX, room.maxY - foot)));
    out.sheets.push(s);
  }
  return out;
}
