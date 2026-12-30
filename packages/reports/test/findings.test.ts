import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EditorStore } from '@contain3r/editor-core';
import { FURNITURE_DEFS, frontSize, furnitureFront, sampleDesign, validateDesign, wizardDesign, type Design, type Entity, type FurnitureEntity } from '@contain3r/model/v4';
import { furnitureRect } from '@contain3r/geometry';
import { withElectrical, withHvac } from '@contain3r/engine';
import { CORRECTABLE, applyCorrection, costDifference, planCost, solvedRules, corrections, correctAll, findings, fixtureLimits, newProblems, planCheck, ruleInfo, type Finding } from '../src/index.js';
import { clearAround, designFacts, noStanding } from '../src/checks/facts.js';
import { drawnBefore } from './drawn-before.js';

/** the seven-container pinwheel home the owner reported (build 71): as the wizard made it then */
const load = () => JSON.parse(readFileSync(new URL('./fixtures/reference-pinwheel.json', import.meta.url), 'utf8')) as Design;
const put = (d: Design, ...es: Entity[]): Design => ({ ...d, entities: { ...d.entities, ...Object.fromEntries(es.map((e) => [e.id, e])) } });
const by = (fs: readonly Finding[], rule: string) => fs.filter((x) => x.rule === rule);
const toilet = (d: Design, room: string) => designFacts(d).rooms.find((r) => r.name === room)!.furniture.find((e) => e.type === 'toilet')!;

describe('findings', () => {
  const d = load();
  const fs = findings(d);
  it('the reference home gives the findings that were reported', () => {
    expect(Object.values(d.entities).filter((e) => e.kind === 'container')).toHaveLength(7);
    expect(by(fs, 'fixture.toilet-side').map((x) => x.text.split(' from')[0]).sort()).toEqual(['Bathroom 1: 0\'-10 3/16"', 'Bathroom 2: 0\'-10 9/16"']);
    expect(by(fs, 'fixture.toilet-front').map((x) => x.text.split(' free')[0])).toEqual(['Bathroom 2: 1\'-8 3/4"']);
    for (const r of ['hvac.none', 'hvac.airless', 'hvac.no-hood', 'electrical.none']) expect(by(fs, r), r).toHaveLength(1);
  });
  it('each has a name of its own, a known rule and what was measured', () => {
    expect(new Set(fs.map((x) => x.id)).size).toBe(fs.length);
    for (const x of fs) expect(ruleInfo(x.rule), x.rule).not.toBeNull();
    const m = by(fs, 'fixture.toilet-side')[0]!;
    expect(m.measured!.shortMm).toBeCloseTo(m.measured!.requiredMm - m.measured!.mm, 6);
    // copied by a computer, compared by nobody: never presented as a code result
    expect(m.source.verified).toBe(false);
    expect(m.source.status).toMatch(/Not compared by a person/);
  });
  it('keeps the names when something else changes, and in another order of the file', () => {
    const chair = Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'coffeeTable')!;
    const other = put(d, { ...chair, cx: chair.cx + 5 });
    const names = (x: readonly Finding[]) => by(x, 'fixture.toilet-side').map((q) => q.id).sort();
    expect(names(findings(other))).toEqual(names(fs));
    expect(findings({ ...d, entities: Object.fromEntries(Object.entries(d.entities).reverse()) }).map((x) => x.id).sort()).toEqual(fs.map((x) => x.id).sort());
  });
  it('a clearance 0.7 mm short is a finding and does not read like a pass; exactly enough is none', () => {
    const home = wizardDesign({ bedrooms: 2 }, new Date(0));
    const f = designFacts(home);
    const room = f.rooms.find((r) => r.furniture.some((e) => e.type === 'toilet'))!;
    const e = room.furniture.find((x) => x.type === 'toilet')!;
    const need = fixtureLimits({}).frontMm;
    const dir = furnitureFront(e.type, e.rot);
    const at = (front: number) => {
      const by = clearAround(f, room, e).frontMm - front;
      return findings(put(home, { ...e, cx: e.cx + dir.x * by, cy: e.cy + dir.y * by })).filter((x) => x.rule === 'fixture.toilet-front');
    };
    expect(at(need)).toEqual([]);
    const short = at(need - 0.7);
    expect(short).toHaveLength(1);
    expect(short[0]!.measured!.shortMm).toBeCloseTo(0.7, 3);
    expect(short[0]!.text).toMatch(/less 0\.7 mm/);
  });
  it('says everything the plan check says', () => {
    for (const i of planCheck(d)) if (i.status !== 'clear') expect(fs.some((x) => x.text === i.text), i.text).toBe(true);
  });
  it.each([[-1, 1], [0, 0], [1, 0]])('a toilet %i mm from the limit in front gives %i finding', (off, n) => {
    // a wall square in front of the toilet of a home that has none too close
    const h = wizardDesign({ layout: 'side', bedrooms: 1, bathrooms: 1 }, new Date(0));
    const f = designFacts(h);
    const r = f.rooms.find((x) => x.kind === 'bathroom')!;
    const t = r.furniture.find((e) => e.type === 'toilet')!;
    const dir = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] }[t.rot] as [number, number];
    const at = FURNITURE_DEFS.toilet.depthMm / 2 + fixtureLimits().frontMm + off + 50;
    const [x, y] = [t.cx + dir[0] * at, t.cy + dir[1] * at];
    const wall: Entity = { id: 'w-test', levelId: t.levelId, kind: 'wall', type: 'interior', x1: x - dir[1] * 150, y1: y - dir[0] * 150, x2: x + dir[1] * 150, y2: y + dir[0] * 150, thicknessMm: 100 } as Entity;
    const g = designFacts(put(h, wall));
    const c = g.around(g.rooms.find((q) => q.furniture.some((e) => e.id === t.id))!, t);
    expect(c.frontMm).toBeCloseTo(fixtureLimits().frontMm + off, 1);
    expect(by(findings(put(h, wall)), 'fixture.toilet-front')).toHaveLength(n);
  });
});

