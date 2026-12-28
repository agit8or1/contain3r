/** The full set says a thing once (directive section 13). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { BUILD_PLAN_PARTS, buildPlans, type BuildPlanPart } from '../src/buildplans.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const plans = (parts: BuildPlanPart[]) => buildPlans({ project: { name: 'R2', revision: 2, appVersion: 'test' }, at: new Date('2026-12-28T00:00:00Z'), doc: r2, takeoff: computeTakeoffV2(r2), rooms: detectRooms(r2, detectSpaces(r2)).rooms, parts }).doc.sections;

describe('repeated lists', () => {
  it('doors and windows are listed once, with the product; without that schedule the cutting lists bring their own', () => {
    const openings = Object.values(r2.entities).filter((e) => e.kind === 'opening').length;
    const both = plans(['schedules', 'cuts']);
    const main = both.find((s) => s.heading === BUILD_PLAN_PARTS.schedules)!;
    expect(main.table!.rows).toHaveLength(openings);
    // a column that is the same in every row is written once above the table
    const has = (s: (typeof both)[number], label: string) => !!s.table?.columns.some((c) => c.label === label) || !!s.paragraphs?.some((p) => p.startsWith('In every row') && p.includes(label));
    expect(has(main, 'Product')).toBe(true);
    expect(both.filter((s) => has(s, 'Product') || has(s, 'Steel cut'))).toHaveLength(1);
    expect(plans(['cuts']).filter((s) => s.table?.columns.some((c) => c.label === 'Steel cut'))).toHaveLength(1);
  });
  it('an engineering point is written out once, and named by its number at the tasks that wait for it', () => {
    const s = plans(['steps']);
    const points = s.find((x) => x.table?.columns.some((c) => c.label === 'Point'))!.table!.rows.map((r) => String(r[1]));
    const tasks = s.find((x) => x.heading === 'Unresolved before these tasks')!.table!.rows.map((r) => String(r[1]));
    expect(points.length).toBeGreaterThan(0);
    for (const t of tasks) expect(points).not.toContain(t);
    const named = tasks.flatMap((t) => (t.startsWith('Outstanding engineering, point') ? t.match(/\d+/g)!.map(Number) : []));
    expect(named.length).toBeGreaterThan(0);
    for (const n of named) expect(points[n - 1]).toBeDefined();
  });
});
