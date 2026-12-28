/** A laundry closet: machines behind folding doors, used from the hall in front (directive R2 2026-12-27, sections 21 and 28). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type OpeningType } from '@contain3r/model/v4';
import { walkingRoutes } from '@contain3r/render3d';
import { findings } from '../src/index.js';

const ends = ['laundry'] as const;
/** one 40 ft box: a bed at one end; at the other a closet 1 m deep across the box, with a door of the given kind */
function home(type: OpeningType, o: { gap?: number; before?: boolean } = {}): Design {
  const d = emptyDesign('closet');
  d.levels = [{ id: 'g', name: 'Ground' }];
  const put = (e: object) => void (d.entities[(e as { id: string }).id] = { levelId: 'g', ...e } as never);
  put({ id: 'c', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 });
  put({ id: 'bed', kind: 'furniture', type: 'bedTwin', cx: -5000, cy: -600, rot: 0 });
  put({ id: 'way', kind: 'opening', type: 'door', hostId: 'c', side: 'N', offsetMm: 6096, widthMm: 914, heightMm: 2032, sillMm: 0 });
  // washer and dryer against the east end, their fronts to the west
  put({ id: 'washer', kind: 'furniture', type: 'washer', cx: 5500, cy: -380, rot: 270 });
  put({ id: 'dryer', kind: 'furniture', type: 'dryer', cx: 5500, cy: 380, rot: 270 });
  const x = 5500 - 390 - 51 - (o.gap ?? 40);
  put({ id: 'front', kind: 'wall', type: 'interior', x1: x, y1: -1219, x2: x, y2: 1219, thicknessMm: 102 });
  put({ id: 'doors', kind: 'opening', type, hostId: 'front', side: 'N', offsetMm: 1219, widthMm: 1600, heightMm: 2032, sillMm: 0 });
  if (o.before) put({ id: 'sofa', kind: 'furniture', type: 'sofa', cx: x - 600, cy: 0, rot: 270 });
  return d;
}
const about = (d: Design) => findings(d).filter((x) => /^items\.(no-room|before-opening)/.test(x.rule) && x.ids.some((i) => ['washer', 'dryer', 'doors'].includes(i))).map((x) => x.text);

describe('a laundry closet', () => {
  it.each(['bifoldDoor', 'barnDoor', 'slidingDoor'] as const)('behind a %s is used from the room in front: no problem, and a way to it', (type) => {
    const d = home(type);
    expect(about(d)).toEqual([]);
    const [r] = walkingRoutes(d, undefined, ends);
    expect(r!.points).not.toBeNull();
    expect(r!.outdoors).toBe(false);
  });
  it('still is a problem behind a hinged door, behind a wall without a door, and when something stands in front', () => {
    expect(about(home('door')).length).toBeGreaterThan(0);
    const shut = home('bifoldDoor');
    delete shut.entities.doors;
    expect(about(shut).length).toBeGreaterThan(0);
    expect(about(home('bifoldDoor', { before: true })).length).toBeGreaterThan(0);
  });
  it('is no closet when someone has to go in and cannot', () => {
    expect(about(home('bifoldDoor', { gap: 400 })).length).toBeGreaterThan(0);
  });
});
