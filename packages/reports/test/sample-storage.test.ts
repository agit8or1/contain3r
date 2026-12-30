/** Pantries and closets drawn in the samples: they bring no new problem, and the living room of the wizard faces its screen. */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, furnitureFront, sampleDesign, wizardDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { findings } from '../src/checks/findings.js';
import { newProblems } from '../src/checks/correct.js';
import { FIVE_SIDE } from './five-side-home.js';

const all = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) });

describe('storage in the samples', () => {
  const drawn = SAMPLE_DESIGNS.map((s) => s.id).filter((id) => Object.keys(sampleDesign(id)!.entities).some((k) => k.startsWith('kept-')));
  it('is drawn in most of them', () => expect(drawn.length).toBeGreaterThanOrEqual(28));
  it.each(drawn)('%s: nothing new is wrong with it', (id) => {
    const d = sampleDesign(id, new Date(0))!;
    const before: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([k]) => !k.startsWith('kept-'))) };
    expect(newProblems(all(before), all(d)).map((x) => `${x.rule}: ${x.text}`)).toEqual([]);
  });
});

describe('the sofa', () => {
  it.each([3, 4, 5, 6])('faces the television in %i containers, across a fitting distance', (containers) => {
    const more = containers === 3 ? { bedrooms: 2, bathrooms: 1, theater: 0 } : containers === 4 ? { theater: 0 } : containers === 6 ? { bedrooms: 4 } : {};
    const d = wizardDesign({ ...FIVE_SIDE, containers, ...more } as Parameters<typeof wizardDesign>[0], new Date(0));
    const one = (t: string) => Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === t)!;
    const [sofa, tv] = [one('sofa'), one('tvStand')];
    const [a, b] = [furnitureFront(sofa.type, sofa.rot), furnitureFront(tv.type, tv.rot)];
    expect([a.x + b.x, a.y + b.y]).toEqual([0, 0]);
    const far = Math.abs((sofa.cx - tv.cx) * a.x + (sofa.cy - tv.cy) * a.y);
    expect(far).toBeGreaterThan(2000);
    expect(far).toBeLessThan(4500);
    expect(Math.abs((sofa.cx - tv.cx) * a.y + (sofa.cy - tv.cy) * a.x)).toBeLessThan(300);
  });
});
