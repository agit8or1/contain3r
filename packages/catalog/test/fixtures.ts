/**
 * SYNTHETIC TEST DATA ONLY. Manufacturers, models, suppliers, SKUs and prices here are invented
 * for tests, carry `synthetic: true`, and must never be shipped as catalog content.
 * GTINs are generated with valid check digits from a reserved-looking prefix (020…, the GS1
 * "restricted circulation" range), so they cannot collide with real trade items.
 */
import { offerSchema, priceObservationSchema, productSchema, type Offer, type PriceObservationInput, type ProductInput, type SpecClaim, type Verification } from '../src/index.js';

export const NOW = new Date('2026-12-13T12:00:00Z');

export const ver = (level: Verification['level'] = 'verified-manufacturer', kind: Verification['source']['kind'] = 'manufacturer-document'): Verification => ({
  level,
  source: { kind, ref: `Synthetic ${kind}` },
  ...(level.startsWith('verified') ? { verifiedBy: 'tester', lastVerifiedAt: '2026-12-01T00:00:00Z' } : {}),
});

export const spec = (key: string, value: number | string | boolean, unit?: SpecClaim['unit'], v: Verification = ver()): SpecClaim => ({ key, value, ...(unit ? { unit } : {}), verification: v });

/** valid GTIN-13 in the GS1 restricted-circulation prefix 020 */
export function gtin(n: number): string {
  const body = `020${String(n).padStart(9, '0')}`;
  let sum = 0;
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += Number(body[i]) * w;
  return body + ((10 - (sum % 10)) % 10);
}

export const product = (over: Partial<ProductInput> = {}) =>
  productSchema.parse({
    id: 'p1',
    category: 'doors/sliding-patio',
    manufacturer: 'Synthetic Doors Co',
    name: 'Test slider 72x80',
    model: 'SD-7280',
    verification: ver(),
    synthetic: true,
    ...over,
  });

export const offer = (over: Partial<Offer> = {}): Offer => offerSchema.parse({ id: 'o1', productId: 'p1', supplierId: 's1', supplierSku: 'SKU-1', sellUnit: { unit: 'ea' }, synthetic: true, ...over });

export const obs = (over: Partial<PriceObservationInput> = {}) =>
  priceObservationSchema.parse({
    id: 'x1',
    offerId: 'o1',
    basis: 'catalog',
    packPriceCents: 10_000,
    observedAt: '2026-12-01T00:00:00Z',
    source: { kind: 'catalog-import', ref: 'Synthetic price file' },
    synthetic: true,
    ...over,
  });
