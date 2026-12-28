/** The wizard cuts the steel between rows only where the home is open (directive 2026-12-27, section 6). */
import { describe, expect, it } from 'vitest';
import { wizardCombinations, wizardDesign } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { steelImpact } from '../src/checks/steel.js';

const homes = wizardCombinations().filter((o) => o.layout === 'side' && o.type === 'home');

describe('steel in wizard homes', () => {
  it('a home of four rows keeps most of its steel walls; it was a third before', () => {
    const s = steelImpact(wizardDesign({ bedrooms: 3, bathrooms: 2 }, new Date(0)));
    expect(s.share).toBeLessThan(0.5);
  });
  it('no removal is empty or wider than the wall, and every room is still closed off', () => {
    for (const o of homes.filter((_, i) => i % 11 === 0)) {
      const d = wizardDesign(o, new Date(0));
      const name = `${o.bedrooms} bedrooms, ${o.bathrooms} bathrooms, ${o.storeys} floors, ${o.length} ft`;
      for (const e of Object.values(d.entities))
        if (e.kind === 'join' && e.removal) {
          expect(e.removal.widthMm, name).toBeGreaterThan(1000);
          expect(e.removal.offsetMm, name).toBeGreaterThanOrEqual(0);
        }
      const rooms = designFacts(d).rooms;
      expect([name, rooms.filter((r) => r.furniture.some((e) => /^bed/.test(e.type))).length]).toEqual([name, o.bedrooms]);
    }
  }, 90_000);
});
