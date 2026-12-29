/** The ceiling plan: lights and their switches, places from the walls, and that it is only made when asked for. */
import { describe, expect, it } from 'vitest';
import { deviceDef, sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { drawingFaults } from '@contain3r/render2d';
import { BUILD_PLAN_PARTS, buildPlans, finishHome, type BuildPlanPart } from '../src/index.js';
import { ceilingPlan } from '../src/ceilings.js';

const home = (id: string): Design => finishHome(sampleDesign(id)!, { electrical: true, hvac: true, space: false }).design;
const plans = (d: Design, parts?: BuildPlanPart[]) => buildPlans({ project: { name: d.name, revision: 1, appVersion: 't' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, ...(parts ? { parts } : {}) });
const studio = home('garden-studio');
const ten = home('courtyard-ten');

describe('ceiling plan', () => {
  it.each([['garden-studio', studio], ['courtyard-ten', ten]] as const)('%s: everything on a ceiling indoors has a mark of its own', (_, d) => {
    const c = ceilingPlan(d);
    const things = c.rooms.flatMap((r) => r.things);
    const up = Object.values(d.entities).filter((e) => e.kind === 'device' && deviceDef(e.type).mount === 'ceiling');
    expect(up.length).toBeGreaterThan(3);
    for (const e of up) expect(things.filter((x) => x.id === e.id), e.id).toHaveLength(1);
    expect(new Set(things.map((x) => x.mark)).size).toBe(things.length);
  });
  it('a light has the letter of the switches in its room, and no switch of another room has it', () => {
    const c = ceilingPlan(ten);
    const letter = (m: string) => m.replace(/\d+$/, '');
    const rooms = new Map(c.rooms.flatMap((r) => r.things.filter((x) => x.switches !== null).map((x) => [letter(x.mark), r.room.key] as const)));
    for (const r of c.rooms) for (const x of r.things) if (x.switches !== null) expect(rooms.get(letter(x.mark))).toBe(r.room.key);
    for (const x of c.rooms.flatMap((r) => r.things)) if (x.switches) expect([...c.marks.values()].filter((m) => m === letter(x.mark))).toHaveLength(x.switches);
  });
  it('places are measured from the finished walls', () => {
    const r = ceilingPlan(studio).rooms.find((x) => x.room.finished!.rects.length === 1)!;
    const q = r.room.finished!.rects[0]!;
    const x = r.things.find((t) => t.westMm !== null)!;
    const e = studio.entities[x.id]!;
    if (e.kind !== 'device') throw new Error();
    expect(x.westMm).toBeCloseTo(e.cx - q.minX, 0);
    expect(x.northMm).toBeCloseTo(e.cy - q.minY, 0);
  });
  it('lights without a switch are said', () => {
    const d = { ...studio, entities: Object.fromEntries(Object.entries(studio.entities).filter(([, e]) => !(e.kind === 'device' && deviceDef(e.type).group === 'switch'))) };
    expect(plans(d, ['ceilings']).doc.sections.flatMap((s) => s.paragraphs ?? []).some((p) => /^No switch on the circuit of the lights in: .*Studio/.test(p))).toBe(true);
  });
  it('is made when asked for, without faults, and is not in the full package', () => {
    const r = plans(ten, ['ceilings']);
    expect([...r.sheets.values()].map((s) => s.number)).toEqual(['RC-101', 'RC-102']);
    for (const [k, s] of r.sheets) expect(drawingFaults(k, s), k).toEqual([]);
    expect(Object.keys(BUILD_PLAN_PARTS)).not.toContain('ceilings');
    expect([...plans(studio).sheets.keys()].some((k) => k.startsWith('ceiling'))).toBe(false);
  });
});

describe('smoke alarms', () => {
  it('one open room to live and sleep in has one; every storey and every bedroom keeps its own', () => {
    const alarms = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'device' && e.type === 'smokeAlarm');
    expect(alarms(studio)).toHaveLength(1);
    for (const l of ten.levels) expect(alarms(ten).some((e) => e.levelId === l.id)).toBe(true);
    const beds = designSnapshot(ten).rooms.filter((r) => r.use === 'bedroom').length;
    expect(beds).toBeGreaterThan(1);
    expect(alarms(ten).length).toBeGreaterThanOrEqual(beds + ten.levels.length);
  });
});
