/** Quotes, orders and payments, kept estimates, cost by room, and rankings that follow the prices (cost directive, 14, 65, 66 and tests 20 and 21 of 80). */
import { describe, expect, it } from 'vitest';
import { costingSchema, sampleDesign, validateDesign, type Bid, type Costing, type Design, type MoneyEntry } from '@contain3r/model/v4';
import { EditorStore, saveAlternative, setCosting } from '@contain3r/editor-core';
import { planCost } from '../src/costs.js';
import { scopeLines } from '../src/costing/scopes.js';
import { choosingBid, compareBids, costInputsChanged, jobMoney, keepEstimate, paidPrices } from '../src/costing/job.js';
import { roomCosts } from '../src/costing/rooms.js';
import { rankingSection, type PlanToCompare } from '../src/comparison.js';

const d = sampleDesign('two-bedroom', new Date(0))!;
const base = planCost(d);
const line = (x: Design, id: string) => scopeLines(planCost(x)).find((l) => l.id === id)!;
const ALL = { materials: 'in', labor: 'in', equipment: 'in', delivery: 'in', tax: 'in' } as const;
const bid = (id: string, scopes: Bid['scopes'], cents: number, more: Partial<Bid> = {}): Bid => ({ id, from: `Firm ${id}`, scopes, cents, has: ALL, ...more });
const withC = (costing: Costing): Design => ({ ...d, costing });
const entry = (id: string, kind: MoneyEntry['kind'], cents: number, more: Partial<MoneyEntry> = {}): MoneyEntry => ({ id, kind, scope: 'electrical', cents, date: '2027-01-01', ...more });

describe('quotes', () => {
  it('a chosen one takes the place of its parts once, and nothing else moves', () => {
    const two = withC({ bids: [bid('a', ['electrical', 'plumbing'], 3_000_000), bid('b', ['electrical'], 1_000_000)] });
    expect(planCost(two).totalCents).toBe(base.totalCents);
    const on = withC({ ...two.costing, ...choosingBid(two.costing, 'a')! });
    const gone = line(d, 'electrical').cents! + line(d, 'plumbing').cents!;
    expect(planCost(on).totalCents).toBe(base.totalCents - gone + 3_000_000);
    expect(line(on, 'electrical')).toMatchObject({ state: 'included', cents: 3_000_000 });
    expect(line(on, 'plumbing')).toMatchObject({ state: 'within', cents: null });
    // the other one for the same part goes out when it is chosen
    const other = choosingBid(on.costing, 'b')!;
    expect(other.bids!.filter((x) => x.chosen).map((x) => x.id)).toEqual(['b']);
  });
  it('what was said about a part before goes out with it, and two for the same part are not read from a file', () => {
    const c: Costing = { scopes: { electrical: { say: 'sum', cents: 5 }, roofing: { say: 'none' } }, bids: [bid('a', ['electrical'], 100)] };
    expect(choosingBid(c, 'a')!.scopes).toEqual({ roofing: { say: 'none' } });
    const both = [bid('a', ['electrical'], 100, { chosen: true }), bid('b', ['electrical'], 200, { chosen: true })];
    expect(costingSchema.safeParse({ bids: both }).success).toBe(false);
    const r = validateDesign(JSON.parse(JSON.stringify(withC({ bids: both, level: 'economy' }))));
    expect(r.ok && r.design.costing).toMatchObject({ level: 'economy', bids: [{ id: 'a' }] });
  });
  it('names what the lower one leaves out and puts the estimate for it on top', () => {
    const g = compareBids(withC({ bids: [bid('full', ['electrical', 'plumbing'], 4_000_000), bid('low', ['electrical'], 2_000_000), bid('apart', ['roofing'], 9)] }), '2027-01-01');
    expect(g).toHaveLength(2);
    const [low, full] = g.find((x) => x.lines.length === 2)!.lines as [(typeof g)[0]['lines'][0], (typeof g)[0]['lines'][0]];
    expect(low.bid.id).toBe('low');
    expect(low.lowButLess).toBe(true);
    expect(low.missing.map((m) => m.id)).toEqual(['plumbing']);
    expect(low.sameCents).toBe(2_000_000 + line(d, 'plumbing').cents!);
    expect(full).toMatchObject({ missing: [], lowButLess: false, sameCents: 4_000_000 });
  });
  it('what a quote does not state is asked and keeps the total open, and an old one is said to be old', () => {
    const b = bid('a', ['electrical'], 2_000_000, { has: { labor: 'in', tax: 'out' }, without: 'the trench', validTo: '2026-12-31', chosen: true });
    const x = compareBids(withC({ bids: [b] }), '2027-01-01')[0]!.lines[0]!;
    expect(x).toMatchObject({ expired: true, sameCents: null });
    expect(x.ask.join()).toMatch(/sales tax.*materials, equipment, delivery.*the trench/);
    expect(line(withC({ bids: [b] }), 'electrical').gaps).toHaveLength(3);
  });
});

