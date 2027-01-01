/**
 * Material matching (data-sources directive item 7). Stateless: the browser sends the takeoff
 * items (quantities after waste) and the approvals stored in the design; the server answers with
 * candidate products, purchase quantities and prices chosen by the price-source priority. Nothing
 * is approved or changed here: approval is an explicit, undoable edit of the design.
 */
import {
  CERT_SCHEMES,
  isSpecKey,
  SPEC_KEYS,
  UNITS,
  UNIT_KEYS,
  deliveredCost,
  type SupplierTerms,
  type TaxRate,
  categoriesFor,
  matchItems,
  TAKEOFF_MATCH_UNITS,
  type Candidate,
  type CategoryPath,
  type PriceObservation,
  type Product,
} from '@contain3r/catalog';
import { z } from 'zod';
import { all, one } from '../db.js';
import { ADMIN, USER, type RouteDef } from '../http.js';
import { audit } from '../audit.js';
import { enqueue } from '../jobs.js';
import { adapterByKey } from '../suppliers/registry.js';
import { getDsSettings } from '../suppliers/metering.js';
import { priceSelectionOptions, supplierTerms, toObservation, toOffer } from './suppliers.js';

const itemKey = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,80}$/);
/** A requirement on catalog specification keys: numeric keys with a unit of their dimension. */
const requirement = z
  .object({
    ranges: z
      .array(
        z.object({
          key: z.string(),
          min: z.number().finite().optional(),
          max: z.number().finite().optional(),
          unit: z.enum(UNIT_KEYS).optional(),
        }),
      )
      .max(20)
      .default([]),
    equals: z
      .array(z.object({ key: z.string(), value: z.union([z.string().max(200), z.number().finite(), z.boolean()]) }))
      .max(20)
      .default([]),
    certifications: z
      .array(z.object({ scheme: z.enum(CERT_SCHEMES) }))
      .max(10)
      .default([]),
    minLevel: z.enum(['verified-manufacturer', 'verified-supplier', 'imported', 'user']).default('user'),
    why: z.string().max(300).optional(),
  })
  .superRefine((r, ctx) => {
    for (const rg of r.ranges) {
      const def = isSpecKey(rg.key) ? (SPEC_KEYS[rg.key] as { type: string; dimension?: string }) : null;
      if (!def) ctx.addIssue({ code: 'custom', message: `Unknown specification key "${rg.key}".` });
      else if (def.type !== 'number')
        ctx.addIssue({ code: 'custom', message: `"${rg.key}" is not a numeric specification.` });
      else if (def.dimension && (!rg.unit || UNITS[rg.unit].dimension !== def.dimension))
        ctx.addIssue({ code: 'custom', message: `"${rg.key}" needs a ${def.dimension} unit.` });
      else if (!def.dimension && rg.unit) ctx.addIssue({ code: 'custom', message: `"${rg.key}" has no unit.` });
      if (rg.min === undefined && rg.max === undefined)
        ctx.addIssue({ code: 'custom', message: `"${rg.key}": give a minimum, a maximum or both.` });
    }
    for (const e of r.equals)
      if (!isSpecKey(e.key)) ctx.addIssue({ code: 'custom', message: `Unknown specification key "${e.key}".` });
  });

