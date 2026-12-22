import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, plumbingPlan, withElectrical } from '@contain3r/engine';
import { detectRooms, detectSpaces, wallLength } from '@contain3r/geometry';
import { planSheet, type Prim, type Sheet } from '@contain3r/render2d';
import { BUILD_PLAN_PARTS, buildPlans, contentsEntries, openingMarks, wallFraming } from '../src/index.js';

const at = new Date('2026-12-22T00:00:00Z');
const plans = (d: Design, parts?: Parameters<typeof buildPlans>[0]['parts']) =>
  buildPlans({ project: { name: d.name, revision: 1, appVersion: 'test' }, at, doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, ...(parts ? { parts } : {}) });
const texts = (s: Sheet) => s.prims.flatMap((p) => (p.t === 'text' ? [p.text] : []));
const points = (p: Prim) => (p.t === 'line' ? [[p.x1, p.y1], [p.x2, p.y2]] : p.t === 'poly' ? p.pts.map((q) => [q.x, q.y]) : [[p.x, p.y]]);
/** drawing primitives off the paper, or without a position */
const off = (s: Sheet) => s.prims.filter((p) => points(p).some(([x, y]) => !(x! >= 0 && x! <= s.widthMm && y! >= 0 && y! <= s.heightMm)));
const IDS = ['garden-studio', 'demonstration-home', 'kitchen-theater-six', 'entertainer-two-storey', 'l-shaped-long-wings'];

describe('build plans', () => {
  it.each(IDS)('%s: every part, every drawing on its paper, unique sheet numbers, no undefined text', (id) => {
    const d = withElectrical(sampleDesign(id)!);
    const r = plans(d);
    for (const h of Object.values(BUILD_PLAN_PARTS)) if (h !== BUILD_PLAN_PARTS.framing) expect(r.doc.sections.some((s) => s.heading === h), h).toBe(true);
    const refs = r.doc.sections.flatMap((s) => s.figures ?? []).map((f) => f.ref);
    expect([...refs].sort()).toEqual([...r.sheets.keys()].sort());
    const numbers = [...r.sheets.values()].map((s) => texts(s).find((t) => /^[AESP]-\d{3}$/.test(t)));
    expect(new Set(numbers).size).toBe(r.sheets.size);
    for (const [ref, s] of r.sheets) {
      expect(off(s), `${ref} off the paper`).toEqual([]);
      expect(texts(s).filter((t) => /undefined|NaN|null/.test(t)), ref).toEqual([]);
    }
    for (const s of r.doc.sections) for (const row of s.table?.rows ?? []) {
      expect(row.length, s.heading).toBe(s.table!.columns.length);
      expect(row.filter((c) => c === undefined || (typeof c === 'string' && /undefined|NaN/.test(c))), s.heading).toEqual([]);
    }
    expect(contentsEntries(r.doc).length).toBeGreaterThan(20);
  });

  it('says on the cover and on each trade’s sheets that professionals must design the work, and shows no price', () => {
    const r = plans(withElectrical(sampleDesign('kitchen-theater-six')!));
    expect(r.doc.cover!.notice).toMatch(/licensed professionals/);
    expect(texts(r.sheets.get('electrical-0')!).join(' ')).toMatch(/electrician/);
    expect(texts(r.sheets.get('plumbing-0')!).join(' ')).toMatch(/plumber/);
    expect(r.doc.sections.flatMap((s) => s.table?.columns ?? []).filter((c) => c.kind === 'money')).toEqual([]);
    expect(JSON.stringify(r.doc)).not.toMatch(/\$\d/);
  });

  it('draws each container with its cuts, using the marks of the schedule', () => {
    const d = sampleDesign('demonstration-home')!;
    const r = plans(d, ['containers', 'schedules']);
    const marks = openingMarks(d);
    const drawn = new Set([...r.sheets].filter(([k]) => k.startsWith('container-')).flatMap(([, s]) => texts(s)));
    const hosted = Object.values(d.entities).filter((e) => e.kind === 'opening' && e.hostId && d.entities[e.hostId]?.kind === 'container');
    expect(hosted.length).toBeGreaterThan(3);
    for (const o of hosted) expect(drawn.has(marks.get(o.id)!), marks.get(o.id)).toBe(true);
    const schedule = r.doc.sections.find((s) => s.heading === BUILD_PLAN_PARTS.schedules)!.table!.rows.map((x) => x[0]);
    expect(schedule).toHaveLength(marks.size);
    expect(new Set(schedule).size).toBe(marks.size);
  });

  it('frames a wall with studs at its spacing and leaves the door open', () => {
    const d = sampleDesign('kitchen-theater-six')!;
    const door = Object.values(d.entities).find((e) => e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'wall')!;
    if (door.kind !== 'opening' || door.hostId === null) throw new Error('no door');
    const wall = d.entities[door.hostId]!;
    if (wall.kind !== 'wall') throw new Error('no wall');
    const f = wallFraming(d, wall, 'IW1');
    expect(f.lengthMm).toBeCloseTo(wallLength(wall));
    expect(f.stops[0]).toBe(0);
    expect(f.stops).toContain(door.offsetMm - door.widthMm / 2);
    expect(f.studs).toBeLessThanOrEqual(Math.ceil(f.lengthMm / f.spacingMm) + 3);
    expect(f.jacks).toBeGreaterThan(0);
  });

  it('includes only the parts asked for, and works for an empty design', () => {
    const d = sampleDesign('garden-studio')!;
    const r = plans(d, ['cuts']);
    expect([...r.sheets.keys()]).toEqual([]);
    expect(r.doc.sections[0]!.heading).toBe(BUILD_PLAN_PARTS.cuts);
    expect(() => plans(emptyDesign('Empty'))).not.toThrow();
  });

  it('floor plans show the stairs inside the home', () => {
    const d = sampleDesign('entertainer-two-storey')!;
    const s = planSheet(d, d.levels[0]!.id, {});
    // after the white floors of the containers, or they would hide them
    const lastFloor = s.prims.findLastIndex((p) => p.t === 'poly' && p.fill === '#ffffff' && p.w === 0.5);
    expect(s.prims.findIndex((p) => p.t === 'text' && p.text === 'UP')).toBeGreaterThan(lastFloor);
  });
});