describe('corrections', () => {
  const d = load();
  const fs = findings(d);
  it('moves a toilet to where it has its room, without a new problem', () => {
    for (const x of fs.filter((q) => q.category === 'fixtures')) {
      const r = corrections(d, x, {}, fs);
      expect(r.proposals.length, x.text).toBeGreaterThan(0);
      for (const p of r.proposals) {
        const after = findings(p.next);
        expect(after.some((q) => q.id === x.id)).toBe(false);
        expect(newProblems(fs, after)).toEqual([]);
        // somewhere to stand at every basin, shower and tub that had it
        const [f0, f1] = [designFacts(d), designFacts(p.next)];
        const none = (f: typeof f0) => f.rooms.flatMap((r) => noStanding(f, r).map((e) => e.id));
        expect(none(f1).filter((id) => !none(f0).includes(id))).toEqual([]);
        expect(p.measured!.afterMm).toBeGreaterThanOrEqual(p.measured!.requiredMm - 0.5);
        expect(validateDesign(p.next).ok).toBe(true);
        expect(Object.keys(d.entities).every((id) => p.next.entities[id])).toBe(true);
        expect(p.changes.length).toBeGreaterThan(0);
      }
    }
  }, 30_000);
  it('the page knows which rules there is a way for', () => expect([...CORRECTABLE].sort()).toEqual([...solvedRules()].sort()));
  it('gives the same proposals every time and leaves the design alone', () => {
    const copy = JSON.stringify(d);
    const x = by(fs, 'fixture.toilet-side')[0]!;
    const ids = () => corrections(d, x, {}, fs).proposals.map((p) => p.id);
    expect(ids()).toEqual(ids());
    expect(JSON.stringify(d)).toBe(copy);
  }, 30_000);
  it('locked items stay: with the bathroom locked there is a reason and no proposal', () => {
    const names = new Set(['Bathroom 2']);
    const locked = put(d, ...designFacts(d).rooms.filter((r) => names.has(r.name)).flatMap((r) => r.furniture.map((e) => ({ ...e, locked: true }))));
    const x = findings(locked).find((q) => q.rule === 'fixture.toilet-front')!;
    const r = corrections(locked, x);
    expect(r.proposals).toEqual([]);
    expect(r.reason).toMatch(/locked/i);
  }, 30_000);
  it('never offers a design for what an engineer decides', () => {
    const x = by(fs, 'hvac.design')[0]!;
    expect(corrections(d, x, {}, fs)).toMatchObject({ proposals: [], reason: expect.stringMatching(/professional/) });
  });
  it('an item in front of a window, one through another and a container over another', () => {
    const f = designFacts(d);
    const bed = f.rooms.find((r) => r.name === 'Bedroom 2')!;
    const [a, b] = bed.furniture;
    const through = put(d, { ...b!, cx: a!.cx + 40, cy: a!.cy + 40 });
    const x = findings(through).find((q) => q.rule === 'items.through' && q.ids.includes(a!.id) && q.ids.includes(b!.id))!;
    const p = corrections(through, x).proposals[0]!;
    expect(findings(p.next).some((q) => q.rule === 'items.through')).toBe(false);
    const boxes = wizardDesign({ layout: 'side', bedrooms: 1, bathrooms: 1 }, new Date(0));
    const c = Object.values(boxes.entities).find((e) => e.kind === 'container')!;
    const extra = put(boxes, { ...c, id: 'extra', cx: (c as { cx: number }).cx + 9000, label: 'Extra' } as Entity);
    const o = findings(extra).find((q) => q.rule === 'layout.overlap')!;
    const q = corrections(extra, o).proposals[0]!;
    expect(findings(q.next).some((z) => z.rule === 'layout.overlap')).toBe(false);
  }, 40_000);
});

