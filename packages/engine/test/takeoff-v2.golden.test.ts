/**
 * Golden takeoff fixtures (ROADMAP T1 acceptance: ≥ 25, worked by hand and independently checked).
 *
 * Every expected value below is worked from the design's millimetre geometry with the formula in
 * the comment (1 ft = 304.8 mm, 1 sf = 92,903.04 mm²), not read back from the engine. The working
 * was re-done independently (docs/status/takeoff-golden-check.md) before these values were frozen.
 *
 * Sizes used (packages/model/src/v4/specs.ts):
 *   20' std  external 6058 × 2438 × 2591, interior 5898 × 2352 × 2393 (typical, unverified)
 *   40' HC   external 12192 × 2438 × 2896, interior 12032 × 2352 × 2698
 *   40' std  external 12192 × 2438 × 2591
 *   window 3 × 4 ft (914.4 × 1219.2 mm), door 3 × 6'-8" (914.4 × 2032 mm), double door 6 ft wide
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type ProductRef } from '@contain3r/model/v4';
import {
  EditorStore,
  addEntities,
  addLevel,
  makeContainer,
  makeFurniture,
  makeHostedOpening,
  makeOutdoor,
  makeWall,
  moveEntities,
  replaceProduct,
  selectProduct,
  setSpaceTag,
} from '@contain3r/editor-core';
import { computeTakeoffV2, type QuantityRecord, type TakeoffV2 } from '../src/index.js';

function setup() {
  const s = new EditorStore(emptyDesign('golden'));
  const lv = s.doc.levels[0]!.id;
  return { s, lv };
}
function rec(t: TakeoffV2, assembly: string, subject: string, item: string): QuantityRecord {
  const r = t.records.find((x) => x.id === `${assembly}|${subject}|${item}`);
  if (!r) throw new Error(`no record ${assembly}|${subject}|${item}; have:\n${t.records.map((x) => x.id).join('\n')}`);
  return r;
}
const has = (t: TakeoffV2, assembly: string, subject: string, item: string) => t.records.some((x) => x.id === `${assembly}|${subject}|${item}`);

/** One 20' standard container, nothing else. */
function box20() {
  const { s, lv } = setup();
  const c = makeContainer('20std', { levelId: lv, cx: 0, cy: 0 });
  s.execute(addEntities([c]));
  return { s, lv, c, t: computeTakeoffV2(s.doc), k: `container:${c.id}` };
}

