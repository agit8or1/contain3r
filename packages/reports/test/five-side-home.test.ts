import { describe, expect, it } from 'vitest';
import { wizardDesign, type WizardOptions } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { tooNarrow, windowWays } from '../src/checks/window-way.js';
import { floorShares } from '../src/space/efficiency.js';
import { FIVE_SIDE, fiveSideHome, TARGETS_SQFT as T } from './five-side-home.js';

const SQFT = 92_903.04;
const d = fiveSideHome();
const f = designFacts(d);
const area = (name: string) => f.rooms.filter((r) => r.name === name).reduce((a, r) => a + r.areaMm2, 0) / SQFT;
const boxes = (x: typeof d) => Object.values(x.entities).filter((e) => e.kind === 'container').length;

describe('the home of the directive', () => {
  it('has its five containers and all its rooms', () => {
    expect(boxes(d)).toBe(5);
    const n = (kind: string) => f.rooms.filter((r) => r.kind === kind).length;
    expect([n('bedroom'), n('bathroom')]).toEqual([3, 2]);
    expect(f.rooms.map((r) => r.name)).toEqual(expect.arrayContaining(['Theater', 'Laundry', 'Great room', 'Primary bedroom', 'Storage', 'Closet']));
    // the targets are for about the floor there is
    const sum = Object.values(T).reduce((a, b) => a + b, 0) + T.secondaryBedroom;
    const net = f.rooms.reduce((a, r) => a + r.areaMm2, 0) / SQFT;
    expect(Math.abs(sum / net - 1)).toBeLessThan(0.05);
  });

  it('sizes the rooms by what they are for', () => {
    const near: [string, number][] = [['Primary bedroom', T.primary], ['Closet', T.primaryCloset], ['Bathroom 1', T.ensuite], ['Bathroom 2', T.sharedBath], ['Laundry', T.laundry], ['Theater', T.theater], ['Bedroom 2', T.secondaryBedroom], ['Bedroom 3', T.secondaryBedroom], ['Storage', T.storage]];
    for (const [name, target] of near) expect(Math.abs(area(name) / target - 1), `${name} ${area(name).toFixed(0)} of ${target}`).toBeLessThan(0.2);
    const { hallShare, unusedShare } = floorShares(d).at(-1)!;
    expect(hallShare).toBeLessThan(0.12);
    expect(unusedShare).toBeLessThan(0.05);
  });

  it.each<[string, Partial<WizardOptions>]>([
    ['as it is', {}],
    ['with a door to a side deck on both sides', { sideDoor: true, sideDeck: 'both' }],
    ['with a rear deck', { rearDeck: true }],
    ['of standard height', { highCube: false }],
  ])('has every room and item within reach and nothing before a door or window: %s', (_, more) => {
    const x = wizardDesign({ ...FIVE_SIDE, ...more }, new Date(0));
    expect(boxes(x)).toBe(5);
    const bad = findings(x, { takeoff: computeTakeoffV2(x) }).filter((q) => (q.severity === 'critical' || q.severity === 'warning') && /^(access|items|fixture|livable)\./.test(q.rule));
    expect(bad.map((q) => `${q.rule}: ${q.text}`)).toEqual([]);
  });

  // rooms the same plan is drawn for, and the bedrooms and bathrooms each must have
  it.each<[string, Partial<WizardOptions>, number, number, string[]]>([
    ['without a laundry', { laundry: false }, 3, 2, ['Theater']],
    ['three baths, no laundry', { bathrooms: 3, laundry: false }, 3, 3, ['Theater']],
    ['four bedrooms, no theater', { bedrooms: 4, theater: 0 }, 4, 2, ['Laundry']],
    ['four bedrooms, three baths', { bedrooms: 4, bathrooms: 3, theater: 0, laundry: false }, 4, 3, []],
    ['four bedrooms, three baths, laundry', { bedrooms: 4, bathrooms: 3, theater: 0 }, 4, 3, ['Laundry']],
    ['queen beds', { bedroomTypes: ['king', 'queen', 'queen'] }, 3, 2, ['Theater', 'Laundry']],
    ['twin beds', { bedroomTypes: ['king', 'twin', 'twin'] }, 3, 2, ['Theater', 'Laundry']],
  ])('keeps its rooms, its containers and little waste: %s', (_, more, beds, baths, named) => {
    const x = wizardDesign({ ...FIVE_SIDE, ...more }, new Date(0));
    const g = designFacts(x);
    expect(boxes(x)).toBe(5);
    expect(['bedroom', 'bathroom'].map((k) => g.rooms.filter((r) => r.kind === k).length)).toEqual([beds, baths]);
    expect(g.rooms.map((r) => r.name)).toEqual(expect.arrayContaining(named));
    expect(g.rooms.filter((r) => r.kind === 'bedroom').every((r) => r.areaMm2 > 110 * SQFT)).toBe(true);
    const share = floorShares(x).at(-1)!;
    expect(share.hallShare).toBeLessThan(0.12);
    expect(share.unusedShare).toBeLessThan(0.05);
    // a bed for each bedroom, with a window to the outside
    for (const r of g.rooms.filter((q) => q.kind === 'bedroom')) expect(r.openings.some((o) => o.outside), r.name).toBe(true);
    const bad = findings(x, { takeoff: computeTakeoffV2(x) }).filter((q) => (q.severity === 'critical' || q.severity === 'warning') && /^(access|items|fixture|livable|openings)\./.test(q.rule));
    expect(bad.map((q) => `${q.rule}: ${q.text}`)).toEqual([]);
  });

  it.each<[string, Partial<WizardOptions>, number, string[]]>([
    ['four bedrooms, two baths, laundry', {}, 2, ['Theater', 'Laundry']],
    ['four bedrooms, three baths', { bathrooms: 3, laundry: false }, 3, ['Theater']],
    ['four bedrooms, three baths, laundry', { bathrooms: 3 }, 3, ['Theater', 'Laundry']],
  ])('in six containers: %s', (_, more, baths, named) => {
    const x = wizardDesign({ ...FIVE_SIDE, containers: 6, bedrooms: 4, ...more }, new Date(0));
    const g = designFacts(x);
    expect(boxes(x)).toBe(6);
    expect(['bedroom', 'bathroom'].map((k) => g.rooms.filter((r) => r.kind === k).length)).toEqual([4, baths]);
    expect(g.rooms.map((r) => r.name)).toEqual(expect.arrayContaining(named));
    const share = floorShares(x).at(-1)!;
    expect(share.hallShare).toBeLessThan(0.12);
    expect(share.unusedShare).toBeLessThan(0.05);
    const ways = windowWays(g);
    expect(ways).toHaveLength(4);
    expect(ways.filter((w) => tooNarrow(w.widthMm))).toEqual([]);
    const bad = findings(x, { takeoff: computeTakeoffV2(x) }).filter((q) => (q.severity === 'critical' || q.severity === 'warning') && /^(access|items|fixture|livable|openings)\./.test(q.rule));
    expect(bad.map((q) => `${q.rule}: ${q.text}`)).toEqual([]);
  });

  it.each<[string, Partial<WizardOptions>, string[]]>([
    ['three bedrooms, two baths', { laundry: false }, ['Storage']],
    ['with a laundry', {}, ['Laundry']],
    ['with two showers', { bathroomTypes: ['walkIn', 'shower'] }, ['Laundry']],
    ['with queen beds', { bedroomTypes: ['king', 'queen', 'queen'] }, ['Laundry']],
  ])('in four containers: %s', (_, more, named) => {
    const x = wizardDesign({ ...FIVE_SIDE, containers: 4, theater: 0, ...more }, new Date(0));
    const g = designFacts(x);
    expect(boxes(x)).toBe(4);
    expect(['bedroom', 'bathroom'].map((k) => g.rooms.filter((r) => r.kind === k).length)).toEqual([3, 2]);
    expect(g.rooms.map((r) => r.name)).toEqual(expect.arrayContaining(named));
    const share = floorShares(x).at(-1)!;
    expect(share.hallShare).toBeLessThan(0.12);
    expect(share.unusedShare).toBeLessThan(0.05);
    const ways = windowWays(g);
    expect(ways).toHaveLength(3);
    expect(ways.filter((w) => tooNarrow(w.widthMm))).toEqual([]);
    const bad = findings(x, { takeoff: computeTakeoffV2(x) }).filter((q) => (q.severity === 'critical' || q.severity === 'warning') && /^(access|items|fixture|livable|openings)\./.test(q.rule));
    expect(bad.map((q) => `${q.rule}: ${q.text}`)).toEqual([]);
  });

  it.each<[string, Partial<WizardOptions>, string]>([
    ['two bedrooms, one bath', { laundry: false }, 'Storage'],
    ['with a laundry', {}, 'Laundry'],
    ['with a shower', { bathroomTypes: ['shower'] }, 'Laundry'],
    ['with a twin bed', { bedroomTypes: ['king', 'twin'] }, 'Laundry'],
  ])('in three containers: %s', (_, more, named) => {
    const x = wizardDesign({ ...FIVE_SIDE, containers: 3, bedrooms: 2, bathrooms: 1, bathroomTypes: [], theater: 0, ...more }, new Date(0));
    const g = designFacts(x);
    expect(boxes(x)).toBe(3);
    expect(['bedroom', 'bathroom'].map((k) => g.rooms.filter((r) => r.kind === k).length)).toEqual([2, 1]);
    expect(g.rooms.map((r) => r.name)).toContain(named);
    for (const r of g.rooms.filter((q) => q.kind === 'bedroom')) expect(r.areaMm2 / SQFT, r.name).toBeGreaterThan(105);
    const share = floorShares(x).at(-1)!;
    expect(share.hallShare).toBeLessThan(0.12);
    expect(share.unusedShare).toBeLessThan(0.05);
    const ways = windowWays(g);
    expect(ways).toHaveLength(2);
    expect(ways.filter((w) => tooNarrow(w.widthMm))).toEqual([]);
    const all = findings(x, { takeoff: computeTakeoffV2(x) });
    // the main bedroom is entered from the living room, not through another room
    expect(all.some((q) => q.rule === 'rooms.through-closet')).toBe(false);
    const bad = all.filter((q) => (q.severity === 'critical' || q.severity === 'warning') && /^(access|items|fixture|livable|openings)\./.test(q.rule));
    expect(bad.map((q) => `${q.rule}: ${q.text}`)).toEqual([]);
  });

  it('is drawn the same each time, and the rooms chosen otherwise are kept', () => {
    expect(fiveSideHome().entities).toEqual(d.entities);
    const x = wizardDesign({ ...FIVE_SIDE, bedroomTypes: ['queen', 'auto', 'auto'] }, new Date(0));
    const beds = Object.values(x.entities).flatMap((e) => (e.kind === 'furniture' && e.type.startsWith('bed') ? [e.type] : []));
    expect(beds.sort()).toEqual(['bedQueen', 'bedQueen', 'bedTwin']);
  });

  it('says that the main bedroom is reached through its closet, for information', () => {
    const about = findings(d).filter((x) => x.rule === 'rooms.through-closet');
    expect(about.map((x) => [x.severity, x.rooms.map((r) => r.name)])).toEqual([['info', ['Primary bedroom', 'Closet']]]);
    const old = wizardDesign({ layout: 'l', storeys: 1, bedrooms: 3, bathrooms: 2, laundry: true } as WizardOptions, new Date(0));
    expect(findings(old).some((x) => x.rule === 'rooms.through-closet')).toBe(false);
  });
});
