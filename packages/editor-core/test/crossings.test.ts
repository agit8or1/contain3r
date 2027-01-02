/** What is settled for the places where services pass the steel (cost directive, section 60). */
import { describe, expect, it } from 'vitest';
import { parseDesignFile, sampleDesign, serializeDesignV4, type CrossingEntry, type Design } from '@contain3r/model/v4';
import { canShare, crossingBook, crossingSpot, passageRegister } from '@contain3r/engine';
import { planCost } from '@contain3r/reports';
import { EditorStore, setCrossing, settleCrossings } from '../src/index.js';

const store = () => new EditorStore(structuredClone(sampleDesign('pinwheel-eight-b', new Date(0))!));
const FULL: CrossingEntry = { holeIn: 6, sleeve: 'steel sleeve, welded', water: 'flange and sealant', air: 'sealant', rust: 'zinc primer', fire: 'none asked for', state: 'agreed', by: 'A. Engineer', date: '2027-01-02' };
const find = (d: Design, id: string) => crossingBook(d).list.find((s) => s.x.id === id)!;
describe('places where services pass the steel', () => {
  it('are open until every point is entered, and the entries change no cost', () => {
    const s = store();
    const book = crossingBook(s.doc);
    expect(book).toMatchObject({ settled: 0, problems: 0, gone: [] });
    const x = book.list[0]!.x;
    const cost = planCost(s.doc).totalCents;
    expect(s.execute(setCrossing(x.id, { ...FULL, place: crossingSpot(x) })).ok).toBe(true);
    expect(find(s.doc, x.id)).toMatchObject({ problems: [], open: [] });
    expect(crossingBook(s.doc).settled).toBe(1);
    expect(planCost(s.doc).totalCents).toBe(cost);
    s.undo();
    expect(s.doc.crossings).toBeUndefined();
  });
  it('a hole no larger than its pipe, and a place that has moved, are said', () => {
    const s = store();
    const x = passageRegister(s.doc).find((q) => q.pipeIn !== null)!;
    s.execute(setCrossing(x.id, { holeIn: x.pipeIn!, state: 'agreed', place: 'elsewhere' }));
    expect(find(s.doc, x.id).problems.join()).toMatch(/no larger than the pipe.*place has changed/);
  });
  it('cables and water, drains and fresh air, and gas with anything do not share a hole', () => {
    expect(canShare('lineset', 'condensate')).toBe(true);
    for (const [a, b] of [['power', 'cold'], ['intake', 'exhaust'], ['gas', 'power'], ['drain', 'drain'], ['outdoor', 'drain']] as const) { expect(canShare(a, b)).toBe(false); expect(canShare(b, a)).toBe(false); }
    const s = store();
    const xs = passageRegister(s.doc);
    const wire = xs.find((q) => q.trade === 'electrical')!;
    const drain = xs.find((q) => q.service === 'drain')!;
    s.execute(settleCrossings({ [wire.id]: { hole: 'H1' }, [drain.id]: { hole: 'H1' } }));
    expect(find(s.doc, wire.id).problems.join()).toMatch(/cables and water do not share/);
    expect(find(s.doc, drain.id).problems.join()).toContain(wire.mark);
  });
  it('cold and hot water of one fixture can share; those of two fixtures in different places cannot', () => {
    const s = store();
    const xs = passageRegister(s.doc);
    const hot = xs.find((q) => q.service === 'hot')!;
    const cold = xs.find((q) => q.id === hot.id.replace('hot', 'cold'))!;
    s.execute(settleCrossings({ [hot.id]: { hole: 'A' }, [cold.id]: { hole: 'A' } }));
    expect(find(s.doc, hot.id).problems).toEqual([]);
    const far = xs.find((q) => q.service === 'cold' && q.containerId !== hot.containerId)!;
    s.execute(settleCrossings({ [far.id]: { hole: 'A' } }));
    expect(find(s.doc, far.id).problems.join()).toMatch(/is in another place/);
  });
  it('entries outlive their fixture visibly, are kept in the file, and bad ones are refused', () => {
    const s = store();
    s.execute(settleCrossings({ 'drain:nobody': { sleeve: 'x' } }));
    expect(crossingBook(s.doc).gone).toEqual(['drain:nobody']);
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.crossings).toEqual({ 'drain:nobody': { sleeve: 'x' } });
    expect(s.execute(setCrossing('drain:nobody', { holeIn: -1 })).ok).toBe(false);
    s.execute(setCrossing('drain:nobody', null));
    expect(s.doc.crossings).toBeUndefined();
  });
});
