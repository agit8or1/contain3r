/** What the measuring finds is a finding with a name, a place and a size of its own (brief of 2026-12-31, section 1). */
import { describe, expect, it } from 'vitest';
import { LOW_CEILING_MM, NARROW_ROOM_MM, computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { FURNITURE_DEFS, SAMPLE_DESIGNS, emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { findings, ruleInfo } from '../src/checks/findings.js';
import { designHealth } from '../src/checks/health.js';
import { geometryRemarks } from '../src/checks/measured.js';
import { NARROW_WAY_MM } from '../src/checks/ways.js';

/** one 40 ft box: a bed at the west end, a toilet at the east end, a wall with a door between them */
function home(more: Record<string, object> = {}, doorMm = 864): Design {
  const d = emptyDesign('measured');
  d.levels = [{ id: 'g', name: 'Ground' }];
  const all: Record<string, object> = {
    c: { kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 },
    bed: { kind: 'furniture', type: 'bedTwin', cx: -5000, cy: -600, rot: 0 },
    toilet: { kind: 'furniture', type: 'toilet', cx: 5300, cy: 0, rot: 270 },
    way: { kind: 'opening', type: 'door', hostId: 'c', side: 'S', offsetMm: 8500, widthMm: 914, heightMm: 2032, sillMm: 0 },
    wall: { kind: 'wall', type: 'interior', x1: 2000, y1: -1219, x2: 2000, y2: 1219, thicknessMm: 102 },
    door: { kind: 'opening', type: 'door', hostId: 'wall', side: 'N', offsetMm: 1219, widthMm: doorMm, heightMm: 2032, sillMm: 0 },
    ...more,
  };
  for (const [id, e] of Object.entries(all)) d.entities[id] = { id, levelId: 'g', ...e } as never;
  return d;
}
const all = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) });
const of = (d: Design, rule: string) => all(d).filter((x) => x.rule === rule);
const desk = (d: Design) => {
  const room = designFacts(d).rooms.find((r) => r.furniture.some((e) => e.id === 'bed'))!;
  return { kind: 'furniture', type: 'desk', cx: -1000, cy: Math.max(...room.finished!.rects.map((r) => r.maxY)) - FURNITURE_DEFS.desk.depthMm / 2, rot: 0 };
};

describe('narrow places on the ways', () => {
  it('each names what it is between, its room, its place and its width', () => {
    const [x, ...more] = of(home({ long: desk(home()) }), 'livable.narrow-way');
    expect(more).toEqual([]);
    expect(x).toMatchObject({ ids: ['long'], severity: 'info', measured: { requiredMm: NARROW_WAY_MM } });
    expect(x!.rooms).toHaveLength(1);
    expect(x!.at).not.toBeNull();
    expect(x!.text).toMatch(/between the desk and the wall/);
    expect(x!.measured!.mm + x!.measured!.shortMm).toBe(NARROW_WAY_MM);
  });
  it('a narrow door is named with the rooms on both sides', () => {
    const [x] = of(home({}, 700), 'livable.narrow-way');
    expect(x).toMatchObject({ ids: ['door'], measured: { mm: 700 } });
    expect(x!.rooms).toHaveLength(2);
  });
  it('keep their number after an edit elsewhere, are none in a wide home, and can be put aside', () => {
    const d = home({ long: desk(home()) });
    const next = home({ long: desk(home()), lamp: { kind: 'device', type: 'outlet', cx: 4000, cy: 1150, rot: 0, heightMm: 400 } });
    expect(of(next, 'livable.narrow-way').map((x) => x.id)).toEqual(of(d, 'livable.narrow-way').map((x) => x.id));
    expect(of(home(), 'livable.narrow-way')).toEqual([]);
    expect(of({ ...d, quietAdvice: ['livable.narrow-way'] }, 'livable.narrow-way')).toEqual([]);
  });
  it('a door that swings into something, and both keep circulation from passing', () => {
    const hits = [1450, 2550].map((cx) => home({ chair: { kind: 'furniture', type: 'armchair', cx, cy: 0, rot: 0 } })).filter((d) => of(d, 'livable.door-swing').length);
    expect(hits).toHaveLength(1);
    expect(of(hits[0]!, 'livable.door-swing')[0]!.ids.sort()).toEqual(['chair', 'door']);
    for (const d of [hits[0]!, home({}, 700)]) expect(designHealth(d, { takeoff: computeTakeoffV2(d) }).find((h) => h.id === 'circulation')!.state).not.toBe('passed');
  });
});

