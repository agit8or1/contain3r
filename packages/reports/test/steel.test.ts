/** What a layout takes out of the steel, a version that keeps more, and what is open about the site (directive sections 6 and 7). */
import { describe, expect, it } from 'vitest';
import { FIRST_CONDITIONS, emptyDesign, sampleDesign, validateDesign, type ContainerEntity, type Design, type JoinEntity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { finishHome, finishing } from '../src/checks/generate.js';
import { newProblems } from '../src/checks/correct.js';
import { keepingSteel, steelImpact } from '../src/checks/steel.js';
import { drawnBefore } from './drawn-before.js';

const box = (id: string, cx: number, cy: number, levelId: string): ContainerEntity => ({ id, kind: 'container', levelId, cx, cy, rot: 0, spec: '40hc', label: id }) as unknown as ContainerEntity;
const join = (id: string, a: string, b: string, levelId: string, more = {}) => ({ id, kind: 'join', levelId, a, b, status: 'preliminary-engineering', ...more }) as unknown as JoinEntity;
function row(n: number, more = {}): Design {
  const d = emptyDesign();
  const L = d.levels[0]!.id;
  const ids = Array.from({ length: n }, (_, i) => `c${i}`);
  const es = [...ids.map((id, i) => box(id, 0, i * 2438.4, L)), ...ids.slice(1).map((id, i) => join(`j${i}`, ids[i]!, id, L, more))];
  return { ...d, entities: Object.fromEntries(es.map((e) => [e.id, e])) };
}
const run = (d: Design) => {
  const g = keepingSteel(d);
  for (let x = g.next(), n = 0; ; x = g.next(), n++) {
    if (x.done) return x.value;
    expect(n).toBeLessThan(200);
  }
};

describe('ended early', () => {
  it('the walls done so far are kept, the others stay as they were', () => {
    const d = drawnBefore('l-shaped');
    const all = run(d)!;
    expect(all.changes.length).toBeGreaterThan(1);
    const g = keepingSteel(d);
    let s = g.next();
    while (!s.done && !/^wall 2 /.test(s.value)) s = g.next();
    // the first wall is done by now, or had no shorter opening
    s = (g.next as (x: boolean) => typeof s)(true);
    expect(s.done).toBe(true);
    expect(s.value === null ? [] : (s.value as typeof all).changes).toEqual(all.changes.slice(0, s.value === null ? 0 : 1));
  }, 60_000);
  it('a home finished with it says that not every wall was looked at; one that ran to its end does not', () => {
    const d = drawnBefore('l-shaped');
    const make = (stop: boolean) => {
      const g = finishing(d, { electrical: false, hvac: false, steel: 'keep', space: false });
      const said: string[] = [];
      let s = g.next();
      while (!s.done) {
        said.push(s.value);
        s = (g.next as (x: boolean) => typeof s)(stop && said.some((t) => /the steel that can stay, wall 1/.test(t)));
      }
      return { said, home: s.value };
    };
    const [whole, cut] = [make(false), make(true)];
    expect(whole.said.some((t) => /the steel that can stay, wall 2 of/.test(t))).toBe(true);
    expect(whole.home.early).toBeUndefined();
    expect(cut.home.early).toMatch(/Not every removed wall/);
    expect(cut.said.length).toBeLessThan(whole.said.length);
  }, 60_000);
});

describe('steel cut away', () => {
  it('nothing cut: nothing counted', () => {
    expect(steelImpact(row(1))).toMatchObject({ removedMm2: 0, share: 0, major: 0, longestMm: 0, containers: 1, affected: 0, opposite: [], carrying: [] });
    expect(steelImpact(emptyDesign())).toMatchObject({ share: 0, longestMm: 0 });
  });
  it('a shared wall is two walls of steel and one opening', () => {
    const x = steelImpact(row(2));
    expect(x.affected).toBe(2);
    expect(x.major).toBe(1);
    expect(x.longestMm).toBeGreaterThan(11_000);
    expect(x.opposite).toEqual([]);
  });
  it('the box in the middle of three is open on both long sides, and half as much with half openings', () => {
    const x = steelImpact(row(3));
    expect(x.opposite.map((o) => o.id)).toEqual(['c1']);
    const half = steelImpact(row(3, { removal: { offsetMm: 1000, widthMm: 5000, sillMm: 0, headMm: 2134 } }));
    expect(half.opposite[0]!.mm).toBeCloseTo(5000, -2);
    expect(half.removedMm2).toBeLessThan(x.removedMm2 / 2);
  });
  it('a cut container that carries another is said', () => {
    const d = sampleDesign('townhouse')!;
    expect(steelImpact(d).carrying.length).toBeGreaterThan(0);
  });
});

describe('a version that keeps more steel', () => {
  it('keeps the rooms, brings no new problem, and is never the design itself', () => {
    const d = row(2);
    const a = run(d)!;
    expect(a.after.removedMm2).toBeLessThan(a.before.removedMm2 / 2);
    expect(newProblems(findings(d), findings(a.next))).toEqual([]);
    expect(homeCounts(designFacts(a.next))).toEqual(homeCounts(designFacts(d)));
    expect(d.entities.j0).not.toHaveProperty('removal');
    // the same again: nothing more to win
    expect(run(a.next)).toBeNull();
  });
  it('leaves alone what is locked or what an engineer specified', () => {
    expect(run(row(2, { locked: true }))).toBeNull();
    expect(run(row(2, { status: 'engineer-specified' }))).toBeNull();
  });
});

describe('the building site', () => {
  const at = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) }).filter((x) => x.rule.startsWith('site.'));
  it('what is not entered is missing, by name, until it is entered', () => {
    const d = sampleDesign('garden-studio')!;
    expect(at(d)).toMatchObject([{ rule: 'site.open', severity: 'missing', category: 'foundation' }]);
    expect(at(d)[0]!.text).toMatch(/soil.*flood zone/i);
    const all = { ...d, conditions: Object.fromEntries(FIRST_CONDITIONS.map((id) => [id, { value: id === 'floorFt' ? 12 : id === 'gradeFt' ? 10 : 1, source: 'own' }])) } as Design;
    expect(at(all)).toEqual([]);
  });
  it('a floor below the ground is said', () => {
    const d = { ...sampleDesign('garden-studio')!, conditions: { gradeFt: { value: 12, source: 'own' }, floorFt: { value: 10, source: 'own' } } } as Design;
    expect(at(d).map((x) => x.rule)).toContain('site.heights');
  });
});

