/** Network and security; solar, battery and backup power (directive of 2027-01-01, sections 49 and 59). */
import { describe, expect, it } from 'vitest';
import { circuits, electricalMaterials, networkSurvey, openCircuits, powerSurvey, steelBetween, withElectrical } from '@contain3r/engine';
import { EditorStore, setNetwork, setPower } from '@contain3r/editor-core';
import { deviceDef, parseNetwork, parsePower, sampleDesign, type Design, type DeviceEntity, type DeviceType } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { buildPlans, findings, networkSections, planCheck, planCost, powerSections } from '../src/index.js';

const plain = sampleDesign('two-bedroom', new Date(0))!;
const home = withElectrical(plain);
const put = (d: Design, ...list: [DeviceType, number, number][]): Design => ({
  ...d,
  entities: { ...d.entities, ...Object.fromEntries(list.map(([type, cx, cy], n) => [`x${n}`, { id: `x${n}`, levelId: d.levels[0]!.id, kind: 'device', type, cx, cy, rot: 0, heightMm: deviceDef(type).heightMm } as DeviceEntity])) },
});
const changed = (d: Design, ...ms: Parameters<EditorStore['execute']>[0][]) => { const s = new EditorStore(d); for (const m of ms) s.execute(m); return s.doc; };

describe('network and security', () => {
  it('a home without any has no section, and its electrical layout counts as before', () => {
    expect(networkSurvey(home)).toBeNull();
    expect(networkSections(home)).toEqual([]);
    const more = put(home, ['accessPoint', 0, 0], ['camera', 500, 500], ['battery', 900, 900]);
    expect(electricalMaterials(more)).toEqual(electricalMaterials(home));
    expect(circuits(more)).toEqual(circuits(home));
    // an access point alone is no electrical layout
    expect(planCheck(put(plain, ['accessPoint', 0, 0])).some((i) => i.rule === 'electrical.none')).toBe(true);
  });
  it('a cable to each device once there is a cabinet; no length before', () => {
    const without = networkSurvey(put(home, ['accessPoint', 0, 0], ['camera', 3000, 0]))!;
    expect(without.runs.every((r) => r.lengthMm === null)).toBe(true);
    expect(without.terminations).toBe(0);
    const s = networkSurvey(put(home, ['networkRack', 0, 0], ['accessPoint', 3000, 1000]))!;
    const ap = s.runs.find((r) => r.device.type === 'accessPoint')!;
    // 3,000 + 1,000 along the walls and 2,400 − 1,219 up from the cabinet, with the slack of every cable here
    expect(ap.lengthMm! / (3000 + 1000 + 2400 - 1219)).toBeGreaterThan(1);
    expect(ap.lengthMm! / (3000 + 1000 + 2400 - 1219)).toBeLessThan(1.3);
    expect(s.terminations).toBe(2 * s.runs.length);
  });
  it('steel that stands between two points counts, a side that was taken out does not', () => {
    const boxes = Object.values(plain.entities).flatMap((e) => (e.kind === 'container' ? [e] : []));
    const L = plain.levels[0]!.id;
    const c = boxes[0]!;
    expect(steelBetween(plain, L, { x: c.cx, y: c.cy }, { x: c.cx + 100, y: c.cy })).toBe(0);
    const alone: Design = { ...plain, entities: { [c.id]: c } };
    expect(steelBetween(alone, L, { x: c.cx, y: c.cy }, { x: c.cx, y: c.cy + 20000 })).toBe(1);
    const join = Object.values(plain.entities).find((e) => e.kind === 'join' && !e.removal)!;
    if (join.kind !== 'join') throw new Error('no join');
    const [a, b] = [plain.entities[join.a], plain.entities[join.b]];
    if (a?.kind !== 'container' || b?.kind !== 'container') throw new Error('no containers');
    const [p, q] = [{ x: a.cx, y: a.cy }, { x: b.cx, y: b.cy }];
    expect(steelBetween(plain, L, p, q)).toBe(0);
    expect(steelBetween({ ...plain, entities: { [a.id]: a, [b.id]: b } }, L, p, q)).toBe(2);
  });
  it('says no room has a signal before a reach is entered, and a reading counts before the estimate', () => {
    const d = put(home, ['accessPoint', 0, 0]);
    expect(networkSurvey(d)!.cover.every((c) => c.state === 'not-said')).toBe(true);
    const e = changed(d, setNetwork({ openMm: 15000, behindSteelMm: 3000, source: 'data sheet' }));
    const cover = networkSurvey(e)!.cover;
    expect(cover.some((c) => c.state === 'expected')).toBe(true);
    for (const c of cover) expect(c.state, c.name).toBe(c.distanceMm! <= [15000, 3000][c.steel!]! ? 'expected' : 'doubtful');
    const key = cover[0]!.key;
    expect(networkSurvey(changed(e, setNetwork({ readings: { [key]: -67 } })))!.cover[0]).toMatchObject({ state: 'reading', dbm: -67 });
    expect(networkSections(e).flatMap((s) => s.paragraphs!).join(' ')).toMatch(/no radio survey/);
  });
});

