/** What the owner says before a home is made (space-planning directive 2026-12-28, section 21). */
import { describe, expect, it } from 'vitest';
import { WISH_FIRST, WIZARD_DEFAULTS, beyond, briefOf, parseSpaceBrief, roomsFor, sizeOf, smallBedrooms, validateDesign, wishOptions, wizardDesign, type WishFirst } from '@contain3r/model/v4';
import { finishHome } from '../src/checks/generate.js';
import { storagePlan } from '../src/checks/storage.js';

describe('rooms for the people', () => {
  it('a bedroom for each child, a large bed for two adults, a room for each two guests', () => {
    expect(roomsFor({ adults: 2, children: 2, guests: 2 })).toEqual({ bedrooms: 4, bathrooms: 2, bedroomTypes: ['king', 'twin', 'twin', 'queen'], over: 0 });
    expect(roomsFor({ adults: 1 })).toEqual({ bedrooms: 1, bathrooms: 1, bedroomTypes: ['queen'], over: 0 });
    expect(roomsFor({})).toBeNull();
  });
  it('children share before there are too many bedrooms, and more than that is said', () => {
    const r = roomsFor({ adults: 2, children: 9 })!;
    expect(r.bedrooms).toBe(8);
    expect(r.over).toBe(0);
    expect(r.bedroomTypes.reduce((n, t) => n + (t === 'twoTwins' ? 2 : t === 'twin' ? 1 : 0), 0)).toBe(9);
    expect(roomsFor({ adults: 12 })!.over).toBe(3);
  });
});
it('every answer makes a brief a project can keep', () => {
  expect(briefOf({})).toBeNull();
  for (const first of Object.keys(WISH_FIRST) as WishFirst[]) {
    const b = briefOf({ people: { adults: 2 }, first })!;
    expect(parseSpaceBrief(b)).toEqual({ brief: b, bad: [] });
    const d = { ...wizardDesign({ ...WIZARD_DEFAULTS }), space: b, budget: { totalCents: 1_000_000 } };
    const v = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(v.ok && v.design.space).toEqual(b);
  }
});
describe('limits', () => {
  const o = { ...WIZARD_DEFAULTS, bedrooms: 3, bathrooms: 2 };
  it('offers other homes for the same rooms that keep them', () => {
    const w = { widthMm: 45 * 304.8, depthMm: 30 * 304.8 };
    expect(beyond(sizeOf(wizardDesign({ ...o, layout: 'line' })), w)).toContain('width');
    const { fit } = wishOptions({ ...o, layout: 'line' }, w);
    expect(fit.length).toBeGreaterThan(0);
    for (const x of fit) {
      const d = wizardDesign({ ...o, ...x.change });
      expect(beyond(sizeOf(d), w)).toEqual([]);
      const beds = Object.values(d.entities).filter((e) => e.kind === 'furniture' && /^bed/.test(e.type)).length;
      expect(beds).toBe(3);
    }
  });
  it('says so when nothing fits, with the nearest', () => {
    const r = wishOptions({ ...o, bedrooms: 6 }, { containers: 2 });
    expect(r.fit).toEqual([]);
    expect(r.nearest!.size.containers).toBeGreaterThan(2);
  });
});
it('a home made with storage has a place for what it can hold, and no new problem', () => {
  const d = wizardDesign({ ...WIZARD_DEFAULTS, bedrooms: 2, layout: 'line' });
  const systems = { electrical: true, hvac: true };
  const [plain, full] = [finishHome(d, systems), finishHome(d, { ...systems, storage: true })];
  expect(storagePlan(full.design).areaMm2).toBeGreaterThan(storagePlan(plain.design).areaMm2);
  expect(full.left.length).toBeLessThanOrEqual(plain.left.length);
}, 120_000);
it('sizes of bedrooms: kept as the owner’s own range, and what is smaller is named', () => {
  const w = { primaryM2: 10, bedroomM2: 12 };
  const b = briefOf(w)!;
  expect(b.sizes!.primary![0]).toBe(10);
  expect(b.sizes!.twin![1]).toBeGreaterThanOrEqual(12);
  expect(parseSpaceBrief(b)).toEqual({ brief: b, bad: [] });
  const list = [{ name: 'Primary bedroom', areaMm2: 10.3e6, primary: true }, { name: 'Bedroom 2', areaMm2: 8e6, primary: false }, { name: 'Bedroom 3', areaMm2: 11.95e6, primary: false }];
  expect(smallBedrooms(list, w).map((x) => x.name)).toEqual(['Bedroom 2']);
  expect(smallBedrooms(list, {})).toEqual([]);
});
