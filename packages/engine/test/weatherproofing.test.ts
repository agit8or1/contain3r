/**
 * Waterproofing, sealing and corrosion protection (construction estimating directive 2026-12-18
 * §6, §7, §19; milestone 7). Joint sizes, cartridge volumes, roll sizes, coverage, volume solids
 * and profiles below are SYNTHETIC TEST INPUTS chosen for round numbers, not published or
 * suggested values: Contain3r ships none. Expected values are worked by hand in the comments.
 * 1 ft = 304.8 mm; 1 sf = 92,903.04 mm²; 1 fl oz = 231/128 in³.
 */
import { describe, expect, it } from 'vitest';
import { corrugationFactor, coatCoverage, emptyDesign, starterRoofing, starterWeatherproofing, validateDesign, validationCourtyardSix, type Design, type JointSeal, type WeatherproofingDesign, corrugationFillMm } from '@contain3r/model/v4';
import { computeTakeoffV2, courtyardWater, GAL_PER_SF_INCH, TakeoffV2Engine, weatherproofingWarnings, type QuantityRecord } from '../src/index.js';
import { validateAssembly } from '../src/takeoff2/engine.js';
import { categoriesFor } from '@contain3r/catalog';
import { compileJointSeal, compilePenetration, compileProtection } from '../src/weatherproofing.js';

const FT = 304.8;
const SF = 92903.04;
const NOW = new Date('2026-12-21T12:00:00Z');
const H = 2896;

/** an empty design whose one level is 'ground' (emptyDesign gives its level a fresh id) */
function design(id: string): Design {
  const d = emptyDesign(id, NOW);
  d.levels = [{ id: 'ground', name: 'Ground' }];
  return d;
}
const recs = (d: Design) => computeTakeoffV2(d).records;
const of = (rs: QuantityRecord[], key: string) => rs.filter((r) => r.itemKey === key);
const sum = (rs: QuantityRecord[], key: string) => of(rs, key).reduce((t, r) => t + (r.required ?? 0), 0);

