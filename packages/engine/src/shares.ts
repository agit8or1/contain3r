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
