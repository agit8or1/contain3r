/** Each heating, cooling and air finding is corrected by itself: only what is missing is added. */
import { describe, expect, it } from 'vitest';
import { wizardDesign, type Design, type DeviceEntity, type Entity } from '@contain3r/model/v4';
import { hvacPlan, withElectrical, withHvac } from '@contain3r/engine';
import { corrections, findings } from '../src/index.js';

const devices = (d: Design) => Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device');
const base = withHvac(withElectrical(wizardDesign({ bedrooms: 2 }, new Date(0))));
const without = (d: Design, gone: (e: DeviceEntity) => boolean): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'device' && gone(e)))) as Record<string, Entity> });
const mine = (d: Design): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => { if (e.kind !== 'device') return [id, e]; const mine = { ...e }; delete mine.auto; return [id, mine as Entity]; })) });
// one that serves a room by itself
const plan = hvacPlan(base);
const alone = plan.zones.find((z) => z.marks.length === 1)!.marks[0];
const oneHead = plan.units.find((u) => u.mark === alone)!;

describe('missing heating, cooling and air devices', () => {
  it.each([
    ['hvac.unserved', (e: DeviceEntity) => e.id === oneHead.id, 'miniSplit'],
    ['hvac.no-outdoor', (e: DeviceEntity) => e.type === 'heatPump', 'heatPump'],
    ['hvac.no-hood', (e: DeviceEntity) => e.type === 'rangeHood', 'rangeHood'],
    ['fan', (e: DeviceEntity) => e.type === 'exhaustFan', 'exhaustFan'],
  ] as const)('%s: only that is added, everything else as it was', (rule, gone, type) => {
    const d = mine(without(base, gone));
    const x = findings(d).find((q) => (rule === 'fan' ? /^hvac\.(airless|no-fan)$/.test(q.rule) : q.rule === rule))!;
    expect(x).toBeDefined();
    const p = corrections(d, x).proposals[0]!;
    expect(p.label).toMatch(/^Add/);
    for (const e of devices(d)) expect(p.next.entities[e.id]).toEqual(e);
    const added = devices(p.next).filter((e) => !d.entities[e.id]);
    expect(added.length).toBeGreaterThan(0);
    expect(new Set(added.map((e) => e.type))).toEqual(new Set([type]));
    expect(findings(p.next).some((q) => q.id === x.id)).toBe(false);
  });
});