describe('Auto-Correct All', () => {
  // the owner's choice is made: without it the tank heater, drawn with a 240 V circuit, stays open (equipment.test.ts)
  const d: Design = { ...load(), energy: { water: 'electric' } };
  const plan = correctAll(d);
  it('the reference home ends without an avoidable problem', () => {
    const left = plan.after.filter((x) => ['critical', 'missing'].includes(x.severity) || x.category === 'fixtures' || x.category === 'furniture' || x.category === 'openings');
    expect(left.map((x) => x.text)).toEqual([]);
    // both bathrooms keep the fixtures they have, and nothing was done that needs the owner's choice
    expect(plan.steps.some((x) => x.proposal.asks)).toBe(false);
    const kinds = (q: Design) => Object.values(q.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture').map((e) => `${e.id} ${e.type}`).sort();
    expect(kinds(plan.next)).toEqual(kinds(d));
    expect(newProblems(plan.before, plan.after)).toEqual([]);
    const f = designFacts(plan.next);
    for (const r of f.rooms.filter((q) => q.kind === 'bathroom')) expect(r.devices.some((e) => e.type === 'exhaustFan'), r.name).toBe(true);
    for (const r of f.rooms.filter((q) => q.kind === 'bedroom')) expect(r.devices.some((e) => e.type === 'smokeAlarm'), r.name).toBe(true);
    // what an engineer decides is still there
    expect(plan.after.some((x) => x.severity === 'professional')).toBe(true);
    for (const s of plan.stays) expect(s.reason.length).toBeGreaterThan(10);
  }, 30_000);
  it('a basin nobody can walk up to is no correction: another place is found, the same each time', () => {
    const x = plan.before.find((q) => q.rule.startsWith('fixture') && /^Bathroom 2: .*middle of the toilet/.test(q.text))!;
    const free = () => corrections(d, x).proposals.filter((p) => !p.asks);
    const found = free();
    expect(found.length).toBeGreaterThan(0);
    for (const p of found) expect(p.after.filter((q) => /^Out of reach on foot/.test(q.text)).map((q) => q.text)).toEqual([]);
    expect(free().map((p) => p.id)).toEqual(found.map((p) => p.id));
    // locked, everything stays, and the finding with it
    const names = new Set(designFacts(d).rooms.find((r) => r.name === 'Bathroom 2')!.furniture.map((e) => e.id));
    const shut: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => [id, names.has(id) ? { ...e, locked: true } : e])) };
    expect(corrections(shut, findings(shut).find((q) => q.id === x.id)!).proposals.filter((p) => [...names].some((id) => JSON.stringify(p.next.entities[id]) !== JSON.stringify(shut.entities[id])))).toEqual([]);
  }, 60_000);
  it('a second run finds nothing to do', () => {
    const again = correctAll(plan.next);
    expect(again.steps).toEqual([]);
    expect(again.next).toBe(plan.next);
  }, 30_000);
  it('keeps what was placed by hand, and never deletes it', () => {
    const t = toilet(d, 'Bathroom 1');
    const mine: Entity = { id: 'my-outlet', levelId: t.levelId, kind: 'device', type: 'outlet', cx: t.cx, cy: t.cy + 900, rot: 0, heightMm: 400 } as Entity;
    const own = put(d, mine);
    const r = correctAll(own);
    for (const e of Object.values(own.entities)) expect(r.next.entities[e.id], e.id).toBeDefined();
    expect(r.next.entities['my-outlet']).toEqual(mine);
  }, 60_000);
  it('leaves out what is excluded', () => {
    const x = plan.steps.find((s) => s.finding.category === 'fixtures')!.finding;
    const r = correctAll(d, { exclude: new Set([x.id]), category: 'fixtures' });
    expect(r.after.some((q) => q.id === x.id)).toBe(true);
    expect(r.steps.some((s) => s.proposal.resolves.includes(x.id))).toBe(false);
  }, 60_000);
  it('is one step to undo and redo, and is refused on a design that has changed since', () => {
    const store = new EditorStore(d);
    expect(store.execute(applyCorrection(plan.base, plan.next, 'Auto-correct')).ok).toBe(true);
    expect(store.doc.entities).toEqual(plan.next.entities);
    store.undo();
    expect(store.doc.entities).toEqual(d.entities);
    expect(store.getSnapshot().canUndo).toBe(false);
    store.redo();
    expect(store.doc.entities).toEqual(plan.next.entities);
    const stale = new EditorStore(put(d, { ...toilet(d, 'Bathroom 2'), cx: 0 }));
    expect(stale.execute(applyCorrection(plan.base, plan.next, 'Auto-correct'))).toMatchObject({ ok: false, error: expect.stringMatching(/changed/) });
  });
  it('a complete home needs nothing', () => {
    const w = wizardDesign({ layout: 'pinwheel', bedrooms: 3, bathrooms: 2 }, new Date(0));
    const h = withHvac(withElectrical({ ...w, energy: { water: 'electric' } }));
    expect(findings({ ...h, energy: {} }).filter((x) => x.severity === 'missing').map((x) => x.rule)).toEqual(['electrical.no-circuit']);
    expect(findings(h).filter((x) => ['critical', 'missing'].includes(x.severity) || x.category === 'fixtures').map((x) => x.text)).toEqual([]);
  }, 30_000);
});

