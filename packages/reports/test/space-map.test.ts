/** Colours of the floor, and improvements taken one by one (space-planning directive 2026-12-28, sections 18 to 20). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { HEAT, HEATS, choosingSpace, spaceComparison, spaceFalls, spaceRows, stepsAt, findings, finishHome, improvingSpace, spaceMap, spaceOverlay, type SpaceChoice, type SpacePlan } from '../src/index.js';
import { newProblems } from '../src/checks/correct.js';

const NOW = new Date(0);
const run = <T,>(g: Generator<string, T>): T => { for (;;) { const s = g.next(); if (s.done) return s.value; } };

describe('colours of the floor', () => {
  it('every sample: each part of the floor once, a colour, a letter and a reason for each', () => {
    expect(new Set(HEATS.map((h) => HEAT[h].mark)).size).toBe(HEATS.length);
    for (const { id } of SAMPLE_DESIGNS) {
      const d = sampleDesign(id, NOW)!;
      const m = spaceMap(d);
      expect(HEATS.reduce((n, h) => n + m.sums[h], 0), id).toBeCloseTo(m.totalMm2, -3);
      expect(new Set(m.areas.map((a) => a.id)).size, id).toBe(m.areas.length);
      for (const a of m.areas) {
        expect(a.title.length && a.about.length, `${id} ${a.id}`).toBeTruthy();
        expect(a.areaMm2).toBeGreaterThan(0);
        expect(d.levels.some((l) => l.id === a.levelId)).toBe(true);
      }
      const o = spaceOverlay(d, m, new Set(HEATS));
      expect(o.parts.every((p) => p.mark && p.boxes.every((b) => b.hx > 0 && b.hy > 0 && Number.isFinite(b.z0)))).toBe(true);
    }
  });
  it('what cannot work is red over what it stands on, and links to its finding', () => {
    const b = new SampleBuilder('Clash', ['Ground'], NOW);
    b.box('a', 0, '40hc', 0, 0, 'Box');
    const d: Design = { ...b.d, entities: { ...b.d.entities } };
    const at = (id: string, cx: number) => (d.entities[id] = { id, levelId: d.levels[0]!.id, kind: 'furniture', type: 'sofa', cx, cy: 0, rot: 0 });
    at('s1', 0);
    at('s2', 300);
    const list = findings(d);
    const m = spaceMap(d, list);
    const red = m.areas.filter((a) => a.heat === 'bad');
    expect(red.length).toBeGreaterThan(0);
    expect(red.every((a) => list.some((x) => x.id === a.findingId) && !a.counted)).toBe(true);
    expect(m.sums.bad).toBe(0);
    const o = spaceOverlay(d, m, new Set(['bad']), red[0]!.id);
    expect(o.parts.map((p) => p.color)).toEqual(red.map(() => HEAT.bad.color));
    expect(o.selected).toEqual([red[0]!.id]);
    // drawn last, so that a click finds it
    expect(spaceOverlay(d, m, new Set(HEATS)).parts.at(-1)!.id).toBe(red.at(-1)!.id);
  });
  it('a room left open on purpose is grey, and its floor no longer counts as unused', () => {
    const d = SAMPLE_DESIGNS.map((s) => sampleDesign(s.id, NOW)!).find((x) => spaceMap(x).areas.some((a) => a.heat === 'spare'))!;
    const m = spaceMap(d);
    const a = m.areas.find((x) => x.heat === 'spare')!;
    const kept = spaceMap({ ...d, space: { open: [a.room!.key] } });
    expect(kept.areas.filter((x) => x.room?.key === a.room!.key && x.heat === 'spare')).toEqual([]);
    expect(kept.sums.left).toBeGreaterThan(0);
  });
});

describe('improvements one by one', () => {
  const d = finishHome(wizardDesign({ layout: 'side', bedrooms: 3, bathrooms: 2 } as never, NOW), { electrical: true, hvac: true, space: false }).design;
  let plan: SpacePlan;
  it('each step says what it changes and costs, and the design given stays as it was', () => {
    const before = JSON.stringify(d);
    plan = run(improvingSpace(d));
    expect(JSON.stringify(d)).toBe(before);
    expect(plan.steps.length).toBeGreaterThan(0);
    for (const s of plan.steps) {
      expect(s.to).toBeGreaterThan(s.from);
      expect(Number.isFinite(s.cents)).toBe(true);
    }
    expect(plan.now.score.value!).toBeGreaterThan(plan.was.score.value!);
  }, 180_000);
  it('all of them give a design as good as the plan; none gives the design itself', () => {
    const all = run(choosingSpace(plan, new Set(plan.steps.map((_, i) => i))));
    expect(all.skipped).toEqual([]);
    expect(all.now.score.value!).toBeCloseTo(plan.now.score.value!, 0);
    const none = run(choosingSpace(plan, new Set()));
    expect(none.next).toBe(d);
    expect(none.cents).toBe(0);
  }, 120_000);
  it('any one alone is taken without a new problem, or left out with the reason', () => {
    const list = findings(d);
    for (const i of plan.steps.keys()) {
      const c: SpaceChoice = run(choosingSpace(plan, new Set([i])));
      if (c.skipped.length) expect(c.skipped[0]!.why.length).toBeGreaterThan(10);
      else expect(newProblems(list, findings(c.next))).toEqual([]);
    }
  }, 180_000);
  it('a step is found by the floor it changes, and nowhere else', () => {
    const L = d.levels[0]!.id;
    const all = [{ minX: -1e6, maxX: 1e6, minY: -1e6, maxY: 1e6 }];
    expect(stepsAt(plan.steps, L, all)).toEqual(plan.steps.map((_, i) => i));
    expect(stepsAt(plan.steps, L, [{ minX: 9e5, maxX: 1e6, minY: 9e5, maxY: 1e6 }])).toEqual([]);
    expect(stepsAt(plan.steps, 'another floor', all)).toEqual([]);
  });
  it('on paper: every change with its answer, the same measures as in the dialog, a plan of each floor twice', () => {
    const wanted = new Set([0]);
    const c = run(choosingSpace(plan, wanted));
    const doc = spaceComparison(plan, wanted, c, { meta: [], pictures: true });
    expect(doc.sections[0]!.table!.rows).toHaveLength(plan.steps.length);
    expect(doc.sections[0]!.table!.rows.slice(1).every((r) => r[2] === 'left out')).toBe(true);
    // a part that falls is said in words, whatever the total does; a small fall is not
    const lower = (by: number) => ({ ...plan.was, score: { ...plan.was.score, value: 100, parts: plan.was.score.parts.map((p, i) => (i === first ? { ...p, value: p.value! - by } : p)) } });
    const first = plan.was.score.parts.findIndex((p) => p.value !== null && p.value > 30);
    expect(spaceFalls(plan.was, plan.was)).toEqual([]);
    expect(spaceFalls(plan.was, lower(5))).toEqual([]);
    expect(spaceFalls(plan.was, lower(25))).toEqual([expect.stringMatching(/: from \d+ to \d+$/)]);
    expect(JSON.stringify(spaceComparison(plan, wanted, { ...c, now: lower(25) }, { meta: [], pictures: false }))).toContain('Gets worse with the changes');
    const rows = spaceRows(plan.was, c.now, d.units);
    expect(doc.sections[1]!.table!.rows).toHaveLength(rows.length + 1);
    expect(rows.find((r) => r.role === 'turn')!.was).toMatch(/^\d+ of \d+$/);
    expect(doc.sections.flatMap((s) => s.figures ?? []).map((f) => f.ref)).toEqual(['was-1', 'was-3d', 'now-1', 'now-3d']);
  }, 60_000);
});
