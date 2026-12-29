/**
 * Clear sizes of rooms as dimension lines (directive 2026-12-27 part 2: finished interior dimensions on the plans).
 * A room that is not a rectangle has one line for each of its different widths and depths.
 */
import type { Pt, Rect } from '@contain3r/geometry';
import { primBox, textWidthMm, type Prim } from '@contain3r/render2d';

export interface RoomSpan {
  /** direction it is measured in */
  axis: 'x' | 'y';
  from: number;
  to: number;
  /** where across the room it holds, plan mm */
  low: number;
  high: number;
}

/** a strip narrower than this between two parts of a room is a way through, not a part with a size of its own */
const STRIP_MM = 600;

/** Every different clear width (axis x) and depth (axis y) of an outline made of rectangles. */
export function roomSpans(rects: readonly Rect[]): RoomSpan[] {
  return (['x', 'y'] as const).flatMap((axis) => {
    const turned = rects.map((r) => (axis === 'x' ? { a: r.minX, b: r.maxX, c: r.minY, d: r.maxY } : { a: r.minY, b: r.maxY, c: r.minX, d: r.maxX }));
    const cuts = [...new Set(turned.flatMap((r) => [r.c, r.d]))].sort((p, q) => p - q);
    const out: RoomSpan[] = [];
    cuts.slice(1).forEach((high, i) => {
      const low = cuts[i]!;
      if (high - low < 1) return;
      const mid = (low + high) / 2;
      const row: { from: number; to: number }[] = [];
      for (const r of turned.filter((q) => q.c < mid && q.d > mid).sort((p, q) => p.a - q.a)) {
        const last = row.at(-1);
        if (last && r.a <= last.to + 1) last.to = Math.max(last.to, r.b);
        else row.push({ from: r.a, to: r.b });
      }
      for (const s of row) {
        const same = out.find((x) => Math.abs(x.from - s.from) < 1 && Math.abs(x.to - s.to) < 1 && Math.abs(x.high - low) < 1);
        if (same) same.high = high;
        else out.push({ axis, ...s, low, high });
      }
    });
    // a size that comes back further along is said once, where it holds longest
    const once = out.sort((p, q) => q.high - q.low - (p.high - p.low)).filter((s, i) => !out.slice(0, i).some((x) => Math.abs(x.from - s.from) < 1 && Math.abs(x.to - s.to) < 1));
    const wide = once.filter((s) => s.high - s.low >= STRIP_MM);
    return wide.length ? wide : once.slice(0, 1);
  });
}

const SIZE = 1.8;
const TICK = 1.1;
/** where across its part of the room a line is tried, the middle last: the name of the room is there */
const PLACES = [0.25, 0.75, 0.15, 0.85, 0.35, 0.65, 0.5];

/** The name of a room on the paper, about as the plan writes it: two lines, the first a little larger. */
function nameBox(lines: readonly string[], at: Pt, letters: number): Rect {
  const w = Math.max(...lines.map((s, i) => textWidthMm(s, (i ? 2 : 2.4) * letters, !i))) / 2 + 0.8;
  const h = 3.2 * letters;
  return { minX: at.x - w, maxX: at.x + w, minY: at.y - h, maxY: at.y + h };
}

/**
 * The lines on the paper, each with its size over it, clear of each other's lettering and of the name of the room;
 * in a room as narrow as its name a line is broken at it. They cross stairs only where there is no other place. `letters`: size of the lettering of the sheet.
 */
export function spanLines(spans: readonly RoomSpan[], P: (x: number, y: number) => Pt, say: (mm: number) => string, letters: number, name: { lines: readonly string[]; at: Pt }, stairs: readonly Rect[] = []): Prim[] {
  const steps = stairs.map((r) => { const [a, b] = [P(r.minX, r.minY), P(r.maxX, r.maxY)]; return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y }; });
  const label = nameBox(name.lines, P(name.at.x, name.at.y), letters);
  const out: Prim[] = [];
  const texts: Rect[] = [];
  const lines: Rect[] = [];
  const hits = (a: Rect, bs: readonly Rect[]) => bs.some((b) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY);
  for (const s of [...spans].sort((a, b) => b.to - b.from - (a.to - a.from))) {
    const size = say(s.to - s.from);
    const tries = [0.5, 0.25, 0.75].flatMap((along) => PLACES.map((f) => {
      const at = s.low + (s.high - s.low) * f;
      const [p, q] = s.axis === 'x' ? [P(s.from, at), P(s.to, at)] : [P(at, s.from), P(at, s.to)];
      const long = s.axis === 'x' ? q.x - p.x : q.y - p.y;
      const text: Prim = s.axis === 'x' ? { t: 'text', x: p.x + (q.x - p.x) * along, y: p.y - 0.8, text: size, size: SIZE, anchor: 'middle' } : { t: 'text', x: p.x - 0.8, y: p.y + (q.y - p.y) * along, text: size, size: SIZE, anchor: 'middle', rot: -90 };
      const box = primBox(text, letters);
      const line = { minX: p.x - 0.1, maxX: q.x + 0.1, minY: p.y - 0.1, maxY: q.y + 0.1 };
      return { p, q, text, box, line, past: !hits(line, [label]), beside: !hits(line, steps) && !hits(box, steps), clear: textWidthMm(size, SIZE * letters) <= long - 2 && !hits(box, [label]) && !hits(box, texts) && !hits(box, lines) && !hits(line, texts) && (s.axis === 'x' ? box.minX > p.x + 1 && box.maxX < q.x - 1 : box.minY > p.y + 1 && box.maxY < q.y - 1) };
    }));
    // a size without a clear place is left to the text of the room, not drawn over another
    const t = tries.find((x) => x.clear && x.past && x.beside) ?? tries.find((x) => x.clear && x.past) ?? tries.find((x) => x.clear);
    if (!t) continue;
    texts.push(t.box);
    lines.push(t.line);
    const pieces = t.past ? [[t.p, t.q]] : s.axis === 'x' ? [[t.p, { x: label.minX, y: t.p.y }], [{ x: label.maxX, y: t.p.y }, t.q]] : [[t.p, { x: t.p.x, y: label.minY }], [{ x: t.p.x, y: label.maxY }, t.q]];
    for (const [a, b] of pieces) if (b!.x - a!.x + b!.y - a!.y > 0.2) out.push({ t: 'line', x1: a!.x, y1: a!.y, x2: b!.x, y2: b!.y, w: 0.18 });
    for (const e of [t.p, t.q]) out.push({ t: 'line', x1: e.x - TICK, y1: e.y + TICK, x2: e.x + TICK, y2: e.y - TICK, w: 0.25 });
    out.push(t.text);
  }
  return out;
}
