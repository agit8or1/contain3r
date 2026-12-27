/** Posts under porch roofs and balconies, and guards round upper decks (owner request 2026-12-27). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, levelElevationsMm, wizardDesign, type Design, type Entity, type OutdoorEntity } from '@contain3r/model/v4';
import { containerRect, entityRect, outdoorSupports, supportIndex } from '../src/index.js';

const design = (...es: Partial<Entity>[]): Design => {
  const d = emptyDesign('t', new Date(0));
  d.levels = [{ id: 'g', name: 'Ground' }, { id: 'u', name: 'Upper' }] as Design['levels'];
  for (const e of es) d.entities[e.id!] = e as Entity;
  return d;
};
const box = (id: string, levelId: string) => ({ id, levelId, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 }) as Partial<Entity>;
const item = (id: string, levelId: string, type: string, x0: number, x1: number, y0: number, y1: number) => ({ id, levelId, kind: 'outdoor', type, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rot: 0, widthMm: x1 - x0, depthMm: y1 - y0 }) as Partial<Entity>;
const of = (d: Design, id: string) => outdoorSupports(d, d.entities[id] as OutdoorEntity, supportIndex(d));

describe('posts and guards', () => {
  it('a porch roof has posts at its outer corners, from the deck to the roof, none at the wall', () => {
    const d = design(box('a', 'g'), item('p', 'g', 'porch', -1500, 1500, -3219, -1219), item('r', 'g', 'roofFlat', -1500, 1500, -3219, -1219));
    expect(of(d, 'r').posts).toEqual([{ x: -1430, y: -3149, y0: 150, y1: 2896 }, { x: 1430, y: -3149, y0: 150, y1: 2896 }]);
    expect(of(d, 'p')).toEqual({ posts: [], guards: [] });
  });
  it('a post between the corners steps aside for a front walk', () => {
    const walk = item('w', 'g', 'walkway', -533, 533, -9000, -3219);
    const roof = item('r', 'g', 'roofFlat', -3000, 3000, -3219, -1219);
    expect(of(design(box('a', 'g'), roof), 'r').posts.map((p) => p.x)).toContain(0);
    const xs = of(design(box('a', 'g'), roof, walk), 'r').posts.map((p) => p.x);
    expect(xs).toHaveLength(3);
    expect(xs.every((x) => Math.abs(x) > 533 + 70)).toBe(true);
  });
  it('a balcony stands on the ground or the deck under it, with a guard on its three open edges', () => {
    const b = item('b', 'u', 'deck', -1500, 1500, -3219, -1219);
    const s = of(design(box('a', 'g'), box('c', 'u'), b), 'b');
    expect(s.posts.map((p) => [p.y0, p.y1])).toEqual([[-2896, 0], [-2896, 0]]);
    expect(s.guards).toHaveLength(3);
    expect(s.guards.some((g) => g.y1 === -1219 && g.y2 === -1219)).toBe(false);
    expect(of(design(box('a', 'g'), box('c', 'u'), b, item('p', 'g', 'deck', -2000, 2000, -4000, -1219)), 'b').posts[0]!.y0).toBe(150 - 2896);
  });
  it('a deck on a container roof has a guard and no posts; stairs leave a gap', () => {
    const deck = item('b', 'u', 'deck', -6000, 6000, -1219, 1219);
    const s = of(design(box('a', 'g'), deck), 'b');
    expect(s.posts).toEqual([]);
    expect(s.guards).toHaveLength(4);
    expect(of(design(box('a', 'g'), deck, item('s', 'g', 'stairs', 0, 1200, 1219, 4000)), 'b').guards).toHaveLength(5);
  });
  it('a roof over the containers has no posts', () => expect(of(design(box('a', 'g'), item('r', 'g', 'roofPitched', -6400, 6400, -1500, 1500)), 'r').posts).toEqual([]));
  it('in a wizard home no post stands in a container or on the front walk', () => {
    const d = wizardDesign({ storeys: 3, balcony: 'both', balconyWidth: 0, porchKind: 'porch', porchWidth: 0, rearDeck: true, rearKind: 'porch', sideDeck: 'both', sideKind: 'porch', yard: ['walkway'] });
    const ix = supportIndex(d);
    const elev = levelElevationsMm(d);
    let n = 0;
    for (const e of Object.values(d.entities)) {
      if (e.kind !== 'outdoor') continue;
      const li = d.levels.findIndex((l) => l.id === e.levelId);
      for (const p of outdoorSupports(d, e, ix).posts) {
        n++;
        for (const x of Object.values(d.entities)) {
          const r = x.kind === 'container' ? containerRect(x) : x.kind === 'outdoor' && x.type === 'walkway' ? entityRect(d, x)! : null;
          if (!r || !(p.x > r.minX && p.x < r.maxX && p.y > r.minY && p.y < r.maxY)) continue;
          const at = elev[d.levels.findIndex((l) => l.id === x.levelId)]!;
          expect(elev[li]! + p.y0, `${e.id} in ${x.id}`).toBeGreaterThan(at);
        }
      }
    }
    expect(n).toBeGreaterThan(10);
  });
});
