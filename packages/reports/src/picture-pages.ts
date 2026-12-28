/**
 * Pages of pictures (owner directive 2026-12-28, section 5): the first one over a whole page, the others in rows of
 * even height that fill theirs, never one small picture alone. Nothing is stretched or cut.
 */
export interface PlacedPicture { i: number; x: number; y: number; w: number; h: number }
/** at most this many on a page after the first */
export const PICTURES_A_PAGE = 4;

/** Rows that fill the width, or the height where that comes first; the arrangement in which the pictures cover the most. */
function onePage(list: readonly { i: number; a: number }[], W: number, H: number, gap: number, caption: number): { put: PlacedPicture[]; covers: number } {
  let best: { put: PlacedPicture[]; covers: number } | null = null;
  const n = list.length;
  // every way to break them into rows, in order
  for (let bits = 0; bits < 2 ** (n - 1); bits++) {
    const rows: (typeof list)[number][][] = [[list[0]!]];
    for (let k = 1; k < n; k++) if (bits & (1 << (k - 1))) rows.push([list[k]!]); else rows.at(-1)!.push(list[k]!);
    const high = rows.map((r) => (W - gap * (r.length - 1)) / r.reduce((t, p) => t + p.a, 0));
    const free = H - rows.length * caption - (rows.length - 1) * gap;
    if (free <= 0) continue;
    // a low row keeps the width; the high ones share what is left
    let most = Math.max(...high);
    for (let lo = 0, hi = most, t = 0; t < 40; t++) {
      most = (lo + hi) / 2;
      if (high.reduce((s, h) => s + Math.min(h, most), 0) > free) hi = most; else lo = most;
      if (t === 39) most = lo;
    }
    const put: PlacedPicture[] = [];
    const used = high.reduce((s, h) => s + Math.min(h, most), 0) + rows.length * caption;
    // what is free goes between the rows and round them
    const between = gap + Math.min(30, Math.max(0, H - used - (rows.length - 1) * gap) / (rows.length + 1));
    let y = Math.max(0, H - used - (rows.length - 1) * between) / 2;
    for (const [k, r] of rows.entries()) {
      const h = Math.min(high[k]!, most);
      const wide = r.reduce((t, p) => t + p.a * h, 0);
      const apart = r.length > 1 ? Math.min(60, (W - wide) / (r.length - 1)) : 0;
      let x = (W - wide - apart * (r.length - 1)) / 2;
      for (const p of r) {
        put.push({ i: p.i, x, y: y + caption, w: p.a * h, h });
        x += p.a * h + apart;
      }
      y += h + caption + between;
    }
    const covers = put.reduce((t, p) => t + p.w * p.h, 0) / (W * H);
    if (!best || covers > best.covers + 1e-6) best = { put, covers };
  }
  return best ?? { put: [], covers: 0 };
}

/** Pages of W × H for pictures of these shapes (width over height), in their order. `caption`: the height over each for its name. */
export function picturePages(shapes: readonly number[], W: number, H: number, gap: number, caption: number): PlacedPicture[][] {
  if (!shapes.length) return [];
  const all = shapes.map((a, i) => ({ i, a }));
  if (all.length <= 2) return [onePage(all, W, H, gap, caption).put];
  const [first, ...rest] = all;
  const pages = Math.ceil(rest.length / PICTURES_A_PAGE);
  // the fewest pages, and of the ways to share them out the one whose emptiest page is fullest
  let best: { worst: number; sum: number; put: PlacedPicture[][] } | null = null;
  const share = (from: number, left: number, put: PlacedPicture[][], worst: number, sum: number) => {
    if (!left) {
      if (from === rest.length && (!best || worst > best.worst + 1e-6 || (worst > best.worst - 1e-6 && sum > best.sum))) best = { worst, sum, put };
      return;
    }
    for (let n = 1; n <= Math.min(PICTURES_A_PAGE, rest.length - from); n++) {
      if (rest.length - from - n > (left - 1) * PICTURES_A_PAGE) continue;
      const p = onePage(rest.slice(from, from + n), W, H, gap, caption);
      share(from + n, left - 1, [...put, p.put], Math.min(worst, p.covers), sum + p.covers);
    }
  };
  share(0, pages, [], Infinity, 0);
  return [onePage([first!], W, H, gap, caption).put, ...best!.put];
}
