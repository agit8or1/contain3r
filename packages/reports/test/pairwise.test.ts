/**
 * Every pair of answers in the wizard and of construction choices comes together in at least one home, and each of
 * these homes is whole (directive R1 2026-12-27, phases 34.3 to 34.5). The homes are chosen without chance, so a
 * failure names the same one every time. A quarter of them on every run; PAIRS=all builds each of them (about four minutes).
 */
import { describe, expect, it } from 'vitest';
import { DEVICE_DEFS, EXTERIOR_LOOKS, FURNITURE_DEFS, WIZARD_LAYOUTS, validateDesign, wizardContainerCounts, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { ASSEMBLY_LIST, assembliesForSlot, computeTakeoffV2 } from '@contain3r/engine';
import { findings, finishHome, planCost, type HomeSystems } from '../src/index.js';

const NOW = new Date(0);
const FACTORS = {
  layout: Object.keys(WIZARD_LAYOUTS),
  storeys: [1, 2, 3],
  length: [20, 40],
  highCube: [true, false],
  bedrooms: [1, 2, 4],
  bathrooms: [1, 2, 3],
  kitchen: ['standard', 'large'],
  laundry: [true, false],
  study: [true, false],
  access: ['none', 'walker', 'wheelchair'],
  foundation: [undefined, 'piers', 'slab', 'continuous-footing', 'grade-beams', 'piles'],
  insulation: [undefined, 'A', 'B'],
  roofing: [true, false],
  heat: [undefined, 'electric', 'gas'],
  units: ['imperial', 'metric'],
  style: ['modern', 'coastal', 'natural', 'industrial'],
  storage: [true, false],
  steel: [undefined, 'keep'],
  /** other build-ups than the usual ones, wherever the program offers some */
  inside: [undefined, 'other'],
  outside: [undefined, 'Wood cladding', 'Brick'],
  heater: ['tank', 'tankless'],
  /** who lives there: beds, seats and closets follow */
  people: [undefined, 'couple', 'family'],
} as const;
type Name = keyof typeof FACTORS;
type Case = Record<Name, unknown>;
const names = Object.keys(FACTORS) as Name[];

/** the wizard changes an answer it cannot build; a pair only it can refuse is not asked for */
const possible = (c: Partial<Case>) => {
  const o = Object.fromEntries((['layout', 'storeys', 'length', 'bedrooms', 'bathrooms', 'kitchen', 'laundry', 'study'] as const).flatMap((k) => (c[k] === undefined ? [] : [[k, c[k]]]))) as Partial<WizardOptions>;
  return wizardContainerCounts(o).length > 0;
};
/** few cases that hold every possible pair: each new one takes, answer by answer, what covers most pairs still open */
function pairs(): Case[] {
  const open = new Set<string>();
  const key = (a: Name, i: number, b: Name, j: number) => `${a}:${i}|${b}:${j}`;
  names.forEach((a, x) => names.slice(x + 1).forEach((b) => FACTORS[a].forEach((va, i) => FACTORS[b].forEach((vb, j) => possible({ [a]: va, [b]: vb } as Partial<Case>) && open.add(key(a, i, b, j))))));
  const out: Case[] = [];
  while (open.size && out.length < 80) {
    const [first] = open;
    const at = new Map(first!.split('|').map((q) => { const [n, i] = q.split(':'); return [n as Name, Number(i)] as const; }));
    for (const n of names) {
      if (at.has(n)) continue;
      const worth = FACTORS[n].map((v, i) => {
        const c = Object.fromEntries([...at].map(([m, k]) => [m, FACTORS[m][k]]));
        if (!possible({ ...c, [n]: v } as Partial<Case>)) return -1;
        return [...at].filter(([m, k]) => open.has(names.indexOf(m) < names.indexOf(n) ? key(m, k, n, i) : key(n, i, m, k))).length;
      });
      at.set(n, worth.indexOf(Math.max(...worth)));
    }
    const before = open.size;
    names.forEach((a, x) => names.slice(x + 1).forEach((b) => open.delete(key(a, at.get(a)!, b, at.get(b)!))));
    if (open.size === before) open.delete(first!);
    out.push(Object.fromEntries(names.map((n) => [n, FACTORS[n][at.get(n)!]])) as Case);
  }
  return out;
}

const OTHER = Object.fromEntries([...new Set(ASSEMBLY_LIST.map((a) => a.slot))].flatMap((slot) => {
  const of = assembliesForSlot(slot);
  return of.length > 1 ? [[slot, of.at(-1)!.id]] : [];
}));
/** what is chosen on the finished home: build-ups, the look outside, and the water heater */
function choose(d: Design, c: Case) {
  if (c.inside) d.takeoff = { ...d.takeoff, slots: { ...d.takeoff?.slots, ...OTHER } };
  const look = EXTERIOR_LOOKS.find(([n]) => n === c.outside)?.[1];
  for (const e of Object.values(d.entities)) {
    if (look && e.kind === 'container') e.finishes = { ...e.finishes, exterior: look };
    if (c.heater === 'tankless' && e.kind === 'furniture' && e.type === 'waterHeater') {
      // on the wall behind the tank
      const back = (FURNITURE_DEFS.waterHeater.depthMm - DEVICE_DEFS.tanklessHeater.size[2]) / 2;
      const [x, y] = ({ 0: [0, 1], 90: [-1, 0], 180: [0, -1], 270: [1, 0] } as Record<number, [number, number]>)[e.rot]!;
      d.entities[e.id] = { id: e.id, levelId: e.levelId, kind: 'device', type: 'tanklessHeater', cx: e.cx + x * back, cy: e.cy + y * back, rot: e.rot, heightMm: DEVICE_DEFS.tanklessHeater.heightMm };
    }
  }
}

const ALL = pairs();
const CASES = process.env.PAIRS === 'all' ? ALL : ALL.filter((_, i) => i % 4 === 0);
describe('every pair of choices', () => {
  it('is in few enough homes to build them all', () => {
    expect(ALL.length).toBeGreaterThan(20);
    expect(ALL.length).toBeLessThan(80);
  });
  it.each(CASES.map((c) => [names.filter((n) => c[n] !== undefined).map((n) => `${n} ${String(c[n])}`).join(', '), c] as const))('%s', (_name, c) => {
    const drawn = wizardDesign({ layout: c.layout, storeys: c.storeys, length: c.length, highCube: c.highCube, bedrooms: c.bedrooms, bathrooms: c.bathrooms, kitchen: c.kitchen, laundry: c.laundry, study: c.study, access: c.access, style: c.style } as Partial<WizardOptions>, NOW);
    const systems: HomeSystems = { electrical: true, hvac: true, weatherproofing: true, roofing: c.roofing as boolean, storage: c.storage as boolean, ...(c.steel ? { steel: 'keep' as const } : {}), ...(c.foundation ? { foundation: c.foundation as NonNullable<HomeSystems['foundation']> } : {}), ...(c.insulation ? { insulation: c.insulation as 'A' | 'B' } : {}), ...(c.heat ? { energy: { range: c.heat as 'gas', water: c.heat as 'gas', dryer: c.heat as 'gas' } } : {}) };
    const people = c.people === 'family' ? { adults: 2, children: 3 } : c.people === 'couple' ? { adults: 2 } : null;
    const home = finishHome({ ...drawn, units: c.units as Design['units'], ...(people ? { space: { ...drawn.space, people } } : {}) }, systems);
    choose(home.design, c);
    const v = validateDesign(JSON.parse(JSON.stringify(home.design)));
    expect(v.ok).toBe(true);
    expect(home.design.units).toBe(c.units);
    expect(home.design.foundation?.system).toBe(c.foundation);
    const list = findings(home.design, { takeoff: computeTakeoffV2(home.design) });
    expect(list.filter((x) => x.severity === 'critical').map((x) => x.text)).toEqual([]);
    expect(list.map((x) => x.text).join(' ')).not.toMatch(/NaN|undefined|Infinity/);
    if (c.inside) expect(Object.keys(OTHER).length).toBeGreaterThan(3);
    expect(planCost(home.design).totalCents).toBeGreaterThan(0);
  }, 480_000);
});
