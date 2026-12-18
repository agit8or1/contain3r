/**
 * Door and window units matched by type and size (MATERIAL-ESTIMATING.md §13).
 * Products, offers and prices are SYNTHETIC; sizes and totals are checked by hand in comments.
 */
import { describe, expect, it } from 'vitest';
import {
  matchItem,
  openingUnitKey,
  openingUnitLabel,
  openingUnitRequirement,
  parseOpeningUnitKey,
  PRICE_SOURCES,
  withOpeningRequirement,
  type Candidate,
  type CategoryPath,
} from '../src/index.js';
import { NOW, obs, offer, product, spec } from './fixtures.js';

const IN = 25.4;

describe('opening unit keys', () => {
  it('type, place and whole inches; lower case; a chosen product gets its own key', () => {
    expect(openingUnitKey({ type: 'door', place: 'exterior', widthMm: 36 * IN, heightMm: 80 * IN })).toBe('opening.door.exterior.36x80');
    // 914 mm = 35.98 in → 36; 2032 mm = 80 in
    expect(openingUnitKey({ type: 'doubleDoor', place: 'interior', widthMm: 914 * 2, heightMm: 2032 })).toBe('opening.double-door.interior.72x80');
    // windows carry no place
    expect(openingUnitKey({ type: 'window', place: 'exterior', widthMm: 914.4, heightMm: 1219.2 })).toBe('opening.window.36x48');
    expect(openingUnitKey({ type: 'window', widthMm: 914.4, heightMm: 1219.2, productId: 'Prod_01HX:Ab' })).toBe('opening.window.36x48.p-prod-01hx-ab');
    expect(openingUnitKey({ type: 'pocketDoor', place: 'interior', widthMm: 762, heightMm: 2032 })).toMatch(/^[a-z0-9][a-z0-9._-]{0,80}$/);
    expect(openingUnitLabel('Door', { type: 'door', place: 'exterior', widthMm: 36 * IN, heightMm: 80 * IN })).toBe('Door, exterior, 36 × 80 in');
  });
  it('keys read back; older and unknown keys are not units', () => {
    expect(parseOpeningUnitKey('opening.double-door.interior.72x80')).toEqual({ type: 'doubleDoor', place: 'interior', widthIn: 72, heightIn: 80 });
    expect(parseOpeningUnitKey('opening.window.36x48.p-w-b')).toEqual({ type: 'window', widthIn: 36, heightIn: 48, product: 'w-b' });
    expect(parseOpeningUnitKey('opening.door')).toBeNull();
    expect(parseOpeningUnitKey('opening.doubleDoor')).toBeNull();
    expect(parseOpeningUnitKey('opening.garage-door.exterior.96x84')).toBeNull();
  });
  it('size requirement: unit width and height ±1 in; the owner’s own range for a key wins', () => {
    expect(openingUnitRequirement('opening.door.interior.30x80')?.ranges).toEqual([
      { key: 'width', min: 29, max: 31, unit: 'in' },
      { key: 'height', min: 79, max: 81, unit: 'in' },
    ]);
    const r = withOpeningRequirement('opening.door.interior.30x80', { ranges: [{ key: 'width', min: 30, max: 30, unit: 'in' }], certifications: [] });
    expect(r?.ranges).toEqual([
      { key: 'width', min: 30, max: 30, unit: 'in' },
      { key: 'height', min: 79, max: 81, unit: 'in' },
    ]);
    expect(withOpeningRequirement('drywall.gypsum-board', undefined)).toBeUndefined();
  });
});

describe('matching door units by size', () => {
  // three interior prehung doors: 30 in, 36 in, and one that does not state its size
  const d30 = product({ id: 'd30', category: 'doors/interior-prehung', manufacturer: 'Synthetic Doors', name: '30 in prehung', model: 'P30', specs: [spec('width', 30, 'in'), spec('height', 80, 'in')] });
  const d36 = product({ id: 'd36', category: 'doors/interior-prehung', manufacturer: 'Synthetic Doors', name: '36 in prehung', model: 'P36', specs: [spec('width', 35.75, 'in'), spec('height', 79.5, 'in')] });
  const dx = product({ id: 'dx', category: 'doors/interior-prehung', manufacturer: 'Synthetic Doors', name: 'prehung, size not stated', model: 'PX' });
  const o = (id: string, productId: string) => offer({ id, productId, supplierId: 's1', sellUnit: { unit: 'ea' } });
  const cands: Candidate[] = [
    { product: d30, offer: o('o30', 'd30') },
    { product: d36, offer: o('o36', 'd36') },
    { product: dx, offer: o('ox', 'dx') },
  ];
  const ctx = {
    candidates: (c: CategoryPath) => cands.filter((x) => x.product.category === c),
    prices: [obs({ id: 'p30', offerId: 'o30', packPriceCents: 9_000 }), obs({ id: 'p36', offerId: 'o36', packPriceCents: 12_000 }), obs({ id: 'px', offerId: 'ox', packPriceCents: 5_000 })],
    now: NOW,
    priceOpts: { priorities: PRICE_SOURCES },
  };

  it('three 36 × 80 in interior doors: only the 36 in door is eligible; 3 × $120 = $360', () => {
    const r = matchItem({ itemKey: 'opening.door.interior.36x80', label: 'Door, interior, 36 × 80 in', unit: 'ea', quantity: 3 }, ctx);
    expect(r.categories).toEqual(['doors/interior-prehung']);
    expect(r.status).toBe('suggested');
    expect(r.recommended?.productId).toBe('d36');
    expect(r.recommended?.extendedCents).toBe(36_000);
    const by = new Map(r.options.map((x) => [x.productId, x]));
    // 30 in is outside 35–37 in: fails; the unstated size is unknown (needs verification), never a match
    expect(by.get('d30')?.requirement).toBe('fails');
    expect(by.get('dx')?.requirement).toBe('unknown');
    expect(by.get('dx')?.eligible).toBe(false);
  });
  it('two 30 × 80 in doors: the 30 in door; the cheaper unsized door is still not offered', () => {
    const r = matchItem({ itemKey: 'opening.door.interior.30x80', label: 'Door, interior, 30 × 80 in', unit: 'ea', quantity: 2 }, ctx);
    expect(r.recommended?.productId).toBe('d30');
    expect(r.recommended?.extendedCents).toBe(18_000);
  });
  it('exterior doors search exterior entry doors: none offered here', () => {
    const r = matchItem({ itemKey: 'opening.door.exterior.36x80', label: 'Door, exterior, 36 × 80 in', unit: 'ea', quantity: 1 }, ctx);
    expect(r.status).toBe('no-candidates');
  });
});
