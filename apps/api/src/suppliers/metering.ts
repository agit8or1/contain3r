/**
 * Data-source settings and expense protection. Every request to an external provider goes
 * through `metered`, which
 *  - refuses paid providers in free-data-only mode (the default) and when the integration is off,
 *  - enforces daily and monthly request limits and the monthly budget (per integration) and the
 *    global monthly budget, BEFORE the request is made (automatic cut-off),
 *  - answers repeated identical lookups from the cache (no second charge),
 *  - records the request (never its credentials or the user's design) in provider_request.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { one, tx, type Db, type Queryable } from '../db.js';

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

export const dsSettingsSchema = z.object({
  setupCompleted: z.boolean(),
  country: z.string().length(2),
  zip: z.string().regex(/^\d{5}$/),
  place: z.string().max(120),
  radiusMiles: z.number().int().min(1).max(500),
  preferredStores: z.array(z.string().max(120)).max(20),
  preferredSuppliers: z.array(z.string().max(120)).max(20),
  units: z.enum(['imperial', 'metric']),
  currency: z.string().regex(/^[A-Z]{3}$/),
  tax: z.object({ ratePercent: z.number().min(0).max(30).nullable(), note: z.string().max(300) }),
  autoUpdate: z.boolean(),
  freeOnly: z.boolean(),
  priorities: z.array(z.enum(PRICE_SOURCES)).min(1),
  /** prices older than this many days are "stale" (still shown, labelled) */
  staleAfterDays: z.number().int().min(1).max(3650),
  globalMonthlyBudgetCents: z.number().int().min(0),
  notifyAtPercent: z.number().int().min(1).max(100),
  aiConsent: z.boolean(),
});
export type DsSettings = z.infer<typeof dsSettingsSchema>;

/** Development default: Jacksonville, Florida 32246; free data only; no spending. */
export const DEFAULT_DS_SETTINGS: DsSettings = {
  setupCompleted: false,
  country: 'US',
  zip: '32246',
  place: 'Jacksonville, FL',
  radiusMiles: 25,
  preferredStores: [],
  preferredSuppliers: [],
  units: 'imperial',
  currency: 'USD',
  tax: { ratePercent: null, note: 'Not configured: sales tax is not added to estimates until a rate is entered.' },
  autoUpdate: false,
  freeOnly: true,
  priorities: [...PRICE_SOURCES],
  staleAfterDays: 30,
  globalMonthlyBudgetCents: 0,
  notifyAtPercent: 80,
  aiConsent: false,
};

export async function getDsSettings(q: Queryable): Promise<DsSettings> {
  const r = await one<{ settings: Partial<DsSettings> }>(q, 'SELECT settings FROM datasource_settings');
  const merged = { ...DEFAULT_DS_SETTINGS, ...(r?.settings ?? {}) };
  const ok = dsSettingsSchema.safeParse(merged);
  return ok.success ? ok.data : DEFAULT_DS_SETTINGS;
}

