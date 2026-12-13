import { describe, expect, it } from 'vitest';
import { checkFit, checkRequirement, classifyAlternative, findAlternatives, keySpecs, type Requirement } from '../src/index.js';
import { NOW, gtin, product, spec, ver } from './fixtures.js';

const impact = (attrs = [spec('design-pressure-pos', 60), spec('design-pressure-neg', 60)], extra = {}) => ({ scheme: 'astm-e1996-impact' as const, identifier: 'SYN-1', attributes: attrs, verification: ver('verified-manufacturer', 'approval-document'), ...extra });
const door = (over = {}) =>
  product({
    specs: [spec('width', 72, 'in'), spec('height', 80, 'in'), spec('rough-opening-width', 72.5, 'in'), spec('rough-opening-height', 80.5, 'in'), spec('frame-material', 'Aluminum'), spec('operation', 'sliding')],
    certifications: [impact()],
    ...over,
  });

const REQ: Requirement = {
  category: 'doors',
  ranges: [{ key: 'width', min: 70, max: 74, unit: 'in' }],
  certifications: [{ scheme: 'astm-e1996-impact', ranges: [{ key: 'design-pressure-pos', min: 50 }] }],
  minLevel: 'verified-supplier',
};

describe('requirements', () => {
  it('meets only with sourced, sufficiently verified data', () => {
    expect(checkRequirement(door(), REQ, NOW).result).toBe('meets');
  });
  it('fails on out-of-range values or wrong category', () => {
    expect(checkRequirement(door({ specs: [spec('width', 96, 'in')] }), REQ, NOW).result).toBe('fails');
    expect(checkRequirement(door({ category: 'windows/picture' }), REQ, NOW).result).toBe('fails');
    expect(checkRequirement(door({ certifications: [impact([spec('design-pressure-pos', 40)])] }), REQ, NOW).result).toBe('fails');
  });
  it('missing, conflicting or weakly verified data is unknown — never a pass', () => {
    expect(checkRequirement(door({ specs: [] }), REQ, NOW).result).toBe('unknown');
    expect(checkRequirement(door({ specs: [spec('width', 72, 'in'), spec('width', 70, 'in')] }), REQ, NOW).checks[1]!.detail).toMatch(/disagree/);
    expect(checkRequirement(door({ specs: [spec('width', 72, 'in', ver('ai-suggested', 'ai'))] }), REQ, NOW).result).toBe('unknown');
    expect(checkRequirement(door({ certifications: [] }), REQ, NOW).result).toBe('unknown');
    expect(checkRequirement(door({ certifications: [impact(undefined, { verification: ver('user', 'user') })] }), REQ, NOW).result).toBe('unknown');
    expect(checkRequirement(door({ certifications: [impact([])] }), REQ, NOW).result).toBe('unknown');
  });
  it('expired certifications fail; the best valid certification counts', () => {
    expect(checkRequirement(door({ certifications: [impact(undefined, { validTo: '2026-01-01' })] }), REQ, NOW).result).toBe('fails');
    expect(checkRequirement(door({ certifications: [impact([spec('design-pressure-pos', 40)]), impact()] }), REQ, NOW).result).toBe('meets');
    expect(checkRequirement(door({ certifications: [impact([spec('design-pressure-pos', 40)]), impact([])] }), REQ, NOW).checks.at(-1)!.result).toBe('unknown');
  });
  it('equality checks normalise text and flag disagreement', () => {
    const r = (specs: ReturnType<typeof spec>[]) => checkRequirement(door({ specs }), { equals: [{ key: 'operation', value: 'Sliding' }] }, NOW).result;
    expect(r([spec('operation', ' sliding ')])).toBe('meets');
    expect(r([spec('operation', 'casement')])).toBe('fails');
    expect(r([spec('operation', 'sliding'), spec('operation', 'casement')])).toBe('unknown');
    expect(r([])).toBe('unknown');
    expect(checkRequirement(door({ specs: [spec('operation', 'sliding', undefined, ver('unverified', 'user'))] }), { equals: [{ key: 'operation', value: 'sliding' }], minLevel: 'user' }, NOW).result).toBe('unknown');
  });
});

describe('opening fit (never resizes)', () => {
  const opening = { widthMm: 72.5 * 25.4, heightMm: 80.5 * 25.4 };
  it('fits on the stated rough opening', () => {
    expect(checkFit(door(), opening)).toMatchObject({ status: 'fits', options: [] });
  });
  it('too large or opening larger gives choices, not changes', () => {
    const small = checkFit(door(), { widthMm: 70 * 25.4, heightMm: opening.heightMm });
    expect(small.status).toBe('too-large');
    expect(small.options).toEqual(['choose-another-product', 'change-opening-size']);
    const big = checkFit(door(), { widthMm: 76 * 25.4, heightMm: opening.heightMm });
    expect(big.status).toBe('opening-larger');
    expect(big.options).toContain('accept-with-filler');
    expect(big.deltas.widthMm).toBeCloseTo(3.5 * 25.4, 6);
  });
  it('unit size only: can say too large, otherwise unknown', () => {
    const u = product({ specs: [spec('width', 72, 'in'), spec('height', 80, 'in')] });
    expect(checkFit(u, opening).status).toBe('unknown');
    expect(checkFit(u, { widthMm: 1000, heightMm: 1000 }).status).toBe('too-large');
    expect(checkFit(product(), opening)).toMatchObject({ status: 'unknown', product: { basis: 'none' } });
    expect(checkFit(product({ specs: [spec('width', 72, 'in'), spec('width', 70, 'in')] }), opening).message).toMatch(/disagree/);
  });
});

