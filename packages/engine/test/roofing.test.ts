/**
 * Roofing and drainage, foundations and floor connections (construction estimating directive
 * 2026-12-18 §10, §11, §19; milestone 8). Roll sizes, laps, coverage, pier sizes, plate weights and
 * every other product or engineering figure below are SYNTHETIC TEST INPUTS chosen for round
 * numbers, not published or suggested values: Contain3r ships none. Expected values are worked by
 * hand in the comments. 40′ high cube: 12,192 × 2,438 × 2,896 mm; 1 ft = 304.8 mm.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, starterFoundation, starterRoofing, validateDesign, validationCourtyardSix, type Design, type FoundationDesign, type RoofingDesign, foundationBasis, upliftBasis } from '@contain3r/model/v4';
import { categoriesFor } from '@contain3r/catalog';
import { computeTakeoffV2, drainageArrows, foundationSurvey, foundationWarnings, roofingSurvey, roofingWarnings, type QuantityRecord } from '../src/index.js';
import { validateAssembly } from '../src/takeoff2/engine.js';
import { compileBridge, compileFoundation, compileSubfloor } from '../src/foundation.js';
import { compileDrains, compileGutters, compileRoof } from '../src/roofing.js';

const FT = 304.8;
const NOW = new Date('2026-12-21T12:00:00Z');
const Lf = 12192 / FT; // 40
const Wf = 2438 / FT; // 7.99869…
const Hf = 2896 / FT;

function design(id: string): Design {
  const d = emptyDesign(id, NOW);
  d.levels = [{ id: 'ground', name: 'Ground' }];
  return d;
}
const recs = (d: Design) => computeTakeoffV2(d).records;
const of = (rs: QuantityRecord[], key: string) => rs.filter((r) => r.itemKey === key);
const sum = (rs: QuantityRecord[], key: string) => of(rs, key).reduce((t, r) => t + (r.required ?? 0), 0);

/** synthetic TPO roof: 10 × 100 ft rolls, 6 in laps, 20 fasteners per square, 10 ft edge pieces */
function tpo(more: Partial<RoofingDesign> = {}): RoofingDesign {
  const rf = starterRoofing();
  rf.pitchIn12 = 0.25;
  rf.membrane = { rollWidthFt: 10, rollLengthFt: 100, sideLapIn: 6, endLapIn: 6, attachment: 'mechanical', fastenersPerSquare: 20, wallFlashingIn: 12 };
  rf.edge = { pieceFt: 10, lapIn: 0, fastenerSpacingIn: 12 };
  rf.gutters = { enabled: true, pieceFt: 10, hangerSpacingIn: 24, maxRunPerDownspoutFt: 30 };
  return { ...rf, ...more };
}
function one(rf?: RoofingDesign): Design {
  const d = design('one');
  d.entities.c = { id: 'c', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  if (rf) d.roofing = rf;
  return d;
}

describe('one 40′ high cube, flat TPO roof at ¼ in 12', () => {
  const S = Math.sqrt(1 + (0.25 / 12) ** 2);
  const plan = Lf * Wf;
  const rs = recs(one(tpo()));

  it('roof area = plan × slope factor; membrane rolls from the roll less its laps', () => {
    expect(sum(rs, 'roof.area-tpo')).toBeCloseTo(plan * S, 6);
    expect(sum(rs, 'roof.membrane-tpo')).toBeCloseTo(plan * S, 6);
    // each roll: (10 − 0.5) × (100 − 0.5) = 945.25 sf
    expect(sum(rs, 'roof.membrane-roll-tpo')).toBeCloseTo((plan * S) / 945.25, 6);
    expect(sum(rs, 'roof.membrane-fastener')).toBeCloseTo((plan * S) / 100 * 20, 6);
  });

  it('drains to one long side: eave 40 ft with a gutter, high edge 40 ft, rakes 2 × 8 ft along the slope', () => {
    expect(sum(rs, 'roof.edge-metal')).toBeCloseTo(Lf + 2 * Wf * S + Lf, 6);
    expect(sum(rs, 'roof.gutter')).toBeCloseTo(Lf, 9);
    // 40 ft ÷ 30 ft per downspout → 2 downspouts, each the container height
    expect(sum(rs, 'roof.downspout')).toBe(2);
    expect(sum(rs, 'roof.downspout-length')).toBeCloseTo(2 * Hf, 6);
    expect(sum(rs, 'roof.gutter-hanger')).toBeCloseTo((Lf * 12) / 24 + 1, 9);
  });

  it('with the roofing design, the container assembly’s drainage gap and roof coating step aside', () => {
    expect(of(rs, 'roofing.container-drainage')).toHaveLength(0);
    expect(of(rs, 'coating.roof')).toHaveLength(0);
    const before = recs(one());
    expect(of(before, 'roofing.container-drainage')).toHaveLength(1);
  });

  it('uplift not engineered: a preliminary-engineering line and a warning', () => {
    expect(of(rs, 'roof.uplift-design')[0]?.confidence).toBe('preliminary-engineering');
    expect(roofingWarnings(one(tpo())).map((w) => w.code)).toContain('uplift');
    const d = one(tpo());
    d.roofing!.uplift = { documented: true, fingerprint: upliftBasis(d) };
    expect(roofingWarnings(d).map((w) => w.code)).not.toContain('uplift');
  });
});

describe('overhang: 12 in past every open edge', () => {
  it('area = (L + 2 ft)(W + 2 ft) flat; eave trim 40 + 2 ft', () => {
    const rs = recs(one(tpo({ pitchIn12: 0, overhangIn: 12 })));
    expect(sum(rs, 'roof.area-tpo')).toBeCloseTo((Lf + 2) * (Wf + 2), 6);
    expect(sum(rs, 'roof.gutter')).toBeCloseTo(Lf + 2, 9);
    expect(sum(rs, 'roof.edge-metal')).toBeCloseTo(2 * (Lf + 2) + 2 * (Wf + 2), 6);
  });
});

describe('missing data are gaps, never zero', () => {
  it('a shed roof with no pitch, no roll size: gaps that say where to enter them', () => {
    const rf = starterRoofing();
    rf.config = 'shed';
    const rs = recs(one(rf));
    const area = of(rs, 'roof.area-tpo')[0]!;
    expect(area.required).toBeNull();
    expect(area.gap).toMatch(/Roof pitch.*Quantities → Roofing and drainage/);
    expect(of(rs, 'roof.membrane-roll-tpo')[0]!.required).toBeNull();
  });
  it('a flat roof with no pitch is measured flat and warned about (ponding)', () => {
    const rf = starterRoofing();
    const d = one(rf);
    expect(sum(recs(d), 'roof.area-tpo')).toBeCloseTo(Lf * Wf, 6);
    expect(roofingWarnings(d).map((w) => w.code)).toContain('ponding');
  });
});

describe('standing seam, gable', () => {
  it('panels from the coverage width; ridge along the container; two eaves with gutters', () => {
    const rf = tpo({ system: 'standing-seam', config: 'gable', pitchIn12: 3, panel: { coverageWidthIn: 16, clipSpacingIn: 24, fastenersPerClip: 2 } });
    const rs = recs(one(rf));
    const S = Math.sqrt(1 + (3 / 12) ** 2);
    const area = Lf * Wf * S;
    expect(sum(rs, 'roof.panel')).toBeCloseTo(area / (16 / 12), 6);
    // 40 ft × 12 / 16 = 30 panels per eave, two eaves
    expect(sum(rs, 'roof.panel-count')).toBe(60);
    expect(sum(rs, 'roof.ridge-cap')).toBeCloseTo(Lf, 9);
    expect(sum(rs, 'roof.gutter')).toBeCloseTo(2 * Lf, 9);
  });
});

describe('validation project: six 40′ high cubes round a courtyard', () => {
  const d = validationCourtyardSix();
  d.roofing = tpo();
  const s = roofingSurvey(d)!;
  it('by default every roof drains away from the courtyard: no drainage into it', () => {
    expect(s.plans.every((p) => p.part.edges.filter((e) => p.eaveSides.includes(e.side)).every((e) => e.against !== 'courtyard'))).toBe(true);
    expect(roofingWarnings(d).map((w) => w.code)).not.toContain('courtyard-drainage');
    expect(drainageArrows(d).some((a) => a.bad)).toBe(false);
  });
  it('gutters: four 40 ft eaves (the outer long sides), two downspouts each at 30 ft per downspout', () => {
    const rs = recs(d);
    expect(sum(rs, 'roof.gutter')).toBeCloseTo(4 * Lf, 9);
    expect(sum(rs, 'roof.downspout')).toBe(8);
  });
  it('the courtyard is not roof: roof plan = 1,920 sf nominal (6 × 40 × 8)', () => {
    expect(s.planSf).toBeCloseTo((6 * 12192 * 2438) / 92903.04, 6);
  });
  it('a roof turned to drain into the courtyard is flagged, and its arrow drawn as a warning', () => {
    const front = s.plans.find((p) => p.part.edges.some((e) => e.against === 'courtyard' && p.eaveSides.includes(e.side)) === false && p.part.edges.some((e) => e.against === 'courtyard'))!;
    const yardSide = front.part.edges.find((e) => e.against === 'courtyard')!.side;
    const d2 = structuredClone(d);
    d2.roofing!.roofs[front.part.containerId] = { low: yardSide as never };
    const w = roofingWarnings(d2);
    expect(w.map((x) => x.code)).toContain('courtyard-drainage');
    expect(drainageArrows(d2).filter((a) => a.bad)).toHaveLength(1);
  });
  it('covered courtyard: a roof of its own with framing to engineer and flashing round it; drains required', () => {
    const d2 = structuredClone(d);
    d2.roofing!.courtyards = { covered: true, conditioned: true };
    const s2 = roofingSurvey(d2)!;
    const yard = s2.courtyards[0]!;
    const rs = recs(d2);
    const cy = rs.filter((r) => r.subject.id === yard.id);
    expect(cy.find((r) => r.itemKey === 'structure.roof-framing')?.required).toBeCloseTo(yard.areaMm2 / 92903.04, 6);
    expect(cy.find((r) => r.itemKey === 'roof.wall-flashing')?.required).toBeCloseTo(yard.perimeterMm / FT, 6);
    expect(s2.conditionedYardSf).toBeCloseTo(yard.areaMm2 / 92903.04, 6);
    expect(roofingWarnings(d2).some((w) => w.code === 'courtyard-roof' && w.severity === 'warning')).toBe(true);
  });
});

describe('valleys, walls and overflow', () => {
  it('two side by side sloping down to their shared seam: a valley, and no overflow route', () => {
    const d = design('two');
    d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
    d.roofing = tpo({ roofs: { a: { low: 'maxY' }, b: { low: 'minY' } } });
    const codes = roofingWarnings(d).map((w) => w.code);
    expect(codes.filter((c) => c === 'valley')).toHaveLength(1);
    expect(codes).toContain('overflow');
  });
  it('membrane turned up a wall only where a roof meets one: a 20′ on top of a 40′ at one end', () => {
    const d = design('stack');
    d.levels = [{ id: 'ground', name: 'Ground' }, { id: 'up', name: 'Upper' }];
    d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.u = { id: 'u', kind: 'container', levelId: 'up', spec: '20std', cx: -(12192 - 6058) / 2, cy: 0, rot: 0 };
    d.roofing = tpo();
    const rs = recs(d);
    const lower = rs.filter((r) => r.subject.id === 'a');
    const upper = rs.filter((r) => r.subject.id === 'u');
    // lower roof: wall edge 2,438 mm, 12 in turned up → 7.99869… sf of wall flashing
    const field = of(lower, 'roof.membrane-tpo').find((r) => /field/.test(r.label))!.required!;
    expect(of(lower, 'roof.membrane-tpo').find((r) => /walls/.test(r.label))!.required).toBeCloseTo(Wf, 6);
    expect(sum(lower, 'roof.membrane-tpo')).toBeCloseTo(field + Wf, 6);
    expect(of(lower, 'roof.membrane-roll-tpo')).toHaveLength(1);
    expect(sum(lower, 'roof.membrane-roll-tpo')).toBeCloseTo((field + Wf) / 945.25, 6);
    // upper roof meets no wall: field only, one roll line
    expect(of(upper, 'roof.membrane-tpo')).toHaveLength(1);
    expect(sum(upper, 'roof.membrane-roll-tpo')).toBeCloseTo(sum(upper, 'roof.membrane-tpo') / 945.25, 6);
  });
  it('installation labor: a gap until the production rate is entered; then area ÷ rate, × crew', () => {
    const area = sum(recs(one(tpo())), 'roof.area-tpo');
    expect(of(recs(one(tpo())), 'crew.roofing')[0]!.gap).toMatch(/Missing specification/);
    // synthetic: 200 sf per crew-hour, crew of 3
    const rs = recs(one(tpo({ labor: { sfPerCrewHour: 200, crewSize: 3 } })));
    expect(sum(rs, 'crew.roofing')).toBeCloseTo(area / 200, 6);
    expect(sum(rs, 'labor.roofing')).toBeCloseTo((area / 200) * 3, 6);
    const v = validateDesign(JSON.parse(JSON.stringify(one(tpo({ labor: { sfPerCrewHour: 200, crewSize: 3 } })))));
    expect(v.ok && v.design.roofing?.labor).toEqual({ sfPerCrewHour: 200, crewSize: 3 });
  });
  it('drains without overflow are flagged', () => {
    expect(roofingWarnings(one(tpo({ drainage: { drains: 2, overflow: 'none' } }))).map((w) => w.code)).toContain('overflow');
    expect(sum(recs(one(tpo({ drainage: { drains: 2, overflow: 'scuppers', overflowCount: 2 } }))), 'roof.overflow-scupper')).toBe(2);
  });
});

/* ------------------------------------------------------------------ foundation */

/** synthetic piers: 24 in round, 48 in deep, 4 bars of 5 ft; plates 12 × 12 at 20.4 lb/sf, 4 bolts */
function piers(more: Partial<FoundationDesign> = {}): FoundationDesign {
  const f = starterFoundation();
  f.pier = { shape: 'round', sizeIn: 24, depthIn: 48, formTube: true, barsPerPier: 4, barLengthFt: 5 };
  f.anchor = { platesPerSupport: 1, plateWidthIn: 12, plateLengthIn: 12, plateLbSf: 20.4, boltsPerPlate: 4, connection: 'weld' };
  return { ...f, ...more };
}

describe('foundation on the courtyard of six', () => {
  it('24 corner supports; 16 when castings that meet share a support', () => {
    const d = validationCourtyardSix();
    d.foundation = piers();
    expect(foundationSurvey(d)!.supports).toBe(24);
    d.foundation = piers({ shareCorners: true });
    // left pair 6, right pair 6, front 2 new, rear 2 new
    expect(foundationSurvey(structuredClone(d))!.corners).toBe(16);
  });
  it('pier concrete π r² × depth per support; form tubes; rebar; plates and bolts; the four-corner anchor line steps aside', () => {
    const d = validationCourtyardSix();
    d.foundation = piers({ intermediatePerSide: 1 });
    const rs = recs(d);
    const n = 24 + 6 * 2; // corners + one each side
    expect(sum(rs, 'foundation.support-point')).toBe(n);
    expect(sum(rs, 'foundation.pier-concrete')).toBeCloseTo((n * Math.PI * 144 * 48) / 46656, 6);
    expect(sum(rs, 'foundation.pier-form')).toBe(n);
    expect(sum(rs, 'foundation.pier-rebar')).toBe(n * 4 * 5);
    expect(sum(rs, 'foundation.anchor-plate-steel')).toBeCloseTo(n * 20.4, 9);
    expect(sum(rs, 'foundation.anchor-bolt')).toBe(n * 4);
    expect(of(rs, 'structure.container-anchor')).toHaveLength(0);
    expect(of(rs, 'foundation.pier-concrete')[0]!.confidence).toBe('preliminary-engineering');
  });
  it('slab: footprint × thickness; thickened edge along the outline; mesh sheets', () => {
    const d = validationCourtyardSix();
    d.foundation = { ...piers(), system: 'slab', slab: { thicknessIn: 4, vaporRetarder: true, vaporRollSf: 1000, reinforcement: 'mesh', meshSheetSf: 100, edgeWidthIn: 12, edgeDepthIn: 16 } };
    const rs = recs(d);
    const foot = (6 * 12192 * 2438) / 92903.04;
    const outline = (68272 + 39016) / FT; // outer + courtyard perimeter (envelope test)
    expect(sum(rs, 'foundation.slab-concrete')).toBeCloseTo((foot * 4) / 324, 6);
    expect(sum(rs, 'foundation.slab-edge-concrete')).toBeCloseTo((outline * 12 * 12) / 144 / 27, 6);
    expect(sum(rs, 'foundation.slab-mesh')).toBeCloseTo(foot / 100, 6);
    expect(sum(rs, 'foundation.vapor-retarder')).toBeCloseTo(foot / 1000, 6);
  });
  it('a wall removal with only corner supports is flagged; engineered foundation lines are engineer-specified', () => {
    const d = design('pair');
    d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
    d.entities.j = { id: 'j', kind: 'join', levelId: 'ground', a: 'a', b: 'b', status: 'preliminary-engineering' };
    d.foundation = piers({ bridges: { enabled: true, material: 'steel-plate', widthIn: 6, plateLbSf: 10.2 } });
    const w = foundationWarnings(d);
    expect(w.filter((x) => x.code === 'corner-supports')).toHaveLength(2);
    // floor bridge along the removed 40 ft: 40 × 0.5 ft × 10.2 lb/sf = 204 lb
    const rs = recs(d);
    expect(sum(rs, 'floor.bridge-steel-plate')).toBeCloseTo(40, 9);
    expect(sum(rs, 'floor.bridge-plate-steel')).toBeCloseTo(204, 9);
    d.foundation = piers({ intermediatePerSide: 1, engineered: { documented: true } });
    d.foundation!.engineered!.fingerprint = foundationBasis(d);
    expect(foundationWarnings(structuredClone(d)).filter((x) => x.code === 'corner-supports')).toHaveLength(0);
    expect(of(recs(structuredClone(d)), 'foundation.pier-concrete')[0]!.confidence).toBe('engineer-specified');
  });
  it('factory floor: encapsulated per coverage and coats; replaced by sheets', () => {
    const d = one();
    d.foundation = piers({ floor: { treatment: 'encapsulate', encapsulantSfGal: 200, encapsulantCoats: 2 } });
    const rs = recs(d);
    const floor = of(rs, 'subfloor.encapsulate')[0]!.required!;
    expect(sum(rs, 'subfloor.encapsulant')).toBeCloseTo((floor * 2) / 200, 9);
    d.foundation = piers({ floor: { treatment: 'replace', sheetWidthIn: 48, sheetLengthIn: 96, fastenersPerSheet: 30 } });
    const r2 = recs(structuredClone(d));
    expect(sum(r2, 'subfloor.sheet')).toBeCloseTo(floor / 32, 9);
    expect(sum(r2, 'subfloor.fastener')).toBeCloseTo((floor / 32) * 30, 9);
  });
});

describe('compiled assemblies are valid, matched and survive a file round trip', () => {
  const rf = tpo({ insulation: { enabled: true, thicknessIn: 2, boardWidthIn: 48, boardLengthIn: 96, fastenersPerBoard: 8 }, coverBoard: { enabled: true }, underlayment: { enabled: true }, drainage: { drains: 1, overflow: 'secondary-drains', overflowCount: 1 } });
  const assemblies = [
    ...(['flat', 'shed', 'gable', 'custom'] as const).map((c) => compileRoof(rf, one(), c, 1)),
    ...(['container-upgrade', 'standing-seam', 'over-roof', 'epdm'] as const).map((sys) => compileRoof({ ...rf, system: sys }, one(), 'flat', 1)),
    compileRoof(rf, one(), 'flat', 0, true),
    compileGutters(rf),
    compileDrains(rf),
    ...(['piers', 'continuous-footing', 'slab', 'grade-beams', 'piles'] as const).map((sys) =>
      compileFoundation({ ...piers(), system: sys, footing: { runs: 'outline', bars: 2 }, gradeBeam: { runs: 'under-walls', bars: 2 }, slab: { vaporRetarder: true, reinforcement: 'rebar', edgeWidthIn: 12, edgeDepthIn: 12, baseDepthIn: 4 }, moisture: { groundCover: true }, pest: { treatment: 'soil' } }),
    ),
    ...(['retain', 'encapsulate', 'replace'] as const).map((t) => compileSubfloor({ ...piers(), floor: { treatment: t, leveling: { enabled: true } } }, t)),
    compileBridge(piers()),
  ];
  it('no validation errors', () => {
    for (const a of assemblies) expect([a.id, validateAssembly(a)]).toEqual([a.id, []]);
  });
  it('every item has a product category or says why not', () => {
    const keys = new Set(assemblies.flatMap((a) => a.lines.map((l) => l.item)));
    const unknown = [...keys].filter((k) => 'none' in categoriesFor(k) && /No product category/.test((categoriesFor(k) as { none: string }).none));
    expect(unknown).toEqual([]);
  });
  it('a design with both survives validateDesign', () => {
    const d = validationCourtyardSix();
    d.roofing = rf;
    d.foundation = piers();
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.design.roofing).toEqual(rf);
    expect(r.ok && r.design.foundation).toEqual(piers());
  });
});
