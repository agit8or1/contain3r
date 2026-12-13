/**
 * Acceptance tests with SOURCED product records and SYNTHETIC project data (owner request,
 * 2026-12-13).
 *
 * Products: unmodified rows from public ENERGY STAR datasets (US EPA), snapshot taken
 * 2026-12-13 into test/sourced/*.json with dataset id, query and retrieval time. They carry no
 * prices: every cost path must therefore say "No price".
 * Project: the deterministic 16-container synthetic home from tests/support/layouts.ts; the
 * cooling load is a SYNTHETIC designer input (load calculations are engineering work, not done
 * here).
 */
import { describe, expect, it } from 'vitest';
import { largeHome } from '../../../tests/support/layouts.js';
import {
  calculatePurchase,
  checkFit,
  checkRequirement,
  compareIdentity,
  compareOffers,
  findAlternatives,
  fromEnergyStarHeatPump,
  fromEnergyStarWaterHeater,
  groupIdentities,
  isStale,
  numericSpec,
  offerSchema,
  productSchema,
  search,
  type DatasetSnapshot,
  type Product,
  type Requirement,
} from '../src/index.js';
import heatPumps from './sourced/energystar-heat-pumps-2026-12-13.json' with { type: 'json' };
import waterHeaters from './sourced/energystar-water-heaters-2026-12-13.json' with { type: 'json' };
import { NOW, product, spec } from './fixtures.js';

const hpSnap = heatPumps as unknown as DatasetSnapshot;
const whSnap = waterHeaters as unknown as DatasetSnapshot;
const splits = hpSnap.rows.map((r) => productSchema.parse(fromEnergyStarHeatPump(r, hpSnap)));
const heaters = whSnap.rows.map((r) => productSchema.parse(fromEnergyStarWaterHeater(r, whSnap)));
const byPd = (list: Product[], pd: string) => list.find((p) => p.id.endsWith(`-${pd}`))!;

describe('sourced records: mapping is faithful', () => {
  it('snapshots carry provenance', () => {
    for (const s of [hpSnap, whSnap]) {
      expect(s.dataset.url).toMatch(/^https:\/\/data\.energystar\.gov\/resource\//);
      expect(s.retrievedAt).toBe('2026-12-13T00:39:53Z');
      expect(s.rows.length).toBeGreaterThan(0);
    }
  });
  it('every mapped claim equals the published field, and nothing is invented', () => {
    for (const [snap, list] of [[hpSnap, splits], [whSnap, heaters]] as const) {
      snap.rows.forEach((row, i) => {
        const p = list[i]!;
        expect(p.synthetic).toBeUndefined();
        expect(p.verification.level).toBe('imported');
        expect(p.verification.source.kind).toBe('certification-directory');
        expect(p.verification.source.ref).toContain(`pd_id ${row.pd_id}`);
        for (const c of p.specs) {
          const field = /'([^']+)'/.exec(c.note!)![1]!;
          const raw = (row as Record<string, string>)[field]!;
          expect(String(c.value), `${p.id} ${field}`).toBe(typeof c.value === 'number' ? String(Number(raw)) : raw.trim());
        }
        // no prices, availability or images exist in this source
        expect(p.images).toEqual([]);
        expect(p.gtins).toEqual([]); // the published UPCs here are on model-family listings: kept as claims only
      });
    }
  });
  it('real values read correctly with units', () => {
    const canair = byPd(splits, '2407504');
    expect(canair.model).toBe('C25SCH12H21 + C28SEH12H21');
    expect(canair.specs.find((s) => s.key === 'seer2')!.value).toBe(24.6);
    expect(canair.certifications.map((c) => c.scheme)).toContain('energy-star');
    const bw = byPd(heaters, '2408472');
    const vol = numericSpec(bw, 'storage-volume', 'gal');
    expect(vol && 'value' in vol && vol.value).toBe(45);
  });
});

describe('sourced records: identity', () => {
  it('two certified systems sharing an outdoor unit stay separate products', () => {
    const a = byPd(splits, '2407507');
    const b = byPd(splits, '2407526');
    expect(a.specs.find((s) => s.key === 'outdoor-model')!.value).toBe(b.specs.find((s) => s.key === 'outdoor-model')!.value);
    expect(compareIdentity(a, b).kind).toBe('different');
    expect(groupIdentities(splits).groups).toHaveLength(splits.length);
  });
  it('a model family never proves identity with a specific model', () => {
    const family = byPd(heaters, '2408486'); // ASHPWH-80*****
    expect(family.model).toContain('*');
    const specific = { ...family, model: 'ASHPWH-80ABCDE' };
    expect(compareIdentity(family, specific)).toMatchObject({ kind: 'possible' });
    expect(compareIdentity(family, { ...family, model: 'ZZ-1' }).kind).toBe('different');
    expect(family.specs.find((s) => s.key === 'published-upc')!.value).toBe('817215029616');
    expect(compareIdentity(family, byPd(heaters, '2408487')).kind).toBe('different'); // -50 family vs -80 family
  });
});

