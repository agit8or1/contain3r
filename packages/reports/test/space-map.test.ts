/** Colours of the floor, and improvements taken one by one (space-planning directive 2026-12-28, sections 18 to 20). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, sampleDesign, validateDesign, wizardDesign, type Design, type FurnitureEntity, type OpeningEntity, type WallEntity } from '@contain3r/model/v4';
import { intersectionArea, openingPlacement } from '@contain3r/geometry';
import { CHANGE_KINDS, HEAT, HEATS, HEATS_FIRST, SPACE_LEVELS, choosingSpace, spaceComparison, spaceFalls, spaceRows, stepsAt, findings, finishHome, improvingSpace, spaceMap, spaceOverlay, type SpaceChoice, type SpacePlan } from '../src/index.js';
import { corrections, newProblems } from '../src/checks/correct.js';
import { countChanges, homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import old from './fixtures/homes-build-100.json' with { type: 'json' };
import { drawnBefore } from './drawn-before.js';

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
    const red = m.areas.filter((a) => a.heat === 'bad' && !a.counted);
    expect(red.length).toBeGreaterThan(0);
    expect(red.every((a) => list.some((x) => x.id === a.findingId) && !a.counted)).toBe(true);
    // only corners nobody can use are part of the sum
    expect(m.sums.bad).toBeCloseTo(m.areas.filter((a) => a.heat === 'bad' && a.counted).reduce((n, a) => n + a.areaMm2, 0), 0);
    const o = spaceOverlay(d, m, new Set(['bad']), red[0]!.id);
    expect(new Set(o.parts.map((p) => p.color))).toEqual(new Set([HEAT.bad.color]));
    expect(red.every((a) => o.parts.some((p) => p.id === a.id))).toBe(true);
    expect(o.selected).toEqual([red[0]!.id]);
    // drawn last, so that a click finds it
    expect(spaceOverlay(d, m, new Set(HEATS)).parts.at(-1)!.id).toBe(red.at(-1)!.id);
  });
  it('room to use things lies over the floor, is in no sum and is not shown at first; one room can be shown alone', () => {
    const d = sampleDesign('two-bedroom', NOW)!;
    const m = spaceMap(d);
    const use = m.areas.filter((a) => a.heat === 'use');
    // coloured only where there is floor
    const floor = designFacts(d).rooms;
    for (const a of use) {
      const r = floor.find((q) => q.room.key === a.room!.key)!;
      const on = (r.finished?.rects ?? r.room.rects).reduce((n, q) => n + a.rects.reduce((k, x) => k + intersectionArea(x, q), 0), 0);
      expect(on / a.areaMm2, a.title).toBeGreaterThan(0.98);
    }
    expect(use.length).toBeGreaterThan(10);
    expect(use.every((a) => !a.counted && a.room && a.title.includes(': '))).toBe(true);
    expect(m.sums.use).toBe(0);
    expect(HEATS_FIRST).not.toContain('use');
    const key = use[0]!.room!.key;
    const one = spaceOverlay(d, m, new Set(HEATS), null, key).parts.map((p) => p.id);
    expect(one.length).toBeGreaterThan(0);
    expect(one.every((id) => m.areas.find((a) => a.id === id)!.room!.key === key)).toBe(true);
    expect(m.account.map((a) => a.levelId)).toEqual(m.shares.map((x) => x.levelId));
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
  // the plan with a room in each container leaves floor to gain; the one with its water in the middle has none left
  const d = finishHome(wizardDesign({ layout: 'side', bedrooms: 3, bathrooms: 2, steel: 'keep' } as never, NOW), { electrical: true, hvac: true, space: false }).design;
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

describe('Auto-Correct and improve, in one run', () => {
  const run2 = <T,>(g: Generator<string, T>, stopAt = Infinity): { value: T; said: string[] } => {
    const said: string[] = [];
    let s = g.next();
    while (!s.done) {
      said.push(s.value);
      s = (g.next as (x: boolean) => typeof s)(said.length >= stopAt);
    }
    return { value: s.value, said };
  };
  // a chair in a doorway: a problem; and rooms that are small
  const d = structuredClone(sampleDesign('three-bedroom', new Date(0))!);
  const door = Object.values(d.entities).find((e) => e.kind === 'opening' && /door$/i.test(e.type) && d.entities[e.hostId!]?.kind === 'wall')!;
  const at = openingPlacement(door as OpeningEntity, d.entities[(door as OpeningEntity).hostId!] as WallEntity)!.center;
  d.entities.stray = { id: 'stray', kind: 'furniture', type: 'officeChair', levelId: door.levelId, cx: at.x, cy: at.y, rot: 0 } as FurnitureEntity;
  const copy = JSON.stringify(d);
  const { value: plan } = run2(improvingSpace(d, SPACE_LEVELS[3].kinds));
  it('problems come first, then the rooms, then the steel; each step starts where the one before ended', () => {
    const order = Object.keys(CHANGE_KINDS);
    const rank = plan.steps.map((s) => (s.kind === 'problems' ? 0 : s.kind === 'steel' ? 3 : s.kind === 'places' ? 2 : 1));
    expect(order[0]).toBe('problems');
    expect(rank[0]).toBe(0);
    expect(rank).toEqual([...rank].sort());
    expect(new Set(rank).size).toBeGreaterThan(1);
    plan.steps.forEach((s, i) => expect(s.before).toBe(i ? plan.steps[i - 1]!.next : d));
    expect(plan.next).toBe(plan.steps.at(-1)!.next);
    expect(JSON.stringify(d)).toBe(copy);
  });
  it('fewer problems, no new one, and every room and bed is still there', () => {
    const hard = (x: Design) => findings(x).filter((q) => q.severity === 'critical' || q.severity === 'warning').length;
    expect(hard(plan.next)).toBeLessThan(hard(d));
    expect(countChanges(homeCounts(designFacts(d)), homeCounts(designFacts(plan.next)))).toEqual([]);
    expect(validateDesign(JSON.parse(JSON.stringify(plan.next))).ok).toBe(true);
  });
  it('only the problems wanted: they are corrected and nothing else changes', () => {
    const only = new Set(plan.steps.flatMap((s, i) => (s.kind === 'problems' ? [i] : [])));
    const { value: c } = run2(choosingSpace(plan, only));
    expect(c.skipped).toEqual([]);
    expect(findings(c.next).filter((x) => x.ids.includes('stray') && x.severity === 'critical')).toEqual([]);
    expect(Object.values(c.next.entities).filter((e) => e.kind === 'wall')).toEqual(Object.values(d.entities).filter((e) => e.kind === 'wall'));
  });
  it('a lower level changes less: no wall, no steel; told that it is enough, it ends with what it has', () => {
    const { value: low } = run2(improvingSpace(d, SPACE_LEVELS[1].kinds));
    expect(low.steps.every((s) => ['problems', 'furniture', 'storage'].includes(s.kind))).toBe(true);
    const { value: soon, said } = run2(improvingSpace(d, SPACE_LEVELS[3].kinds), 1);
    expect(soon.steps.every((s) => s.kind === 'problems')).toBe(true);
    expect(said.some((t) => /the steel/.test(t))).toBe(false);
  });
  it('shorter steel openings are taken where the home gains by them, and left with a reason where the rooms lose more', () => {
    const steel = (home: Design) => run2(improvingSpace(finishHome(home, { electrical: true, hvac: true }).design, ['steel'])).value;
    const good = steel(old['l-shaped-long-wings'] as unknown as Design);
    expect(good.steps.map((s) => s.kind)).toEqual(['steel']);
    expect(good.steps[0]!.to).toBeGreaterThanOrEqual(good.steps[0]!.from);
    expect(good.now.steel).toBeLessThan(good.was.steel);
    const bad = steel(drawnBefore('courtyard-six-four'));
    expect(bad.steps).toEqual([]);
    expect(bad.next).toBe(bad.base);
    expect(bad.left.some((t) => /openings in the steel walls stay/.test(t))).toBe(true);
  }, 240_000);
});

describe('a chair in a doorway', () => {
  const base = sampleDesign('three-bedroom', new Date(0))!;
  const doors = Object.values(base.entities).filter((e): e is OpeningEntity => e.kind === 'opening' && /door$/i.test(e.type) && base.entities[e.hostId!]?.kind === 'wall');
  it.each(doors.map((o) => [`${o.type} ${o.id}`, o] as const))('%s: one correction clears the way in', (_, o) => {
    const at = openingPlacement(o, base.entities[o.hostId!] as WallEntity)!.center;
    const d = structuredClone(base);
    d.entities.stray = { id: 'stray', kind: 'furniture', type: 'officeChair', levelId: o.levelId, cx: at.x, cy: at.y, rot: 0 } as FurnitureEntity;
    const x = findings(d).find((q) => q.rule === 'access.room' && q.ids.includes('stray'))!;
    const p = corrections(d, x).proposals[0]!;
    expect(p, x.text).toBeTruthy();
    expect(findings(p.next).filter((q) => q.rule === 'access.room')).toEqual([]);
    expect(findings(p.next).filter((q) => /^Out of reach on foot/.test(q.text)).map((q) => q.text)).toEqual([]);
    expect(Object.values(p.next.entities).filter((e) => e.kind !== 'furniture' && e.kind !== 'device')).toEqual(Object.values(d.entities).filter((e) => e.kind !== 'furniture' && e.kind !== 'device'));
  });
  it('where no place in the rooms holds, aside is still offered: the many places tried there do not use up its turn', () => {
    const d = sampleDesign('family-four-bedroom', NOW)!;
    const o = d.entities['door-32'] as OpeningEntity;
    const at = openingPlacement(o, d.entities[o.hostId!] as WallEntity)!.center;
    d.entities.stray = { id: 'stray', kind: 'furniture', type: 'armchair', levelId: (d.entities[o.hostId!] as WallEntity).levelId, cx: at.x, cy: at.y, rot: 0 } as FurnitureEntity;
    const x = findings(d).find((q) => q.rule === 'access.room' && q.ids.includes('stray'))!;
    const { proposals } = corrections(d, x);
    expect(proposals.map((p) => p.label).join()).toMatch(/Move the armchair .* aside/);
    for (const p of proposals) expect(findings(p.next).filter((q) => q.rule === 'access.room')).toEqual([]);
  }, 120_000);
});
