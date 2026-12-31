/** How a length is divided into pieces of stock without leaving a sliver at the end. */
const IN = 25.4;
const TOL_MM = 1;
/**
 * The narrowest piece of board that is cut (6 in): a thinner one breaks, and has nothing to be fastened to.
 * A planning value of this program, not a maker's rule.
 */
export const MIN_PIECE_MM = 6 * IN;

/**
 * How `span` is divided into pieces of at most `stock`: full ones, and the rest. Where the rest would be
 * thinner than `least`, it and the piece before it share what they cover. A span that is itself thinner
 * than `least` stays one piece: what has to be covered is never left out.
 */
export function shares(span: number, stock: number, least = MIN_PIECE_MM): number[] {
  if (!(span > TOL_MM) || !(stock > TOL_MM)) return [];
  const n = Math.ceil((span - TOL_MM) / stock);
  const out = Array.from({ length: n }, (_, i) => Math.min(stock, span - i * stock));
  const last = out[n - 1]!;
  if (n > 1 && last < Math.min(least, stock / 2) - 1e-6) out[n - 2] = out[n - 1] = (stock + last) / 2;
  return out;
}

/** How a span is cut, and how many of its joints have nothing behind them. */
export interface Division {
  parts: number[];
  /** joints away from every place given; 0 when none is given, for then nothing is known */
  loose: number;
}

/**
 * As `shares`, with every joint at one of `at`, the places along the span where there is something to fasten both
 * boards to. Each piece goes as far as its stock reaches. Where no place is in reach the piece is cut as if none
 * were known, and that joint is counted: it needs backing of its own. `first` limits the first piece.
 */
export function sharesAt(span: number, stock: number, at: readonly number[], least = MIN_PIECE_MM, first = stock): Division {
  if (!(span > TOL_MM) || !(stock > TOL_MM)) return { parts: [], loose: 0 };
  const parts: number[] = [];
  let loose = 0;
  let from = 0;
  while (span - from > stock + TOL_MM) {
    const reach = from + (from ? stock : Math.min(stock, first));
    const near = at.filter((p) => p >= from + least && p <= reach + 0.1);
    const kept = near.filter((p) => span - p >= least);
    let to = kept.length ? Math.max(...kept) : near.length ? Math.max(...near) : 0;
    if (!to) {
      to = Math.max(from + Math.min(least, stock / 2), Math.min(reach, span - Math.min(least, stock / 2)));
      loose++;
    }
    parts.push(to - from);
    from = to;
  }
  parts.push(span - from);
  return { parts, loose };
}
export const jointsOf = (parts: readonly number[]): number[] => parts.slice(0, -1).reduce<number[]>((j, p) => [...j, (j.at(-1) ?? 0) + p], []);
/** joints of `a` and `b` lie at least this far apart; Infinity where one of them has none */
export const apart = (a: readonly number[], b: readonly number[]): number => Math.min(Infinity, ...a.flatMap((x) => b.map((y) => Math.abs(x - y))));
