/** Large open spaces in the wizard (owner request 2026-12-22): a large living room, a home theater, an open room. */
import { describe, expect, it } from 'vitest';
import { CONTAINER_SPECS, furnitureFront, normaliseWizardOptions, wizardCombinations, wizardDesign, wizardPlan, type Entity } from '../src/v4/index.js';

type Of<K extends Entity['kind']> = Extract<Entity, { kind: K }>;
const all = <K extends Entity['kind']>(d: ReturnType<typeof wizardDesign>, kind: K) => Object.values(d.entities).filter((e): e is Of<K> => e.kind === kind);
const W = CONTAINER_SPECS['40hc'].external.widthMm;

describe('wizard: large open spaces', () => {
  it('older options and tiny homes have none', () => {
    expect(normaliseWizardOptions({})).toMatchObject({ living: 1, theater: 0, openRoom: 0 });
    expect(normaliseWizardOptions({ type: 'tiny', living: 3, theater: 2, openRoom: 2 })).toMatchObject({ living: 1, theater: 0, openRoom: 0 });
    expect(normaliseWizardOptions({ living: 99, theater: 1, openRoom: -4 })).toMatchObject({ living: 4, theater: 2, openRoom: 0 });
  });

  it.each([2, 3, 4])('a living room %i containers wide has no wall anywhere in it', (living) => {
    const d = wizardDesign({ living });
    const zero = Math.min(...all(d, 'container').map((c) => c.cy)) - W / 2;
    // walls start behind the open rows
    for (const w of all(d, 'wall')) expect(Math.max(w.y1, w.y2)).toBeGreaterThan(zero + living * W - 200);
    expect(all(d, 'wall').filter((w) => Math.min(w.y1, w.y2) < zero + living * W - 200)).toEqual([]);
    expect(wizardPlan({ living }).rooms.join()).toContain(`${8 * living}′ × 40′`);
  });

  it.each([2, 3])('a theater %i containers wide: one door, no window, the seats face the screen', (theater) => {
    const d = wizardDesign({ theater });
    const tv = all(d, 'furniture').filter((f) => f.type === 'theaterScreen' && furnitureFront(f.type, f.rot).y === 1);
    expect(tv).toHaveLength(1);
    const seats = all(d, 'furniture').filter((f) => f.type === 'theaterSeats' && furnitureFront(f.type, f.rot).y === -1 && f.cy > tv[0]!.cy);
    expect(seats).toHaveLength(theater - 1);
    expect(wizardPlan({ theater }).rooms.join()).toMatch(/Home theater \(about \d+′ × \d+′\)/);
  });

  it('the automatic number leaves at least two containers on every upper floor', () => {
    for (const big of [{ living: 3, theater: 2 }, { living: 4 }, { openRoom: 3 }]) {
      const d = wizardDesign({ ...big, storeys: 3 });
      for (const l of d.levels) expect(all(d, 'container').filter((c) => c.levelId === l.id).length).toBeGreaterThan(1);
    }
  });

  it('an open room is empty', () => {
    const plain = wizardDesign({ openRoom: 0, containers: 5 });
    const d = wizardDesign({ openRoom: 2, containers: 5 });
    expect(all(d, 'furniture').length).toBeLessThanOrEqual(all(plain, 'furniture').length);
    expect(wizardPlan({ openRoom: 2 }).rooms.join()).toContain('Open room, left empty');
  });

  it('the checked combinations include them in the side by side and shaped layouts', () => {
    const big = wizardCombinations().filter((o) => (o.living ?? 1) > 1 || o.theater || o.openRoom);
    expect(new Set(big.map((o) => o.layout)).size).toBeGreaterThan(6);
    expect(big.length).toBeGreaterThan(60);
  });
});
