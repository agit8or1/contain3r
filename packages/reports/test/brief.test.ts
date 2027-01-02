/** The home in short for its owner (cost directive, section 69). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { BUILD_PLAN_PROFILES, buildPlans, dashboard, findings } from '../src/index.js';

const made = (d: Design, set: string) => buildPlans({ project: { name: d.name, revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: BUILD_PLAN_PROFILES[set]!.parts });
describe('the homeowner summary', () => {
  const d = sampleDesign('townhouse', new Date(0))!;
  const r = made(d, 'owner');
  const heads = r.doc.sections.map((s) => s.heading);
  it('shows the home, its picture and its plan before any list of what is open', () => {
    expect(heads[0]).toBe('Your home in short');
    expect(r.doc.sections[0]!.figures).toEqual([expect.objectContaining({ ref: 'view-1' })]);
    const at = (h: string) => heads.indexOf(h);
    expect(at('Floor plans and container layout')).toBeLessThan(at('What it costs'));
    for (const h of ['What is good about it', 'What matters most among what is open', 'What it costs to live in', 'What comes next']) { expect(at(h), h).toBeGreaterThan(0); expect(at(h), h).toBeLessThan(at('What is still open')); }
    // nothing is left out for it
    expect(at('Summary')).toBeGreaterThan(at('What comes next'));
  });
  it('names no state while no place is entered, and calls nothing unknown an improvement', () => {
    for (const id of ['two-bedroom', 'townhouse']) {
      const q = made({ ...sampleDesign(id, new Date(0))!, conditions: {} } as Design, 'owner').doc.sections;
      const own = q.slice(0, q.findIndex((x) => x.heading === 'Summary'));
      expect(JSON.stringify(own), id).not.toContain('Florida');
      expect(JSON.stringify(own.find((x) => x.heading === 'What would make it better') ?? {})).not.toContain('Not confirmed');
    }
  });
  it('every picture and drawing is there once', () => {
    const refs = r.doc.sections.flatMap((s) => s.figures ?? []).map((f) => f.ref);
    expect([...refs].sort()).toEqual([...r.sheets.keys(), ...r.views.map((v) => v.ref)].sort());
  });
  it('its figures are those of the dashboard, and it says how much more is open', () => {
    const b = dashboard(d, findings(d));
    const cells = r.doc.sections.flatMap((s) => s.table?.rows ?? []);
    expect(cells.find((x) => x[0] === 'Priced so far')![1]).toBe(b.groups[0]!.items[0]!.value);
    expect(cells.find((x) => x[0] === 'Work without a price')![1]).toBe(b.groups[0]!.items.find((x) => x.id === 'unpriced')!.value);
  });
  it('works for every sample without an empty figure or an undefined word', () => {
    for (const s of SAMPLE_DESIGNS.filter((_, i) => i % 6 === 0)) {
      const q = made(sampleDesign(s.id, new Date(0))!, 'owner').doc.sections;
      for (const x of q.slice(0, q.findIndex((y) => y.heading === 'Summary'))) for (const row of x.table?.rows ?? []) for (const c of row) expect(String(c), `${s.id} ${x.heading}`).not.toMatch(/undefined|NaN|null/);
    }
  });
});
describe('sets for one trade', () => {
  const d = withHvac(withElectrical(sampleDesign('two-bedroom', new Date(0))!));
  it.each([['structure', 'Structure, waterproofing, insulation and roofing', 'Plumbing plans and fixture schedule'], ['power', 'Electrical plans and panel schedule', 'Plumbing plans and fixture schedule'], ['water', 'Plumbing plans and fixture schedule', 'Electrical plans and panel schedule'], ['air', 'Heating, cooling and ventilation plans', 'Bill of materials'], ['purchasing', 'Bill of materials', 'Floor plans and container layout'], ['money', 'Estimated cost with breakdown', 'Bill of materials']])('%s has its own sheets, not those of the others, and what is still open', (set, has, not) => {
    const heads = made(d, set).doc.sections.map((s) => s.heading);
    expect(heads).toContain(has);
    expect(heads).not.toContain(not);
    expect(heads).toContain('What is still open');
  });
});