describe('solar, battery and backup', () => {
  it('works out only what was entered', () => {
    expect(powerSurvey(home)).toBeNull();
    const some = powerSurvey(changed(home, setPower({ mount: 'roof', panels: 20 })))!;
    expect(some.solarWatts).toBeNull();
    expect(some.open.join(' ')).toMatch(/watts of the panels/);
    const names = circuits(home).map((c) => c.name).slice(0, 2);
    const d = changed(home, setPower({ mount: 'roof', panels: 20, panelWatts: 400, panelWidthMm: 1000, panelLengthMm: 2000, batteryWh: 10000, generatorWatts: 600, critical: { [names[0]!]: 300, [names[1]!]: 500 } }));
    const s = powerSurvey(d)!;
    expect(s.solarWatts).toBe(8000);
    expect(s.solarMm2).toBe(40e6);
    expect(s.criticalWatts).toBe(800);
    expect(s.hours).toBe(12.5);
    expect(s.generatorShort).toBe(true);
    // one that is not known: no sum and no hours
    const open = powerSurvey(changed(d, setPower({ critical: { [names[0]!]: 300, [names[1]!]: null } })))!;
    expect([open.criticalWatts, open.hours, open.generatorShort]).toEqual([null, null, null]);
    expect(powerSurvey(changed(d, setPower({ critical: { 'No such circuit': 100 } })))!.critical[0]!.gone).toBe(true);
  });
  it('panels on the steel roofs are for the engineer; on the ground they are not', () => {
    const rule = (d: Design) => findings(d).filter((f) => f.rule === 'structure.solar-roof');
    expect(rule(home)).toEqual([]);
    expect(rule(changed(home, setPower({ mount: 'roof' })))).toMatchObject([{ severity: 'professional' }]);
    expect(rule(changed(home, setPower({ mount: 'ground' })))).toEqual([]);
  });
  it('equipment waits for its product, and the estimate names what has no price', () => {
    const d = put(home, ['battery', 0, 0], ['evCharger', 900, 0], ['camera', 0, 900]);
    expect(openCircuits(d).filter((o) => o.why === 'product').map((o) => o.device.type)).toEqual(expect.arrayContaining(['battery', 'evCharger']));
    expect(openCircuits(d).some((o) => o.device.type === 'camera')).toBe(false);
    const [a, b] = [planCost(home), planCost(d)];
    expect(b.totalCents).toBe(a.totalCents);
    expect(b.excluded.map((x) => x.label)).toEqual(expect.arrayContaining(['Network and security', 'Solar, battery and backup power']));
    expect(powerSections(d)).toHaveLength(1);
  });
  it('a figure out of its range is refused, and a stored one left out by name', () => {
    expect(new EditorStore(home).execute(setPower({ panels: 2.5 })).ok).toBe(false);
    expect(parsePower({ panels: 10, panelWatts: -1, mount: 'moon' })).toEqual({ power: { panels: 10 }, bad: ['power.mount', 'power.panelWatts'] });
    expect(parseNetwork({ openMm: 'far', readings: { a: -60, b: 30 } })).toEqual({ network: { readings: { a: -60 } }, bad: ['network.openMm', 'network.readings'] });
    expect(changed(changed(home, setPower({ mount: 'roof' })), setPower({ mount: undefined })).power).toBeUndefined();
  });
  it('the electrical sheets print them', () => {
    const d = changed(put(home, ['networkRack', 0, 0], ['accessPoint', 2000, 0]), setPower({ mount: 'canopy', panels: 12 }));
    const doc = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['electrical'] }).doc;
    expect(doc.sections.map((s) => s.heading)).toEqual(expect.arrayContaining(['Network and security cables', 'Wi-Fi, room by room', 'Solar, battery and backup power']));
  });
});