export async function saveDsSettings(q: Queryable, s: DsSettings, userId: string | null) {
  const v = dsSettingsSchema.parse(s);
  // every source must appear exactly once in the priority order
  if (new Set(v.priorities).size !== v.priorities.length) throw new Error('Each price source can appear only once in the priority order.');
  for (const p of PRICE_SOURCES) if (!v.priorities.includes(p)) v.priorities.push(p);
  await q.query(
    `INSERT INTO datasource_settings (id, settings, updated_by, updated_at) VALUES (true, $1, $2, now())
     ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [JSON.stringify(v), userId],
  );
  return v;
}

export class LimitReached extends Error {
  constructor(message: string, readonly reason: 'free-only' | 'disabled' | 'daily' | 'monthly' | 'budget' | 'global-budget') {
    super(message);
  }
}

export interface MeterTarget {
  integrationId: string | null;
  provider: string;
  paid: boolean;
  enabled: boolean;
  dailyLimit: number | null;
  monthlyLimit: number | null;
  monthlyBudgetCents: number | null;
  costPerRequestMicro: number;
}

export interface Usage {
  today: number;
  month: number;
  monthCostMicro: number;
}

export async function usageFor(q: Queryable, integrationId: string | null, provider: string): Promise<Usage> {
  const r = await one<{ today: string; month: string; cost: string }>(
    q,
    `SELECT count(*) FILTER (WHERE at >= date_trunc('day', now()) AND NOT cached AND blocked IS NULL) AS today,
            count(*) FILTER (WHERE NOT cached AND blocked IS NULL) AS month,
            coalesce(sum(cost_micro), 0) AS cost
       FROM provider_request
      WHERE at >= date_trunc('month', now()) AND (($1::text IS NOT NULL AND integration_id = $1) OR ($1::text IS NULL AND provider = $2))`,
    [integrationId, provider],
  );
  return { today: Number(r?.today ?? 0), month: Number(r?.month ?? 0), monthCostMicro: Number(r?.cost ?? 0) };
}

export async function globalMonthCostMicro(q: Queryable): Promise<number> {
  const r = await one<{ cost: string }>(q, `SELECT coalesce(sum(cost_micro), 0) AS cost FROM provider_request WHERE at >= date_trunc('month', now())`);
  return Number(r?.cost ?? 0);
}

/** Throws LimitReached when one more request is not allowed. */
export async function checkAllowed(q: Queryable, t: MeterTarget, s: DsSettings): Promise<Usage> {
  if (!t.enabled) throw new LimitReached('This integration is disabled.', 'disabled');
  if (t.paid && s.freeOnly) throw new LimitReached('Free-data-only mode is on: paid providers are not contacted. An administrator can turn it off under Data Sources → API usage and expenses.', 'free-only');
  const u = await usageFor(q, t.integrationId, t.provider);
  if (t.dailyLimit !== null && u.today >= t.dailyLimit) throw new LimitReached(`Daily request limit reached (${t.dailyLimit}).`, 'daily');
  if (t.monthlyLimit !== null && u.month >= t.monthlyLimit) throw new LimitReached(`Monthly request limit reached (${t.monthlyLimit}).`, 'monthly');
  if (t.paid) {
    // a paid integration needs a budget and its cost per request: without them nothing is spent
    if (t.monthlyBudgetCents === null || t.monthlyBudgetCents <= 0) throw new LimitReached('No monthly budget is set for this paid provider, so no paid requests are made.', 'budget');
    if (t.costPerRequestMicro <= 0) throw new LimitReached('Set the cost per request (from your plan) for this paid provider before it is used, so its spending can be limited.', 'budget');
    const budgetMicro = t.monthlyBudgetCents * 10_000;
    if (u.monthCostMicro + t.costPerRequestMicro > budgetMicro)
      throw new LimitReached(t.monthlyBudgetCents ? `Monthly budget for this provider reached ($${(t.monthlyBudgetCents / 100).toFixed(2)}).` : 'No monthly budget is set for this paid provider, so no paid requests are made.', 'budget');
    const g = await globalMonthCostMicro(q);
    if (g + t.costPerRequestMicro > s.globalMonthlyBudgetCents * 10_000) throw new LimitReached(`The overall monthly API budget ($${(s.globalMonthlyBudgetCents / 100).toFixed(2)}) would be exceeded.`, 'global-budget');
  }
  return u;
}

export const cacheKey = (parts: unknown) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

export interface MeteredOptions {
  purpose: 'test' | 'search' | 'sync' | 'lookup' | 'import-url';
  userId: string | null;
  /** identical requests within ttlHours are answered from the cache */
  cache?: { key: string; ttlHours: number };
  now?: Date;
}

/**
 * Runs one provider request under the limits. `fn` returns the JSON to keep (it must not
 * contain credentials). Returns the response and whether it came from the cache.
 *
 * Atomic: the limit check and a reservation row (carrying the expected cost) are written in one
 * transaction under an advisory lock — one lock for all paid providers (so the global budget
 * holds), one per free provider — so concurrent requests and workers cannot overshoot a limit.
 * The reservation is then completed with the outcome. Nothing here retries.
 */
export async function metered<T>(db: Db, t: MeterTarget, s: DsSettings, o: MeteredOptions, fn: () => Promise<{ data: T; status?: number }>): Promise<{ data: T; cached: boolean; fetchedAt: string }> {
  if (o.cache) {
    const hit = await one<{ response: T; fetched_at: Date }>(db, 'SELECT response, fetched_at FROM provider_cache WHERE provider = $1 AND key = $2 AND expires_at > now()', [t.provider, o.cache.key]);
    if (hit) {
      await db.query('INSERT INTO provider_request (integration_id, provider, purpose, ok, cached, cost_micro, user_id) VALUES ($1,$2,$3,true,true,0,$4)', [t.integrationId, t.provider, o.purpose, o.userId]);
      return { data: hit.response, cached: true, fetchedAt: new Date(hit.fetched_at).toISOString() };
    }
  }
  let reservation: string;
  try {
    reservation = await tx(db, async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [t.paid ? 'contain3r:paid-providers' : `contain3r:provider:${t.provider}`]);
      await checkAllowed(c, t, s);
      const r = await one<{ id: string }>(
        c,
        "INSERT INTO provider_request (integration_id, provider, purpose, ok, cost_micro, user_id, note) VALUES ($1,$2,$3,false,$4,$5,'reserved') RETURNING id",
        [t.integrationId, t.provider, o.purpose, t.costPerRequestMicro, o.userId],
      );
      return r!.id;
    });
  } catch (e) {
    if (e instanceof LimitReached)
      await db.query('INSERT INTO provider_request (integration_id, provider, purpose, ok, cost_micro, user_id, blocked) VALUES ($1,$2,$3,false,0,$4,$5)', [t.integrationId, t.provider, o.purpose, o.userId, e.reason]);
    throw e;
  }
  try {
    const r = await fn();
    await db.query('UPDATE provider_request SET ok = true, status = $2, note = NULL WHERE id = $1', [reservation, r.status ?? null]);
    if (o.cache)
      await db.query(
        `INSERT INTO provider_cache (provider, key, response, expires_at) VALUES ($1,$2,$3, now() + make_interval(hours => $4))
         ON CONFLICT (provider, key) DO UPDATE SET response = EXCLUDED.response, fetched_at = now(), expires_at = EXCLUDED.expires_at`,
        [t.provider, o.cache.key, JSON.stringify(r.data), o.cache.ttlHours],
      );
    return { data: r.data, cached: false, fetchedAt: new Date().toISOString() };
  } catch (e) {
    // a failed paid request may still be billed by the provider: its reserved cost stays counted
    await db.query('UPDATE provider_request SET ok = false, status = $2, note = $3 WHERE id = $1', [reservation, (e as { status?: number }).status ?? null, String((e as Error).message).slice(0, 300)]);
    throw e;
  }
}
