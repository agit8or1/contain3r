/**
 * Supplier integration adapters. An adapter is a KIND of data access, configured per supplier as
 * an integration (credentials encrypted, terms accepted, enabled by an administrator).
 *
 * Only legitimate sources (docs/design/SUPPLIER-SOURCES.md): public datasets with open terms,
 * the supplier's own partner/account APIs used under its terms, files the supplier provides,
 * and quotes. No scraping. An adapter that has no implementation for a supplier yet says so
 * ("skipped") instead of pretending to sync; missing data stays missing.
 */
import { ENERGY_STAR_DATASETS, fromEnergyStarHeatPump, fromEnergyStarWaterHeater, type DatasetSnapshot } from '@contain3r/catalog';
import type { Tx } from '../db.js';
import { upsertProduct } from './store.js';

export type Capability = 'products' | 'specifications' | 'prices' | 'availability' | 'delivery';
export type AccessRoute = 'public-dataset' | 'partner-api' | 'supplier-file' | 'manual';

export interface Field {
  name: string;
  label: string;
  help?: string;
  secret: boolean;
  required: boolean;
}

export interface SyncContext {
  c: Tx;
  integrationId: string;
  settings: Record<string, unknown>;
  credentials: Record<string, string>;
  now: Date;
  fetch: typeof fetch;
  batchId: string;
}
export interface SyncOutcome {
  status: 'ok' | 'partial' | 'failed' | 'skipped';
  productsSeen: number;
  pricesRecorded: number;
  errors: { item?: string; message: string }[];
  message: string;
}

export interface Adapter {
  key: string;
  name: string;
  description: string;
  access: AccessRoute;
  capabilities: Capability[];
  credentialFields: Field[];
  settingFields: Field[];
  /** what the owner must have before enabling */
  requirements: string;
  /** scheduled refresh allowed (only when the source's terms allow automated access) */
  schedulable: boolean;
  sync?: (ctx: SyncContext) => Promise<SyncOutcome>;
}

const ES_DATASETS: Record<string, { id: string; name: string; map: typeof fromEnergyStarHeatPump }> = {
  heatPumps: { ...ENERGY_STAR_DATASETS.heatPumps, map: fromEnergyStarHeatPump },
  waterHeaters: { ...ENERGY_STAR_DATASETS.waterHeaters, map: fromEnergyStarWaterHeater },
};

async function syncEnergyStar(ctx: SyncContext): Promise<SyncOutcome> {
  const datasets = (Array.isArray(ctx.settings.datasets) ? ctx.settings.datasets : ['heatPumps', 'waterHeaters']) as string[];
  const limit = Math.min(5000, Math.max(1, Number(ctx.settings.limit ?? 200)));
  const where = typeof ctx.settings.where === 'string' && ctx.settings.where ? ctx.settings.where : null;
  const headers: Record<string, string> = { 'User-Agent': 'contain3r-catalog-import', ...(ctx.credentials.appToken ? { 'X-App-Token': ctx.credentials.appToken } : {}) };
  const errors: SyncOutcome['errors'] = [];
  let seen = 0;
  for (const key of datasets) {
    const ds = ES_DATASETS[key];
    if (!ds) {
      errors.push({ item: key, message: 'unknown dataset' });
      continue;
    }
    const query = `$order=pd_id&$limit=${limit}${where ? `&$where=${where}` : ''}`;
    const url = `https://data.energystar.gov/resource/${ds.id}.json?${encodeURI(query)}`;
    const res = await ctx.fetch(url, { headers });
    if (!res.ok) {
      errors.push({ item: key, message: `${res.status} ${res.statusText}` });
      continue;
    }
    const rows = (await res.json()) as Record<string, string>[];
    const snap: DatasetSnapshot = {
      dataset: { id: ds.id, name: ds.name, publisher: 'US EPA ENERGY STAR', url: `https://data.energystar.gov/resource/${ds.id}.json`, licence: 'US EPA ENERGY STAR open data; the ENERGY STAR mark is not used.' },
      query,
      retrievedAt: ctx.now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
      rows,
    };
    for (const row of rows) {
      seen++;
      try {
        await ctx.c.query('SAVEPOINT row');
        await upsertProduct(ctx.c, ds.map(row, snap), { importBatchId: ctx.batchId });
        await ctx.c.query('RELEASE SAVEPOINT row');
      } catch (e) {
        await ctx.c.query('ROLLBACK TO SAVEPOINT row');
        if (errors.length < 200) errors.push({ item: `${key}:${row.pd_id ?? '?'}`, message: (e as Error).message.slice(0, 300) });
      }
    }
  }
  return { status: errors.length ? (seen > errors.length ? 'partial' : 'failed') : 'ok', productsSeen: seen, pricesRecorded: 0, errors, message: `${seen} certified product records read; specifications only (ENERGY STAR publishes no prices).` };
}

