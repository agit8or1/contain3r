/**
 * Suppliers, integrations (credentials encrypted, terms acceptance, enable/disable, sync), and
 * the product catalog: lookup by UPC/GTIN, manufacturer model or supplier SKU, manual product
 * entry, offers, manual quotes, price-file import, price history and multi-supplier comparison.
 * Every price returned carries its basis, source, date and state (ADR 0016); none is invented.
 */
import {
  type SupplierTerms,
  checkFit,
  describePrice,
  selectPrice,
  type PriceSelectionOptions,
  gtin14,
  isSpecKey,
  numericSpec,
  SPEC_KEYS,
  UNITS,
  type FitResult,
  type Product,
  type Unit,
  importPriceFile,
  isValidGtin,
  normalise,
  offerSchema,
  priceObservationSchema,
  productSchema,
  sellUnitSchema,
  type Offer,
  type PriceObservation,
} from '@contain3r/catalog';
import { z } from 'zod';
import { audit } from '../audit.js';
import { all, one, tx, type Queryable } from '../db.js';
import { ADMIN, HttpError, USER, type RouteDef } from '../http.js';
import { enqueue } from '../jobs.js';
import { newId } from '../secrets.js';
import { ADAPTERS, adapterByKey } from '../suppliers/registry.js';
import { upsertProduct } from '../suppliers/store.js';
import { getDsSettings } from '../suppliers/metering.js';
import { PROVIDERS } from '../suppliers/providers.js';

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : undefined);

export function toOffer(r: Record<string, any>): Offer { // eslint-disable-line @typescript-eslint/no-explicit-any
  return offerSchema.parse({
    id: r.id,
    productId: r.product_id,
    supplierId: r.supplier_id,
    ...(r.supplier_sku ? { supplierSku: r.supplier_sku } : {}),
    ...(r.url ? { url: r.url } : {}),
    sellUnit: r.sell_unit,
    ...(r.min_order_packs ? { minOrderPacks: r.min_order_packs } : {}),
    ...(r.order_increment ? { orderIncrementPacks: r.order_increment } : {}),
    ...(r.synthetic ? { synthetic: true } : {}),
  });
}
export function toObservation(r: Record<string, any>): PriceObservation { // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    id: r.id,
    offerId: r.offer_id,
    basis: r.basis,
    packPriceCents: Number(r.pack_price_cents),
    currency: 'USD',
    breaks: r.breaks ?? [],
    ...(r.zip ? { zip: r.zip } : {}),
    ...(r.location_id ? { locationId: r.location_id } : {}),
    observedAt: iso(r.observed_at)!,
    ...(r.expires_at ? { expiresAt: iso(r.expires_at) } : {}),
    source: r.source,
    ...(r.integration_id ? { adapter: r.integration_id } : {}),
    ...(r.availability ? { availability: r.availability } : {}),
    ...(r.entered_by ? { enteredBy: r.entered_by } : {}),
    ...(r.synthetic ? { synthetic: true as const } : {}),
  };
}

