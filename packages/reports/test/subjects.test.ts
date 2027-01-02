/** All that is open in one list, by subject (cost directive, section 72). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { EditorStore, savePermit } from '@contain3r/editor-core';
import { withElectrical, withHvac } from '@contain3r/engine';
import { SUBJECTS, SUBJECT_IDS, designCheck, planCost, subjectOf, unpricedWork } from '../src/index.js';

const d = withHvac(withElectrical(sampleDesign('two-bedroom', new Date(0))!));
describe('the list of all that is open', () => {
  const c = designCheck(d);
  it('has one subject for each finding, whatever the home', () => {
    for (const m of SAMPLE_DESIGNS.filter((_, i) => i % 7 === 0)) for (const x of designCheck(sampleDesign(m.id, new Date(0))!).findings) expect(SUBJECT_IDS, x.rule).toContain(subjectOf(x));
    expect(Object.keys(SUBJECTS)).toHaveLength(11);
  });
  it('puts water from above, the site and the trades where somebody looks for them', () => {
    expect(subjectOf({ rule: 'roof.none', category: 'envelope' })).toBe('waterproofing');
    expect(subjectOf({ rule: 'weather.courtyard-drainage', category: 'envelope' })).toBe('waterproofing');
    expect(subjectOf({ rule: 'envelope.insulation-none', category: 'envelope' })).toBe('energy');
    expect(subjectOf({ rule: 'site.open', category: 'foundation' })).toBe('foundation');
    expect(subjectOf({ rule: 'trades.drain-and-beam', category: 'trades' })).toBe('plumbing');
  });
  it('names every kind of work without a price, once', () => {
    expect(c.papers.filter((x) => x.subject === 'cost')).toHaveLength(unpricedWork(planCost(d)).length);
    expect(new Set(c.papers.map((x) => x.id)).size).toBe(c.papers.length);
  });
  it('keeps the numbers when something else changes', () => {
    const named: Design = { ...d, name: 'Another name' };
    expect(designCheck(named).papers.map((x) => x.id)).toEqual(c.papers.map((x) => x.id));
  });
  it('says when the budget is not enough, and when a permit is for an earlier design', () => {
    const short = designCheck({ ...d, budget: { ...d.budget, totalCents: 100_00 } } as Design).papers;
    expect(short[0]!.text).toMatch(/over the budget/);
    const st = new EditorStore(d);
    st.execute(savePermit({ step: 'submitted', date: '2027-01-02', by: 'Department' }));
    expect(designCheck(st.doc).papers.some((x) => x.open === 'readiness')).toBe(false);
    const gone = Object.values(st.doc.entities).find((e) => e.kind === 'opening')!.id;
    const changed = { ...st.doc, entities: Object.fromEntries(Object.entries(st.doc.entities).filter(([k]) => k !== gone)) } as Design;
    expect(designCheck(changed).papers.some((x) => x.open === 'readiness')).toBe(true);
  });
  it('an empty design has nothing to settle on paper', () => expect(designCheck({ ...d, entities: {} }).papers).toEqual([]));
});
