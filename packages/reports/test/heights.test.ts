/** One set of heights, and supports in three classes (cost directive, sections 39 and 40). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { plumbingPlan, supportPlan } from '@contain3r/engine';
import { heights, postPlaces, supportClasses, supportText } from '../src/checks/heights.js';
import { drainSpace } from '../src/checks/drain-space.js';

const home = (c: Record<string, number> = {}): Design => { const d = structuredClone(sampleDesign('pinwheel-eight-c', new Date(0))!); d.conditions = Object.fromEntries(Object.entries(c).map(([k, value]) => [k, { value, source: 'own' }])) as never; return d; };
describe('heights', () => {
  it('the drain agrees with the page of the drains, and the frame with both', () => {
    const d = home({ floorFt: 12, gradeFt: 9, sewerFt: 6, sewerAwayFt: 48 });
    const h = heights(d)!;
    const s = drainSpace(d, plumbingPlan(d))!;
    const at = Object.fromEntries(h.rows.map((r) => [r.id, r.mm]));
    expect(at.frame! - at.drain!).toBeCloseTo(s.deepestMm, 6);
    expect(at.frame! - at.grade!).toBeCloseTo(s.spaceMm!, -1);
    expect(at.drain! - at.inlet!).toBeCloseTo(s.outside!.fallMm, -1);
    // 48 ft at 1/4 in a foot: 12 in
    expect(at.drain! - at.needed!).toBeCloseTo(12 * 25.4, 6);
    expect(h.rows.find((r) => r.id === 'grade')!.elevationFt).toBeCloseTo(9, 9);
    expect(h.missing).toEqual([]);
  });
  it('the lowest floor it names just works: no fall to spare, and none missing', () => {
    const need = heights(home({ floorFt: 12, gradeFt: 9, sewerFt: 8, sewerAwayFt: 48 }))!.needs;
    const run = need.find((n) => n.id === 'run')!;
    const d = home({ floorFt: run.floorFt, gradeFt: 9, sewerFt: 8, sewerAwayFt: 48 });
    const o = drainSpace(d, plumbingPlan(d))!.outside!;
    expect(Math.abs(o.fallMm - o.needMm)).toBeLessThanOrEqual(2);
    expect(heights(d)!.needs.find((n) => n.id === 'run')!.raiseMm).toBeCloseTo(0, 6);
    // half the slope over 48 ft saves 6 in
    expect((run.floorFt - need.find((n) => n.id === 'run-eighth')!.floorFt) * 12).toBeCloseTo(6, 6);
    const clear = heights(home({ floorFt: 12, gradeFt: 9 }))!.needs;
    expect(clear.map((n) => n.id)).toEqual(['clear']);
  });
  it('without entries the heights count from the floor, and what is missing is named', () => {
    const h = heights(home())!;
    expect(h.rows.every((r) => r.elevationFt === null)).toBe(true);
    expect(h.rows.find((r) => r.id === 'frame')!.mm).toBeLessThan(0);
    expect(h.needs).toEqual([]);
    expect(h.missing).toHaveLength(4);
  });
});
describe('supports', () => {
  it('posts at the ends of removed walls stand apart from every support counted', () => {
    const d = structuredClone(sampleDesign('pinwheel-eight-b', new Date(0))!);
    const posts = postPlaces(d);
    expect(posts.length).toBeGreaterThan(0);
    for (const p of posts) for (const k of supportPlan(d).points) expect(Math.hypot(p.x - k.x, p.y - k.y)).toBeGreaterThanOrEqual(400);
    expect(new Set(posts.map((p) => p.mark)).size).toBe(posts.length);
    const s = supportClasses(d);
    expect(s).toMatchObject({ preliminary: supportPlan(d).points.length, provisional: posts.length, engineered: null });
    expect(s.removed).toBeGreaterThan(0);
  });
  it('home C: whole walls of 40 ft taken out end on corners, which carry more; the count is not called enough', () => {
    const d = home();
    const s = supportClasses(d);
    expect(s).toMatchObject({ provisional: 0, removed: 7, engineered: null });
    expect(s.longestMm / 304.8).toBeCloseTo(40, 0);
    expect(s.loaded.length).toBeGreaterThanOrEqual(8);
    const t = supportText(d, (mm) => `${Math.round(mm / 304.8)} ft`).join(' ');
    expect(t).toContain('That many is not shown to be enough');
    expect(t).toContain('the longest over 40 ft');
  });
});
