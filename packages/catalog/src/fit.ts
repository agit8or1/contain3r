/**
 * Does a product fit a design opening? Compares SOURCED product dimensions with the opening as
 * drawn. Never resizes anything: a mismatch is an issue with explicit choices for the user.
 *
 * The design opening (width × height of a hosted opening) is treated as the rough opening the
 * wall provides. Products are matched on their stated rough-opening size when the source gives
 * one; otherwise only "the unit itself is too large" can be decided.
 */
import { numericSpec, type Product } from './product.js';

export type FitStatus = 'fits' | 'opening-larger' | 'too-large' | 'unknown';
export interface FitResult {
  status: FitStatus;
  /** what was compared, in mm */
  opening: { widthMm: number; heightMm: number };
  product: { widthMm: number | null; heightMm: number | null; basis: 'rough-opening' | 'unit-size' | 'none' };
  deltas: { widthMm: number | null; heightMm: number | null };
  toleranceMm: number;
  message: string;
  /** choices offered to the user; nothing happens until one is chosen */
  options: ('choose-another-product' | 'change-opening-size' | 'accept-with-filler')[];
}

/** Default matching tolerance: 1/8 in. A visible, editable policy value, not a building rule. */
export const DEFAULT_FIT_TOLERANCE_MM = 3.175;

export function checkFit(p: Pick<Product, 'specs'>, opening: { widthMm: number; heightMm: number }, toleranceMm = DEFAULT_FIT_TOLERANCE_MM): FitResult {
  const get = (k: string) => {
    const v = numericSpec(p, k, 'mm');
    return v && 'value' in v ? v.value : null;
  };
  const conflict = (k: string) => {
    const v = numericSpec(p, k, 'mm');
    return !!v && 'conflict' in v;
  };
  const roW = get('rough-opening-width');
  const roH = get('rough-opening-height');
  const uW = get('width');
  const uH = get('height');
  const base = { opening, toleranceMm };
  if (['rough-opening-width', 'rough-opening-height', 'width', 'height'].some(conflict))
    return { ...base, status: 'unknown', product: { widthMm: roW ?? uW, heightMm: roH ?? uH, basis: 'none' }, deltas: { widthMm: null, heightMm: null }, message: 'the product sources disagree on its size; verify before selecting', options: ['choose-another-product'] };
  if (roW !== null && roH !== null) {
    const dW = opening.widthMm - roW;
    const dH = opening.heightMm - roH;
    const r = (v: number) => Math.round(v * 10) / 10;
    let status: FitStatus;
    let message: string;
    if (dW < -toleranceMm || dH < -toleranceMm) {
      status = 'too-large';
      message = `the product needs a rough opening of ${r(roW)} × ${r(roH)} mm; the opening is ${r(opening.widthMm)} × ${r(opening.heightMm)} mm`;
    } else if (dW > toleranceMm || dH > toleranceMm) {
      status = 'opening-larger';
      message = `the opening is larger than the product's rough opening by ${r(Math.max(0, dW))} × ${r(Math.max(0, dH))} mm; it needs filler framing or a smaller opening`;
    } else {
      status = 'fits';
      message = `rough opening matches within ${toleranceMm} mm`;
    }
    const options: FitResult['options'] = status === 'fits' ? [] : status === 'too-large' ? ['choose-another-product', 'change-opening-size'] : ['choose-another-product', 'change-opening-size', 'accept-with-filler'];
    return { ...base, status, product: { widthMm: roW, heightMm: roH, basis: 'rough-opening' }, deltas: { widthMm: dW, heightMm: dH }, message, options };
  }
  if (uW !== null && uH !== null) {
    const dW = opening.widthMm - uW;
    const dH = opening.heightMm - uH;
    if (dW < -toleranceMm || dH < -toleranceMm)
      return { ...base, status: 'too-large', product: { widthMm: uW, heightMm: uH, basis: 'unit-size' }, deltas: { widthMm: dW, heightMm: dH }, message: 'the unit itself is larger than the opening', options: ['choose-another-product', 'change-opening-size'] };
    return { ...base, status: 'unknown', product: { widthMm: uW, heightMm: uH, basis: 'unit-size' }, deltas: { widthMm: dW, heightMm: dH }, message: 'the source gives the unit size but not the rough opening; check the installation instructions', options: ['choose-another-product'] };
  }
  return { ...base, status: 'unknown', product: { widthMm: null, heightMm: null, basis: 'none' }, deltas: { widthMm: null, heightMm: null }, message: 'no sourced dimensions for this product', options: ['choose-another-product'] };
}
