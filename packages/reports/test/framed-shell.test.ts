/** Containers against a framed shell (cost directive, section 23). */
import { describe, expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { planCost } from '../src/costs.js';
import { scopeLines } from '../src/costing/scopes.js';
import { SHELL_SCOPES, FRAMED_SHELL, compareSystems } from '../src/costing/systems.js';
import { steelImpact } from '../src/checks/steel.js';

const home = (id: string) => sampleDesign(id, new Date(0))!;
describe('the shell in containers and framed', () => {
  it.each(['pinwheel-eight-c', 'two-bedroom', 'townhouse'])('%s: the container side is the estimate itself, each part once', (id) => {
    const d = home(id);
    const c = planCost(d);
    const x = compareSystems(d, c)!;
    const shell = scopeLines(c).filter((l) => SHELL_SCOPES.includes(l.id)).reduce((t, l) => t + (l.cents ?? 0), 0);
    expect(x.containerCents).toBe(shell);
    expect(x.lines.reduce((t, l) => t + l.framedCents, 0)).toBe(x.framedCents);
    expect(x.containerLowCents).toBeLessThanOrEqual(x.containerCents);
    expect(x.framedLowCents).toBeLessThan(x.framedCents);
  });
  it('the survey’s own sums: framing $70,897 of its $70,982, for 2,647 sq ft', () => {
    // its lines H to K; the rest is “other”
    expect(FRAMED_SHELL.framing.dollars).toBe(70_897);
    const d = home('pinwheel-eight-c');
    const c = planCost(d);
    expect(compareSystems(d, c)!.lines[1]!.framedCents / 100 / c.grossSf).toBeCloseTo(70_897 / 2647, 2);
  });
  it('points at the containers that lost half of their walls, and only at those', () => {
    const x = compareSystems(home('pinwheel-eight-c'))!;
    expect(x.parts.map((p) => p.name)).toEqual(expect.arrayContaining(['West wing, yard side', 'North wing, yard side']));
    expect(x.parts.every((p) => p.share >= 0.5 && p.share <= 1)).toBe(true);
    expect(compareSystems(home('townhouse'))!.parts).toEqual([]);
    expect(steelImpact(home('townhouse')).share).toBeLessThan(0.1);
  });
  it('neither way always wins: overlapping ranges are said to be open', () => {
    const t = compareSystems(home('townhouse'))!;
    expect(t.open).toBe(true);
    expect(t.containerCents).toBeLessThan(t.framedCents);
    expect(compareSystems(home('pinwheel-eight-c'))!.containerCents).toBeGreaterThan(compareSystems(home('pinwheel-eight-c'))!.framedCents);
  });
  it('no container, no comparison', () => expect(compareSystems({ ...home('townhouse'), entities: {} })).toBeNull());
});
