import { describe, expect, it } from 'vitest';
import { approvalFingerprints, emptyDesign, emptyStructure, starterWeatherproofing, validateDesign, type Design, presetDesign } from '@contain3r/model/v4';
import { CHECKLIST_PHASES, computeTakeoffV2, constructionChecklist, type ChecklistTask } from '../src/index.js';

const FT = 304.8;
const NOW = new Date('2026-12-22T12:00:00Z');
/** two containers; with `cut`, a 12 × 8 ft passage between them */
function design(cut = true): Design {
  const d = emptyDesign('pair', NOW);
  const L = d.levels[0]!.id;
  d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  if (cut) d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
  return d;
}
const list = (d: Design) => constructionChecklist(d, computeTakeoffV2(d));
const task = (d: Design, id: string): ChecklistTask | undefined => list(d).tasks.find((t) => t.id === id);
const tick = (d: Design, ...ids: string[]) => {
  d.checklist = { ...d.checklist, ...Object.fromEntries(ids.map((i) => [i, { state: 'done' as const, at: NOW.toISOString() }])) };
  return d;
};

describe('construction checklist', () => {
  it('nothing without containers', () => {
    expect(list(emptyDesign('x', NOW)).tasks).toEqual([]);
  });

  it('only the tasks the chosen methods need: no cutting, no supports, hot work or structural engineering', () => {
    const ids = list(design(false)).tasks.map((t) => t.id);
    for (const x of ['structural-engineering', 'temporary-supports', 'hot-work', 'wall-modifications', 'reinforcement', 'weld-inspection', 'windows-doors']) expect(ids).not.toContain(x);
    const cut = list(design()).tasks.map((t) => t.id);
    for (const x of ['structural-engineering', 'temporary-supports', 'hot-work', 'wall-modifications', 'reinforcement']) expect(cut).toContain(x);
  });

  it('every directive topic is covered once the design uses it', () => {
    const d = design();
    d.structure = emptyStructure();
    d.structure.connections.w = { id: 'w', elementId: 'j', category: 'opening-reinforcement', method: 'gmaw', location: 'site', basis: 'detail', joints: 2 };
    d.entities.o = { id: 'o', kind: 'opening', type: 'window', levelId: d.entities.a!.levelId, hostId: 'a', side: 'N', offsetMm: 4000, widthMm: 900, heightMm: 900, sillMm: 900 };
    const ids = list(d).tasks.map((t) => t.id);
    for (const x of ['structural-engineering', 'foundation-design', 'container-inspection', 'coating-assessment', 'temporary-supports', 'wall-modifications', 'reinforcement', 'weld-inspection', 'corrosion-protection', 'waterproofing', 'leak-test', 'roofing', 'rough-in', 'windows-doors', 'insulation', 'thermal-barrier', 'humidity-control', 'interior-finishes', 'final-verification'])
      expect(ids).toContain(x);
  });

  it('dependencies point only to listed, earlier tasks; a task left out passes its own on', () => {
    for (const d of [design(), design(false)]) {
      const { tasks } = list(d);
      tasks.forEach((t, i) => {
        expect(CHECKLIST_PHASES[t.phase]).toBeTruthy();
        for (const a of t.after) expect(tasks.findIndex((x) => x.id === a), `${t.id} after ${a}`).toSatisfy((k: number) => k >= 0 && k < i);
      });
    }
    // corrosion protection follows the cutting, or without any, the containers being set: they were bought after their coatings were assessed
    expect(task(design(), 'corrosion-protection')!.after).toEqual(['reinforcement']);
    expect(task(design(), 'reinforcement')!.after).toEqual(['wall-modifications']);
    expect(task(design(false), 'corrosion-protection')!.after).toEqual(['set-containers']);
  });

  it('everything is looked at before the walls are closed; what is open is named', () => {
    const d = design(false);
    d.entities.w = { id: 'w', kind: 'furniture', type: 'washer', levelId: d.entities.a!.levelId, cx: 0, cy: 0, rot: 0 };
    d.insulation = presetDesign('A');
    const t = task(d, 'hold-closure')!;
    expect(t.issues.join(' ')).toMatch(/1 fixture needs a panel that opens/);
  });

  it('waits for the tasks before it, then is ready', () => {
    const d = design(false);
    expect(task(d, 'permits')!.status).toBe('ready');
    expect(task(d, 'coating-assessment')).toMatchObject({ status: 'blocked', waitingFor: ['container-inspection'] });
    expect(task(tick(d, 'container-inspection'), 'coating-assessment')).toMatchObject({ status: 'ready', waitingFor: [] });
  });

  it('a ticked task with open points needs attention and does not release the next ones', () => {
    const d = tick(design(), 'permits', 'container-inspection', 'structural-engineering');
    const t = task(d, 'structural-engineering')!;
    expect(t.status).toBe('attention');
    expect(t.professional).toMatch(/engineer/);
    expect(t.issues.join(' ')).toMatch(/no reinforcement entered/);
    expect(task(d, 'foundation-design')!.waitingFor).toEqual(['survey', 'structural-engineering']);
    // through the foundation and the containers, the supports wait too
    expect(task(d, 'temporary-supports')!.status).toBe('blocked');
  });

  it('done once an approved document covers the work; unticked problems come back when the design changes', () => {
    const d = tick(design(), 'permits', 'container-inspection', 'structural-engineering');
    d.structure = emptyStructure();
    d.structure.sections.s = { id: 's', shape: 'hss-square', designation: 'TEST', weightPlf: 1 };
    d.structure.members.m = { id: 'm', elementId: 'j', role: 'header', sectionId: 's', length: 'span-plus-bearing', bearingIn: 6, count: 1, location: 'shop' };
    d.structure.connections.c = { id: 'c', elementId: 'j', category: 'opening-reinforcement', method: 'bolted', location: 'site', basis: 'detail', joints: 2, boltsPerJoint: 2 };
    d.structure.documents.doc = { id: 'doc', title: 'S-1', kind: 'drawing', elements: ['j'] };
    d.structure.documents.doc.approval = { at: NOW.toISOString(), fingerprints: approvalFingerprints(d, d.structure.documents.doc) };
    // the size of the opening is still flagged for the engineer, who has approved it
    const before = task(d, 'structural-engineering')!;
    expect(before.issues.join(' ')).not.toMatch(/no engineering document|after it was approved/);
    (d.entities.j as { removal: { widthMm: number } }).removal.widthMm -= 200;
    expect(task(d, 'structural-engineering')!.issues.join(' ')).toMatch(/changed after it was approved/);
  });

  it('points of the design’s own checks and missing designs are the unresolved prerequisites', () => {
    const d = design();
    expect(task(d, 'waterproofing')!.issues).toEqual(['No weatherproofing design is entered for this design yet.']);
    d.weatherproofing = starterWeatherproofing();
    expect(task(d, 'waterproofing')!.issues.join()).not.toMatch(/No weatherproofing design/);
    expect(task(d, 'hot-work')!.issues.length).toBe(5);
    d.structure = { ...emptyStructure(), safety: { coatings: true, ventilation: true } };
    expect(task(d, 'hot-work')!.issues.length).toBe(3);
  });

  it('a task can be marked not needed, except one for a professional', () => {
    const d = design(false);
    d.checklist = { 'leak-test': { state: 'not-needed' }, permits: { state: 'not-needed' } };
    expect(task(d, 'leak-test')!.status).toBe('not-needed');
    expect(task(d, 'permits')!.status).not.toBe('not-needed');
  });

  it('stops before anything is covered: nothing is insulated, closed or tiled before someone has looked', () => {
    const d = design();
    const L = d.entities.a!.levelId;
    expect(task(d, 'hold-wet-areas')).toBeUndefined();
    d.entities.s = { id: 's', kind: 'furniture', type: 'showerMedium', levelId: L, cx: 0, cy: 0, rot: 0 } as Design['entities'][string];
    const waits = (id: string, on: string): boolean => {
      const t = task(d, id)!;
      return t.after.some((a) => a === on || waits(a, on));
    };
    for (const [id, on] of [['insulation', 'hold-services'], ['hold-closure', 'insulation'], ['hold-wet-areas', 'hold-closure'], ['interior-finishes', 'hold-wet-areas'], ['final-verification', 'hold-closure']] as const) expect(waits(id, on), `${id} after ${on}`).toBe(true);
    // everything else finished: the stop alone still holds the insulation back
    tick(d, ...list(d).tasks.map((t) => t.id).filter((id) => id !== 'hold-services'));
    expect(task(d, 'insulation')!.waitingFor).toEqual(['hold-services']);
    d.checklist = { ...d.checklist, 'hold-services': { state: 'not-needed' } };
    expect(task(d, 'hold-services')!.status).not.toBe('not-needed');
    expect(list(d).tasks.filter((t) => t.hold).every((t) => t.label.startsWith('STOP: '))).toBe(true);
  });

  it('marks are saved with the design; bad ones are dropped with a warning', () => {
    const d = tick(design(), 'permits');
    const raw = JSON.parse(JSON.stringify(d));
    raw.checklist['Bad Key'] = { state: 'done' };
    raw.checklist.roofing = { state: 'maybe' };
    const r = validateDesign(raw);
    expect(r.ok && r.design.checklist).toEqual({ permits: { state: 'done', at: NOW.toISOString() } });
    expect(r.ok && r.issues.filter((i) => /checklist/.test(i.path)).length).toBe(2);
  });
});