describe('a design only tried by a correction', () => {
  it('is judged by the same problems; only the advice on its ways is left out', () => {
    const d = home({}, 700);
    const takeoff = computeTakeoffV2(d);
    const [whole, trial] = [findings(d, { takeoff }), findings(d, { takeoff, trial: true })];
    expect(whole.filter((x) => !/^livable\.(narrow-way|door-swing)$/.test(x.rule))).toEqual(trial);
    expect(whole.length).toBeGreaterThan(trial.length);
  });
});

describe('faults of the measured geometry', () => {
  it('a small gap between containers is a finding of both, and fails to pass the geometry', () => {
    const d = home({ c2: { kind: 'container', spec: '40hc', cx: 0, cy: 2438 + 30, rot: 0 } });
    const [x] = of(d, 'measured.gap');
    expect(x).toMatchObject({ severity: 'warning', levelId: 'g' });
    expect(x!.containerIds.sort()).toEqual(['c', 'c2']);
    const h = designHealth(d).find((q) => q.id === 'geometry')!;
    expect(h.state).not.toBe('passed');
    expect(h.findings).toContain(x!.id);
  });
  it('a low or narrow room has its room, its size and the size planned for', () => {
    const s = designSnapshot(home());
    const key = s.rooms[0]!.key;
    const issue = { severity: 'warning' as const, levelId: 'g', ids: ['c'], text: 'x', roomKey: key };
    const list = geometryRemarks({ ...s, issues: [{ ...issue, code: 'narrow', measured: { what: 'w', mm: 1900, requiredMm: NARROW_ROOM_MM } }, { ...issue, code: 'low-ceiling', measured: { what: 'h', mm: 2100, requiredMm: LOW_CEILING_MM } }] }, []);
    expect(list.map((x) => [x.rule, x.rooms, x.measured!.shortMm])).toEqual([['measured.narrow', [key], 100], ['measured.low-ceiling', [key], 34]]);
  });
  it('a narrow bedroom is found by the checks themselves', () => {
    const d = home({ long: { kind: 'wall', type: 'interior', x1: -6096, y1: 500, x2: 2000, y2: 500, thicknessMm: 102 } });
    const [x] = of(d, 'measured.narrow');
    expect(x?.measured?.mm).toBeLessThan(NARROW_ROOM_MM);
    expect(x?.rooms).toHaveLength(1);
  });
  it('what another check names is not listed twice, and no sample loses a fault', () => {
    const over = home({ c2: { kind: 'container', spec: '40hc', cx: 0, cy: 2000, rot: 0 } });
    expect(of(over, 'layout.overlap')).toHaveLength(1);
    expect(of(over, 'measured.overlap')).toEqual([]);
    for (const { id } of SAMPLE_DESIGNS) {
      const d = sampleDesign(id)!;
      const s = designSnapshot(d);
      const list = findings(d);
      expect(list.filter((x) => x.rule.startsWith('measured.')).length, id).toBe(geometryRemarks(s, list.filter((x) => !x.rule.startsWith('measured.'))).length);
    }
  }, 300_000);
  it('every kind has a rule with a reason', () => {
    for (const c of ['chain', 'overlap', 'gap', 'corner-post', 'opening-head', 'area', 'finish', 'broken-join', 'number', 'low-ceiling', 'narrow']) expect(ruleInfo(`measured.${c}`), c).not.toBeNull();
  });
});
