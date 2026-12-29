/** A fresh air unit (directive 2026-12-27 part 2, section 10.5): two ducts to outdoors, the intake away from what is blown out. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, validateDesign, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { equipment, hvacPlan } from '@contain3r/engine';
import { findings, planCost } from '../src/index.js';

const dev = (d: Design, id: string, type: DeviceEntity['type'], cx: number, more: Partial<DeviceEntity> = {}) => { d.entities[id] = { id, levelId: d.levels[0]!.id, kind: 'device', type, cx, cy: 0, rot: 0, heightMm: 0, ...more }; };
const home = (): Design => {
  const d = emptyDesign('air');
  d.entities.c = { id: 'c', levelId: d.levels[0]!.id, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  dev(d, 'fa', 'freshAir', 0);
  return d;
};
const ends = (d: Design) => hvacPlan(d).ends.filter((e) => e.mark === 'FA1');

describe('fresh air unit', () => {
  it('blows out through the nearest wall and takes in through another, at least 10 ft away where there is one', () => {
    const d = home();
    const [out, into] = [ends(d).find((e) => e.what === 'exhaust')!, ends(d).find((e) => e.what === 'intake')!];
    expect(into.fromExhaustMm).toBeGreaterThanOrEqual(3048);
    expect(Math.hypot(out.at.x - into.at.x, out.at.y - into.at.y)).toBeCloseTo(into.fromExhaustMm!, 0);
    expect(hvacPlan(d).totals.map((t) => t.system).sort()).toEqual(['exhaust', 'intake']);
    expect(findings(d).some((x) => x.rule === 'hvac.intake')).toBe(false);
  });
  it('says so when every wall is near an exhaust', () => {
    const d = home();
    // fans that blow out at both ends and along both long walls
    for (const [i, x] of [-5500, -3000, 0, 3000, 5500].entries()) for (const rot of [0, 90, 180, 270] as const) dev(d, `f${i}${rot}`, 'exhaustFan', x, { outRot: rot });
    const x = findings(d).find((q) => q.rule === 'hvac.intake')!;
    expect(x.ids).toEqual(['fa']);
    expect(x.text).toMatch(/^FA1 would take in outside air/);
  });
  it('is equipment, is saved, and its price is said to be missing', () => {
    const d = home();
    expect(equipment(d).find((e) => e.id === 'fa')!.air).toMatch(/Two ducts/);
    const v = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(v.ok && v.design.entities.fa).toBeTruthy();
    expect(JSON.stringify(planCost(d))).toMatch(/Fresh air unit/);
  });
});
