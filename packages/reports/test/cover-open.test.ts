/** What stands before building is on the first page and in the summary, by trade (brief of 2026-12-31, section 2). */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2 } from '@contain3r/engine';
import { emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { exportState, openBlockers, readiness } from '../src/index.js';

const now = new Date('2026-12-31T00:00:00Z');
const open = (doc: Design) => {
  const takeoff = computeTakeoffV2(doc);
  const r = readiness({ doc, takeoff, now });
  return { r, list: openBlockers(r, exportState(doc, { takeoff }).findings) };
};
describe('open before building', () => {
  it('the pinwheel home names steel, roof, drainage, foundation, waterproofing, insulation and the three trades', () => {
    const { list } = open(sampleDesign('pinwheel-eight')!);
    expect(list.map((b) => b.label)).toEqual(['Foundation', 'Steel around the openings', 'Roof', 'Waterproofing', 'Insulation', 'Electrical', 'Plumbing', 'Heating, cooling and air', 'Drainage of the courtyard']);
    for (const b of list) expect(b.first.length, b.label).toBeGreaterThan(15);
  });
  it('counts what the readiness table counts, without review and without what is met', () => {
    const { r, list } = open(sampleDesign('pinwheel-eight')!);
    const structure = r.areas.find((a) => a.id === 'structure')!;
    expect(list.find((b) => b.label.startsWith('Steel'))!.count).toBe(structure.needs.filter((n) => !['met', 'review'].includes(n.state)).length);
    const settled = { ...r, areas: r.areas.map((a) => ({ ...a, needs: a.needs.map((n) => ({ ...n, state: 'met' as const })) })) };
    expect(openBlockers(settled)).toEqual([]);
  });
  it('a home without a closed courtyard has no word on its drainage', () => {
    expect(open(sampleDesign('garden-studio')!).list.some((b) => /courtyard/.test(b.label))).toBe(false);
    expect(openBlockers(readiness({ doc: emptyDesign(), takeoff: computeTakeoffV2(emptyDesign()), now })).length).toBeGreaterThan(0);
  });
});
