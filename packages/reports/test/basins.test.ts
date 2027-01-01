/** Basins, sinks and tubs told apart, and a basin offered where a bathroom has none (directive section 5). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, sampleDesign, validateDesign, type Design, type FurnitureEntity, type FurnitureType } from '@contain3r/model/v4';
import { plumbingPlan } from '@contain3r/engine';
import { planCost } from '../src/costs.js';
import { newProblems, corrections } from '../src/checks/correct.js';
import { designFacts, noStanding } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { drawnBefore } from './drawn-before.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const NEW: FurnitureType[] = ['vanityWall', 'bathtubShower', 'sinkLaundry', 'sinkUtility', 'sinkBar'];
const without = (d: Design, t: RegExp) => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'furniture' && t.test(e.type)))) }) as Design;
const swapped = (d: Design, from: string, to: FurnitureType) => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([k, e]) => [k, e.kind === 'furniture' && e.type === from ? { ...e, type: to } : e])) }) as Design;
const basin = (d: Design) => findings(d).filter((x) => x.rule === 'rooms.toilet-without-a-basin');

describe('kinds of sinks and tubs', () => {
  it('are in the library, have water and a drain, and are read from a file', () => {
    const d = sampleDesign('garden-studio')!;
    const one = Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'toilet')!;
    for (const type of NEW) {
      expect(FURNITURE_DEFS[type].widthMm).toBeGreaterThan(300);
      const x = { ...d, entities: { ...d.entities, [one.id]: { ...one, type } } } as Design;
      const v = validateDesign(JSON.parse(JSON.stringify(x)));
      expect(v.ok && (v.design.entities[one.id] as FurnitureEntity).type).toBe(type);
      expect(plumbingPlan(x).fixtures.find((f) => f.id === one.id)).toMatchObject({ cold: true, hot: true });
      // a price with its source, or named as without one: never nothing
      const c = planCost(x);
      const key = { vanityWall: 'plan.vanityWall', bathtubShower: 'plan.tubShower' }[type as string];
      if (key) expect(c.rows.find((q) => q.key === key)!.cents).toBeGreaterThan(0);
      else expect([...c.rows.filter((q) => q.key === 'plan.laundrySink' && q.cents > 0), ...c.excluded.filter((q) => /bar sinks/.test(q.label))]).toHaveLength(1);
    }
  });
  it('only a basin is a basin: no sink of any kind stands in for it', () => {
    const d = sampleDesign('garden-studio')!;
    const type = Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' && e.type.startsWith('vanity') ? [e.type] : []))[0]!;
    expect(basin(d)).toEqual([]);
    expect(basin(swapped(d, type, 'vanityWall'))).toEqual([]);
    for (const t of ['sink', 'sinkLaundry', 'sinkUtility', 'sinkBar'] as const) expect(basin(swapped(d, type, t)), t).toHaveLength(1);
  });
});

describe('a basin where there is none', () => {
  it('the owner’s home: offered, never made without a yes; it fits and brings no new problem', () => {
    const before = findings(r2);
    const x = basin(r2)[0]!;
    const r = corrections(r2, x);
    expect(r.proposals.length, r.reason ?? '').toBeGreaterThan(0);
    for (const p of r.proposals) {
      expect(p.asks).toBe(true);
      const added = Object.values(p.next.entities).filter((e) => !r2.entities[e.id] && e.kind === 'furniture') as FurnitureEntity[];
      expect(added).toHaveLength(1);
      expect(added[0]!.type).toMatch(/^vanity/);
      expect(newProblems(before, p.after)).toEqual([]);
      const f = designFacts(p.next);
      const room = f.rooms.find((q) => q.furniture.some((e) => e.id === added[0]!.id))!;
      expect(room.furniture.some((e) => e.type === 'toilet')).toBe(true);
      expect(noStanding(f, room).map((e) => e.id)).not.toContain(added[0]!.id);
      expect(plumbingPlan(p.next).fixtures.some((q) => q.id === added[0]!.id)).toBe(true);
    }
  });
  it('a bathroom that had one gets one back', () => {
    const d = without(drawnBefore('three-bedroom'), /^vanity/);
    for (const x of basin(d)) expect(corrections(d, x).proposals.length, x.text).toBeGreaterThan(0);
  });
});
