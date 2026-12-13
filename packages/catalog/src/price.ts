/**
 * Offers (a product at a supplier) and price observations (ADR 0016).
 *
 * A price is always a dated observation with a basis and evidence. "Historical" is derived:
 * expired, or superseded by a newer observation of the same offer and basis. Allowances are
 * never prices. Money is integer cents for ONE sell unit (pack).
 */
import { z } from 'zod';
import { sellUnitSchema } from './product.js';
import { sourceRefSchema, type SourceKind } from './source.js';

export const offerSchema = z.object({
  id: z.string().min(1).max(64),
  productId: z.string().min(1),
  supplierId: z.string().min(1),
  supplierSku: z.string().max(100).optional(),
  url: z.url({ protocol: /^https?$/ }).optional(),
  sellUnit: sellUnitSchema,
  minOrderPacks: z.int().positive().optional(),
  orderIncrementPacks: z.int().positive().optional(),
  deliveryRestrictions: z.string().max(500).optional(),
  synthetic: z.literal(true).optional(),
});
export type Offer = z.infer<typeof offerSchema>;

export const PRICE_BASES = ['live', 'quote', 'catalog', 'user', 'invoice', 'reference', 'allowance'] as const;
export type PriceBasis = (typeof PRICE_BASES)[number];

export const BASIS_LABEL: Record<PriceBasis, string> = {
  live: 'Verified live supplier price',
  quote: 'Dated supplier quote',
  catalog: 'Imported catalog price',
  user: 'User-entered price',
  invoice: 'Paid price (invoice/receipt)',
  reference: 'Licensed reference cost',
  allowance: 'Unverified allowance — not a price',
};

/** Source kinds acceptable as evidence for each basis. */
const BASIS_SOURCES: Record<PriceBasis, readonly SourceKind[]> = {
  live: ['supplier-feed'],
  quote: ['supplier-quote'],
  catalog: ['catalog-import'],
  user: ['user'],
  invoice: ['invoice'],
  reference: ['licensed-dataset'],
  allowance: ['legacy', 'user'],
};

const availabilitySchema = z.object({
  status: z.enum(['in-stock', 'limited', 'out-of-stock', 'special-order', 'unknown']),
  qty: z.number().nonnegative().optional(),
  leadTimeDays: z.int().nonnegative().optional(),
  observedAt: z.iso.datetime({ offset: true }),
});

const iso = z.iso.datetime({ offset: true });

export const priceObservationSchema = z
  .object({
    id: z.string().min(1).max(64),
    offerId: z.string().min(1),
    basis: z.enum(PRICE_BASES),
    packPriceCents: z.int().nonnegative(),
    currency: z.literal('USD').default('USD'),
    breaks: z.array(z.object({ minPacks: z.int().min(2), packPriceCents: z.int().nonnegative() })).default([]),
    zip: z.string().regex(/^\d{5}$/).optional(),
    locationId: z.string().optional(),
    observedAt: iso,
    expiresAt: iso.optional(),
    source: sourceRefSchema,
    /** adapter key for live prices (must be an authorised, configured adapter) */
    adapter: z.string().min(1).optional(),
    availability: availabilitySchema.optional(),
    enteredBy: z.string().optional(),
    synthetic: z.literal(true).optional(),
  })
  .superRefine((o, ctx) => {
    const need = (cond: unknown, msg: string) => {
      if (!cond) ctx.addIssue({ code: 'custom', message: msg });
    };
    need(BASIS_SOURCES[o.basis].includes(o.source.kind), `a '${o.basis}' price needs a ${BASIS_SOURCES[o.basis].join(' / ')} source, not '${o.source.kind}'`);
    if (o.expiresAt) need(Date.parse(o.expiresAt) > Date.parse(o.observedAt), 'expiresAt must be after observedAt');
    const sorted = [...o.breaks].sort((a, b) => a.minPacks - b.minPacks);
    need(sorted.every((b, i) => i === 0 || b.minPacks > sorted[i - 1]!.minPacks), 'price breaks need distinct minimums');
    switch (o.basis) {
      case 'live':
        need(o.adapter, 'a live price needs the authorised adapter that fetched it');
        need(o.source.retrievedAt, 'a live price needs its retrieval time');
        need(o.expiresAt, 'a live price needs an expiry (adapter TTL)');
        need(o.zip || o.locationId, 'a live price needs a ZIP code or store location');
        break;
      case 'quote':
        need(o.expiresAt, 'a quote needs its valid-until date');
        need(o.source.documentId || o.source.ref, 'a quote needs its reference or document');
        break;
      case 'catalog':
        need(o.source.ref, 'a catalog price needs its import batch');
        break;
      case 'user':
        need(o.enteredBy, 'a user-entered price needs who entered it');
        break;
      case 'invoice':
        need(o.source.documentId, 'an invoice price needs the invoice or receipt document');
        break;
      case 'reference':
        need(o.expiresAt, 'reference data needs the end of its dataset period');
        break;
      case 'allowance':
        break;
    }
  });
export type PriceObservation = z.infer<typeof priceObservationSchema>;
export type PriceObservationInput = z.input<typeof priceObservationSchema>;

export type PriceState = 'current' | 'expired' | 'superseded' | 'not-a-price';

/**
 * State of an observation at `now`, given the other observations of the same offer.
 * Invoices are evidence of past cost: always historical ('superseded' is not used for them;
 * they count as 'expired' for new purchases).
 */
