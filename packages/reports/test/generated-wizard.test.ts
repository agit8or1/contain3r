/** Every kind of building and every layout of the design wizard, found through its own lists. */
import { describe, expect, it } from 'vitest';
import { DESIGN_TYPES, WIZARD_LAYOUTS, WIZARD_LENGTHS, WIZARD_LIMITS, normaliseWizardOptions, wizardContainerCounts, wizardDesign, type WizardOptions } from '@contain3r/model/v4';
import { computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { finishHome, findings, withConstruction, type HomeSystems } from '../src/index.js';
import { expectFinished } from './generated-homes.js';
import { designFacts, mostlyHall } from '../src/checks/facts.js';

const make = (o: Partial<WizardOptions>) => wizardDesign(o, new Date(0));
/** what the wizard's form starts with */
const USUAL: HomeSystems = { electrical: true, hvac: true, insulation: 'A', weatherproofing: true, roofing: true };
const fits = (o: Partial<WizardOptions>) => wizardContainerCounts(normaliseWizardOptions(o)).length > 0;

describe('wizard homes are finished homes', () => {
  for (const layout of Object.keys(WIZARD_LAYOUTS) as WizardOptions['layout'][])
    for (const bedrooms of [1, 3]) {
      const o = { layout, bedrooms, bathrooms: bedrooms > 1 ? 2 : 1 };
      it(`${layout}, ${bedrooms} bedrooms`, () => void expectFinished(`${layout}-${bedrooms}`, make(o), USUAL), 60_000);
    }
  for (const type of Object.keys(DESIGN_TYPES) as WizardOptions['type'][]) it(`kind of building: ${type}`, () => void expectFinished(type, make({ type }), USUAL), 60_000);
  // mixed choices, the same ones every time
  let r = 20261227;
  const pick = (n: number) => (r = (r * 16807) % 2147483647) % n;
  const layouts = Object.keys(WIZARD_LAYOUTS) as WizardOptions['layout'][];
  let made = 0;
  for (let k = 0; k < 60 && made < 14; k++) {
    const o: Partial<WizardOptions> = { layout: layouts[pick(layouts.length)]!, bedrooms: 1 + pick(WIZARD_LIMITS.bedrooms[1]), bathrooms: 1 + pick(WIZARD_LIMITS.bathrooms[1]), storeys: 1 + pick(WIZARD_LIMITS.storeys[1]), length: WIZARD_LENGTHS[pick(WIZARD_LENGTHS.length)]!, highCube: pick(4) > 0, study: pick(2) > 0, laundry: pick(2) > 0, porch: pick(2) > 0 };
    if (!fits(o)) continue;
    made++;
    it(`mixed ${k}: ${JSON.stringify(o)}`, () => void expectFinished(`mixed ${k}`, make(o), USUAL), 240_000);
  }
  it('a system the owner leaves out is not put back', () => {
    const h = finishHome(make({ bedrooms: 2 }), { electrical: false, hvac: false });
    expect(Object.values(h.design.entities).filter((e) => e.kind === 'device')).toEqual([]);
  }, 30_000);
  it('spray foam inside makes the rooms smaller, and the home is corrected for that', () => {
    for (const bedrooms of [1, 2, 3]) expectFinished(`foam-${bedrooms}`, make({ bedrooms, bathrooms: Math.min(2, bedrooms) }), { ...USUAL, insulation: 'B' });
  }, 240_000);
  it('the roof covering goes with the roof that was built', () => {
    const system = (o: Partial<WizardOptions>) => withConstruction(make(o), USUAL).roofing?.system;
    expect([system({ roof: 'container' }), system({ roof: 'flat' }), system({ roof: 'pitched' })]).toEqual(['container-upgrade', 'tpo', 'over-roof']);
  });
  it('a foundation is never chosen for the owner; one the owner chose is used', () => {
    const d = make({ bedrooms: 2 });
    const none = finishHome(d, USUAL).design;
    expect(none.foundation).toBeUndefined();
    expect(findings(none, { takeoff: computeTakeoffV2(none) }).some((x) => x.rule === 'structure.foundation.none')).toBe(true);
    const slab = withConstruction(d, { ...USUAL, foundation: 'slab' });
    expect(slab.foundation?.system).toBe('slab');
    expect(slab.foundation?.engineered?.documented).toBe(false);
  }, 30_000);
  it('upper floors are furnished, also three of them', () => {
    for (const o of [{ storeys: 2 }, { storeys: 3, bedrooms: 2 }, { storeys: 3, bedrooms: 6, bathrooms: 3, layout: 'line' as const }]) {
      const h = expectFinished(JSON.stringify(o), make(o), USUAL);
      // every room upstairs has its things; a landing is for getting past and stays free
      const f = designFacts(h.design);
      const bare = f.rooms.filter((r) => r.room.levelId !== h.design.levels[0]!.id && r.areaMm2 > 6e6 && !mostlyHall(r) && !r.furniture.length);
      expect(bare.map((r) => r.name), JSON.stringify(o)).toEqual([]);
    }
  }, 240_000);
  it('a room the owner wants open stays empty, and the check still says so', () => {
    const h = finishHome(make({ openRoom: 3, storeys: 2 }), USUAL);
    // electric or gas for the water heater is the owner's choice, and waits for it
    const left = h.left.filter((x) => x.rule !== 'electrical.no-circuit');
    expect(left.map((x) => x.rule)).toEqual(['rooms.large-and-nearly-empty']);
    const open = designSnapshot(h.design).rooms.find((r) => r.key === left[0]!.rooms[0]!.key);
    expect(open?.furniture).toEqual([]);
  }, 60_000);
});
