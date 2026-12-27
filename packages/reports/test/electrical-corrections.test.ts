/** Each electrical finding is corrected by itself: only what is missing is added, only the misplaced device moves. */
import { describe, expect, it } from 'vitest';
import { wizardDesign, type Design, type DeviceEntity, type Entity } from '@contain3r/model/v4';
import { withElectrical } from '@contain3r/engine';
import { corrections, findings } from '../src/index.js';

const devices = (d: Design) => Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device');
const base = withElectrical(wizardDesign({ bedrooms: 2 }, new Date(0)));
const without = (d: Design, gone: (e: DeviceEntity) => boolean): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'device' && gone(e)))) as Record<string, Entity> });
/** as a person leaves them: none of them the program's own */
const mine = (d: Design): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => { if (e.kind !== 'device') return [id, e]; const mine = { ...e }; delete mine.auto; return [id, mine as Entity]; })) });

describe('missing devices', () => {
  it.each([
    ['electrical.no-panel', (e: DeviceEntity) => e.type === 'panel'],
    ['electrical.no-smoke-alarm', (e: DeviceEntity) => e.type === 'smokeAlarm'],
    ['electrical.appliance', (e: DeviceEntity) => e.type === 'outletRange'],
  ] as const)('%s: added, everything else as it was', (rule, gone) => {
    const d = mine(without(base, gone));
    const x = findings(d).find((q) => q.rule === rule)!;
    expect(x).toBeDefined();
    const p = corrections(d, x).proposals[0]!;
    expect(p.label).toMatch(/^Add/);
    for (const e of devices(d)) expect(p.next.entities[e.id]).toEqual(e);
    expect(devices(p.next).length).toBeGreaterThan(devices(d).length);
    expect(findings(p.next).some((q) => q.id === x.id)).toBe(false);
  });
});

describe('a device in a wrong place', () => {
  const fridge = devices(base).find((e) => e.circuit === 'Refrigerator')!;
  const bad: DeviceEntity = { ...fridge, id: 'mine', type: 'switch', heightMm: 1168 };
  delete bad.auto;
  delete bad.circuit;
  const d: Design = { ...base, entities: { ...base.entities, mine: bad } };
  const x = findings(d).find((q) => q.rule === 'electrical.hidden')!;
  it('is moved alone, and only when asked when a person placed it', () => {
    expect(x.ids).toEqual(['mine']);
    const p = corrections(d, x).proposals[0]!;
    expect(p.asks).toBe(true);
    expect(Object.values(p.next.entities).filter((e) => d.entities[e.id] !== e).map((e) => e.id)).toEqual(['mine']);
    expect(findings(p.next).some((q) => q.rule === 'electrical.hidden')).toBe(false);
  });
  it('stays when it is locked', () => {
    const l: Design = { ...d, entities: { ...d.entities, mine: { ...bad, locked: true } } };
    const r = corrections(l, findings(l).find((q) => q.rule === 'electrical.hidden')!);
    expect(r.proposals).toEqual([]);
    expect(r.reason).toMatch(/locked/);
  });
});
