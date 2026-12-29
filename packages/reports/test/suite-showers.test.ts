/** A main suite and larger showers (owner request 2026-12-29). */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, normaliseWizardOptions, sampleDesign, validateDesign, wizardDesign, wizardPlan, type Design, type WizardOptions } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { finishHome } from '../src/checks/generate.js';
import { SHOWERS, largestShowers, sizingShowers } from '../src/checks/shower-size.js';
import { ensuites, primaryBedroom } from '../src/space/targets.js';

const NOW = new Date(0);
const run = <T,>(g: Generator<string, T>): T => {
  for (;;) {
    const s = g.next();
    if (s.done) return s.value;
  }
};
const hard = (d: Design) => findings(d).filter((x) => ['critical', 'warning', 'missing'].includes(x.severity)).map((x) => `${x.rule}: ${x.text}`);
const size = (d: Design, id: string) => {
  const e = d.entities[id]!;
  return e.kind === 'furniture' ? FURNITURE_DEFS[e.type].widthMm * FURNITURE_DEFS[e.type].depthMm : 0;
};

describe('the main suite', () => {
  const homes: [string, Partial<WizardOptions>][] = [
    ['one floor', { suite: true, bedrooms: 3, bathrooms: 2 }],
    ['one floor, 45 ft', { suite: true, bedrooms: 3, bathrooms: 2, length: 45 }],
    ['pairs of 20 ft', { suite: true, bedrooms: 2, bathrooms: 2, length: 20 }],
    ['two floors', { suite: true, bedrooms: 3, bathrooms: 2, storeys: 2 }],
  ];
  it.each(homes)('%s: a wide bedroom with a bathroom only it leads to, and one for everyone', (_n, o) => {
    const d = wizardDesign(o, NOW);
    expect(validateDesign(JSON.parse(JSON.stringify(d))).issues).toEqual([]);
    const f = designFacts(d);
    const main = primaryBedroom(f)!;
    expect(main.furniture.some((e) => e.type === 'bedKing')).toBe(true);
    // two containers wide: more than any room in one container beside the hall
    expect(main.areaMm2).toBeGreaterThan(14e6);
    const own = ensuites(f, main);
    expect(own).toHaveLength(1);
    expect(own[0]!.furniture.map((e) => e.type).sort()).toEqual(['showerLarge', 'toilet', 'vanityDouble']);
    const baths = f.rooms.filter((r) => r.kind === 'bathroom');
    expect(baths).toHaveLength(o.bathrooms!);
    expect(f.rooms.filter((r) => r.kind === 'bedroom')).toHaveLength(o.bedrooms!);
  });
  it('finished, it has nothing to correct', () => {
    // nor has it more than a home without a suite: there the energy of the water heater is open too
    const plain = finishHome(wizardDesign({ bedrooms: 3, bathrooms: 2 }, NOW)).left.map((x) => x.rule);
    expect(finishHome(wizardDesign({ suite: true, bedrooms: 3, bathrooms: 2 }, NOW)).left.map((x) => x.rule)).toEqual(plain);
  });
  it.each(['kitchen-theater-six', 'kitchen-theater-seven', 'spa-retreat', 'entertainer-two-storey'])('%s: finished, the suite still has its large shower and two basins', (id) => {
    const f = designFacts(finishHome(sampleDesign(id, NOW)!).design);
    const own = ensuites(f, primaryBedroom(f)!);
    expect(own).toHaveLength(1);
    expect(own[0]!.furniture.map((e) => e.type).sort()).toEqual(['showerLarge', 'toilet', 'vanityDouble']);
  });
  it('needs a second bathroom, and containers side by side', () => {
    expect(normaliseWizardOptions({ suite: true, bathrooms: 1 }).bathrooms).toBe(2);
    expect(normaliseWizardOptions({ suite: true, layout: 'l' }).suite).toBe(false);
    expect(normaliseWizardOptions({ suite: true, type: 'tiny' }).suite).toBe(false);
    expect(wizardPlan({ suite: true }).rooms.join()).toContain('Main suite');
  });
  it('the chef’s kitchen samples have one, and more bedrooms', () => {
    for (const [id, beds, boxes] of [['kitchen-theater-six', 3, 6], ['kitchen-theater-seven', 4, 7]] as const) {
      const d = sampleDesign(id, NOW)!;
      const f = designFacts(d);
      expect(f.rooms.filter((r) => r.kind === 'bedroom'), id).toHaveLength(beds);
      expect(ensuites(f, primaryBedroom(f)!), id).toHaveLength(1);
      expect(Object.values(d.entities).filter((e) => e.kind === 'container')).toHaveLength(boxes);
      expect(Object.values(d.entities).some((e) => e.kind === 'furniture' && e.type === 'theaterScreen')).toBe(true);
    }
  });
});

