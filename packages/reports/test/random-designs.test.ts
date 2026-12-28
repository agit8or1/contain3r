/**
 * What Auto-Correct does to designs made at random (section 29). A few on every run; RANDOM_DESIGNS=1000 for the
 * long run before a release, RANDOM_FROM to start at another seed, RANDOM_SHARD=2/6 for a part of them. A seed
 * that ever failed stays in FAILED for good.
 */
import { describe, expect, it } from 'vitest';
import { misdeeds } from './misdeeds.js';
import { randomDesign } from './random-designs.js';

const COUNT = Number(process.env.RANDOM_DESIGNS ?? 24);
const FROM = Number(process.env.RANDOM_FROM ?? 1);
const [PART, PARTS] = (process.env.RANDOM_SHARD ?? '1/1').split('/').map(Number) as [number, number];
const FAILED: readonly number[] = [];

const seeds = [...FAILED, ...Array.from({ length: COUNT }, (_, i) => FROM + i).filter((s) => s % PARTS === PART - 1)];
describe('Auto-Correct on designs made at random', () => {
  it('the same seed is the same design', () => {
    for (const s of [1, 2, 3]) expect(JSON.stringify(randomDesign(s).design.entities)).toBe(JSON.stringify(randomDesign(s).design.entities));
  });
  it.each(seeds)('seed %i', (seed) => {
    const { design, how } = randomDesign(seed);
    expect(misdeeds(design, seed % 4 === 0 || FAILED.includes(seed)), how.join(', ')).toEqual([]);
  }, 180_000);
});
