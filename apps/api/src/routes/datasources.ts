/**
 * Settings → Data Sources & Integrations: overview dashboard, settings (location, units,
 * pricing priorities, free-data-only mode, budgets), the provider catalog with each provider's
 * integration state, enabling a provider (terms acceptance), limits, connection tests, usage and
 * expenses, synchronisation history, universal search and product URL import.
 *
 * Credentials are never returned. Only search words or a product URL leave the server, never
 * a design. Paid providers are contacted only within limits (suppliers/metering.ts).
 */
import { productSchema, type Product } from '@contain3r/catalog';
import { z } from 'zod';
import { audit } from '../audit.js';
import { all, one, tx, type Db, type Queryable } from '../db.js';
import { ADMIN, HttpError, PUBLIC, USER, type RouteDef } from '../http.js';
import { ACCESS_CLASSES, can, defaultAccessClass, PERMISSIONS, permissionsFor, takeToken, type AccessClass, type Actor } from '../suppliers/access.js';
import { extractProduct } from '../import/product-page.js';
import { FetchRefused, robotsAllows, safeFetch } from '../safe-fetch.js';
import { searchEnergyStar, searchLocal, type SearchResult, type SourceOutcome } from '../search/universal.js';
import { newId } from '../secrets.js';
import { cacheKey, dsSettingsSchema, getDsSettings, LimitReached, metered, PRICE_SOURCE_LABEL, PRICE_SOURCES, saveDsSettings, usageFor, type MeterTarget } from '../suppliers/metering.js';
import { PROVIDERS, providerByKey, type Provider } from '../suppliers/providers.js';
import { searchHomeDepot } from '../suppliers/searchapi.js';
import { upsertProduct } from '../suppliers/store.js';
import { insertObservation } from './suppliers.js';
import { isCategoryPath, isValidGtin, SELL_UNITS } from '@contain3r/catalog';
import { loadCredentials } from '../suppliers/sync.js';
import { testAi } from './ai.js';

export interface IntegrationRow {
  id: string;
  supplier_id: string;
  adapter: string;
  provider: string | null;
  enabled: boolean;
  paid: boolean;
  settings: Record<string, unknown>;
  terms_version: string | null;
  terms_accepted_at: Date | null;
  refresh_interval_hours: number | null;
  daily_request_limit: number | null;
  monthly_request_limit: number | null;
  monthly_budget_cents: string | null;
  cost_per_request_micro: string;
  last_test_at: Date | null;
  last_test_ok: boolean | null;
  last_test_message: string | null;
  categories: string[];
  access_class: AccessClass;
  owner_user_id: string | null;
}

export const INTEGRATION_COLS = `i.id, i.supplier_id, i.adapter, i.provider, i.enabled, i.paid, i.settings, i.terms_version, i.terms_accepted_at, i.refresh_interval_hours,
  i.daily_request_limit, i.monthly_request_limit, i.monthly_budget_cents, i.cost_per_request_micro, i.last_test_at, i.last_test_ok, i.last_test_message, i.categories, i.access_class, i.owner_user_id`;

export async function integrationFor(q: Queryable, p: Provider): Promise<IntegrationRow | null> {
  return one<IntegrationRow>(q, `SELECT ${INTEGRATION_COLS} FROM integration i WHERE i.provider = $1 AND i.access_class <> 'personal' ORDER BY i.created_at LIMIT 1`, [p.key]);
}

export const meterTarget = (p: Provider, i: IntegrationRow | null): MeterTarget => ({
  integrationId: i?.id ?? null,
  provider: p.key,
  paid: i?.paid ?? p.paid,
  enabled: !!i?.enabled,
  dailyLimit: i?.daily_request_limit ?? null,
  monthlyLimit: i?.monthly_request_limit ?? null,
  monthlyBudgetCents: i?.monthly_budget_cents == null ? null : Number(i.monthly_budget_cents),
  costPerRequestMicro: Number(i?.cost_per_request_micro ?? p.defaultCostMicro ?? 0),
});

const termsVersion = (p: Provider) => `${p.termsUrl ?? p.registrationUrl ?? p.key} (reviewed ${p.checkedOn})`;

