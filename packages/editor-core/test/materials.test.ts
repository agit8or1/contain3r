/** Approved materials: explicit approvals per takeoff item, substitutions recorded, saved in the file. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, validateDesign } from '@contain3r/model/v4';
import { EditorStore, approveMaterial, clearMaterial } from '../src/index.js';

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