describe('golden: one 20 ft standard container (interior finish, floor, skin)', () => {
  // wallGross = 2 × (5898 + 2352) × 2393 = 39,484,500 mm² = 425.0076 sf
  // ceiling   = 5898 × 2352 = 13,872,096 mm² = 149.3180 sf;  wall + ceiling = 574.3256 sf
  it('G01 gypsum board, walls and ceiling: 574.33 sf, ×1.10 → 632 sf', () => {
    const { t, k } = box20();
    const r = rec(t, 'container.interior-finish', k, 'drywall.gypsum-board');
    expect(r.required).toBeCloseTo(574.3256, 3);
    expect(r.withWaste).toBe(632);
    expect(r.confidence).toBe('measured');
    expect(r.formula).toBe('wallNet + ceiling');
    expect(r.inputs.wallNet!.value).toBeCloseTo(425.0076, 3);
    expect(r.inputs.ceiling!.value).toBeCloseTo(149.318, 3);
  });
  it('G02 furring strips at 24 in: 574.33 / 2 = 287.16 lf, ×1.10 → 316 lf', () => {
    const { t, k } = box20();
    const r = rec(t, 'container.interior-finish', k, 'framing.furring-strip');
    expect(r.required).toBeCloseTo(287.1628, 3);
    expect(r.withWaste).toBe(316);
    expect(r.confidence).toBe('derived');
  });
  it('G03 spray foam 2 in: 574.33 × 2 = 1148.65 board-ft, ×1.10 → 1264 bf', () => {
    const { t, k } = box20();
    const r = rec(t, 'container.interior-finish', k, 'insulation.spray-foam');
    expect(r.unit).toBe('bf');
    expect(r.required).toBeCloseTo(1148.6512, 3);
    expect(r.withWaste).toBe(1264);
  });
  it('G04 drywall consumables: screws ⌈574.33 × 1⌉ = 575, tape ⌈574.33 × 0.37 = 212.50⌉ = 213 lf, compound 5.74 gal', () => {
    const { t, k } = box20();
    expect(rec(t, 'container.interior-finish', k, 'fastener.drywall-screw').withWaste).toBe(575);
    expect(rec(t, 'container.interior-finish', k, 'drywall.joint-tape').withWaste).toBe(213);
    expect(rec(t, 'container.interior-finish', k, 'drywall.joint-compound').withWaste).toBeCloseTo(5.7433, 3);
    for (const i of ['fastener.drywall-screw', 'drywall.joint-tape', 'drywall.joint-compound']) {
      const r = rec(t, 'container.interior-finish', k, i);
      expect(r.confidence).toBe('derived');
      expect(Object.values(r.inputs).some((v) => v.from.includes('contain3r default — verify'))).toBe(true);
    }
  });
  it('G05 floor: 149.32 sf; underlayment ×1.05 → 157 sf, flooring ×1.10 → 165 sf', () => {
    const { t, k } = box20();
    expect(rec(t, 'container.floor', k, 'flooring.underlayment').withWaste).toBe(157);
    expect(rec(t, 'container.floor', k, 'flooring.finish').withWaste).toBe(165);
    expect(rec(t, 'container.floor', k, 'flooring.finish').required).toBeCloseTo(149.318, 3);
  });
  it('G06 exterior skin: 2 × (6058 + 2438) × 2591 = 473.89 sf walls; 6058 × 2438 = 158.98 sf roof; coating is a gap', () => {
    const { t, k } = box20();
    expect(rec(t, 'container.exterior', k, 'container.skin-walls').required).toBeCloseTo(473.8948, 3);
    expect(rec(t, 'container.exterior', k, 'container.skin-roof').required).toBeCloseTo(158.9765, 3);
    const g = rec(t, 'container.exterior', k, 'coating.exterior');
    expect(g.required).toBeNull();
    expect(g.gap).toMatch(/corrugation/);
  });
  it('G07 container count: 1 × container.20std', () => {
    const { t, k } = box20();
    expect(rec(t, 'container.box', k, 'container.20std').required).toBe(1);
    expect(rec(t, 'container.box', k, 'container.20std').label).toBe("20' Standard");
  });
});

