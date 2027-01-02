/** One register of what passes the steel (directive of 2026-12-31, section 15). */
import { describe, expect, it } from 'vitest';
import { CROSSING_NEAR, CROSSING_SERVICES, crossingHoles, jointCrossings, overOpenGround, passageList, passageRegister, wireCrossings, wiringRuns } from '@contain3r/engine';
import { containerRect } from '@contain3r/geometry';
import { SAMPLE_DESIGNS, sampleDesign, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { constructionReport } from '../src/construction.js';
import { findings } from '../src/index.js';
import { computeTakeoffV2 } from '@contain3r/engine';

const home = (id: string): Design => withHvac(withElectrical(sampleDesign(id)!));

describe('the register of crossings', () => {
  const some = ['pinwheel-eight-b', 'demonstration-home', ...SAMPLE_DESIGNS.map((s) => s.id).filter((_, i) => i % 6 === 0)];
  it.each([...new Set(some)])('%s: as many as the list by trade, each with its own id and mark, inside its container', (id) => {
    const d = home(id);
    const xs = passageRegister(d);
    expect(xs.length).toBeGreaterThan(3);
    expect(new Set(xs.map((x) => x.id)).size).toBe(xs.length);
    expect(new Set(xs.map((x) => x.mark)).size).toBe(xs.length);
    const list = passageList(d)!;
    // the vents of the drains have no place and no number yet: they are in the list alone
    expect(list.passages.reduce((n, p) => n + (p.count ?? 0), 0)).toBe(xs.length);
    for (const x of xs) {
      expect(CROSSING_SERVICES[x.service]).toBeTruthy();
      if (!x.containerId) continue;
      const r = containerRect(d.entities[x.containerId] as ContainerEntity);
      expect((d.entities[x.containerId] as ContainerEntity).levelId).toBe(x.levelId);
      if (x.fromWestMm !== null) expect(x.fromWestMm).toBeLessThanOrEqual(r.maxX - r.minX);
      if (x.fromNorthMm !== null) expect(x.fromNorthMm).toBeLessThanOrEqual(r.maxY - r.minY);
      if (x.through === 'wall') expect([x.fromWestMm, x.fromNorthMm].filter((v) => v !== null)).toHaveLength(1);
      else expect(x.side).toBeNull();
    }
    const holes = crossingHoles(xs);
    expect(holes.least).toBeLessThanOrEqual(holes.most);
    for (const x of xs) for (const m of x.shares) expect(xs.find((y) => y.mark === m)!.shares).toContain(x.mark);
  });
  it('an id stays when another fixture goes, and moves with its fixture', () => {
    const d = home('demonstration-home');
    const xs = passageRegister(d);
    const toilet = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'toilet')!;
    const { [toilet.id]: gone, ...entities } = d.entities;
    void gone;
    const left = passageRegister({ ...d, entities }).map((x) => x.id);
    // the list follows the pipes, which may be led another way now: the names are what has to stay
    expect([...left].sort()).toEqual(xs.map((x) => x.id).filter((id) => !id.endsWith(`:${toilet.id}`)).sort());
  });
  it('is not a list of holes in the design: it changes nothing', () => {
    const d = home('demonstration-home');
    const was = JSON.stringify(d);
    passageRegister(d);
    expect(JSON.stringify(d)).toBe(was);
    expect(passageRegister({ ...d, entities: {} })).toEqual([]);
  });
  it('is printed with every mark once', () => {
    const d = home('pinwheel-eight-b');
    const at = new Date('2026-12-31T12:00:00Z');
    const doc = constructionReport({ project: { name: 'P', revision: 1 } as never, at, doc: d, takeoff: computeTakeoffV2(d), prices: null }, { prices: false, sections: ['waterproofing'] });
    const s = doc.sections.find((x) => /^Register of crossings/.test(x.heading))!;
    expect(s.table!.rows.map((r) => r[0])).toEqual(passageRegister(d).map((x) => x.mark));
    expect(s.paragraphs!.join(' ')).toMatch(/not holes/);
  });
});

describe('cables and ducts between containers, by place', () => {
  it.each(['pinwheel-eight', 'demonstration-home', 'two-bedroom', 'l-shaped'])('%s: every circuit that crosses is at a place, each place on a joint and no wider than a shared hole', (id) => {
    const d = home(id);
    const wires = wiringRuns(d);
    const js = jointCrossings(d, wires);
    for (const l of d.levels) expect(new Set(js.filter((x) => x.levelId === l.id).flatMap((x) => x.circuits))).toEqual(new Set(wireCrossings(d, l.id, wires).between.filter((c) => !overOpenGround(d, wires).includes(c))));
    // the panel of the demonstration home stands in the small building beside it
    expect(overOpenGround(d, wires).includes('Range')).toBe(id === 'demonstration-home');
    expect(new Set(js.map((x) => x.id)).size).toBe(js.length);
    for (const x of js) {
      expect(x.widthMm).toBeLessThanOrEqual(CROSSING_NEAR.shareMm);
      for (const c of x.between) {
        const r = containerRect(d.entities[c] as ContainerEntity);
        const edge = Math.min(...[x.at.x - r.minX, x.at.x - r.maxX, x.at.y - r.minY, x.at.y - r.maxY].map(Math.abs));
        expect(edge).toBeLessThan(100);
      }
    }
  });
  it('the plans list them under their marks, and the finding says how many places there are', () => {
    const d = home('pinwheel-eight');
    const js = jointCrossings(d);
    const doc = constructionReport({ project: { name: 'P', revision: 1 } as never, at: new Date('2027-01-01T12:00:00Z'), doc: d, takeoff: computeTakeoffV2(d), prices: null }, { prices: false, sections: ['waterproofing'] });
    const s = doc.sections.find((x) => /^Cables and ducts from one container/.test(x.heading))!;
    expect(s.table!.rows.map((r) => r[0])).toEqual(js.map((x) => x.mark));
    expect(findings(d).find((f) => f.rule === 'trades.wiring-and-steel-walls')!.text).toContain(`${js.filter((x) => x.circuits.length).length} places`);
  });
});
