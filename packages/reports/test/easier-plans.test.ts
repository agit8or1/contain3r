/** Every plan the wizard offers in place of one without room to turn has that room (cost directive, section 32). */
import { expect, it } from 'vitest';
import { WIZARD_DEFAULTS, easierPlans, wizardDesign, type WizardOptions } from '@contain3r/model/v4';
import { findings, finishHome } from '../src/index.js';

const SYSTEMS = { electrical: true, hvac: true, insulation: 'A' } as const;
const fails = (o: WizardOptions) => findings(finishHome(wizardDesign(o, new Date(0)), SYSTEMS).design).filter((x) => /^accessible\.(turn|bed|shower|toilet|door)/.test(x.rule)).map((x) => x.rule);
it.each([1, 2].flatMap((bedrooms) => [1, 2].map((bathrooms) => ({ bedrooms, bathrooms }))))('$bedrooms bedrooms, $bathrooms bathrooms', (rooms) => {
  const o: WizardOptions = { ...WIZARD_DEFAULTS, ...rooms, access: 'wheelchair' };
  expect(fails(o)).toContain('accessible.bed');
  const offered = easierPlans(o);
  expect(offered.length).toBeGreaterThan(1);
  for (const x of offered) {
    const next = { ...o, ...x.change };
    expect(fails(next), x.label).toEqual([]);
    expect(easierPlans(next)).toEqual([]);
  }
}, 200_000);
it('says nothing where nobody asked', () => {
  expect(easierPlans(WIZARD_DEFAULTS)).toEqual([]);
  expect(easierPlans({ ...WIZARD_DEFAULTS, access: 'wheelchair', layout: 'u' })).toEqual([]);
});
