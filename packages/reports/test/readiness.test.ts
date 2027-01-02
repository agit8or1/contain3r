import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, emptyDesign, sampleDesign, wizardDesign, type ContainerEntity, type Design, type DeviceEntity, type Entity, type WallEntity } from '@contain3r/model/v4';
import { circuits, computeTakeoffV2, foundationSurvey, openCircuits, plumbingPlan, supportPlan, withElectrical, withHvac } from '@contain3r/engine';
import { CLASH_KINDS, buildPlans, classText, conflicts, documentClass, natureOf, planCheck, readiness, type ReadyAreaId } from '../src/index.js';
import { drawnBefore } from './drawn-before.js';

const full = (d: Design) => withHvac(withElectrical(d));
const box = (id: string, cx: number, cy: number): ContainerEntity => ({ id, levelId: '', kind: 'container', spec: '40hc', cx, cy, rot: 0 }) as ContainerEntity;
/** a design made anew: what is measured is remembered by design object */
const make = (...es: Entity[]): Design => {
  const d = emptyDesign();
  return { ...d, entities: Object.fromEntries(es.map((e) => [e.id, { ...e, levelId: d.levels[0]!.id } as Entity])) };
};
const ready = (d: Design) => readiness({ doc: d, takeoff: computeTakeoffV2(d), now: new Date('2026-12-27T00:00:00Z') });
const area = (d: Design, id: ReadyAreaId) => ready(d).areas.find((a) => a.id === id)!;

describe('foundation support points', () => {
  it('two containers side by side stand on 6 assumed points, on 2 × 3 lines', () => {
    const s = supportPlan(make(box('a', 0, 0), box('b', 0, 2438)));
    expect(s.basis).toBe('assumed');
    expect(s.system).toBeNull();
    expect(s.points).toHaveLength(6);
    expect([s.gridX.length, s.gridY.length]).toEqual([2, 3]);
    expect(s.points.filter((p) => p.containers.length === 2)).toHaveLength(2);
    expect(s.points[0]).toMatchObject({ mark: 'F1', x: -6096, y: -1219 });
  });
  it('intermediate supports stand evenly along both long sides, and the count is the survey’s', () => {
    const d: Design = { ...make(box('a', 0, 0)), foundation: { system: 'piers', intermediatePerSide: 2, containers: {}, floor: { treatment: 'retain' } } as Design['foundation'] };
    const s = supportPlan(d);
    expect(s.basis).toBe('entered');
    expect(s.points.filter((p) => p.kind === 'intermediate').map((p) => Math.round(p.x)).sort((a, b) => a - b)).toEqual([-2032, -2032, 2032, 2032]);
    expect(s.points).toHaveLength(foundationSurvey(d)!.supports);
  });
  it('the plan is marked assumed and gives no size', () => {
    const d = sampleDesign('demonstration-home')!;
    const p = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['foundation'] } as never);
    expect(p.sheets.get('foundation-0')!.title).toMatch(/conceptual \(assumed\)/);
    const points = p.doc.sections.find((s) => s.heading === 'Support points')!;
    const table = points.table!;
    expect(table.rows).toHaveLength(supportPlan(d).points.length);
    expect(points.paragraphs!.join(' ')).toMatch(/In every row: .*Size and depth: By the engineer/);
  });
});

describe('building site', () => {
  const site: Design['conditions'] = { frostIn: { value: 36, source: 'own' }, windMph: { value: 115, source: 'official', reference: 'County table 3' } };
  it('nothing entered counts as missing; an own entry is an assumption; a source makes it met', () => {
    const d = make(box('a', 0, 0));
    const none = area(d, 'site');
    expect([none.met, none.needs.every((n) => n.state === 'missing')]).toEqual([0, true]);
    const some = area({ ...d, conditions: site }, 'site');
    expect(some.total).toBe(none.total);
    expect([some.met, some.needs.filter((n) => n.state === 'assumed').length]).toEqual([1, 1]);
  });
  it('a floor below the flood elevation is pointed out', () => {
    const d = { ...make(box('a', 0, 0)), conditions: { floorFt: { value: 10, source: 'own' }, floodFt: { value: 12, source: 'official' } } } as Design;
    expect(area(d, 'site').needs.filter((n) => n.state === 'warning').map((n) => n.text)).toEqual(['The finished floor is below the design flood elevation.']);
  });
  it('the plans print every condition with its source; quantities stay the same', () => {
    const d = { ...sampleDesign('demonstration-home')!, conditions: site };
    const p = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['foundation'] } as never);
    const rows = p.doc.sections.find((s) => s.heading === 'Conditions at the site')!.table!.rows;
    expect(rows.find((r) => r[1] === 'Design wind speed')).toEqual(['Wind, snow and earthquake', 'Design wind speed', '115 mph', 'Building department, survey or utility: County table 3']);
    expect(rows.find((r) => r[1] === 'Soil')![2]).toBe('Not entered');
    expect(computeTakeoffV2(d).items).toEqual(computeTakeoffV2(sampleDesign('demonstration-home')!).items);
  });
});

