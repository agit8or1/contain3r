/**
 * Offers (a product at a supplier) and price observations (ADR 0016).
 *
 * A price is always a dated observation with a basis and evidence. "Historical" is derived:
 * expired, or superseded by a newer observation of the same offer and basis. Allowances are
 * never prices. Money is integer cents for ONE sell unit (pack).
 */
import { z } from 'zod/mini';
import { sellUnitSchema } from './product.js';
import { sourceRefSchema, type SourceKind } from './source.js';

export const offerSchema = z.object({
  id: z.string().check(z.minLength(1), z.maxLength(64)),
  productId: z.string().check(z.minLength(1)),
  supplierId: z.string().check(z.minLength(1)),
  supplierSku: z.optional(z.string().check(z.maxLength(100))),
  url: z.optional(z.url({ protocol: /^https?$/ })),
  sellUnit: sellUnitSchema,
  minOrderPacks: z.optional(z.int().check(z.positive())),
  orderIncrementPacks: z.optional(z.int().check(z.positive())),
  deliveryRestrictions: z.optional(z.string().check(z.maxLength(500))),
  synthetic: z.optional(z.literal(true)),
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
  qty: z.optional(z.number().check(z.nonnegative())),
  leadTimeDays: z.optional(z.int().check(z.nonnegative())),
  observedAt: z.iso.datetime({ offset: true }),
});

const iso = z.iso.datetime({ offset: true });

export const priceObservationSchema = z
  .object({
    id: z.string().check(z.minLength(1), z.maxLength(64)),
    offerId: z.string().check(z.minLength(1)),
    basis: z.enum(PRICE_BASES),
    packPriceCents: z.int().check(z.nonnegative()),
    currency: z._default(z.literal('USD'), 'USD'),
    breaks: z._default(z.array(z.object({ minPacks: z.int().check(z.gte(2)), packPriceCents: z.int().check(z.nonnegative()) })), []),
    zip: z.optional(z.string().check(z.regex(/^\d{5}$/))),
    locationId: z.optional(z.string()),
    observedAt: iso,
    expiresAt: z.optional(iso),
    source: sourceRefSchema,
    /** adapter key for live prices (must be an authorised, configured adapter) */
    adapter: z.optional(z.string().check(z.minLength(1))),
    availability: z.optional(availabilitySchema),
    enteredBy: z.optional(z.string()),
    synthetic: z.optional(z.literal(true)),
  })
  .check(
    z.superRefine((o, ctx) => {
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
  }),
  );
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
 * Price sources as the owner ranks them in Data sources → Settings → Price source priority.
 * Each observation falls into exactly one (priceSourceOf). 'manufacturer' has no basis yet and
 * 'allowance' is never selected as a price: both stay in the order so saved settings keep them.
 */
export const PRICE_SOURCES = ['quote', 'supplier-api', 'pricing-provider', 'price-file', 'manufacturer', 'cached-verified', 'user', 'allowance'] as const;
export type PriceSource = (typeof PRICE_SOURCES)[number];
export const PRICE_SOURCE_LABEL: Record<PriceSource, string> = {
  quote: 'Current approved supplier quotation',
  'supplier-api': 'Authorised supplier API price',
  'pricing-provider': 'Authorised third-party pricing provider',
  'price-file': 'Imported supplier price list',
  manufacturer: 'Manufacturer pricing',
  'cached-verified': 'Previously verified price (still within its validity)',
  user: 'User-entered price',
  allowance: 'Preliminary allowance (clearly labelled)',
};

export interface PriceSelectionOptions {
  /** restrict to these bases (default: every basis that is a price) */
  minBasis?: PriceBasis[];
  /** the owner's order; when absent the built-in basis preference applies */
  priorities?: readonly PriceSource[];
  /** a live price older than this is 'cached-verified', and any non-quote price is labelled stale */
  staleAfterDays?: number;
  /** adapters (as stored on live observations) that are third-party pricing providers, not the supplier */
  pricingProviderAdapters?: ReadonlySet<string>;
}

const DAY_MS = 86_400_000;

/** Older than the stale threshold (quotes carry their own validity and are never "stale"). */
export function isPriceStale(o: PriceObservation, now: Date, staleAfterDays: number | undefined): boolean {
  if (staleAfterDays === undefined || o.basis === 'quote') return false;
  return now.getTime() - Date.parse(o.observedAt) > staleAfterDays * DAY_MS;
}