describe('plumbing plan', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: every wet fixture is reached by each pipe it needs', (id) => {
    const d = sampleDesign(id)!;
    const w = plumbingPlan(d);
    for (const f of w.fixtures) {
      const near = (sys: string) => w.runs.some((r) => r.levelId === f.levelId && r.system === sys && r.pts.some((p) => Math.hypot(p.x - f.at.x, p.y - f.at.y) < 400)) || w.runs.some((r) => r.levelId === f.levelId && r.system === sys && touches(r.pts, f.at));
      if (f.cold) expect(near('cold'), `${f.mark} ${f.label} cold`).toBe(true);
      if (f.hot && f.type !== 'waterHeater') expect(near('hot'), `${f.mark} ${f.label} hot`).toBe(true);
      if (f.drainIn) expect(near('drain'), `${f.mark} ${f.label} drain`).toBe(true);
    }
    for (const p of w.pipe) expect(p.lengthMm).toBeGreaterThan(0);
    expect(new Set(w.fixtures.map((f) => f.mark)).size).toBe(w.fixtures.length);
  });
  it('is the same each time, and empty without fixtures', () => {
    expect(plumbingPlan(sampleDesign('spa-retreat')!)).toEqual(plumbingPlan(sampleDesign('spa-retreat')!));
    expect(plumbingPlan(emptyDesign('Empty')).fixtures).toEqual([]);
  });
});

function touches(pts: readonly { x: number; y: number }[], at: { x: number; y: number }) {
  return pts.some((b, i) => {
    if (!i) return false;
    const a = pts[i - 1]!;
    const x = Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), at.x));
    const y = Math.max(Math.min(a.y, b.y), Math.min(Math.max(a.y, b.y), at.y));
    return Math.hypot(x - at.x, y - at.y) < 400;
  });
}