export function priceState(o: PriceObservation, now: Date, all: readonly PriceObservation[] = []): PriceState {
  if (o.basis === 'allowance') return 'not-a-price';
  if (o.basis === 'invoice') return 'expired';
  if (Date.parse(o.observedAt) > now.getTime()) return 'expired'; // not yet valid: never current
  if (o.expiresAt && Date.parse(o.expiresAt) <= now.getTime()) return 'expired';
  const newer = all.some((x) => x.id !== o.id && x.offerId === o.offerId && x.basis === o.basis && Date.parse(x.observedAt) > Date.parse(o.observedAt) && Date.parse(x.observedAt) <= now.getTime());
  return newer ? 'superseded' : 'current';
}

export interface PriceDescription {
  basis: PriceBasis;
  label: string;
  state: PriceState;
  /** "Dated supplier quote · 2026-12-01 · Quote Q-1042 · expires 2027-01-01" */
  text: string;
  observedOn: string;
  source: string;
  isPrice: boolean;
}

/** Everything that must be shown alongside a price (ADR 0016). */
export function describePrice(o: PriceObservation, now: Date, all: readonly PriceObservation[] = []): PriceDescription {
  const state = priceState(o, now, all);
  const day = (s: string) => s.slice(0, 10);
  const parts = [BASIS_LABEL[o.basis], day(o.observedAt), o.source.ref];
  if (o.expiresAt) parts.push(`${state === 'expired' ? 'expired' : 'expires'} ${day(o.expiresAt)}`);
  if (state === 'superseded') parts.push('superseded by a newer price');
  if (o.synthetic) parts.push('SYNTHETIC TEST DATA');
  return { basis: o.basis, label: BASIS_LABEL[o.basis], state, text: parts.join(' · '), observedOn: day(o.observedAt), source: o.source.ref, isPrice: o.basis !== 'allowance' };
}

/** Pack price for an order of `packs`, using the best break the quantity reaches. */
export function packPriceFor(o: Pick<PriceObservation, 'packPriceCents' | 'breaks'>, packs: number): number {
  let p = o.packPriceCents;
  let best = 0;
  for (const b of o.breaks) if (packs >= b.minPacks && b.minPacks > best) [best, p] = [b.minPacks, b.packPriceCents];
  return p;
}

/** Preference among current observations when several bases exist for one offer. */
const BASIS_PREFERENCE: PriceBasis[] = ['quote', 'live', 'catalog', 'user', 'reference'];

/**
 * The observation to use for an offer now: current only, by basis preference, newest first.
 * Returns null when there is no current price (the caller shows "No price").
 */
export function currentPrice(offerId: string, observations: readonly PriceObservation[], now: Date, opts: { minBasis?: PriceBasis[] } = {}): PriceObservation | null {
  const mine = observations.filter((o) => o.offerId === offerId);
  const allowed = opts.minBasis ?? BASIS_PREFERENCE;
  const cur = mine.filter((o) => allowed.includes(o.basis) && priceState(o, now, mine) === 'current');
  cur.sort((a, b) => BASIS_PREFERENCE.indexOf(a.basis) - BASIS_PREFERENCE.indexOf(b.basis) || Date.parse(b.observedAt) - Date.parse(a.observedAt));
  return cur[0] ?? null;
}

/** Price history of an offer (oldest first) with each observation's state, for charts and alerts. */
export function priceHistory(offerId: string, observations: readonly PriceObservation[], now: Date) {
  const mine = observations.filter((o) => o.offerId === offerId && o.basis !== 'allowance');
  return [...mine].sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt)).map((o) => ({ observation: o, state: priceState(o, now, mine) }));
}

/** Previous and current price of the same basis, and the change (for "price changed" alerts). */
export function priceChange(offerId: string, observations: readonly PriceObservation[], now: Date): { previous: PriceObservation; current: PriceObservation; deltaCents: number; pct: number } | null {
  const cur = currentPrice(offerId, observations, now);
  if (!cur) return null;
  const prev = observations
    .filter((o) => o.offerId === offerId && o.basis === cur.basis && o.id !== cur.id && Date.parse(o.observedAt) < Date.parse(cur.observedAt))
    .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0];
  if (!prev) return null;
  const deltaCents = cur.packPriceCents - prev.packPriceCents;
  return { previous: prev, current: cur, deltaCents, pct: prev.packPriceCents ? deltaCents / prev.packPriceCents : 0 };
}

export const taxRateSchema = z.object({
  id: z.string().min(1),
  jurisdiction: z.string().min(1),
  zip: z.string().regex(/^\d{5}$/).optional(),
  rateBasisPoints: z.int().min(0).max(5000),
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date().optional(),
  source: sourceRefSchema,
  notes: z.string().optional(),
  synthetic: z.literal(true).optional(),
});
export type TaxRate = z.infer<typeof taxRateSchema>;

export const deliveryQuoteSchema = z.object({
  id: z.string().min(1),
  supplierId: z.string().min(1),
  zip: z.string().regex(/^\d{5}$/).optional(),
  feeCents: z.int().nonnegative(),
  freeOverCents: z.int().nonnegative().optional(),
  minOrderCents: z.int().nonnegative().optional(),
  leadTimeDays: z.int().nonnegative().optional(),
  basis: z.enum(['quote', 'catalog', 'user', 'live']),
  observedAt: iso,
  expiresAt: iso.optional(),
  source: sourceRefSchema,
  synthetic: z.literal(true).optional(),
});
export type DeliveryQuote = z.infer<typeof deliveryQuoteSchema>;

export const isCurrentAt = (x: { observedAt?: string; expiresAt?: string; effectiveFrom?: string; effectiveTo?: string }, now: Date) => {
  const t = now.getTime();
  const from = x.observedAt ?? x.effectiveFrom;
  const to = x.expiresAt ?? x.effectiveTo;
  return (!from || Date.parse(from) <= t) && (!to || Date.parse(to) > t);
};
