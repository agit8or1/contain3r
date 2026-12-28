/**
 * The owner's reference home before and after Auto-Correct All (directive R1 2026-12-27: acceptance and final report).
 * UPDATE_REPORT=1 writes the figures to docs/REFERENCE-HOME.md; without it that page has to say what is measured now.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2 } from '@contain3r/engine';
import { formatArea, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { correctAll, corrections, findings, planCost, spaceReport, type Finding } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const PAGE = new URL('../../../docs/REFERENCE-HOME.md', import.meta.url);
const before = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const plan = correctAll(before, { allowAsks: true });
const KINDS = { critical: 'Will not work', warning: 'Should be looked at', missing: 'Information missing', professional: 'For a professional', info: 'Advice and notes' } as const;

function measure(d: Design) {
  const list = findings(d, { takeoff: computeTakeoffV2(d) });
  const facts = designFacts(d);
  return { list, facts, counts: homeCounts(facts), cost: planCost(d), space: spaceReport(d) };
}
const [was, now] = [measure(before), measure(plan.next)];
const of = (l: readonly Finding[], s: Finding['severity']) => l.filter((x) => x.severity === s);
const usd = (c: number) => `$${Math.round(c / 100).toLocaleString('en-US')}`;

function page(): string {
  const row = (label: string, f: (m: typeof was) => string | number) => `| ${label} | ${f(was)} | ${f(now)} |`;
  const list = (xs: readonly Finding[]) => (xs.length ? xs.map((x) => `- ${x.text}`).join('\n') : 'None.');
  return `# The reference home, before and after

Written by \`packages/reports/test/reference-home.test.ts\` (\`UPDATE_REPORT=1\`) from the owner's courtyard home, revision 2, and the same home after *Auto-Correct All* with every correction allowed. A planning result: nothing here is engineered, and no code compliance is claimed.

| | Before | After |
|---|---|---|
${(Object.keys(KINDS) as Finding['severity'][]).map((s) => row(KINDS[s], (m) => of(m.list, s).length)).join('\n')}
${row('Containers', (m) => m.counts.containers)}
${row('Closed bedrooms', (m) => m.counts.bedrooms)}
${row('Bathrooms', (m) => m.counts.bathrooms)}
${row('Beds', (m) => m.counts.beds)}
${row('Finished floor', (m) => formatArea(m.facts.rooms.reduce((n, r) => n + r.areaMm2, 0), 'imperial'))}
${row('Use of the floor, of 100', (m) => (m.space.score.value === null ? '-' : Math.round(m.space.score.value)))}
${row('Estimated cost, from averages', (m) => usd(m.cost.totalCents))}
${row('Range of the estimate', (m) => `${usd(m.cost.lowCents)} to ${usd(m.cost.highCents)}`)}

The cost rises by what the first plan had left out (outlets, lights, heating, hot water, fans) and by two walls with doors for the beds that stood in the open room.

## The floor plans

Sheets of the build plans, made in the browser on 2026-12-28 and looked at.

| Before | After |
|---|---|
| ![Floor plan before](screenshots/reference-home/floor-before.png) | ![Floor plan after](screenshots/reference-home/floor-after.png) |

After, as well: [electrical](screenshots/reference-home/electrical-after.png), [plumbing](screenshots/reference-home/plumbing-after.png), [heating, cooling and exhaust air](screenshots/reference-home/hvac-after.png).

## What was corrected

${plan.steps.map((s) => `- ${s.proposal.label}`).join('\n')}

## What did not work, or should have been looked at, before

${list([...of(was.list, 'critical'), ...of(was.list, 'warning')])}

## What is left

### Will not work, or should be looked at

${[...of(now.list, 'critical'), ...of(now.list, 'warning')].map((x) => { const why = plan.stays.find((q) => q.finding.id === x.id)?.reason; return `- ${x.text}${why ? ` *Why it stays: ${why}*` : ''}`; }).join('\n') || 'None.'}

### Information that is missing

${list(of(now.list, 'missing'))}

### For a professional

${list(of(now.list, 'professional'))}
`;
}

describe('the reference home', () => {
  it('has nothing left that the program can correct, and keeps its bathroom, containers and beds', () => {
    expect(of(was.list, 'critical').length).toBeGreaterThan(0);
    expect(of(now.list, 'critical').map((x) => x.text)).toEqual([]);
    for (const k of ['containers', 'floors', 'bathrooms', 'beds'] as const) expect(now.counts[k], k).toBeGreaterThanOrEqual(was.counts[k]);
    const placed = now.list.filter((x) => ['furniture', 'fixtures', 'openings'].includes(x.category) && ['critical', 'warning'].includes(x.severity));
    expect(placed.map((x) => x.text)).toEqual([]);
  });
  it('still says what a professional has to decide', () => {
    expect(of(now.list, 'professional').length).toBeGreaterThan(0);
  });
  it('is described as it is measured now', () => {
    if (process.env.UPDATE_REPORT) writeFileSync(PAGE, page());
    expect(readFileSync(PAGE, 'utf8')).toBe(page());
  });
  it('with a smaller bed, stands the furniture another way and puts a real door through the steel', () => {
    const bed = plan.next.entities[now.facts.rooms.find((r) => r.name === 'Bedroom 2')!.furniture.find((e) => /^bed/.test(e.type))!.id] as FurnitureEntity;
    // against the wall to the living room, in the way of a doorway
    const d: Design = { ...plan.next, entities: { ...plan.next.entities, [bed.id]: { ...bed, type: 'bedTwin', rot: 90, cx: 4900, cy: 5480 } } };
    const x = findings(d).find((q) => q.rule === 'rooms.no-toilet-without-going-outdoors' && q.text.startsWith('Bedroom 2'))!;
    const { proposals } = corrections(d, x);
    const p = proposals.find((q) => /through the steel/.test(q.label))!;
    expect(p, JSON.stringify(corrections(d, x).reason)).toBeDefined();
    const door = Object.values(p.next.entities).find((e) => !d.entities[e.id] && e.kind === 'opening')!;
    expect(door).toMatchObject({ kind: 'opening', type: 'door' });
    expect(findings(p.next).some((q) => q.rule === 'rooms.bed-standing-in-the-open')).toBe(false);
  });
});
