/** The roofs side by side (directive of 2027-01-01, section 17): priced on copies, the design untouched. */
import { describe, expect, it } from 'vitest';
import { EditorStore, chooseRoof } from '@contain3r/editor-core';
import { SAMPLE_DESIGNS, emptyDesign, factoryRoofing, sampleDesign, validateDesign } from '@contain3r/model/v4';
import { ROOF_KIND_IDS, planCost, roofOptions, withRoofKind } from '../src/index.js';

describe('comparing roofs', () => {
  const d = sampleDesign('pinwheel-eight', new Date(0))!;
  it('changes nothing, charges nothing for the original roofs, and names what has no price', () => {
    const was = JSON.stringify(d);
    const all = roofOptions(d)!;
    expect(JSON.stringify(d)).toBe(was);
    expect(all.options.map((o) => o.id)).toEqual(ROOF_KIND_IDS);
    const by = new Map(all.options.map((o) => [o.id, o]));
    expect(by.get('factory')!.more).toEqual({ cents: 0, lowCents: 0, highCents: 0 });
    for (const o of all.options) {
      if (!o.more || o.id === 'factory') continue;
      expect(o.more.cents, o.id).toBeGreaterThan(0);
      expect(o.more.lowCents).toBeLessThanOrEqual(o.more.cents);
      expect(o.more.highCents).toBeGreaterThanOrEqual(o.more.cents);
    }
    expect(by.get('over-gable')!.open).toEqual(['Frame of the separate roof']);
    expect(by.get('factory')!.open).toEqual(['repair of the original roofs', 'covers over the joints between them']);
    const own = roofOptions({ ...d, allowances: { ...d.allowances, 'plan.sumOutside': { ...Object.values(d.allowances)[0], rateCents: 900000 } } } as never)!;
    expect([own.ownSum, all.ownSum]).toEqual([true, false]);
    if (process.env.SHOW) for (const o of all.options) console.log('R', o.id, o.more && [o.more.cents, o.more.lowCents, o.more.highCents].map((c) => Math.round(c / 100)).join(' '), '|', o.open.join(', '), '|', o.height);
  });
  it('choosing one gives the cost that was said, in one step to undo, and keeps what was seen on the original roofs', () => {
    const s = new EditorStore({ ...d, roofing: { ...factoryRoofing(), surveys: { nb: { water: 'minY', source: 'owner' } } } });
    const base = planCost(s.doc).totalCents;
    for (const id of ROOF_KIND_IDS) {
      const said = roofOptions(s.doc)!.options.find((o) => o.id === id)!;
      s.execute(chooseRoof(withRoofKind(s.doc, id)));
      expect(planCost(s.doc).totalCents - base, id).toBe(said.more?.cents ?? 0);
      expect(roofOptions(s.doc)!.options.filter((o) => o.chosen).map((o) => o.id)).toEqual([id]);
      expect(s.doc.roofing!.surveys).toEqual({ nb: { water: 'minY', source: 'owner' } });
      expect(validateDesign(JSON.parse(JSON.stringify(s.doc))).ok).toBe(true);
      s.undo();
      expect(s.doc.roofing!.system).toBe('factory');
    }
  });
  it('without a slope only the rise for each 1 in 12 is said; no container, no comparison', () => {
    const o = roofOptions(d)!.options.find((x) => x.id === 'over-shed')!;
    expect(o.height).toMatch(/for each 1 in 12 of slope: no slope is entered/);
    expect(roofOptions(emptyDesign())).toBeNull();
    for (const s of SAMPLE_DESIGNS.filter((_, i) => i % 9 === 0)) expect(roofOptions(s.build())!.options, s.id).toHaveLength(ROOF_KIND_IDS.length);
  }, 60000);
});
