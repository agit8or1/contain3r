/** Owner's brief 2026-12-30, section 7: a room left open on purpose stays open, whatever is corrected or improved around it. */
import { describe, expect, it } from 'vitest';
import { designSnapshot } from '@contain3r/engine';
import { wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { correctAll } from '../src/checks/correct-all.js';
import { finishHome, recover, spaceMap } from '../src/index.js';

const drawn: Design = finishHome(wizardDesign({ layout: 'side', storeys: 1, bedrooms: 2, bathrooms: 1 } as WizardOptions, new Date(0)), { electrical: true, hvac: true, space: false }).design;
/** the room most people sit in, with the dining and kitchen where they are one */
const largest = (d: Design) => [...designSnapshot(d).rooms].filter((r) => r.use !== 'bedroom').sort((a, b) => b.usableMm2 - a.usableMm2)[0]!;
const room = largest(drawn);
const home: Design = { ...drawn, space: { ...drawn.space, open: [room.key] } };

const stays = (next: Design) => {
  const now = largest(next);
  // no wall through it, and nothing put in to fill it
  expect(now.usableMm2).toBeGreaterThan(room.usableMm2 * 0.98);
  expect(now.furniture.length).toBeLessThanOrEqual(room.furniture.length);
  // it is still known as left open, also where a wall beside it moved
  expect(next.space?.open).toContain(now.key);
  expect(spaceMap(next).sums.left).toBeGreaterThan(0);
};

describe('a room left open on purpose', () => {
  it('is known as such at the start', () => stays(home));
  it('Auto-Correct leaves it open', () => stays(correctAll(home, { allowAsks: true }).next), 120_000);
  it('the search for better use of the floor leaves it open', () => stays(recover(home).next), 120_000);
});
