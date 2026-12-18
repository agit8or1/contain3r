/**
 * Contractor pricing (owner request 2026-12-18): trade contractors' quotes or the owner's
 * estimates beside the materials, each included in the total or left out. Amounts are SYNTHETIC
 * test figures; totals are checked by hand in comments.
 */
import { describe, expect, it } from 'vitest';
import { contractorSummary, emptyDesign, parseDesignFile, serializeDesignV4, validateDesign } from '@contain3r/model/v4';
import { EditorStore, removeContractorPrice, setContractorPrice } from '../src/index.js';

const NOW = new Date('2026-12-18T12:00:00Z');
const base = { includesMaterials: false, include: true } as const;

describe('contractor prices', () => {
  it('add, change and remove are one undo step each; ids are kept', () => {
    const s = new EditorStore(emptyDesign('c'));
    s.execute(setContractorPrice({ ...base, trade: 'electrical', basis: 'quote', contractor: 'Synthetic Electric', amountCents: 1_850_000, date: '2026-12-01', expires: '2027-01-31' }));
    const id = Object.keys(s.doc.contractors!)[0]!;
    s.execute(setContractorPrice({ ...s.doc.contractors![id]!, amountCents: 1_900_000 }));
    expect(s.doc.contractors![id]!.amountCents).toBe(1_900_000);
    s.undo();
    expect(s.doc.contractors![id]!.amountCents).toBe(1_850_000);
    s.execute(removeContractorPrice(id));
    expect(s.doc.contractors).toBeUndefined();
    s.undo();
    expect(s.doc.contractors![id]!.contractor).toBe('Synthetic Electric');
  });
  it('rejects bad input without changing the design', () => {
    const s = new EditorStore(emptyDesign('c'));
    expect(s.execute(setContractorPrice({ ...base, trade: 'electrical', basis: 'quote', amountCents: -5 }))).toMatchObject({ ok: false });
    expect(s.execute(setContractorPrice({ ...base, trade: 'electrical', basis: 'quote', amountCents: 10.5 }))).toMatchObject({ ok: false });
    expect(s.execute(setContractorPrice({ ...base, trade: 'nope' as never, basis: 'quote' }))).toMatchObject({ ok: false });
    expect(s.execute(setContractorPrice({ ...base, trade: 'plumbing', basis: 'quote', date: '2026-12-10', expires: '2026-12-01' }))).toMatchObject({ ok: false, error: expect.stringMatching(/expires before/) });
    expect(s.execute(setContractorPrice({ ...base, id: 'missing', trade: 'plumbing', basis: 'quote' }))).toMatchObject({ ok: false, error: expect.stringMatching(/no such/) });
    expect(s.doc.contractors).toBeUndefined();
  });
  it('saved and opened again; an invalid line is dropped with a warning', () => {
    const s = new EditorStore(emptyDesign('c'));
    s.execute(setContractorPrice({ ...base, trade: 'hvac', basis: 'estimate', amountCents: 900_000, scope: 'Two mini-split heads' }));
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.contractors).toEqual(s.doc.contractors);
    const raw = JSON.parse(serializeDesignV4(s.doc));
    raw.contractors.bad = { id: 'bad', trade: 'hvac', basis: 'guess', include: true, includesMaterials: false };
    const v = validateDesign(raw);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(Object.keys(v.design.contractors!)).toEqual(Object.keys(s.doc.contractors!));
    expect(v.issues.some((w) => w.path === "contractors.bad")).toBe(true);
  });
});

describe('contractor summary', () => {
  const lines = {
    a: { id: 'a', trade: 'electrical', basis: 'quote', amountCents: 1_850_000, expires: '2027-01-31', ...base },
    b: { id: 'b', trade: 'plumbing', basis: 'quote', amountCents: 1_200_000, expires: '2026-12-01', includesMaterials: true, include: true },
    c: { id: 'c', trade: 'hvac', basis: 'estimate', amountCents: 900_000, ...base },
    d: { id: 'd', trade: 'roofing', basis: 'quote', ...base },
    e: { id: 'e', trade: 'painting', basis: 'estimate', amountCents: 400_000, includesMaterials: false, include: false },
  } as const;
  it('included total = $18,500 + $12,000 + $9,000 = $39,500; quotes $30,500, estimates $9,000', () => {
    const r = contractorSummary(lines, NOW);
    expect(r.includedCents).toBe(3_950_000);
    expect(r.quotedCents).toBe(3_050_000);
    expect(r.estimatedCents).toBe(900_000);
    // roofing has no price: the total is incomplete, never counted as $0
    expect(r.includedUnpriced).toBe(1);
    // painting is left out
    expect(r.excluded).toBe(1);
    // the plumbing quote expired on 2026-12-01
    expect(r.expired).toBe(1);
    expect(r.lines.find((l) => l.id === 'b')!.expired).toBe(true);
    // trade order: electrical, plumbing, hvac, roofing, painting
    expect(r.lines.map((l) => l.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('a price that includes materials shows approved products of its trades counted twice', () => {
    const approved = [
      { itemKey: 'fixture.toilet', trade: 'plumbing', extendedCents: 25_000 },
      { itemKey: 'plumbing.supply-line', trade: 'plumbing', extendedCents: 3_000 },
      { itemKey: 'fixture.shower', trade: 'plumbing', extendedCents: null },
      { itemKey: 'paint.interior', trade: 'painting', extendedCents: 50_000 },
    ];
    const r = contractorSummary(lines, NOW, approved);
    const b = r.lines.find((l) => l.id === 'b')!;
    // $250 + $30 = $280; the unpriced shower is not counted
    expect(b.overlapCents).toBe(28_000);
    expect(b.overlapItems).toEqual(['fixture.toilet', 'plumbing.supply-line']);
    expect(r.doubleCounted).toBe(1);
    // the painting line does not include materials
    expect(r.lines.find((l) => l.id === 'e')!.overlapItems).toEqual([]);
  });
  it('no lines: all zero', () => {
    expect(contractorSummary(undefined, NOW)).toMatchObject({ lines: [], includedCents: 0, includedUnpriced: 0 });
  });
});