describe('the samples redone with a main suite', () => {
  it('spa retreat: the tub and the sauna are still there, with three bedrooms', () => {
    const d = sampleDesign('spa-retreat', NOW)!;
    const f = designFacts(d);
    expect(f.rooms.filter((r) => r.kind === 'bedroom')).toHaveLength(3);
    expect(f.rooms.filter((r) => r.kind === 'bathroom')).toHaveLength(3);
    expect(ensuites(f, primaryBedroom(f)!)).toHaveLength(1);
    const types = Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' ? [e.type] : []));
    expect(types).toEqual(expect.arrayContaining(['showerLarge', 'tubFreestanding', 'sauna']));
    expect(Object.values(d.entities).filter((e) => e.kind === 'container')).toHaveLength(6);
  });
  it('entertainer’s home: the suite and the other bedrooms are upstairs, the theater below', () => {
    const d = sampleDesign('entertainer-two-storey', NOW)!;
    const f = designFacts(d);
    const up = d.levels[1]!.id;
    const beds = f.rooms.filter((r) => r.kind === 'bedroom');
    expect(beds.map((r) => r.room.levelId)).toEqual([up, up, up, up]);
    const own = ensuites(f, primaryBedroom(f)!);
    expect(own).toHaveLength(1);
    expect(own[0]!.furniture.some((e) => e.type === 'showerLarge')).toBe(true);
    // the other bedrooms do not have to go through the suite or downstairs
    expect(f.rooms.filter((r) => r.kind === 'bathroom' && r.room.levelId === up)).toHaveLength(2);
    expect(f.rooms.find((r) => r.kind === 'theater')!.room.levelId).toBe(d.levels[0]!.id);
  });
});

describe('larger showers', () => {
  const home = finishHome(wizardDesign({ bathrooms: 2, bathroomTypes: ['full', 'shower'] }, NOW)).design;
  const list = run(sizingShowers(home));
  it('lists every shower and tub with the sizes above it, smallest first', () => {
    expect(list.map((x) => x.tub).sort()).toEqual([false, true]);
    const s = list.find((x) => !x.tub)!;
    expect(s.choices.map((c) => c.type)).toEqual(SHOWERS.slice(1));
    // each one either has a place or says why not
    for (const c of list.flatMap((x) => x.choices)) expect(!!c.next).toBe(!c.why);
  });
  it('a size that is offered changes only that shower and causes no new problem', () => {
    const before = hard(home).length;
    const offered = list.flatMap((s) => s.choices.flatMap((c) => (c.next ? [{ id: s.id, next: c.next }] : [])));
    expect(offered.length).toBeGreaterThan(0);
    for (const { id, next } of offered) {
      expect(Object.keys(next.entities).filter((k) => next.entities[k] !== home.entities[k])).toEqual([id]);
      expect(size(next, id)).toBeGreaterThan(size(home, id));
      expect(hard(next).length).toBeLessThanOrEqual(before);
      expect(validateDesign(JSON.parse(JSON.stringify(next))).issues).toEqual([]);
    }
  });
  it('for a new home: the largest that fits, tubs stay', () => {
    const r = run(largestShowers(home));
    expect(r.changes.length).toBeGreaterThan(0);
    const tubs = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'furniture' && e.type === 'bathtub').length;
    expect(tubs(r.design)).toBe(tubs(home));
  });
  it('a locked shower stays as it is', () => {
    const s = list.find((x) => !x.tub)!;
    const d: Design = { ...home, entities: { ...home.entities, [s.id]: { ...home.entities[s.id]!, locked: true } } };
    expect(run(sizingShowers(d)).find((x) => x.id === s.id)!.choices.every((c) => !c.next)).toBe(true);
  });
});
