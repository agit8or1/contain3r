/** What the owner asked for stays with the project (directive R2 2026-12-27, section 20). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EditorStore, applyAlternative, saveAlternative, setNeed } from '@contain3r/editor-core';
import { WIZARD_LAYOUTS, parseIntent, sampleDesign, validateDesign, wizardContainerCounts, wizardDesign, type Design, type WizardLayout } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { conflict, hasCourtyard, intentGaps } from '../src/checks/intent.js';
import { correctAll, findings } from '../src/index.js';

const R2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const gaps = (d: Design) => intentGaps(designFacts(d));
const wants = (d: Design, needs: NonNullable<Design['intent']>['needs']): Design => ({ ...d, intent: { ...d.intent, needs } });

describe('what was asked for', () => {
  it('the wizard writes its answers down, and every home it makes has what was asked for', () => {
    let n = 0;
    for (const type of ['home', 'tiny', 'duplex', 'guest', 'office', 'workshop'] as const)
      for (const layout of Object.keys(WIZARD_LAYOUTS) as WizardLayout[])
        for (const o of [{ bedrooms: 1, bathrooms: 1, storeys: 1 }, { bedrooms: 3, bathrooms: 2, storeys: 2, study: true }, { bedrooms: 4, bathrooms: 3, storeys: 1, theater: 2 }]) {
          if (!wizardContainerCounts({ type, layout, ...o }).length) continue;
          const d = wizardDesign({ type, layout, ...o });
          expect(gaps(d), JSON.stringify({ type, layout, ...o })).toEqual([]);
          expect(d.intent!.wizard).toMatchObject({ type, layout });
          n++;
        }
    expect(n).toBeGreaterThan(100);
  }, 120_000);
  it('a number of containers is a wish only when it was chosen', () => {
    expect(wizardDesign({ bedrooms: 2 }).intent!.needs.containers).toBeUndefined();
    expect(wizardDesign({ bedrooms: 2, containers: 4 }).intent!.needs.containers).toEqual({ want: 4, must: true });
  });
  it('is saved and read again; what is not understood is left out and named', () => {
    const d = wizardDesign({ bedrooms: 3, bathrooms: 2, layout: 'square' });
    const v = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(v.ok && v.design.intent).toEqual(d.intent);
    expect(parseIntent({ needs: { bedrooms: { want: 2, must: true }, pool: { want: 1, must: true }, floors: { want: 0, must: true } }, wizard: { layout: 'side', bad: { a: 1 } } })).toEqual({ intent: { needs: { bedrooms: { want: 2, must: true } }, wizard: { layout: 'side' } }, bad: ['intent.needs.pool', 'intent.needs.floors', 'intent.wizard.bad'] });
    expect(parseIntent('x').intent).toBeNull();
  });
});

describe('a design without what was asked for', () => {
  it('is told: a must is a warning, a wish a note, and more than enough is no lack', () => {
    const d = wants(R2, { bedrooms: { want: 3, must: true }, bathrooms: { want: 2, must: false }, courtyard: { want: 1, must: true }, floors: { want: 1, must: true } });
    const x = findings(d).filter((q) => q.rule.startsWith('intent'));
    expect(x.map((q) => [q.rule, q.severity])).toEqual([['intent.bedrooms', 'warning'], ['intent.bathrooms', 'info']]);
    expect(x[0]!.text).toBe('Bedrooms: 3 asked for, 2 in the design. Change the design, or what you asked for.');
    expect(gaps(wants(R2, { bedrooms: { want: 1, must: true } }))).toEqual([]);
    expect(findings(R2).some((q) => q.rule.startsWith('intent'))).toBe(false);
  });
  it('a garage cannot be told, and is not claimed either way', () => {
    expect(gaps(wants(R2, { garage: { want: 1, must: true } }))).toEqual([]);
  });
  it('wishes that do not go together are said, with what would give', () => {
    const d = wizardDesign({ bedrooms: 2, containers: 3 });
    expect(conflict(d)).toBeNull();
    d.intent!.needs.bedrooms = { want: 6, must: true };
    expect(conflict(d)).toMatch(/6 bedrooms and 1 bathroom need more than 3 containers\. It would fit with \d+ containers, or with \d bedrooms? in 3\./);
    expect(findings(d).some((q) => q.rule === 'intent.conflict')).toBe(true);
  });
  it('fewer bathrooms with all the bedrooms are named where that is enough', () => {
    const d = wizardDesign({ layout: 'side', bedrooms: 2, bathrooms: 1 });
    const must = (want: number) => ({ want, must: true });
    d.intent = { needs: { bedrooms: must(3), bathrooms: must(3), containers: must(3) }, wizard: { layout: 'side', bedrooms: 2, bathrooms: 1 } };
    expect(conflict(d)).toContain('It would fit with 4 containers, or with 1 bathroom with all bedrooms in 3');
  });
  it('corrections keep it, and what cannot be had stays said', () => {
    const d = wants(R2, { bedrooms: { want: 3, must: true }, courtyard: { want: 1, must: true }, laundry: { want: 1, must: true } });
    const r = correctAll(d);
    expect(r.next.intent).toEqual(d.intent);
    expect(gaps(r.next).map((g) => g.key)).toEqual(['bedrooms']);
  }, 60_000);
});

it('a courtyard is open ground with containers on four sides', () => {
  expect(hasCourtyard(R2)).toBe(true);
  expect(hasCourtyard(sampleDesign('guest-house')!)).toBe(false);
  expect(hasCourtyard(wizardDesign({ layout: 'u', bedrooms: 2 }))).toBe(false);
});

it('is changed by a command that can be undone, and stays when another layout is opened', () => {
  const store = new EditorStore(structuredClone(R2));
  expect(store.execute(setNeed('bedrooms', { want: 3, must: true })).ok).toBe(true);
  expect(store.execute(setNeed('bedrooms', { want: 200, must: true })).ok).toBe(false);
  store.execute(saveAlternative('Other', sampleDesign('courtyard-six-three')!, { id: 'x' }));
  store.execute(applyAlternative('x'));
  expect(store.doc.intent!.needs.bedrooms).toEqual({ want: 3, must: true });
  store.undo();
  store.undo();
  store.undo();
  expect(store.doc.intent).toBeUndefined();
});