describe('golden: openings in a container wall', () => {
  function withOpening(type: 'window' | 'door') {
    const { s, lv, c } = box20();
    const o = makeHostedOpening(type, lv, c.id, 'N', 3029);
    s.execute(addEntities([o]));
    return { s, t: computeTakeoffV2(s.doc), k: `container:${c.id}`, o: `opening:${o.id}` };
  }
  it('G08 a 3 × 4 ft window (12 sf) reduces the container wall net area: 425.01 − 12 = 413.01 sf', () => {
    const { t, k } = withOpening('window');
    const r = rec(t, 'container.interior-finish', k, 'drywall.gypsum-board');
    expect(r.inputs.wallNet!.value).toBeCloseTo(413.0076, 3);
    expect(r.required).toBeCloseTo(413.0076 + 149.318, 3);
  });
  it('G09 window cut: 12 sf panel removed, 14 lf cut perimeter, 14 lf steel frame (preliminary engineering)', () => {
    const { t, o } = withOpening('window');
    expect(rec(t, 'opening.container-cut', o, 'container.panel-removed').required).toBeCloseTo(12, 9);
    expect(rec(t, 'opening.container-cut', o, 'steel.cut-perimeter').required).toBeCloseTo(14, 9);
    const f = rec(t, 'opening.container-cut', o, 'steel.opening-frame');
    expect(f.required).toBeCloseTo(14, 9);
    expect(f.confidence).toBe('preliminary-engineering');
    expect(f.engineering?.checklistItem).toMatch(/opening reinforcement/);
  });
  it('G10 window install: flashing 2 × (3 + 4) + 4 × 9/12 = 17 lf; sealant 14 lf; air seal 14 lf; casing 14 × 1.1 = 15.4 → 16 lf; fasteners are a gap', () => {
    const { t, o } = withOpening('window');
    expect(rec(t, 'opening.window.install', o, 'flashing.tape').withWaste).toBe(17);
    expect(rec(t, 'opening.window.install', o, 'sealant.exterior').withWaste).toBe(14);
    expect(rec(t, 'opening.window.install', o, 'sealant.interior-air-seal').withWaste).toBe(14);
    expect(rec(t, 'opening.window.install', o, 'trim.casing').withWaste).toBe(16);
    expect(rec(t, 'opening.window.install', o, 'fastener.window-install').gap).toMatch(/installation instructions/);
  });
  it('G11 exterior door 3 × 6.667 ft: flashing 3 + 13.333 + 1.5 = 17.83 → 18 lf; sill pan 3 lf; sealant 16.33 → 17 lf; casing 16.33 × 1.1 = 17.97 → 18 lf', () => {
    const { t, o } = withOpening('door');
    expect(rec(t, 'opening.door.install', o, 'flashing.tape').required).toBeCloseTo(17.8333, 3);
    expect(rec(t, 'opening.door.install', o, 'flashing.tape').withWaste).toBe(18);
    expect(rec(t, 'opening.door.install', o, 'flashing.sill-pan').required).toBeCloseTo(3, 9);
    expect(rec(t, 'opening.door.install', o, 'sealant.exterior').withWaste).toBe(17);
    expect(rec(t, 'opening.door.install', o, 'trim.casing').withWaste).toBe(18);
  });
});

