/**
 * Every home the program makes goes through the space engine before anyone sees it (space-planning directive
 * 2026-12-28, section 23). The templates, layouts and kinds of building are found through their own lists, so a new
 * one is included by itself; one that goes round the engine fails here.
 */
import { describe, expect, it } from 'vitest';
import { DESIGN_TYPES, SAMPLE_DESIGNS, WIZARD_LAYOUTS, sampleDesign, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { finishHome, finishing, recover } from '../src/index.js';

/** ends the search as soon as it has begun: what it finds is tested elsewhere */
function engineAsked(d: Design): boolean {
  const run = finishing(d);
  let asked = false;
  for (let s = run.next(); !s.done; s = run.next(...((asked ? [true] : []) as []))) asked ||= s.value === 'the floor of your design';
  return asked;
}
const NOW = new Date(0);

describe('every home goes through the space engine', () => {
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('template %s', (id) => expect(engineAsked(sampleDesign(id, NOW)!)).toBe(true), 60_000);
  it.each(Object.keys(WIZARD_LAYOUTS))('wizard layout %s', (layout) => expect(engineAsked(wizardDesign({ layout: layout as WizardOptions['layout'], bedrooms: 2 }, NOW))).toBe(true), 60_000);
  it.each(Object.keys(DESIGN_TYPES))('kind of building %s', (type) => expect(engineAsked(wizardDesign({ type: type as WizardOptions['type'] }, NOW))).toBe(true), 60_000);
  it.each(['three-bedroom', 'roof-terrace', 'two-bedroom'])('%s: a finished home asked again stays as it is', (id) => {
    const d = finishHome(sampleDesign(id, NOW)!).design;
    const r = recover(d);
    expect(r.steps.map((s) => s.label)).toEqual([]);
    expect(r.next).toBe(d);
  }, 120_000);
});