describe('what a correction costs', () => {
  it('is the difference of the two estimates, and names what they do not cover', () => {
    const d = load();
    const full = withHvac(withElectrical(d));
    const c = costDifference(d, full);
    expect(c.cents).toBe(planCost(full).totalCents - planCost(d).totalCents);
    expect(c.cents).toBeGreaterThan(0);
    expect(c.lowCents).toBeLessThan(c.highCents);
    expect(c.without).toContain('Light fixtures');
    expect(costDifference(d, d)).toEqual({ cents: 0, lowCents: 0, highCents: 0, without: [], floorMm2: 0, materials: [] });
  });
  it('lists the quantities and the floor that differ when a wall is moved', () => {
    const d = load();
    const wall = Object.values(d.entities).find((e) => e.kind === 'wall')!;
    const entities = Object.fromEntries(Object.entries(d.entities).filter(([id]) => id !== wall.id));
    const c = costDifference({ ...d, entities }, d);
    expect(c.materials.length).toBeGreaterThan(0);
    expect(c.materials.some((m) => m.after > m.before)).toBe(true);
    expect(c.floorMm2).toBeLessThan(0);
  });
});

describe('Auto-Correct All on homes of every kind', () => {
  // these are the samples with the least wall to spare, and one of each kind)
  for (const id of ['tiny-home', 'garden-studio', 'great-room-spa', 'townhouse', 'courtyard', 'live-work'])
    it(`${id}: nothing that keeps it from working is left, nothing is made worse, nothing of the owner's is lost`, () => {
      const d = sampleDesign(id, new Date(0))!;
      const r = correctAll(d);
      expect(r.after.filter((x) => x.severity === 'critical').map((x) => x.text)).toEqual([]);
      expect(newProblems(r.before, r.after)).toEqual([]);
      for (const e of Object.values(d.entities)) if (e.kind !== 'device') expect(r.next.entities[e.id], e.id).toBeDefined();
      expect(validateDesign(r.next).ok).toBe(true);
      expect(correctAll(r.next).steps).toEqual([]);
      // room to work at the panel, inside or outside
      expect(r.after.filter((x) => x.rule === 'trades.panel-and-furniture')).toEqual([]);
    }, 60_000);
  it('a layout says which part it left out', () => {
    const d = drawnBefore('great-room-spa');
    const x = findings(d).find((f) => f.rule === 'hvac.none')!;
    const p = corrections(d, x).proposals[0]!;
    expect(p.label).toMatch(/without the range hood/);
    expect(findings(p.next).some((f) => f.rule === 'hvac.no-hood')).toBe(true);
  }, 30_000);
});

