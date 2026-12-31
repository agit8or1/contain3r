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
export type BoardCutting = Partial<Record<BoardCut, number>>;
/** The owner's own value, or that of the program. */
export const boardCut = (d: { boardCutting?: BoardCutting }, k: BoardCut): number => d.boardCutting?.[k] ?? BOARD_CUTS[k].usual;

/** Read them from a file: what is not understood is left out and named; null when nothing is left. */
export function parseBoardCutting(raw: unknown): { cutting: BoardCutting | null; bad: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { cutting: null, bad: ['boardCutting'] };
  const cutting: BoardCutting = {};
  const bad: string[] = [];
  for (const [k, v] of Object.entries(raw)) {
    const at = Object.hasOwn(BOARD_CUTS, k) ? BOARD_CUTS[k as BoardCut].limits : null;
    if (at && typeof v === 'number' && v >= at[0] && v <= at[1]) cutting[k as BoardCut] = v;
    else bad.push(`boardCutting.${k.slice(0, 40)}`);
  }
  return { cutting: Object.keys(cutting).length ? cutting : null, bad };
}
