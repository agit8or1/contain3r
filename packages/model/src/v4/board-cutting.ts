/**
 * How the owner wants boards cut (brief of 2026-12-31, section 20): the narrowest piece, and the shortest offcut worth
 * keeping. Both are planning values; the maker's instructions for a board come first. Kept with the project; the
 * drawing does not change, the cutting lists and the number of sheets do.
 */
export const BOARD_CUTS = {
  leastMm: { label: 'Narrowest piece of board to cut', usual: 152.4, limits: [50, 600] },
  keepMm: { label: 'Shortest offcut to keep and use again', usual: 304.8, limits: [100, 1220] },
} as const;
export type BoardCut = keyof typeof BOARD_CUTS;
/** sheets a project can have at hand, by the id of their size (engine: SHEET_SIZES), and the most of one size */
export const STOCK_SIZES = ['4x8', '4x9', '4x10', '4x12', '1200x2400', '1200x2700', '1200x3000'] as const;
export type StockSize = (typeof STOCK_SIZES)[number];
export const MOST_AT_HAND = 9999;
export interface BoardCutting extends Partial<Record<BoardCut, number>> {
  /** offcuts of one wall or ceiling are used on the others too; absent: on the same one only */
  share?: true;
  /** whole sheets of gypsum board there already: they are not bought */
  have?: Partial<Record<StockSize, number>>;
}
/** The owner's own value, or that of the program. */
export const boardCut = (d: { boardCutting?: BoardCutting }, k: BoardCut): number => d.boardCutting?.[k] ?? BOARD_CUTS[k].usual;

/** Read them from a file: what is not understood is left out and named; null when nothing is left. */
export function parseBoardCutting(raw: unknown): { cutting: BoardCutting | null; bad: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { cutting: null, bad: ['boardCutting'] };
  const cutting: BoardCutting = {};
  const bad: string[] = [];
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'share' && v === true) {
      cutting.share = true;
      continue;
    }
    if (k === 'have' && v && typeof v === 'object' && !Array.isArray(v)) {
      const have: BoardCutting['have'] = {};
      for (const [size, n] of Object.entries(v)) {
        if ((STOCK_SIZES as readonly string[]).includes(size) && typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= MOST_AT_HAND) have[size as StockSize] = n;
        else bad.push(`boardCutting.have.${size.slice(0, 40)}`);
      }
      if (Object.keys(have).length) cutting.have = have;
      continue;
    }
    const at = Object.hasOwn(BOARD_CUTS, k) ? BOARD_CUTS[k as BoardCut].limits : null;
    if (at && typeof v === 'number' && v >= at[0] && v <= at[1]) cutting[k as BoardCut] = v;
    else bad.push(`boardCutting.${k.slice(0, 40)}`);
  }
  return { cutting: Object.keys(cutting).length ? cutting : null, bad };
}
