/**
 * Sheet goods bought by the sheet layout (MATERIAL-ESTIMATING.md §10, purchase step).
 *
 * The takeoff gives gypsum board as an area with a flat waste allowance. When the design's sheet
 * layout is known for every boarded surface, the editor sends the sheet count per stock size
 * with the item (`MatchItem.sheetLayout`). An offer is then bought by the count for ITS sheet
 * size, instead of area ÷ coverage:
 *
 * - the size comes from the product's own `width` and `length` (or `height`) specifications,
 *   either way round, within 3 mm of a laid-out size; a product without both, with conflicting
 *   claims, or of a size that was not laid out keeps the area method, with a note saying why;
 * - sold per sheet (ea, sheet, piece, board): one sell unit is one sheet unless a sheet, piece or
 *   board offer states a count (`contains` in ea); sold per bundle, carton or pallet: only with a stated count;
 *   sold by area (sf): the sheets' area; anything else keeps the area method.
 *
 * The layout's offcut waste replaces the flat allowance (no second allowance is added). Nothing
 * here prices anything: the purchase step prices the packs as usual.
 */
import type { Candidate } from './compare.js';
import { numericSpec } from './product.js';
import type { Offer } from './price.js';
import { convert, type Quantity } from './units.js';

export interface SheetCount {
  /** e.g. "4 × 12 ft" */
  label: string;
  widthMm: number;
  lengthMm: number;
  sheets: number;
  /** the layout reached the area lower bound (no layout uses fewer sheets) */
  proven: boolean;
  /** sheets the project has already: `sheets` is without them */
  atHand?: number;
}

export interface SheetLayoutInput {
  /** sheet count per laid-out stock size */
  sizes: SheetCount[];
  /** the layout's recommended size label, for display */
  recommended?: string;
}

export interface SheetUse {
  label: string;
  sheets: number;
  proven: boolean;
  /** sheets per sell unit */
  perPack: number;
}

const SIZE_TOL_MM = 3;
const PER_SHEET_UNITS = new Set(['ea', 'sheet', 'piece', 'board']);
const COUNTED_UNITS = new Set(['bundle', 'carton', 'pallet', 'case']);

/** The product's sheet size from its own specifications, or why it has none. */
export function sheetSizeOf(product: Candidate['product']): { widthMm: number; lengthMm: number } | { none: string } {
  const w = numericSpec(product, 'width', 'mm');
  const l = numericSpec(product, 'length', 'mm') ?? numericSpec(product, 'height', 'mm');
  if (!w || !l) return { none: 'the product records no sheet width and length' };
  if ('conflict' in w || 'conflict' in l) return { none: 'the product’s size claims conflict' };
  return { widthMm: Math.min(w.value, l.value), lengthMm: Math.max(w.value, l.value) };
}

/** Sheets in one sell unit of the offer, or null when the offer does not say. */
function sheetsPerPack(offer: Offer): number | null {
  const s = offer.sellUnit;
  if (s.unit === 'ea') return 1; // the purchase step reads one 'ea' as one, whatever it contains
  const count = s.contains ? convert(s.contains.value, s.contains.unit, 'ea') : null;
  if (PER_SHEET_UNITS.has(s.unit)) return count ?? (s.contains ? null : 1);
  if (COUNTED_UNITS.has(s.unit)) return count;
  return null;
}

export type SheetRequirement =
  | { use: SheetUse; required: Quantity; offer: Offer; note: string }
  | { note: string };

/**
 * What to buy of one candidate under the sheet layout: a quantity (and the offer as the purchase
 * step should read it), or a note why the area quantity stands.
 */
export function sheetRequirement(layout: SheetLayoutInput, c: Candidate): SheetRequirement {
  const size = sheetSizeOf(c.product);
  if ('none' in size) return { note: `bought by area: ${size.none}` };
  const hit = layout.sizes.find(
    (z) => Math.abs(Math.min(z.widthMm, z.lengthMm) - size.widthMm) <= SIZE_TOL_MM && Math.abs(Math.max(z.widthMm, z.lengthMm) - size.lengthMm) <= SIZE_TOL_MM,
  );
  const mm = `${Math.round(size.widthMm)} × ${Math.round(size.lengthMm)} mm`;
  if (!hit) return { note: `bought by area: the product’s ${mm} sheet is not one of the laid-out sizes` };
  const how = `sheet layout: ${hit.sheets} sheets of ${hit.label} (${hit.proven ? 'proven: no layout uses fewer' : 'heuristic'}); the layout’s offcuts replace the flat waste allowance${hit.atHand ? `; ${hit.atHand} at hand ${hit.atHand === 1 ? 'is' : 'are'} not bought` : ''}`;
  const s = c.offer.sellUnit;
  const per = sheetsPerPack(c.offer);
  if (per !== null && per > 0) {
    // one sell unit = `per` sheets: state it as content so the purchase step counts packs
    const offer: Offer = { ...c.offer, sellUnit: { ...s, contains: { value: per, unit: 'ea' } } };
    return { use: { label: hit.label, sheets: hit.sheets, proven: hit.proven, perPack: per }, required: { value: hit.sheets, unit: 'ea' }, offer, note: how };
  }
  const areaSf = convert(hit.sheets * hit.widthMm * hit.lengthMm, 'mm2', 'sf');
  if (s.unit === 'sf' && areaSf !== null)
    return { use: { label: hit.label, sheets: hit.sheets, proven: hit.proven, perPack: 1 }, required: { value: areaSf, unit: 'sf' }, offer: c.offer, note: `${how}; sold by area: ${hit.sheets} sheets’ area` };
  return { note: `bought by area: one ${s.unit} states no sheet count` };
}
