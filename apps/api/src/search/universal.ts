/**
 * Universal product search: the local catalog plus every enabled external source that has a
 * search implementation, queried together. Each result says where it came from, when, and what
 * is NOT known (a missing price stays missing). External results are not saved until a person
 * chooses to save them. Only the search words are sent to providers, never the design.
 */
import type { DatasetSnapshot, Product, ProductInput } from '@contain3r/catalog';
import { ENERGY_STAR_DATASETS, fromEnergyStarCeilingFan, fromEnergyStarDehumidifier, fromEnergyStarHeatPump, fromEnergyStarStormWindow, fromEnergyStarVentilatingFan, fromEnergyStarWaterHeater } from '@contain3r/catalog';
import { all, type Queryable } from '../db.js';

export interface SearchPrice {
  amountCents: number;
  currency: string;
  basis: string;
  observedAt: string;
  expiresAt?: string;
  zip?: string;
  supplier?: string;
  sellUnit?: string;
  stale: boolean;
  source: string;
}

export interface SearchResult {
  source: string;
  sourceLabel: string;
  productId?: string;
  name: string;
  manufacturer?: string;
  brand?: string;
  model?: string;
  mpn?: string;
  sku?: string;
  gtin?: string;
  category?: string;
  image?: string;
  url?: string;
  specs: { name: string; value: string }[];
  price: SearchPrice | null;
  availability?: string;
  delivery?: string;
  distanceMiles?: number;
  verifiedAt?: string;
  level?: string;
  /** a full catalog record the user can save (external results) */
  record?: ProductInput;
}

export interface SourceOutcome {
  source: string;
  label: string;
  status: 'ok' | 'empty' | 'skipped' | 'failed';
  count: number;
  message?: string;
  cached?: boolean;
  fetchedAt?: string;
}

const specList = (p: Product | ProductInput, max = 8) =>
  (p.specs ?? []).slice(0, max).map((c) => ({ name: c.key, value: `${String(c.value)}${c.unit ? ` ${c.unit}` : ''}` }));

/* ------------------------------------------------------------------ local catalog */

export async function searchLocal(q: Queryable, term: string, staleAfterDays: number, limit = 25): Promise<SearchResult[]> {
  const rows = await all<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
    q,
    `SELECT p.id, p.category, p.manufacturer, p.brand, p.name, p.model, p.level, p.record, p.updated_at,
            (SELECT gtin14 FROM product_gtin g WHERE g.product_id = p.id LIMIT 1) AS gtin,
            best.pack_price_cents, best.basis, best.observed_at, best.expires_at, best.zip, best.source, best.supplier_name, best.sell_unit, best.supplier_sku, best.url
       FROM product p
       LEFT JOIN LATERAL (
         SELECT po.pack_price_cents, po.basis, po.observed_at, po.expires_at, po.zip, po.source, s.name AS supplier_name, o.sell_unit, o.supplier_sku, o.url
           FROM offer o JOIN price_observation po ON po.offer_id = o.id JOIN supplier s ON s.id = o.supplier_id
          WHERE o.product_id = p.id AND (po.expires_at IS NULL OR po.expires_at > now())
          ORDER BY po.observed_at DESC LIMIT 1) best ON true
      WHERE p.search @@ websearch_to_tsquery('simple', $1) OR p.name ILIKE '%' || $1 || '%' OR p.model ILIKE '%' || $1 || '%'
      ORDER BY ts_rank(p.search, websearch_to_tsquery('simple', $1)) DESC, p.name LIMIT $2`,
    [term, limit],
  );
  const staleMs = staleAfterDays * 86_400_000;
  return rows.map((r) => {
    const rec = r.record as Product;
    const observed = r.observed_at ? new Date(r.observed_at) : null;
    return {
      source: 'local',
      sourceLabel: 'Local catalog',
      productId: r.id,
      name: r.name,
      manufacturer: r.manufacturer,
      ...(r.brand ? { brand: r.brand } : {}),
      ...(r.model ? { model: r.model } : {}),
      ...(r.supplier_sku ? { sku: r.supplier_sku } : {}),
      ...(r.gtin ? { gtin: r.gtin } : {}),
      category: r.category,
      ...(rec.images?.[0] ? { image: typeof rec.images[0] === 'string' ? rec.images[0] : (rec.images[0] as { url?: string }).url } : {}),
      ...(r.url ? { url: r.url } : {}),
      specs: specList(rec),
      price: observed
        ? {
            amountCents: Number(r.pack_price_cents),
            currency: 'USD',
            basis: r.basis,
            observedAt: observed.toISOString(),
            ...(r.expires_at ? { expiresAt: new Date(r.expires_at).toISOString() } : {}),
            ...(r.zip ? { zip: r.zip } : {}),
            supplier: r.supplier_name,
            sellUnit: r.sell_unit ? `${r.sell_unit.packQty ?? 1} ${r.sell_unit.unit ?? ''}`.trim() : undefined,
            stale: Date.now() - observed.getTime() > staleMs,
            source: r.source?.ref ?? r.source?.kind ?? r.basis,
          }
        : null,
      verifiedAt: new Date(r.updated_at).toISOString(),
      level: r.level,
    } as SearchResult;
  });
}

