/**
 * Supplier price-file import (CSV). Rows become `catalog` price observations for EXISTING offers
 * (matched by supplier SKU). Price files never create products: product identity needs a
 * manufacturer, a model or GTIN and sourced specs, which belong to the catalog workflow.
 * Every row is validated; problems are reported per row and nothing is guessed.
 */
import { dollarsToCents } from './search.js';
import { priceObservationSchema, type Offer, type PriceObservation } from './price.js';

/** RFC 4180 CSV parser (quotes, doubled quotes, CR/LF/CRLF line ends, BOM). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = 0;
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  while (i < s.length) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === '') {
      quoted = true;
      i++;
    } else if (c === ',') {
      row.push(field);
      field = '';
      i++;
    } else if (c === '\r' || c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += c === '\r' && s[i + 1] === '\n' ? 2 : 1;
    } else {
      field += c;
      i++;
    }
  }
  if (quoted) throw new SyntaxError('unterminated quoted field');
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

export interface PriceFileMapping {
  sku: string; // column header holding the supplier SKU
  price: string; // column holding the pack price
  effectiveDate?: string; // column holding the price date (else the batch date)
  expires?: string;
  minPacks?: string;
  zip?: string;
}

export interface ImportBatch {
  id: string;
  supplierId: string;
  sourceName: string;
  sha256: string;
  importedAt: string;
  importedBy: string;
  rows: number;
  accepted: number;
}
export interface RowError {
  row: number; // 1-based data row (header = row 0)
  message: string;
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function importPriceFile(
  text: string,
  opts: { supplierId: string; sourceName: string; mapping: PriceFileMapping; offers: readonly Offer[]; importedBy: string; now: Date; batchId: string; defaultExpiresAt?: string },
): Promise<{ batch: ImportBatch; observations: PriceObservation[]; errors: RowError[] }> {
  const rows = parseCsv(text);
  const errors: RowError[] = [];
  const observations: PriceObservation[] = [];
  const header = (rows[0] ?? []).map((h) => h.trim());
  const col = (name: string | undefined) => (name === undefined ? -1 : header.indexOf(name));
  const need = { sku: col(opts.mapping.sku), price: col(opts.mapping.price) };
  if (need.sku < 0 || need.price < 0) throw new Error(`mapped column not found: ${need.sku < 0 ? opts.mapping.sku : opts.mapping.price}`);
  const bySku = new Map(opts.offers.filter((o) => o.supplierId === opts.supplierId && o.supplierSku).map((o) => [o.supplierSku!.trim().toUpperCase(), o]));
  const batch: ImportBatch = { id: opts.batchId, supplierId: opts.supplierId, sourceName: opts.sourceName, sha256: await sha256(text), importedAt: opts.now.toISOString(), importedBy: opts.importedBy, rows: rows.length - 1, accepted: 0 };
  const seen = new Set<string>();
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r]!;
    const get = (name?: string) => {
      const i = col(name);
      return i >= 0 ? (cells[i] ?? '').trim() : '';
    };
    const sku = get(opts.mapping.sku).toUpperCase();
    if (!sku) {
      errors.push({ row: r, message: 'empty SKU' });
      continue;
    }
    if (seen.has(sku)) {
      errors.push({ row: r, message: `duplicate SKU ${sku} in this file` });
      continue;
    }
    seen.add(sku);
    const offer = bySku.get(sku);
    if (!offer) {
      errors.push({ row: r, message: `SKU ${sku} is not linked to a catalog product for this supplier (link it first; price files do not create products)` });
      continue;
    }
    const cents = dollarsToCents(get(opts.mapping.price));
    if (cents === null) {
      errors.push({ row: r, message: `price "${get(opts.mapping.price)}" is not a valid amount` });
      continue;
    }
    const eff = get(opts.mapping.effectiveDate);
    if (eff && !/^\d{4}-\d{2}-\d{2}$/.test(eff)) {
      errors.push({ row: r, message: `date "${eff}" must be YYYY-MM-DD` });
      continue;
    }
    const exp = get(opts.mapping.expires) || opts.defaultExpiresAt;
    const minPacks = get(opts.mapping.minPacks);
    const zip = get(opts.mapping.zip);
    const obs = priceObservationSchema.safeParse({
      id: `${opts.batchId}:${r}`,
      offerId: offer.id,
      basis: 'catalog',
      packPriceCents: cents,
      observedAt: eff ? `${eff}T00:00:00Z` : opts.now.toISOString(),
      ...(exp ? { expiresAt: /T/.test(exp) ? exp : `${exp}T00:00:00Z` } : {}),
      ...(zip ? { zip } : {}),
      ...(minPacks ? { breaks: [] } : {}),
      source: { kind: 'catalog-import', ref: `${opts.sourceName} (batch ${opts.batchId}, sha256 ${batch.sha256.slice(0, 12)}…)`, retrievedAt: opts.now.toISOString() },
      enteredBy: opts.importedBy,
    });
    if (!obs.success) {
      errors.push({ row: r, message: obs.error.issues.map((i) => i.message).join('; ') });
      continue;
    }
    observations.push(obs.data);
  }
  batch.accepted = observations.length;
  return { batch, observations, errors };
}