describe('sparse rows', () => {
  it('missing fields are skipped, never filled', () => {
    // DERIVED minimal rows (fields removed) to prove nothing is invented.
    const hp = productSchema.parse(fromEnergyStarHeatPump({ pd_id: '1', product_type: 'HP - Single Package', model_number: 'M1', seer2_btu_wh: ' ', eer2_btu_wh: 'n/a' }, hpSnap));
    expect(hp).toMatchObject({ category: 'hvac/central', manufacturer: 'unknown', model: 'M1', name: 'HP - Single Package' });
    expect(hp.specs.map((s) => [s.key, s.value])).toEqual([['eer2-as-published', 'n/a'], ['outdoor-model', 'M1']]);
    expect(hp.certifications).toHaveLength(1);
    expect(hp.certifications[0]!.identifier).toBeUndefined();
    const wh = fromEnergyStarWaterHeater({ pd_id: '2', brand_name: 'B' }, whSnap);
    expect(wh).toMatchObject({ manufacturer: 'B', brand: 'B', model: '', specs: [], gtins: [] });
    const empty = fromEnergyStarHeatPump({}, hpSnap);
    expect(empty.model).toBe('');
    expect(empty.verification.source.ref).toContain('pd_id ?');
  });
});

describe('UPC mapping', () => {
  it('a valid UPC on a specific model becomes a GTIN; an invalid one never does', () => {
    // DERIVED rows (model made specific / check digit broken) to exercise both branches; marked as such.
    const row = { ...whSnap.rows[1]!, model_number: 'ASHPWH-80-DERIVED-TEST' };
    expect(fromEnergyStarWaterHeater(row, whSnap).gtins).toEqual(['817215029616']);
    const bad = fromEnergyStarWaterHeater({ ...row, upc: '817215029617' }, whSnap);
    expect(bad.gtins).toEqual([]);
    expect(bad.specs!.find((s) => s.key === 'published-upc')!.note).toMatch(/invalid check digit/);
  });
});

describe('synthetic project × sourced products', () => {
  const design = largeHome(16);
  const bedroom = Object.values(design.entities).find((e) => e.kind === 'container')!;
  // SYNTHETIC designer input, e.g. from the designer's own load calculation. Not computed here.
  const coolingLoad: Requirement = {
    label: `Bedroom ${bedroom.id} mini-split`,
    category: 'hvac/mini-split',
    ranges: [{ key: 'cooling-capacity-btuh', min: 11000, max: 13000 }, { key: 'seer2', min: 21 }],
    certifications: [{ scheme: 'energy-star' }],
    minLevel: 'imported',
    why: 'SYNTHETIC: designer-entered cooling load 11,000 Btu/h; owner wants SEER2 ≥ 21',
  };

  it('requirement checks use the sourced values; weaker data is never a pass', () => {
    const results = Object.fromEntries(splits.map((p) => [p.id.split('-').pop(), checkRequirement(p, coolingLoad, NOW).result]));
    expect(results).toEqual({ '2407504': 'meets', '2407507': 'meets', '2407522': 'meets', '2407526': 'fails' }); // SEER2 20.0 < 21
    // the same products are only "unknown" when the project demands manufacturer-verified data
    expect(checkRequirement(splits[0]!, { ...coolingLoad, minLevel: 'verified-manufacturer' }, NOW).result).toBe('unknown');
  });

  it('alternatives never include the product that fails the requirement', () => {
    const alts = findAlternatives(splits[0]!, splits, coolingLoad, { now: NOW });
    expect(alts.find((a) => a.product.id.endsWith('2407526'))!.class).toBe('ineligible');
    expect(alts.filter((a) => a.class !== 'ineligible').every((a) => checkRequirement(a.product, coolingLoad, NOW).result === 'meets')).toBe(true);
  });

  it('with no supplier data every cost path says "No price"', () => {
    const offer = offerSchema.parse({ id: 'o-unpriced', productId: splits[0]!.id, supplierId: 'not-yet-connected', sellUnit: { unit: 'ea' } });
    const p = calculatePurchase({ required: { value: 1, unit: 'ea' }, offer, price: null, now: NOW });
    expect(p.extendedCents).toBeNull();
    expect(p.gaps[0]!.message).toMatch(/^No price/);
    const c = compareOffers({ id: 'n', label: 'mini-split', requirement: coolingLoad, required: { value: 1, unit: 'ea' }, candidates: [{ product: splits[0]!, offer }] }, [], NOW);
    expect(c.best).toBeNull();
  });

  it('search finds real records (synthetic ones excluded by default)', () => {
    const records = [...splits, ...heaters, product({ id: 'syn', category: 'hvac/mini-split' })].map((p) => ({ product: p, offers: [] }));
    const r = search(records, { category: 'plumbing/water-heaters', ranges: [{ key: 'storage-volume', min: 40, max: 50, unit: 'gal' }] }, [], NOW);
    expect(r.hits.map((h) => h.product.id.split('-').pop()).sort()).toEqual(['2408472', '2408487']);
    expect(search(records, { category: 'hvac/mini-split' }, [], NOW).hits.some((h) => h.product.id === 'syn')).toBe(false);
  });

  it('imported certification data goes stale and must be re-checked', () => {
    expect(isStale(splits[0]!.verification, NOW)).toBe(false);
    expect(isStale(splits[0]!.verification, new Date('2027-04-01'))).toBe(true);
  });

  it('opening fit against the synthetic design never edits it', () => {
    const door = Object.values(design.entities).find((e) => e.kind === 'opening' && e.type === 'slidingDoor') as { widthMm: number; heightMm: number; id: string };
    const before = JSON.stringify(design);
    // SYNTHETIC product: no open dataset publishes door rough-opening sizes (see SUPPLIER-SOURCES.md)
    const slider = product({ specs: [spec('rough-opening-width', 72.5, 'in'), spec('rough-opening-height', 80.5, 'in')] });
    const fit = checkFit(slider, door);
    expect(fit.status).toBe('too-large'); // 1828.8 mm opening vs 1841.5 mm required
    expect(fit.options).toEqual(['choose-another-product', 'change-opening-size']);
    expect(JSON.stringify(design)).toBe(before);
  });
});