describe('golden: interior walls', () => {
  /** A 40' HC (interior height 2698 mm = 8.8517 ft) with a 10 ft wall inside it. */
  function wallIn40hc(type: 'interior' | 'partition' = 'interior', opening?: 'door' | 'doubleDoor') {
    const { s, lv } = setup();
    const c = makeContainer('40hc', { levelId: lv, cx: 0, cy: 0 });
    const w = makeWall(type, lv, -1524, -1000, 1524, -1000);
    s.execute(addEntities([c, w]));
    if (opening) s.execute(addEntities([makeHostedOpening(opening, lv, w.id, 'N', 1524)]));
    return { s, lv, c, w, k: `wall:${w.id}` };
  }
  it('G12 10 ft wood wall: studs ⌈120/16⌉ + 1 = 9, ×1.1 = 9.9 → 10; plates 3 × 10 = 30 lf → 33 lf', () => {
    const { s, k } = wallIn40hc();
    const t = computeTakeoffV2(s.doc);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.stud-2x4').required).toBe(9);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.stud-2x4').withWaste).toBe(10);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.plate-2x4').withWaste).toBe(33);
  });
  it('G13 10 ft wood wall, height from the 40 ft HC interior: drywall 2 × 10 × 8.8517 = 177.03 sf → 195 sf', () => {
    const { s, k } = wallIn40hc();
    const t = computeTakeoffV2(s.doc);
    const r = rec(t, 'wall.interior.wood-2x4-16oc', k, 'drywall.gypsum-board');
    expect(r.inputs.H!.value).toBeCloseTo(8.8517, 4);
    expect(r.required).toBeCloseTo(177.0341, 3);
    expect(r.withWaste).toBe(195);
  });
  it('G14 the same wall with a 3 ft door: studs: 0, 16, 32, 96, 112 in and the end, 2 + 2 beside it, two short ones out of one more = 11 → 13; header 3 + 3/12 = 3.25 lf; drywall 2 × (88.517 − 20) = 137.03 → 151 sf', () => {
    const { s, k } = wallIn40hc('interior', 'door');
    const t = computeTakeoffV2(s.doc);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.stud-2x4').withWaste).toBe(13);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.header').required).toBeCloseTo(3.25, 9);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'drywall.gypsum-board').withWaste).toBe(151);
  });
  it('G15 interior door: casing on both faces 2 × (3 + 13.333) = 32.67 × 1.1 → 36 lf; no flashing, sill pan or exterior sealant', () => {
    const { s } = wallIn40hc('interior', 'door');
    const t = computeTakeoffV2(s.doc);
    const door = Object.values(s.doc.entities).find((e) => e.kind === 'opening')!;
    const o = `opening:${door.id}`;
    expect(rec(t, 'opening.door.install', o, 'trim.casing').withWaste).toBe(36);
    expect(has(t, 'opening.door.install', o, 'flashing.tape')).toBe(false);
    expect(has(t, 'opening.door.install', o, 'flashing.sill-pan')).toBe(false);
    expect(has(t, 'opening.container-cut', o, 'steel.opening-frame')).toBe(false);
  });
  it('G16 a 6 ft double door: full studs at 0, 16, 112 in and the end, 2 + 2 beside it, four short ones of 20 in out of one more: 9, ×1.1 = 9.9 → 10', () => {
    const { s, k } = wallIn40hc('interior', 'doubleDoor');
    const t = computeTakeoffV2(s.doc);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.stud-2x4').required).toBe(9);
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.stud-2x4').withWaste).toBe(10);
  });
  it('G17 10 ft steel partition at 24 in: studs ⌈120/24⌉ + 1 = 6 → 7; track 2 × 10 = 20 → 22 lf', () => {
    const { s, k } = wallIn40hc('partition');
    const t = computeTakeoffV2(s.doc);
    expect(rec(t, 'wall.partition.steel-stud-24oc', k, 'framing.stud-steel').withWaste).toBe(7);
    expect(rec(t, 'wall.partition.steel-stud-24oc', k, 'framing.track-steel').withWaste).toBe(22);
  });
  it('G18 a wall outside any container uses the 8 ft default height: drywall 2 × 10 × 8 = 160 → 176 sf', () => {
    const { s, lv } = setup();
    const w = makeWall('interior', lv, 50000, 0, 53048, 0);
    s.execute(addEntities([w]));
    const t = computeTakeoffV2(s.doc);
    const r = rec(t, 'wall.interior.wood-2x4-16oc', `wall:${w.id}`, 'drywall.gypsum-board');
    expect(r.required).toBeCloseTo(160, 9);
    expect(r.withWaste).toBe(176);
    expect(r.inputs.H!.from).toMatch(/defaultHeight_ft/);
  });
  it('G19 design overrides: studs at 24 in → 6 → 7; drywall waste 0.15 → 177.03 × 1.15 = 203.6 → 204 sf', () => {
    const { s, k } = wallIn40hc();
    const t = computeTakeoffV2(s.doc, 0, { overrides: { 'wall.interior.wood-2x4-16oc': { studSpacing_in: 24, waste_drywall: 0.15 } } });
    expect(rec(t, 'wall.interior.wood-2x4-16oc', k, 'framing.stud-2x4').withWaste).toBe(7);
    const d = rec(t, 'wall.interior.wood-2x4-16oc', k, 'drywall.gypsum-board');
    expect(d.withWaste).toBe(204);
    expect(d.waste?.source).toBe('design override (user)');
  });
});

