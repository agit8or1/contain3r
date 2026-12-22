/**
 * Design wizard (packages/model/src/v4/wizard.ts): every combination of rooms it offers builds a
 * design checked like the samples (samples.test.ts): valid, furniture clear of walls, stairs, door
 * leaves and other furniture, everything reachable on foot, nothing facing into a wall.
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
import { facingWalls, furnitureClashes, modelSizes, unreachable } from './design-checks.js';

const NOW = new Date('2026-12-21T00:00:00Z');
const label = (o: ReturnType<typeof wizardCombinations>[number]) =>
  `${o.storeys} storey ${o.length}${o.highCube ? 'hc' : 'std'}: ${o.bedrooms} bed, ${o.bathrooms} bath${o.study ? ', study' : ''}${o.laundry ? ', laundry' : ''}${o.containers === null ? '' : `, ${o.containers} containers`}`;

describe('design wizard', () => {
  const sizes = modelSizes();

  describe.each(wizardCombinations().map((o) => [label(o), o] as const))('%s', (_l, o) => {
    const d = wizardDesign(o, NOW);
    const es = Object.values(d.entities);

    it('validates without repairs and has the rooms asked for', () => {
      const r = validateDesign(JSON.parse(JSON.stringify(d)));
      expect(r.issues).toEqual([]);
      expect(r.ok).toBe(true);
      const furn = es.flatMap((e) => (e.kind === 'furniture' ? [e.type] : []));
      const beds = furn.filter((t) => t === 'bedKing' || t === 'bedQueen' || t === 'bedTwin').length;
      expect(beds).toBe(o.bedrooms);
      expect(furn.filter((t) => t === 'toilet').length).toBe(o.bathrooms);
      expect(furn.filter((t) => t === 'bathtub').length).toBe(1);
      expect(furn.includes('desk')).toBe(o.study);
      expect(furn.includes('washer')).toBe(o.laundry);
      for (const t of ['fridge', 'stove', 'sink', 'diningTable4', 'loveseat', 'tvStand'] as const) expect(furn).toContain(t);
      expect(es.filter((e) => e.kind === 'container').length).toBe(o.containers ?? wizardPlan(o).containers);
      expect(es.filter((e) => e.kind === 'outdoor' && e.type === 'deck').length).toBe(2);
      expect(d.levels.length).toBe(o.storeys);
      expect(es.filter((e) => e.kind === 'outdoor' && e.type === 'stairsInterior').length).toBe(o.storeys - 1);
      const spec = `${o.length}${o.highCube ? 'hc' : 'std'}`;
      expect(es.every((e) => e.kind !== 'container' || e.spec === spec)).toBe(true);
      // every floor has containers, and the upper floors hold the bedrooms first
      for (const l of d.levels) expect(es.some((e) => e.kind === 'container' && e.levelId === l.id)).toBe(true);
      if (o.storeys > 1) expect(es.some((e) => e.kind === 'furniture' && e.type.startsWith('bed') && e.levelId !== d.levels[0]!.id)).toBe(true);
    });

    it('furniture stays clear of walls, stairs, open door leaves and other furniture', () => {
      expect(furnitureClashes(d).join('; ')).toBe('');
    });

    it('every container and every furniture item is reachable on foot from the front door', () => {
      expect(unreachable(d).join('; ')).toBe('');
    });

    it('no item stands against a wall facing into it', () => {
      expect(facingWalls(d, sizes).join('; ')).toBe('');
    });
  });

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
