import { describe, expect, it } from 'vitest';
import { categoryPaths, compareIdentity, groupIdentities, gtin14, inCategory, isCategoryPath, isValidGtin, numericSpec, productSchema, sellUnitSchema, specClaimSchema, isSpecKey } from '../src/index.js';
import { gtin, product, spec, ver } from './fixtures.js';

describe('GTIN', () => {
  it('validates check digits', () => {
    expect(isValidGtin('036000291452')).toBe(true); // GS1 published UPC-A example
    expect(isValidGtin('036000291453')).toBe(false);
    expect(isValidGtin('4006381333931')).toBe(true); // GS1 published EAN-13 example
    expect(isValidGtin('96385074')).toBe(true); // GS1 published EAN-8 example
    expect(isValidGtin('12345')).toBe(false);
    expect(isValidGtin('abcdefghijkl')).toBe(false);
    expect(isValidGtin(gtin(7))).toBe(true);
    expect(gtin14('036000291452')).toBe('00036000291452');
  });
});

describe('categories', () => {
  it('covers both directives and validates paths', () => {
    const paths = categoryPaths();
    expect(paths.length).toBeGreaterThan(80);
    for (const p of ['doors/sliding-patio', 'windows/egress', 'structural/tube', 'hvac/mini-split', 'plumbing/fixtures', 'containers/iso', 'tools/rental']) expect(paths).toContain(p);
    expect(isCategoryPath('doors/sliding-patio')).toBe(true);
    expect(isCategoryPath('doors')).toBe(false);
    expect(isCategoryPath('doors/nope')).toBe(false);
    expect(isCategoryPath('a/b/c')).toBe(false);
    expect(inCategory('doors/french', 'doors')).toBe(true);
    expect(inCategory('doorsx/french', 'doors')).toBe(false);
  });
});

describe('product schema', () => {
  it('requires a known category, valid GTINs and typed specs', () => {
    expect(() => product({ category: 'doors/unknown' })).toThrow();
    expect(() => product({ gtins: ['036000291453'] })).toThrow(/GTIN/);
    expect(() => product({ gtins: ['036000291452', '00036000291452'] })).toThrow(/duplicate/);
    expect(product({ gtins: [gtin(1)] }).gtins).toHaveLength(1);
    expect(isSpecKey('width')).toBe(true);
    expect(isSpecKey('toString')).toBe(false);
  });
  it('spec claims are checked against the registry', () => {
    expect(specClaimSchema.safeParse(spec('width', 72, 'in')).success).toBe(true);
    expect(specClaimSchema.safeParse(spec('width', 72)).success).toBe(false); // no unit
    expect(specClaimSchema.safeParse(spec('width', 72, 'lb')).success).toBe(false); // wrong dimension
    expect(specClaimSchema.safeParse(spec('width', '72', 'in')).success).toBe(false); // wrong type
    expect(specClaimSchema.safeParse(spec('shgc', 0.25, 'in')).success).toBe(false); // unitless key
    expect(specClaimSchema.safeParse(spec('shgc', 0.25)).success).toBe(true);
    expect(specClaimSchema.safeParse(spec('vendor-colour-code', 'X9')).success).toBe(true); // free text kept
  });
  it('sell-unit coverage needs a source and must be positive', () => {
    expect(sellUnitSchema.safeParse({ unit: 'sheet', coverage: { value: 32, unit: 'sf' } }).success).toBe(false);
    expect(sellUnitSchema.safeParse({ unit: 'sheet', coverage: { value: 32, unit: 'sf' }, verification: ver() }).success).toBe(true);
    expect(sellUnitSchema.safeParse({ unit: 'sheet', coverage: { value: 0, unit: 'sf' }, verification: ver() }).success).toBe(false);
  });
  it('numericSpec converts, agrees or reports conflicts — never picks one', () => {
    const p = product({ specs: [spec('width', 72, 'in'), spec('width', 1828.8, 'mm', ver('verified-supplier', 'supplier-listing'))] });
    const v = numericSpec(p, 'width', 'in');
    expect(v && 'value' in v && v.value).toBeCloseTo(72, 9);
    const q = product({ specs: [spec('width', 72, 'in'), spec('width', 71.5, 'in')] });
    expect(numericSpec(q, 'width', 'in')).toHaveProperty('conflict');
    expect(numericSpec(q, 'height', 'in')).toBeNull();
    const bad = productSchema.parse({ ...product(), specs: [{ ...spec('foo', 3, 'lb') }] });
    expect(numericSpec(bad, 'foo', 'in')).toHaveProperty('conflict');
  });
});

describe('identity (ADR 0017)', () => {
  const a = product({ id: 'a', gtins: [gtin(1)] });
  it('same on a shared GTIN', () => {
    const b = product({ id: 'b', name: 'Completely different listing name', model: undefined, gtins: [gtin(1).padStart(14, '0')] });
    expect(compareIdentity(a, b)).toMatchObject({ kind: 'same', by: 'gtin' });
  });
  it('same on manufacturer + model ignoring case and spaces', () => {
    const x = product({ id: 'x', manufacturer: ' synthetic  DOORS co', model: 'sd-7280' });
    expect(compareIdentity(product(), x)).toMatchObject({ kind: 'same', by: 'manufacturer-model' });
  });
  it('conflicts are never merged', () => {
    expect(compareIdentity(a, product({ id: 'b', manufacturer: 'Other Mfr', gtins: [gtin(1)] })).kind).toBe('conflict');
    expect(compareIdentity(a, product({ id: 'b', model: 'SD-9999', gtins: [gtin(1)] })).kind).toBe('conflict');
    expect(compareIdentity(a, product({ id: 'b', gtins: [gtin(2)] })).kind).toBe('conflict');
  });
  it('similar names or punctuation are only possible matches', () => {
    const r = compareIdentity(product({ model: 'SD7280' }), product({ id: 'b', model: 'SD7280 ', name: 'Test slider 72x80!' }));
    expect(r.kind).toBe('same'); // trailing space only
    const p = compareIdentity(product({ model: 'SD7280' }), product({ id: 'b', model: 'SD-7280' }));
    expect(p).toMatchObject({ kind: 'possible' });
    expect(compareIdentity(product({ model: undefined }), product({ id: 'b', model: undefined, name: 'test slider 72 x 80' })).kind).toBe('possible');
    expect(compareIdentity(product({ model: 'A' }), product({ id: 'b', model: 'B', name: 'Other' })).kind).toBe('different');
  });
  it('groups confirmed identities and lists the rest for review', () => {
    const items = [product({ id: '1', gtins: [gtin(5)] }), product({ id: '2', model: undefined, gtins: [gtin(5)] }), product({ id: '3', model: 'SD7280' }), product({ id: '4', model: 'Z', name: 'Z' })];
    const g = groupIdentities(items);
    expect(g.groups.map((x) => x.map((p) => p.id))).toEqual([['1', '2'], ['3'], ['4']]);
    expect(g.review.some((r) => r.result.kind === 'possible')).toBe(true);
  });
});
