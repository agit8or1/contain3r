/**
 * Insulation design system (construction estimating directive §8, §9, §19; milestone 5), run
 * through the takeoff: the compiled assembly is each container's interior, its lines read the
 * surface facts of packages/geometry/src/surfaces.ts. Expected values are worked by hand from the
 * published interior of a 40′ high cube (CONTAINER_SPECS, typical, unverified) in the comments.
 * Offers are SYNTHETIC.
 */
import { describe, expect, it } from 'vitest';
import { calculatePurchase, offerSchema, type Offer } from '@contain3r/catalog';
import { CONTAINER_SPECS, emptyDesign, presetDesign, presetLayers, validationCourtyardSix, type Design, type InsulationDesign, type InsulationLayer } from '@contain3r/model/v4';
import {
  INSULATION_ASSEMBLY,
  TakeoffV2Engine,
  compileInsulation,
  computeTakeoffV2,
  effectiveParams,
  evaluateFormula,
  insulationSurvey,
  insulationWarnings,
  parseFormula,
  systemPerformance,
  validateAssembly,
  type QuantityRecord,
} from '../src/index.js';

const SF = 92903.04;
const I = CONTAINER_SPECS['40hc'].interior;
const NOW = new Date('2026-12-19T12:00:00Z');
const ver = { level: 'user', source: { kind: 'user', ref: 'synthetic test offer' } } as const;
const offer = (sellUnit: Offer['sellUnit']): Offer => offerSchema.parse({ id: 'o1', productId: 'p1', supplierId: 's1', supplierSku: 'SYN-1', sellUnit, synthetic: true });

const withInsulation = (d: Design, ins: InsulationDesign): Design => ({ ...d, insulation: ins });
const recs = (d: Design) => computeTakeoffV2(d).records;
const of = (rs: QuantityRecord[], subject: string, item: string) => rs.find((r) => r.subject.id === subject && r.itemKey === item);

/** a one-system design: the given layers on every exposed wall, roof as given */
function oneSystem(layers: InsulationLayer[], more: Partial<InsulationDesign> = {}): InsulationDesign {
  return { systems: { s: { id: 's', name: 'Test system', layers } }, surfaces: { 'exterior-wall': 's', 'courtyard-wall': 's', roof: 's' }, ...more };
}

/** a compiled line evaluated with its default parameters and the given facts */
function evalLine(ins: InsulationDesign, item: string, facts: Record<string, number>) {
  const a = compileInsulation(ins, (s) => (ins.surfaces[s] ? ins.systems[ins.surfaces[s]!]! : null));
  const l = a.lines.find((x) => x.item === item)!;
  const zero = Object.fromEntries(['extOut', 'extIn', 'extLen', 'yardOut', 'yardIn', 'yardLen', 'sharedIn', 'unconIn', 'roofOut', 'roofIn', 'ceilShIn', 'floorOut', 'floorIn', 'floorShIn', 'H', 'perimeterNet', 'doorWidth'].map((k) => [k, 0]));
  const params = Object.fromEntries(Object.entries(effectiveParams(a)).map(([k, p]) => [k, p.value as number]));
  return { required: evaluateFormula(parseFormula(l.formula!), { ...zero, ...params, ...facts }), waste: l.waste ? params[l.waste]! : 0, line: l };
}

