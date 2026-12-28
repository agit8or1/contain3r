import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EditorStore, saveAlternative, saveSnapshot } from '@contain3r/editor-core';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { applyCorrection, correctAll } from '../src/index.js';
import { countChanges, homeCounts, stateOf } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const R2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const PINWHEEL = JSON.parse(readFileSync(new URL('./fixtures/reference-pinwheel.json', import.meta.url), 'utf8')) as Design;
/** R2 with the study wing's end free, where a doorway could join it to the south wing */
const FREE: Design = { ...R2, entities: Object.fromEntries(Object.entries(R2.entities).filter(([, e]) => !(e.kind === 'furniture' && e.cx > 3658 && e.cy > 3000 && e.cy < 6096))) };
const counts = (d: Design) => homeCounts(designFacts(d));

describe('correcting a home as a whole', () => {
  it('counts what the owner asked for, and says what differs', () => {
    expect(counts(R2)).toEqual({ containers: 6, floors: 1, bedrooms: 2, bathrooms: 1, beds: 4 });
    expect(countChanges(counts(R2), { ...counts(R2), bedrooms: 1 })).toEqual(['Bedrooms: 1, were 2.']);
  });
  it('never changes the number of containers, floors, bedrooms, bathrooms or beds by itself', () => {
    for (const d of [R2, PINWHEEL, sampleDesign('courtyard-ten')!]) {
      const r = correctAll(d);
      expect(r.ended).toBe('all');
      expect(countChanges(counts(d), counts(r.next))).toEqual([]);
    }
  }, 120_000);
  it('offers what is the owner’s to decide, and makes only what is accepted', () => {
    const r = correctAll(FREE);
    const offer = r.offers.find((q) => q.finding.rule === 'access.outdoors')!;
    expect(offer.proposal.label).toMatch(/doorway/);
    // the doorway also solves the missing toilet indoors: asked once. The bathroom has no basin: that is asked apart
    expect(r.offers.map((q) => q.finding.rule).sort()).toEqual(['access.outdoors', 'rooms.toilet-without-a-basin']);
    const basins = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'furniture' && e.type.startsWith('vanity')).length;
    expect(basins(r.next)).toBe(basins(FREE));
    expect(Object.values(r.next.entities).filter((e) => e.kind === 'join')).toHaveLength(Object.values(FREE.entities).filter((e) => e.kind === 'join').length);
    const yes = correctAll(FREE, { accept: new Set([offer.finding.id]) });
    expect(yes.steps.some((q) => q.finding.id === offer.finding.id && q.proposal.asks)).toBe(true);
    expect(yes.after.some((x) => x.rule === 'access.outdoors')).toBe(false);
    expect(yes.offers.some((q) => q.finding.id === offer.finding.id)).toBe(false);
  }, 120_000);
  it('knows a design it has seen before, whatever the order of its parts', () => {
    const turned: Design = { ...R2, entities: Object.fromEntries(Object.entries(R2.entities).reverse()) };
    expect(stateOf(turned)).toBe(stateOf(R2));
    expect(stateOf(FREE)).not.toBe(stateOf(R2));
  });
});

describe('a copy of the design as it was', () => {
  it('is kept with the corrections in one step, holds the design before them, and goes with undo', () => {
    const store = new EditorStore(structuredClone(R2));
    const base = store.doc;
    const r = correctAll(base);
    store.startTrial();
    expect(store.execute(applyCorrection(base, r.next, 'Correct')).ok).toBe(true);
    expect(store.execute(saveSnapshot('Before', base)).ok).toBe(true);
    store.applyTrial('Auto-correct');
    const [kept] = Object.values(store.doc.alternatives ?? {});
    expect(kept!.name).toBe('Before');
    expect(kept!.design.entities).toEqual(R2.entities);
    store.undo();
    expect(store.doc.entities).toEqual(R2.entities);
    expect(store.doc.alternatives).toBeUndefined();
  }, 60_000);
  it('only the last three are kept, and the owner’s own alternatives are never removed for them', () => {
    const store = new EditorStore(structuredClone(R2));
    for (let i = 0; i < 5; i++) expect(store.execute(saveSnapshot(`Before ${i}`, store.doc, new Date(i * 1000))).ok).toBe(true);
    const names = () => Object.values(store.doc.alternatives ?? {}).map((a) => a.name).sort();
    expect(names()).toEqual(['Before 2', 'Before 3', 'Before 4']);
    for (let i = 0; i < 5; i++) store.execute(saveAlternative(`Mine ${i}`, store.doc));
    expect(store.execute(saveSnapshot('Before 5', store.doc, new Date(9000))).ok).toBe(true);
    expect(names()).toEqual(['Before 3', 'Before 4', 'Before 5', 'Mine 0', 'Mine 1', 'Mine 2', 'Mine 3', 'Mine 4']);
  });
});
