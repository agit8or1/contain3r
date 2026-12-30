import { expect, it } from 'vitest';
import { designFacts } from '../src/checks/facts.js';
import { fiveSideHome, TARGETS_SQFT as T } from './five-side-home.js';

it('the home of the directive has its five containers and all its rooms', () => {
  const d = fiveSideHome();
  const f = designFacts(d);
  expect(Object.values(d.entities).filter((e) => e.kind === 'container')).toHaveLength(5);
  const n = (kind: string) => f.rooms.filter((r) => r.kind === kind).length;
  expect([n('bedroom'), n('bathroom')]).toEqual([3, 2]);
  expect(f.rooms.map((r) => r.name)).toEqual(expect.arrayContaining(['Theater', 'Laundry', 'Great room', 'Primary bedroom']));
  // the targets are for about the floor there is
  const sum = Object.values(T).reduce((a, b) => a + b, 0) + T.secondaryBedroom;
  const net = f.rooms.reduce((a, r) => a + r.areaMm2, 0) / 92_903.04;
  expect(Math.abs(sum / net - 1)).toBeLessThan(0.05);
});
