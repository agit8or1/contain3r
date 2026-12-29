/** Conditions at the building site (blueprint directive §6): checked edits, one undo step each, kept in the file. */
import { describe, expect, it } from 'vitest';
import { CONDITIONS, CONDITION_IDS, conditionDef, conditionFiles, emptyDesign, validateDesign } from '@contain3r/model/v4';
import { EditorStore, setCondition } from '../src/index.js';

const open = (raw: unknown) => {
  const r = validateDesign(JSON.parse(JSON.stringify(raw)));
  if (!r.ok) throw new Error('not opened');
  return r;
};

describe('site conditions', () => {
  it('enter, change the source, undo, take out', () => {
    const s = new EditorStore(emptyDesign());
    expect(s.execute(setCondition('frostIn', { value: 36, source: 'own' })).ok).toBe(true);
    expect(s.execute(setCondition('frostIn', { value: 36, source: 'official', reference: 'County table' })).ok).toBe(true);
    s.undo();
    expect(s.doc.conditions).toEqual({ frostIn: { value: 36, source: 'own' } });
    expect(s.execute(setCondition('frostIn', null)).ok).toBe(true);
    expect(s.doc.conditions).toBeUndefined();
  });
  it('refuses what cannot be right, with the name of the field', () => {
    const s = new EditorStore(emptyDesign());
    expect(s.execute(setCondition('windMph', { value: 900, source: 'own' }))).toMatchObject({ ok: false, error: expect.stringMatching(/Design wind speed/) });
    expect(s.execute(setCondition('exposure', { value: 'Z', source: 'own' })).ok).toBe(false);
    expect(s.execute(setCondition('soil', { value: '', source: 'own' })).ok).toBe(false);
    expect(s.doc.conditions).toBeUndefined();
  });
  it('every condition is kept when a design is saved and opened again', () => {
    const s = new EditorStore(emptyDesign());
    for (const id of CONDITION_IDS) {
      const d = conditionDef(id);
      const value = d.type === 'number' ? Math.max(1, d.min) : d.type === 'choice' ? d.options[0]! : CONDITIONS[id].label;
      expect(s.execute(setCondition(id, { value, source: 'engineer', reference: 'R-1' })).ok, id).toBe(true);
    }
    const r = open(s.doc);
    expect(r.design.conditions).toEqual(s.doc.conditions);
    expect(Object.keys(r.design.conditions!)).toHaveLength(CONDITION_IDS.length);
  });
  it('the survey itself: attached once, named for every entry it answers, kept in the file', () => {
    const s = new EditorStore(emptyDesign());
    const file = { name: 'survey.pdf', mediaType: 'application/pdf', bytes: 2048, sha256: 'ab'.repeat(32) };
    expect(s.execute(setCondition('setbacks', { value: '25 ft', source: 'official', file })).ok).toBe(true);
    expect(s.execute(setCondition('easements', { value: 'none', source: 'official', file })).ok).toBe(true);
    expect(s.execute(setCondition('soil', { value: 'Sand', source: 'own', file: { ...file, sha256: 'x' } })).ok).toBe(false);
    const c = open(s.doc).design.conditions!;
    expect(c).toEqual(s.doc.conditions);
    expect(conditionFiles(c)).toEqual([file]);
  });
  it('one bad entry is dropped with a warning and the others stay; an old design has none', () => {
    const r = open({ ...emptyDesign(), conditions: { frostIn: { value: 'deep', source: 'own' }, soil: { value: 'clay', source: 'own' }, moon: { value: 1, source: 'own' } } });
    expect(r.design.conditions).toEqual({ soil: { value: 'clay', source: 'own' } });
    expect(r.issues.filter((w) => JSON.stringify(w).includes('conditions.'))).toHaveLength(2);
    expect(open(emptyDesign()).design.conditions).toBeUndefined();
  });
});
