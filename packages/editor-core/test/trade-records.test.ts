/** Calculations of the trades count for the design they were made for, and clear what is open in the document class (directive, sections 3 and 36). */
import { describe, expect, it } from 'vitest';
import { TRADE_RECORD_IDS, parseDesignFile, sampleDesign, serializeDesignV4, tradeRecord, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { readiness } from '@contain3r/reports';
import { EditorStore, moveEntities, setCondition, setProps, setTradeRecord } from '../src/index.js';

const store = () => {
  const s = new EditorStore(withHvac(withElectrical(sampleDesign('two-bedroom')!)));
  for (const id of TRADE_RECORD_IDS) expect(s.execute(setTradeRecord(id, { documented: true, reference: `R-${id}` }))).toMatchObject({ ok: true });
  return s;
};
const states = (d: Design) => TRADE_RECORD_IDS.map((id) => tradeRecord(d, id));
const first = (d: Design, kind: string) => Object.values(d.entities).find((e) => e.kind === kind)!.id;
const open = (d: Design, id: 'electrical' | 'plumbing' | 'hvac') => readiness({ doc: d, takeoff: computeTakeoffV2(d), now: new Date('2027-01-01T00:00:00Z') }).areas.find((a) => a.id === id)!.needs.filter((n) => n.where === 'trade-records' || n.text.includes('has not read it'));

describe('calculations of the trades', () => {
  it('count until the home changes, and again when that is undone', () => {
    const s = store();
    expect(states(s.doc)).toEqual(['current', 'current', 'current']);
    s.execute(moveEntities([first(s.doc, 'container')], 0, 3000));
    expect(states(s.doc)).toEqual(['changed', 'changed', 'changed']);
    s.undo();
    expect(states(s.doc)).toEqual(['current', 'current', 'current']);
  });
  it('only what a calculation rests on makes it out of date', () => {
    const s = store();
    s.execute(setProps(first(s.doc, 'container'), { label: 'Another name' }));
    expect(states(s.doc)).toEqual(['current', 'current', 'current']);
    s.execute(setCondition('sewer', { value: 'Septic system', source: 'own' }));
    expect(states(s.doc)).toEqual(['current', 'current', 'changed']);
    s.execute(setCondition('facingDeg', { value: 90, source: 'own' }));
    expect(states(s.doc)).toEqual(['current', 'changed', 'changed']);
  });
  it('typing another reference does not confirm a record that is out of date; ticking it again does', () => {
    const s = store();
    s.execute(moveEntities([first(s.doc, 'container')], 0, 3000));
    s.execute(setTradeRecord('hvac', { documented: true, reference: 'R-2' }));
    expect(tradeRecord(s.doc, 'hvac')).toBe('changed');
    s.execute(setTradeRecord('hvac', { documented: true, reference: 'R-2' }));
    expect(tradeRecord(s.doc, 'hvac')).toBe('current');
    s.execute(setTradeRecord('hvac', null));
    expect(s.doc.tradeRecords).not.toHaveProperty('hvac');
  });
  it('a record settles the open point of its trade, and says that the program has not read it', () => {
    const s = store();
    for (const id of TRADE_RECORD_IDS) expect(open(s.doc, id)).toEqual([expect.objectContaining({ state: 'met', text: expect.stringMatching(new RegExp(`R-${id}.*has not read it`)) })]);
    s.execute(moveEntities([first(s.doc, 'container')], 0, 3000));
    for (const id of TRADE_RECORD_IDS) expect(open(s.doc, id)).toEqual([expect.objectContaining({ state: 'missing', text: expect.stringContaining('has changed since') })]);
  });
  it('is kept in the file; a tick that does not say what it covers is left out and named', () => {
    const s = store();
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.tradeRecords).toEqual(s.doc.tradeRecords);
    const bad = JSON.parse(serializeDesignV4(s.doc));
    (bad.design ?? bad).tradeRecords = { hvac: { documented: true }, plumbing: { documented: false, reference: 'asked for' }, roof: { documented: true } };
    const r = parseDesignFile(JSON.stringify(bad));
    expect(r.ok && r.design.tradeRecords).toEqual({ plumbing: { documented: false, reference: 'asked for' } });
    expect(JSON.stringify(r)).toContain('tradeRecords.hvac');
  });
});
