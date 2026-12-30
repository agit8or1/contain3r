/** Refrigerant lines keep to the home; closets, landings, entries and the gym have their names. */
import { describe, expect, it } from 'vitest';
import { DEVICE_DEFS, FURNITURE_DEFS, OUTDOOR_DEFS, SAMPLE_DESIGNS, sampleDesign, wizardDesign, type DeviceEntity, type FurnitureEntity, type WizardOptions } from '@contain3r/model/v4';
import { entityRect, facing } from '@contain3r/geometry';
import { designSnapshot, hvacPlan, inferUse, withHvac } from '../src/index.js';

describe('refrigerant lines', () => {
  it('go around the courtyard, with the length of the way drawn', () => {
    const d = withHvac(sampleDesign('courtyard-six')!);
    const yard = designSnapshot(d).courtyards[0]!;
    // the yard less a strip along its walls
    const { minX, maxX, minY, maxY } = yard.bounds;
    const [x0, x1, y0, y1] = [minX + 1000, maxX - 1000, minY + 1000, maxY - 1000];
    const lines = hvacPlan(d).runs.filter((r) => r.system === 'lineset');
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) {
      let drawn = 0;
      l.pts.forEach((b, i) => {
        if (!i) return;
        const a = l.pts[i - 1]!;
        expect(Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), `${l.from} is square`).toBeLessThan(1);
        drawn += Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        const crosses = Math.max(a.x, b.x) > x0 && Math.min(a.x, b.x) < x1 && Math.max(a.y, b.y) > y0 && Math.min(a.y, b.y) < y1;
        expect(crosses, `${l.from} crosses the yard`).toBe(false);
      });
      expect(l.lengthMm).toBeGreaterThanOrEqual(Math.floor(drawn));
    }
  });
});

describe('walk-in closets', () => {
  const items = (...types: (keyof typeof FURNITURE_DEFS)[]) => types.map((type, i) => ({ id: `f${i}`, kind: 'furniture', type, levelId: 'g', cx: 0, cy: 0, rot: 0 }) as unknown as FurnitureEntity);
  it('closets and a dresser in a small room', () => {
    expect(inferUse(items('closet', 'dresser', 'closet'), 6.4e6, 2280, 2800)).toBe('closet');
  });
  it('not a larger room, which may be a bedroom without its bed, nor a dresser alone', () => {
    expect(inferUse(items('closet', 'dresser'), 11e6, 2280, 4800)).toBe('unassigned');
    expect(inferUse(items('dresser'), 6.4e6, 2280, 2800)).toBe('unassigned');
  });
  it('on the plan of a sample', () => {
    const r = designSnapshot(sampleDesign('spa-retreat')!).rooms;
    expect(r.some((q) => q.name === 'Closet')).toBe(true);
    expect(r.some((q) => q.name === 'Room')).toBe(false);
  });
});

describe('names of rooms in the samples', () => {
  const names = (id: string) => designSnapshot(sampleDesign(id)!).rooms.map((r) => r.name);
  it('the gym is one', () => {
    const r = designSnapshot(sampleDesign('gym-studio-four')!).rooms.find((q) => q.name === 'Gym');
    expect(r?.furniture.map((f) => f.type).sort()).toEqual(['loveseat', 'storageShelves']);
  });
  it('where stairs arrive is a landing, also with shelves; the small room behind an outside door upstairs is an entry', () => {
    for (const id of ['family-four-bedroom', 'large-residence', 'entertainer-two-storey', 'demonstration-home']) expect(names(id), id).toContain('Landing');
    expect(names('cantilever')).toContain('Entry');
  });
  it('no room of a sample is only a “Room”', () => {
    expect(SAMPLE_DESIGNS.flatMap((s) => names(s.id).filter((n) => /^Room\b/.test(n)).map((n) => `${s.id}: ${n}`))).toEqual([]);
  });
});

describe('the outdoor unit of a home with decks all around', () => {
  it('stands on the ground at the edge of a deck, clear of everything', () => {
    const o = { bedroomTypes: ['auto', 'auto'], porchKind: 'porch', porchWidth: 0, porchDepth: 8, rearDeck: true, rearKind: 'patio', rearWidth: 0, rearDepth: 20, sideDeck: 'both', storeys: 2 } as const;
    const d = withHvac(wizardDesign(o as unknown as Partial<WizardOptions>));
    const units = Object.values(d.entities).filter((e) => e.kind === 'device' && e.type === 'heatPump') as DeviceEntity[];
    expect(units.length).toBeGreaterThan(0);
    for (const u of units) {
      const [w, , deep] = DEVICE_DEFS.heatPump.size;
      const f = facing(u.rot);
      // its back is at its position
      const [x, y] = [u.cx + (f.x * deep) / 2, u.cy + (f.y * deep) / 2];
      const [hx, hy] = f.x ? [deep / 2, w / 2] : [w / 2, deep / 2];
      for (const e of Object.values(d.entities)) {
        const r = e.kind === 'container' || e.kind === 'outdoor' ? entityRect(d, e) : null;
        if (!r || e.levelId !== u.levelId || (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'roof')) continue;
        expect(x + hx <= r.minX || x - hx >= r.maxX || y + hy <= r.minY || y - hy >= r.maxY, `${u.id} and ${e.id}`).toBe(true);
      }
    }
  });
});
