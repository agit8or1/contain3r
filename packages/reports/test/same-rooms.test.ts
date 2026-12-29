/** What finishHome does to a home before anyone sees it never changes how many bedrooms and bathrooms were asked for. */
import { expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { finishHome } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const rooms = (d: Design) => { const c = homeCounts(designFacts(d)); return { bedrooms: c.bedrooms, bathrooms: c.bathrooms }; };
const same = (d: Design) => expect(rooms(finishHome(d, { electrical: true, hvac: true, space: false }).design)).toEqual(rooms(d));

it.each(SAMPLE_DESIGNS.map((s) => s.id))('template %s', (id) => same(sampleDesign(id)!), 120_000);
it.each(wizardCombinations().flatMap((_, i) => (i % 75 === 0 ? [i] : [])))('wizard answers no. %i', (i) => same(wizardDesign(wizardCombinations()[i]!, new Date(0))), 120_000);
