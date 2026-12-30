import { beforeAll, describe, expect, it } from 'vitest';
import { emptyDesign, presetDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, wallOptions } from '@contain3r/engine';
import { finishHome, planCost, shellReport } from '../src/index.js';
import { fiveSideHome } from './five-side-home.js';

let now: Design;
let next: Design;
beforeAll(() => {
  now = { ...finishHome(fiveSideHome(), { electrical: true, hvac: true, space: false }).design, insulation: presetDesign('A') };
  next = { ...now, insulation: wallOptions(now)!.find((o) => o.id === 'hybrid')!.design };
}, 120_000);
const of = (r: ReturnType<typeof shellReport>, what: RegExp) => [...r.home, ...r.materials].find((l) => what.test(l.what))!;

describe('a home before and after its walls let go of the steel', () => {
  it('names every room, and the screws into the steel are gone from the materials', () => {
    const r = shellReport(now, next);
    expect(r.rooms.map((l) => l.what)).toEqual(expect.arrayContaining(['Primary bedroom', 'Bedroom 2', 'Bedroom 3', 'Theater']));
    expect(of(r, /fastened into the steel/)).toMatchObject({ before: '3', after: '0' });
    expect(of(r, /Drains too thick/)).toMatchObject({ before: '2 of 4', after: '0 of 4' });
    expect(of(r, /Self-drilling screws, furring to container/).after).toBe('—');
    const keys = new Set(computeTakeoffV2(next).records.map((x) => x.itemKey));
    for (const k of ['fastener.furring-screw', 'fastener.cladding-attachment', 'adhesive.construction']) expect(keys.has(k), k).toBe(false);
  });
  it('what nobody has designed stays open in the materials and is named in the cost, not priced at nothing', () => {
    const r = shellReport(now, next);
    expect(r.materials.filter((l) => l.after === 'open').length).toBeGreaterThanOrEqual(4);
    expect(r.open.join(' ')).toMatch(/not designed/);
    expect(planCost(next).excluded.some((x) => /without the container steel/.test(x.label))).toBe(true);
    expect(planCost(now).excluded.some((x) => /without the container steel/.test(x.label))).toBe(false);
  });
  it('the same home twice: nothing changes', () => {
    const r = shellReport(now, now);
    expect(r.materials).toEqual([]);
    expect([...r.rooms, ...r.home].every((l) => l.before === l.after)).toBe(true);
    expect(() => shellReport(emptyDesign('x'), emptyDesign('x'))).not.toThrow();
  });
  it('floor is counted by rooms: where the steel between two containers is cut away, no lining takes any', () => {
    const d: Design = emptyDesign('pair');
    const levelId = d.levels[0]!.id;
    d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
    d.insulation = presetDesign('A');
    const flat = (x: Design) => wallOptions(x)!.find((o) => o.id === 'flat')!.lostMm2;
    // the shared wall goes from 19 to 38 mm on both sides; the outer walls are 38 mm already
    expect(flat(d)).toBeCloseTo(2 * 19 * (12_032 - 2 * 51), -4);
    const cut: Design = { ...d, entities: { ...d.entities, j: { id: 'j', levelId, kind: 'join', a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 80, widthMm: 12_032, sillMm: 0, headMm: 2_698 } } } };
    expect(flat(cut)).toBeCloseTo(0, 0);
  });
});
