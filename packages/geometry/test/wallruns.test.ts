/** Stretches of wall beside doors that go through the walls of two containers. */
import { expect, it } from 'vitest';
import { emptyDesign, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { wallRuns } from '../src/wallruns.js';

it('a door from one container into the next cuts the wall of both', () => {
  const base = emptyDesign('Two');
  const L = base.levels[0]!.id;
  const box = (id: string, cy: number) => ({ id, levelId: L, kind: 'container' as const, spec: '20hc' as const, cx: 0, cy, rot: 0 as const });
  const door = { id: 'd', levelId: L, kind: 'opening', type: 'door', hostId: 'a', side: 'S', offsetMm: 2000, widthMm: 900, heightMm: 2032, sillMm: 0 } as OpeningEntity;
  const d = { ...base, entities: { a: box('a', 0), b: box('b', 2438), d: door } } as unknown as Design;
  const along = (id: string, rot: number) => wallRuns(d, L).filter((r) => r.hostId === id && r.rot === rot);
  // the south face of a and the north face of b, each in two pieces that end at the door
  for (const rs of [along('a', 0), along('b', 180)]) {
    expect(rs).toHaveLength(2);
    expect(rs.some((r) => r.toDoor === 'd') && rs.some((r) => r.fromDoor === 'd')).toBe(true);
  }
  // the far wall of b is whole
  expect(along('b', 0)).toHaveLength(1);
});
