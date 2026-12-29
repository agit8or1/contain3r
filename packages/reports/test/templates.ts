/**
 * Every home the program can offer, found through its own lists (directive R2 2026-12-27, section 30): all samples,
 * every layout and every kind of building of the wizard. A new sample, layout or kind is in here by itself; a new
 * maker of designs is stopped by tests/unit/generators.test.ts until it is added.
 */
import { DESIGN_TYPES, SAMPLE_DESIGNS, WIZARD_LAYOUTS, normaliseWizardOptions, sampleDesign, wizardContainerCounts, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import type { HomeSystems } from '../src/index.js';

export interface Template {
  id: string;
  label: string;
  make(): Design;
  systems: HomeSystems;
}
/** what the wizard's form starts with */
const WIZARD: HomeSystems = { electrical: true, hvac: true, insulation: 'A', weatherproofing: true, roofing: true };
const wizard = (id: string, label: string, o: Partial<WizardOptions>): Template[] => (wizardContainerCounts(normaliseWizardOptions(o)).length ? [{ id: `wizard:${id}`, label, make: () => wizardDesign(o, new Date(0)), systems: WIZARD }] : []);

export function templates(): Template[] {
  return [
    ...SAMPLE_DESIGNS.map((s): Template => ({ id: `sample:${s.id}`, label: s.name, make: () => sampleDesign(s.id, new Date(0))!, systems: { electrical: true, hvac: true } })),
    ...(Object.keys(WIZARD_LAYOUTS) as WizardOptions['layout'][]).flatMap((layout) => [1, 2].flatMap((storeys) => wizard(`${layout}-${storeys}`, `Wizard, ${layout}, ${storeys === 1 ? 'one floor' : 'two floors'}`, { layout, storeys, bedrooms: storeys + 1, bathrooms: storeys }))),
    ...(['square', 'u'] as const).flatMap((layout) => ([[16, 'narrowest'], [32, 'widest']] as const).flatMap(([courtyard, size]) => wizard(`${layout}-court-${courtyard}`, `Wizard, ${layout}, two floors, ${size} courtyard`, { layout, storeys: 2, bedrooms: 3, bathrooms: 2, courtyard }))),
    ...(Object.keys(DESIGN_TYPES) as WizardOptions['type'][]).flatMap((type) => wizard(`type-${type}`, `Wizard, ${DESIGN_TYPES[type].label}`, { type })),
  ];
}
