/** A tick "engineered" counts for the design it was given for (directive of 2026-12-31, priority 0). */
import { describe, expect, it } from 'vitest';
import { documentStatus, foundationRecord, elementFingerprint, fingerprint, sampleDesign, upliftRecord, validateDesign, type Design } from '@contain3r/model/v4';
import { foundationWarnings, roofingWarnings, supportPlan } from '@contain3r/engine';
import { EditorStore, moveEntities, setCondition, setFoundation, setProps, setRoofing, startFoundation, startRoofing } from '../src/index.js';

const store = () => {
  const s = new EditorStore(sampleDesign('two-bedroom')!);
  if (!s.doc.foundation) s.execute(startFoundation());
  if (!s.doc.roofing) s.execute(startRoofing());
  return s;
};
const box = (d: Design) => Object.values(d.entities).find((e) => e.kind === 'container')!.id;

describe('records that something is engineered', () => {
  it('the foundation: current until a container moves, and current again when that is undone', () => {
    const s = store();
    expect(foundationRecord(s.doc)).toBe('none');
    s.execute(setFoundation({ engineered: { documented: true, reference: 'F-1' } }));
    expect(foundationRecord(s.doc)).toBe('current');
    expect(supportPlan(s.doc).basis).toBe('documented');
    s.execute(moveEntities([box(s.doc)], 0, 3000));
    expect(foundationRecord(s.doc)).toBe('changed');
    expect(supportPlan(s.doc).basis).toBe('entered');
    expect(foundationWarnings(s.doc).find((w) => w.code === 'not-engineered')!.message).toMatch(/has changed since/);
    s.undo();
    expect(foundationRecord(s.doc)).toBe('current');
  });
  it('soil, piers and openings in the steel count; names and the reference do not', () => {
    const after = (f: (s: EditorStore) => void) => {
      const s = store();
      s.execute(setFoundation({ engineered: { documented: true } }));
      f(s);
      return foundationRecord(s.doc);
    };
    expect(after((s) => s.execute(setCondition('soil', { value: 'Clay', source: 'own' })))).toBe('changed');
    expect(after((s) => s.execute(setFoundation({ intermediatePerSide: 2 })))).toBe('changed');
    expect(after((s) => { const o = Object.values(s.doc.entities).find((e) => e.kind === 'opening' && e.hostId !== null && s.doc.entities[e.hostId]?.kind === 'container')!; s.execute(setProps(o.id, { widthMm: 700 })); })).toBe('changed');
    expect(after((s) => s.execute(setProps(box(s.doc), { label: 'Another name' })))).toBe('current');
    expect(after((s) => s.execute(setFoundation({ engineered: { ...s.doc.foundation!.engineered!, reference: 'F-2' } })))).toBe('current');
  });
  it('ticked again, it covers the design as it is then; a tick taken away leaves nothing behind', () => {
    const s = store();
    s.execute(setFoundation({ engineered: { documented: true } }));
    s.execute(moveEntities([box(s.doc)], 0, 3000));
    s.execute(setFoundation({ engineered: { documented: true } }));
    expect(foundationRecord(s.doc)).toBe('current');
    s.execute(setFoundation({ engineered: { ...s.doc.foundation!.engineered!, documented: false } }));
    expect(s.doc.foundation!.engineered).toEqual({ documented: false });
  });
  it('the roof against wind: a higher wind speed or another roof needs the engineer again', () => {
    const s = store();
    s.execute(setRoofing({ uplift: { documented: true } }));
    expect(upliftRecord(s.doc)).toBe('current');
    expect(roofingWarnings(s.doc).map((w) => w.code)).not.toContain('uplift');
    s.execute(setCondition('windMph', { value: 170, source: 'own' }));
    expect(upliftRecord(s.doc)).toBe('changed');
    expect(roofingWarnings(s.doc).find((w) => w.code === 'uplift')!.message).toMatch(/has changed since/);
  });
  it('a tick from an older file is kept, and is not taken for an approval of the design as it is now', () => {
    const d = structuredClone(store().doc) as Design;
    d.foundation!.engineered = { documented: true, reference: 'old' };
    expect(validateDesign(d).ok).toBe(true);
    expect(foundationRecord(d)).toBe('unrecorded');
    const s = new EditorStore(d);
    s.execute(setFoundation({ engineered: { documented: true, reference: 'old, sheet 2' } }));
    expect(foundationRecord(s.doc)).toBe('unrecorded');
    s.execute(setFoundation({ engineered: { documented: true, reference: 'old, sheet 2' } }));
    expect(foundationRecord(s.doc)).toBe('current');
  });
});

it('a document for the whole project is out of date once a container moves; one approved under the old rule keeps it', () => {
  const s = store();
  const doc = { id: 'p', title: 'Whole home', kind: 'calculation' as const, elements: ['project'] };
  const at = (d: Design, fp: string) => documentStatus(d, { ...doc, approval: { at: '2026-12-31T00:00:00Z', fingerprints: { project: fp } } }).state;
  const fresh = elementFingerprint(s.doc, 'project');
  const old = fingerprint([[], [], []]);
  expect([at(s.doc, fresh), at(s.doc, old)]).toEqual(['approved', 'approved']);
  s.execute(moveEntities([box(s.doc)], 0, 3000));
  expect([at(s.doc, fresh), at(s.doc, old)]).toEqual(['invalidated', 'approved']);
});