describe('§19 formulas through the compiled insulation assembly', () => {
  it('1,000 sf × 2.5 in closed-cell spray foam: 2,500 bf, 2,750 with 10 % waste, six 500 bf kits', () => {
    const ins = oneSystem([{ id: 'a', kind: 'container-steel', enabled: true }, { id: 'b', kind: 'spray-foam-closed', enabled: true, thicknessMm: 63.5 }]);
    const { required, waste } = evalLine(ins, 'insulation.spray-foam', { extIn: 1000 });
    expect(required).toBe(2500);
    expect(waste).toBe(0.1);
    const p = calculatePurchase({
      required: { value: required, unit: 'bf' },
      waste: { factor: waste, source: { kind: 'user', ref: 'assembly default' } },
      offer: offer({ unit: 'kit', coverage: { value: 500, unit: 'bf' }, verification: ver }),
      price: null,
      now: NOW,
    });
    expect(p.withWaste.value).toBeCloseTo(2750, 6);
    expect(p.packs).toBe(6);
  });

  it('corrugation fill adds to the foam against the steel: 1,000 sf × (2.5 + 0.5) in = 3,000 bf', () => {
    const ins = oneSystem([{ id: 'a', kind: 'container-steel', enabled: true }, { id: 'b', kind: 'spray-foam-closed', enabled: true, thicknessMm: 63.5 }], { corrugationFillIn: 0.5 });
    expect(evalLine(ins, 'insulation.spray-foam', { extIn: 1000 }).required).toBe(3000);
  });

  it('1,000 sf of board on 4 × 8 sheets with 10 % waste: 35 sheets; two layers: 69', () => {
    const board = (id: string): InsulationLayer => ({ id, kind: 'rigid-board', enabled: true, board: 'polyiso', thicknessMm: 51 });
    for (const [layers, sheets] of [
      [[board('b1')], 35], // ⌈1,000 × 1.1 ÷ 32⌉ = ⌈34.375⌉
      [[board('b1'), board('b2')], 69], // ⌈2,000 × 1.1 ÷ 32⌉ = ⌈68.75⌉
    ] as const) {
      const ins = oneSystem([...layers, { id: 'st', kind: 'container-steel', enabled: true }]);
      const { required, waste } = evalLine(ins, 'insulation.board.polyiso.51mm', { extOut: 1000 });
      expect(required).toBe(1000 * layers.length);
      const p = calculatePurchase({
        required: { value: required, unit: 'sf' },
        waste: { factor: waste, source: { kind: 'user', ref: 'assembly default' } },
        offer: offer({ unit: 'sheet', coverage: { value: 32, unit: 'sf' }, verification: ver }),
        price: null,
        now: NOW,
      });
      expect(p.packs).toBe(sheets);
    }
  });

  it('every compiled preset is a valid assembly (facts and parameters it reads exist)', () => {
    for (const main of ['A', 'B'] as const) {
      const ins = presetDesign(main);
      const a = compileInsulation(ins, (s) => (ins.surfaces[s] ? ins.systems[ins.surfaces[s]!]! : null));
      expect(validateAssembly(a)).toEqual([]);
    }
  });
});

describe('a lone 40′ high cube with preset B', () => {
  const d = withInsulation(emptyDesign('lone', NOW), presetDesign('B'));
  d.entities.c = { id: 'c', kind: 'container', levelId: d.levels[0]!.id, spec: '40hc', cx: 0, cy: 0, rot: 0 } as Design['entities'][string];
  const rs = recs(d);

  it('the insulation design is the interior: spray foam over walls and roof (inside faces); no floor', () => {
    const foam = of(rs, 'c', 'insulation.spray-foam')!;
    expect(foam.assembly.id).toBe(INSULATION_ASSEMBLY);
    // (2 (L + W) H + L W) × 2.008 in (51 mm)
    const area = (2 * (I.lengthMm + I.widthMm) * I.heightMm + I.lengthMm * I.widthMm) / SF;
    expect(foam.required).toBeCloseTo(area * 2.008, 6);
    expect(rs.some((r) => r.subject.id === 'c' && r.itemKey === 'container.interior-finish')).toBe(false);
  });

  it('the gypsum thermal barrier is taken off as drywall, with screws, tape and compound', () => {
    expect(of(rs, 'c', 'drywall.gypsum-board')!.required).toBeCloseTo((2 * (I.lengthMm + I.widthMm) * I.heightMm + I.lengthMm * I.widthMm) / SF, 6);
    for (const k of ['fastener.drywall-screw', 'drywall.joint-tape', 'drywall.joint-compound']) expect(of(rs, 'c', k)?.required).toBeGreaterThan(0);
  });

  it('finished interior: 51 + 38 + 13 = 102 mm on each wall and the ceiling', () => {
    const s = insulationSurvey(d);
    const f = s.containers[0]!.finished;
    expect(f.finished.W).toBe(I.widthMm - 204);
    expect(f.finished.L).toBe(I.lengthMm - 204);
    expect(f.finished.H).toBe(I.heightMm - 102);
    expect(s.originalMm2 - s.finishedMm2).toBe(I.lengthMm * I.widthMm - (I.lengthMm - 204) * (I.widthMm - 204));
  });

  it('preset A keeps more floor area: only the 38 + 13 mm cavity and drywall are inside the steel', () => {
    const a = insulationSurvey(withInsulation(d, presetDesign('A'))).containers[0]!.finished;
    expect(a.finished.W).toBe(I.widthMm - 102);
    expect(a.finishedMm2).toBeGreaterThan(insulationSurvey(d).containers[0]!.finished.finishedMm2);
  });

  it('without an insulation design the old default interior stays', () => {
    const plain = { ...d };
    delete plain.insulation;
    expect(recs(plain).find((r) => r.subject.id === 'c' && r.slot === 'container.interior')!.assembly.id).toBe('container.interior-finish');
  });
});

