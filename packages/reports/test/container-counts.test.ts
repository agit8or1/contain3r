/** How many containers: the best plan for each number, and a reason (directive of 2026-12-31, section 81). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { optimizeDesign } from '../src/index.js';

const NOW = new Date(0);
describe('the number of containers', () => {
  const home = sampleDesign('courtyard-six', NOW)!;
  const r = optimizeDesign(home, {}, { counts: true });
  it('one plan for each number near that of the design, fewest first, each whole and with every room', () => {
    const n = r.plans.map((p) => p.traits.counts.containers);
    expect(n.length).toBeGreaterThan(2);
    expect(n).toEqual([...new Set(n)].sort((a, b) => a - b));
    for (const p of r.plans) {
      expect(p.name.startsWith(`${p.traits.counts.containers} containers, `)).toBe(true);
      expect(validateDesign(p.next).ok, p.name).toBe(true);
      for (const k of ['bedrooms', 'bathrooms'] as const) expect(p.traits.counts[k], p.name).toBeGreaterThanOrEqual(r.base.traits.counts[k]);
      expect(p.problems.critical).toBeLessThanOrEqual(r.base.problems.critical);
    }
  });
  it('recommends one with what gets better and what it gives up; a lost courtyard is said first', () => {
    expect(r.advice).toMatch(/^Recommended: \d+ containers \(.+\)\. .* instead of /);
    for (const p of r.plans.filter((x) => !x.traits.courtyard)) expect(p.worse[0]).toBe('No courtyard: your design has one');
    expect(r.figures!.length).toBeGreaterThan(3);
  });
  it('keeps to a number that was asked for, and says so', () => {
    const d: Design = { ...home, intent: { needs: { containers: { want: 6, must: true } } } as Design['intent'] };
    const own = optimizeDesign(d, {}, { counts: true });
    expect(own.plans).toEqual([]);
    expect(own.advice).toContain('You asked for 6 containers');
  });
  it('recommends the design itself when no other number is better, and gives the reason for each number without a plan', () => {
    const own = optimizeDesign(sampleDesign('townhouse', NOW)!, {}, { counts: true });
    expect(own.advice).toMatch(/^Your 2 containers are recommended/);
    expect(own.fewer).toMatch(/^No plan with 1: /);
  });
});
