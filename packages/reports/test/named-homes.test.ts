/**
 * The cases the owner's directive of 2026-12-29 names in section 37, in every sample and wizard home that has them:
 * bedrooms by bed and storage, narrow bedrooms, kitchens with an island, stairs on several floors, and answers that
 * cannot be built. A case no home has any longer is a failure too: then nothing would be tested.
 */
import { describe, expect, it } from 'vitest';
import { OPENING_DEFS, wizardContainerCounts, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { finishHome, findings, type Finding, type HomeSystems } from '../src/index.js';
import { designFacts, type Facts, type RoomFacts } from '../src/checks/facts.js';
import { FIT_NEEDS, furnitureFit } from '../src/space/fit.js';
import { templates } from './templates.js';

interface Home { id: string; d: Design; f: Facts; list: readonly Finding[]; finished(): Home }
const homeOf = (id: string, d: Design, systems: HomeSystems): Home => {
  let done: Home | null = null;
  const h: Home = { id, d, f: designFacts(d), list: findings(d), finished: () => (done ??= homeOf(id, finishHome(d, systems).design, systems)) };
  return h;
};
const homes = templates().map((t) => homeOf(t.id, t.make(), t.systems));
const has = (r: RoomFacts, re: RegExp) => r.furniture.some((e) => re.test(e.type));
const wide = (r: RoomFacts) => Math.min(...(r.finished ?? r.room).rects.map((q) => Math.min(q.maxX - q.minX, q.maxY - q.minY)));
const windows = (r: RoomFacts) => r.openings.filter((o) => OPENING_DEFS[o.o.type].kind === 'window').length;
/** wrong with the room itself or with what stands in it */
const wrong = (list: readonly Finding[], r: RoomFacts) => list.filter((x) => /^(access|items|fixture|openings|rooms)\./.test(x.rule) && (x.severity === 'critical' || x.severity === 'warning') && x.rooms.some((q) => q.key === r.room.key)).map((x) => x.text);
/** cannot be used: a bed nobody gets into from any side, other things with less than the least before them */
const stuck = (f: Facts, r: RoomFacts, re: RegExp) => furnitureFit(f, r).filter((x) => re.test(x.type)).flatMap((x) => {
  const under = x.short.filter((s) => s.mm < s.leastMm - 25);
  const ways = /^bed/.test(x.type) ? (FIT_NEEDS[x.type]!.sides === 2 ? 3 : 2) : 1;
  return under.length >= ways ? [`${x.type}: ${under.map((s) => `${Math.round(s.mm)} mm ${s.where}, ${s.leastMm} the least`).join(', ')}`] : [];
});

const STORE = /^(closet|dresser|pantry|bookshelf)/;
const CASES: Readonly<Record<string, { is: (r: RoomFacts) => boolean; use: RegExp }>> = {
  'a queen bed and a dresser': { is: (r) => r.kind === 'bedroom' && has(r, /^bedQueen/) && has(r, /^dresser/), use: /^(bed|dresser)/ },
  'a king bed and a window': { is: (r) => r.kind === 'bedroom' && has(r, /^bedKing/) && windows(r) > 0, use: /^bed/ },
  'a twin bed and storage': { is: (r) => r.kind === 'bedroom' && has(r, /^bedTwin/) && has(r, STORE), use: /^(bed|closet|dresser)/ },
  'a narrow bedroom': { is: (r) => r.kind === 'bedroom' && wide(r) < 2300, use: /^(bed|closet|dresser)/ },
  'a kitchen with an island': { is: (r) => has(r, /^island/) && has(r, /^stove/), use: /^(island|stove|sink|fridge|dishwasher)/ },
};
describe('rooms the directive names', () => {
  it.each(Object.entries(CASES))('%s', (_, c) => {
    const bad = (h: Home) => h.f.rooms.filter(c.is).flatMap((r) => [...wrong(h.list, r), ...stuck(h.f, r, c.use)].map((x) => `${h.id}, ${r.name}: ${x}`));
    expect(homes.filter((h) => h.f.rooms.some(c.is)).length).toBeGreaterThan(2);
    // what is not right as drawn has to be when the home is finished, as its owner gets it
    expect(homes.filter((h) => bad(h).length).flatMap((h) => bad(h.finished()))).toEqual([]);
  }, 480_000);
});

it('stairs in homes of several floors: head, foot and headroom are free', () => {
  const tall = homes.filter((h) => Object.values(h.d.entities).some((e) => e.kind === 'outdoor' && e.type === 'stairsInterior'));
  expect(tall.length).toBeGreaterThan(5);
  expect(tall.flatMap((h) => h.list.filter((x) => /^stairs?\./.test(x.rule) && (x.severity === 'critical' || x.severity === 'warning')).map((x) => `${h.id}: ${x.text}`))).toEqual([]);
});

describe('answers that cannot be built', () => {
  const odd: Partial<WizardOptions>[] = [
    { storeys: 1, length: 20, bedrooms: 8, bathrooms: 5, containers: 1 },
    { layout: 'pinwheel', bedrooms: 1, bathrooms: 1, containers: 3 },
    { storeys: 99, bedrooms: -4, bathrooms: 0, containers: 400 },
    { layout: 'nowhere' as never, type: 'castle' as never, length: 33 as never, bedrooms: Number.NaN },
    { layout: 'square', courtyard: 5000 },
  ];
  it.each(odd.map((o) => [JSON.stringify(o), o] as const))('%s: a home that can be, never a broken one', (_, o) => {
    const d: Design = wizardDesign(o, new Date(0));
    const boxes = Object.values(d.entities).filter((e) => e.kind === 'container').length;
    expect(boxes).toBeGreaterThan(0);
    // the number of containers is one the wizard offers for these answers
    expect(wizardContainerCounts(o)).toContain(boxes);
    expect(JSON.stringify(d)).not.toMatch(/null,"cy"|NaN|Infinity/);
    expect(finishHome(d, { electrical: true, hvac: true }).left.filter((x) => x.severity === 'critical').map((x) => x.text)).toEqual([]);
  }, 60_000);
});
