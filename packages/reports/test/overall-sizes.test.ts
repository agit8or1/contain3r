/** One size, one number: what a home measures over all is the same on every sheet (directive 2026-12-27, section 12). */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2 } from '@contain3r/engine';
import { buildPlans } from '../src/buildplans.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const sheets = (d: Design) => [...buildPlans({ project: { name: d.name, revision: 12, appVersion: '1.0.0', build: 'Build 82, 0b94999' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['plans', 'elevations', 'roof', 'foundation'] }).sheets];
/** 40'-0 1/2" in eighths of an inch */
const eighths = (s: string) => {
  const m = /^(\d+)'-(\d+)(?: (\d+)\/(\d+))?"$/.exec(s);
  return m ? Number(m[1]) * 96 + Number(m[2]) * 8 + (m[3] ? (Number(m[3]) * 8) / Number(m[4]) : 0) : null;
};

it.each([['r2', r2] as const, ...SAMPLE_DESIGNS.map((s) => [s.id, sampleDesign(s.id)!] as const)])('%s: no two large sizes that are an eighth of an inch apart', (_, d) => {
  const seen = new Map<number, string[]>();
  for (const [k, s] of sheets(d)) for (const p of s.prims) if (p.t === 'text') { const v = eighths(p.text); if (v !== null && v >= 16 * 96) seen.set(v, [...new Set([...(seen.get(v) ?? []), k])]); }
  expect([...seen].filter(([v]) => v % 96 !== 0 && [v - 1, v + 1].some((x) => x % 96 === 0 && seen.has(x))).map(([v, on]) => `${v / 96} ft on ${on.join(', ')}`)).toEqual([]);
  expect(seen.size).toBeGreaterThan(0);
}, 20_000);
