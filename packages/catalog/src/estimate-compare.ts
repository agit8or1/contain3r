/**
 * Pricing update controls (data-sources directive item 12): a frozen estimate and a check of
 * current prices against it. Only approved products form estimate lines (matching.ts); the
 * comparison never fills a missing price with an old one — it reports it as missing.
 */
import type { MatchResult } from './matching.js';
import type { PriceSource } from './price.js';

export interface FrozenLine {
  itemKey: string;
  label: string;
  productId: string;
  offerId: string;
  productName: string;
  supplierName?: string;
  quantity: number;
  unit: string;
  packs: number | null;
  sellUnit: string;
  packPriceCents: number | null;
  extendedCents: number | null;
  priceSource?: PriceSource;
  observationId?: string;
  observedAt?: string;
}

export interface FrozenEstimate {
  frozenAt: string;
  zip?: string;
  totalCents: number | null;
  lines: Record<string, FrozenLine>;
}

/** Freeze the approved lines of a matching result (suggestions are never frozen). */
export function freezeEstimate(results: readonly (MatchResult & { approved: (MatchResult['approved'] & { supplierName?: string }) | null })[], at: Date, zip?: string): FrozenEstimate {
  const lines: Record<string, FrozenLine> = {};
  for (const r of results) {
    const a = r.approved;
    if (!a || (r.status !== 'approved' && r.status !== 'approved-problem')) continue;
    lines[r.itemKey] = {
      itemKey: r.itemKey,
      label: r.label,
      productId: a.productId,
      offerId: a.offerId,
      productName: a.productName,
      ...(a.supplierName ? { supplierName: a.supplierName } : {}),
      quantity: r.quantity,
      unit: r.unit,
      packs: a.packs,
      sellUnit: a.sellUnit,
      packPriceCents: a.packPriceCents,
      extendedCents: a.extendedCents,
      ...(a.price ? { priceSource: a.price.source, observationId: a.price.observationId, observedAt: a.price.observedAt } : {}),
    };
  }
  const priced = Object.values(lines).filter((l) => l.extendedCents !== null);
  return { frozenAt: at.toISOString(), ...(zip ? { zip } : {}), totalCents: priced.length ? priced.reduce((s, l) => s + l.extendedCents!, 0) : null, lines };
}

export type LineChange = 'unchanged' | 'up' | 'down' | 'quantity' | 'product' | 'now-missing' | 'now-priced' | 'still-missing' | 'new' | 'removed';

export interface LineComparison {
  itemKey: string;
  label: string;
  change: LineChange;
  before: FrozenLine | null;
  after: FrozenLine | null;
  /** after − before, when both are priced */
  deltaCents: number | null;
  /** pack price change, when the same offer is priced both times */
  packDeltaCents: number | null;
}

export interface EstimateComparison {
  frozenAt: string;
  lines: LineComparison[];
  summary: {
    compared: number;
    unchanged: number;
    up: number;
    down: number;
    /** a different approved product or offer, or a different quantity */
    changed: number;
    missing: number;
    newlyPriced: number;
    added: number;
    removed: number;
    beforeCents: number | null;
    afterCents: number | null;
    /** change over lines priced both times (missing lines are excluded and counted) */
    deltaCents: number;
  };
}

/** Compare the current approved lines with a frozen estimate. */
export function compareWithFrozen(frozen: FrozenEstimate, current: FrozenEstimate): EstimateComparison {
  const keys = [...new Set([...Object.keys(frozen.lines), ...Object.keys(current.lines)])].sort();
  const lines: LineComparison[] = keys.map((k) => {
    const b = frozen.lines[k] ?? null;
    const a = current.lines[k] ?? null;
    const label = (a ?? b)!.label;
    const base = { itemKey: k, label, before: b, after: a, deltaCents: null, packDeltaCents: null };
    if (!b) return { ...base, change: 'new' };
    if (!a) return { ...base, change: 'removed' };
    const bp = b.extendedCents !== null;
    const ap = a.extendedCents !== null;
    if (!bp && !ap) return { ...base, change: 'still-missing' };
    if (bp && !ap) return { ...base, change: 'now-missing' };
    if (!bp && ap) return { ...base, change: 'now-priced' };
    const deltaCents = a.extendedCents! - b.extendedCents!;
    const sameOffer = a.offerId === b.offerId && a.productId === b.productId;
    const packDeltaCents = sameOffer && a.packPriceCents !== null && b.packPriceCents !== null ? a.packPriceCents - b.packPriceCents : null;
    let change: LineChange;
    if (!sameOffer) change = 'product';
    else if (a.packs !== b.packs || a.quantity !== b.quantity) change = 'quantity';
    else change = deltaCents > 0 ? 'up' : deltaCents < 0 ? 'down' : 'unchanged';
    return { ...base, change, deltaCents, packDeltaCents };
  });
  const n = (c: LineChange) => lines.filter((l) => l.change === c).length;
  const total = (e: FrozenEstimate) => e.totalCents;
  return {
    frozenAt: frozen.frozenAt,
    lines,
    summary: {
      compared: lines.length,
      unchanged: n('unchanged'),
      up: n('up'),
      down: n('down'),
      changed: n('product') + n('quantity'),
      missing: n('now-missing') + n('still-missing'),
      newlyPriced: n('now-priced'),
      added: n('new'),
      removed: n('removed'),
      beforeCents: total(frozen),
      afterCents: total(current),
      deltaCents: lines.reduce((s, l) => s + (l.deltaCents ?? 0), 0),
    },
  };
}
