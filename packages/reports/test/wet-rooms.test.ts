/** The wizard puts the rooms with water together (directive 2026-12-27, section 8: consolidated wet walls, shorter runs). */
import { describe, expect, it } from 'vitest';
import { wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { plumbingPlan } from '@contain3r/engine';
import { conflicts } from '../src/checks/conflicts.js';
import { designFacts } from '../src/checks/facts.js';

const homes = wizardCombinations().filter((o) => o.type === 'home');
const drain = (d: Design) => (plumbingPlan(d).drain?.longestMm ?? 0) / 1000;
const make = (o: Parameters<typeof wizardDesign>[0]) => wizardDesign(o, new Date(0));

describe('rooms with water in wizard homes', () => {
  it('the longest drain stays short; before they were put together these were 27 to 33 m', () => {
    expect(drain(make({ bedrooms: 6, bathrooms: 5 }))).toBeLessThan(21);
    expect(drain(make({ bedrooms: 7, bathrooms: 4 }))).toBeLessThan(15);
    expect(drain(make({ bedrooms: 8, bathrooms: 5, study: true, laundry: true }))).toBeLessThan(18);
  });
  it('no bedroom loses its window, and no drain comes too near a support', () => {
    for (const o of homes.filter((_, i) => i % 23 === 0)) {
      const d = make(o);
      const name = `${o.bedrooms} bedrooms, ${o.bathrooms} bathrooms, ${o.storeys} floors, ${o.length} ft, ${o.layout}`;
      expect([name, designFacts(d).rooms.filter((r) => r.furniture.some((e) => /^bed/.test(e.type)) && !r.openings.some((x) => x.outside)).map((r) => r.name)]).toEqual([name, []]);
      expect([name, conflicts(d).filter((c) => c.kind === 'Drain and foundation').map((c) => c.text)]).toEqual([name, []]);
    }
  }, 60_000);
  it('in a wing the rooms with water stand next to each other', () => {
    const d = make({ layout: 't', bedrooms: 5, bathrooms: 4, storeys: 2, length: 40 });
    expect(plumbingPlan(d).pipe.reduce((s, x) => s + x.lengthMm, 0) / 1000).toBeLessThan(170); // 179 m before
  });
  it('the same options give the same home', () => {
    for (const o of homes.filter((_, i) => i % 60 === 0)) expect(JSON.stringify(make(o).entities)).toBe(JSON.stringify(make(o).entities));
  });
});
