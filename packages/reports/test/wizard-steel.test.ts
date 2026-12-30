/** The wizard's choice to keep more of the containers' steel, in every layout (directive R1 2026-12-27, phases 12.4 to 12.6). */
import { describe, expect, it } from 'vitest';
import { WIZARD_LAYOUTS, validateDesign, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { finishHome, steelImpact } from '../src/index.js';
import { countChanges, homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const NOW = new Date(0);
const whole = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'join' && !e.removal).length;
describe('keeping more of the steel', () => {
  it.each(Object.keys(WIZARD_LAYOUTS))('%s: less is cut, with the same rooms and nothing new that does not work', (layout) => {
    const d = wizardDesign({ layout, bedrooms: 3, bathrooms: 2 } as Partial<WizardOptions>, NOW);
    const usual = finishHome(d);
    // as the wizard asks for it: the choice counts for the plan and for the openings
    const kept = finishHome(wizardDesign({ layout, bedrooms: 3, bathrooms: 2, steel: 'keep' } as Partial<WizardOptions>, NOW), { electrical: true, hvac: true, steel: 'keep' });
    expect(steelImpact(kept.design).share).toBeLessThan(steelImpact(usual.design).share - 0.05);
    expect(whole(kept.design)).toBeLessThanOrEqual(whole(usual.design));
    expect(kept.left.map((x) => x.rule).sort()).toEqual(usual.left.map((x) => x.rule).sort());
    expect(countChanges(homeCounts(designFacts(usual.design)), homeCounts(designFacts(kept.design)))).toEqual([]);
    expect(kept.corrected.some((t) => /in place of .* of removed wall/.test(t))).toBe(true);
    expect(validateDesign(JSON.parse(JSON.stringify(kept.design))).ok).toBe(true);
    // a square and a pinwheel take about 60 s on a machine that does nothing else, in build 103 as well
  }, 240_000);
});
