/** Every part of a project has a state and every amount is in one part (cost directive, sections 13 to 16). */
import { describe, expect, it } from 'vitest';
import { COST_SCOPES, COST_SCOPE_IDS, SAMPLE_DESIGNS, costingSchema, sampleDesign, type Design, type ScopeChoice } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { planCost, unpricedWork } from '../src/costs.js';
import { NO_GAP, costPer, costStages, costTotals, openScopes, scopeLines, scopeOfGap, scopeOfRow, scopeTrust } from '../src/costing/scopes.js';

const full = (id: string) => withHvac(withElectrical(sampleDesign(id, new Date(0))!));
const sum = (xs: readonly number[]) => xs.reduce((t, x) => t + x, 0);
const say = (d: Design, scopes: Partial<Record<keyof typeof COST_SCOPES, ScopeChoice>>) => planCost({ ...d, costing: { ...d.costing, scopes } });
const line = (c: ReturnType<typeof planCost>, id: string) => scopeLines(c).find((x) => x.id === id)!;

describe('every part of a project', () => {
  it('in every sample: each amount is in one part, each gap has a part, and the parts, the totals and the stages come to the same', () => {
    for (const s of SAMPLE_DESIGNS) {
      const c = planCost(full(s.id));
      expect(c.rows.filter((r) => scopeOfRow(r.key) === 'other').map((r) => r.key), s.id).toEqual([]);
      expect(c.excluded.filter((x) => !NO_GAP.test(x.label) && scopeOfGap(x.label) === 'other').map((x) => x.label), s.id).toEqual([]);
      const lines = scopeLines(c);
      expect(sum(lines.map((x) => x.cents ?? 0)), s.id).toBe(c.totalCents);
      expect(lines.filter((x) => x.cents === 0), s.id).toEqual([]);
      const t = costTotals(c);
      expect(t.quotesCents + t.ownCents + t.countedCents + t.provisionalCents + t.ownerSuppliedCents + t.upgradesCents + (t.overheadCents ?? 0) + (t.profitCents ?? 0) + (t.taxCents ?? 0) + (t.reserveCents ?? 0), s.id).toBe(t.constructionCents);
      expect(t.complete, s.id).toBe(false);
      const st = costStages(c);
      expect(st.stages.at(-1)!.upToCents + st.whole.cents, s.id).toBe(c.totalCents);
      expect(sum(scopeTrust(c).map((x) => x.cents)), s.id).toBe(c.totalCents);
    }
  });
  const d = full('two-bedroom');
  const was = planCost(d);
  it('a quote takes the place of what was counted, is no allowance, and has no range', () => {
    const c = say(d, { electrical: { say: 'quote', cents: 2_000_000, note: 'Electrician, 2027-01-01' } });
    const before = line(was, 'electrical').cents!;
    expect(c.totalCents).toBe(was.totalCents - before + 2_000_000);
    expect(c.rows.find((r) => r.key === 'scope.electrical')).toMatchObject({ quoted: true, own: true, lowCents: 2_000_000, highCents: 2_000_000, source: 'quote: Electrician, 2027-01-01' });
    expect(c.rows.some((r) => r.key === 'plan.wiring')).toBe(false);
    expect(costTotals(c).quotesCents).toBe(2_000_000);
    expect(scopeTrust(c).find((x) => x.id === 'electrical')!.word).toBe('quoted');
  });
  it('an allowance for a part without a price adds it, takes it off the list, and stays provisional', () => {
    const c = say(d, { waste: { say: 'sum', cents: 150_000 } });
    expect(c.totalCents).toBe(was.totalCents + 150_000);
    expect(c.excluded.some((x) => x.label === 'Waste disposal')).toBe(false);
    expect(line(c, 'waste')).toMatchObject({ state: 'provisional', cents: 150_000, said: true });
  });
  it('left out, not needed and already there are three things, and none of them is a zero', () => {
    const c = say(d, { appliances: { say: 'owned' }, decks: { say: 'excluded' }, landscaping: { say: 'none' } });
    expect(['appliances', 'decks', 'landscaping'].map((id) => [line(c, id).state, line(c, id).cents])).toEqual([['owned', null], ['excluded', null], ['none', null]]);
    expect(c.rows.some((r) => ['appliances', 'decks'].includes(scopeOfRow(r.key)))).toBe(false);
    expect(c.excluded.map((x) => x.label)).toContain(`${COST_SCOPES.decks}: left out on your word`);
    expect(unpricedWork(c).some((x) => x.label.startsWith(COST_SCOPES.decks))).toBe(false);
  });
  it('land and financing are apart from what the building costs', () => {
    const c = say(d, { land: { say: 'sum', cents: 5_000_000 }, financing: { say: 'quote', cents: 900_000 } });
    expect(c.totalCents).toBe(was.totalCents);
    expect(costTotals(c)).toMatchObject({ landCents: 5_000_000, financingCents: 900_000, constructionCents: was.totalCents, allInCents: was.totalCents + 5_900_000 });
    expect(c.excluded.some((x) => x.label === 'Land' || x.label === 'The cost of a loan')).toBe(false);
  });
  it('is complete only when every part is settled', () => {
    const open = openScopes(scopeLines(was)).map((x) => x.id);
    expect(open).toEqual(expect.arrayContaining(['waterproofing', 'overhead', 'tax', 'impact']));
    const rate = (id: string, category: 'overhead' | 'markup' | 'contingency') => ({ id, category, unit: 'percent' as const, percentBp: 1000, percentOf: 'costs' as const, priceClass: 'allowance' as const, diy: false, include: true });
    const all = Object.fromEntries(open.filter((id) => !['overhead', 'profit', 'reserve'].includes(id)).map((id) => [id, { say: 'quote', cents: 1000 }]));
    const c = planCost({ ...d, rates: { a: rate('a', 'overhead'), b: rate('b', 'markup'), c: rate('c', 'contingency') }, costing: { scopes: all } });
    const t = costTotals(c);
    expect([t.complete, t.open]).toEqual([true, 0]);
    expect(t.overheadCents).toBe(Math.round(c.totalCents / 10));
    expect(t.constructionCents).toBe(c.totalCents + 3 * Math.round(c.totalCents / 10));
  });
  it('what is above the typical price is apart, whoever does the work', () => {
    for (const way of ['contracted', 'mostly'] as const) {
      const at = (level: 'standard' | 'premium') => planCost({ ...d, costing: { way, level } });
      expect(costTotals(at('premium')).upgradesCents).toBe(at('premium').totalCents - at('standard').totalCents);
      expect(costTotals(at('standard')).upgradesCents).toBe(0);
    }
  });
  it('for each square foot, bedroom and container, with what it is divided by', () => {
    const per = costPer(was);
    expect(per.find((x) => x.label === 'bedroom')).toMatchObject({ of: 2, cents: Math.round(was.totalCents / 2) });
    expect(per.find((x) => x.label === 'container')!.of).toBe(Object.values(d.entities).filter((e) => e.kind === 'container').length);
    expect(per.every((x) => Number.isFinite(x.cents) && x.of > 0)).toBe(true);
  });
  it('a file says only what can be meant', () => {
    const ok = (x: unknown) => costingSchema.safeParse({ scopes: x }).success;
    expect(ok({ waste: { say: 'sum', cents: 5 } })).toBe(true);
    for (const bad of [{ waste: { say: 'sum' } }, { waste: { say: 'owned', cents: 5 } }, { waste: { say: 'sum', cents: 0 } }, { nothing: { say: 'owned' } }]) expect(ok(bad)).toBe(false);
  });
  it('has a rule for every part', () => expect(scopeLines(was).map((x) => x.id)).toEqual(COST_SCOPE_IDS));
});