/** One request that proves the connection works (counted like any other request). */
async function testConnection(q: Db, vault: Parameters<typeof loadCredentials>[1], p: Provider, i: IntegrationRow, userId: string): Promise<{ ok: boolean; message: string }> {
  const s = await getDsSettings(q);
  const creds = await loadCredentials(q, vault, i.id);
  const missing = p.credentials.filter((c) => c.required && !creds[c.name]).map((c) => c.label);
  if (missing.length) return { ok: false, message: `Missing: ${missing.join(', ')}.` };
  try {
    if (p.key === 'energystar') {
      const r = await metered(q, { ...meterTarget(p, i), enabled: true }, s, { purpose: 'test', userId }, async () => {
        const out = await searchEnergyStar('heat pump', { datasets: ['heatPumps'], perDataset: 1, ...(creds.appToken ? { appToken: creds.appToken } : {}) });
        if (out.errors.length && !out.results.length) throw new Error(out.errors.join('; '));
        return { data: { count: out.results.length } };
      });
      return { ok: true, message: `Connected: the ENERGY STAR heat pump dataset answered (${(r.data as { count: number }).count} record read).` };
    }
    if (p.key === 'searchapi-home-depot') {
      const r = await metered(q, { ...meterTarget(p, i), enabled: true }, s, { purpose: 'test', userId }, async () => {
        const out = await searchHomeDepot({ q: '2x4x8', apiKey: creds.apiKey!, zip: s.zip });
        return { data: { count: out.results.length } };
      });
      return { ok: true, message: `Connected: SearchAPI answered with ${(r.data as { count: number }).count} Home Depot results for a test search near ${s.zip}.` };
    }
    if (p.group === 'ai' && p.adapter) return await testAi(q, vault as never, p, i, userId);
    return { ok: false, message: 'This provider has no connection test because Contain3r has no connector for it yet.' };
  } catch (e) {
    return { ok: false, message: e instanceof LimitReached ? e.message : `The connection failed: ${(e as Error).message.slice(0, 300)}` };
  }
}

/**
 * Reads one public product page: robots.txt first (a disallowed path is not fetched), then the page
 * (SSRF-protected, metered as url-import), and returns what it publishes as a draft for review.
 * Throws FetchRefused or LimitReached. Used by the URL import and by AI-suggested pages.
 */
export async function readProductPage(db: Db, s: Awaited<ReturnType<typeof getDsSettings>>, userId: string, target: URL) {
  const t: MeterTarget = { integrationId: null, provider: 'url-import', paid: false, enabled: true, dailyLimit: 500, monthlyLimit: null, monthlyBudgetCents: null, costPerRequestMicro: 0 };
  let robots = '';
  try {
    robots = (await safeFetch(`${target.protocol}//${target.host}/robots.txt`, { accept: ['text/plain'], maxBytes: 512 * 1024, timeoutMs: 6000 })).body.toString('utf8');
  } catch (e) {
    if (!(e instanceof FetchRefused) || e.code === 'address' || e.code === 'scheme' || e.code === 'port' || e.code === 'credentials') throw e;
    // no robots.txt (404, or not plain text): nothing is disallowed
  }
  if (robots && !robotsAllows(robots, target.pathname + target.search)) throw new FetchRefused('The site’s robots.txt does not allow automated access to this page. Enter the details by hand from the page instead.', 'robots');
  const r = await metered(db, t, s, { purpose: 'import-url', userId }, async () => {
    const page = await safeFetch(target.toString(), { accept: ['text/html', 'application/xhtml+xml'], maxBytes: 3 * 1024 * 1024, timeoutMs: 12_000 });
    return { data: { finalUrl: page.finalUrl, fetchedAt: page.fetchedAt, sha256: page.sha256, bytes: page.bytes, draft: extractProduct(page.body.toString('utf8'), page.finalUrl) }, status: page.status };
  });
  return r.data;
}