export const ADAPTERS: Adapter[] = [
  {
    key: 'manual',
    name: 'Manual quotes and prices',
    description: 'Enter dated quotes from a supplier (quote number and valid-until date required) or your own observed prices. Always available.',
    access: 'manual',
    capabilities: ['prices', 'availability', 'delivery'],
    credentialFields: [],
    settingFields: [],
    requirements: 'None. Each quote needs its reference and validity date.',
    schedulable: false,
  },
  {
    key: 'price-file',
    name: 'Supplier price file (CSV / spreadsheet export)',
    description: 'Import a price list the supplier gave you (contractor price sheet, account export). Rows are matched to catalog products by the supplier SKU; price files never create products.',
    access: 'supplier-file',
    capabilities: ['prices'],
    credentialFields: [],
    settingFields: [{ name: 'defaultValidDays', label: 'Prices valid for (days) when the file gives no date', secret: false, required: false }],
    requirements: 'A file from the supplier and its permission to use it for your own purchasing.',
    schedulable: false,
  },
  {
    key: 'energystar',
    name: 'ENERGY STAR certified products (US EPA open data)',
    description: 'Public certification directory: heat pumps and water heaters with certified specifications. No prices, no availability.',
    access: 'public-dataset',
    capabilities: ['products', 'specifications'],
    credentialFields: [{ name: 'appToken', label: 'Socrata app token (optional, raises rate limits)', secret: true, required: false }],
    settingFields: [
      { name: 'datasets', label: 'Datasets (heatPumps, waterHeaters)', secret: false, required: false },
      { name: 'limit', label: 'Records per dataset per sync (max 5000)', secret: false, required: false },
      { name: 'where', label: 'SoQL filter (optional)', secret: false, required: false },
    ],
    requirements: 'None for small volumes. Using the ENERGY STAR mark needs EPA permission (not used).',
    schedulable: true,
    sync: syncEnergyStar,
  },
  {
    key: 'partner-api',
    name: 'Supplier partner / account API',
    description:
      'A supplier’s own API for account holders (for example pro-account, punch-out or EDI catalogs). Configure the credentials now; the adapter for each supplier is implemented once its API documentation is available to the account holder. Until then sync reports “skipped”, never invented data.',
    access: 'partner-api',
    capabilities: ['products', 'prices', 'availability', 'delivery'],
    credentialFields: [
      { name: 'apiKey', label: 'API key or client id', secret: true, required: true },
      { name: 'apiSecret', label: 'API secret / client secret', secret: true, required: false },
    ],
    settingFields: [
      { name: 'accountNumber', label: 'Account number', secret: false, required: false },
      { name: 'branch', label: 'Branch / store id', secret: false, required: false },
      { name: 'zips', label: 'ZIP codes for local pricing', secret: false, required: false },
    ],
    requirements: 'An account with the supplier, access to its partner API, and its terms accepted by the owner (check that the terms allow your intended use, e.g. price comparison).',
    schedulable: true,
    sync: async () => ({
      status: 'skipped',
      productsSeen: 0,
      pricesRecorded: 0,
      errors: [],
      message: 'No adapter implementation for this supplier yet: it needs the supplier’s API documentation, which is provided to account holders. Credentials are stored encrypted and ready. Use price files or quotes meanwhile.',
    }),
  },
];

export const adapterByKey = (k: string) => ADAPTERS.find((a) => a.key === k);
