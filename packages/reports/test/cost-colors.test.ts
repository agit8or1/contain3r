/** Rooms in colors by their cost (cost directive, section 68). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, sampleDesign } from '@contain3r/model/v4';
import { COST_BANDS, costColors, designFacts, planCost, roomCosts } from '../src/index.js';
describe('rooms by cost', () => {
  const d = sampleDesign('townhouse', new Date(0))!;
  const f = designFacts(d);
  const costs = roomCosts(d, planCost(d), f);
  const x = costColors(costs, f, (id) => d.levels.findIndex((l) => l.id === id) * 3000);
  it('the dearest floor is the darkest, every room with money in it is there, on its own storey', () => {
    expect(x.parts).toHaveLength(costs.rooms.filter((r) => r.cents > 0).length);
    const by = [...x.parts].sort((a, b) => a.perMm2 - b.perMm2);
    expect([by[0]!.color, by.at(-1)!.color]).toEqual([COST_BANDS[0], COST_BANDS.at(-1)]);
    for (const [i, p] of by.entries()) { if (i) expect(p.band).toBeGreaterThanOrEqual(by[i - 1]!.band); expect(p.boxes[0]!.z0).toBe(d.levels.findIndex((l) => l.id === p.levelId) * 3000 + 20); }
  });
  it('equal rooms have one color; nothing priced, no colors', () => {
    const same = costColors({ ...costs, rooms: costs.rooms.map((r) => ({ ...r, cents: Math.round(r.areaMm2 / 100) })) }, f, () => 0);
    expect(same.bands).toHaveLength(1);
    const e = emptyDesign('x', new Date(0));
    expect(costColors({ rooms: [], restCents: 0, totalCents: 0 }, designFacts(e), () => 0)).toEqual({ bands: [], parts: [] });
  });
});
