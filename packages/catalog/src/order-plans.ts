/**
 * Ways to buy the approved items (cost directive, section 12): as approved, everything from one supplier, and split
 * between suppliers, each with its delivery charges and tax, so that a lower price is set against one more delivery.
 * Nothing is bought or approved here. Only products that meet the requirements and have a current price are used, and a
 * plan with an unknown part has no total. Quantities are the packs already worked out: no waste is added again.
 */
import { deliveredCost, type DeliveredCost, type SupplierTerms } from './delivered.js';
import type { MatchOption, MatchResult } from './matching.js';
import type { TaxRate } from './price.js';

export interface OrderPlan {
  id: string;
  kind: 'approved' | 'one' | 'split';
  supplierIds: string[];
  /** item key → what is bought for it */
  choices: Record<string, MatchOption>;
  cost: DeliveredCost;
  /** items this way cannot buy with a price */
  uncovered: string[];
  /** items for which another product than the approved one is bought */
  otherProducts: string[];
  /** null when this plan or the approved one has no total */
  savesCents: number | null;
}

const usable = (o: MatchOption) => o.eligible && o.extendedCents !== null;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function orderPlans(results: readonly MatchResult[], terms: ReadonlyMap<string, SupplierTerms>, taxRate: TaxRate | null, now: Date, opts: { pickup?: boolean } = {}): OrderPlan[] {
  const rows = results.filter((r) => r.status === 'approved' || r.status === 'approved-problem');
  if (!rows.length) return [];
  /** item → supplier → what it would sell for it: the approved product before another one, then the cheapest */
  const offers = new Map(
    rows.map((r) => {
      const by = new Map<string, MatchOption>();
      const same = (o: MatchOption) => (o.productId === r.approved?.productId ? 0 : 1);
      const all = [...(r.approved ? [r.approved] : []), ...r.options, ...(r.otherSuppliers ?? [])].filter(usable);
      for (const o of all.sort((a, b) => same(a) - same(b) || a.extendedCents! - b.extendedCents! || cmp(a.offerId, b.offerId))) if (!by.has(o.supplierId)) by.set(o.supplierId, o);
      return [r.itemKey, by] as const;
    }),
  );
  const make = (id: string, kind: OrderPlan['kind'], pick: (r: MatchResult) => MatchOption | null): OrderPlan => {
    const choices: Record<string, MatchOption> = {};
    const uncovered: string[] = [];
    const bought = rows.map((r): MatchResult => {
      const o = pick(r);
      if (o) choices[r.itemKey] = o;
      if (!o || !usable(o)) uncovered.push(r.itemKey);
      return { ...r, approved: o };
    });
    return {
      id,
      kind,
      supplierIds: [...new Set(Object.values(choices).map((o) => o.supplierId))].sort(cmp),
      choices,
      cost: deliveredCost(bought, terms, taxRate, now, opts),
      uncovered,
      otherProducts: rows.filter((r) => choices[r.itemKey] && choices[r.itemKey]!.productId !== r.approved?.productId).map((r) => r.itemKey),
      savesCents: null,
    };
  };
  const suppliers = [...new Set([...offers.values()].flatMap((m) => [...m.keys()]))].sort(cmp);
  const approved = make('approved', 'approved', (r) => r.approved);
  const ones = suppliers.map((s) => make(`one:${s}`, 'one', (r) => offers.get(r.itemKey)!.get(s) ?? null));
  const among = (set: readonly string[]) =>
    make('split', 'split', (r) =>
      set.reduce<MatchOption | null>((best, s) => {
        const o = offers.get(r.itemKey)!.get(s);
        return o && (!best || o.extendedCents! < best.extendedCents!) ? o : best;
      }, null),
    );
  // the cheapest product line by line, then one supplier fewer as long as the delivery saved is worth more
  let split = among(suppliers);
  for (let better = true; better && split.cost.totalCents !== null && split.supplierIds.length > 1; ) {
    better = false;
    const cur = split;
    for (const s of cur.supplierIds) {
      const p = among(cur.supplierIds.filter((x) => x !== s));
      if (!p.uncovered.length && p.cost.totalCents !== null && p.cost.totalCents < split.cost.totalCents!) {
        split = p;
        better = true;
      }
    }
  }
  const signature = (p: OrderPlan) => rows.map((r) => p.choices[r.itemKey]?.offerId ?? '').join('|');
  const seen = new Set([signature(approved)]);
  const out = [approved];
  for (const p of [...ones, split]) {
    if (seen.has(signature(p)) || !Object.keys(p.choices).length) continue;
    seen.add(signature(p));
    out.push({ ...p, savesCents: p.cost.totalCents !== null && approved.cost.totalCents !== null ? approved.cost.totalCents - p.cost.totalCents : null });
  }
  const rank = (p: OrderPlan) => (p.kind === 'approved' ? -1 : p.uncovered.length ? 2 : p.cost.totalCents === null ? 1 : 0);
  return out.sort((a, b) => rank(a) - rank(b) || a.uncovered.length - b.uncovered.length || (a.cost.totalCents ?? 0) - (b.cost.totalCents ?? 0) || cmp(a.id, b.id));
}