/** Which ranked price source an observation counts as. */
export function priceSourceOf(o: PriceObservation, now: Date, opts: Pick<PriceSelectionOptions, 'staleAfterDays' | 'pricingProviderAdapters'> = {}): PriceSource {
  switch (o.basis) {
    case 'quote':
      return 'quote';
    case 'live':
      if (isPriceStale(o, now, opts.staleAfterDays)) return 'cached-verified';
      return o.adapter && opts.pricingProviderAdapters?.has(o.adapter) ? 'pricing-provider' : 'supplier-api';
    case 'reference':
      return 'pricing-provider';
    case 'catalog':
      return 'price-file';
    case 'user':
      return 'user';
    case 'invoice':
      return 'cached-verified'; // never current (priceState), listed for completeness
    case 'allowance':
      return 'allowance';
  }
}

export interface PriceSelection {
  observation: PriceObservation;
  source: PriceSource;
  sourceLabel: string;
  /** 1-based position of the source in the order used */
  rank: number;
  stale: boolean;
  /** other current prices for the offer that lost to this one (each still shows its own source) */
  alternatives: { observation: PriceObservation; source: PriceSource }[];
}

/**
 * The observation to use for an offer now, with why: current only, by the owner's source order
 * (or the built-in basis preference), newest first within a source. Never an allowance, an
 * invoice or an expired price. Null means "No price" — never zero.
 */
export function selectPrice(offerId: string, observations: readonly PriceObservation[], now: Date, opts: PriceSelectionOptions = {}): PriceSelection | null {
  const mine = observations.filter((o) => o.offerId === offerId);
  const allowed = opts.minBasis ?? BASIS_PREFERENCE;
  const order: readonly PriceSource[] = opts.priorities?.length ? [...opts.priorities, ...PRICE_SOURCES.filter((p) => !opts.priorities!.includes(p))] : PRICE_SOURCES;
  const cur = mine
    .filter((o) => allowed.includes(o.basis) && priceState(o, now, mine) === 'current')
    .map((o) => ({ observation: o, source: priceSourceOf(o, now, opts) }))
    .filter((x) => x.source !== 'allowance');
  const key = (x: { observation: PriceObservation; source: PriceSource }) => (opts.priorities?.length ? order.indexOf(x.source) : BASIS_PREFERENCE.indexOf(x.observation.basis));
  cur.sort((a, b) => key(a) - key(b) || Date.parse(b.observation.observedAt) - Date.parse(a.observation.observedAt) || (a.observation.id < b.observation.id ? -1 : 1));
  const best = cur[0];
  if (!best) return null;
  return {
    observation: best.observation,
    source: best.source,
    sourceLabel: PRICE_SOURCE_LABEL[best.source],
    rank: order.indexOf(best.source) + 1,
    stale: isPriceStale(best.observation, now, opts.staleAfterDays),
    alternatives: cur.slice(1),
  };
}

/** The observation selectPrice chooses, or null ("No price"). */
export function currentPrice(offerId: string, observations: readonly PriceObservation[], now: Date, opts: PriceSelectionOptions = {}): PriceObservation | null {
  return selectPrice(offerId, observations, now, opts)?.observation ?? null;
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
  id: z.string().check(z.minLength(1)),
  jurisdiction: z.string().check(z.minLength(1)),
  zip: z.optional(z.string().check(z.regex(/^\d{5}$/))),
  rateBasisPoints: z.int().check(z.gte(0), z.lte(5000)),
  effectiveFrom: z.iso.date(),
  effectiveTo: z.optional(z.iso.date()),
  source: sourceRefSchema,
  notes: z.optional(z.string()),
  synthetic: z.optional(z.literal(true)),
});
export type TaxRate = z.infer<typeof taxRateSchema>;

export const deliveryQuoteSchema = z.object({
  id: z.string().check(z.minLength(1)),
  supplierId: z.string().check(z.minLength(1)),
  zip: z.optional(z.string().check(z.regex(/^\d{5}$/))),
  feeCents: z.int().check(z.nonnegative()),
  freeOverCents: z.optional(z.int().check(z.nonnegative())),
  minOrderCents: z.optional(z.int().check(z.nonnegative())),
  leadTimeDays: z.optional(z.int().check(z.nonnegative())),
  basis: z.enum(['quote', 'catalog', 'user', 'live']),
  observedAt: iso,
  expiresAt: z.optional(iso),
  source: sourceRefSchema,
  synthetic: z.optional(z.literal(true)),
});
export type DeliveryQuote = z.infer<typeof deliveryQuoteSchema>;

export const isCurrentAt = (x: { observedAt?: string; expiresAt?: string; effectiveFrom?: string; effectiveTo?: string }, now: Date) => {
  const t = now.getTime();
  const from = x.observedAt ?? x.effectiveFrom;
  const to = x.expiresAt ?? x.effectiveTo;
  return (!from || Date.parse(from) <= t) && (!to || Date.parse(to) > t);
};
