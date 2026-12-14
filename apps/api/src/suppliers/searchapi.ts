/**
 * SearchAPI.io — Home Depot engine (paid third-party service; owner's account and key).
 * Docs: https://www.searchapi.io/docs/home-depot-search-api (engine home_depot_search; q, postal_code,
 * store_id; products[]: product_id, title, link, brand, model_number, sku, price, extracted_price,
 * unit_of_measure, thumbnail, images[].link, fulfillment.{pickup,delivery}). Checked 2026-12-14.
 *
 * Only the search words and the configured ZIP code are sent. Results are listings as SearchAPI
 * returns them; a price is kept only when it is a number, and it is labelled as a third-party
 * listing price with its date and ZIP (it is not a quote and may differ in store). Fields the
 * response does not contain stay absent. The response shape is read defensively: unknown or
 * malformed fields are ignored, never guessed.
 */
import type { SearchResult } from '../search/universal.js';

export const SEARCHAPI_ENDPOINT = 'https://www.searchapi.io/api/v1/search';

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

const str = (v: unknown, max = 300): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v) : undefined);

/** A price in dollars from a number, "$1,234.56", or { value | extracted_value }. Anything else: undefined. */
export function dollars(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : undefined;
  if (typeof v === 'string') {
    const m = /^\s*\$?\s*(\d{1,3}(?:,\d{3})*|\d+)(\.\d{1,2})?\s*$/.exec(v);
    return m ? Number(m[1]!.replace(/,/g, '') + (m[2] ?? '')) : undefined;
  }
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return dollars(o.extracted_value ?? o.value ?? o.current ?? o.price);
  }
  return undefined;
}

const firstUrl = (v: unknown): string | undefined => {
  if (typeof v === 'string') return /^https:\/\//.test(v) ? v.slice(0, 1000) : undefined;
  if (Array.isArray(v)) {
    for (const x of v) {
      const u = firstUrl(x);
      if (u) return u;
    }
  }
  if (v && typeof v === 'object') return firstUrl((v as Record<string, unknown>).link ?? (v as Record<string, unknown>).url);
  return undefined;
};

export function mapHomeDepotResults(body: unknown, zip: string, fetchedAt: string): SearchResult[] {
  const products = body && typeof body === 'object' ? (body as Record<string, unknown>).products : undefined;
  if (!Array.isArray(products)) return [];
  const out: SearchResult[] = [];
  for (const raw of products.slice(0, 40)) {
    if (!raw || typeof raw !== 'object') continue;
    const p = raw as Record<string, unknown>;
    const name = str(p.title ?? p.name);
    if (!name) continue;
    const price = dollars(p.extracted_price ?? p.price);
    const link = firstUrl(p.link ?? p.url);
    const sku = str(p.sku ?? p.product_id, 60);
    const model = str(p.model_number ?? p.model, 80);
    const f = p.fulfillment && typeof p.fulfillment === 'object' ? (p.fulfillment as Record<string, Record<string, unknown> | undefined>) : {};
    const pickup = f.pickup ? [str(f.pickup.store_name), str(f.pickup.stock) ? `${str(f.pickup.stock)} in stock` : undefined].filter(Boolean).join(': ') : undefined;
    const delivery = f.delivery ? [str(f.delivery.start_date) ? `delivery ${str(f.delivery.start_date)}${str(f.delivery.end_date) ? `–${str(f.delivery.end_date)}` : ''}` : undefined, f.delivery.is_free_shipping === true ? 'free shipping' : undefined].filter(Boolean).join(', ') : undefined;
    const availability = pickup ? `Pickup ${pickup}` : undefined;
    const unit = str(p.unit_of_measure, 40);
    out.push({
      source: 'searchapi-home-depot',
      sourceLabel: 'The Home Depot (via SearchAPI)',
      name,
      ...(str(p.brand) ? { brand: str(p.brand)!, manufacturer: str(p.brand)! } : {}),
      ...(model ? { model } : {}),
      ...(sku ? { sku } : {}),
      ...(firstUrl(p.thumbnail ?? p.images ?? p.thumbnails) ? { image: firstUrl(p.thumbnail ?? p.images ?? p.thumbnails)! } : {}),
      ...(link ? { url: link } : {}),
      specs: [],
      price:
        price !== undefined
          ? { amountCents: Math.round(price * 100), currency: 'USD', basis: 'live', observedAt: fetchedAt, zip, supplier: 'The Home Depot', ...(unit ? { sellUnit: unit } : {}), stale: false, source: 'SearchAPI Home Depot listing (third-party)' }
          : null,
      ...(availability ? { availability } : {}),
      ...(delivery ? { delivery } : {}),
      verifiedAt: fetchedAt,
    });
  }
  return out;
}

export async function searchHomeDepot(o: { q: string; apiKey: string; zip: string; storeId?: string; fetch?: typeof fetch; endpoint?: string }): Promise<{ results: SearchResult[]; fetchedAt: string }> {
  const f = o.fetch ?? fetch;
  const qs = new URLSearchParams({ engine: 'home_depot_search', q: o.q.slice(0, 150), postal_code: o.zip, ...(o.storeId ? { store_id: o.storeId } : {}) });
  const res = await f(`${o.endpoint ?? SEARCHAPI_ENDPOINT}?${qs}`, { headers: { authorization: `Bearer ${o.apiKey}`, accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
  const fetchedAt = new Date().toISOString();
  if (!res.ok) {
    // never echo the request (it carries the key in a header only, but keep messages generic)
    const msg = res.status === 401 || res.status === 403 ? 'The API key was refused.' : res.status === 429 ? 'Rate limit or plan quota reached at SearchAPI.' : `SearchAPI answered HTTP ${res.status}.`;
    throw new ProviderError(msg, res.status);
  }
  const body = (await res.json()) as unknown;
  const err = body && typeof body === 'object' ? str((body as Record<string, unknown>).error) : undefined;
  if (err) throw new ProviderError(`SearchAPI: ${err}`);
  return { results: mapHomeDepotResults(body, o.zip, fetchedAt), fetchedAt };
}
