/** Approved products and their prices from the last products check, as the estimate reads them. */
import type { PriceBook } from '@contain3r/engine';
import type { MatchingSnapshot } from './matchingStore';

const books = new WeakMap<MatchingSnapshot, PriceBook>();
/** approved products and their prices from the last products check */
export function priceBook(m: MatchingSnapshot | null): PriceBook | null {
  if (!m) return null;
  let b = books.get(m);
  if (!b) {
    const items: Record<string, PriceBook['items'][string]> = {};
    for (const r of m.results) {
      const a = r.approved;
      if (r.status !== 'approved' || !a) continue;
      const k = String(r.itemKey);
      items[k] = {
        itemKey: k,
        offerId: String(a.offerId),
        productName: String(a.productName ?? ''),
        ...(a.supplierName ? { supplierName: String(a.supplierName) } : {}),
        quantity: Number(r.quantity),
        unit: String(r.unit),
        packs: a.packs ?? null,
        purchased: a.sheetLayout ? null : (a.purchased ?? null),
        sellUnit: String(a.sellUnit ?? 'pack'),
        packPriceCents: a.packPriceCents ?? null,
        extendedCents: a.extendedCents ?? null,
        ...(a.price ? { source: a.price.source, observedAt: a.price.observedAt } : {}),
      };
    }
    books.set(m, (b = { checkedAt: m.checkedAt, items }));
  }
  return b;
}