describe('golden: combined and stacked containers', () => {
  function sideBySide() {
    const { s, lv } = setup();
    const a = makeContainer('20std', { levelId: lv, cx: 0, cy: 0 });
    const b = makeContainer('20std', { levelId: lv, cx: 0, cy: 2438 });
    s.execute(addEntities([a, b]));
    return { s, lv, a, b };
  }
  it('G20 wall removal on a 20 ft shared side: panels (19.350 + 19.350) × 7.851 = 303.84 sf; beam 19.875 + 1 = 20.875 lf; posts 2 × 7.851 = 15.70 lf (engineering)', () => {
    const { s, lv, a, b } = sideBySide();
    const j = { id: 'J1', levelId: lv, kind: 'join' as const, a: a.id, b: b.id, status: 'preliminary-engineering' as const };
    s.execute(addEntities([j]));
    const t = computeTakeoffV2(s.doc);
    expect(rec(t, 'join.wall-removal', 'join:J1', 'container.panel-removed').required).toBeCloseTo(303.8418, 3);
    const beam = rec(t, 'join.wall-removal', 'join:J1', 'steel.removal-beam');
    expect(beam.required).toBeCloseTo(20.8753, 3);
    expect(beam.confidence).toBe('preliminary-engineering');
    expect(rec(t, 'join.wall-removal', 'join:J1', 'steel.removal-post').required).toBeCloseTo(15.7021, 3);
  });
  it('G21 the removed wall comes off each container’s interior wall area: 425.01 − 5898 × 2393 (151.92) = 273.09 sf', () => {
    const { s, lv, a, b } = sideBySide();
    s.execute(addEntities([{ id: 'J1', levelId: lv, kind: 'join', a: a.id, b: b.id, status: 'preliminary-engineering' }]));
    const t = computeTakeoffV2(s.doc);
    for (const c of [a, b]) {
      const r = rec(t, 'container.interior-finish', `container:${c.id}`, 'drywall.gypsum-board');
      expect(r.inputs.wallNet!.from).toBe('wall area 425.01 − openings 0.00 − removed walls 151.92 sf');
      expect(r.inputs.wallNet!.value).toBeCloseTo(273.0867, 3);
    }
  });
  it('G22 side by side, the shared face is not exterior skin: (16,992 − 6058) × 2591 = 304.94 sf each', () => {
    const { s, a, b } = sideBySide();
    const t = computeTakeoffV2(s.doc);
    for (const c of [a, b]) expect(rec(t, 'container.exterior', `container:${c.id}`, 'container.skin-walls').required).toBeCloseTo(304.9415, 3);
  });
  it('G23 stacked 40 ft HC on a 40 ft HC: the lower roof is covered (no record); the upper roof is 12192 × 2438 = 319.95 sf', () => {
    const { s, lv } = setup();
    s.execute(addLevel('Upper'));
    const up = s.doc.levels[1]!.id;
    const lo = makeContainer('40hc', { levelId: lv, cx: 0, cy: 0 });
    const hi = makeContainer('40hc', { levelId: up, cx: 0, cy: 0 });
    s.execute(addEntities([lo, hi]));
    const t = computeTakeoffV2(s.doc);
    expect(has(t, 'container.exterior', `container:${lo.id}`, 'container.skin-roof')).toBe(false);
    expect(rec(t, 'container.exterior', `container:${hi.id}`, 'container.skin-roof').required).toBeCloseTo(319.9475, 3);
  });
  it('G24 a 20 ft on one end of a 40 ft std: exposed lower roof (12192 − 6058) × 2438 = 160.97 sf', () => {
    const { s, lv } = setup();
    s.execute(addLevel('Upper'));
    const up = s.doc.levels[1]!.id;
    const lo = makeContainer('40std', { levelId: lv, cx: 0, cy: 0 });
    const hi = makeContainer('20std', { levelId: up, cx: -6096 + 3029, cy: 0 });
    s.execute(addEntities([lo, hi]));
    const t = computeTakeoffV2(s.doc);
    expect(rec(t, 'container.exterior', `container:${lo.id}`, 'container.skin-roof').required).toBeCloseTo(160.971, 3);
  });
  it('G25 a wall removal whose containers were moved apart becomes a gap, not a quantity', () => {
    const { s, lv, a, b } = sideBySide();
    s.execute(addEntities([{ id: 'J1', levelId: lv, kind: 'join', a: a.id, b: b.id, status: 'preliminary-engineering' }]));
    s.execute(moveEntities([b.id], 0, 3000));
    const t = computeTakeoffV2(s.doc);
    const r = rec(t, 'join.wall-removal', 'join:J1', 'steel.removal-beam');
    expect(r.required).toBeNull();
    expect(r.gap).toMatch(/no longer share a wall/);
  });
});