describe('courtyard of six (validation project): shared walls are never insulated twice', () => {
  const base = validationCourtyardSix(NOW);
  const d = withInsulation(base, presetDesign('B'));
  const rs = recs(d);
  const t = 2.008;
  const roof = (I.lengthMm * I.widthMm) / SF;

  it('left-outer: foam on its outer long wall and both ends only (the wall to left-inner is shared)', () => {
    // exterior walls inside: (L + 2 W) × H; shared wall L × H gets drywall only
    const ext = ((I.lengthMm + 2 * I.widthMm) * I.heightMm) / SF;
    expect(of(rs, 'left-outer', 'insulation.spray-foam')!.required).toBeCloseTo((ext + roof) * t, 6);
    expect(of(rs, 'left-outer', 'drywall.gypsum-board')!.required).toBeCloseTo(ext + roof + (I.lengthMm * I.heightMm) / SF, 6);
  });

  it('left-inner: the 7,316 mm facing the courtyard is a courtyard wall; the front and rear ends against it are shared', () => {
    const k = I.lengthMm / 12192;
    const yard = (7316 * k * I.heightMm) / SF;
    const ends = (2 * I.widthMm * I.heightMm) / SF;
    const foam = of(rs, 'left-inner', 'insulation.spray-foam')!;
    expect(foam.required).toBeCloseTo((ends + yard + roof) * t, 6);
    expect(foam.inputs.yardIn!.value).toBeCloseTo(yard, 6);
    expect(foam.inputs.sharedIn).toBeUndefined();
  });

  it('an unconditioned container gets no interior; walls against it are insulated (their own class)', () => {
    const ins = presetDesign('B');
    ins.unconditioned = ['front'];
    const u = recs(withInsulation(base, ins));
    expect(u.some((r) => r.subject.id === 'front' && r.slot === 'container.interior')).toBe(false);
    // left-inner's end of the front (2,438 mm of its long side) is now unconditioned
    const unc = of(u, 'left-inner', 'insulation.spray-foam')!;
    expect(unc.inputs.unconIn!.value).toBeCloseTo((2438 * (I.lengthMm / 12192) * I.heightMm) / SF, 6);
    expect(unc.required).toBeGreaterThan(of(rs, 'left-inner', 'insulation.spray-foam')!.required!);
  });

  it('a wall removal between two containers takes its area off the shared finish', () => {
    const j = { id: 'j', kind: 'join', levelId: 'ground', a: 'left-outer', b: 'left-inner', status: 'preliminary-engineering' } as Design['entities'][string];
    const r2 = recs(withInsulation({ ...base, entities: { ...base.entities, j } }, presetDesign('B')));
    expect(of(r2, 'left-outer', 'drywall.gypsum-board')!.required!).toBeLessThan(of(rs, 'left-outer', 'drywall.gypsum-board')!.required!);
    // foam is untouched: the removed wall was never insulated
    expect(of(r2, 'left-outer', 'insulation.spray-foam')!.required).toBeCloseTo(of(rs, 'left-outer', 'insulation.spray-foam')!.required!, 6);
  });

  it('a stacked container: the lower roof becomes a ceiling under it (finish only), the upper floor rests on it', () => {
    const two = validationCourtyardSix(NOW);
    two.levels.push({ id: 'up', name: 'Upper' });
    two.entities.top = { ...(two.entities['left-outer'] as object), id: 'top', levelId: 'up' } as Design['entities'][string];
    const r2 = recs(withInsulation(two, presetDesign('B')));
    expect(of(r2, 'left-outer', 'insulation.spray-foam')!.inputs.roofIn!.value).toBe(0);
    expect(of(r2, 'top', 'insulation.spray-foam')!.inputs.roofIn!.value).toBeCloseTo(roof, 6);
  });

  it('changing a thickness recomputes incrementally and equals a full recompute', () => {
    const eng = new TakeoffV2Engine();
    eng.update(d, 1);
    const ins = structuredClone(d.insulation!);
    ins.systems.main!.layers.find((l) => l.kind === 'spray-foam-closed')!.thicknessMm = 76.2;
    const d2 = withInsulation(d, ins);
    const inc = eng.update(d2, 2);
    const full = computeTakeoffV2(d2, 2);
    expect(inc.records.map((r) => [r.id, r.required])).toEqual(full.records.map((r) => [r.id, r.required]));
    expect(of(inc.records, 'left-outer', 'insulation.spray-foam')!.required).toBeCloseTo((of(rs, 'left-outer', 'insulation.spray-foam')!.required! / t) * 3, 6);
  });
});