const body = z.object({
  items: z
    .array(
      z.object({
        itemKey,
        label: z.string().min(1).max(300),
        unit: z.enum(TAKEOFF_MATCH_UNITS),
        quantity: z.number().finite().min(0).max(1e9),
        confidence: z.string().max(40).optional(),
        requirement: requirement.optional(),
        /** sheet goods: the design's sheet count per stock size (MATERIAL-ESTIMATING.md §10) */
        sheetLayout: z
          .object({
            sizes: z
              .array(
                z.object({
                  label: z.string().min(1).max(40),
                  widthMm: z.number().finite().positive().max(10_000),
                  lengthMm: z.number().finite().positive().max(20_000),
                  sheets: z.number().int().min(0).max(1e6),
                  proven: z.boolean(),
                  atHand: z.number().int().min(0).max(1e6).optional(),
                }),
              )
              .max(20),
            recommended: z.string().max(40).optional(),
          })
          .optional(),
      }),
    )
    .max(1000),
  approved: z
    .record(itemKey, z.object({ productId: z.string().min(1).max(64), offerId: z.string().min(1).max(64) }))
    .default({}),
  zip: z
    .string()
    .regex(/^\d{5}$/)
    .optional(),
  limit: z.number().int().min(1).max(20).default(5),
  fulfilment: z.enum(['delivery', 'pickup']).default('delivery'),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const matchingRoutes: RouteDef<any, any>[] = [
  {
    method: 'POST',
    url: '/api/matching',
    access: USER,
    summary:
      'Match takeoff quantities to catalog products: purchase quantities and prices by the price-source priority; approved products priced, nothing changed',
    body,
    handler: async ({ deps, body: b }) => {
      const cats = new Set<CategoryPath>();
      for (const i of b.items) {
        const c = categoriesFor(i.itemKey);
        if ('categories' in c) for (const x of c.categories) cats.add(x);
      }
      const approvedOffers = Object.values(b.approved as Record<string, { offerId: string }>).map((a) => a.offerId);
      const rows =
        cats.size || approvedOffers.length
          ? await all<Record<string, unknown>>(
              deps.db,
              `SELECT o.*, p.record AS product_record, p.category AS product_category, s.name AS supplier_name
               FROM offer o JOIN product p ON p.id = o.product_id JOIN supplier s ON s.id = o.supplier_id
              WHERE p.category = ANY($1) OR o.id = ANY($2)
              ORDER BY p.id, o.id LIMIT 5000`,
              [[...cats], approvedOffers],
            )
          : [];
      const byCategory = new Map<string, Candidate[]>();
      const byOffer = new Map<string, Candidate>();
      const supplierName = new Map<string, string>();
      for (const r of rows) {
        const product = { ...(r.product_record as Product), id: String(r.product_id) };
        // offers recorded before 2026-12-15 did not inherit their test product's synthetic flag
        const c: Candidate = { product, offer: toOffer({ ...r, synthetic: r.synthetic || !!product.synthetic }) };
        byOffer.set(c.offer.id, c);
        supplierName.set(c.offer.supplierId, String(r.supplier_name));
        const list = byCategory.get(String(r.product_category)) ?? [];
        list.push(c);
        byCategory.set(String(r.product_category), list);
      }
      const prices: PriceObservation[] = byOffer.size
        ? (
            await all(
              deps.db,
              'SELECT * FROM price_observation WHERE offer_id = ANY($1) AND (zip IS NULL OR zip = $2) ORDER BY observed_at DESC',
              [[...byOffer.keys()], b.zip ?? null],
            )
          ).map(toObservation)
        : [];
      const settings = await getDsSettings(deps.db);
      const wanted = new Set(settings.preferredSuppliers.map((n) => n.trim().toLowerCase()));
      const preferred = new Set(
        [...supplierName].filter(([, n]) => wanted.has(n.trim().toLowerCase())).map(([id]) => id),
      );
      const out = matchItems(b.items, {
        candidates: (c) => byCategory.get(c) ?? [],
        offerCandidate: (id) => byOffer.get(id),
        prices,
        now: new Date(),
        priceOpts: await priceSelectionOptions(deps.db),
        approved: b.approved,
        preferredSuppliers: preferred,
        limit: b.limit,
      });
      // delivery terms of every supplier that appears, and the administrator's sales tax rate
      const sids = [
        ...new Set(out.results.flatMap((r) => [r.approved, ...r.options, ...(r.otherSuppliers ?? [])].filter(Boolean).map((o) => o!.supplierId))),
      ];
      const terms: SupplierTerms[] = sids.length
        ? (
            await all<{ id: string; name: string; delivery_terms: unknown; synthetic: boolean }>(
              deps.db,
              'SELECT id, name, delivery_terms, synthetic FROM supplier WHERE id = ANY($1)',
              [sids],
            )
          ).map(supplierTerms)
        : [];
      // contact details for shopping lists: website, and branches (those at the ZIP first)
      const contacts = sids.length
        ? await (async () => {
            const sup = await all<{ id: string; website: string | null }>(
              deps.db,
              'SELECT id, website FROM supplier WHERE id = ANY($1)',
              [sids],
            );
            const locs = await all<{ supplier_id: string; name: string; address: string | null; zip: string | null }>(
              deps.db,
              `SELECT supplier_id, name, address, zip FROM supplier_location WHERE supplier_id = ANY($1)
                ORDER BY supplier_id, (zip IS NOT DISTINCT FROM $2) DESC, name LIMIT 500`,
              [sids, b.zip ?? null],
            );
            return sup.map((x) => ({
              supplierId: x.id,
              ...(x.website ? { website: x.website } : {}),
              locations: locs
                .filter((l) => l.supplier_id === x.id)
                .slice(0, 3)
                .map((l) => ({
                  name: l.name,
                  ...(l.address ? { address: l.address } : {}),
                  ...(l.zip ? { zip: l.zip } : {}),
                })),
            }));
          })()
        : [];
      const taxRate = await settingsTaxRate(deps.db, settings);
      const delivered = deliveredCost(out.results, new Map(terms.map((t) => [t.supplierId, t])), taxRate, new Date(), {
        pickup: b.fulfilment === 'pickup',
      });
      const named = <T extends { supplierId: string } | null>(o: T) =>
        o ? { ...o, supplierName: supplierName.get(o.supplierId) ?? o.supplierId } : o;
      return {
        zip: b.zip ?? null,
        summary: out.summary,
        suppliers: terms,
        contacts,
        taxRate,
        delivered,
        results: out.results.map((r) => ({
          ...r,
          approved: named(r.approved),
          recommended: named(r.recommended),
          options: r.options.map(named),
          ...(r.otherSuppliers ? { otherSuppliers: r.otherSuppliers.map(named) } : {}),
          ...(r.availableAlternative ? { availableAlternative: named(r.availableAlternative) } : {}),
        })),
      };
    },
  },
  {
    method: 'POST',
    url: '/api/matching/sync',
    access: ADMIN,
    summary:
      'Queue a sync of the enabled integrations of the given suppliers (those offering the checked items); integrations that cannot sync are listed with the reason, nothing else is changed',
    body: z.object({ supplierIds: z.array(z.string().min(1).max(64)).min(1).max(100) }),
    handler: async (ctx) => {
      const ids = [...new Set(ctx.body.supplierIds as string[])];
      const rows = await all<{ id: string; supplier_id: string; supplier_name: string; adapter: string; enabled: boolean }>(
        ctx.deps.db,
        `SELECT i.id, i.supplier_id, s.name AS supplier_name, i.adapter, i.enabled
           FROM integration i JOIN supplier s ON s.id = i.supplier_id
          WHERE i.supplier_id = ANY($1) ORDER BY s.name, i.id`,
        [ids],
      );
      type Base = { integrationId: string; supplierId: string; supplierName: string; adapter: string };
      const queued: (Base & { jobId: number; alreadyQueued: boolean })[] = [];
      const skipped: (Base & { reason: string })[] = [];
      for (const r of rows) {
        const a = adapterByKey(r.adapter);
        const base: Base = { integrationId: r.id, supplierId: r.supplier_id, supplierName: r.supplier_name, adapter: a?.name ?? r.adapter };
        if (!r.enabled) skipped.push({ ...base, reason: 'The integration is disabled.' });
        else if (!a?.sync) skipped.push({ ...base, reason: 'This adapter has no automatic sync; use its import or entry screen.' });
        else {
          const key = `sync:${r.id}`;
          const jobId = await enqueue(ctx.deps.db, 'supplier-sync', { integrationId: r.id }, { uniqueKey: key, createdBy: ctx.user.id, maxAttempts: 1 });
          const pending =
            jobId ??
            (await one<{ id: number }>(ctx.deps.db, "SELECT id FROM job WHERE unique_key = $1 AND status IN ('queued','running') ORDER BY id DESC LIMIT 1", [key]))?.id;
          if (pending === undefined) skipped.push({ ...base, reason: 'Could not be queued; try again.' });
          else {
            queued.push({ ...base, jobId: Number(pending), alreadyQueued: jobId === null });
            if (jobId !== null)
              await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'integration.sync-requested', subject: `integration:${r.id}`, detail: { from: 'matching' } });
          }
        }
      }
      const covered = new Set(rows.map((r) => r.supplier_id));
      return { queued, skipped, withoutIntegration: ids.filter((id) => !covered.has(id)) };
    },
  },
  {
    method: 'POST',
    url: '/api/matching/sync-status',
    access: ADMIN,
    summary: 'Status and outcome of supplier sync jobs queued from Products and prices',
    body: z.object({ jobIds: z.array(z.number().int().positive()).min(1).max(100) }),
    handler: async ({ deps, body: b }) =>
      (
        await all<{ id: string | number; status: string; last_error: string | null; result: unknown }>(
          deps.db,
          "SELECT id, status, last_error, result FROM job WHERE kind = 'supplier-sync' AND id = ANY($1) ORDER BY id",
          [b.jobIds],
        )
      ).map((j) => ({ ...j, id: Number(j.id) })),
  },
];

/** The sales tax rate the administrator entered in Data sources settings, or null (tax then stays open). */
async function settingsTaxRate(
  q: Parameters<typeof getDsSettings>[0],
  settings: Awaited<ReturnType<typeof getDsSettings>>,
): Promise<TaxRate | null> {
  const pct = settings.tax.ratePercent;
  if (pct === null) return null;
  const row = await one<{ updated_at: Date }>(q, 'SELECT updated_at FROM datasource_settings');
  return {
    id: 'datasource-settings',
    jurisdiction: settings.place || `ZIP ${settings.zip}`,
    zip: settings.zip,
    rateBasisPoints: Math.round(pct * 100),
    effectiveFrom: (row?.updated_at ?? new Date(0)).toISOString().slice(0, 10),
    source: {
      kind: 'user',
      ref: `Sales tax rate entered in Data sources settings${settings.tax.note ? ` (${settings.tax.note.slice(0, 200)})` : ''}`,
    },
  };
}
