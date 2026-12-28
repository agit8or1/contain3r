/** What hangs on a moved part, from one table for all (directive 2026-12-27 part 2, sections 23.1 to 23.4). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design, type Entity, type HostedOpening } from '@contain3r/model/v4';
import { corrections, finishHome } from '../src/index.js';
import { LEADS_TO, SYSTEMS, TOUCHES, dependents, reached, type SystemId } from '../src/checks/dependents.js';
import { findings } from '../src/checks/findings.js';

const home = finishHome(sampleDesign('two-bedroom', new Date(0))!).design;
const with_ = (f: (es: Record<string, Entity>) => void): Design => { const d = structuredClone(home); f(d.entities); return d; };
const find = (p: (e: Entity) => boolean) => Object.values(home.entities).find(p)!;
const of = (d: Design) => new Map(dependents(home, d).map((x) => [x.system, x]));

describe('what a change touches', () => {
  it('the table: every system is reached by some part, and no link leads nowhere or round to itself', () => {
    const all = new Set(Object.values(TOUCHES).flatMap((x) => [...x]));
    for (const next of Object.values(LEADS_TO)) for (const s of next) all.add(s);
    expect([...all].sort()).toEqual(Object.keys(SYSTEMS).sort());
    const walk = (s: SystemId, path: readonly SystemId[]): void => { expect(path).not.toContain(s); for (const t of LEADS_TO[s] ?? []) walk(t, [...path, s]); };
    for (const s of Object.keys(SYSTEMS) as SystemId[]) walk(s, []);
    expect(reached(['fixture']).get('roofHoles')).toMatchObject({ via: 'vent' });
  });
  it('nothing changed: nothing; a copy of the design is the same design', () => {
    expect(dependents(home, home)).toEqual([]);
    expect(dependents(home, structuredClone(home))).toEqual([]);
  });
  it('a toilet: water, drain, vent, the holes, its free floor, with the pipe before and after', () => {
    const id = find((e) => e.kind === 'furniture' && e.type === 'toilet').id;
    const x = of(with_((es) => { const t = es[id]!; if (t.kind === 'furniture') t.cx += 1500; }));
    for (const s of ['water', 'drain', 'vent', 'floorHoles', 'roofHoles', 'clearance', 'flooring'] as const) expect(x.has(s), s).toBe(true);
    expect(x.get('drain')!.figure!.before).not.toBe(x.get('drain')!.figure!.after);
    expect(x.get('drain')!.because).toBe('1 fixture');
    expect(x.get('floorHoles')!.left).toMatch(/new place for 1 fixture/);
    expect(x.has('steel')).toBe(false);
  });
  it('a window: escape, daylight, fresh air, steel, sealing and furniture; no pipes', () => {
    const w = find((e) => e.kind === 'opening' && /window/i.test(e.type) && !!e.hostId) as HostedOpening;
    const x = of(with_((es) => { const o = es[w.id] as HostedOpening; o.offsetMm += 300; o.widthMm -= 200; }));
    for (const s of ['escape', 'daylight', 'air', 'steel', 'sealing', 'clearance', 'insulation'] as const) expect(x.has(s), s).toBe(true);
    expect(x.get('daylight')!.figure!.before).not.toBe(x.get('daylight')!.figure!.after);
    expect(x.get('steel')!.figure!.before).not.toBe(x.get('steel')!.figure!.after);
    expect(x.has('water') || x.has('floorHoles')).toBe(false);
  });
  it('a wall: devices, air, framing, insulation, boards, flooring, with the quantities that differ', () => {
    const id = find((e) => e.kind === 'wall').id;
    const x = of(with_((es) => delete es[id]));
    for (const s of ['electrical', 'hvac', 'ways', 'framing', 'insulation', 'lining', 'flooring'] as const) expect(x.has(s), s).toBe(true);
    expect(x.get('framing')!.materials.length).toBeGreaterThan(0);
    expect(x.get('framing')!.materials.every((m) => m.before !== m.after)).toBe(true);
  });
  it('a chair touches no pipe, steel or insulation; a container touches all but holes of its own', () => {
    const id = find((e) => e.kind === 'furniture' && /sofa/i.test(e.type)).id;
    const x = of(with_((es) => { const t = es[id]!; if (t.kind === 'furniture') t.cx += 100; }));
    expect([...x.keys()].sort()).toEqual(['clearance', 'electrical', 'ways']);
    const c = find((e) => e.kind === 'container').id;
    const y = of(with_((es) => { const t = es[c]!; if (t.kind === 'container') t.cx += 500; }));
    for (const s of ['foundation', 'roof', 'steel', 'water', 'escape'] as const) expect(y.has(s), s).toBe(true);
  });
  it('a correction says it too, for devices laid out again as well', () => {
    const d = with_((es) => { const t = Object.values(es).find((e) => e.kind === 'furniture' && e.type === 'toilet')!; if (t.kind === 'furniture') { if (t.rot % 180) t.cy += 250; else t.cx += 250; } });
    const list = findings(d);
    const p = corrections(d, list.find((x) => x.rule.startsWith('fixture'))!, {}, list).proposals[0]!;
    expect(dependents(d, p.next).map((x) => x.system)).toContain('drain');
  });
});
