/** Kinds of container compared by what the owner was offered (directive of 2026-12-31, section 41). */
import { describe, expect, it } from 'vitest';
import { PREP_ITEM_IDS, parseDesignFile, sampleDesign, serializeDesignV4, supplyAdvice, supplyRoom, supplyRoomText, supplyTotals, type ContainerEntity, type Design, type SupplyOffer } from '@contain3r/model/v4';
import { containerSupplySection, planCost } from '@contain3r/reports';
import { costByWork } from '../../reports/src/costs.js';
import { EditorStore, chooseSupply, setSupplyOffer } from '../src/index.js';

const boxes = (d: Design) => Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
const specs = (d: Design) => boxes(d).map((c) => c.spec);
const offer = (d: Design, buy: number, prep: number, transport = 100_000): SupplyOffer => ({ buy: Object.fromEntries(specs(d).map((x) => [x, buy])), transportCents: transport, prep: Object.fromEntries(PREP_ITEM_IDS.map((k) => [k, prep])) });
const store = () => new EditorStore(sampleDesign('two-bedroom')!);
const ok = { ok: true };

describe('kinds of container', () => {
  it('change nothing until one is chosen, and no price is made up', () => {
    const s = store();
    const before = planCost(s.doc);
    expect(containerSupplySection(s.doc)).toBeNull();
    expect(s.execute(setSupplyOffer('used', { buy: { '40hc': 250_000 } }))).toMatchObject(ok);
    expect(planCost(s.doc)).toEqual(before);
    const [t] = supplyTotals(s.doc.containerSupply, specs(s.doc));
    expect(t!.unknown).toEqual(expect.arrayContaining(['transport', 'cleaning', 'coating']));
    expect(s.execute(chooseSupply('refurbished')).ok).toBe(false);
  });
  it('the estimate counts with the kind chosen, to the cent', () => {
    const s = store();
    const n = boxes(s.doc).length;
    const before = planCost(s.doc);
    const old = before.rows.filter((r) => /^container\.|^plan\.delivery$/.test(r.key)).reduce((t, r) => t + r.cents, 0);
    s.execute(setSupplyOffer('used', offer(s.doc, 250_000, 10_000)));
    expect(s.execute(chooseSupply('used'))).toMatchObject(ok);
    const after = planCost(s.doc);
    expect(after.totalCents - before.totalCents).toBe(n * (250_000 + 100_000 + PREP_ITEM_IDS.length * 10_000) - old);
    expect(after.rows.filter((r) => r.key === 'plan.delivery')).toHaveLength(1);
    expect(after.excluded.some((x) => /rust repair|containers ready|kind of container/i.test(x.label))).toBe(false);
    expect(costByWork(after).find((w) => w.label === 'Making the containers ready')!.cents).toBe(n * PREP_ITEM_IDS.length * 10_000);
    expect(costByWork(after).some((w) => w.label === 'Other')).toBe(false);
    s.execute(chooseSupply(null));
    expect(planCost(s.doc)).toEqual(before);
  });
  it('what is not entered is named and never counted as nothing; 0 is an answer', () => {
    const s = store();
    s.execute(setSupplyOffer('used', { prep: { cleaning: 0, repairs: 50_000 } }));
    s.execute(chooseSupply('used'));
    const c = planCost(s.doc);
    expect(c.excluded.find((x) => x.label === 'Price of the kind of container chosen')!.what).toContain('one-trip');
    const work = c.excluded.find((x) => x.label === 'Making the containers ready')!.what;
    expect(work).toContain('coating');
    expect(work).not.toMatch(/: cleaning|, cleaning|rust/);
    expect(c.rows.some((r) => r.key === 'prep.cleaning')).toBe(false);
  });
  it('a size without an average gets the price entered, and is no longer without a rate', () => {
    const s = store();
    const d: Design = structuredClone(s.doc);
    for (const c of boxes(d)) (c as { spec: string }).spec = '45hc';
    const t = new EditorStore(d);
    expect(planCost(t.doc).excluded.some((x) => x.label === 'Containers without a rate')).toBe(true);
    t.execute(setSupplyOffer('used', offer(t.doc, 300_000, 0)));
    t.execute(chooseSupply('used'));
    const c = planCost(t.doc);
    expect(c.excluded.some((x) => x.label === 'Containers without a rate')).toBe(false);
    expect(c.rows.find((r) => r.key === 'container.45hc')!.cents).toBe(boxes(t.doc).length * 300_000);
  });
  it('so does a container of your own size', () => {
    const d: Design = structuredClone(store().doc);
    Object.assign(boxes(d)[0]!, { spec: 'custom', custom: { lengthMm: 9000, widthMm: 2438, heightMm: 2896 } });
    const t = new EditorStore(d);
    t.execute(setSupplyOffer('specialty', offer(t.doc, 700_000, 0)));
    t.execute(chooseSupply('specialty'));
    const c = planCost(t.doc);
    expect(c.rows.filter((r) => r.key.startsWith('container.')).reduce((n, r) => n + r.cents, 0)).toBe(boxes(t.doc).length * 700_000);
    expect(c.excluded.some((x) => x.label === 'Containers without a rate')).toBe(false);
  });
  it('only kinds with every figure are ranked', () => {
    const s = store();
    s.execute(setSupplyOffer('used', offer(s.doc, 250_000, 10_000)));
    s.execute(setSupplyOffer('refurbished', { buy: { '40hc': 1 } }));
    const say = () => supplyAdvice(supplyTotals(s.doc.containerSupply, specs(s.doc)));
    expect(say()).toMatch(/Two kinds with every figure are needed.*refurbished/);
    s.execute(setSupplyOffer('one-trip', offer(s.doc, 500_000, 0)));
    expect(say()).toMatch(/^Used \(condition not said\) costs least.*less than one-trip.*Not compared.*refurbished.*nothing about how sound/);
    const text = JSON.stringify(containerSupplySection(s.doc));
    expect(text).toContain('Refurbished: the sum is only what is known so far');
  });
  it('how much repair a used container can take before a new one costs no more', () => {
    const s = store();
    const room = () => supplyRoom(supplyTotals(s.doc.containerSupply, specs(s.doc)), boxes(s.doc).length);
    s.execute(setSupplyOffer('cargo-worthy', { buy: { ...offer(s.doc, 260_000, 0).buy }, transportCents: 50_000, prep: { cleaning: 20_000 } }));
    expect(room()).toBeNull();
    const fresh = { ...offer(s.doc, 475_000, 0), transportCents: 50_000 };
    s.execute(setSupplyOffer('one-trip', fresh));
    expect(room()!.kinds).toMatchObject([{ kind: 'cargo-worthy', roomCents: 215_000, spentCents: 20_000 }]);
    expect(room()!.kinds[0]!.open).toContain('coating');
    expect(supplyRoomText(supplyTotals(s.doc.containerSupply, specs(s.doc)), boxes(s.doc).length)[0]).toMatch(/up to \$2,150 before one-trip would have cost no more\. Entered so far: \$200; not known:/);
    // a price without its transport says nothing yet
    s.execute(setSupplyOffer('cargo-worthy', { buy: { ...offer(s.doc, 260_000, 0).buy } }));
    expect(room()).toBeNull();
  });
  it('is kept in the file and undone; a figure that cannot be read stays unknown and is named', () => {
    const s = store();
    s.execute(setSupplyOffer('used', { ...offer(s.doc, 250_000, 10_000), from: 'Dealer, 2027-01-01' }));
    s.execute(chooseSupply('used'));
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.containerSupply).toEqual(s.doc.containerSupply);
    const file = JSON.parse(serializeDesignV4(s.doc));
    (file.design ?? file).containerSupply = { offers: { used: { transportCents: -5, prep: { cleaning: 'free', coating: 100 } }, gold: {} }, chosen: 'new' };
    const r = parseDesignFile(JSON.stringify(file));
    expect(r.ok && r.design.containerSupply).toEqual({ offers: { used: { prep: { coating: 100 } } } });
    for (const k of ['used.transportCents', 'used.prep.cleaning', 'gold', 'chosen']) expect(JSON.stringify(r)).toContain(`containerSupply.${k}`);
    expect(s.execute(setSupplyOffer('used', { transportCents: -1 })).ok).toBe(false);
    s.execute(setSupplyOffer('used', null));
    expect(s.doc.containerSupply).toBeUndefined();
    s.undo();
    expect(s.doc.containerSupply?.chosen).toBe('used');
  });
});
