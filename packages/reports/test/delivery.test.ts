/** Carrying large things in and out (directive R2 2026-12-27, section 22). */
import { describe, expect, it } from 'vitest';
import { EditorStore, setPackedSize, setProps } from '@contain3r/editor-core';
import { SampleBuilder, sampleDesign, validateDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { deliveries } from '@contain3r/render3d';
import { carryWays, deliveryCheck, onFlight } from '../src/checks/delivery.js';

/** One 40 ft box, a door of the given width in its long side, a wall across with a door of its own. */
function box(doorMm: number, innerMm: number): Design {
  const b = new SampleBuilder('Box');
  b.box('a', 0, '40hc', 0, 0);
  b.opening('a', 'S', -4000, 'door', doorMm);
  const w = b.wall(b.lvl(0), 0, -1219, 0, 1219);
  b.wallDoor(w, 1219, 'N', innerMm);
  b.furn('a', 'nightstand', 0, 200, 200);
  return b.d;
}
const at = (x: number) => ({ id: 'none', minX: x - 200, maxX: x + 200, minY: -200, maxY: 200 });
const cube = (n: number, tallMm = 1000) => ({ longMm: n, shortMm: n, tallMm });

describe('a stiff box on its way', () => {
  it('passes a door wider than it is, and not one that is narrower: the casing counts', () => {
    const D = deliveries(box(914, 914), 'ground');
    // 914 less two casings of 40
    expect(D.fit(at(-3000), cube(760), 'finished')).toBe('yes');
    expect(D.fit(at(-3000), cube(900), 'finished')).toBe('no');
    expect(D.fit(at(-3000), cube(830), 'finished')).not.toBe('yes');
  });
  it('never says yes to more than the clear width, whatever the grid', () => {
    for (const w of [711, 762, 813, 864, 914]) {
      const D = deliveries(box(w, 914), 'ground');
      expect(D.fit(at(-3000), cube(w - 80 + 1), 'finished'), `${w}`).not.toBe('yes');
      expect(D.fit(at(-3000), cube(w - 80 + 30), 'finished'), `${w}`).toBe('no');
      expect(D.fit(at(-3000), cube(w - 80 - 90), 'finished'), `${w}`).toBe('yes'); // 3½ in to spare is enough to be sure
    }
  });
  it('is stopped by the head of a door', () => {
    const D = deliveries(box(914, 914), 'ground');
    expect(D.fit(at(-3000), cube(600, 1900), 'finished')).toBe('yes');
    expect(D.fit(at(-3000), cube(600, 2100), 'finished')).toBe('no');
  });
  it('a narrow door inside only lets it past before the wall is built', () => {
    const D = deliveries(box(914, 660), 'ground');
    expect(D.fit(at(3000), cube(700), 'finished')).toBe('no');
    expect(D.fit(at(3000), cube(700), 'before-walls')).toBe('yes');
    expect(D.fit(at(-3000), cube(700), 'finished')).toBe('yes');
  });
  it('a long thing has to turn: it fits the door and not the room behind it', () => {
    // straight in from the south there is 2.2 m of room; a door in the side wall, and 4 m of length
    const D = deliveries(box(914, 914), 'ground');
    expect(D.fit(at(-3000), { longMm: 1500, shortMm: 600, tallMm: 900 }, 'finished')).toBe('yes');
    expect(D.fit(at(-3000), { longMm: 4500, shortMm: 780, tallMm: 900 }, 'finished')).toBe('no');
  });
});

describe('on a straight flight', () => {
  const flight = { wideMm: 900, runMm: 3000, riseMm: 3000, headMm: 2100, ceilingMm: 2600 };
  const thing = (longMm: number, shortMm: number, tallMm: number) => ({ longMm, shortMm, tallMm });
  it('needs its width, with room to spare before it counts', () => {
    expect(onFlight(thing(900, 800, 900), flight)).toBe('yes');
    expect(onFlight(thing(900, 801, 900), flight)).toBe('tight');
    expect(onFlight(thing(900, 901, 900), flight)).toBe('no');
  });
  it('lies on the slope: at 45° a thing 1,485 mm tall takes 2,100 mm of height over the steps', () => {
    expect(onFlight(thing(900, 600, 1414), flight)).toBe('yes');
    expect(onFlight(thing(900, 600, 1480), flight)).toBe('tight');
    expect(onFlight(thing(900, 600, 1486), flight)).toBe('no');
  });
  it('is tipped level over the last edge: its upper end goes up to the ceiling first', () => {
    // half its length and its height, both at 45°
    const most = 2 * (2600 * Math.SQRT2 - 900);
    expect(onFlight(thing(most - 300, 600, 900), flight)).toBe('yes');
    expect(onFlight(thing(most - 100, 600, 900), flight)).toBe('tight');
    expect(onFlight(thing(most + 10, 600, 900), flight)).toBe('no');
    expect(onFlight(thing(most + 10, 600, 900), { ...flight, ceilingMm: null })).toBe('yes');
  });
});

describe('how things are carried', () => {
  it('a refrigerator stands up, a table is turned, a mattress goes on edge, a shower comes in parts', () => {
    expect(carryWays('fridge').map((w) => w.how)).toEqual(['upright']);
    expect(carryWays('diningTable4').map((w) => w.how)).toEqual(['upright', 'on its side', 'on end']);
    expect(carryWays('bedQueen').map((w) => w.how)).toEqual(['mattress on edge', 'mattress on end']);
    expect(carryWays('shower')).toEqual([]);
  });
});

describe('a size of its own (directive 2026-12-27 part 2, section 28.5)', () => {
  const home = () => {
    const b = new SampleBuilder('Own');
    b.box('a', 0, '40hc', 0, 0);
    b.opening('a', 'S', -4000, 'door');
    b.furn('a', 'fridge', 0, 300, 300);
    b.furn('a', 'nightstand', 0, 2000, 300);
    return new EditorStore(b.d);
  };
  const id = (s: EditorStore, type: string) => Object.values(s.doc.entities).find((e) => e.kind === 'furniture' && e.type === type)!.id;
  it('takes the place of the library size, both ways, and is named in the answer', () => {
    const s = home();
    const row = () => deliveryCheck(s.doc).find((r) => r.id === id(s, 'fridge'))!;
    expect(row().state).toBe('fits');
    expect(s.execute(setPackedSize(id(s, 'fridge'), { widthMm: 1000, depthMm: 1000, heightMm: 1900 })).ok).toBe(true);
    expect([row().state, row().text]).toEqual(['no', expect.stringMatching(/the size entered/)]);
    expect(s.execute(setPackedSize(id(s, 'fridge'), { widthMm: 600, depthMm: 600, heightMm: 1500 })).ok).toBe(true);
    expect([row().state, row().text]).toEqual(['fits', expect.not.stringMatching(/library/)]);
    const back = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(back.ok && back.design.entities[id(s, 'fridge')]).toMatchObject({ packed: { widthMm: 600, type: 'fridge' } });
    expect(s.execute(setPackedSize(id(s, 'fridge'), null)).ok).toBe(true);
    expect(row().text).toMatch(/library size/);
  });
  it('brings a small thing into the check, and stops counting once the thing is another', () => {
    const s = home();
    const n = id(s, 'nightstand');
    expect(deliveryCheck(s.doc).some((r) => r.id === n)).toBe(false);
    expect(s.execute(setPackedSize(n, { widthMm: 500, depthMm: 500, heightMm: 600 })).ok).toBe(true);
    expect(deliveryCheck(s.doc).some((r) => r.id === n)).toBe(true);
    expect(s.execute(setProps(n, { type: 'coffeeTable' })).ok).toBe(true);
    expect(deliveryCheck(s.doc).some((r) => r.id === n)).toBe(false);
    expect(s.execute(setPackedSize(n, { widthMm: 0, depthMm: 500, heightMm: 600 })).ok).toBe(false);
  });
});

describe('homes', () => {
  it('the three-bedroom courtyard home takes its equipment, now and when it is replaced', () => {
    const rows = deliveryCheck(sampleDesign('courtyard-six-three')!);
    for (const t of ['Fridge', 'Washer', 'Dryer', 'Water Heater', 'Dishwasher']) expect(rows.find((r) => r.label === t)?.state, t).toBe('fits');
    expect(rows.filter((r) => ['no', 'before-walls'].includes(r.state))).toEqual([]);
    // never called certain
    for (const r of rows.filter((x) => x.state === 'fits')) expect(r.text).toMatch(/Measure the product/);
  }, 120_000);
  it('a floor without a flight up to it is not checked, and said not to be', () => {
    const d = wizardDesign({ bedrooms: 3, bathrooms: 2, storeys: 2 });
    const none: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'outdoor' && /^stairs/.test(e.type)))) };
    const up = deliveryCheck(none).filter((r) => r.levelId !== d.levels[0]!.id);
    expect(up.length).toBeGreaterThan(3);
    for (const r of up) expect([r.state, r.text]).toEqual(['stairs', expect.stringMatching(/not checked/)]);
  }, 120_000);
  it('up the stairs: what passes is never called certain, and a flight too narrow stops it', () => {
    const d = wizardDesign({ bedrooms: 3, bathrooms: 2, storeys: 2 });
    const L = d.levels[0]!.id;
    const up = deliveryCheck(d).filter((r) => r.levelId !== L);
    expect(up.find((r) => r.label === 'Twin Bed')?.state).toBe('up');
    expect(up.some((r) => r.state === 'fits')).toBe(false);
    for (const r of up.filter((x) => x.state === 'up')) expect(r.text).toMatch(/Handrails are not drawn/);
    const thin: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([k, e]) => [k, e.kind === 'outdoor' && /^stairs/.test(e.type) ? { ...e, widthMm: 350 } : e])) };
    expect(deliveryCheck(thin).find((r) => r.levelId !== L && r.label === 'Vanity')?.state).toBe('lift');
  }, 240_000);
  it('an outside flight at the far end of a roof deck is found', () => {
    const rows = deliveryCheck(sampleDesign('studio-roof-deck')!);
    expect(rows.find((r) => r.label === 'Small Vanity' && r.levelId === 'level-2')?.state).toBe('up');
  }, 120_000);
  it('a water heater behind a door too narrow for it is named, with what to do', () => {
    const b = new SampleBuilder('Heater');
    b.box('a', 0, '40hc', 0, 0);
    b.opening('a', 'S', -4000, 'door');
    const w = b.wall(b.lvl(0), 0, -1219, 0, 1219);
    b.wallDoor(w, 1219, 'N', 610);
    b.furn('a', 'waterHeater', 0, [200], 300);
    const [r] = deliveryCheck(b.d);
    expect(r!.state).toBe('before-walls');
    expect(r!.text).toMatch(/replaced one day: leave a way out/);
  });
});

it('theater seats and showers are not left out: their packing is asked for, and an entered size is checked', () => {
  const d = sampleDesign('pinwheel-eight-b')!;
  const seats = Object.values(d.entities).filter((e) => e.kind === 'furniture' && /^(theaterSeats|shower)/.test(e.type));
  expect(seats.length).toBeGreaterThan(1);
  const rows = deliveryCheck(d)!;
  for (const e of seats) expect(rows.find((r) => r.id === e.id)?.state, e.id).toBe('ask');
  const s = new EditorStore(d);
  s.execute(setPackedSize(seats[0]!.id, { widthMm: 700, depthMm: 700, heightMm: 900 }));
  expect(deliveryCheck(s.doc)!.find((r) => r.id === seats[0]!.id)!.state).not.toBe('ask');
});
