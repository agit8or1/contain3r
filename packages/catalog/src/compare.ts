/**
 * Supplier comparison (directive D3 / supplement S4, S6).
 *
 * compareOffers: one need (requirement + quantity) against candidate offers. Requirement checks
 * come FIRST; only products that meet the requirement are eligible to be cheapest or to define
 * savings. Others are listed with reasons.
 *
 * compareBaskets: a whole list bought from one supplier versus split across suppliers, on
 * delivered cost (product + delivery + tax), with coverage and gaps.
 */
import { BASIS_LABEL, currentPrice, type DeliveryQuote, type PriceSelectionOptions, type Offer, type PriceBasis, type PriceObservation, type TaxRate } from './price.js';
import type { Product } from './product.js';
import { calculatePurchase, orderTotal, type OrderTotal, type Purchase } from './purchase.js';
import { checkRequirement, type Requirement, type RequirementResult } from './requirements.js';
import type { SourceRef } from './source.js';
import type { Quantity } from './units.js';

export interface Candidate {
  product: Product;
  offer: Offer;
}
export interface Need {
  id: string;
  label: string;
  requirement: Requirement;
  required: Quantity;
  waste?: { factor: number; source: SourceRef };
  candidates: Candidate[];
  /** the offer currently chosen, for "potential savings" */
  selectedOfferId?: string;
  /**
   * A quantity for one candidate other than `required` (e.g. sheets from the sheet layout for
   * that product's size), with the offer as the purchase step should read it; null keeps
   * `required`. The note is added to the purchase steps either way.
   */
  requiredFor?: (c: Candidate) => { required?: Quantity; offer?: Offer; note: string } | null;
}

export interface OfferOption {
  product: Product;
  offer: Offer;
  requirement: RequirementResult;
  eligible: boolean;
  purchase: Purchase;
  availability: PriceObservation['availability'] | null;
}
export interface OfferComparison {
  need: Need;
  options: OfferOption[]; // eligible & priced (cheapest first), eligible & unpriced, then ineligible
  best: OfferOption | null;
  suppliers: number;
  savingsCents: number | null; // selected minus best, when both are priced
  basisMix: Partial<Record<PriceBasis, number>>;
}

export function compareOffers(need: Need, prices: readonly PriceObservation[], now: Date, priceOpts: PriceSelectionOptions = {}): OfferComparison {
  const options: OfferOption[] = need.candidates
    .filter((c) => !c.product.synthetic === !c.offer.synthetic)
    .map(({ product, offer }) => {
      const requirement = checkRequirement(product, need.requirement, now);
      const price = currentPrice(offer.id, prices, now, priceOpts);
      const alt = need.requiredFor?.({ product, offer }) ?? null;
      const required = alt?.required ?? need.required;
      const purchase = calculatePurchase({ required, offer: alt?.offer ?? offer, price, now, ...(need.waste && !alt?.required ? { waste: need.waste } : {}) });
      if (alt) purchase.steps.unshift(alt.note);
      return { product, offer, requirement, eligible: requirement.result === 'meets', purchase, availability: price?.availability ?? null };
    });
  const order = (o: OfferOption) => (o.eligible ? (o.purchase.extendedCents === null ? 1 : 0) : 2);
  options.sort((a, b) => order(a) - order(b) || (a.purchase.extendedCents ?? 0) - (b.purchase.extendedCents ?? 0));
  const best = options.find((o) => o.eligible && o.purchase.extendedCents !== null) ?? null;
  const sel = options.find((o) => o.offer.id === need.selectedOfferId);
  const savingsCents = best && sel && sel.purchase.extendedCents !== null ? sel.purchase.extendedCents - best.purchase.extendedCents! : null;
  const basisMix: Partial<Record<PriceBasis, number>> = {};
  for (const o of options) if (o.purchase.price) basisMix[o.purchase.price.basis] = (basisMix[o.purchase.price.basis] ?? 0) + 1;
  return { need, options, best, suppliers: new Set(options.map((o) => o.offer.supplierId)).size, savingsCents, basisMix };
}

export interface SupplierContext {
  supplierId: string;
  delivery?: DeliveryQuote | null;
  taxRate?: TaxRate | null;
  taxDelivery: boolean;
  pickup?: boolean;
}

export interface BasketPlan {
  name: string;
  /** need id → chosen option (null = cannot be bought in this plan) */
  choices: Record<string, OfferOption | null>;
  orders: { supplierId: string; total: OrderTotal; needIds: string[] }[];
  uncovered: string[];
  totalCents: number | null; // null when anything is unpriced, uncovered or missing tax/delivery
}

function plan(name: string, comps: OfferComparison[], pick: (c: OfferComparison) => OfferOption | null, ctx: ReadonlyMap<string, SupplierContext>, now: Date): BasketPlan {
  const choices: Record<string, OfferOption | null> = {};
  const bySupplier = new Map<string, { needIds: string[]; lines: Purchase[] }>();
  const uncovered: string[] = [];
  for (const c of comps) {
    const o = pick(c);
    choices[c.need.id] = o;
    if (!o) {
      uncovered.push(c.need.id);
      continue;
    }
    const g = bySupplier.get(o.offer.supplierId) ?? { needIds: [], lines: [] };
    g.needIds.push(c.need.id);
    g.lines.push(o.purchase);
    bySupplier.set(o.offer.supplierId, g);
  }
  const orders = [...bySupplier].map(([supplierId, g]) => {
    const sc = ctx.get(supplierId);
    return { supplierId, needIds: g.needIds, total: orderTotal(g.lines, { now, delivery: sc?.delivery ?? null, taxRate: sc?.taxRate ?? null, taxDelivery: sc?.taxDelivery ?? false, ...(sc?.pickup ? { pickup: true } : {}) }) };
  });
  const totalCents = uncovered.length || orders.some((o) => o.total.totalCents === null) ? null : orders.reduce((s, o) => s + o.total.totalCents!, 0);
  return { name, choices, orders, uncovered, totalCents };
}

/**
 * Single-supplier plans (one per supplier) and a split plan. The split picks the cheapest
 * eligible priced offer per need, then adds each supplier's delivery and tax. It is greedy: it
 * does not search for combinations that cross a free-delivery threshold.
 */
export function compareBaskets(needs: readonly Need[], prices: readonly PriceObservation[], suppliers: readonly SupplierContext[], now: Date, priceOpts: PriceSelectionOptions = {}): { single: BasketPlan[]; split: BasketPlan; note: string } {
  const comps = needs.map((n) => compareOffers(n, prices, now, priceOpts));
  const ctx = new Map(suppliers.map((s) => [s.supplierId, s]));
  const ids = [...new Set(comps.flatMap((c) => c.options.map((o) => o.offer.supplierId)))].sort();
  const single = ids.map((sid) => plan(`All from ${sid}`, comps, (c) => c.options.find((o) => o.offer.supplierId === sid && o.eligible && o.purchase.extendedCents !== null) ?? null, ctx, now));
  const split = plan('Split across suppliers', comps, (c) => c.best, ctx, now);
  return { single, split, note: `Delivered cost = products + delivery + tax per supplier order. Split plan is greedy per line. Prices: ${Object.values(BASIS_LABEL).slice(0, 5).join(', ')} only; allowances are excluded.` };
}