describe('a removed wall along a hall with rooms beside it', () => {
  // as the wizard drew it before: rooms reach into the hall now, and leave no wall to be kept in three pieces
  const d = finishHome(drawnBefore('wizard-l'), { electrical: true, hvac: true, space: false }).design;
  const g = keepingSteel(d);
  let s = g.next();
  while (!s.done) s = g.next();
  const v = s.value!;
  it('keeps the steel behind the partitions of two wings: half as much is cut', () => {
    expect(v.changes.filter((x) => /steel behind the partitions/.test(x))).toHaveLength(2);
    expect(v.after.share).toBeLessThan(v.before.share * 0.6);
  });
  it('every door still leads through, nothing new is wrong, and the openings of one wall lie apart', () => {
    expect(newProblems(findings(d), findings(v.next))).toEqual([]);
    const joins = Object.values(v.next.entities).filter((e) => e.kind === 'join');
    const pairs = new Map<string, { from: number; to: number }[]>();
    for (const j of joins) if (j.kind === 'join' && j.removal) pairs.set(`${j.a}|${j.b}`, [...(pairs.get(`${j.a}|${j.b}`) ?? []), { from: j.removal.offsetMm, to: j.removal.offsetMm + j.removal.widthMm }]);
    expect(Math.max(...[...pairs.values()].map((x) => x.length))).toBeGreaterThan(2);
    for (const xs of pairs.values()) for (const [i, x] of xs.sort((a, b) => a.from - b.from).entries()) if (i) expect(x.from - xs[i - 1]!.to).toBeGreaterThanOrEqual(600);
  });
  it('is kept by the file as it is', () => {
    const r = validateDesign(JSON.parse(JSON.stringify(v.next)));
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
  });
});

it('steel that stays cuts no strip off a room: the second bedroom of the courtyard home keeps its floor', () => {
  const d = finishHome(drawnBefore('courtyard-six'), { electrical: true, hvac: true }).design;
  const g = keepingSteel(d);
  let q = g.next();
  while (!q.done) q = g.next();
  const next = q.value!.next;
  // it still helps
  expect(q.value!.after.share).toBeLessThan(q.value!.before.share * 0.8);
  const floor = (x: Design) => new Map(designFacts(x).rooms.map((r) => [r.name, r.areaMm2]));
  const [was, now] = [floor(d), floor(next)];
  for (const [name, mm2] of now) if (/^Bedroom/.test(name)) expect(mm2, name).toBeGreaterThan(was.get(name)! * 0.98);
}, 120_000);
