/** Owner's report 2026-12-30: Auto-Correct did not correct all it could. Each case is a finished home damaged by hand. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateDesign, type Design, type Entity } from '@contain3r/model/v4';
import { finishHome } from '../src/checks/generate.js';
import { correctAll, smallerBeds } from '../src/checks/correct-all.js';
import { findings } from '../src/checks/findings.js';

const hard = (d: Design) => findings(d).filter((x) => ['critical', 'warning'].includes(x.severity));
// made and saved by build 103: these cases need the same home whatever the wizard draws today
const base = (validateDesign(JSON.parse(readFileSync(new URL('./fixtures/home-build-103.json', import.meta.url), 'utf8'))) as { ok: true; design: Design }).design;
const change = (f: (es: Record<string, Entity>) => void): Design => {
  const entities = { ...base.entities };
  f(entities);
  return { ...base, entities };
};
const all = <K extends Entity['kind']>(d: Design, kind: K) => Object.values(d.entities).filter((e): e is Extract<Entity, { kind: K }> => e.kind === kind);

describe('Auto-Correct reaches what is wrong', () => {
  it('starts from a home without problems', () => expect(hard(base).map((x) => x.text)).toEqual([]));

  it('brings a wall back that no longer closes its room, as a choice', () => {
    const toilet = all(base, 'furniture').find((e) => e.type === 'toilet')!;
    const wall = all(base, 'wall').filter((w) => Math.abs(w.x1 - w.x2) < 1 && Math.min(w.y1, w.y2) < toilet.cy && Math.max(w.y1, w.y2) > toilet.cy).sort((a, b) => Math.abs(a.x1 - toilet.cx) - Math.abs(b.x1 - toilet.cx))[0]!;
    const by = wall.x1 > toilet.cx ? 330 : -330;
    const d = change((es) => { es[wall.id] = { ...wall, x1: wall.x1 + by, x2: wall.x2 + by }; });
    expect(hard(d).length).toBeGreaterThan(0);
    const asked = correctAll(d);
    expect(asked.steps.some((s) => s.proposal.asks)).toBe(false);
    expect(asked.offers.map((o) => o.proposal.label).join()).toMatch(/inner wall/);
    const done = correctAll(d, { allowAsks: true });
    expect(hard(done.next).map((x) => x.text)).toEqual([]);
    expect((done.next.entities[wall.id] as typeof wall).x1).toBe(wall.x1);
  }, 120_000);

  it('puts a front door where all outside doors are gone', () => {
    const d = change((es) => { for (const o of all(base, 'opening')) if (/door/i.test(o.type) && o.hostId && base.entities[o.hostId]?.kind === 'container') delete es[o.id]; });
    expect(findings(d).some((x) => x.rule === 'access.no-exit')).toBe(true);
    const done = correctAll(d, { allowAsks: true });
    expect(done.after.some((x) => x.rule === 'access.no-exit')).toBe(false);
    // where nobody is asked, no outside wall is cut open
    const alone = correctAll(d, { allowAsks: true, keepShell: true });
    expect(all(alone.next, 'opening').filter((o) => !d.entities[o.id] && alone.next.entities[o.hostId ?? '']?.kind === 'container')).toEqual([]);
    expect(alone.after.some((x) => x.rule === 'access.no-exit')).toBe(true);
  }, 180_000);

  it('adds the appliance a kitchen lost', () => {
    const fridge = all(base, 'furniture').find((e) => e.type === 'fridge')!;
    const d = change((es) => { delete es[fridge.id]; });
    const done = correctAll(d, { allowAsks: true });
    expect(all(done.next, 'furniture').filter((e) => e.type === 'fridge')).toHaveLength(1);
    expect(hard(done.next).map((x) => x.text)).toEqual([]);
  }, 120_000);

  it('names what stands outside the home and brings it back instead of buying another', () => {
    const fridge = all(base, 'furniture').find((e) => e.type === 'fridge')!;
    const d = change((es) => { es[fridge.id] = { ...fridge, cy: fridge.cy - 6000 }; });
    expect(findings(d).filter((x) => x.rule === 'items.outside').map((x) => x.ids)).toEqual([[fridge.id]]);
    const done = correctAll(d, { allowAsks: true });
    expect(all(done.next, 'furniture').filter((e) => e.type === 'fridge').map((e) => e.id)).toEqual([fridge.id]);
    expect(hard(done.next).map((x) => x.text)).toEqual([]);
  }, 120_000);

  it('leaves out what was unticked, also when its room changes on the way', () => {
    const d = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')) as Design;
    for (const [id, e] of Object.entries(d.entities)) if (e.kind === 'furniture' && (e.type === 'fridge' || (e.cx > 3658 && e.cy > 3000 && e.cy < 6096))) delete d.entities[id];
    const step = correctAll(d, { allowAsks: true }).steps.find((q) => /Add a fridge/.test(q.proposal.label))!;
    const r = correctAll(d, { allowAsks: true, exclude: new Set([step.finding.id]) });
    expect(all(r.next, 'furniture').some((e) => e.type === 'fridge')).toBe(false);
    expect(r.excluded.map((x) => x.id)).toContain(step.finding.id);
  }, 120_000);

  it('makes no bed smaller where nobody is asked: the finding stays instead', () => {
    const twin = all(base, 'furniture').find((e) => e.type === 'bedTwin' || e.type === 'bedFull')!;
    const d = change((es) => { es[twin.id] = { ...twin, type: 'bedKing' }; });
    // without the lock a smaller bed is what solves it, so the case is a real one
    const free = correctAll(d, { allowAsks: true, sameRooms: true });
    expect(smallerBeds(d, free.next)).toBe(true);
    const kept = correctAll(d, { allowAsks: true, sameRooms: true, keepBeds: true });
    expect(smallerBeds(d, kept.next)).toBe(false);
    expect(hard(kept.next).length).toBeGreaterThan(0);
    expect(smallerBeds(d, finishHome(d, { electrical: true, hvac: true, space: false } as Parameters<typeof finishHome>[1]).design)).toBe(false);
  }, 240_000);

  it('gives the same answer twice, and leaves what is locked', () => {
    const tv = all(base, 'furniture').find((e) => e.type === 'tvStand')!;
    const turned = change((es) => { es[tv.id] = { ...tv, rot: ((tv.rot + 180) % 360) as typeof tv.rot }; });
    const [a, b] = [correctAll(turned, { allowAsks: true }), correctAll(turned, { allowAsks: true })];
    expect(JSON.stringify(a.next)).toBe(JSON.stringify(b.next));
    const locked = change((es) => { for (const e of all(base, 'furniture')) es[e.id] = { ...e, locked: true, ...(e.id === tv.id ? { rot: ((tv.rot + 180) % 360) as typeof tv.rot } : {}) }; });
    const c = correctAll(locked, { allowAsks: true });
    for (const e of all(locked, 'furniture')) expect(c.next.entities[e.id]).toEqual(e);
  }, 180_000);
});
