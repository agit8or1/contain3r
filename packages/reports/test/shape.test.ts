/** The shape of the building and the parts of its roof covering (cost directive, sections 34 and 50). */
import { describe, expect, it } from 'vitest';
import { factoryRoofing, sampleDesign } from '@contain3r/model/v4';
import { planCost } from '../src/costs.js';
import { buildingShape, roofAreaSection, roofAreaSteps, shapeCents } from '../src/shape.js';

const FT = 304.8;
const home = (id: string) => sampleDesign(id, new Date(0))!;

describe('the shape', () => {
  it('of the pinwheel: 224 ft outside, 96 ft round the courtyard, 58% more than a square', () => {
    const s = buildingShape(home('pinwheel-eight-c'))!;
    expect(s.outerMm / FT).toBeCloseTo(224, 0);
    expect(s.courtyardMm / FT).toBeCloseTo(96, 0);
    expect(s.squareMm / FT).toBeCloseTo(202.4, 0);
    expect(s.more).toBeCloseTo(0.58, 2);
    expect(s.footprintMm2 / 92903.04).toBeCloseTo(2559.4, -1);
  });
  it('a storey over another has walls and no second roof', () => {
    const s = buildingShape(home('townhouse'))!;
    expect(s.roofMm2).toBeLessThan(s.footprintMm2);
    expect(s.courtyardMm).toBe(0);
  });
  it('what longer walls cost is a part of what the finish of the outside walls costs', () => {
    const d = home('pinwheel-eight-c');
    const c = planCost(d);
    const all = c.rows.filter((r) => r.key.startsWith('plan.out')).reduce((t, r) => t + r.cents, 0);
    const more = shapeCents(buildingShape(d)!, c)!;
    expect(more / all).toBeCloseTo(0.58 / 1.58, 2);
  });
});
describe('the roof covering', () => {
  it('its steps come to the area that is priced', () => {
    const d = home('pinwheel-eight-c');
    const steps = roofAreaSteps(d);
    expect(steps.slice(0, -1).reduce((t, x) => t + x.sf, 0)).toBeCloseTo(steps.at(-1)!.sf, 6);
    expect(steps.at(-1)!.sf).toBeCloseTo(planCost(d).rows.find((r) => r.key === 'plan.roofMetal')!.quantity, 0);
    expect(roofAreaSection(d)!.paragraphs![0]).toContain('19% more');
  });
  it('the original roofs have no covering to explain', () => expect(roofAreaSteps({ ...home('pinwheel-eight-c'), roofing: factoryRoofing() })).toEqual([]));
});