export const datasourceRoutes: RouteDef<any, any>[] = [ // eslint-disable-line @typescript-eslint/no-explicit-any
  {
    method: 'GET',
    url: '/api/datasources/overview',
    access: ADMIN,
    summary: 'Dashboard: products, verified specifications, current/missing/stale prices, connections, failures, schedules, usage and expenses',
    handler: async ({ deps }) => {
      const s = await getDsSettings(deps.db);
      const p = await one<Record<string, string>>(
        deps.db,
        `WITH cur AS (
           SELECT o.product_id, max(po.observed_at) AS latest
             FROM offer o JOIN price_observation po ON po.offer_id = o.id
            WHERE po.expires_at IS NULL OR po.expires_at > now()
            GROUP BY o.product_id)
         SELECT (SELECT count(*) FROM product) AS total,
                (SELECT count(*) FROM product WHERE synthetic) AS synthetic,
                (SELECT count(*) FROM product WHERE level IN ('verified-manufacturer','verified-supplier')) AS verified,
                (SELECT count(*) FROM product WHERE level = 'imported') AS imported,
                (SELECT count(*) FROM cur) AS priced,
                (SELECT count(*) FROM cur WHERE latest < now() - make_interval(days => $1)) AS stale,
                (SELECT count(*) FROM price_observation) AS observations`,
        [s.staleAfterDays],
      );
      const ints = await one<Record<string, string | Date | null>>(
        deps.db,
        `SELECT count(*) FILTER (WHERE enabled) AS connected, count(*) FILTER (WHERE NOT enabled) AS disconnected,
                count(*) FILTER (WHERE enabled AND refresh_interval_hours IS NOT NULL) AS scheduled,
                (SELECT count(*) FROM sync_run WHERE status = 'failed' AND started_at > now() - interval '30 days') AS failed30,
                (SELECT max(finished_at) FROM sync_run WHERE status IN ('ok','partial')) AS last_success,
                (SELECT min(coalesce((SELECT max(r.started_at) FROM sync_run r WHERE r.integration_id = i2.id), now()) + make_interval(hours => i2.refresh_interval_hours))
                   FROM integration i2 WHERE i2.enabled AND i2.refresh_interval_hours IS NOT NULL) AS next_scheduled
           FROM integration`,
      );
      const u = await one<Record<string, string>>(
        deps.db,
        `SELECT count(*) FILTER (WHERE at >= date_trunc('day', now()) AND NOT cached) AS today,
                count(*) FILTER (WHERE NOT cached) AS month, count(*) FILTER (WHERE cached) AS cached,
                coalesce(sum(cost_micro), 0) AS cost_micro, count(*) FILTER (WHERE NOT ok AND blocked IS NULL) AS failed,
                count(*) FILTER (WHERE blocked IS NOT NULL) AS blocked
           FROM provider_request WHERE at >= date_trunc('month', now())`,
      );
      const total = Number(p?.total ?? 0);
      return {
        products: {
          total,
          synthetic: Number(p?.synthetic ?? 0),
          verifiedSpecifications: Number(p?.verified ?? 0),
          imported: Number(p?.imported ?? 0),
          withCurrentPrice: Number(p?.priced ?? 0),
          missingPrice: total - Number(p?.priced ?? 0),
          stalePrice: Number(p?.stale ?? 0),
          priceObservations: Number(p?.observations ?? 0),
        },
        integrations: {
          connected: Number(ints?.connected ?? 0),
          disconnected: Number(ints?.disconnected ?? 0),
          scheduled: Number(ints?.scheduled ?? 0),
          failedSyncs30d: Number(ints?.failed30 ?? 0),
          lastSuccessfulUpdate: ints?.last_success ? new Date(ints.last_success).toISOString() : null,
          nextScheduledUpdate: ints?.next_scheduled ? new Date(ints.next_scheduled).toISOString() : null,
        },
        usage: {
          requestsToday: Number(u?.today ?? 0),
          requestsThisMonth: Number(u?.month ?? 0),
          cachedThisMonth: Number(u?.cached ?? 0),
          failedThisMonth: Number(u?.failed ?? 0),
          blockedThisMonth: Number(u?.blocked ?? 0),
          estimatedCostThisMonthCents: Math.round(Number(u?.cost_micro ?? 0) / 10_000),
          globalMonthlyBudgetCents: s.globalMonthlyBudgetCents,
        },
        freeOnly: s.freeOnly,
        staleAfterDays: s.staleAfterDays,
        providers: {
          total: PROVIDERS.length,
          working: PROVIDERS.filter((x) => x.implementation === 'working').length,
          awaitingCredentials: PROVIDERS.filter((x) => x.implementation === 'awaiting-credentials').length,
          referenceOnly: PROVIDERS.filter((x) => x.implementation === 'reference-only').length,
          notImplemented: PROVIDERS.filter((x) => x.implementation === 'not-implemented').length,
          notAvailable: PROVIDERS.filter((x) => x.implementation === 'not-available').length,
        },
      };
    },
  },
  {
    method: 'GET',
    url: '/api/datasources/settings',
    access: USER,
    summary: 'Location, units, currency, tax, pricing priorities, free-data-only mode and budgets',
    handler: async ({ deps }) => ({ settings: await getDsSettings(deps.db), priceSources: PRICE_SOURCES.map((k) => ({ key: k, label: PRICE_SOURCE_LABEL[k] })) }),
  },
  {
    method: 'PUT',
    url: '/api/datasources/settings',
    access: ADMIN,
    summary: 'Save data-source settings (validated; every price source kept exactly once in the priority order)',
    body: dsSettingsSchema,
    handler: async (ctx) => {
      const before = await getDsSettings(ctx.deps.db);
      let saved;
      try {
        saved = await saveDsSettings(ctx.deps.db, ctx.body, ctx.user.id);
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      const changed = Object.keys(saved).filter((k) => JSON.stringify((saved as Record<string, unknown>)[k]) !== JSON.stringify((before as Record<string, unknown>)[k]));
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'datasources.settings', subject: 'datasource_settings', detail: { changed } });
      return { settings: saved };
    },
  },
  {
    method: 'GET',
    url: '/api/datasources/providers',
    access: ADMIN,
    summary: 'Provider catalog with each provider’s integration, limits, usage, last test and last sync (never credential values)',
    handler: async ({ deps }) => {
      const out = [];
      for (const p of PROVIDERS) {
        const i = await integrationFor(deps.db, p);
        const creds = i ? await all<{ name: string; updated_at: Date }>(deps.db, 'SELECT name, updated_at FROM integration_credential WHERE integration_id = $1', [i.id]) : [];
        const run = i ? await one<Record<string, unknown>>(deps.db, 'SELECT id, status, started_at, finished_at, products_seen, prices_recorded, message, errors FROM sync_run WHERE integration_id = $1 ORDER BY started_at DESC LIMIT 1', [i.id]) : null;
        const lastOk = i ? await one<{ at: Date }>(deps.db, "SELECT max(finished_at) AS at FROM sync_run WHERE integration_id = $1 AND status IN ('ok','partial')", [i.id]) : null;
        const usage = await usageFor(deps.db, i?.id ?? null, p.key);
        out.push({
          ...p,
          integration: i
            ? {
                id: i.id,
                supplierId: i.supplier_id,
                enabled: i.enabled,
                paid: i.paid,
                settings: i.settings,
                termsVersion: i.terms_version,
                termsAcceptedAt: i.terms_accepted_at,
                refreshIntervalHours: i.refresh_interval_hours,
                dailyLimit: i.daily_request_limit,
                monthlyLimit: i.monthly_request_limit,
                monthlyBudgetCents: i.monthly_budget_cents == null ? null : Number(i.monthly_budget_cents),
                costPerRequestMicro: Number(i.cost_per_request_micro),
                categories: i.categories,
                lastTest: i.last_test_at ? { at: i.last_test_at, ok: i.last_test_ok, message: i.last_test_message } : null,
                lastRun: run,
                lastSuccessfulSync: lastOk?.at ?? null,
                credentials: creds.map((c) => ({ name: c.name, updatedAt: c.updated_at })),
                accessClass: i.access_class,
                grants: await all(deps.db, 'SELECT subject_kind, subject, permissions, granted_at FROM integration_grant WHERE integration_id = $1 ORDER BY granted_at', [i.id]),
              }
            : null,
          usage: { today: usage.today, month: usage.month, monthCostCents: Math.round(usage.monthCostMicro / 10_000) },
        });
      }
      return out;
    },
  },
  {
    method: 'POST',
    url: '/api/datasources/providers/:key/connect',
    access: ADMIN,
    summary: 'Create (or re-use) the integration for a provider and record acceptance of its terms; paid providers start disabled with no budget',
    body: z.object({ acceptTerms: z.literal(true), permittedUses: z.array(z.enum(['own-purchasing', 'estimating', 'price-comparison', 'catalog'])).min(1).default(['estimating', 'catalog']) }),
    handler: async (ctx) => {
      const p = providerByKey(ctx.params.key!);
      if (!p) throw new HttpError(404, 'No such provider.');
      if (!p.adapter) throw new HttpError(409, `${p.name} has no connector in Contain3r (${p.implementation}). Nothing was created.`);
      const r = await tx(ctx.deps.db, async (c) => {
        let i = await integrationFor(c, p);
        if (!i) {
          let sid = (await one<{ id: string }>(c, 'SELECT id FROM supplier WHERE name = $1', [p.name]))?.id;
          if (!sid) {
            sid = newId('sup');
            await c.query('INSERT INTO supplier(id, name, kind, website, notes) VALUES ($1,$2,$3,$4,$5)', [sid, p.name, p.supplierKind ?? 'data-source', p.registrationUrl ?? null, `Provider ${p.key}`]);
          }
          const existing = await one<{ id: string }>(c, 'SELECT id FROM integration WHERE supplier_id = $1 AND adapter = $2', [sid, p.adapter]);
          const iid = existing?.id ?? newId('int');
          if (existing) await c.query('UPDATE integration SET provider = $2, paid = $3, access_class = $4 WHERE id = $1', [iid, p.key, p.paid, defaultAccessClass(p)]);
          else
            await c.query('INSERT INTO integration(id, supplier_id, adapter, provider, paid, cost_per_request_micro, access_class, settings) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [
              iid,
              sid,
              p.adapter,
              p.key,
              p.paid,
              p.defaultCostMicro ?? 0,
              defaultAccessClass(p),
              JSON.stringify(p.key === 'energystar' ? { datasets: ['heatPumps', 'waterHeaters', 'dehumidifiers', 'ventilatingFans', 'ceilingFans', 'stormWindows'], limit: 200 } : {}),
            ]);
          i = (await one<IntegrationRow>(c, `SELECT ${INTEGRATION_COLS} FROM integration i WHERE i.id = $1`, [iid]))!;
        }
        await c.query('UPDATE integration SET terms_version = $2, permitted_uses = $3, terms_accepted_by = $4, terms_accepted_at = now() WHERE id = $1', [i.id, termsVersion(p), ctx.body.permittedUses, ctx.user.id]);
        // free sources may be switched on straight away; paid ones stay off until limits and a budget are set
        if (!p.paid) await c.query('UPDATE integration SET enabled = true WHERE id = $1', [i.id]);
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'datasources.connect', subject: `integration:${i.id}`, detail: { provider: p.key, terms: termsVersion(p) } });
        return { integrationId: i.id, enabled: !p.paid };
      });
      return r;
    },
  },
  {
    method: 'PUT',
    url: '/api/integrations/:iid/limits',
    access: ADMIN,
    summary: 'Request limits, monthly budget, cost per request, categories and refresh interval of an integration',
    body: z.object({
      dailyLimit: z.number().int().min(0).max(1_000_000).nullable(),
      monthlyLimit: z.number().int().min(0).max(10_000_000).nullable(),
      monthlyBudgetCents: z.number().int().min(0).max(100_000_000).nullable(),
      costPerRequestMicro: z.number().int().min(0).max(100_000_000),
      categories: z.array(z.string().max(120)).max(50).default([]),
    }),
    handler: async (ctx) => {
      const r = await ctx.deps.db.query(
        'UPDATE integration SET daily_request_limit = $2, monthly_request_limit = $3, monthly_budget_cents = $4, cost_per_request_micro = $5, categories = $6 WHERE id = $1',
        [ctx.params.iid, ctx.body.dailyLimit, ctx.body.monthlyLimit, ctx.body.monthlyBudgetCents, ctx.body.costPerRequestMicro, ctx.body.categories],
      );
      if (!r.rowCount) throw new HttpError(404, 'No such integration.');
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.limits', subject: `integration:${ctx.params.iid}`, detail: ctx.body });
      return undefined;
    },
  },
  {
    method: 'POST',
    url: '/api/integrations/:iid/test',
    access: ADMIN,
    summary: 'Test the connection with one request (counted against the limits; paid providers need free-data-only mode off and a budget)',
    handler: async (ctx) => {
      const i = await one<IntegrationRow>(ctx.deps.db, `SELECT ${INTEGRATION_COLS} FROM integration i WHERE i.id = $1`, [ctx.params.iid]);
      if (!i) throw new HttpError(404, 'No such integration.');
      const p = i.provider ? providerByKey(i.provider) : undefined;
      const r = p ? await testConnection(ctx.deps.db, ctx.deps.vault, p, i, ctx.user.id) : { ok: false, message: 'This integration is not linked to a known provider.' };
      await ctx.deps.db.query('UPDATE integration SET last_test_at = now(), last_test_ok = $2, last_test_message = $3 WHERE id = $1', [i.id, r.ok, r.message]);
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.test', subject: `integration:${i.id}`, detail: { ok: r.ok } });
      return r;
    },
  },
  {
    method: 'POST',
    url: '/api/datasources/disable-paid',
    access: ADMIN,
    summary: 'Emergency stop: disable every paid integration and switch free-data-only mode on',
    handler: async (ctx) =>
      tx(ctx.deps.db, async (c) => {
        const r = await c.query('UPDATE integration SET enabled = false WHERE paid AND enabled');
        const s = await getDsSettings(c);
        await saveDsSettings(c, { ...s, freeOnly: true }, ctx.user.id);
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'datasources.disable-paid', subject: 'integration:*', detail: { disabled: r.rowCount } });
        return { disabled: r.rowCount ?? 0 };
      }),
  },
  {
    method: 'GET',
    url: '/api/datasources/usage',
    access: ADMIN,
    summary: 'Requests and estimated expenses per provider, today and this month, with limits',
    handler: async ({ deps }) =>
      all(
        deps.db,
        `SELECT r.provider, r.integration_id,
                count(*) FILTER (WHERE r.at >= date_trunc('day', now()) AND NOT r.cached) AS today,
                count(*) FILTER (WHERE NOT r.cached) AS month, count(*) FILTER (WHERE r.cached) AS cached,
                count(*) FILTER (WHERE NOT r.ok AND r.blocked IS NULL) AS failed, count(*) FILTER (WHERE r.blocked IS NOT NULL) AS blocked, coalesce(sum(r.cost_micro), 0) AS cost_micro, max(r.at) AS last_at,
                i.daily_request_limit, i.monthly_request_limit, i.monthly_budget_cents, i.paid
           FROM provider_request r LEFT JOIN integration i ON i.id = r.integration_id
          WHERE r.at >= date_trunc('month', now())
          GROUP BY r.provider, r.integration_id, i.daily_request_limit, i.monthly_request_limit, i.monthly_budget_cents, i.paid
          ORDER BY r.provider`,
      ),
  },
  {
    method: 'GET',
    url: '/api/datasources/history',
    access: ADMIN,
    summary: 'Synchronisation runs and recent provider requests (newest first)',
    handler: async ({ deps }) => ({
      runs: await all(
        deps.db,
        `SELECT r.id, r.status, r.started_at, r.finished_at, r.products_seen, r.prices_recorded, r.message, jsonb_array_length(r.errors) AS error_count, i.provider, i.adapter, s.name AS supplier
           FROM sync_run r JOIN integration i ON i.id = r.integration_id JOIN supplier s ON s.id = i.supplier_id ORDER BY r.started_at DESC LIMIT 100`,
      ),
      requests: await all(deps.db, 'SELECT id, provider, purpose, at, ok, cached, blocked, status, cost_micro, note FROM provider_request ORDER BY at DESC LIMIT 100'),
    }),
  },
  {
    method: 'PUT',
    url: '/api/integrations/:iid/access',
    access: ADMIN,
    summary: 'Set who may use an integration: its access class and explicit grants (user, role or all signed-in users)',
    body: z.object({
      accessClass: z.enum(ACCESS_CLASSES).refine((c) => c !== 'personal', 'Personal integrations are created by their owner.'),
      grants: z
        .array(z.object({ subjectKind: z.enum(['user', 'role', 'signed-in']), subject: z.string().trim().min(1).max(80), permissions: z.array(z.enum(PERMISSIONS)).min(1) }))
        .max(200),
    }),
    handler: async (ctx) => {
      const i = await one<{ access_class: string }>(ctx.deps.db, 'SELECT access_class FROM integration WHERE id = $1', [ctx.params.iid]);
      if (!i) throw new HttpError(404, 'No such integration.');
      if (i.access_class === 'personal') throw new HttpError(403, 'A personal integration belongs to its owner.');
      await tx(ctx.deps.db, async (c) => {
        await c.query('UPDATE integration SET access_class = $2 WHERE id = $1', [ctx.params.iid, ctx.body.accessClass]);
        await c.query('DELETE FROM integration_grant WHERE integration_id = $1', [ctx.params.iid]);
        for (const g of ctx.body.grants)
          await c.query('INSERT INTO integration_grant (integration_id, subject_kind, subject, permissions, granted_by) VALUES ($1,$2,$3,$4,$5)', [ctx.params.iid, g.subjectKind, g.subjectKind === 'signed-in' ? '*' : g.subject, g.permissions, ctx.user.id]);
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.access', subject: `integration:${ctx.params.iid}`, detail: ctx.body });
      });
      return undefined;
    },
  },
  {
    method: 'GET',
    url: '/api/integrations/:iid/my-permissions',
    access: USER,
    summary: 'What the signed-in user may do with an integration',
    handler: async (ctx) => {
      const i = await one<{ id: string; access_class: AccessClass; owner_user_id: string | null }>(ctx.deps.db, 'SELECT id, access_class, owner_user_id FROM integration WHERE id = $1', [ctx.params.iid]);
      if (!i) throw new HttpError(404, 'No such integration.');
      return [...(await permissionsFor(ctx.deps.db, { id: ctx.user.id, role: ctx.user.role }, i))];
    },
  },
  /* ------------------------------------------------------------ universal search */
  {
    method: 'GET',
    url: '/api/search',
    access: PUBLIC,
    summary: 'Search the local catalog and every enabled external source at once; each source reports its own outcome',
    query: z.object({ q: z.string().trim().min(2).max(200), sources: z.string().max(200).optional() }),
    handler: async (ctx) => {
      const { deps, query } = ctx;
      const actor: Actor | null = ctx.session ? { id: ctx.session.user.id, role: ctx.session.user.role } : null;
      if (!actor && !takeToken(`search:${ctx.ip}`, 20)) throw new HttpError(429, 'Too many searches from this address; wait a minute or sign in.');
      const s = await getDsSettings(deps.db);
      const want = query.sources ? new Set(query.sources.split(',')) : null;
      const results: SearchResult[] = [];
      const outcomes: SourceOutcome[] = [];
      if (!want || want.has('local')) {
        const r = await searchLocal(deps.db, query.q, s.staleAfterDays);
        // anonymous visitors see product records, not prices recorded by this instance's users
        // (quotes and account prices may be negotiated)
        if (!actor) for (const x of r) x.price = null;
        results.push(...r);
        outcomes.push({ source: 'local', label: 'Local catalog', status: r.length ? 'ok' : 'empty', count: r.length });
      }
      for (const p of PROVIDERS.filter((x) => x.searchable && (!want || want.has(x.key)))) {
        const i = await integrationFor(deps.db, p);
        if (!i?.enabled) {
          if (actor?.role === 'admin') outcomes.push({ source: p.key, label: p.name, status: 'skipped', count: 0, message: i ? 'Disabled.' : 'Not connected (Data Sources).' });
          continue;
        }
        // restricted providers are invisible to people without access (not even named)
        if (!(await can(deps.db, actor, i, 'search'))) continue;
        try {
          const creds = await loadCredentials(deps.db, deps.vault, i.id);
          // the cache is per integration: results of a private source are only served to people
          // allowed to search it (checked above)
          const key = cacheKey([i.id, query.q.toLowerCase(), s.zip]);
          const r = await metered(deps.db, meterTarget(p, i), s, { purpose: 'search', userId: actor?.id ?? null, cache: { key, ttlHours: p.paid ? 24 : 6 } }, async () => {
            if (p.key === 'energystar') {
              const out = await searchEnergyStar(query.q, { perDataset: 4, ...(creds.appToken ? { appToken: creds.appToken } : {}) });
              if (out.errors.length && !out.results.length) throw new Error(out.errors.join('; '));
              return { data: out.results };
            }
            if (p.key === 'searchapi-home-depot') {
              if (!creds.apiKey) throw new Error('No API key saved.');
              const out = await searchHomeDepot({ q: query.q, apiKey: creds.apiKey, zip: s.zip });
              return { data: out.results };
            }
            throw new Error('no search implementation');
          });
          const list = r.data as SearchResult[];
          results.push(...list);
          outcomes.push({ source: p.key, label: p.name, status: list.length ? 'ok' : 'empty', count: list.length, cached: r.cached, fetchedAt: r.fetchedAt });
        } catch (e) {
          outcomes.push({ source: p.key, label: p.name, status: e instanceof LimitReached ? 'skipped' : 'failed', count: 0, message: (e as Error).message.slice(0, 300) });
        }
      }
      return { query: query.q, zip: s.zip, results, sources: outcomes };
    },
  },
  {
    method: 'POST',
    url: '/api/catalog/save-external',
    access: USER,
    summary: 'Save a reviewed external product record (search result or URL import) to the local catalog',
    body: z.object({ record: z.unknown() }),
    handler: async (ctx) => {
      const parsed = productSchema.safeParse(ctx.body.record);
      if (!parsed.success) throw new HttpError(400, 'The product record is not valid: ' + parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      const p = parsed.data as Product;
      if (p.synthetic) throw new HttpError(400, 'Synthetic records are not saved from external sources.');
      const id = await tx(ctx.deps.db, async (c) => {
        const r = await upsertProduct(c, p, { userId: ctx.user.id });
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'catalog.save-external', subject: `product:${r.id}`, detail: { action: r.action, source: p.verification?.source?.kind, ref: p.verification?.source?.ref } });
        return r;
      });
      return id;
    },
  },
  /* ------------------------------------------------------------ product URL import */
  {
    method: 'POST',
    url: '/api/catalog/import-url/save',
    access: USER,
    summary: 'Save a reviewed product-page draft: the product (source: the page, retrieval time, content hash) and, only if the user confirms it, the page price as a user-recorded price with its evidence',
    body: z.object({
      url: z.url({ protocol: /^https?$/ }),
      fetchedAt: z.iso.datetime(),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      kind: z.enum(['supplier-listing', 'manufacturer-document']),
      category: z.string().refine(isCategoryPath, 'Choose a category.'),
      manufacturer: z.string().trim().min(1).max(200),
      brand: z.string().trim().max(200).optional(),
      name: z.string().trim().min(1).max(300),
      model: z.string().trim().max(120).optional(),
      gtin: z.string().trim().refine((g) => isValidGtin(g.replace(/\D/g, '')), 'Not a valid UPC/EAN/GTIN.').optional(),
      description: z.string().trim().max(5000).optional(),
      images: z.array(z.url({ protocol: /^https$/ })).max(8).default([]),
      documents: z.array(z.object({ title: z.string().trim().min(1).max(200), url: z.url({ protocol: /^https?$/ }), kind: z.enum(['datasheet', 'installation', 'approval', 'warranty', 'sds', 'other']) })).max(20).default([]),
      specs: z.array(z.object({ name: z.string().trim().min(1).max(64), value: z.string().trim().min(1).max(500) })).max(60).default([]),
      warranty: z.string().trim().max(2000).optional(),
      price: z
        .object({ supplierId: z.string(), supplierSku: z.string().trim().max(100).optional(), amountCents: z.number().int().positive().max(100_000_000), sellUnit: z.enum(SELL_UNITS), packQty: z.number().positive().max(100000).default(1), zip: z.string().regex(/^\d{5}$/).optional(), validDays: z.number().int().min(1).max(90).default(7) })
        .optional(),
    }),
    handler: async (ctx) => {
      const b = ctx.body;
      const u = new URL(b.url);
      const retrievedAt = new Date(b.fetchedAt).toISOString();
      const source = { kind: b.kind, ref: `${u.host}${u.pathname}`.slice(0, 480) + ` (sha256 ${b.sha256.slice(0, 12)})`, url: b.url, retrievedAt };
      // the person reviewed what the page published: "user" level, with the page as evidence
      const verification = { level: 'user' as const, source, verifiedBy: ctx.user.id, lastVerifiedAt: retrievedAt };
      const record = {
        id: newId('prd'),
        category: b.category,
        manufacturer: b.manufacturer,
        ...(b.brand ? { brand: b.brand } : {}),
        name: b.name,
        ...(b.model ? { model: b.model } : {}),
        gtins: b.gtin ? [b.gtin.replace(/\D/g, '')] : [],
        ...(b.description ? { description: b.description } : {}),
        images: b.images.map((url: string) => ({ url, verification })),
        specs: b.specs.map((x: { name: string; value: string }) => ({ key: x.name.toLowerCase(), value: x.value, verification })),
        documents: b.documents,
        ...(b.warranty ? { warranty: { text: b.warranty, verification } } : {}),
        status: 'unverified' as const,
        verification,
      };
      const parsed = productSchema.safeParse(record);
      if (!parsed.success) throw new HttpError(400, 'The product is not valid: ' + parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      return tx(ctx.deps.db, async (c) => {
        const r = await upsertProduct(c, parsed.data, { userId: ctx.user.id });
        let offerId: string | null = null;
        if (b.price) {
          const sup = await one<{ id: string }>(c, 'SELECT id FROM supplier WHERE id = $1', [b.price.supplierId]);
          if (!sup) throw new HttpError(400, 'Choose the supplier selling at this price.');
          offerId = (await one<{ id: string }>(c, 'SELECT id FROM offer WHERE product_id = $1 AND supplier_id = $2 AND coalesce(supplier_sku, \'\') = coalesce($3, \'\')', [r.id, sup.id, b.price.supplierSku ?? null]))?.id ?? null;
          if (!offerId) {
            offerId = newId('off');
            await c.query('INSERT INTO offer(id, product_id, supplier_id, supplier_sku, url, sell_unit) VALUES ($1,$2,$3,$4,$5,$6)', [offerId, r.id, sup.id, b.price.supplierSku ?? null, b.url, JSON.stringify({ unit: b.price.sellUnit, packQty: b.price.packQty })]);
          }
          const observed = new Date(retrievedAt);
          await insertObservation(c, {
            id: newId('prc'),
            offerId,
            basis: 'user',
            packPriceCents: b.price.amountCents,
            currency: 'USD',
            breaks: [],
            ...(b.price.zip ? { zip: b.price.zip } : {}),
            observedAt: retrievedAt,
            expiresAt: new Date(observed.getTime() + b.price.validDays * 86_400_000).toISOString(),
            source: { kind: 'supplier-listing', ref: `Price shown on ${u.host} on ${retrievedAt.slice(0, 10)}, recorded by a user`, url: b.url, retrievedAt },
            enteredBy: ctx.user.id,
          } as never);
        }
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'catalog.import-url-saved', subject: `product:${r.id}`, detail: { url: b.url.slice(0, 300), action: r.action, price: !!b.price } });
        return { ...r, offerId };
      });
    },
  },
  {
    method: 'POST',
    url: '/api/catalog/import-url',
    access: USER,
    summary: 'Fetch one product page the user names (SSRF-protected, robots.txt honoured) and return a draft of what it publishes, for review; nothing is saved',
    body: z.object({ url: z.string().trim().min(8).max(2000) }),
    handler: async (ctx) => {
      const s = await getDsSettings(ctx.deps.db);
      let target: URL;
      try {
        target = new URL(ctx.body.url);
      } catch {
        throw new HttpError(400, 'That is not a valid web address.');
      }
      try {
        const r = await readProductPage(ctx.deps.db, s, ctx.user.id, target);
        await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'catalog.import-url', subject: `url:${target.host}`, detail: { url: target.toString().slice(0, 300) } });
        return { ok: true, ...r };
      } catch (e) {
        if (e instanceof FetchRefused || e instanceof LimitReached) return { ok: false, reason: e instanceof FetchRefused ? e.code : e.reason, message: e.message };
        throw e;
      }
    },
  },
];
