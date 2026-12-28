/** One size, one number: what a home measures over all is the same on every sheet (directive 2026-12-27, section 12). */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2 } from '@contain3r/engine';
import { buildPlans } from '../src/buildplans.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const plans = (d: Design) => buildPlans({ project: { name: d.name, revision: 12, appVersion: '1.0.0', build: 'Build 82, 0b94999' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['plans', 'elevations', 'roof', 'foundation', 'framing'] });
/** 40'-0 1/2" in eighths of an inch */
const eighths = (s: string) => {
  const m = /^(\d+)'-(\d+)(?: (\d+)\/(\d+))?"$/.exec(s);
  return m ? Number(m[1]) * 96 + Number(m[2]) * 8 + (m[3] ? (Number(m[3]) * 8) / Number(m[4]) : 0) : null;
};

it.each([['r2', r2] as const, ...SAMPLE_DESIGNS.map((s) => [s.id, sampleDesign(s.id)!] as const)])('%s: no two large sizes that are an eighth of an inch apart', (_, d) => {
  const seen = new Map<number, string[]>();
  for (const [k, s] of plans(d).sheets) for (const p of s.prims) if (p.t === 'text') { const v = eighths(p.text); if (v !== null && v >= 16 * 96) seen.set(v, [...new Set([...(seen.get(v) ?? []), k])]); }
  expect([...seen].filter(([v]) => v % 96 !== 0 && [v - 1, v + 1].some((x) => x % 96 === 0 && seen.has(x))).map(([v, on]) => `${v / 96} ft on ${on.join(', ')}`)).toEqual([]);
  expect(seen.size).toBeGreaterThan(0);
}, 20_000);

it('tables that name a place on a container edge write it as the drawings do', () => {
  const text = JSON.stringify(plans(r2).doc);
  expect(text).toContain(`72'-0\\"`);
  expect(text).not.toContain(`71'-11 7/8`);
});

it('the depth of the main drain is written the same in the text and in the table below it', () => {
  for (const id of ['townhouse', 'two-bedroom', 'courtyard-six']) {
    const d = sampleDesign(id)!;
    const s = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['plumbing'] } as never).doc.sections.find((x) => x.heading === 'Heights of the drains')!;
    const said = /main drain reaches (.+?) below it/.exec(s.paragraphs![0]!)![1]!;
    // a column that is the same in every row is written once above the table
    const once = s.paragraphs!.filter((p) => p.startsWith('In every row')).join(' ');
    expect(s.table!.rows.some((r) => r.includes(said)) || once.includes(said), `${id}: ${said}`).toBe(true);
  }
});
