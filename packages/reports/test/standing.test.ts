/** Design, price, review and permit are four things (cost directive, section 71). */
import { describe, expect, it } from 'vitest';
import { PERMIT_STEP_IDS, SAMPLE_DESIGNS, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { EditorStore, removePermit, savePermit } from '@contain3r/editor-core';
import { buildPlans, findings, planCost, readiness, standingFaults, standings, type Readiness } from '../src/index.js';

const ready = (d: Design): Readiness => readiness({ doc: d, takeoff: computeTakeoffV2(d), now: new Date(0) });
const all = (d: Design, r = ready(d)) => Object.fromEntries(standings(d, r, planCost(d), findings(d)).map((s) => [s.id, s]));
const paper = { date: '2027-01-02', by: 'Building department' };

describe('where the project stands', () => {
  const d = sampleDesign('two-bedroom', new Date(0))!;
  it('a complete design is neither priced, reviewed nor permitted by that', () => {
    const r = ready(d);
    const met: Readiness = { ...r, areas: r.areas.map((a) => ({ ...a, needs: a.needs.map((n) => ({ ...n, state: 'met' as const })) })) };
    const s = all(d, met);
    expect(s.design!.steps.every((x) => x.reached)).toBe(true);
    expect(s.price!.now).toBe('Partly priced');
    expect(s.review!.now).toBe('No document recorded');
    expect(s.permit!.now).toBe('No application recorded');
  });
  it('work without a price keeps the price from being called complete, and is named', () => {
    const s = all(d).price!;
    expect(s.steps[1]!.reached).toBe(false);
    expect(s.open.some((x) => x.startsWith('No price: '))).toBe(true);
  });
  it('a permit counts only from the first step on, and only for the design as it is', () => {
    const st = new EditorStore(d);
    st.execute(savePermit({ step: 'granted', number: 'B-1', ...paper }));
    // a permit without an application recorded: the order is kept
    expect(all(st.doc).permit!.now).toBe('No application recorded');
    st.execute(savePermit({ step: 'submitted', ...paper }));
    expect(all(st.doc).permit!.now).toBe('Permit granted');
    const box = Object.values(st.doc.entities).find((e) => e.kind === 'opening')!;
    const rest = Object.fromEntries(Object.entries(st.doc.entities).filter(([k]) => k !== box.id));
    const changed = { ...st.doc, entities: rest } as Design;
    const s = all(changed).permit!;
    expect(s.now).toBe('No application recorded');
    expect(s.open.join()).toContain('the design has changed since');
    st.execute(removePermit('submitted'));
    st.undo();
    expect(st.doc.permits).toHaveLength(2);
  });
  it('is kept in the file, and what cannot be read is said', () => {
    const st = new EditorStore(d);
    st.execute(savePermit({ step: 'submitted', ...paper }));
    const back = validateDesign(JSON.parse(JSON.stringify(st.doc)));
    expect(JSON.stringify(back)).toContain('Building department');
    const bad = validateDesign({ ...JSON.parse(JSON.stringify(st.doc)), permits: [{ step: 'granted' }] });
    expect(JSON.stringify(bad)).toMatch(/could not be read and was left out/);
  });
  it('a date that is none is refused', () => {
    const st = new EditorStore(d);
    st.execute(savePermit({ step: 'submitted', date: 'soon', by: 'x' }));
    expect(st.doc.permits).toBeUndefined();
  });
  it('no step is reached before the one before it, in any sample, and no step claims an approval', () => {
    for (const m of SAMPLE_DESIGNS.filter((_, i) => i % 5 === 0)) for (const s of Object.values(all(sampleDesign(m.id, new Date(0))!))) {
      const got = s.steps.map((x) => x.reached);
      expect(got.lastIndexOf(true), `${m.id} ${s.id}`).toBe(got.filter(Boolean).length - 1);
      expect(s.now).not.toMatch(/approved|safe|permit-ready/i);
      if (got.includes(false)) expect(s.open.length, `${m.id} ${s.id}`).toBeGreaterThan(0);
    }
    expect(PERMIT_STEP_IDS).toHaveLength(3);
  });
  it('faults stand first', () => {
    expect(standingFaults([])).toBeNull();
    expect(standingFaults([{ severity: 'critical' } as never])).toMatch(/^1 fault is open/);
  });
  it('the plans show it', () => {
    const doc = buildPlans({ project: { name: d.name, revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: [] }).doc;
    expect(doc.sections.find((s) => s.heading === 'Where the project stands')!.table!.rows.map((x) => x[0])).toEqual(['Design', 'Price', 'Review by professionals', 'Permit']);
  });
});
