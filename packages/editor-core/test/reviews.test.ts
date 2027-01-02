/** Documents of professionals (cost directive, section 58). */
import { describe, expect, it } from 'vitest';
import { REVIEW_GROUP_IDS, parseDesignFile, reviewCurrent, sampleDesign, serializeDesignV4, type Design, type ReviewRecord } from '@contain3r/model/v4';
import { findings, planCost, reviewDesks } from '@contain3r/reports';
import { EditorStore, confirmReview, removeReview, saveReview } from '../src/index.js';

const store = () => new EditorStore(structuredClone(sampleDesign('two-bedroom', new Date(0))!));
const doc = (more: Partial<ReviewRecord> = {}) => ({ group: 'structural' as const, kind: 'calculation' as const, title: 'S-101', by: 'A. Engineer', date: '2027-01-02', says: 'applies' as const, ...more });
const desk = (d: Design, g: string) => reviewDesks(d).find((x) => x.group === g)!;
const moveBox = (s: EditorStore) => s.execute({ label: 'move', recipe: (d) => { const c = Object.values(d.entities).find((e) => e.kind === 'container')!; if (c.kind === 'container') c.cx += 3000; } });
describe('documents of professionals', () => {
  it('every open question for a professional has one desk', () => {
    const d = store().doc;
    const desks = reviewDesks(d);
    expect(desks.map((x) => x.group)).toEqual(REVIEW_GROUP_IDS);
    expect(desks.reduce((t, x) => t + x.questions.length, 0)).toBe(findings(d).filter((x) => x.professional).length);
  });
  it('counts for the design as it was: a change to what it covers makes it out of date, and a confirmation brings it back', () => {
    const s = store();
    expect(s.execute(saveReview(doc())).ok).toBe(true);
    expect(desk(s.doc, 'structural').state).toBe('recorded');
    moveBox(s);
    expect(desk(s.doc, 'structural').state).toBe('changed');
    s.execute(confirmReview('review-1'));
    expect(desk(s.doc, 'structural').state).toBe('recorded');
    s.undo();
    expect(desk(s.doc, 'structural').state).toBe('changed');
  });
  it('leaves other disciplines, the open questions and the costs as they are', () => {
    const s = store();
    const before = reviewDesks(s.doc);
    const cost = planCost(s.doc).totalCents;
    s.execute(saveReview(doc()));
    for (const k of reviewDesks(s.doc)) {
      const was = before.find((x) => x.group === k.group)!;
      expect(k.questions.map((q) => q.id)).toEqual(was.questions.map((q) => q.id));
      if (k.group !== 'structural') expect(k.state).toBe(was.state);
    }
    expect(planCost(s.doc).totalCents).toBe(cost);
  });
  it('a chair moved leaves the structure alone; a document that asks for changes says so', () => {
    const s = store();
    s.execute(saveReview(doc()));
    s.execute({ label: 'chair', recipe: (d) => { const e = Object.values(d.entities).find((x) => x.kind === 'furniture')!; if (e.kind === 'furniture') e.cx += 100; } });
    expect(reviewCurrent(s.doc, s.doc.reviews![0]!)).toBe(true);
    s.execute(saveReview(doc({ says: 'changes' })));
    expect(desk(s.doc, 'structural').state).toBe('asks');
    s.execute(removeReview('review-1'));
    s.execute(removeReview('review-2'));
    expect(s.doc.reviews).toBeUndefined();
  });
  it('is kept in the file; what cannot be read is left out and said', () => {
    const s = store();
    s.execute(saveReview(doc({ revision: 'B' })));
    const text = serializeDesignV4(s.doc);
    const back = parseDesignFile(text);
    expect(back.ok && back.design.reviews).toEqual(s.doc.reviews);
    const raw = JSON.parse(text);
    (raw.design ?? raw).reviews.push({ id: 'x', group: 'nobody' });
    const bad = parseDesignFile(JSON.stringify(raw));
    expect(bad.ok && bad.design.reviews).toHaveLength(1);
    expect(s.execute(saveReview(doc({ date: 'soon' }))).ok).toBe(false);
  });
});