/* ------------------------------------------------------------------ ENERGY STAR (live, free) */

const ES: Record<string, { id: string; name: string; map: (row: Record<string, string>, snap: DatasetSnapshot) => ProductInput }> = {
  heatPumps: { ...ENERGY_STAR_DATASETS.heatPumps, map: fromEnergyStarHeatPump },
  waterHeaters: { ...ENERGY_STAR_DATASETS.waterHeaters, map: fromEnergyStarWaterHeater },
  dehumidifiers: { ...ENERGY_STAR_DATASETS.dehumidifiers, map: fromEnergyStarDehumidifier },
  ventilatingFans: { ...ENERGY_STAR_DATASETS.ventilatingFans, map: fromEnergyStarVentilatingFan },
  ceilingFans: { ...ENERGY_STAR_DATASETS.ceilingFans, map: fromEnergyStarCeilingFan },
  stormWindows: { ...ENERGY_STAR_DATASETS.stormWindows, map: fromEnergyStarStormWindow },
};
export const ENERGY_STAR_SEARCH_KEYS = Object.keys(ES);

/** Full-text search of the ENERGY STAR datasets (Socrata $q). Returns mapped catalog records. */
export async function searchEnergyStar(term: string, opts: { datasets?: string[]; perDataset?: number; appToken?: string; fetch?: typeof fetch; now?: Date }): Promise<{ results: SearchResult[]; errors: string[] }> {
  const f = opts.fetch ?? fetch;
  const keys = (opts.datasets?.length ? opts.datasets : ENERGY_STAR_SEARCH_KEYS).filter((k) => ES[k]);
  const per = Math.min(20, Math.max(1, opts.perDataset ?? 5));
  const headers: Record<string, string> = { 'User-Agent': 'contain3r-catalog-search', ...(opts.appToken ? { 'X-App-Token': opts.appToken } : {}) };
  const results: SearchResult[] = [];
  const errors: string[] = [];
  await Promise.all(
    keys.map(async (k) => {
      const ds = ES[k]!;
      const qs = new URLSearchParams({ $q: term, $limit: String(per) });
      const url = `https://data.energystar.gov/resource/${ds.id}.json?${qs}`;
      try {
        const res = await f(url, { headers, signal: AbortSignal.timeout(15_000) });
        if (!res.ok) {
          errors.push(`${ds.name}: HTTP ${res.status}`);
          return;
        }
        const rows = (await res.json()) as Record<string, string>[];
        const snap: DatasetSnapshot = {
          dataset: { id: ds.id, name: ds.name, publisher: 'US EPA ENERGY STAR', url: `https://data.energystar.gov/resource/${ds.id}.json`, licence: 'US EPA ENERGY STAR open data; the ENERGY STAR mark is not used.' },
          query: `$q=${term}&$limit=${per}`,
          retrievedAt: (opts.now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, 'Z'),
          rows,
        };
        for (const row of rows) {
          try {
            const p = ds.map(row, snap);
            results.push({
              source: 'energystar',
              sourceLabel: `ENERGY STAR: ${ds.name}`,
              name: p.name,
              manufacturer: p.manufacturer,
              ...(p.brand ? { brand: p.brand } : {}),
              ...(p.model ? { model: p.model } : {}),
              category: p.category,
              specs: specList(p),
              price: null,
              verifiedAt: snap.retrievedAt,
              level: p.verification?.level,
              url: `https://data.energystar.gov/resource/${ds.id}.json?pd_id=${encodeURIComponent(row.pd_id ?? '')}`,
              record: p,
            });
          } catch (e) {
            errors.push(`${ds.name} ${row.pd_id ?? ''}: ${(e as Error).message.slice(0, 120)}`);
          }
        }
      } catch (e) {
        errors.push(`${ds.name}: ${(e as Error).message.slice(0, 160)}`);
      }
    }),
  );
  return { results, errors };
}