describe('circuits that are open', () => {
  it('a tankless heater is listed, not given a breaker', () => {
    const d = full(sampleDesign('demonstration-home')!);
    const l = openCircuits(d);
    expect(l.map((x) => [x.device.type, x.why])).toEqual([['tanklessHeater', 'product']]);
    expect(circuits(d).flatMap((c) => c.devices).some((e) => e.type === 'tanklessHeater')).toBe(false);
  });
});

describe('conflicts between trades', () => {
  const wall = { id: 'w', kind: 'wall', type: 'interior', x1: -3000, y1: 0, x2: 3000, y2: 0, thicknessMm: 114 } as unknown as WallEntity;
  const door = (offsetMm: number, hinge: 'start' | 'end') => ({ id: 'd', kind: 'opening', type: 'pocketDoor', hostId: 'w', side: 'N', offsetMm, widthMm: 800, heightMm: 2032, sillMm: 0, door: { hinge } }) as unknown as Entity;
  const outlet = (cx: number) => ({ id: 'o', kind: 'device', type: 'outlet', cx, cy: 57, rot: 0, heightMm: 400 }) as unknown as DeviceEntity;
  const kinds = (d: Design) => conflicts(d).map((c) => c.kind);
  it('an outlet on the pocket is an error; on the other side of the door it is not', () => {
    // the door’s middle is at x = 0; hinged at the start it slides to x = -1200 … -400
    const hit = conflicts(make(box('a', 0, 0), wall, door(3000, 'start'), outlet(-800))).filter((c) => c.kind === 'Pocket door and device');
    expect(hit).toHaveLength(1);
    expect(hit[0]).toMatchObject({ severity: 'error', ids: ['d', 'o'] });
    expect(kinds(make(box('a', 0, 0), wall, door(3000, 'start'), outlet(800)))).not.toContain('Pocket door and device');
    expect(kinds(make(box('a', 0, 0), wall, door(3000, 'end'), outlet(800)))).toContain('Pocket door and device');
  });
  it('a wall that meets the pocket is pointed out; one at the open side or at the end of the wall is not', () => {
    const cross = (x: number) => ({ id: 'x', kind: 'wall', type: 'interior', x1: x, y1: 57, x2: x, y2: 1100, thicknessMm: 114 }) as unknown as WallEntity;
    const at = (x: number) => conflicts(make(box('a', 0, 0), wall, door(3000, 'start'), cross(x))).filter((c) => c.kind === 'Pocket door and crossing wall');
    expect(at(-800)).toMatchObject([{ severity: 'note', ids: ['d', 'x'] }]);
    expect(natureOf(at(-800)[0]!)).toBe('installation');
    expect(at(800)).toEqual([]);
    expect(at(-2900)).toEqual([]);
  });
  it('every kind of conflict has its nature: a sketched route is never called an intersection', () => {
    const src = readFileSync(new URL('../src/checks/conflicts.ts', import.meta.url), 'utf8');
    const made = [...src.matchAll(/kind: (?:[^,'`]*\? )?'([A-Z][^']*)'(?: : '([^']*)')?/g)].flatMap((m) => [m[1]!, ...(m[2] ? [m[2]] : [])]);
    expect(made.length).toBeGreaterThan(20);
    for (const k of [...made, 'Duct and ceiling height', 'Beam and ceiling height']) expect(CLASH_KINDS[k], k).toBeTruthy();
    for (const [k, n] of Object.entries(CLASH_KINDS)) if (/^(Wiring|Drain and duct|Duct and beam|Pipes)/.test(k)) expect(['route', 'penetration'], k).toContain(n);
  });
  it('the plans say how many of each kind there are and what is not tested', () => {
    const d = full(sampleDesign('pinwheel-eight')!);
    const p = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['roof'], checks: { plan: planCheck(d) } } as never);
    const s = p.doc.sections.find((x) => x.heading === 'Conflicts between trades')!;
    expect(s.table!.rows).toHaveLength(conflicts(d).length);
    // the outlet on a corner post, once the one unverified route here, is no longer laid out there
    expect(s.paragraphs!.join(' ')).toMatch(/installation conflict \d+, required penetration \d+/);
    expect(s.paragraphs!.join(' ')).not.toMatch(/unverified route \d/);
    const t = p.doc.sections.find((x) => x.heading === 'What was tested for conflicts')!;
    expect(t.table!.rows.filter((r) => r[1] === 'Not tested').length).toBeGreaterThan(0);
  });
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: its pockets fit their walls, and the layouts keep off them', (id) => {
    expect(conflicts(full(sampleDesign(id)!)).filter((c) => c.kind.startsWith('Pocket door') && c.severity === 'error').map((c) => c.text)).toEqual([]);
  });
  it('a wizard home too', () => expect(conflicts(full(wizardDesign({}))).filter((c) => c.kind.startsWith('Pocket door') && c.severity === 'error').map((c) => c.text)).toEqual([]));
  it('a pocket longer than what is left of its wall', () => {
    expect(kinds(make(box('a', 0, 0), wall, door(900, 'start')))).toContain('Pocket door and wall end');
    expect(kinds(make(box('a', 0, 0), wall, door(1300, 'start')))).not.toContain('Pocket door and wall end');
  });
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: numbers are unique, stay the same, and every part named exists', (id) => {
    const d = full(sampleDesign(id)!);
    const a = conflicts(d);
    expect(new Set(a.map((c) => c.id)).size).toBe(a.length);
    expect(conflicts({ ...d }).map((c) => c.id)).toEqual(a.map((c) => c.id));
    for (const c of a) {
      expect(c.ids.every((x) => d.entities[x])).toBe(true);
      expect(c.sheets.length).toBeGreaterThan(0);
    }
  });
});

