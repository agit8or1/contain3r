/** A long bedroom with a desk was counted as a great room: the home had one bedroom fewer than asked for, and nothing said so. */
import { describe, expect, it } from 'vitest';
import { wizardCombinations, wizardDesign, type WizardOptions } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';

const NOW = new Date('2026-12-21T00:00:00Z');
const cases = wizardCombinations().filter((o) => o.type === 'home' && o.bedrooms === 5 && ((o.layout === 'l' && o.length === 45 && o.storeys === 1 && o.containers === 8) || (['square', 'pinwheel'].includes(o.layout) && o.length === 40 && o.storeys === 2 && o.containers === 20)));

describe('the wizard draws the bedrooms asked for, and each counts as one', () => {
  it('has homes to look at', () => expect(cases.length).toBeGreaterThanOrEqual(3));
  it.each(cases.map((o) => [`${o.layout}, ${o.storeys} storey, ${o.containers} containers`, o] as [string, WizardOptions]))('%s', (_, o) => {
    expect(designFacts(wizardDesign(o, NOW)).rooms.filter((r) => r.kind === 'bedroom')).toHaveLength(o.bedrooms);
  });
});