/** one 40′ high cube with a 4 × 4 ft window in its north wall (the §19 window) */
function withWindow(wp?: WeatherproofingDesign): Design {
  const d = design('window');
  d.entities.c = { id: 'c', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.w = { id: 'w', kind: 'opening', levelId: 'ground', type: 'window', hostId: 'c', side: 'N', offsetMm: 4000, widthMm: 4 * FT, heightMm: 4 * FT, sillMm: 900 };
  if (wp) d.weatherproofing = wp;
  return d;
}

/** synthetic window sealing: 1/2 × 1/4 in joint, 10.1 fl oz cartridges, flashing extension 0 */
function windowSpec(): WeatherproofingDesign {
  const wp = starterWeatherproofing();
  wp.joints.window = { enabled: true, flashing: 'flexible', sealant: 'hybrid', jointWidthIn: 0.5, jointDepthIn: 0.25, backerRod: true, airSeal: true, flashingExtIn: 0 };
  wp.sealants = { hybrid: { cartridgeFlOz: 10.1, source: 'test input' } };
  return wp;
}

describe('the §19 window: 4 × 4 ft in a container wall', () => {
  it('without a weatherproofing design the installation assembly keeps its flashing tape and sealant (unchanged)', () => {
    const rs = recs(withWindow());
    expect(sum(rs, 'flashing.tape')).toBeCloseTo(16 + 4 * 9 / 12, 9); // 2 × (4 + 4) + 4 laps of 9 in
    expect(sum(rs, 'sealant.exterior')).toBe(16);
  });

  it('16 lf nominal perimeter, flashing as sill 4, jambs 2 × 4, head 4 = 16 lf with no extension; the installation lines step aside', () => {
    const rs = recs(withWindow(windowSpec()));
    expect(sum(rs, 'seal.window')).toBe(16);
    expect(sum(rs, 'flashing.flexible.sill')).toBe(4);
    expect(sum(rs, 'flashing.flexible.jamb')).toBe(8);
    expect(sum(rs, 'flashing.flexible.head')).toBe(4);
    expect(of(rs, 'flashing.tape')).toHaveLength(0);
    expect(of(rs, 'sealant.exterior')).toHaveLength(0);
    // 16 sf removed from the exterior coverage (the cut)
    expect(sum(rs, 'container.skin-walls')).toBeCloseTo((2 * (12192 + 2438) * H - (4 * FT) ** 2) / SF, 6);
  });

  it('with a 9 in extension: sill and head 4 + 1.5 = 5.5 ft each, jambs 2 × (4 + 0.75) = 9.5 ft', () => {
    const wp = windowSpec();
    wp.joints.window!.flashingExtIn = 9;
    const rs = recs(withWindow(wp));
    expect(sum(rs, 'flashing.flexible.sill')).toBe(5.5);
    expect(sum(rs, 'flashing.flexible.jamb')).toBe(9.5);
    expect(sum(rs, 'flashing.flexible.head')).toBe(5.5);
  });

  it('sealant at head and jambs only (sill left open to drain): 4 + 2 × 4 = 12 lf; backer rod 12 lf; air seal 16 lf', () => {
    const rs = recs(withWindow(windowSpec())).filter((r) => r.subject.kind === 'opening');
    expect(sum(rs, 'sealant.joint-hybrid')).toBe(12);
    expect(sum(rs, 'sealant.backer-rod')).toBe(12);
    expect(sum(rs, 'sealant.interior-air-seal')).toBe(16);
  });

  it('cartridges: 12 ft × 12 in × 0.5 × 0.25 in = 18 in³ ÷ (10.1 × 1.8046875 = 18.2273 in³) = 0.98753; × 1.1 waste = 1.0863 → 2', () => {
    const r = of(recs(withWindow(windowSpec())), 'sealant.cartridge-hybrid')[0]!;
    expect(r.required).toBeCloseTo(18 / (10.1 * (231 / 128)), 9);
    expect(r.withWaste).toBe(2);
  });

  it('sealing the sill too (weeps not preserved): 2 × (4 + 4) = 16 lf, and a warning', () => {
    const wp = windowSpec();
    wp.preserveWeeps = false;
    const d = withWindow(wp);
    expect(sum(recs(d).filter((r) => r.subject.kind === 'opening'), 'sealant.joint-hybrid')).toBe(16);
    expect(weatherproofingWarnings(d).some((w) => w.code === 'weeps')).toBe(true);
  });

  it('no joint size or cartridge volume: the cartridge line is a missing specification pointing at the Weatherproofing panel', () => {
    const wp = windowSpec();
    delete wp.joints.window!.jointWidthIn;
    delete wp.sealants;
    const r = of(recs(withWindow(wp)), 'sealant.cartridge-hybrid')[0]!;
    expect(r.required).toBeNull();
    expect(r.gap).toMatch(/Missing specification: .*joint width.*cartridge/i);
    expect(r.gap).toMatch(/Quantities → Weatherproofing/);
  });
});

describe('validation project: container joints sealed once each', () => {
  const d = validationCourtyardSix(NOW);
  d.weatherproofing = starterWeatherproofing();
  const rs = recs(d);

  it('roof seams 34,136 mm = 112.0 ft once (not half per container), and the container assembly’s roof-seam line is gone', () => {
    expect(sum(rs, 'seal.container-roof-seam')).toBeCloseTo(34136 / FT, 9);
    expect(of(rs, 'sealant.roof-seam')).toHaveLength(0);
  });

  it('vertical seams 12 × 2,896 mm = 114.02 ft; floor intersection 107,288 mm = 352.0 ft', () => {
    expect(sum(rs, 'seal.container-vertical')).toBeCloseTo((12 * H) / FT, 9);
    expect(sum(rs, 'seal.floor-intersection')).toBeCloseTo(107288 / FT, 9);
  });

  it('polyurethane sealant and backer rod along the vertical seams (one bead): 114.02 lf each', () => {
    const seam = of(rs, 'sealant.joint-polyurethane').filter((r) => r.subject.kind === 'seal' && r.subject.id.startsWith('container-vertical'));
    expect(seam[0]!.required).toBeCloseTo((12 * H) / FT, 9);
  });

  it('nothing entered for the roof seam membrane: its rolls are a gap, never zero', () => {
    const r = of(rs, 'membrane.self-adhered')[0]!;
    expect(r.required).toBeNull();
    expect(r.gap).toMatch(/strip width|roll/i);
  });

  it('warnings: courtyard drainage and roof drainage missing; corners not sealed is not a warning', () => {
    const codes = weatherproofingWarnings(d).map((w) => w.code);
    expect(codes).toContain('courtyard-drainage');
    expect(codes).toContain('roof-drainage');
    expect(weatherproofingWarnings(d).some((w) => w.kind === 'exterior-corner')).toBe(false);
  });

  it('drainage recorded: those warnings clear', () => {
    const e = structuredClone(d);
    e.weatherproofing!.drainage = { roof: true, courtyards: true };
    const codes = weatherproofingWarnings(e).map((w) => w.code);
    expect(codes).not.toContain('courtyard-drainage');
    expect(codes).not.toContain('roof-drainage');
    // the mark alone is no design
    expect(codes).toContain('courtyard-details');
  });

  it('courtyard: the water that falls in it, the doors onto it, and what is not entered (section 11)', () => {
    const e = structuredClone(d);
    const y = courtyardWater(e)[0]!;
    // 1 in on 1 sq ft is 144 in³, 0.6234 US gal
    expect(GAL_PER_SF_INCH).toBeCloseTo(0.6234, 4);
    expect(y.galPerInch).toBeCloseTo(y.areaSf * 0.62338, 2);
    expect(y.roofSf).toBeNull();
    expect(y.faults).toEqual([]);
    expect(y.missing).toHaveLength(11);
    e.weatherproofing!.drainage = { courtyards: true, yard: { surface: 'pavers', stepMm: 150, fallPct: 2, drains: 2, overflow: 'under-container', cleanout: true, designedBy: 'Civil engineer, 4 in per hour' } };
    e.conditions = { ...e.conditions, drainage: { value: 'To the street', source: 'own' } } as never;
    expect(validateDesign(e).ok).toBe(true);
    expect(courtyardWater(e)[0]!.missing).toEqual(['how much roof water runs into it: no roof is designed']);
    e.weatherproofing!.drainage.yard = { fallPct: 0, drains: 0, overflow: 'none' };
    expect(courtyardWater(e)[0]!.faults).toHaveLength(3);
    e.roofing = { ...starterRoofing(), courtyards: { covered: true } };
    expect(courtyardWater(e)).toEqual([]);
  });

  it('roof water that runs into the courtyard is counted once a roof is designed', () => {
    const e = structuredClone(d);
    e.roofing = starterRoofing();
    const y = courtyardWater(e)[0]!;
    expect(y.roofSf).not.toBeNull();
    expect(y.galPerInch).toBeCloseTo((y.areaSf + y.roofSf!) * GAL_PER_SF_INCH, 6);
  });

  it('a joint kind switched off is an unsealed exterior joint', () => {
    const e = structuredClone(d);
    e.weatherproofing!.joints['container-vertical'] = { enabled: false };
    expect(weatherproofingWarnings(e).find((w) => w.code === 'unsealed-joint')?.kind).toBe('container-vertical');
  });
});

describe('metal flashing and membranes', () => {
  it('roof intersections: pieces = length ÷ (piece − lap); fasteners = length × 12 ÷ spacing + one per run', () => {
    // a 20′ standard centred on a 40′ high cube: roof intersections 2 × 2,438 mm = 15.997 ft, 2 runs
    const d = design('stack');
    d.levels.push({ id: 'up', name: 'Upper' });
    d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.u = { id: 'u', kind: 'container', levelId: 'up', spec: '20std', cx: 0, cy: 0, rot: 0 };
    const wp = starterWeatherproofing();
    wp.joints['roof-intersection'] = { enabled: true, flashing: 'metal', flashingMetal: 'galvanized', pieceFt: 10, lapIn: 6, fastenerSpacingIn: 12 };
    d.weatherproofing = wp;
    const rs = recs(d);
    const len = (2 * 2438) / FT; // 15.99738…
    expect(sum(rs, 'flashing.metal-galvanized')).toBeCloseTo(len / 9.5, 9);
    expect(sum(rs, 'fastener.flashing')).toBeCloseTo((len * 12) / 12 + 2, 9);
    expect(sum(rs, 'seal.container-stack')).toBeCloseTo((2 * 6058) / FT, 9);
  });

  it('self-adhered strip 6 in from a 36 in × 75 ft roll: 6 strips per width; 100 ft + 1 lap of 6 in = 100.5 ft ÷ 6 ÷ 75 = 0.2233 roll', () => {
    const wp = starterWeatherproofing();
    wp.joints.movement = { enabled: true, membrane: 'self-adhered', membraneWidthIn: 6, rollWidthIn: 36, rollLengthFt: 75, lapIn: 6, lengthFt: 100 };
    const d = design('m');
    d.weatherproofing = wp;
    const rs = recs(d);
    expect(sum(rs, 'seal.movement')).toBe(100);
    expect(sum(rs, 'membrane.self-adhered-area')).toBe(50);
    expect(sum(rs, 'membrane.self-adhered')).toBeCloseTo(100.5 / 6 / 75, 9);
  });

  it('a strip wider than the roll takes two widths side by side: 48 in strip from 36 in rolls = 2 × length', () => {
    const wp = starterWeatherproofing();
    wp.joints.movement = { enabled: true, membrane: 'self-adhered', membraneWidthIn: 48, rollWidthIn: 36, rollLengthFt: 50, lapIn: 0, lengthFt: 100 };
    const d = design('m');
    d.weatherproofing = wp;
    expect(sum(recs(d), 'membrane.self-adhered')).toBeCloseTo(4, 9); // 100 × 2 ÷ 50
  });

  it('movement joints switched on without a length: a gap', () => {
    const wp = starterWeatherproofing();
    wp.joints.movement = { enabled: true, sealant: 'polyurethane' };
    const d = design('m');
    d.weatherproofing = wp;
    expect(of(recs(d), 'seal.movement')[0]!.gap).toMatch(/Movement joint length/);
  });
});

describe('penetrations', () => {
  it('3 plumbing pipes of 2 in: sealant 3 × π × 2 ÷ 12 = 1.5708 lf; 3 boots', () => {
    const wp = starterWeatherproofing();
    wp.penetrations.p = { id: 'p', kind: 'plumbing', count: 3, diameterIn: 2, boot: true, sealant: 'polyurethane', jointWidthIn: 0.25, jointDepthIn: 0.25 };
    const d = design('p');
    d.weatherproofing = wp;
    const rs = recs(d);
    expect(sum(rs, 'penetration.boot-plumbing')).toBe(3);
    expect(sum(rs, 'sealant.joint-polyurethane')).toBeCloseTo((3 * Math.PI * 2) / 12, 9);
    expect(sum(rs, 'seal.penetration-plumbing')).toBe(3);
  });

  it('no boot and no sealant: unprotected; a roof penetration with sealant only: needs a boot', () => {
    const wp = starterWeatherproofing();
    wp.penetrations.a = { id: 'a', kind: 'electrical', count: 2, boot: false };
    wp.penetrations.b = { id: 'b', kind: 'roof', count: 1, boot: false, sealant: 'silicone' };
    const d = design('p');
    d.weatherproofing = wp;
    const ws = weatherproofingWarnings(d).filter((w) => w.code === 'unprotected-penetration');
    expect(ws).toHaveLength(2);
  });
});

describe('corrosion protection', () => {
  // synthetic profile: pitch 278, depth 36, outer flat 70, inner flat 68 mm (test input, not a maker's drawing)
  const PROFILE = { pitchMm: 278, depthMm: 36, outerFlatMm: 70, innerFlatMm: 68, source: 'test input' };

  it('corrugation factor: webs of √(70² + 36²) = 78.715 mm; (70 + 68 + 2 × 78.715) ÷ 278 = 1.06270', () => {
    expect(corrugationFactor(PROFILE)).toBeCloseTo((138 + 2 * Math.hypot(70, 36)) / 278, 12);
    expect(corrugationFactor(PROFILE)).toBeCloseTo(1.0627, 4);
    expect(corrugationFactor({ pitchMm: 100, depthMm: 10, outerFlatMm: 50, innerFlatMm: 50 })).toBe(1.2); // square webs: (100 + 20) ÷ 100
  });

  it('theoretical coverage: 1,604.17 sf/gal·mil × 60% solids ÷ 3 mils = 320.83 sf/gal; the maker’s figure wins when given', () => {
    expect(coatCoverage({ product: 'epoxy-primer', coats: 1, volumeSolidsPct: 60, dftMils: 3 })!.sfGal).toBeCloseTo(((231 / 0.001 / 144) * 0.6) / 3, 9);
    expect(coatCoverage({ product: 'epoxy-primer', coats: 1, volumeSolidsPct: 60, dftMils: 3, coverageSfGal: 250 })!.sfGal).toBe(250);
    expect(coatCoverage({ product: 'epoxy-primer', coats: 1 })).toBeNull();
  });

  function oneBox(wp: WeatherproofingDesign): Design {
    const d = design('box');
    d.entities.c = { id: 'c', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.weatherproofing = wp;
    return d;
  }
  // one 40′ high cube alone: walls 2 × (12,192 + 2,438) × 2,896 mm² = 84,736,960 mm² = 912.10 sf
  const WALLS = (2 * (12192 + 2438) * H) / SF;

  it('complete recoat of the walls: area 912.10 sf × 1.06270; primer 1 coat at 250 sf/gal; topcoat 2 coats at 320.83 sf/gal; + 15% loss', () => {
    const wp = starterWeatherproofing();
    wp.wallProfile = PROFILE;
    wp.protection['exterior-walls'] = {
      prep: ['cleaning', 'abrasive-blast'],
      layers: [
        { product: 'epoxy-primer', coats: 1, coverageSfGal: 250 },
        { product: 'polyurethane-topcoat', coats: 2, volumeSolidsPct: 60, dftMils: 3 },
      ],
      scope: 'full',
      blastMediaLbSf: 5,
    };
    const rs = recs(oneBox(wp));
    const A = WALLS * Number(corrugationFactor(PROFILE).toFixed(6));
    expect(sum(rs, 'protection.area-exterior-walls')).toBeCloseTo(A, 6);
    expect(sum(rs, 'prep.abrasive-blast')).toBeCloseTo(A, 6);
    expect(sum(rs, 'abrasive.blast-media')).toBeCloseTo(A * 5, 6);
    const primer = of(rs, 'coating.epoxy-primer')[0]!;
    expect(primer.required).toBeCloseTo(A / 250, 6);
    expect(primer.withWaste).toBeCloseTo((A / 250) * 1.15, 6);
    expect(sum(rs, 'coating.polyurethane-topcoat')).toBeCloseTo((A * 2) / 320.833, 4);
    // the container assembly's own wall coating lines step aside
    expect(of(rs, 'coating.exterior')).toHaveLength(0);
    expect(of(rs, 'coating.exterior-primer')).toHaveLength(0);
  });

  it('localized repair of 10% of the roof: 40 × 8 ft footprint = 320.00 sf … × factor × 0.1; no share entered = a gap', () => {
    const wp = starterWeatherproofing();
    wp.roofProfile = { pitchMm: 100, depthMm: 10, outerFlatMm: 50, innerFlatMm: 50, source: 'test input' }; // factor 1.2
    wp.protection.roof = { prep: ['mechanical'], layers: [{ product: 'rust-inhibitive-primer', coats: 1, coverageSfGal: 300 }], scope: 'localized', localizedPct: 10 };
    const roof = (12192 * 2438) / SF;
    expect(sum(recs(oneBox(wp)), 'protection.area-roof')).toBeCloseTo(roof * 1.2 * 0.1, 6);
    const wp2 = structuredClone(wp); // designs are immutable: compiled assemblies are memoised per design object
    delete wp2.protection.roof!.localizedPct;
    expect(of(recs(oneBox(wp2)), 'protection.area-roof')[0]!.gap).toMatch(/Share of the surface repaired/);
  });

  it('no profile for the walls: the factor is a missing specification, never 1', () => {
    const wp = starterWeatherproofing();
    wp.protection['exterior-walls'] = { prep: [], layers: [{ product: 'acrylic-topcoat', coats: 2, coverageSfGal: 300 }], scope: 'full' };
    expect(of(recs(oneBox(wp)), 'protection.area-exterior-walls')[0]!.gap).toMatch(/corrugation/i);
  });

  it('cut edges: a 4 × 4 window cut 16 ft × a 2 in band each side, both faces = 16 × 2 × 2 ÷ 12 = 5.333 sf', () => {
    const wp = windowSpec();
    wp.protection['cut-edges'] = { prep: ['mechanical'], layers: [{ product: 'zinc-rich-primer', coats: 1, coverageSfGal: 400 }], scope: 'full', edgeBandIn: 2 };
    const rs = recs(withWindow(wp));
    expect(sum(rs, 'protection.area-cut-edges')).toBeCloseTo((16 * 2 * 2) / 12, 9);
  });

  it('warnings: coastal with no wall system, cut edges unprotected, alkyd over zinc, copper flashing', () => {
    const wp = windowSpec();
    wp.exposure = 'coastal';
    wp.joints['roof-intersection'] = { enabled: true, flashing: 'metal', flashingMetal: 'copper' };
    wp.protection.roof = { prep: [], layers: [{ product: 'zinc-rich-primer', coats: 1 }, { product: 'alkyd-topcoat', coats: 1 }], scope: 'full' };
    const d = withWindow(wp);
    const codes = weatherproofingWarnings(d).map((w) => w.code);
    expect(codes).toContain('corrosion-exposure');
    expect(codes).toContain('cut-edges');
    expect(weatherproofingWarnings(d).filter((w) => w.code === 'incompatible').map((w) => w.message)).toEqual([expect.stringMatching(/alkyd/)]); // no roof intersection in a one-box design: copper not flagged
  });
});

describe('compiled assemblies, file round trip, incremental recompute', () => {
  it('every compiled assembly passes the custom-assembly validator (facts, params, units)', () => {
    const wp = windowSpec();
    wp.joints['roof-intersection'] = { enabled: true, flashing: 'metal', sealant: 'silicone', butylTape: true, gasket: true, membrane: 'liquid' };
    wp.joints.door = { enabled: true, flashing: 'metal', sillPan: true, airSeal: true };
    for (const k of ['container-vertical', 'container-roof-seam', 'container-stack', 'roof-intersection', 'floor-intersection', 'exterior-corner', 'window', 'door', 'movement'] as const)
      expect(validateAssembly(compileJointSeal(k, wp.joints[k] ?? { enabled: false }, wp)), k).toEqual([]);
    expect(validateAssembly(compilePenetration({ id: 'x_1', kind: 'hvac', count: 1, boot: true, sealant: 'hybrid' }, wp))).toEqual([]);
    for (const s of ['exterior-walls', 'roof', 'underbody', 'cut-edges'] as const)
      expect(validateAssembly(compileProtection(s, { prep: ['cleaning', 'mechanical', 'abrasive-blast', 'rust-treatment'], layers: [{ product: 'epoxy-primer', coats: 1 }, { product: 'epoxy-primer', coats: 1 }], scope: 'full' }, wp)), s).toEqual([]);
  });

  it('every item a compiled assembly can make has a product category or a stated reason (material matching)', () => {
    const wp = windowSpec();
    const all: JointSeal = { enabled: true, sealant: 'polyurethane', backerRod: true, butylTape: true, gasket: true, flashing: 'metal', sillPan: true, airSeal: true };
    const items = new Set<string>();
    for (const k of ['container-vertical', 'window', 'door', 'movement'] as const)
      for (const v of [all, { ...all, flashing: 'flexible' as const, membrane: 'self-adhered' as const }, { ...all, membrane: 'liquid' as const }, { enabled: false }])
        for (const l of compileJointSeal(k, v, wp).lines) items.add(l.item);
    for (const l of compilePenetration({ id: 'p', kind: 'roof', count: 1, boot: true, sealant: 'silicone' }, wp).lines) items.add(l.item);
    for (const l of compileProtection('exterior-walls', { prep: ['cleaning', 'mechanical', 'abrasive-blast', 'rust-treatment'], layers: [{ product: 'zinc-rich-primer', coats: 1 }, { product: 'marine-system', coats: 1 }], scope: 'full' }, wp).lines) items.add(l.item);
    const missing = [...items].filter((i) => {
      const c = categoriesFor(i);
      return 'none' in c && /No product category/.test(c.none);
    });
    expect(missing).toEqual([]);
    expect(categoriesFor('sealant.cartridge-hybrid')).toEqual({ categories: ['waterproofing/sealants'] });
  });

  it('a design with weatherproofing survives the file validator unchanged', () => {
    const d = withWindow(windowSpec());
    d.weatherproofing!.penetrations.p = { id: 'p', kind: 'plumbing', count: 2, boot: true };
    d.weatherproofing!.protection.roof = { prep: ['cleaning'], layers: [{ product: 'elastomeric-roof', coats: 2, coverageSfGal: 100 }], scope: 'full' };
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.design.weatherproofing).toEqual(d.weatherproofing);
  });

  it('an invalid weatherproofing block is dropped with a warning, not loaded half', () => {
    const d = withWindow(windowSpec()) as unknown as Record<string, unknown>;
    (d.weatherproofing as WeatherproofingDesign).wallProfile = { pitchMm: 100, depthMm: 10, outerFlatMm: 60, innerFlatMm: 60, source: 'x' };
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.design.weatherproofing).toBeUndefined();
    expect(r.issues.some((i) => i.path === 'weatherproofing')).toBe(true);
  });

  it('changing the design recomputes incrementally like a full recompute', () => {
    const eng = new TakeoffV2Engine();
    const d1 = validationCourtyardSix(NOW);
    d1.weatherproofing = starterWeatherproofing();
    eng.update(d1, 1);
    const wp2 = structuredClone(d1.weatherproofing);
    wp2.joints['container-vertical'] = { enabled: true, sealant: 'silicone', jointWidthIn: 0.5, jointDepthIn: 0.25, beads: 2 };
    const d2: Design = { ...d1, weatherproofing: wp2 };
    const inc = eng.update(d2, 2);
    const full = computeTakeoffV2(d2);
    expect(inc.records.map((r) => [r.id, r.required, r.gap])).toEqual(full.records.map((r) => [r.id, r.required, r.gap]));
    // two beads: 2 × 114.02 lf
    expect(sum(inc.records, 'sealant.joint-silicone')).toBeCloseTo((2 * 12 * H) / FT, 6);
    // removing the design brings the container's half-seams back
    const d3: Design = { ...d2 };
    delete d3.weatherproofing;
    const back = eng.update(d3, 3);
    expect(sum(back.records, 'sealant.roof-seam')).toBeCloseTo(34136 / FT, 9);
    expect(back.records.map((r) => [r.id, r.required])).toEqual(computeTakeoffV2(d3).records.map((r) => [r.id, r.required]));
  });
});

it('the valleys behind the innermost face: the mean depth from the profile, by the area under its outline', () => {
  const p = { pitchMm: 200, depthMm: 50, outerFlatMm: 70, innerFlatMm: 60 };
  // one rib: 70 mm at full depth and two slopes of 35 mm at half of it
  expect(corrugationFillMm(p)).toBeCloseTo((70 * 50 + 2 * 35 * 25) / 200, 9);
  expect(corrugationFillMm({ ...p, innerFlatMm: 130 })).toBeCloseTo((70 * 50) / 200, 9);
});
