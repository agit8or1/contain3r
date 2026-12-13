/**
 * Catalog persistence. Products merge only on GTIN or manufacturer + exact model (ADR 0017); a
 * stored record is replaced only by data of the same or a stronger verification level.
 */
import { LEVEL_RANK, gtin14, normalise, productSchema, type Product, type ProductInput } from '@contain3r/catalog';
import { one, type Queryable } from '../db.js';

export type UpsertResult = { action: 'inserted' | 'updated' | 'kept-stronger'; id: string };

export async function findByIdentity(q: Queryable, p: Pick<Product, 'manufacturer' | 'model' | 'gtins'>): Promise<{ id: string; level: Product['verification']['level'] } | null> {
  for (const g of p.gtins) {
    const r = await one<{ id: string; level: Product['verification']['level'] }>(q, 'SELECT p.id, p.level FROM product_gtin g JOIN product p ON p.id = g.product_id WHERE g.gtin14 = $1', [gtin14(g)]);
    if (r) return r;
  }
  if (p.model && !p.model.includes('*'))
    return one(q, 'SELECT id, level FROM product WHERE manufacturer_norm = $1 AND model_norm = $2 AND NOT model_is_family', [normalise(p.manufacturer), normalise(p.model)]);
  return null;
}

export async function upsertProduct(q: Queryable, input: ProductInput, opts: { importBatchId?: string | null; userId?: string | null } = {}): Promise<UpsertResult> {
  const p = productSchema.parse(input);
  const existing = await findByIdentity(q, p);
  const level = p.verification.level;
  const cols = [p.category, p.manufacturer, normalise(p.manufacturer), p.brand ?? null, p.name, p.model ?? null, p.model ? normalise(p.model) : null, !!p.model?.includes('*'), p.description ?? null, p.status, level];
  if (existing) {
    if (LEVEL_RANK[level] > LEVEL_RANK[existing.level]) return { action: 'kept-stronger', id: existing.id };
    const record = { ...p, id: existing.id };
    await q.query(
      `UPDATE product SET category=$2, manufacturer=$3, manufacturer_norm=$4, brand=$5, name=$6, model=$7, model_norm=$8, model_is_family=$9, description=$10, status=$11, level=$12,
         record=$13, import_batch_id=coalesce($14, import_batch_id), synthetic=$15, updated_at=now() WHERE id=$1`,
      [existing.id, ...cols, JSON.stringify(record), opts.importBatchId ?? null, !!p.synthetic],
    );
    for (const g of p.gtins) await q.query('INSERT INTO product_gtin(gtin14, product_id) VALUES ($1,$2) ON CONFLICT (gtin14) DO NOTHING', [gtin14(g), existing.id]);
    return { action: 'updated', id: existing.id };
  }
  await q.query(
    `INSERT INTO product(id, category, manufacturer, manufacturer_norm, brand, name, model, model_norm, model_is_family, description, status, level, record, import_batch_id, synthetic, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [p.id, ...cols, JSON.stringify(p), opts.importBatchId ?? null, !!p.synthetic, opts.userId ?? null],
  );
  for (const g of p.gtins) await q.query('INSERT INTO product_gtin(gtin14, product_id) VALUES ($1,$2)', [gtin14(g), p.id]);
  return { action: 'inserted', id: p.id };
}
