/** What a thing costs and what another choice changes (cost directive, section 64). */
import { describe, expect, it } from 'vitest';
import { FINISH_LEVELS, sampleDesign, type Design, type FinishLevel } from '@contain3r/model/v4';
import { applyWhatIf, costOf, costShift, planCost, roomCosts, whatIf, whatIfChoices, withAdded, without } from '../src/index.js';

const home = (id = 'pinwheel-eight-c'): Design => structuredClone(sampleDesign(id, new Date(0))!);
const by = (d: Design, f: (e: Design['entities'][string]) => boolean) => Object.values(d.entities).find(f)!;
describe('what a thing costs', () => {
  it('is what the estimate falls by without it, line by line to the cent', () => {
    const d = home();
    const c = planCost(d);
    for (const e of [by(d, (x) => x.kind === 'opening' && x.type.startsWith('window')), by(d, (x) => x.kind === 'furniture' && x.type.startsWith('toilet')), by(d, (x) => x.kind === 'container')]) {
      const x = costOf(d, e.id, c);
      expect(x.cents).toBe(withAdded(c) - withAdded(planCost(without(d, e.id).next)));
      expect(x.cents, e.kind).toBeGreaterThan(0);
      expect(x.rows.reduce((t, r) => t + r.cents, 0)).toBe(x.cents);
    }
  });
  it('takes along what cannot stand without it, and leaves the design as it was', () => {
    const d = home();
    const was = JSON.stringify(d);
    const c = by(d, (x) => x.kind === 'container');
    const { next, gone } = without(d, c.id);
    for (const e of Object.values(next.entities)) {
      if (e.kind === 'opening' && e.hostId) expect(next.entities[e.hostId]).toBeDefined();
      if (e.kind === 'join') expect(next.entities[e.a] && next.entities[e.b]).toBeDefined();
    }
    expect(gone.length).toBeGreaterThan(1);
    expect(JSON.stringify(d)).toBe(was);
    expect(costOf(d, 'nobody').cents).toBe(0);
  });
  it('the lines of a room come to its cost', () => {
    const d = home();
    for (const r of roomCosts(d, planCost(d)).rooms) expect(r.lines.reduce((t, l) => t + l.cents, 0), r.name).toBe(r.cents);
  });
});
describe('what if', () => {
  it('a higher level of finish costs more, the same one nothing, and the total agrees with the difference', () => {
    const d = home();
    const at = Object.keys(FINISH_LEVELS) as FinishLevel[];
    const all = at.map((level) => whatIf(d, { level }));
    for (const r of all) expect(r.thenCents - r.wasCents).toBe(r.cents);
    for (let i = 1; i < all.length; i++) expect(all[i]!.thenCents).toBeGreaterThanOrEqual(all[i - 1]!.thenCents);
    expect(costShift(planCost(d), planCost(d))).toEqual([]);
  });
  it('used containers cost less than new ones, and a price of the owner is not written over', () => {
    const d = home();
    const [a, b] = [whatIf(d, { containers: 'one-trip' }), whatIf(d, { containers: 'cargo-worthy' })];
    expect(b.thenCents).toBeLessThan(a.thenCents);
    const own = applyWhatIf({ ...d, containerSupply: { offers: { 'cargo-worthy': { buy: { '40hc': 1 } } } } } as Design, { containers: 'cargo-worthy' });
    expect(own.containerSupply!.offers!['cargo-worthy']!.buy).toEqual({ '40hc': 1 });
    expect(whatIfChoices({ ...d, costing: { scopes: { containers: { say: 'quote', cents: 5 } } } } as Design).containers).toEqual([]);
  });
  it('the price of electricity changes no price of the home; a bill that is not known stays so', () => {
    const r = whatIf(home('two-bedroom'), { priceKwh: 0.2 });
    expect(r).toMatchObject({ cents: 0, rows: [], billThen: null });
  });
});