describe('golden: outdoor items', () => {
  function one(type: 'deck' | 'patio' | 'roofFlat' | 'roofPitched') {
    const { s, lv } = setup();
    const e = makeOutdoor(type, { levelId: lv, cx: 0, cy: 0 });
    s.execute(addEntities([e]));
    return { t: computeTakeoffV2(s.doc), k: `outdoor:${e.id}` };
  }
  it('G26 12 × 16 ft deck = 192 sf: decking ×1.1 = 211.2 → 212 sf; screws 192 × 3.5 = 672; framing 192 sf (engineering)', () => {
    const { t, k } = one('deck');
    expect(rec(t, 'outdoor.deck', k, 'decking.boards').withWaste).toBe(212);
    expect(rec(t, 'outdoor.deck', k, 'fastener.deck-screw').withWaste).toBe(672);
    expect(rec(t, 'outdoor.deck', k, 'structure.deck-framing').confidence).toBe('preliminary-engineering');
  });
  it('G27 12 × 16 ft patio, 4 in: 192 × 4/12 / 27 = 2.370 cy, ×1.05 = 2.489 cy; vapour retarder 212 sf', () => {
    const { t, k } = one('patio');
    expect(rec(t, 'outdoor.patio', k, 'concrete.slab').required).toBeCloseTo(2.3704, 4);
    expect(rec(t, 'outdoor.patio', k, 'concrete.slab').withWaste).toBeCloseTo(2.4889, 4);
    expect(rec(t, 'outdoor.patio', k, 'concrete.vapor-retarder').withWaste).toBe(212);
  });
  it('G28 24 × 40 ft low-slope roof at ¼:12: 960 × √(1 + (0.25/12)²) = 960.21 sf; membrane → 1057 sf; edge 2 × 64 = 128 lf', () => {
    const { t, k } = one('roofFlat');
    expect(rec(t, 'outdoor.roof-flat', k, 'roofing.area').required).toBeCloseTo(960.2083, 3);
    expect(rec(t, 'outdoor.roof-flat', k, 'roofing.membrane').withWaste).toBe(1057);
    expect(rec(t, 'outdoor.roof-flat', k, 'roofing.edge-trim').withWaste).toBe(128);
  });
  it('G29 24 × 40 ft gable at 4:12: 960 × 1.05409 = 1011.93 sf; underlayment → 1114 sf; eaves 80 lf; rakes 2 × 24 × 1.05409 = 50.6 → 51 lf; ridge 40 lf', () => {
    const { t, k } = one('roofPitched');
    expect(rec(t, 'outdoor.roof-gable', k, 'roofing.area').required).toBeCloseTo(1011.9289, 3);
    expect(rec(t, 'outdoor.roof-gable', k, 'roofing.underlayment').withWaste).toBe(1114);
    expect(rec(t, 'outdoor.roof-gable', k, 'roofing.eave-trim').withWaste).toBe(80);
    expect(rec(t, 'outdoor.roof-gable', k, 'roofing.rake-trim').withWaste).toBe(51);
    expect(rec(t, 'outdoor.roof-gable', k, 'roofing.ridge-cap').withWaste).toBe(40);
  });
});

describe('golden: bathroom', () => {
  it('G30 a 20 ft container tagged bathroom: floor tile 149.32 → 165 sf; wall tile P = 54.134 ft × 4 ft = 216.54 → 239 sf; backer 365.85 → 403 sf; fixtures 1 each', () => {
    const { s, lv, c } = box20();
    s.execute(setSpaceTag(c.id, { use: 'bathroom', name: 'Bath 1' }));
    const fx = [makeFurniture('toilet', { levelId: lv, cx: -2000, cy: 0 }), makeFurniture('shower', { levelId: lv, cx: 2000, cy: 0 }), makeFurniture('vanity', { levelId: lv, cx: 0, cy: -800 })];
    s.execute(addEntities(fx));
    const t = computeTakeoffV2(s.doc);
    const k = `room:${c.id}`;
    expect(rec(t, 'room.bathroom', k, 'tile.floor').withWaste).toBe(165);
    const wt = rec(t, 'room.bathroom', k, 'tile.wall');
    expect(wt.inputs.P!.value).toBeCloseTo(54.1339, 3);
    expect(wt.required).toBeCloseTo(216.5354, 3);
    expect(wt.withWaste).toBe(239);
    expect(rec(t, 'room.bathroom', k, 'tile.backer-board').withWaste).toBe(403);
    expect(rec(t, 'room.bathroom', k, 'waterproofing.membrane').withWaste).toBe(403);
    // fixtures are taken off from the fixtures themselves (in any room)
    expect(rec(t, 'furniture.toilet', `furniture:${fx[0]!.id}`, 'fixture.toilet').required).toBe(1);
    expect(rec(t, 'furniture.shower', `furniture:${fx[1]!.id}`, 'fixture.shower').required).toBe(1);
    expect(rec(t, 'furniture.vanity', `furniture:${fx[2]!.id}`, 'fixture.vanity').required).toBe(1);
    expect(t.records.some((r) => r.itemKey === 'fixture.bathtub')).toBe(false);
  });
});

