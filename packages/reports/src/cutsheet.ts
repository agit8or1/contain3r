/**
 * Cutting diagrams for the build plans: how pieces are cut from lengths of trim and framing, and where each piece of
 * board goes and which sheet it is cut from. The same layouts that count the stock, drawn to scale; what is alike is
 * drawn once.
 */
import { bestCuts, type BoardSurface, type SheetSize, type StockResult } from '@contain3r/engine';
import { atOne, textWidthMm, type Part, type Prim } from '@contain3r/render2d';
import { box, text } from './sheetparts.js';

const NEW = '#fef3c7';
const OFFCUT = '#d1fae5';
const REST = '#e5e7eb';
const PLAIN = '#ffffff';
/** paper mm at lettering size 1 */
const BAR = 4;
const STEP = 5.6;
const SIZE = 2;
/** bars in one drawing: longer lists go on in another */
const MOST_BARS = 24;
type Len = (mm: number) => string;

/** words in a box when they fit in it, across or turned; else nothing */
const inside = (s: string, x0: number, y0: number, x1: number, y1: number): Prim[] => {
  const [w, h] = [x1 - x0, y1 - y0];
  const need = textWidthMm(s, SIZE) + 0.8;
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  if (need <= w && SIZE + 0.6 <= h) return [text(x, y + SIZE * 0.35, s, SIZE)];
  if (need <= h && SIZE + 0.6 <= w) return [{ t: 'text', x: x + SIZE * 0.35, y, text: s, size: SIZE, anchor: 'middle', rot: -90 }];
  return [];
};

/** Bars of one stock length, equal ones once with their number, in the order of the cut list. */
export function stickParts(id: string, label: string, r: StockResult, len: Len): Part[] {
  const bars = new Map<string, { n: number; cuts: readonly number[] }>();
  for (const s of r.cutList) {
    const cuts = s.cuts.map((c) => c.lengthMm);
    const k = cuts.map((c) => Math.round(c)).join('+');
    bars.set(k, { n: (bars.get(k)?.n ?? 0) + 1, cuts });
  }
  const all = [...bars.values()];
  const pages = Math.ceil(all.length / MOST_BARS);
  return Array.from({ length: pages }, (_, p): Part => ({
    id: `${id}:${p}`,
    draw: atOne((k) => {
      const out: Prim[] = [text(0, 0, `${label}, ${r.stock.label}${pages > 1 ? ` (${p + 1} of ${pages})` : ''}`, 2.4, 'start', true)];
      const W = r.stock.lengthMm * k;
      const left = 9;
      all.slice(p * MOST_BARS, (p + 1) * MOST_BARS).forEach((b, i) => {
        const y = 2 + i * STEP;
        out.push(text(0, y + BAR / 2 + SIZE * 0.35, `${b.n} ×`, SIZE, 'start'), box(left, y, left + W, y + BAR, 0.18, REST));
        let x = left;
        for (const c of b.cuts) {
          const to = Math.min(left + W, x + c * k);
          out.push(box(x, y, to, y + BAR, 0.25, PLAIN), ...inside(len(c), x, y, to, y + BAR));
          x = to;
        }
      });
      return out;
    }),
  }));
}

/** The boards of every surface, seen from the room (floors from above); surfaces cut the same way once. */
export function boardParts(id: string, surfaces: readonly BoardSurface[], size: SheetSize, len: Len, kerfMm = 0): Part[] {
  const alike = new Map<string, { s: BoardSurface; n: number }>();
  for (const s of surfaces) {
    const k = `${s.kind}:${Math.round(s.runMm)}x${Math.round(s.acrossMm)}:${bestCuts(s, size, kerfMm).pieces.map((p) => Math.round(p.x)).join()}`;
    const had = alike.get(k);
    if (had) had.n++;
    else alike.set(k, { s, n: 1 });
  }
  return [...alike.values()].map(({ s, n }): Part => {
    const cuts = bestCuts(s, size, kerfMm);
    return {
      id: `${id}:${s.id}`,
      draw: atOne((k) => {
        const [W, H] = [s.runMm * k, s.acrossMm * k];
        const out: Prim[] = [
          text(0, 0, `${s.label[0]!.toUpperCase()}${s.label.slice(1)}${n > 1 ? ` (+ ${n - 1} alike)` : ''}`, 2.4, 'start', true),
          text(0, 3.4, `${len(s.runMm)} × ${len(s.acrossMm)}, ${cuts.sheets} sheets${n > 1 ? ' each' : ''}`, SIZE, 'start'),
        ];
        const top = 5.4;
        for (const p of cuts.pieces) {
          const [x0, x1, y0, y1] = [p.x * k, (p.x + p.w) * k, top + H - (p.y + p.h) * k, top + H - p.y * k];
          out.push(box(x0, y0, x1, y1, 0.18, p.cut === 'offcut' ? OFFCUT : p.cut === 'new' ? NEW : PLAIN), ...inside(`${p.sheet}${p.ripped ? '*' : ''}`, x0, y0, x1, y1));
        }
        out.push(box(0, top, W, top + H, 0.5));
        return out;
      }),
    };
  });
}
export const CUT_KEY = [
  'Lengths: every bar is one piece of stock, cut from left to right; the number before it says how many are cut that way. What is left over is grey. A size that does not fit in its piece is in the cut list.',
  'Boards: the number in a piece is the sheet it is cut from, counted anew on each surface; * is ripped to width. White is a whole length, yellow is cut from a new sheet, green from what an earlier cut left over. Walls are seen from the room, floors from above.',
] as const;
