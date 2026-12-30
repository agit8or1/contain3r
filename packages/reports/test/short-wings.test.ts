/** Wings of 20′ containers where their rooms fit (owner request 2026-12-29: "still too much wasted space on designs"). */
import { describe, expect, it } from 'vitest';
import { CONTAINER_SPECS, wizardDesign, wizardPlan, type Design, type WizardOptions } from '@contain3r/model/v4';
import { findings, finishHome, floorShares, spaceReport } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const make = (o: Partial<WizardOptions>) => wizardDesign(o, new Date(0));
const boxes = (d: Design) => Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.spec !== 'custom' ? [CONTAINER_SPECS[e.spec].external.lengthMm] : []));
const bad = (d: Design) => findings(d).filter((x) => (x.severity === 'critical' || x.severity === 'warning') && x.rule !== 'electrical.no-circuit').map((x) => `${x.rule}: ${x.text}`);
const homes = (['l', 't', 'u', 'e'] as const).flatMap((layout) => [
  { layout, storeys: 1, bedrooms: 2, bathrooms: 1 },
  { layout, storeys: 2, bedrooms: 2, bathrooms: 1 },
  { layout, storeys: 2, bedrooms: 3, bathrooms: 2 },
  { layout, storeys: 3, bedrooms: 3, bathrooms: 2 },
]);

describe('shorter wings', () => {
  it.each(homes)('$layout, $storeys floors, $bedrooms bedrooms: the same rooms in as many containers, none of them longer, and nothing wrong', (h) => {
    const [long, short] = [make(h), make({ ...h, shortWings: true })];
    expect(boxes(short)).toHaveLength(boxes(long).length);
    const [a, b] = [long, short].map((d) => homeCounts(designFacts(d)));
    expect(b).toEqual(a);
    const sum = (d: Design) => boxes(d).reduce((n, x) => n + x, 0);
    expect(sum(short)).toBeLessThanOrEqual(sum(long));
    // the plan before building gives the same floor as the home
    expect(wizardPlan({ ...h, shortWings: true }).areaM2).toBeCloseTo((sum(short) * 2438) / 1e6, 0);
    // in area, not as a share: what is left over is a larger part of a smaller home
    const [was, is] = [long, short].map((d) => floorShares(d).at(-1)!);
    expect(is!.unusedMm2).toBeLessThanOrEqual(was!.unusedMm2 + 1e5);
    if (sum(short) < sum(long)) {
      expect(is!.unusedMm2 + is!.hallMm2).toBeLessThan(was!.unusedMm2 + was!.hallMm2);
      expect(spaceReport(short).score.value!).toBeGreaterThan(spaceReport(long).score.value!);
    }
    expect(bad(finishHome(short, { electrical: true, hvac: true, space: false }).design)).toEqual([]);
  }, 120_000);
  it('in most of them at least one wing is shorter', () => {
    expect(homes.filter((h) => boxes(make({ ...h, shortWings: true })).includes(6058)).length).toBeGreaterThan(homes.length / 2);
  });
  it('only where wings end freely, and only when it is chosen', () => {
    for (const layout of ['side', 'line', 'square', 'pinwheel'] as const) expect(make({ layout, shortWings: true }).entities).toEqual(make({ layout }).entities);
    expect(new Set(boxes(make({ layout: 'u', storeys: 2 })))).toEqual(new Set([12192]));
  });
});
