/** One supplier or several (cost directive, section 12): the approved items bought in other ways, delivery and tax included. */
import type { MatchResult, OrderPlan, SupplierTerms, TaxRate } from '@contain3r/catalog';
import { orderPlans } from '@contain3r/catalog';
import { money } from '../server';

export function OrderPlans({ results, terms, taxRate, at, pickup, busy, use }: { results: MatchResult[]; terms: Map<string, SupplierTerms>; taxRate: TaxRate | null; at: Date; pickup: boolean; busy: boolean; use(p: OrderPlan): void }) {
  const plans = orderPlans(results, terms, taxRate, at, { pickup });
  const items = new Map(results.map((r) => [r.itemKey, r]));
  const name = (id: string) => terms.get(id)?.supplierName ?? id;
  const names = (keys: string[]) => keys.map((k) => items.get(k)?.label ?? k).join(', ');
  if (plans.length < 2) return <p className="fine" id="order-plans-none">No other supplier offers the approved items with a current price, so there is nothing to compare.</p>;
  return (
    <div id="order-plans">
      <b>One supplier or several</b>
      <table className="qty">
        <thead><tr><th>Bought from</th><th>Products</th><th>{pickup ? 'Pickup' : 'Delivery'}</th><th>Tax</th><th>Total</th><th /></tr></thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.id} data-plan={p.id}>
              <td>
                {p.kind === 'approved' ? 'As approved: ' : p.kind === 'one' ? 'All from ' : 'Split: '}{p.supplierIds.map(name).join(', ')}
                <div className="fine">
                  {p.savesCents !== null && (p.savesCents > 0 ? `${money(p.savesCents)} less than approved. ` : p.savesCents < 0 ? `${money(-p.savesCents)} more than approved. ` : 'Same as approved. ')}
                  {p.uncovered.length > 0 && `Not to be had there with a price: ${names(p.uncovered)}. `}
                  {p.otherProducts.length > 0 && `Another product for: ${p.otherProducts.map((k) => `${items.get(k)?.label ?? k} (${p.choices[k]!.productName})`).join(', ')}. `}
                  {p.cost.totalCents === null && p.cost.gaps.length > 0 && `Open: ${p.cost.gaps.join('; ')}.`}
                </div>
              </td>
              <td className="n">{p.cost.subtotalCents === null ? 'No price' : money(p.cost.subtotalCents)}</td>
              <td className="n">{p.cost.deliveryCents === null ? 'unknown' : money(p.cost.deliveryCents)}</td>
              <td className="n">{p.cost.taxCents === null ? 'not set' : money(p.cost.taxCents)}</td>
              <td className="n">{p.cost.totalCents === null ? '—' : money(p.cost.totalCents)}</td>
              <td>{p.kind !== 'approved' && !p.uncovered.length && <button className="btn small" disabled={busy} onClick={() => use(p)}>Approve these</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">Every product here meets what the item asks for. Packs and cutting waste are as worked out above and not added again. Approving changes the products of the design in one step you can undo; nothing is ordered.</p>
    </div>
  );
}
