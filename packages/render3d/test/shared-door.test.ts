/** A door in the wall two containers share, without a join: it goes through both walls, in the model and on foot. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type Entity } from '@contain3r/model/v4';
import { entityParts, partsContext } from '../src/parts.js';
import { indoorParts } from '../src/sense.js';

function pair(door: boolean): Design {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  const box = (id: string, cy: number) => ({ id, kind: 'container', levelId, spec: '20hc', cx: 0, cy, rot: 0, label: id }) as Entity;
  const open = (id: string, hostId: string, side: string) => ({ id, kind: 'opening', levelId, type: 'door', hostId, side, offsetMm: 3029, widthMm: 914, heightMm: 2032, sillMm: 0 }) as Entity;
  const es = [box('a', 0), box('b', 2438), open('front', 'a', 'N'), ...(door ? [open('between', 'b', 'N')] : [])];
  return { ...d, entities: Object.fromEntries(es.map((e) => [e.id, e])) };
}
/** steel and lining of a container in the doorway, at chest height */
const inTheWay = (d: Design, id: string) => entityParts(d, d.entities[id]!, 2896, partsContext(d)).filter((p) => 'sx' in p && Math.abs(p.cx) < 3100 && p.cx - p.sx / 2 < 0 && p.cx + p.sx / 2 > 0 && p.cz - p.sz / 2 < 1300 && p.cz + p.sz / 2 > 1140 && p.y0 < 1000 && p.y0 + p.sy > 1300);

describe('a door between two containers that touch', () => {
  it('cuts the wall of both', () => {
    for (const id of ['a', 'b']) {
      expect(inTheWay(pair(false), id).length, id).toBeGreaterThan(0);
      expect(inTheWay(pair(true), id), id).toEqual([]);
    }
  });
  it('one can walk through it', () => {
    expect(indoorParts(pair(true))).toHaveLength(1);
    expect(partsContext(pair(true)).leadsTo!('between')).toBe('a');
  });
});