export async function insertObservation(q: Queryable, o: PriceObservation, extra: { importBatchId?: string; delivery?: unknown } = {}) {
  await q.query(
    `INSERT INTO price_observation(id, offer_id, basis, pack_price_cents, breaks, zip, location_id, observed_at, expires_at, source, integration_id, import_batch_id, document_id, availability, delivery, entered_by, synthetic)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
    [
      o.id,
      o.offerId,
      o.basis,
      o.packPriceCents,
      JSON.stringify(o.breaks),
      o.zip ?? null,
      o.locationId ?? null,
      o.observedAt,
      o.expiresAt ?? null,
      JSON.stringify(o.source),
      o.basis === 'live' ? (o.adapter ?? null) : null,
      extra.importBatchId ?? null,
      o.source.documentId ?? null,
      o.availability ? JSON.stringify(o.availability) : null,
      extra.delivery ? JSON.stringify(extra.delivery) : null,
      o.enteredBy ?? null,
      !!o.synthetic,
    ],
  );
}

/** Adapter keys of third-party pricing providers (their live prices rank as 'pricing-provider'). */
const PRICING_ADAPTERS = PROVIDERS.filter((p) => p.group === 'pricing' && p.adapter).map((p) => p.adapter!);

/** The owner's price-source order and stale threshold, for every price this server selects. */
export async function priceSelectionOptions(q: Queryable): Promise<PriceSelectionOptions> {
  const s = await getDsSettings(q);
  const ids = await all<{ id: string }>(q, 'SELECT id FROM integration WHERE adapter = ANY($1)', [PRICING_ADAPTERS]);
  return { priorities: s.priorities, staleAfterDays: s.staleAfterDays, pricingProviderAdapters: new Set(ids.map((r) => r.id)) };
}

/** The selected price of one offer with its description and why it was chosen, or null ("No price"). */
export function selectedPrice(offerId: string, obs: PriceObservation[], now: Date, opts: PriceSelectionOptions) {
  const sel = selectPrice(offerId, obs, now, opts);
  if (!sel) return null;
  const mine = obs.filter((o) => o.offerId === offerId);
  return {
    observation: sel.observation,
    description: describePrice(sel.observation, now, mine),
    source: sel.source,
    sourceLabel: sel.sourceLabel,
    rank: sel.rank,
    stale: sel.stale,
    alternatives: sel.alternatives.map((a) => ({ id: a.observation.id, basis: a.observation.basis, source: a.source, packPriceCents: a.observation.packPriceCents, observedAt: a.observation.observedAt })),
  };
}

/** A supplier's delivery terms as entered by an administrator (from a quote or the supplier's published terms). */
export const deliveryTermsSchema = z
  .object({
    feeCents: z.number().int().min(0).max(10_000_000),
    freeOverCents: z.number().int().min(0).max(1_000_000_000).optional(),
    minOrderCents: z.number().int().min(0).max(1_000_000_000).optional(),
    leadTimeDays: z.number().int().min(0).max(365).optional(),
    taxDelivery: z.boolean(),
    basis: z.enum(['quote', 'user']),
    reference: z.string().trim().min(1).max(300),
    observedAt: z.iso.datetime({ offset: true }),
    expiresAt: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((t) => t.basis !== 'quote' || !!t.expiresAt, { message: 'Quoted delivery terms need their valid-until date.' })
  .refine((t) => !t.expiresAt || Date.parse(t.expiresAt) > Date.parse(t.observedAt), { message: 'Valid-until must be after the date noted.' });
export type DeliveryTerms = z.infer<typeof deliveryTermsSchema>;

/** Supplier row → terms for deliveredCost (stored terms that no longer validate count as none). */
export function supplierTerms(r: { id: string; name: string; delivery_terms?: unknown; synthetic?: boolean }): SupplierTerms {
  const t = deliveryTermsSchema.safeParse(r.delivery_terms);
  if (!t.success) return { supplierId: r.id, supplierName: r.name, delivery: null, taxDelivery: false };
  const d = t.data;
  return {
    supplierId: r.id,
    supplierName: r.name,
    taxDelivery: d.taxDelivery,
    delivery: {
      id: `terms-${r.id}`,
      supplierId: r.id,
      feeCents: d.feeCents,
      ...(d.freeOverCents !== undefined ? { freeOverCents: d.freeOverCents } : {}),
      ...(d.minOrderCents !== undefined ? { minOrderCents: d.minOrderCents } : {}),
      ...(d.leadTimeDays !== undefined ? { leadTimeDays: d.leadTimeDays } : {}),
      basis: d.basis,
      observedAt: d.observedAt,
      ...(d.expiresAt ? { expiresAt: d.expiresAt } : {}),
      source: { kind: d.basis === 'quote' ? 'supplier-quote' : 'user', ref: d.reference },
      ...(r.synthetic ? { synthetic: true as const } : {}),
    },
  };
}

const SUPPLIER_STATS = `
SELECT s.*,
  (SELECT count(*)::int FROM integration i WHERE i.supplier_id = s.id AND i.enabled) AS integrations_enabled,
  (SELECT max(r.finished_at) FROM sync_run r JOIN integration i ON i.id = r.integration_id WHERE i.supplier_id = s.id AND r.status IN ('ok','partial')) AS last_successful_sync,
  (SELECT jsonb_build_object('status', r.status, 'at', coalesce(r.finished_at, r.started_at), 'message', r.message, 'errors', jsonb_array_length(r.errors))
     FROM sync_run r JOIN integration i ON i.id = r.integration_id WHERE i.supplier_id = s.id ORDER BY r.started_at DESC LIMIT 1) AS last_sync,
  (SELECT count(*)::int FROM product p WHERE p.import_batch_id IN (SELECT b.id FROM import_batch b WHERE b.supplier_id = s.id)
     OR EXISTS (SELECT 1 FROM offer o WHERE o.product_id = p.id AND o.supplier_id = s.id)) AS product_count,
  (SELECT count(*)::int FROM offer o WHERE o.supplier_id = s.id) AS offer_count,
  (SELECT count(*)::int FROM offer o WHERE o.supplier_id = s.id AND EXISTS (
     SELECT 1 FROM price_observation po WHERE po.offer_id = o.id AND po.basis <> 'allowance' AND (po.expires_at IS NULL OR po.expires_at > now()))) AS priced_offer_count
FROM supplier s`;

const supplierBody = z.object({
  name: z.string().trim().min(1).max(200),
  kind: z.enum(['retail', 'distributor', 'manufacturer', 'dealer', 'service', 'data-source']),
  website: z.url({ protocol: /^https?$/ }).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export const supplierRoutes: RouteDef<any, any>[] = [ // eslint-disable-line @typescript-eslint/no-explicit-any
  /* ------------------------------------------------------------ suppliers */
  {
    method: 'GET',
    url: '/api/suppliers',
    access: USER,
    summary: 'Suppliers with integration status, last successful sync, product count, pricing coverage and last sync errors',
    handler: async ({ deps }) =>
      (await all<Record<string, any>>(deps.db, `${SUPPLIER_STATS} ORDER BY s.name`)).map((s) => ({ ...s, pricing_coverage: s.offer_count ? Math.round((s.priced_offer_count / s.offer_count) * 100) : null })), // eslint-disable-line @typescript-eslint/no-explicit-any
  },
  {
    method: 'POST',
    url: '/api/suppliers',
    access: ADMIN,
    summary: 'Add a supplier',
    body: supplierBody,
    handler: async (ctx) => {
      const id = newId('sup');
      await ctx.deps.db.query('INSERT INTO supplier(id, name, kind, website, notes) VALUES ($1,$2,$3,$4,$5)', [id, ctx.body.name, ctx.body.kind, ctx.body.website ?? null, ctx.body.notes ?? null]);
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'supplier.created', subject: `supplier:${id}`, detail: { name: ctx.body.name } });
      return { id };
    },
  },
  {
    method: 'PATCH',
    url: '/api/suppliers/:sid',
    access: ADMIN,
    summary: 'Edit a supplier',
    body: supplierBody.partial(),
    handler: async (ctx) => {
      const b = ctx.body;
      const r = await ctx.deps.db.query(
        'UPDATE supplier SET name = coalesce($2, name), kind = coalesce($3, kind), website = CASE WHEN $4::boolean THEN $5 ELSE website END, notes = CASE WHEN $6::boolean THEN $7 ELSE notes END WHERE id = $1',
        [ctx.params.sid, b.name ?? null, b.kind ?? null, b.website !== undefined, b.website ?? null, b.notes !== undefined, b.notes ?? null],
      );
      if (!r.rowCount) throw new HttpError(404, 'No such supplier.');
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'supplier.updated', subject: `supplier:${ctx.params.sid}`, detail: b });
      return undefined;
    },
  },
  {
    method: 'PUT',
    url: '/api/suppliers/:sid/delivery-terms',
    access: ADMIN,
    summary: 'Set or clear a supplier’s delivery terms (fee, free-over, minimum order, lead time, delivery taxed, source and dates)',
    body: z.object({ terms: deliveryTermsSchema.nullable() }),
    handler: async (ctx) => {
      const r = await ctx.deps.db.query('UPDATE supplier SET delivery_terms = $2 WHERE id = $1', [ctx.params.sid, ctx.body.terms ? JSON.stringify(ctx.body.terms) : null]);
      if (!r.rowCount) throw new HttpError(404, 'No such supplier.');
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'supplier.delivery-terms', subject: `supplier:${ctx.params.sid}`, detail: ctx.body.terms });
      return undefined;
    },
  },
  {
    method: 'DELETE',
    url: '/api/suppliers/:sid',
    access: ADMIN,
    summary: 'Remove a supplier that has no offers or imports (price history is never deleted this way)',
    handler: async (ctx) => {
      const used = await one<{ n: number }>(ctx.deps.db, 'SELECT (SELECT count(*) FROM offer WHERE supplier_id = $1) + (SELECT count(*) FROM import_batch WHERE supplier_id = $1) AS n', [ctx.params.sid]);
      if (used!.n > 0) throw new HttpError(409, 'This supplier has offers or import history; it cannot be deleted.');
      await ctx.deps.db.query('DELETE FROM supplier WHERE id = $1', [ctx.params.sid]);
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'supplier.deleted', subject: `supplier:${ctx.params.sid}` });
      return undefined;
    },
  },
  {
    method: 'GET',
    url: '/api/suppliers/:sid/locations',
    access: USER,
    summary: 'Supplier locations (stores, branches)',
    handler: async ({ deps, params }) => all(deps.db, 'SELECT * FROM supplier_location WHERE supplier_id = $1 ORDER BY name', [params.sid]),
  },
  {
    method: 'POST',
    url: '/api/suppliers/:sid/locations',
    access: ADMIN,
    summary: 'Add a supplier location',
    body: z.object({ name: z.string().trim().min(1).max(200), address: z.string().max(500).optional(), zip: z.string().regex(/^\d{5}$/).optional(), lat: z.number().min(-90).max(90).optional(), lon: z.number().min(-180).max(180).optional(), branchCode: z.string().max(50).optional() }),
    handler: async (ctx) => {
      const id = newId('loc');
      const b = ctx.body;
      await ctx.deps.db.query('INSERT INTO supplier_location(id, supplier_id, name, address, zip, lat, lon, branch_code) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, ctx.params.sid, b.name, b.address ?? null, b.zip ?? null, b.lat ?? null, b.lon ?? null, b.branchCode ?? null]);
      return { id };
    },
  },
  /* ------------------------------------------------------------ integrations */
  {
    method: 'GET',
    url: '/api/integrations/adapters',
    access: USER,
    summary: 'Available integration adapters, their capabilities and requirements',
    handler: async () => ADAPTERS.map(({ sync, ...a }) => ({ ...a, canSync: !!sync })),
  },
  {
    method: 'GET',
    url: '/api/suppliers/:sid/integrations',
    access: USER,
    summary: 'Integrations of a supplier (credential names and dates only; values are never returned)',
    handler: async ({ deps, params }) =>
      all(
        deps.db,
        `SELECT i.id, i.adapter, i.enabled, i.settings, i.terms_version, i.terms_accepted_at, i.permitted_uses, i.refresh_interval_hours,
          coalesce((SELECT jsonb_agg(jsonb_build_object('name', c.name, 'updatedAt', c.updated_at)) FROM integration_credential c WHERE c.integration_id = i.id), '[]') AS credentials,
          (SELECT jsonb_build_object('id', r.id, 'status', r.status, 'startedAt', r.started_at, 'finishedAt', r.finished_at, 'message', r.message, 'productsSeen', r.products_seen, 'errors', r.errors)
             FROM sync_run r WHERE r.integration_id = i.id ORDER BY r.started_at DESC LIMIT 1) AS last_run
         FROM integration i WHERE i.supplier_id = $1 ORDER BY i.created_at`,
        [params.sid],
      ),
  },
  {
    method: 'POST',
    url: '/api/suppliers/:sid/integrations',
    access: ADMIN,
    summary: 'Add an integration (disabled until its terms are accepted)',
    body: z.object({ adapter: z.string(), settings: z.record(z.string(), z.unknown()).default({}) }),
    handler: async (ctx) => {
      if (!adapterByKey(ctx.body.adapter)) throw new HttpError(400, 'Unknown adapter.');
      const id = newId('int');
      try {
        await ctx.deps.db.query('INSERT INTO integration(id, supplier_id, adapter, settings) VALUES ($1,$2,$3,$4)', [id, ctx.params.sid, ctx.body.adapter, JSON.stringify(ctx.body.settings)]);
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === '23505') throw new HttpError(409, 'This supplier already has that integration.');
        if (code === '23503') throw new HttpError(404, 'No such supplier.');
        throw e;
      }
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.created', subject: `integration:${id}`, detail: { adapter: ctx.body.adapter } });
      return { id };
    },
  },
  {
    method: 'PATCH',
    url: '/api/integrations/:iid',
    access: ADMIN,
    summary: 'Enable/disable, change settings, accept terms, set the refresh interval',
    body: z.object({
      enabled: z.boolean().optional(),
      settings: z.record(z.string(), z.unknown()).optional(),
      acceptTerms: z.object({ version: z.string().trim().min(1).max(200), permittedUses: z.array(z.enum(['own-purchasing', 'estimating', 'price-comparison', 'catalog'])).min(1) }).optional(),
      refreshIntervalHours: z.number().int().min(1).max(24 * 90).nullable().optional(),
    }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      const i = await one<{ adapter: string }>(deps.db, 'SELECT adapter FROM integration WHERE id = $1', [params.iid]);
      if (!i) throw new HttpError(404, 'No such integration.');
      if (body.refreshIntervalHours && !adapterByKey(i.adapter)?.schedulable) throw new HttpError(400, 'This adapter cannot be refreshed automatically.');
      try {
        await deps.db.query(
          `UPDATE integration SET
             settings = coalesce($2, settings),
             terms_version = CASE WHEN $3::text IS NULL THEN terms_version ELSE $3 END,
             permitted_uses = CASE WHEN $3::text IS NULL THEN permitted_uses ELSE $4 END,
             terms_accepted_by = CASE WHEN $3::text IS NULL THEN terms_accepted_by ELSE $5 END,
             terms_accepted_at = CASE WHEN $3::text IS NULL THEN terms_accepted_at ELSE now() END,
             enabled = coalesce($6, enabled),
             refresh_interval_hours = CASE WHEN $7::boolean THEN $8 ELSE refresh_interval_hours END
           WHERE id = $1`,
          [params.iid, body.settings ? JSON.stringify(body.settings) : null, body.acceptTerms?.version ?? null, body.acceptTerms?.permittedUses ?? [], ctx.user.id, body.enabled ?? null, body.refreshIntervalHours !== undefined, body.refreshIntervalHours ?? null],
        );
      } catch (e) {
        if ((e as { code?: string }).code === '23514') throw new HttpError(409, 'Accept the supplier’s terms before enabling this integration.');
        throw e;
      }
      await audit(deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.updated', subject: `integration:${params.iid}`, detail: { ...body, settings: body.settings ? Object.keys(body.settings) : undefined } });
      return undefined;
    },
  },
  {
    method: 'PUT',
    url: '/api/integrations/:iid/credentials',
    access: ADMIN,
    summary: 'Set or clear credentials (stored encrypted; never returned)',
    body: z.object({ values: z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,40}$/), z.string().max(4000).nullable()) }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      const i = await one<{ adapter: string }>(deps.db, 'SELECT adapter FROM integration WHERE id = $1', [params.iid]);
      if (!i) throw new HttpError(404, 'No such integration.');
      const fields = adapterByKey(i.adapter)?.credentialFields.map((f) => f.name) ?? [];
      for (const k of Object.keys(body.values)) if (!fields.includes(k)) throw new HttpError(400, `This adapter has no credential "${k}".`);
      await tx(deps.db, async (c) => {
        for (const [name, value] of Object.entries(body.values as Record<string, string | null>)) {
          if (value === null || value === '') await c.query('DELETE FROM integration_credential WHERE integration_id = $1 AND name = $2', [params.iid, name]);
          else {
            const s = deps.vault.seal(String(value), `${params.iid}:${name}`);
            await c.query(
              `INSERT INTO integration_credential(integration_id, name, ciphertext, iv, tag, key_id, updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7)
               ON CONFLICT (integration_id, name) DO UPDATE SET ciphertext = EXCLUDED.ciphertext, iv = EXCLUDED.iv, tag = EXCLUDED.tag, key_id = EXCLUDED.key_id, updated_by = EXCLUDED.updated_by, updated_at = now()`,
              [params.iid, name, s.ciphertext, s.iv, s.tag, s.keyId, ctx.user.id],
            );
          }
        }
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.credentials-set', subject: `integration:${params.iid}`, detail: { names: Object.keys(body.values) } });
      });
      return undefined;
    },
  },
  {
    method: 'POST',
    url: '/api/integrations/:iid/sync',
    access: ADMIN,
    summary: 'Queue a sync now',
    handler: async (ctx) => {
      const jobId = await enqueue(ctx.deps.db, 'supplier-sync', { integrationId: ctx.params.iid }, { uniqueKey: `sync:${ctx.params.iid}`, createdBy: ctx.user.id, maxAttempts: 1 });
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.sync-requested', subject: `integration:${ctx.params.iid}` });
      return { jobId, alreadyQueued: jobId === null };
    },
  },
  {
    method: 'GET',
    url: '/api/integrations/:iid/runs',
    access: USER,
    summary: 'Sync history of an integration',
    handler: async ({ deps, params }) => all(deps.db, 'SELECT * FROM sync_run WHERE integration_id = $1 ORDER BY started_at DESC LIMIT 50', [params.iid]),
  },
  /* ------------------------------------------------------------ catalog */
  {
    method: 'POST',
    url: '/api/integrations/presets/energystar',
    access: ADMIN,
    summary: 'Add (or update) the US EPA ENERGY STAR open-data source with the recommended datasets, record the administrator’s acceptance of its terms, and queue an import',
    body: z.object({ acceptTerms: z.literal(true) }),
    handler: async (ctx) => {
      const { deps } = ctx;
      const r = await tx(deps.db, async (c) => {
        let sid = (await one<{ id: string }>(c, "SELECT id FROM supplier WHERE name = $1 AND kind = 'data-source'", [ENERGY_STAR_PRESET.supplier]))?.id;
        if (!sid) {
          sid = newId('sup');
          await c.query("INSERT INTO supplier(id, name, kind, website, notes) VALUES ($1,$2,'data-source',$3,$4)", [sid, ENERGY_STAR_PRESET.supplier, ENERGY_STAR_PRESET.website, ENERGY_STAR_PRESET.notes]);
        }
        let iid = (await one<{ id: string }>(c, "SELECT id FROM integration WHERE supplier_id = $1 AND adapter = 'energystar'", [sid]))?.id;
        if (!iid) {
          iid = newId('int');
          await c.query("INSERT INTO integration(id, supplier_id, adapter, provider, access_class, settings) VALUES ($1,$2,'energystar','energystar','public-free',$3)", [iid, sid, JSON.stringify(ENERGY_STAR_PRESET.settings)]);
        } else await c.query('UPDATE integration SET settings = $2 WHERE id = $1', [iid, JSON.stringify(ENERGY_STAR_PRESET.settings)]);
        await c.query(
          'UPDATE integration SET terms_version = $2, permitted_uses = $3, terms_accepted_by = $4, terms_accepted_at = now(), enabled = true, refresh_interval_hours = 168 WHERE id = $1',
          [iid, ENERGY_STAR_PRESET.terms, ['catalog', 'estimating'], ctx.user.id],
        );
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.preset-energystar', subject: `integration:${iid}`, detail: { terms: ENERGY_STAR_PRESET.terms } });
        return { supplierId: sid, integrationId: iid };
      });
      const queued = await enqueue(deps.db, 'supplier-sync', { integrationId: r.integrationId }, { uniqueKey: `sync:${r.integrationId}`, maxAttempts: 1 });
      return { ...r, queued: !!queued };
    },
  },
  {
    method: 'GET',
    url: '/api/products',
    access: USER,
    summary:
      'Find products by text, UPC/GTIN, manufacturer + model, supplier SKU, category, spec ranges (spec=width:600..900:mm, units converted) or fit to an opening (fits=900x2100, mm)',
    query: z.object({
      q: z.string().max(200).optional(),
      gtin: z.string().max(20).optional(),
      manufacturer: z.string().max(200).optional(),
      model: z.string().max(120).optional(),
      sku: z.string().max(100).optional(),
      supplierId: z.string().optional(),
      category: z.string().max(200).optional(),
      spec: z.union([z.string().max(100), z.array(z.string().max(100)).max(8)]).optional(),
      fits: z.string().regex(/^\d{2,5}x\d{2,5}$/).optional(),
      limit: z.coerce.number().int().min(1).max(200).default(50),
    }),
    handler: async ({ deps, query }) => {
      const cols = 'p.id, p.category, p.manufacturer, p.brand, p.name, p.model, p.level, p.status, p.synthetic, p.updated_at';
      if (query.gtin) {
        const g = query.gtin.replace(/\D/g, '');
        if (!isValidGtin(g)) throw new HttpError(400, 'Not a valid UPC/EAN/GTIN (length or check digit).');
        return all(deps.db, `SELECT ${cols} FROM product_gtin g JOIN product p ON p.id = g.product_id WHERE g.gtin14 = $1`, [gtin14(g)]);
      }
      if (query.sku) return all(deps.db, `SELECT ${cols}, o.supplier_id, o.supplier_sku FROM offer o JOIN product p ON p.id = o.product_id WHERE upper(o.supplier_sku) = upper($1) AND ($2::text IS NULL OR o.supplier_id = $2) LIMIT $3`, [query.sku.trim(), query.supplierId ?? null, query.limit]);
      if (query.model)
        return all(deps.db, `SELECT ${cols} FROM product p WHERE p.model_norm = $1 AND ($2::text IS NULL OR p.manufacturer_norm = $2) LIMIT $3`, [normalise(query.model), query.manufacturer ? normalise(query.manufacturer) : null, query.limit]);
      const ranges = parseSpecRanges(query.spec);
      const opening = query.fits ? { widthMm: Number(query.fits.split('x')[0]), heightMm: Number(query.fits.split('x')[1]) } : null;
      const filtered = ranges.length > 0 || opening !== null;
      // spec and fit filters read each candidate's record (values in their published units are
      // converted); candidates are first narrowed in SQL by text and category
      const rows = await all<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
        deps.db,
        `SELECT ${cols}${filtered ? ', p.record' : ''} FROM product p WHERE ($1::text IS NULL OR p.search @@ plainto_tsquery('simple', $1) OR p.name ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR p.category = $2 OR p.category LIKE $2 || '/%') ORDER BY p.manufacturer, p.name LIMIT $3`,
        [query.q?.trim() || null, query.category ?? null, filtered ? 5000 : query.limit],
      );
      if (!filtered) return rows;
      const out: (Record<string, unknown> & { fit?: FitResult })[] = [];
      for (const r of rows) {
        const rec = r.record as Product;
        delete r.record;
        const matched: Record<string, { value: number; unit: string | null }> = {};
        let ok = true;
        for (const f of ranges) {
          const v = specValue(rec, f.key, f.unit);
          if (v === null || (f.min !== null && v < f.min) || (f.max !== null && v > f.max)) {
            ok = false;
            break;
          }
          matched[f.key] = { value: Math.round(v * 1000) / 1000, unit: f.unit };
        }
        if (!ok) continue;
        if (opening) {
          const fit = checkFit(rec, opening);
          if (fit.status === 'unknown' || fit.status === 'too-large') continue;
          out.push({ ...r, matched, fit });
        } else out.push({ ...r, matched });
        if (out.length >= query.limit) break;
      }
      // exact fits first, then openings that need a filler (smallest gap first)
      if (opening) out.sort((a, b) => fitRank(a.fit!) - fitRank(b.fit!));
      return out;
    },
  },
  {
    method: 'GET',
    url: '/api/products/:pid',
    access: USER,
    summary: 'A product with its sourced record, offers and each offer’s current price chosen by the price-source priority (or “No price”)',
    query: z.object({ zip: z.string().regex(/^\d{5}$/).optional() }),
    handler: async ({ deps, params, query }) => {
      const p = await one<Record<string, unknown>>(deps.db, 'SELECT id, record, level, synthetic, updated_at FROM product WHERE id = $1', [params.pid]);
      if (!p) throw new HttpError(404, 'No such product.');
      const offers = await all<Record<string, unknown>>(deps.db, 'SELECT o.*, s.name AS supplier_name FROM offer o JOIN supplier s ON s.id = o.supplier_id WHERE o.product_id = $1', [params.pid]);
      const now = new Date();
      const opts = await priceSelectionOptions(deps.db);
      const out = [];
      for (const o of offers) {
        const obs = (await all(deps.db, 'SELECT * FROM price_observation WHERE offer_id = $1 AND (zip IS NULL OR zip = $2) ORDER BY observed_at DESC', [o.id, query.zip ?? null])).map(toObservation);
        const current = selectedPrice(String(o.id), obs, now, opts);
        out.push({ offer: toOffer(o), supplierName: o.supplier_name, price: current, noPrice: !current, history: obs.length });
      }
      return { ...p, offers: out };
    },
  },
  {
    method: 'POST',
    url: '/api/products',
    access: USER,
    summary: 'Enter a product (validated against the catalog schema; each claim needs its source). Merges only on GTIN or manufacturer + model',
    body: z.object({ product: z.unknown() }),
    handler: async (ctx) => {
      const raw = (ctx.body.product ?? {}) as Record<string, unknown>;
      const parsed = productSchema.safeParse({ ...raw, id: typeof raw.id === 'string' && raw.id ? raw.id : newId('prd') });
      if (!parsed.success) throw new HttpError(400, 'The product record is not valid.', z.treeifyError(parsed.error));
      if (parsed.data.verification.level.startsWith('verified-') && ctx.user.role !== 'admin') throw new HttpError(403, 'Only an administrator can record verified levels.');
      const r = await tx(ctx.deps.db, async (c) => {
        const u = await upsertProduct(c, parsed.data, { userId: ctx.user.id });
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: `product.${u.action}`, subject: `product:${u.id}`, detail: { level: parsed.data.verification.level } });
        return u;
      });
      return r;
    },
  },
  {
    method: 'POST',
    url: '/api/products/:pid/offers',
    access: USER,
    summary: 'Link a product to a supplier (SKU, sell unit, minimums)',
    body: z.object({ supplierId: z.string(), supplierSku: z.string().trim().max(100).optional(), url: z.url({ protocol: /^https?$/ }).optional(), sellUnit: sellUnitSchema, minOrderPacks: z.number().int().positive().optional(), orderIncrementPacks: z.number().int().positive().optional() }),
    handler: async (ctx) => {
      const b = ctx.body;
      const id = newId('ofr');
      try {
        // an offer for a synthetic (test) product is test data too
        await ctx.deps.db.query('INSERT INTO offer(id, product_id, supplier_id, supplier_sku, url, sell_unit, min_order_packs, order_increment, synthetic) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT synthetic FROM product WHERE id = $2))', [
          id,
          ctx.params.pid,
          b.supplierId,
          b.supplierSku ?? null,
          b.url ?? null,
          JSON.stringify(b.sellUnit),
          b.minOrderPacks ?? null,
          b.orderIncrementPacks ?? null,
        ]);
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === '23505') throw new HttpError(409, 'This supplier SKU is already linked.');
        if (code === '23503') throw new HttpError(404, 'No such product or supplier.');
        throw e;
      }
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'offer.created', subject: `offer:${id}`, detail: { product: ctx.params.pid, supplier: b.supplierId } });
      return { id };
    },
  },
  {
    method: 'POST',
    url: '/api/offers/:oid/prices',
    access: USER,
    summary: 'Record a dated supplier quote or a user-observed price (evidence required by basis)',
    body: z.object({
      basis: z.enum(['quote', 'user']),
      packPriceCents: z.number().int().positive(),
      breaks: z.array(z.object({ minPacks: z.number().int().min(2), packPriceCents: z.number().int().positive() })).default([]),
      zip: z.string().regex(/^\d{5}$/).optional(),
      locationId: z.string().optional(),
      observedAt: z.iso.datetime({ offset: true }),
      expiresAt: z.iso.datetime({ offset: true }).optional(),
      reference: z.string().trim().min(1).max(500),
      url: z.url({ protocol: /^https?$/ }).optional(),
      availability: z.object({ status: z.enum(['in-stock', 'limited', 'out-of-stock', 'special-order', 'unknown']), qty: z.number().nonnegative().optional(), leadTimeDays: z.number().int().nonnegative().optional() }).optional(),
      delivery: z.object({ feeCents: z.number().int().nonnegative().optional(), leadTimeDays: z.number().int().nonnegative().optional(), note: z.string().max(500).optional() }).optional(),
    }),
    handler: async (ctx) => {
      const b = ctx.body;
      const offer = await one(ctx.deps.db, 'SELECT id FROM offer WHERE id = $1', [ctx.params.oid]);
      if (!offer) throw new HttpError(404, 'No such offer.');
      const parsed = priceObservationSchema.safeParse({
        id: newId('prc'),
        offerId: ctx.params.oid,
        basis: b.basis,
        packPriceCents: b.packPriceCents,
        breaks: b.breaks,
        zip: b.zip,
        locationId: b.locationId,
        observedAt: b.observedAt,
        expiresAt: b.expiresAt,
        source: { kind: b.basis === 'quote' ? 'supplier-quote' : 'user', ref: b.reference, ...(b.url ? { url: b.url } : {}) },
        availability: b.availability ? { ...b.availability, observedAt: b.observedAt } : undefined,
        enteredBy: ctx.user.id,
      });
      if (!parsed.success) throw new HttpError(400, 'The price is missing required evidence.', z.treeifyError(parsed.error));
      await tx(ctx.deps.db, async (c) => {
        await insertObservation(c, parsed.data, { delivery: b.delivery });
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'price.recorded', subject: `offer:${ctx.params.oid}`, detail: { basis: b.basis, id: parsed.data.id } });
      });
      return { id: parsed.data.id, description: describePrice(parsed.data, new Date()) };
    },
  },
  {
    method: 'GET',
    url: '/api/offers/:oid/prices',
    access: USER,
    summary: 'Price history of an offer with basis, source, date and state for each entry',
    handler: async ({ deps, params }) => {
      const obs = (await all(deps.db, 'SELECT * FROM price_observation WHERE offer_id = $1 ORDER BY observed_at DESC', [params.oid])).map(toObservation);
      const now = new Date();
      return obs.map((o) => ({ observation: o, description: describePrice(o, now, obs) }));
    },
  },
  {
    method: 'POST',
    url: '/api/suppliers/:sid/price-file',
    access: USER,
    summary: 'Import a supplier price file (CSV). Rows match linked offers by SKU; nothing else is created',
    body: z.object({
      text: z.string().min(1).max(8 * 1024 * 1024),
      sourceName: z.string().trim().min(1).max(200),
      mapping: z.object({ sku: z.string(), price: z.string(), effectiveDate: z.string().optional(), expires: z.string().optional(), minPacks: z.string().optional(), zip: z.string().optional() }),
      defaultExpiresAt: z.iso.datetime({ offset: true }).optional(),
      dryRun: z.boolean().default(false),
    }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      const offers = (await all(deps.db, 'SELECT * FROM offer WHERE supplier_id = $1', [params.sid])).map(toOffer);
      const batchId = newId('imp');
      let r;
      try {
        r = await importPriceFile(body.text, { supplierId: params.sid!, sourceName: body.sourceName, mapping: body.mapping, offers, importedBy: ctx.user.id, now: new Date(), batchId, defaultExpiresAt: body.defaultExpiresAt });
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      if (body.dryRun) return { dryRun: true, rows: r.batch.rows, accepted: r.observations.length, errors: r.errors };
      await tx(deps.db, async (c) => {
        await c.query("INSERT INTO import_batch(id, kind, supplier_id, source_name, file_sha256, imported_by, rows, accepted, errors) VALUES ($1,'price-file',$2,$3,$4,$5,$6,$7,$8)", [
          batchId,
          params.sid,
          body.sourceName,
          r.batch.sha256,
          ctx.user.id,
          r.batch.rows,
          r.observations.length,
          JSON.stringify(r.errors),
        ]);
        for (const o of r.observations) await insertObservation(c, { ...o, id: newId('prc') }, { importBatchId: batchId });
        await audit(c, { userId: ctx.user.id, ip: ctx.ip, action: 'price-file.imported', subject: `import:${batchId}`, detail: { supplier: params.sid, rows: r.batch.rows, accepted: r.observations.length } });
      });
      return { batchId, rows: r.batch.rows, accepted: r.observations.length, errors: r.errors };
    },
  },
  {
    method: 'GET',
    url: '/api/suppliers/:sid/imports',
    access: USER,
    summary: 'Price-file import history of a supplier (append-only): file hash, rows, accepted and every rejected row',
    handler: async ({ deps, params }) =>
      all(
        deps.db,
        `SELECT b.id, b.kind, b.source_name, b.file_sha256, b.imported_at, b.rows, b.accepted, b.errors, u.display_name AS imported_by_name
           FROM import_batch b LEFT JOIN app_user u ON u.id = b.imported_by WHERE b.supplier_id = $1 ORDER BY b.imported_at DESC LIMIT 100`,
        [params.sid],
      ),
  },
  {
    method: 'GET',
    url: '/api/suppliers/:sid/offers',
    access: USER,
    summary: 'Products linked to a supplier (SKU, sell unit) with each offer’s current price chosen by the price-source priority, or “No price”',
    query: z.object({ zip: z.string().regex(/^\d{5}$/).optional() }),
    handler: async ({ deps, params, query }) => {
      const offers = await all<Record<string, unknown>>(
        deps.db,
        'SELECT o.*, p.manufacturer, p.name AS product_name, p.model, p.synthetic AS product_synthetic FROM offer o JOIN product p ON p.id = o.product_id WHERE o.supplier_id = $1 ORDER BY o.supplier_sku NULLS LAST, p.name LIMIT 1000',
        [params.sid],
      );
      const obs = offers.length
        ? (await all(deps.db, 'SELECT * FROM price_observation WHERE offer_id = ANY($1) AND (zip IS NULL OR zip = $2) ORDER BY observed_at DESC', [offers.map((o) => o.id), query.zip ?? null])).map(toObservation)
        : [];
      const now = new Date();
      const opts = await priceSelectionOptions(deps.db);
      return offers.map((o) => {
        const mine = obs.filter((x) => x.offerId === o.id);
        const cur = selectedPrice(String(o.id), mine, now, opts);
        return { offer: toOffer(o), productId: o.product_id, manufacturer: o.manufacturer, productName: o.product_name, model: o.model, synthetic: !!o.product_synthetic, price: cur, noPrice: !cur, history: mine.length };
      });
    },
  },
];

/** spec=key:min..max[:unit]; either bound may be empty. Unknown keys and unit mismatches are 400s. */
export function parseSpecRanges(raw: string | string[] | undefined): { key: string; min: number | null; max: number | null; unit: Unit | null }[] {
  const list = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  return list.map((t) => {
    const m = /^([a-z0-9-]+):(-?\d+(?:\.\d+)?)?\.\.(-?\d+(?:\.\d+)?)?(?::([a-z0-9²³]+))?$/.exec(t.trim());
    if (!m || (m[2] === undefined && m[3] === undefined)) throw new HttpError(400, `Spec filter "${t}" must look like width:600..900:mm (either bound may be left out).`);
    const key = m[1]!;
    if (!isSpecKey(key)) throw new HttpError(400, `Unknown spec key "${key}".`);
    const def = SPEC_KEYS[key] as { type: string; dimension?: string };
    if (def.type !== 'number') throw new HttpError(400, `"${key}" is not a numeric spec.`);
    const unit = (m[4] ?? null) as Unit | null;
    if (def.dimension && (!unit || !(unit in UNITS) || UNITS[unit].dimension !== def.dimension)) throw new HttpError(400, `"${key}" needs a ${def.dimension} unit, e.g. ${key}:600..900:mm.`);
    if (!def.dimension && unit) throw new HttpError(400, `"${key}" has no unit.`);
    return { key, min: m[2] === undefined ? null : Number(m[2]), max: m[3] === undefined ? null : Number(m[3]), unit };
  });
}

/** One consistent numeric value for a key (converted to `unit`), or null if missing or conflicting. */
function specValue(p: Product, key: string, unit: Unit | null): number | null {
  if (unit) {
    const v = numericSpec(p, key, unit);
    return v && 'value' in v ? v.value : null;
  }
  const vals = p.specs.filter((c) => c.key === key && typeof c.value === 'number').map((c) => c.value as number);
  return vals.length && vals.every((v) => v === vals[0]) ? vals[0]! : null;
}

const fitRank = (f: FitResult) => (f.status === 'fits' ? 0 : 1) * 1e6 + Math.abs(f.deltas.widthMm ?? 0) + Math.abs(f.deltas.heightMm ?? 0);

/**
 * The ENERGY STAR source as recommended for a Northeast Florida container home: every record of
 * the smaller datasets (including room air conditioners, downlights, smart thermostats and the
 * kitchen and laundry appliances, about 12,300 records on 2026-12-14), and the heat-pump combinations a container home typically uses
 * (single-zone mini-splits of 9,000 to 24,000 Btu/h). Specifications only; no prices.
 */
export const ENERGY_STAR_PRESET = {
  supplier: 'US EPA ENERGY STAR',
  website: 'https://www.energystar.gov',
  notes: 'Public certification directory (data.energystar.gov). Certified specifications only; no prices or availability. The ENERGY STAR mark is not used.',
  terms:
    'data.energystar.gov open data (US EPA; US government work, no account). The ENERGY STAR name and mark are not used to imply endorsement. Accepted by the administrator in Contain3r.',
  settings: {
    datasets: ['heatPumps', 'waterHeaters', 'dehumidifiers', 'ventilatingFans', 'ceilingFans', 'stormWindows', 'roomAirConditioners', 'downlights', 'smartThermostats', 'refrigerators', 'dishwashers', 'clothesWashers', 'clothesDryers'],
    limit: 10000,
    where: { heatPumps: "product_type='HP - Mini or Multi Split' AND cooling_capacity_btu_h between 9000 and 24000 AND indoor_unit_model_number not like '%+%' AND indoor_unit_model_number not like '%,%' AND indoor_unit_model_number not like '%;%'" },
  },
};

