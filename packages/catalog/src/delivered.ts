/**
 * Delivered cost of the approved products: one order per supplier, each with its delivery terms
 * and the recorded sales tax rate (orderTotal). Anything unknown — a line without a price, a
 * supplier without delivery terms, no tax rate — leaves that order's total open and is listed;
 * it is never counted as zero. Pickup orders have no delivery charge.
 */
import type { MatchResult } from './matching.js';
import { orderTotal, type OrderTotal } from './purchase.js';
import type { DeliveryQuote, TaxRate } from './price.js';

export interface SupplierTerms {
  supplierId: string;
  supplierName: string;
  delivery: DeliveryQuote | null;
  /** whether the supplier charges tax on delivery (from its invoices or terms) */
  taxDelivery: boolean;
}

export interface SupplierOrder extends OrderTotal {
  supplierId: string;
  supplierName: string;
  itemKeys: string[];
  leadTimeDays: number | null;
}

export interface DeliveredCost {
  orders: SupplierOrder[];
  subtotalCents: number | null;
  deliveryCents: number | null;
  taxCents: number | null;
  /** null when any part of any order is unknown */
  totalCents: number | null;
  /** approved items that cannot be ordered (product or offer gone) */
  unavailable: string[];
  gaps: string[];
  pickup: boolean;
}

const sum = (xs: (number | null)[]) => (xs.length && xs.every((x) => x !== null) ? xs.reduce<number>((a, b) => a + b!, 0) : xs.length ? null : 0);

export function deliveredCost(results: readonly MatchResult[], terms: ReadonlyMap<string, SupplierTerms>, taxRate: TaxRate | null, now: Date, opts: { pickup?: boolean } = {}): DeliveredCost {
  const groups = new Map<string, MatchResult[]>();
  const unavailable: string[] = [];
  for (const r of results) {
    if (r.status !== 'approved' && r.status !== 'approved-problem') continue;
    if (!r.approved) {
      unavailable.push(r.itemKey);
      continue;
    }
    const g = groups.get(r.approved.supplierId) ?? [];
    g.push(r);
    groups.set(r.approved.supplierId, g);
  }
  const orders: SupplierOrder[] = [...groups]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([sid, rows]) => {
      const t = terms.get(sid);
      const total = orderTotal(
        rows.map((r) => ({ extendedCents: r.approved!.eligible ? r.approved!.extendedCents : null })),
        { now, delivery: t?.delivery ?? null, taxRate, taxDelivery: t?.taxDelivery ?? false, ...(opts.pickup ? { pickup: true } : {}) },
      );
      return {
        ...total,
        supplierId: sid,
        supplierName: t?.supplierName ?? sid,
        itemKeys: rows.map((r) => r.itemKey),
        leadTimeDays: opts.pickup ? null : (t?.delivery?.leadTimeDays ?? null),
      };
    });
  const gaps = [...new Set(orders.flatMap((o) => o.gaps.map((g) => `${o.supplierName}: ${g.message}`)))];
  if (unavailable.length) gaps.push(`${unavailable.length} approved item${unavailable.length === 1 ? ' is' : 's are'} no longer offered: choose another product`);
  const subtotalCents = sum(orders.map((o) => o.subtotalCents));
  const deliveryCents = sum(orders.map((o) => o.deliveryCents));
  const taxCents = sum(orders.map((o) => o.taxCents));
  const totalCents = orders.length && !unavailable.length ? sum(orders.map((o) => o.totalCents)) : null;
  return { orders, subtotalCents, deliveryCents, taxCents, totalCents, unavailable, gaps, pickup: !!opts.pickup };
}