describe('performance and warnings', () => {
  it('nominal R is the sum of the rated values entered; unknown when one is missing; effective is never calculated', () => {
    const layers = presetLayers('B');
    const sys = { id: 's', name: 'B', layers };
    expect(systemPerformance(sys, 'exterior-wall').nominalR).toBeNull();
    layers.find((l) => l.kind === 'spray-foam-closed')!.rPerInch = 6.5;
    const p = systemPerformance(sys, 'exterior-wall');
    expect(p.nominalR).toBeCloseTo(6.5 * (51 / 25.4), 2);
    expect(p.effective).toMatch(/Not calculated/);
  });

  const warn = (ins: InsulationDesign) => insulationWarnings(ins, new Set(['exterior-wall'])).map((w) => w.code);

  it('preset B as given: no thermal-barrier or exposed-foam warning (½ in gypsum)', () => {
    const w = warn({ ...presetDesign('B'), climate: 'hot-humid' });
    expect(w).not.toContain('missing-thermal-barrier');
    expect(w).not.toContain('exposed-foam');
  });

  it('the thermal barrier disabled: foam needs an approved barrier', () => {
    const ins = presetDesign('B');
    ins.systems.main!.layers.find((l) => l.kind === 'thermal-barrier')!.enabled = false;
    expect(warn(ins)).toContain('missing-thermal-barrier');
    ins.systems.main!.layers.find((l) => l.kind === 'interior-finish')!.enabled = false;
    ins.systems.main!.layers.find((l) => l.kind === 'service-cavity')!.enabled = false;
    expect(warn(ins)).toContain('exposed-foam');
  });

  it('batts against the steel: condensation and corrosion; steel furring without a break: bridging', () => {
    const ins = oneSystem([
      { id: 'a', kind: 'container-steel', enabled: true, prepared: true },
      { id: 'b', kind: 'batt', enabled: true, batt: 'fiberglass', thicknessMm: 89 },
      { id: 'c', kind: 'service-cavity', enabled: true, framing: 'steel-furring', spacingIn: 24, thicknessMm: 22 },
      { id: 'd', kind: 'drywall', enabled: true, thicknessMm: 13 },
    ]);
    const w = warn(ins);
    expect(w).toEqual(expect.arrayContaining(['condensation', 'corrosion', 'thermal-bridging']));
  });

  it('an interior class I vapor retarder in a hot-humid climate: trapped moisture and incompatible vapor control', () => {
    const ins = oneSystem(
      [
        { id: 'a', kind: 'container-steel', enabled: true, prepared: true },
        { id: 'b', kind: 'spray-foam-closed', enabled: true, thicknessMm: 51 },
        { id: 'c', kind: 'vapor-retarder', enabled: true, vaporClass: 'I' },
        { id: 'd', kind: 'drywall', enabled: true, thicknessMm: 13 },
      ],
      { climate: 'hot-humid' },
    );
    expect(warn(ins)).toEqual(expect.arrayContaining(['trapped-moisture', 'incompatible-vapor']));
  });

  it('an exposed surface left uninsulated is flagged; energy targets are never checked here', () => {
    const w = insulationWarnings({ systems: {}, surfaces: {} }, new Set(['roof']));
    expect(w.map((x) => x.code)).toEqual(['uninsulated', 'climate', 'energy-targets']);
  });
});

describe('survey', () => {
  it('matches the takeoff facts in the courtyard project (courtyards found without help)', () => {
    const d = withInsulation(validationCourtyardSix(NOW), presetDesign('B'));
    const s = insulationSurvey(d).containers.find((c) => c.id === 'left-inner')!;
    const foam = of(recs(d), 'left-inner', 'insulation.spray-foam')!;
    expect(s.surfaces.courtyardIn / SF).toBeCloseTo(foam.inputs.yardIn!.value, 6);
    expect(s.surfaces.sharedIn).toBeGreaterThan(0);
  });
});
