/** The plumbing plan and the bill of materials count the same valves; circuits follow the name of their room (directive 2026-12-27, 11.7 and 5.6). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { EditorStore, setSpaceTag } from '@contain3r/editor-core';
import { circuits, computeTakeoffV2, designSnapshot, plumbingPlan, renamedCircuits, withElectrical } from '../src/index.js';

const listed = (d: Design, item: string) => computeTakeoffV2(d).items.filter((l) => l.itemKey === item).reduce((a, l) => a + l.required, 0);

describe('valves', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id]))('%s: as many in the bill of materials as in the plumbing plan', (id) => {
    const d = sampleDesign(id)!;
    const w = plumbingPlan(d);
    const plan = (kind: string) => w.fittings.filter((f) => f.kind === kind).reduce((a, f) => a + f.qty, 0);
    expect(listed(d, 'plumbing.supply-stop')).toBe(plan('stop'));
    // the plan has one more, where water comes in, which belongs to no fixture
    const heaters = w.fixtures.filter((f) => f.type === 'waterHeater').length;
    expect(listed(d, 'plumbing.main-valve')).toBe(heaters);
    if (w.fixtures.length) expect(plan('mainValve')).toBe(1 + w.fixtures.filter((f) => /[hH]eater/.test(f.type)).length);
  });
});

describe('circuits named after a room', () => {
  it('get its new name, in one step that can be undone, and never the name of another circuit', () => {
    const d = withElectrical(sampleDesign('two-bedroom')!);
    const room = designSnapshot(d).rooms.find((r) => r.name === 'Bathroom')!;
    const named = (x: Design) => circuits(x).map((c) => c.name);
    expect(named(d)).toContain('Bathroom outlets');
    const s = new EditorStore(d);
    const rename = (name: string) => s.execute(setSpaceTag(room.key, { use: 'bathroom', name }, (after) => renamedCircuits(s.doc, after)));
    expect(rename('Guest bath').ok).toBe(true);
    expect(named(s.doc)).toContain('Guest bath outlets');
    expect(named(s.doc)).not.toContain('Bathroom outlets');
    expect(named(s.doc)).toHaveLength(named(d).length);
    s.undo();
    expect(named(s.doc)).toContain('Bathroom outlets');
    const other = Object.values(s.doc.entities).find((e): e is DeviceEntity => e.kind === 'device' && !!e.circuit?.startsWith('General'))!;
    const taken = { ...s.doc, entities: { ...s.doc.entities, [other.id]: { ...other, circuit: 'Spa outlets' } } } as Design;
    const after = { ...taken, spaces: { ...taken.spaces, [room.key]: { use: 'bathroom' as const, name: 'Spa' } } };
    expect([...new Set(renamedCircuits(taken, after).values())]).toEqual(['Spa outlets 2']);
  });
});
