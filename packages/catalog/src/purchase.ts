/**
 * Purchase calculation: from a required quantity to packs to buy and their cost, keeping every
 * step. Missing data (no coverage, no current price, unit mismatch) is reported as a GAP and the
 * cost is null — never zero, never guessed.
 */
import { describePrice, isCurrentAt, packPriceFor, type DeliveryQuote, type Offer, type PriceDescription, type PriceObservation, type TaxRate } from './price.js';
import type { SourceRef } from './source.js';
import { UNITS, clean, convert, type Quantity, type Unit } from './units.js';

export type Gap =
  | { kind: 'no-coverage'; message: string }
  | { kind: 'unit-mismatch'; message: string }
  | { kind: 'no-current-price'; message: string }
  | { kind: 'allowance-only'; message: string }
  | { kind: 'below-minimum-order'; message: string }
  | { kind: 'no-tax-rate'; message: string }
  | { kind: 'no-delivery-quote'; message: string }
  | { kind: 'synthetic'; message: string };

export interface PurchaseInput {
  required: Quantity;
  waste?: { factor: number; source: SourceRef };
  offer: Offer;
  price: PriceObservation | null;
  now: Date;
}

export interface Purchase {
  required: Quantity;
  wasteFactor: number;
  withWaste: Quantity;
  /** how much one pack provides, in the required unit (null when unknown) */
  perPack: Quantity | null;
  /** exact number of packs needed before rounding */
  packsExact: number | null;
  packs: number | null;
  /** what the packs actually provide, in the required unit */
  purchased: Quantity | null;
  overage: Quantity | null;
  packPriceCents: number | null;
  extendedCents: number | null;
  price: PriceDescription | null;
  gaps: Gap[];
  steps: string[];
}

const MEASURE_SELL_UNITS = new Set<string>(['ea', 'pr', 'lf', 'sf', 'cy', 'gal', 'lb', 'ton']);

/** What one pack of the offer provides, expressed in `unit` (null when it cannot be known). */
export function perPackIn(offer: Offer, unit: Unit): number | null {
  const s = offer.sellUnit;
  if (MEASURE_SELL_UNITS.has(s.unit)) {
    const v = convert(1, s.unit as Unit, unit);
    if (v !== null) return v;
  }
  for (const q of [s.coverage, s.contains]) {
    if (!q) continue;
    const v = convert(q.value, q.unit, unit);
    if (v !== null) return v;
  }
  return null;
}

export function calculatePurchase(input: PurchaseInput): Purchase {
  const { required, offer, price, now } = input;
  const gaps: Gap[] = [];
  const steps: string[] = [];
  const w = input.waste?.factor ?? 0;
  if (!(w >= 0 && w < 10)) throw new RangeError('waste factor must be in [0, 10)');
  if (!(required.value >= 0)) throw new RangeError('required quantity must be ≥ 0');
  const withWaste = { value: clean(required.value * (1 + w)), unit: required.unit };
  steps.push(`required ${fmt(required)}`);
  if (w) steps.push(`waste ${(w * 100).toFixed(1)}% (${input.waste!.source.ref}) → ${fmt(withWaste)}`);

  const per = perPackIn(offer, required.unit);
  let packsExact: number | null = null;
  let packs: number | null = null;
  if (per === null) {
    const dimNeeded = UNITS[required.unit].dimension;
    const hasAny = offer.sellUnit.coverage || offer.sellUnit.contains;
    gaps.push(
      hasAny
        ? { kind: 'unit-mismatch', message: `the offer's ${offer.sellUnit.unit} is stated in other units than the required ${dimNeeded}` }
        : { kind: 'no-coverage', message: `no sourced coverage or content for one ${offer.sellUnit.unit}; cannot convert ${UNITS[required.unit].label} into ${offer.sellUnit.unit}s` },
    );
  } else {
    packsExact = clean(withWaste.value / per);
    packs = Math.ceil(packsExact);
    steps.push(`one ${offer.sellUnit.unit} = ${clean(per)} ${required.unit} → ${packsExact} → ${packs} ${offer.sellUnit.unit}(s) (whole packs)`);
    if (offer.minOrderPacks && packs < offer.minOrderPacks) {
      packs = offer.minOrderPacks;
      steps.push(`supplier minimum ${offer.minOrderPacks} → ${packs}`);
    }
    if (offer.orderIncrementPacks && packs % offer.orderIncrementPacks) {
      packs = Math.ceil(packs / offer.orderIncrementPacks) * offer.orderIncrementPacks;
      steps.push(`order increments of ${offer.orderIncrementPacks} → ${packs}`);
    }
  }
  const purchased = packs !== null && per !== null ? { value: clean(packs * per), unit: required.unit } : null;
  const overage = purchased ? { value: clean(purchased.value - withWaste.value), unit: required.unit } : null;

  let desc: PriceDescription | null = null;
  let packPriceCents: number | null = null;
  let extendedCents: number | null = null;
  if (!price) gaps.push({ kind: 'no-current-price', message: 'No price: no current price observation for this offer' });
  else if (price.offerId !== offer.id) throw new Error('price observation belongs to another offer');
  else {
    desc = describePrice(price, now);
    if (!desc.isPrice) gaps.push({ kind: 'allowance-only', message: 'Only an unverified allowance exists; it is not a price' });
    else if (desc.state !== 'current') gaps.push({ kind: 'no-current-price', message: `No current price: the latest is ${desc.state} (${desc.text})` });
    else if (packs !== null) {
      packPriceCents = packPriceFor(price, packs);
      extendedCents = packs * packPriceCents;
      steps.push(`${packs} × ${money(packPriceCents)} (${desc.label}) = ${money(extendedCents)}`);
    }
  }
  if (price?.synthetic || offer.synthetic) gaps.push({ kind: 'synthetic', message: 'synthetic test data — not for display' });
  return { required, wasteFactor: w, withWaste, perPack: per === null ? null : { value: clean(per), unit: required.unit }, packsExact, packs, purchased, overage, packPriceCents, extendedCents, price: desc, gaps, steps };
}