describe('readiness', () => {
  it('nothing placed: nothing is ready', () => {
    const r = ready(emptyDesign());
    expect(r.areas.every((a) => a.met === 0 && a.total > 0)).toBe(true);
  });
  it('what is missing stays in the count, and no area is complete with something open', () => {
    const r = ready(full(sampleDesign('demonstration-home')!));
    for (const a of r.areas) {
      expect(a.total).toBe(a.needs.length);
      expect(a.met === a.total).toBe(a.needs.every((n) => n.state === 'met'));
    }
    expect(r.areas.find((a) => a.id === 'professional')!.met).toBe(0);
    expect(r.counts.assumed).toBeGreaterThan(0);
  });
  it('a foundation without an engineer’s document is not complete', () => {
    const d = sampleDesign('demonstration-home')!;
    expect(area(d, 'foundation').met).toBe(0);
    const f = area({ ...d, foundation: { system: 'piers', containers: {}, floor: { treatment: 'retain' } } as Design['foundation'] }, 'foundation');
    expect(f.met).toBeGreaterThan(0);
    expect(f.met).toBeLessThan(f.total);
  });
  it('says what kind of document it is, and what stands before the next one', () => {
    expect(documentClass(ready(emptyDesign())).id).toBe('concept');
    const r = ready(full(sampleDesign('pinwheel-eight')!));
    const c = documentClass(r);
    expect(c.id).toBe('preliminary');
    expect(c.next!.open.map((o) => o.label)).toContain('Geometry');
    // the systems come after the geometry they stand in
    expect(c.next!.open.map((o) => o.label)).not.toContain('Plumbing');
    // with an error left it is only a concept, whatever else is entered
    const worse = { ...r, areas: r.areas.map((a) => (a.id === 'geometry' ? { ...a, needs: [{ state: 'error' as const, text: 'x' }, ...a.needs] } : a)) };
    expect(documentClass(worse).id).toBe('concept');
    // with everything met it still waits for people
    const all = { ...r, areas: r.areas.map((a) => ({ ...a, needs: a.needs.map((n) => ({ ...n, state: 'met' as const })) })) };
    expect(documentClass(all)).toMatchObject({ id: 'pending', next: null });
    expect(classText(documentClass(all))).toMatch(/Only licensed professionals/);
  });
  it('the plans show the same table as the screen, and no percentage', () => {
    const d = full(sampleDesign('pinwheel-eight')!);
    const takeoff = computeTakeoffV2(d);
    const p = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff, rooms: [], parts: ['roof'] } as never);
    const r = readiness({ doc: d, takeoff, prices: null, now: new Date(0) });
    const s = p.doc.sections.find((x) => x.heading === 'What is known and what is open')!;
    expect(s.table!.rows.map((x) => [x[0], x[1]])).toEqual(r.areas.map((a) => [a.label, `${a.met} of ${a.total}`]));
    expect(JSON.stringify(s)).not.toMatch(/%/);
    expect(String(p.doc.sections.find((x) => x.heading === 'Summary')!.table!.rows.find((x) => x[0] === 'Kind of document')![1])).toMatch(/^Preliminary design\./);
  });
  it('never calls a design safe, approved or ready to build', () => {
    const r = ready(full(sampleDesign('demonstration-home')!));
    // “no approved product” is about the shopping list
    const said = r.areas.flatMap((a) => a.needs.map((n) => n.text)).join(' ').replaceAll('no approved product', '');
    expect(said).not.toMatch(/\b(is safe|approved|construction-ready|permit-ready|compliant)\b/i);
  });
});

