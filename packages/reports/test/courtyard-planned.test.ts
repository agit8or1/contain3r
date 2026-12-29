/** The improved six-container courtyard homes (directive R2 2026-12-27, section 16). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { containerRect, containsPt, openingHost, openingPlacement } from '@contain3r/geometry';
import { serviceZones } from '@contain3r/engine';
import { walkingRoutes } from '@contain3r/render3d';
import { designFacts } from '../src/checks/facts.js';
import { findings, finishHome, homeTraits } from '../src/index.js';

const R2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;

describe.each([
  ['courtyard-six-three', 3],
  ['courtyard-six-four', 4],
] as const)('%s', (id, bedrooms) => {
  const d = sampleDesign(id)!;
  const f = designFacts(d);
  it('keeps the six boxes and the courtyard, with the bedrooms asked for and two full bathrooms', () => {
    const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
    expect(boxes.map((e) => e.spec)).toEqual(Array(6).fill('40hc'));
    expect(homeTraits(d).counts).toEqual({ containers: 6, floors: 1, bedrooms, bathrooms: 2, beds: bedrooms });
    for (const r of f.rooms.filter((q) => q.kind === 'bathroom')) {
      const has = r.furniture.map((e) => e.type).join(' ');
      expect(has).toMatch(/toilet/);
      expect(has).toMatch(/vanity/);
      expect(has).toMatch(/bathtub|shower/);
    }
  });
  it('has a wardrobe in every bedroom, a laundry and a water heater', () => {
    for (const r of f.rooms.filter((q) => q.kind === 'bedroom')) expect(r.furniture.some((e) => e.type === 'closet'), r.name).toBe(true);
    const types = Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' ? [e.type] : []));
    expect(types).toEqual(expect.arrayContaining(['washer', 'dryer', 'waterHeater', 'pantry']));
  });
  it('every bedroom reaches a toilet, the kitchen and the laundry indoors, through no other bedroom', () => {
    const routes = walkingRoutes(d).filter((r) => r.to !== 'out');
    expect(routes).toHaveLength(bedrooms * 3);
    const asleep = new Set(f.rooms.filter((r) => r.kind === 'bedroom').map((r) => r.room.key));
    for (const r of routes) {
      expect(r.points, r.to).not.toBeNull();
      expect(r.outdoors).toBe(false);
      expect(r.through.filter((q) => asleep.has(q.key))).toEqual([]);
    }
  });
  it('the main bedroom has a bathroom of its own beside it, that no other bedroom passes', () => {
    const main = f.rooms.find((r) => /primary/i.test(r.name))!;
    const to = walkingRoutes(d).filter((r) => r.to === 'toilet');
    const own = to.find((r) => r.from.key === main.room.key)!;
    // straight from one room into the other
    expect(own.through).toEqual([]);
    for (const r of to) if (r !== own) expect(r.through.some((q) => q.key === main.room.key)).toBe(false);
    expect(own.lengthMm!).toBeLessThan(Math.min(...to.filter((r) => r !== own).map((r) => r.lengthMm!)));
  });
  it('doors open onto the courtyard from the living side, and equipment has free floor in front of it', () => {
    const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [containerRect(e)] : []));
    const inBox = (p: { x: number; y: number }) => boxes.some((b) => containsPt(b, p));
    /** open sky with a container on all four sides */
    const inCourt = (p: { x: number; y: number }) => !inBox(p) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, y]) => Array.from({ length: 60 }, (_, i) => (i + 1) * 250).some((k) => inBox({ x: p.x + x! * k, y: p.y + y! * k })));
    const doors = Object.values(d.entities).filter((e) => {
      if (e.kind !== 'opening' || !/door/i.test(e.type) || e.hostId === null || d.entities[e.hostId]?.kind !== 'container') return false;
      const at = openingPlacement(e, openingHost(d, e));
      return !!at && [600, -600].some((k) => inCourt({ x: at.center.x + at.normal.x * k, y: at.center.y + at.normal.y * k }));
    });
    expect(doors.length).toBeGreaterThan(0);
    const zones = serviceZones(finishHome(d, { electrical: true, hvac: true, space: false }).design);
    expect(zones.length).toBeGreaterThan(1);
    expect(zones.flatMap((z) => z.by)).toEqual([]);
  }, 60_000);
  it('finished, nothing is left to correct', () => {
    const left = findings(finishHome(d).design).filter((x) => !['professional', 'info'].includes(x.severity) && x.rule !== 'electrical.no-circuit');
    expect(left.map((x) => x.text)).toEqual([]);
  }, 60_000);
  it('cuts less steel than R2, and needs no way outdoors', () => {
    const [was, now] = [homeTraits(R2), homeTraits(d)];
    expect(now.steel.removedMm2).toBeLessThan(was.steel.removedMm2);
    expect(was.outdoors.length).toBeGreaterThan(0);
    expect(now.outdoors).toEqual([]);
    expect(now.hallMm!).toBeGreaterThanOrEqual(914);
  });
});