describe('ordered and paid', () => {
  const kept = keepEstimate(base, 'k', 'Original estimate', new Date(0));
  it('a deposit and the bill it is part of are not two costs', () => {
    const j = jobMoney(withC({ kept: [kept], ledger: [entry('1', 'order', 2_000_000), entry('2', 'change', 100_000), entry('3', 'deposit', 500_000), entry('4', 'invoice', 2_100_000), entry('5', 'payment', 1_000_000), entry('6', 'receipt', 30_000)] }));
    const e = j.lines.find((x) => x.id === 'electrical')!;
    expect(e).toMatchObject({ orderedCents: 2_100_000, committedCents: 2_130_000, paidCents: 1_530_000, originalCents: line(d, 'electrical').cents });
    expect(e.forecastCents).toBe(Math.max(2_130_000, line(d, 'electrical').cents!));
    expect(j.toPayCents).toBe(j.forecastCents - j.paidCents);
    expect(j.originalCents).toBe(base.totalCents);
  });
  it('a finished part costs what was billed, and an open part is never one of nothing', () => {
    const j = jobMoney(withC({ ledger: [entry('1', 'invoice', 900_00)], done: { electrical: '2027-01-02' } }));
    expect(j.lines.find((x) => x.id === 'electrical')!.forecastCents).toBe(900_00);
    expect(j.lines.find((x) => x.id === 'septic')!.forecastCents).toBeNull();
    expect(j.open.length).toBeGreaterThan(5);
    expect(j.budgetLeftCents).toBeNull();
  });
  it('a land bill does not use up the budget for the building', () => {
    const ledger = [entry('1', 'receipt', 5_000_000, { scope: 'land' }), entry('2', 'receipt', 1_000)];
    const at = (scope: 'construction' | 'all-in') => jobMoney({ ...withC({ ledger, budget: { scope } }), budget: { totalCents: 10_000_000 } } as Design).budgetLeftCents;
    expect(at('construction')).toBe(10_000_000 - 1_000);
    expect(at('all-in')).toBe(10_000_000 - 5_001_000);
  });
  it('a bill with its quantity becomes a price of the owner only when it is taken over', () => {
    const key = base.rows.find((r) => r.unit === 'ea' && r.key.startsWith('plan.toilet'))!.key;
    const x = withC({ ledger: [entry('1', 'receipt', 90_000, { scope: 'fixtures', from: 'Shop', line: { key, quantity: 3, includes: 'installed' } })] });
    expect(planCost(x).totalCents).toBe(base.totalCents);
    const [p] = paidPrices(x);
    expect(p).toMatchObject({ key, cents: 30_000, supplier: 'Shop', unit: 'ea' });
    expect(planCost(withC({ prices: [p!] })).rows.find((r) => r.key === key)!.rateCents).toBe(30_000);
  });
});

describe('section 80', () => {
  it('20: a price that changes makes a ranking by cost out of date, and ranks anew; a payment does not', () => {
    const s = new EditorStore(d);
    const start = s.doc;
    s.execute(setCosting({ ledger: [entry('1', 'payment', 5)], kept: [keepEstimate(base, 'k', 'a', new Date(0))], bids: [bid('a', ['roofing'], 5)] }));
    expect(costInputsChanged(start, s.doc)).toBe(false);
    s.execute(saveAlternative('kept', d, { id: 'x' }));
    expect(costInputsChanged(start, s.doc)).toBe(false);
    s.execute(setCosting({ level: 'premium' }));
    expect(costInputsChanged(start, s.doc)).toBe(true);
    const plan = (name: string, design: Design): PlanToCompare => ({ name, design, findings: [] });
    const dear = withC({ scopes: { roofing: { say: 'sum', cents: 90_000_000 } } });
    const costPlace = (xs: PlanToCompare[]) => { const t = rankingSection(xs)!.table!; const at = t.columns.findIndex((c) => c.label === 'Cost'); return Object.fromEntries(t.rows.map((r) => [r[1], r[at]])); };
    // without any price for its roof, A would not count as the cheaper one
    expect(costPlace([plan('A', d), plan('B', dear)])).toEqual({ A: '1.0', B: '1.0' });
    const before = costPlace([plan('A', withC({ scopes: { roofing: { say: 'sum', cents: 1_000_000 } } })), plan('B', dear)]);
    const after = costPlace([plan('A', withC({ scopes: { roofing: { say: 'sum', cents: 190_000_000 } } })), plan('B', dear)]);
    expect(Number(before.A)).toBeLessThan(Number(before.B));
    expect(Number(after.A)).toBeGreaterThan(Number(after.B));
  });
  it('21: a kept estimate stays as it was when prices and the design change, also in a file', () => {
    const kept = keepEstimate(base, 'k', 'Original estimate', new Date(0));
    const copy = structuredClone(kept);
    const s = new EditorStore({ ...d, costing: { kept: [kept] } });
    s.execute(setCosting({ level: 'luxury', scopes: { electrical: { say: 'sum', cents: 1 } } }));
    expect(planCost(s.doc).totalCents).not.toBe(base.totalCents);
    const r = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(r.ok && r.design.costing!.kept).toEqual([copy]);
  });
});

describe('cost by room', () => {
  it.each(['two-bedroom', 'pinwheel-eight-c', 'townhouse'])('%s: rooms and the rest come to the total, to the cent', (id) => {
    const x = sampleDesign(id, new Date(0))!;
    const c = planCost(x);
    const r = roomCosts(x, c);
    expect(r.totalCents).toBe(c.totalCents + c.added.reduce((t, a) => t + a.cents, 0));
    expect(r.rooms.every((q) => q.ownCents >= 0 && q.sharedCents > 0)).toBe(true);
    expect(r.rooms.filter((q) => /bath/i.test(q.name)).every((q) => q.ownCents > 0)).toBe(true);
  });
});
