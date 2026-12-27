/**
 * Design wizard (packages/model/src/v4/wizard.ts): plans, container counts, names and styles. Every
 * combination of rooms and layouts is built and checked in wizard-part*.test.ts (wizard-suite.ts).
 */
import { describe, expect, it } from 'vitest';
import {
  WIZARD_STYLES,
  validateDesign,
  wizardCombinations,
  wizardContainerCounts,
  wizardDesign,
  wizardPlan,
  type WizardStyle,
} from '@contain3r/model/v4';

const NOW = new Date('2026-12-21T00:00:00Z');
describe('design wizard', () => {
  it('plans the containers and area before building', () => {
    expect(wizardPlan({ bedrooms: 1, bathrooms: 1, study: false, laundry: false })).toMatchObject({ containers: 2, areaM2: 59.4, areaSf: 640 });
    // 3 bedrooms + 2 baths + study + laundry = 7 end rooms → 4 room boxes + the front box
    expect(wizardPlan({ bedrooms: 3, bathrooms: 2, study: true, laundry: true }).containers).toBe(5);
    expect(wizardPlan({ bedrooms: 9, bathrooms: 0 }).rooms.filter((r) => r.includes('edroom')).length).toBe(8);
    // 20′ rows are pairs: 2 rows × 2 boxes; two storeys need 3 rows for the stair
    expect(wizardPlan({ bedrooms: 1, bathrooms: 1, study: false, laundry: false, length: 20 }).containers).toBe(4);
    expect(wizardPlan({ bedrooms: 1, bathrooms: 1, study: false, laundry: false, storeys: 2 })).toMatchObject({ rows: 3, containers: 6 });
  });

  it('uses the number of containers chosen', () => {
    const small = { bedrooms: 1, bathrooms: 1, study: false, laundry: false };
    expect(wizardContainerCounts(small)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    // 3 bedrooms + 2 baths + study + laundry = 7 end rooms: 4 rooms' rows and the front row at least
    expect(wizardContainerCounts({ bedrooms: 3, bathrooms: 2, study: true, laundry: true })[0]).toBe(5);
    expect(wizardContainerCounts({ ...small, length: 20 }).every((n) => n % 2 === 0)).toBe(true);
    // an odd number on two storeys: the upper floor is one row shorter
    expect(wizardPlan({ ...small, storeys: 2, containers: 7 })).toMatchObject({ containers: 7, rowsByFloor: [4, 3] });
    // spare row ends: a sitting room, the rest open
    expect(wizardPlan({ ...small, containers: 4 }).rooms).toEqual(expect.arrayContaining(['Family room', '3 open row ends']));
    // too few or an odd number of 20′ containers: the next number that can be built; too many: the most
    expect(wizardPlan({ bedrooms: 3, bathrooms: 2, study: true, laundry: true, containers: 2 }).containers).toBe(5);
    expect(wizardPlan({ ...small, length: 20, containers: 5 }).containers).toBe(6);
    expect(wizardPlan({ ...small, containers: 99 }).containers).toBe(12);
    // every choice of rooms can be built with some number
    for (const o of wizardCombinations()) expect(wizardContainerCounts(o).length).toBeGreaterThan(0);
  });

  it('arranges the containers in the layout chosen', () => {
    const mix = { bedrooms: 2, bathrooms: 1, study: false, laundry: false, length: 40 as const };
    const boxes = (o: object) => Object.values(wizardDesign({ ...mix, ...o }, NOW).entities).flatMap((e) => (e.kind === 'container' ? [e] : []));
    // from the halls of every wing, the great room and one container of rooms, up to wings two containers long
    expect(wizardContainerCounts({ ...mix, layout: 'l' })).toEqual([4, 5, 6, 7, 8]);
    expect(wizardContainerCounts({ ...mix, layout: 'square' })).toEqual([6, 7, 8, 9, 10]);
    expect(wizardContainerCounts({ ...mix, layout: 'pinwheel' })).toEqual([6, 7, 8, 9, 10]);
    expect(new Set(boxes({ layout: 'line' }).map((c) => c.rot))).toEqual(new Set([0]));
    expect(new Set(boxes({ layout: 'pinwheel' }).map((c) => c.rot))).toEqual(new Set([0, 90, 180, 270]));
    // rooms that do not fit a shape: no numbers, no containers, and no design
    const many = { ...mix, layout: 'l' as const, bedrooms: 8, bathrooms: 5 };
    expect(wizardContainerCounts(many)).toEqual([]);
    expect(wizardPlan(many).containers).toBe(0);
    expect(() => wizardDesign(many, NOW)).toThrow('do not fit');
  });

  it('clamps counts, names the project, and applies each style', () => {
    expect(wizardDesign({ bedrooms: 0, bathrooms: 7 }, NOW).name).toBe('One-bedroom home (wizard)');
    expect(wizardDesign({ name: '  Lake house ' }, NOW).name).toBe('Lake house');
    for (const s of Object.keys(WIZARD_STYLES) as WizardStyle[]) {
      const d = wizardDesign({ style: s, porch: false, rearDeck: false }, NOW);
      expect(validateDesign(JSON.parse(JSON.stringify(d))).ok).toBe(true);
      const c = Object.values(d.entities).find((e) => e.kind === 'container');
      expect(c && c.kind === 'container' && c.finishes).toEqual(WIZARD_STYLES[s].finishes);
      expect(Object.values(d.entities).some((e) => e.kind === 'outdoor')).toBe(false);
    }
  });
});
