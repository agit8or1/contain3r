/** What the program cannot correct has a next step that works, and what professionals decide is in one list (directive R1 2026-12-27, phase 2.4 and 2.5). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { FINDING_RULES, canCorrect, engineerQuestions, findings, forProfessionals } from '../src/index.js';

const NOW = new Date(0);
const about = { version: 'v0.0.0', date: '2026-12-28' };
const all = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) });

describe('next steps', () => {
  it('every rule that needs an entry has the place to enter it; only the product of a door that is gone has a button of its own', () => {
    const without = Object.entries(FINDING_RULES).filter(([r, i]) => i.correction === 'information' && !i.action && !canCorrect(r)).map(([r]) => r);
    expect(without).toEqual(['layout.product-orphaned']);
  });
  it('whatever a professional decides leads somewhere, in every sample', () => {
    for (const { id } of SAMPLE_DESIGNS) for (const x of all(sampleDesign(id, NOW)!)) if (x.professional) expect(x.action, `${id}: ${x.rule}`).not.toBeNull();
  });
});
describe('questions for the engineer', () => {
  const d: Design = { ...sampleDesign('courtyard-six', NOW)!, conditions: { windMph: { value: 140, source: 'official', reference: 'County letter' } } };
  const list = all(d);
  const text = engineerQuestions(d, list, about);
  it('has each such finding once, with its marks, and none of the others', () => {
    const mine = forProfessionals(list);
    expect(mine.length).toBeGreaterThan(3);
    for (const x of list) expect(text.split(`Finding ${x.id}\n`).length - 1, x.text).toBe(x.professional ? 1 : 0);
  });
  it('says what is known of the site and from whom, and what is not known', () => {
    expect(text).toContain('Design wind speed: 140 mph (Building department, survey or utility, County letter)');
    expect(text).toContain('Soil: not known');
  });
  it('claims nothing, also with nothing in it', () => {
    expect(text).toContain('Nothing below has been designed, calculated or approved');
    expect(engineerQuestions(d, [], about)).toContain('That is no approval');
  });
});