describe('golden: product substitution recalculates (S9 test 5)', () => {
  const ref = (id: string, wIn: number, hIn: number): ProductRef => ({
    productId: id,
    category: 'window',
    manufacturer: 'Example Windows (synthetic)',
    model: id,
    name: `Window ${id}`,
    level: 'user',
    source: 'synthetic test product',
    roughOpening: { widthMm: wIn * 25.4, heightMm: hIn * 25.4, source: 'synthetic data sheet' },
    synthetic: true,
  });
  it('G31 rough opening 37.5 × 49.5 in: flashing 2 × (3.125 + 4.125) + 3 = 17.5 → 18 lf; panel 12.89 sf. Replaced by 36.5 × 48.5 in: sealant 14.17 → 15 lf; panel 12.29 sf', () => {
    const { s, lv, c } = box20();
    const o = makeHostedOpening('window', lv, c.id, 'N', 3029);
    s.execute(addEntities([o]));
    s.execute(selectProduct(o.id, ref('W-A', 37.5, 49.5), { id: 'SEL1' }));
    let t = computeTakeoffV2(s.doc);
    const k = `opening:${o.id}`;
    expect(rec(t, 'opening.window.install', k, 'flashing.tape').required).toBeCloseTo(17.5, 9);
    expect(rec(t, 'opening.window.install', k, 'flashing.tape').withWaste).toBe(18);
    expect(rec(t, 'opening.container-cut', k, 'container.panel-removed').required).toBeCloseTo(12.890625, 9);
    expect(rec(t, 'opening.window.install', k, 'sealant.exterior').inputs.w!.from).toMatch(/rough opening of Example Windows/);
    s.execute(replaceProduct('SEL1', ref('W-B', 36.5, 48.5)));
    t = computeTakeoffV2(s.doc);
    expect(rec(t, 'opening.window.install', k, 'sealant.exterior').required).toBeCloseTo(14.1667, 4);
    expect(rec(t, 'opening.window.install', k, 'sealant.exterior').withWaste).toBe(15);
    expect(rec(t, 'opening.container-cut', k, 'container.panel-removed').required).toBeCloseTo(12.2934, 4);
    // the unit line carries the type, the size and the chosen product (MATERIAL-ESTIMATING.md §13)
    expect(rec(t, 'opening.unit', k, 'opening.window.36x48.p-w-b').label).toBe('Window, 36 × 48 in: Example Windows (synthetic) W-B');
  });
});

describe('golden: item totals round once', () => {
  it('G32 two 20 ft containers: screws per record 575 + 575 = 1150, but the item total is ⌈2 × 574.33⌉ = 1149', () => {
    const { s, lv } = setup();
    s.execute(addEntities([makeContainer('20std', { levelId: lv, cx: 0, cy: 0 }), makeContainer('20std', { levelId: lv, cx: 20000, cy: 0 })]));
    const t = computeTakeoffV2(s.doc);
    const it = t.items.find((x) => x.itemKey === 'fastener.drywall-screw')!;
    expect(it.records).toBe(2);
    expect(it.withWaste).toBe(1149);
    expect(t.items.find((x) => x.itemKey === 'container.20std')!.required).toBe(2);
  });
});
