/**
 * Availability per line (data-sources roadmap item 1): what the supplier last reported about
 * stock for an offer, compared with the packs a takeoff line needs.
 *
 * - Availability is a dated report carried by a price observation (a sync, an import, a quote or
 *   a manual entry). The latest report for the offer is used, whichever price basis carries it;
 *   allowances never count. `qty` is in the offer's sell unit (packs), as adapters record it.
 * - Nothing is assumed: no report is "not reported", a status of "unknown" stays unknown, and an
 *   in-stock report without a quantity says nothing about whether the stock covers the line.
 * - Availability never changes a price, a total or an approval. It is shown, counted and used to
 *   point at an alternative that the user may approve.
 */
import type { PriceObservation } from './price.js';

export type StockStatus = 'in-stock' | 'limited' | 'out-of-stock' | 'special-order' | 'unknown';

/** ok: reported in stock (enough, or no quantity given); attention: limited, special order or
 * out of date; problem: out of stock or fewer than needed; unknown: no usable report. */
export type AvailabilityLevel = 'ok' | 'attention' | 'problem' | 'unknown';

export interface LineAvailability {
  /** 'not-reported' when no observation of the offer carries availability */
  status: StockStatus | 'not-reported';
  level: AvailabilityLevel;
  /** reported quantity in packs */
  qty?: number;
  leadTimeDays?: number;
  /** the report's date and the observation that carries it */
  observedAt?: string;
  observationId?: string;
  /** whether the reported quantity covers the packs needed: yes, no or unknown */
  covers: 'yes' | 'no' | 'unknown';
  /** older than the limit, or carried by an expired observation */
  stale: boolean;
  /** "In stock: 42 available for 20 needed (2026-12-16)" */
  text: string;
}

export const AVAILABILITY_STALE_DAYS = 7;

const DAY = 86_400_000;

const STATUS_TEXT: Record<StockStatus, string> = {
  'in-stock': 'In stock',
  limited: 'Limited stock',
  'out-of-stock': 'Out of stock',
  'special-order': 'Special order',
  unknown: 'Availability unknown',
};

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ''));

/** The latest availability report of an offer (any basis except allowance), or null. */
export function latestAvailability(
  offerId: string,
  observations: readonly PriceObservation[],
  now: Date,
): PriceObservation | null {
  let best: PriceObservation | null = null;
  for (const o of observations) {
    if (o.offerId !== offerId || o.basis === 'allowance' || !o.availability) continue;
    if (Date.parse(o.availability.observedAt) > now.getTime()) continue; // not yet valid
    if (
      !best ||
      Date.parse(o.availability.observedAt) > Date.parse(best.availability!.observedAt) ||
      (o.availability.observedAt === best.availability!.observedAt && o.id < best.id)
    )
      best = o;
  }
  return best;
}

/**
 * Availability of an offer for a line that needs `packs` sell units (null when the packs are not
 * known, for example when the unit cannot be converted).
 */
export function lineAvailability(
  offerId: string,
  observations: readonly PriceObservation[],
  packs: number | null,
  now: Date,
  staleAfterDays = AVAILABILITY_STALE_DAYS,
): LineAvailability {
  const o = latestAvailability(offerId, observations, now);
  if (!o?.availability)
    return {
      status: 'not-reported',
      level: 'unknown',
      covers: 'unknown',
      stale: false,
      text: 'Availability not reported',
    };
  const a = o.availability;
  const day = a.observedAt.slice(0, 10);
  const expired = !!o.expiresAt && Date.parse(o.expiresAt) <= now.getTime();
  const stale = expired || now.getTime() - Date.parse(a.observedAt) > staleAfterDays * DAY;
  const covers: LineAvailability['covers'] =
    a.status === 'out-of-stock'
      ? 'no'
      : a.qty === undefined || packs === null
        ? 'unknown'
        : a.qty >= packs
          ? 'yes'
          : 'no';
  let level: AvailabilityLevel;
  if (a.status === 'unknown') level = 'unknown';
  else if (a.status === 'out-of-stock' || covers === 'no') level = 'problem';
  else if (a.status === 'limited' || a.status === 'special-order') level = 'attention';
  else level = 'ok';
  if (stale && level === 'ok') level = 'attention';
  const parts = [STATUS_TEXT[a.status]];
  if (a.qty !== undefined && a.status !== 'out-of-stock')
    parts[0] += `: ${fmt(a.qty)} available${packs !== null ? ` for ${fmt(packs)} needed${covers === 'no' ? ` (${fmt(packs - a.qty)} short)` : ''}` : ''}`;
  if (a.leadTimeDays !== undefined) parts.push(`${a.leadTimeDays} day${a.leadTimeDays === 1 ? '' : 's'} lead time`);
  const text = `${parts.join(', ')} (reported ${day}${stale ? ', may be out of date' : ''})`;
  return {
    status: a.status,
    level,
    ...(a.qty !== undefined ? { qty: a.qty } : {}),
    ...(a.leadTimeDays !== undefined ? { leadTimeDays: a.leadTimeDays } : {}),
    observedAt: a.observedAt,
    observationId: o.id,
    covers,
    stale,
    text,
  };
}

export interface AvailabilityCounts {
  ok: number;
  attention: number;
  problem: number;
  unknown: number;
}

export const emptyAvailabilityCounts = (): AvailabilityCounts => ({ ok: 0, attention: 0, problem: 0, unknown: 0 });
