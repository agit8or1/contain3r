/** Notes on findings (directive of 2027-01-01, sections 6, 7 and 91): kept, said beside the finding, and never in place of a correction. */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2 } from '@contain3r/engine';
import { EditorStore, setIssue } from '@contain3r/editor-core';
import { validateDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { buildPlans, closedIssues, findings, issueCount, issueSection, issueView } from '../src/index.js';

const list = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) });
const store = new EditorStore(sampleDesign('two-bedroom', new Date(0))!);
const before = list(store.doc);
const safety = before.find((x) => x.professional)!;
const comfort = before.find((x) => x.category === 'living')!;
const read = (x: unknown) => {
  const r = validateDesign(x);
  if (!r.ok) throw new Error('not read');
  return r;
};
const at = new Date('2027-01-01T10:00:00Z');

describe('notes on findings', () => {
  it('ask for what makes them worth something', () => {
    expect(store.execute(setIssue(safety.id, safety, { state: 'review' }, at)).ok).toBe(false);
    expect(store.execute(setIssue(safety.id, safety, { state: 'deferred', note: '  ' }, at)).ok).toBe(false);
    expect(store.execute(setIssue(comfort.id, comfort, { state: 'not-applicable' }, at)).ok).toBe(false);
    expect(store.execute(setIssue('elsewhere', comfort, { state: 'deferred', note: 'x' }, at)).ok).toBe(false);
    expect(store.doc.issues).toBeUndefined();
  });

  it('do not take a finding for a professional out of the list, whatever is entered', () => {
    expect(store.execute(setIssue(safety.id, safety, { state: 'not-applicable', note: 'Measured on site' }, at)).ok).toBe(true);
    const now = list(store.doc);
    expect(now).toEqual(before);
    const x = now.find((q) => q.id === safety.id)!;
    expect(issueView(x, store.doc)).toMatchObject({ settled: false, changed: false, says: expect.stringContaining('still open') });
  });

  it('a matter of comfort marked with its reason is listed apart, until it changes', () => {
    store.execute(setIssue(comfort.id, comfort, { state: 'not-applicable', note: 'We like it so' }, at));
    expect(issueView(comfort, store.doc)!.settled).toBe(true);
    const n = issueCount(before, store.doc);
    expect(n.settled).toBe(1);
    expect(n.own + n.follow + n.info + n.settled).toBe(before.length);
    expect(n.info).toBeGreaterThan(0);
    expect(issueView({ ...comfort, text: 'Something else' }, store.doc)).toMatchObject({ settled: false, changed: true });
  });

  it('keep their history, are undone like any change, and are saved with the project', () => {
    store.execute(setIssue(safety.id, safety, { state: 'review', who: 'The engineer', note: 'Asked for the beam' }, at));
    expect(store.doc.issues![safety.id]!.log.map((e) => e.state)).toEqual(['not-applicable', 'review']);
    const r = read(JSON.parse(JSON.stringify(store.doc)));
    expect(r.design.issues).toEqual(store.doc.issues);
    store.undo();
    expect(store.doc.issues![safety.id]!.log).toHaveLength(1);
    store.redo();
  });

  it('what cannot be read is left out, and said', () => {
    const r = read({ ...JSON.parse(JSON.stringify(store.doc)), issues: { bad: {}, [safety.id]: { rule: 'x', text: 'y', log: [] } } });
    expect(r.design.issues).toBeUndefined();
    expect(r.issues.filter((w) => /issues/.test(JSON.stringify(w)))).toHaveLength(2);
  });

  it('are in the plans, also when the finding is gone', () => {
    const s = issueSection(store.doc, before.filter((x) => x.id !== comfort.id))!;
    expect(s.table!.rows.map((r) => r.at(-1))).toEqual(['Open', 'No longer found']);
    expect(closedIssues(store.doc, before)).toEqual([]);
    const { doc } = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at, doc: store.doc, takeoff: computeTakeoffV2(store.doc), rooms: [], parts: [] });
    expect(doc.sections.some((q) => q.heading === 'Notes on findings')).toBe(true);
    expect(issueSection(sampleDesign('two-bedroom')!, before)).toBeNull();
  });
});
