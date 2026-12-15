/** Approved materials: explicit approvals per takeoff item, substitutions recorded, saved in the file. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, validateDesign } from '@contain3r/model/v4';
import { EditorStore, approveMaterial, clearFrozenEstimate, clearMaterial, setFrozenEstimate, setMaterialRequirement } from '../src/index.js';

const AT = new Date('2026-12-15T12:00:00Z');
// SYNTHETIC catalog ids
const board = {
  productId: 'syn-gb',
  offerId: 'syn-oa',
  productName: 'Synthetic 1/2 in board',
  manufacturer: 'Synthetic Gypsum',
  supplierName: 'Synthetic Supply A',
};

describe('approved materials', () => {
  it('approve, change supplier, substitute, clear — each one undo step', () => {
    const s = new EditorStore(emptyDesign());
    expect(s.execute(approveMaterial('drywall.gypsum-board', board, { at: AT })).ok).toBe(true);
    expect(s.doc.materials!['drywall.gypsum-board']).toEqual({
      ...board,
      itemKey: 'drywall.gypsum-board',
      approvedAt: AT.toISOString(),
    });
    expect(s.execute(approveMaterial('drywall.gypsum-board', board)).ok).toBe(false); // already approved
    // same product from another supplier: not a substitution
    expect(
      s.execute(
        approveMaterial('drywall.gypsum-board', { ...board, offerId: 'syn-ob', supplierName: 'Synthetic Supply B' }),
      ).ok,
    ).toBe(true);
    expect(s.doc.materials!['drywall.gypsum-board']!.substitutionOf).toBeUndefined();
    // another product: an approved substitution that records what it replaced
    expect(
      s.execute(
        approveMaterial('drywall.gypsum-board', {
          ...board,
          productId: 'syn-gb2',
          offerId: 'syn-oc',
          productName: 'Synthetic 5/8 in board',
        }),
      ).ok,
    ).toBe(true);
    expect(s.doc.materials!['drywall.gypsum-board']).toMatchObject({ productId: 'syn-gb2', substitutionOf: 'syn-gb' });
    s.undo();
    expect(s.doc.materials!['drywall.gypsum-board']).toMatchObject({ productId: 'syn-gb', offerId: 'syn-ob' });
    expect(s.execute(clearMaterial('drywall.gypsum-board')).ok).toBe(true);
    expect(s.doc.materials).toBeUndefined();
    expect(s.execute(clearMaterial('drywall.gypsum-board')).ok).toBe(false);
    s.undo();
    expect(s.doc.materials!['drywall.gypsum-board']!.offerId).toBe('syn-ob');
  });

  it('refuses bad keys and incomplete records', () => {
    const s = new EditorStore(emptyDesign());
    expect(s.execute(approveMaterial('Bad Key!', board)).ok).toBe(false);
    expect(s.execute(approveMaterial('paint.interior', { ...board, offerId: '' })).ok).toBe(false);
    expect(s.doc.materials).toBeUndefined();
  });

  it('round-trips through the file; invalid approvals are dropped with a warning', () => {
    const s = new EditorStore(emptyDesign());
    s.execute(approveMaterial('container.40hc', board, { at: AT }));
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.materials).toEqual(s.doc.materials);
    const raw = JSON.parse(serializeDesignV4(s.doc));
    raw.materials.bad = { itemKey: 'bad' };
    raw.materials['paint.interior'] = { ...raw.materials['container.40hc'], itemKey: 'other.key' };
    const v = validateDesign(raw);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(Object.keys(v.design.materials!)).toEqual(['container.40hc']);
    expect(v.issues.map((i) => i.path)).toEqual(expect.arrayContaining(['materials.bad', 'materials.paint.interior']));
  });
});

describe('frozen estimate', () => {
  const est = {
    frozenAt: AT.toISOString(),
    zip: '32246',
    totalCents: 26_000,
    lines: {
      'drywall.gypsum-board': { itemKey: 'drywall.gypsum-board', label: 'Gypsum board', productId: 'syn-gb', offerId: 'syn-oa', productName: 'Synthetic board', quantity: 632, unit: 'sf', packs: 20, sellUnit: 'ea', packPriceCents: 1_300, extendedCents: 26_000, priceSource: 'user', observationId: 'obs1', observedAt: '2026-12-14T10:00:00Z' },
    },
  };
  it('freeze, replace, undo, clear; round-trips through the file', () => {
    const s = new EditorStore(emptyDesign());
    expect(s.execute(clearFrozenEstimate()).ok).toBe(false);
    expect(s.execute(setFrozenEstimate(est)).ok).toBe(true);
    expect(s.execute(setFrozenEstimate({ ...est, totalCents: 1 })).ok).toBe(true);
    s.undo();
    expect(s.doc.frozenEstimate!.totalCents).toBe(26_000);
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.frozenEstimate).toEqual(est);
    expect(s.execute(clearFrozenEstimate()).ok).toBe(true);
    expect(s.doc.frozenEstimate).toBeUndefined();
  });
  it('an invalid frozen estimate is removed whole, with a warning', () => {
    const s = new EditorStore(emptyDesign());
    s.execute(setFrozenEstimate(est));
    const raw = JSON.parse(serializeDesignV4(s.doc));
    raw.frozenEstimate.lines['drywall.gypsum-board'].extendedCents = -5;
    const v = validateDesign(raw);
    expect(v.ok && v.design.frozenEstimate).toBeUndefined();
    expect(v.ok && v.issues.some((i) => i.path === 'frozenEstimate')).toBe(true);
    raw.frozenEstimate.lines['drywall.gypsum-board'].extendedCents = 26_000;
    raw.frozenEstimate.lines['paint.interior'] = raw.frozenEstimate.lines['drywall.gypsum-board'];
    const w = validateDesign(raw);
    expect(w.ok && w.design.frozenEstimate).toBeUndefined();
  });
});

describe('product requirements per item', () => {
  const req = { ranges: [{ key: 'thickness', min: 0.625, unit: 'in' }], equals: [], certifications: [{ scheme: 'ul-listing' }], minLevel: 'user' as const, why: 'Type X at the unit separation' };
  it('set, refuse empty or inverted ranges, remove; round-trips; invalid ones dropped with a warning', () => {
    const s = new EditorStore(emptyDesign());
    expect(s.execute(setMaterialRequirement('drywall.gypsum-board', { ranges: [], equals: [], certifications: [] })).ok).toBe(false);
    expect(s.execute(setMaterialRequirement('drywall.gypsum-board', { ...req, ranges: [{ key: 'thickness', unit: 'in' }] })).ok).toBe(false);
    expect(s.execute(setMaterialRequirement('drywall.gypsum-board', { ...req, ranges: [{ key: 'thickness', min: 2, max: 1 }] })).ok).toBe(false);
    expect(s.execute(setMaterialRequirement('Bad Key', req)).ok).toBe(false);
    expect(s.execute(setMaterialRequirement('drywall.gypsum-board', req)).ok).toBe(true);
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.materialRequirements).toEqual({ 'drywall.gypsum-board': req });
    const raw = JSON.parse(serializeDesignV4(s.doc));
    raw.materialRequirements['paint.interior'] = { ranges: 'nope' };
    const v = validateDesign(raw);
    expect(v.ok && Object.keys(v.design.materialRequirements!)).toEqual(['drywall.gypsum-board']);
    expect(v.ok && v.issues.some((i) => i.path === 'materialRequirements.paint.interior')).toBe(true);
    expect(s.execute(setMaterialRequirement('drywall.gypsum-board', null)).ok).toBe(true);
    expect(s.doc.materialRequirements).toBeUndefined();
    expect(s.execute(setMaterialRequirement('drywall.gypsum-board', null)).ok).toBe(false);
    s.undo();
    expect(s.doc.materialRequirements!['drywall.gypsum-board']!.why).toBe('Type X at the unit separation');
  });
});
