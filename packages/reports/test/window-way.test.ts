/** The way from a bedroom's door to a window one could leave by. */
import { describe, expect, it } from 'vitest';
import { SampleBuilder, type FurnitureEntity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { findings } from '../src/checks/findings.js';
import { designFacts } from '../src/checks/facts.js';
import { MOST_MM, WINDOW_WAY_MM, tooNarrow, windowWays } from '../src/checks/window-way.js';
import { FIVE_SIDE, fiveSideHome } from './five-side-home.js';
import { wizardDesign } from '@contain3r/model/v4';

/** a bedroom at the east end of one container: door in its cross wall, window in the end wall */
const room = (fill: (b: SampleBuilder) => void, window: 'window' | 'picWindow' = 'window') => {
  const b = new SampleBuilder('Way', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'A');
  b.opening('a', 'S', -4000, 'door');
  b.partition('a', 2000, 'E', undefined, 0.5, 'pocketDoor');
  b.opening('a', 'E', 0, window);
  fill(b);
  return windowWays(designFacts(b.d));
};
const types = (es: readonly FurnitureEntity[]) => es.map((e) => e.type);

describe('the way to a bedroom window', () => {
  it('is wide along a bed that stands at the long wall', () => {
    const [w] = room((b) => b.furn('a', 'bedTwin', 90, [10], 10, true));
    expect(w!.widthMm).toBeGreaterThan(1000);
    expect(w!.items).toEqual([]);
  });

  it('is as narrow as the gap at the foot of a bed across the room, by hand', () => {
    let gap = 0;
    const [w] = room((b) => {
      const id = b.furn('a', 'bedTwin', 0, [900], 10, true);
      const e = b.d.entities[id as unknown as string] ?? Object.values(b.d.entities).find((x) => x.kind === 'furniture')!;
      const s = SampleBuilder.furnSize('bedTwin', 0);
      gap = b.room('a').maxY - ((e as FurnitureEntity).cy + s.y / 2);
    });
    // the finished wall may stand a little farther in than the one furniture is placed from
    expect(Math.abs(w!.widthMm - gap)).toBeLessThan(60);
    expect(w!.widthMm).toBeLessThan(WINDOW_WAY_MM);
    expect(types(w!.items)).toEqual(['bedTwin']);
  });

  it('names both where each alone would still be in the way', () => {
    const [w] = room((b) => { b.furn('a', 'bedTwin', 0, [900], 10, true); b.furn('a', 'bedTwin', 0, [2100], [10], true); });
    expect(w!.widthMm).toBeLessThan(WINDOW_WAY_MM);
    expect(types(w!.items)).toEqual(['bedTwin', 'bedTwin']);
  });

  it('does not count a window that cannot open, and chairs can be pushed aside', () => {
    expect(room((b) => b.furn('a', 'bedTwin', 90, [10], 10, true), 'picWindow')).toEqual([]);
    const [w] = room((b) => { b.furn('a', 'bedTwin', 90, [10], 10, true); b.furn('a', 'diningChair', 0, [2200], [300], true); });
    expect(w!.widthMm).toBeGreaterThan(1000);
  });

  it('is free in every bedroom of the five-container homes', () => {
    for (const d of [fiveSideHome(), wizardDesign({ ...FIVE_SIDE, bedrooms: 4, theater: 0 }, new Date(0)), wizardDesign({ ...FIVE_SIDE, bedroomTypes: ['king', 'queen', 'queen'] }, new Date(0))]) {
      const ways = windowWays(designFacts(d));
      expect(ways.length).toBe(designFacts(d).rooms.filter((r) => r.sleeps).length);
      for (const w of ways) expect(tooNarrow(w.widthMm), `${w.room.name} ${w.widthMm}`).toBe(false);
    }
    expect(MOST_MM).toBeGreaterThan(WINDOW_WAY_MM);
  });

  it('is named by the full check with what is in the way, and only then', () => {
    const home = (gap: boolean) => {
      const b = new SampleBuilder('Way', ['Ground'], new Date(0));
      b.box('a', 0, '40hc', 0, 0, 'A');
      b.opening('a', 'S', -4000, 'door');
      b.partition('a', 2000, 'E', undefined, 0.5, 'pocketDoor');
      b.opening('a', 'E', 0, 'window');
      if (gap) b.furn('a', 'bedTwin', 90, [10], 10, true);
      else b.furn('a', 'bedTwin', 0, [900], 10, true);
      return findings(b.d, { takeoff: computeTakeoffV2(b.d) }).filter((x) => x.rule === 'livable.window-way');
    };
    expect(home(true)).toEqual([]);
    const [x] = home(false);
    expect(x).toMatchObject({ severity: 'info', category: 'living' });
    expect(x!.text).toMatch(/In the way: .*bed/);
    expect(x!.ids.length).toBe(2);
  });
});
