import { expect, it } from 'vitest';
import { conditionProblems } from '../src/v4/index.js';

const at = (v: Record<string, number>) => conditionProblems(Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value, source: 'own' as const }])));
it('the height asked for above the flood elevation counts, once', () => {
  expect(at({ floorFt: 12.5, floodFt: 12 })).toEqual([]);
  expect(at({ floorFt: 12.5, floodFt: 12, freeboardFt: 1 })).toEqual(['The finished floor is 0.5 ft above the design flood elevation; 1 ft are asked for.']);
  expect(at({ floorFt: 13, floodFt: 12, freeboardFt: 1 })).toEqual([]);
  expect(at({ floorFt: 11, floodFt: 12, freeboardFt: 1 })).toEqual(['The finished floor is below the design flood elevation.']);
});