export interface OrderTotal {
  subtotalCents: number | null;
  deliveryCents: number | null;
  taxCents: number | null;
  totalCents: number | null;
  gaps: Gap[];
  notes: string[];
}

/**
 * A supplier order: lines + delivery + tax. Tax uses a recorded rate only; whether delivery is
 * taxed is an explicit input (it depends on the jurisdiction and how the charge is invoiced).
 */
export function orderTotal(lines: readonly Pick<Purchase, 'extendedCents'>[], opts: { now: Date; delivery?: DeliveryQuote | null; taxRate?: TaxRate | null; taxDelivery: boolean; pickup?: boolean }): OrderTotal {
  const gaps: Gap[] = [];
  const notes: string[] = [];
  const priced = lines.every((l) => l.extendedCents !== null);
  const subtotal = priced ? lines.reduce((s, l) => s + l.extendedCents!, 0) : null;
  if (!priced) gaps.push({ kind: 'no-current-price', message: 'some lines have no current price; the order total is incomplete' });
  let delivery: number | null = 0;
  if (!opts.pickup) {
    const d = opts.delivery;
    if (!d || !isCurrentAt(d, opts.now)) {
      delivery = null;
      gaps.push({ kind: 'no-delivery-quote', message: d ? 'the delivery quote has expired' : 'no delivery quote on record' });
    } else {
      if (d.minOrderCents && subtotal !== null && subtotal < d.minOrderCents) gaps.push({ kind: 'below-minimum-order', message: `order below the supplier's delivery minimum of ${money(d.minOrderCents)}` });
      delivery = d.freeOverCents !== undefined && subtotal !== null && subtotal >= d.freeOverCents ? 0 : d.feeCents;
      notes.push(`delivery ${money(delivery)} (${d.source.ref}, ${d.basis})`);
    }
  }
  let tax: number | null = null;
  const t = opts.taxRate;
  if (!t || !isCurrentAt(t, opts.now)) gaps.push({ kind: 'no-tax-rate', message: t ? 'the recorded tax rate is not in effect on this date' : 'tax not included: no tax rate on record for this location' });
  else if (subtotal !== null) {
    const base = subtotal + (opts.taxDelivery && delivery ? delivery : 0);
    tax = Math.round((base * t.rateBasisPoints) / 10_000);
    notes.push(`tax ${(t.rateBasisPoints / 100).toFixed(2)}% (${t.jurisdiction}; ${t.source.ref}) on ${money(base)}`);
    notes.push('flat rate only: item-level rules (e.g. surtax limits per item) are not modelled — verify');
  }
  const total = subtotal !== null && delivery !== null && tax !== null ? subtotal + delivery + tax : null;
  return { subtotalCents: subtotal, deliveryCents: delivery, taxCents: tax, totalCents: total, gaps, notes };
}

export const money = (cents: number): string => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (q: Quantity) => `${clean(q.value, 4)} ${q.unit}`;
