/** Every kind of building and every layout of the design wizard, found through its own lists. */
import { describe, expect, it } from 'vitest';
import { DESIGN_TYPES, WIZARD_LAYOUTS, WIZARD_LENGTHS, WIZARD_LIMITS, normaliseWizardOptions, wizardContainerCounts, wizardDesign, type WizardOptions } from '@contain3r/model/v4';
import { finishHome } from '../src/index.js';
import { expectFinished } from './generated-homes.js';

const make = (o: Partial<WizardOptions>) => wizardDesign(o, new Date(0));
const fits = (o: Partial<WizardOptions>) => wizardContainerCounts(normaliseWizardOptions(o)).length > 0;

describe('wizard homes are finished homes', () => {
  for (const layout of Object.keys(WIZARD_LAYOUTS) as WizardOptions['layout'][])
    for (const bedrooms of [1, 3]) {
      const o = { layout, bedrooms, bathrooms: bedrooms > 1 ? 2 : 1 };
      it(`${layout}, ${bedrooms} bedrooms`, () => void expectFinished(`${layout}-${bedrooms}`, make(o)), 60_000);
    }
  for (const type of Object.keys(DESIGN_TYPES) as WizardOptions['type'][]) it(`kind of building: ${type}`, () => void expectFinished(type, make({ type })), 60_000);
  // mixed choices, the same ones every time
  let r = 20261227;
  const pick = (n: number) => (r = (r * 16807) % 2147483647) % n;
  const layouts = Object.keys(WIZARD_LAYOUTS) as WizardOptions['layout'][];
  let made = 0;
  for (let k = 0; k < 60 && made < 14; k++) {
    const o: Partial<WizardOptions> = { layout: layouts[pick(layouts.length)]!, bedrooms: 1 + pick(WIZARD_LIMITS.bedrooms[1]), bathrooms: 1 + pick(WIZARD_LIMITS.bathrooms[1]), storeys: 1 + pick(WIZARD_LIMITS.storeys[1]), length: WIZARD_LENGTHS[pick(WIZARD_LENGTHS.length)]!, highCube: pick(4) > 0, study: pick(2) > 0, laundry: pick(2) > 0, porch: pick(2) > 0 };
    if (!fits(o)) continue;
    made++;
    it(`mixed ${k}: ${JSON.stringify(o)}`, () => void expectFinished(`mixed ${k}`, make(o)), 90_000);
  }
  it('a system the owner leaves out is not put back', () => {
    const h = finishHome(make({ bedrooms: 2 }), { electrical: false, hvac: false });
    expect(Object.values(h.design.entities).filter((e) => e.kind === 'device')).toEqual([]);
  }, 30_000);
});
