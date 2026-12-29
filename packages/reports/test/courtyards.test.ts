/** The courtyard's width in the wizard, and the outdoor areas measured one by one (directive 2026-12-28, section 12). */
import { describe, expect, it } from 'vitest';
import { normaliseWizardOptions, sampleDesign, wizardContainerCounts, courtyardWidths, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { detectRooms, detectSpaces, envelope } from '@contain3r/geometry';
import { computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { buildPlans, findings, finishHome } from '../src/index.js';

const SF = 92903.04;
const boxes = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'container').length;
const homes = (['square', 'u'] as const).flatMap((layout) => ([20, 40, 45] as const).flatMap((length) => [1, 2, 3].map((storeys) => ({ layout, length, storeys, bedrooms: storeys + 1, bathrooms: storeys }))));

describe('the width of a courtyard', () => {
  it('only in a U and a square, in whole feet, 8 ft narrower to 8 ft wider; without a choice nothing changes', () => {
    const o = (x: Partial<WizardOptions>) => normaliseWizardOptions(x);
    expect(courtyardWidths(o({ layout: 'square' }))).toEqual({ usualFt: 24, leastFt: 16, mostFt: 32, depthFt: 40 });
    expect(courtyardWidths(o({ layout: 'u', length: 45 }))).toMatchObject({ usualFt: 29, leastFt: 21, mostFt: 37 });
    for (const layout of ['side', 'line', 'l', 'pinwheel'] as const) {
      expect(courtyardWidths(o({ layout }))).toBeNull();
      expect(o({ layout, courtyard: 18 }).courtyard).toBeNull();
    }
    expect([5, 18.4, 24, 99, Number.NaN].map((courtyard) => o({ layout: 'square', courtyard }).courtyard)).toEqual([16, 18, null, 32, null]);
    expect(wizardDesign({ layout: 'square', courtyard: 24 }, new Date(0)).entities).toEqual(wizardDesign({ layout: 'square' }, new Date(0)).entities);
  });
  it('the courtyard drawn is as wide as chosen, with the same containers and rooms', () => {
    for (const courtyard of [16, 19, 21, 28, 32]) {
      const base = { layout: 'square', bedrooms: 2, storeys: 1 } as const;
      const d = wizardDesign({ ...base, courtyard }, new Date(0));
      const yards = envelope(d, d.levels[0]!.id).courtyards;
      expect(yards).toHaveLength(1);
      expect(yards[0]!.areaMm2 / SF, `${courtyard}`).toBeCloseTo(courtyard * 40, -1);
      expect(boxes(d)).toBe(boxes(wizardDesign(base, new Date(0))));
      expect(wizardContainerCounts({ ...base, courtyard })).toEqual(wizardContainerCounts(base));
      expect(d.intent!.wizard!['courtyard']).toBe(courtyard);
    }
  });
  it.each(homes)('$layout, $length ft, $storeys floors: nothing is wrong in the narrowest, a middle and the widest', (h) => {
    const c = courtyardWidths(normaliseWizardOptions(h))!;
    for (const courtyard of [c.leastFt, c.leastFt + 3, c.usualFt - 1, c.mostFt]) {
      const d = finishHome(wizardDesign({ ...h, courtyard }, new Date(0)), { electrical: true, hvac: true, space: false }).design;
      expect(findings(d).filter((x) => x.severity === 'critical' || x.severity === 'warning').map((x) => x.text), `${courtyard} ft`).toEqual([]);
    }
  }, 120_000);
});

describe('areas outside, each on its own', () => {
  const table = (d: Design) => {
    const p = buildPlans({ project: { name: d.name, revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['plans', 'containers'] });
    const rows = p.doc.sections.find((s) => s.heading === 'Areas')!.table!.rows;
    return new Map(rows.map((r) => [String(r[0]), r]));
  };
  it('patios, a terrace on a roof and the ground covered', () => {
    const d = wizardDesign({ layout: 'side', storeys: 2, bedrooms: 3, roofTerrace: true, rearKind: 'patio', rearDeck: true, porch: false, containers: null }, new Date(0));
    const t = designSnapshot(d).total;
    expect(t.terraceMm2).toBeGreaterThan(10 * SF);
    expect(t.patioMm2).toBeGreaterThan(10 * SF);
    expect(t.deckMm2).toBeGreaterThan(t.patioMm2 - 1);
    // an upper floor over the lower one covers no more ground
    const ground = envelope(d, d.levels[0]!.id).grossMm2;
    expect(t.groundMm2).toBeCloseTo(ground, -3);
    expect(t.grossMm2).toBeGreaterThan(ground * 1.2);
  });
  it('a courtyard is not covered ground; site coverage only with the size of the lot', () => {
    const d = structuredClone(sampleDesign('courtyard-six')!);
    const t = designSnapshot(d).total;
    expect(t.groundMm2).toBeCloseTo(t.grossMm2, -3);
    expect(table(d).get('Site coverage')!.at(-1)).toBe('Not known');
    d.conditions = { lotSf: { value: 10_000, source: 'own' } };
    expect(table(d).get('Site coverage')!.at(-1)).toBe(`${(t.groundMm2 / SF / 100).toFixed(1)} %`);
  });
});