describe('alternatives', () => {
  const sel = door({ id: 'sel', gtins: [gtin(10)] });
  it('classifies exact, equivalent, approximate and ineligible', () => {
    const exact = door({ id: 'e', name: 'Same thing at another store', model: undefined, gtins: [gtin(10)] });
    const equiv = door({ id: 'q', manufacturer: 'Other Synthetic Mfr', model: 'OS-1', specs: [spec('width', 1828.8, 'mm'), spec('height', 80, 'in'), spec('rough-opening-width', 72.5, 'in'), spec('rough-opening-height', 80.5, 'in'), spec('frame-material', 'aluminum'), spec('operation', 'Sliding')] });
    const approx = door({ id: 'a', manufacturer: 'Third Mfr', model: 'T-1', specs: [spec('width', 72, 'in'), spec('height', 80, 'in'), spec('frame-material', 'Vinyl')] });
    const cheapButFails = door({ id: 'f', manufacturer: 'Cheap Mfr', model: 'C-1', certifications: [] });
    const out = findAlternatives(sel, [cheapButFails, approx, equiv, exact, sel], REQ, { now: NOW });
    expect(out.map((x) => [x.product.id, x.class])).toEqual([['e', 'exact'], ['q', 'equivalent'], ['a', 'approximate'], ['f', 'ineligible']]);
    const a = out.find((x) => x.product.id === 'a')!;
    expect(a.differences.map((d) => d.key)).toEqual(['rough-opening-width', 'rough-opening-height', 'operation']);
    expect(out.find((x) => x.product.id === 'f')!.reasons[0]).toMatch(/not proven/);
  });
  it('possible identity matches are flagged, not treated as exact', () => {
    const r = classifyAlternative(door({ id: 's', model: 'SD7280' }), door({ id: 'c', model: 'SD-7280' }), REQ, { now: NOW });
    expect(r.class).toBe('equivalent');
    expect(r.reasons[0]).toMatch(/possibly the same product/);
    const c = classifyAlternative(door({ id: 's', gtins: [gtin(1)] }), door({ id: 'c', gtins: [gtin(2)] }), REQ, { now: NOW });
    expect(c.reasons[0]).toMatch(/identity conflict/);
  });
  it('synthetic and real records are never mixed; key specs come from the category', () => {
    expect(findAlternatives(sel, [{ ...door({ id: 'r' }), synthetic: undefined }], REQ)).toHaveLength(0);
    expect(keySpecs({ category: 'doors/sliding-patio' })).toContain('rough-opening-width');
    expect(keySpecs({ category: 'nope/x' })).toEqual([]);
  });
  it('lengths within tolerance are equivalent; beyond it they differ', () => {
    const w = (id: string, mm: number) => product({ id, model: id, category: 'windows/picture', specs: [spec('width', mm, 'mm')] });
    expect(classifyAlternative(w('a', 1828.8), w('b', 1829.5), {}, { now: NOW }).class).toBe('equivalent');
    expect(classifyAlternative(w('a', 1828.8), w('b', 1829.5), {}, { now: NOW, toleranceMm: 0.5 }).class).toBe('approximate');
  });
  it('compares mass and area specs in base units', () => {
    const a = product({ category: 'windows/egress', specs: [spec('egress-clear-area', 5.7, 'sf')] });
    const b = product({ id: 'b', model: 'X', category: 'windows/egress', specs: [spec('egress-clear-area', 5.0, 'sf')] });
    expect(classifyAlternative(a, b, {}, { now: NOW }).differences.map((d) => d.key)).toEqual(['egress-clear-area']);
    const beam = (id: string, specs: ReturnType<typeof spec>[]) => product({ id, model: id, category: 'structural/beams', specs });
    const lb = beam('lb', [spec('weight', 50, 'lb')]);
    expect(classifyAlternative(lb, beam('kg', [spec('weight', 22.6796185, 'kg')]), {}, { now: NOW }).differences).toEqual([]);
    expect(classifyAlternative(beam('c', [spec('weight', 50, 'lb'), spec('weight', 60, 'lb')]), lb, {}, { now: NOW }).differences[0]!.selected).toBe('conflicting sources');
  });
});
