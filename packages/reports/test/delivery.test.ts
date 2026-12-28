/** Carrying large things in and out (directive R2 2026-12-27, section 22). */
import { describe, expect, it } from 'vitest';
import { SampleBuilder, sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { deliveries } from '@contain3r/render3d';
import { carryWays, deliveryCheck } from '../src/checks/delivery.js';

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

describe('how things are carried', () => {
  it('a refrigerator stands up, a table is turned, a mattress goes on edge, a shower comes in parts', () => {
    expect(carryWays('fridge').map((w) => w.how)).toEqual(['upright']);
    expect(carryWays('diningTable4').map((w) => w.how)).toEqual(['upright', 'on its side', 'on end']);
    expect(carryWays('bedQueen').map((w) => w.how)).toEqual(['mattress on edge', 'mattress on end']);
    expect(carryWays('shower')).toEqual([]);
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
  it('what goes upstairs is not checked, and said not to be', () => {
    const rows = deliveryCheck(wizardDesign({ bedrooms: 3, bathrooms: 2, storeys: 2 }));
    const up = rows.filter((r) => r.state === 'stairs');
    expect(up.length).toBeGreaterThan(3);
    for (const r of up) expect(r.text).toMatch(/not checked/);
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
