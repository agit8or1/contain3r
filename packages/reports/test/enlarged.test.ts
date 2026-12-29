/** Enlarged parts of the plans (directive section 12): readable, complete, and each naming its neighbours. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { clipPrim, type Prim } from '@contain3r/render2d';
import { buildPlans } from '../src/buildplans.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const sheets = (d: Design, paper?: string) => buildPlans({ project: { name: d.name, revision: 12, appVersion: '1.0.0' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, ...(paper ? { paper } : {}) }).sheets;
const texts = (ps: readonly Prim[]) => ps.flatMap((p) => (p.t === 'text' ? [p.text] : []));

describe('cutting a drawing', () => {
  const r = { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  it('cuts lines and surfaces at the edge, without a line along the cut', () => {
    expect(clipPrim({ t: 'line', x1: -50, y1: 50, x2: 50, y2: 50, w: 1 }, r)).toMatchObject([{ x1: 0, x2: 50 }]);
    expect(clipPrim({ t: 'line', x1: -50, y1: 150, x2: 50, y2: 150, w: 1 }, r)).toEqual([]);
    const box = clipPrim({ t: 'poly', pts: [{ x: 60, y: 20 }, { x: 160, y: 20 }, { x: 160, y: 80 }, { x: 60, y: 80 }], closed: true, w: 0.2, stroke: '#000', fill: '#eee' }, r);
    expect(box.filter((p) => p.t === 'poly')).toHaveLength(1);
    expect(box.filter((p) => p.t === 'line')).toHaveLength(3);
    for (const p of box) if (p.t === 'poly') expect(Math.max(...p.pts.map((q) => q.x))).toBe(100);
  });
  it('gives lettering to one part only', () => {
    const p: Prim = { t: 'text', x: 99, y: 50, text: 'W12', size: 2, anchor: 'middle' };
    expect(clipPrim(p, r)).toHaveLength(1);
    expect(clipPrim(p, { ...r, minX: 100, maxX: 200 })).toHaveLength(0);
  });
});

describe('the enlarged plans', () => {
  // on paper as small as this the whole floor cannot be read easily
  const all = sheets(r2, 'ansiB');
  const parts = [...all].filter(([k]) => /^plan-0-part-/.test(k));
  it('show every door and window mark of the floor once, and name every room', () => {
    const marks = (ps: readonly Prim[]) => texts(ps).filter((t) => /^[DW]\d+$/.test(t)).sort();
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.flatMap(([, s]) => marks(s.prims)).sort()).toEqual(marks(all.get('plan-0')!.prims));
    for (const room of texts(all.get('plan-0')!.prims).flatMap((t) => /^\d{3}/.exec(t)?.[0] ?? [])) expect(parts.some(([, s]) => texts(s.prims).some((t) => t.startsWith(room))), room).toBe(true);
  });
  it('have match lines that lead there and back', () => {
    const no = (s: { prims: readonly Prim[] }) => texts(s.prims).find((t) => /^[AEPM]-5\d\d$/.test(t))!;
    // the home as exported has no wiring and no heating: laid out here
    const laid = sheets(withHvac(withElectrical(r2)), 'ansiB');
    for (const kind of ['plan', 'electrical', 'plumbing', 'hvac']) {
      const of = [...laid].filter(([k]) => k.startsWith(`${kind}-0-part-`)).map(([, s]) => s);
      const to = new Map(of.map((s) => [no(s), texts(s.prims).flatMap((t) => /goes on in part \d+, sheet (\S+)/.exec(t)?.[1] ?? [])]));
      expect(to.size, kind).toBe(of.length);
      expect(of.length, kind).toBeGreaterThan(1);
      for (const [a, bs] of to) for (const b of bs) expect(to.get(b), `${a} → ${b}`).toContain(a);
    }
  });
  it('are left out where the whole plan is large enough', () => {
    const d = sampleDesign('garden-studio')!;
    expect([...sheets(d, 'archD').keys()].filter((k) => /-part-/.test(k))).toEqual([]);
  });
  it('carry the revision, as every sheet does', () => {
    for (const [k, s] of all) expect(texts(s.prims).some((t) => /^Date {2}.* {3}Revision \d+$/.test(t)), k).toBe(true);
  });
});

describe('a floor with more on it than one drawing can show', () => {
  /** `n` more outlets along the walls of the home */
  const crowded = (n: number) => {
    const d = withElectrical(sampleDesign('two-bedroom')!);
    const one = Object.values(d.entities).find((e) => e.kind === 'device' && e.type === 'outlet')!;
    const more = Array.from({ length: n }, (_, i) => ({ ...one, id: `more-${i}`, cx: (one as { cx: number }).cx + (i % 40) * 60, cy: (one as { cy: number }).cy + Math.floor(i / 40) * 60 }));
    return { ...d, entities: { ...d.entities, ...Object.fromEntries(more.map((e) => [e.id, e])) } } as Design;
  };
  const parts = (d: Design) => [...sheets(d, 'ansiB').keys()].filter((k) => /^electrical-0-part-/.test(k));
  it('is drawn again in larger parts; a floor that can be read is not', () => {
    expect(parts(withElectrical(sampleDesign('two-bedroom')!))).toEqual([]);
    expect(parts(crowded(160)).length).toBeGreaterThan(0);
  });
});