describe('roof plan and riser diagrams', () => {
  const plans = (d: Design, parts: string[]) => buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts } as never);
  const words = (s: { prims: readonly { t: string }[] }) => s.prims.flatMap((p) => (p.t === 'text' ? [(p as unknown as { text: string }).text] : []));
  it('no roofing design: no slope is given, the courtyard needs a drain and is not roof area', () => {
    const d = drawnBefore('pinwheel-eight');
    const p = plans(d, ['roof']);
    const w = words(p.sheets.get('roof-0')!);
    expect(w).toContain('open to the sky');
    expect(w).toContain('needs a drain');
    expect(w.filter((x) => x === 'factory roof')).toHaveLength(8);
    expect(w.some((x) => /in 12/.test(x))).toBe(false);
    // 8 boxes of 12,192 × 2,438 mm: 2,559.6 sq ft, without the 576 of the courtyard
    expect(p.doc.sections.find((s) => s.heading.startsWith('Roof plan'))!.paragraphs!.join(' ')).toContain('2,559.6');
  });
  it('a roofing design shows its slope and which way each roof drains', () => {
    const d = sampleDesign('demonstration-home')!;
    const p = plans({ ...d, roofing: { system: 'tpo', config: 'shed', pitchIn12: 0.25, roofs: {}, openings: {} } as unknown as Design['roofing'] }, ['roof']);
    expect(words(p.sheets.get('roof-0')!)).toContain('0.25 in 12');
    const rows = p.doc.sections.find((s) => s.heading.startsWith('Roof plan'))!.table!.rows;
    expect(rows.every((r) => /^(north|south|east|west)$/.test(String(r.at(-1))))).toBe(true);
  });
  it('water and drains are drawings of their own; every trap says its vent is not designed', () => {
    const d = full(sampleDesign('demonstration-home')!);
    const p = plans(d, ['plumbing']);
    const all = [...p.sheets].filter(([k]) => k.startsWith('riser-')).flatMap(([, s]) => words(s));
    const [water, waste] = [all, all];
    expect(all).toEqual(expect.arrayContaining(['Water riser diagram', 'Drain riser diagram']));
    expect(water.some((x) => x.startsWith('Water in'))).toBe(true);
    const drained = plumbingPlan(d).fixtures.filter((f) => f.drainIn > 0 && f.type !== 'dishwasher');
    expect(waste.filter((x) => x.endsWith('vent not designed'))).toHaveLength(drained.length);
    expect(p.doc.sections.flatMap((s) => s.paragraphs ?? []).join(' ')).toMatch(/enough fall is not known/);
  });
});