describe('room to use things', () => {
  const ref = load();
  const beds = Object.values(ref.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const closet = beds.find((e) => e.id === 'closet-52')!;
  it('the closet of Bedroom 2 before its pocket door and its window: one move clears both, and it stays a closet', () => {
    const d = put(ref, { ...closet, cx: 5000, cy: 14700 });
    const found = findings(d).filter((x) => x.rule === 'items.before-opening');
    expect(found.map((x) => x.text).sort()).toEqual(['In front of the pocket door: closet in Bedroom 2.', 'In front of the window: closet in Bedroom 2.']);
    const p = corrections(d, found[0]!).proposals[0]!;
    expect(p.resolves).toEqual(expect.arrayContaining(found.map((x) => x.id)));
    expect(p.asks).toBe(false);
    expect(p.next.entities['closet-52']).toMatchObject({ kind: 'furniture', type: 'closet' });
    expect(findings(p.next).filter((x) => x.rule.startsWith('items.') && x.ids.includes('closet-52'))).toEqual([]);
  });
  it('a closet with its doors against a bed cannot be opened; a chair in front of it is pulled away', () => {
    const f = furnitureFront('closet', closet.rot);
    const deep = 305; // half of its 2 ft
    const with_ = (type: FurnitureEntity['type'], gap: number) => {
      const s = FURNITURE_DEFS[type];
      const half = (f.x ? s.widthMm : s.depthMm) / 2;
      const at = { x: closet.cx + f.x * (deep + gap + half), y: closet.cy + f.y * (deep + gap + half) };
      return findings(put(ref, { ...closet, id: 'x', type, rot: 0, cx: at.x, cy: at.y })).filter((x) => x.rule === 'items.no-room' && x.ids.includes('closet-52'));
    };
    expect(with_('bedKing', 100)).toHaveLength(1);
    expect(with_('officeChair', 100)).toEqual([]);
  });
  it('the size seen from the front is the drawn one, for types drawn a quarter turned as well', () => {
    for (const type of Object.keys(FURNITURE_DEFS) as FurnitureEntity['type'][])
      for (const rot of [0, 90, 180, 270] as const) {
        const r = furnitureRect({ type, cx: 0, cy: 0, rot });
        const s = frontSize(type);
        expect([r.maxX - r.minX, r.maxY - r.minY].map(Math.round), `${type} ${rot}`).toEqual((furnitureFront(type, rot).x ? [s.deepMm, s.acrossMm] : [s.acrossMm, s.deepMm]).map(Math.round));
      }
  });
  it('a king bed in a container is said to be got into from its foot, for information', () => {
    const x = findings(drawnBefore('courtyard-six')).filter((q) => q.rule === 'items.bed-foot');
    expect(x.map((q) => q.severity)).toEqual(x.map(() => 'info'));
    expect(x.some((q) => /king bed/.test(q.text))).toBe(true);
  });
});
