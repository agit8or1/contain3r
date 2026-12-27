/**
 * Structural reinforcement and welding (construction estimating directive 2026-12-18 §4, §5;
 * milestone 6). Sections, weights, bearing, stock lengths and every consumption or production
 * rate below are SYNTHETIC TEST INPUTS chosen for round numbers, not published or suggested
 * values: Contain3r ships none. Expected values are worked by hand in the comments.
 * 1 ft = 304.8 mm.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, emptyStructure, type Design, type JoinRemoval, type StructureDesign } from '@contain3r/model/v4';
import { validateDesign } from '@contain3r/model/v4';
import { approvalFingerprints, documentStatus, elementFingerprint } from '@contain3r/model/v4';
import {
  compareSchemes,
  computeTakeoffV2,
  steelCutPlan,
  steelSchedule,
  structureChecks,
  structuralElements,
  TakeoffV2Engine,
  type QuantityRecord,
} from '../src/index.js';
import { netCuts, openingPieces, removalPieces, type SteelCut } from '@contain3r/geometry';
import { interiorSize } from '../src/takeoff2/engine.js';

const FT = 304.8;
const NOW = new Date('2026-12-19T12:00:00Z');
// the §19 passage: 12 × 8 ft, centred on the shared 40 ft wall
const PASSAGE: JoinRemoval = { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT };

function pair(structure?: StructureDesign): Design {
  const d = emptyDesign('pair', NOW);
  d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  d.entities.j = { id: 'j', kind: 'join', levelId: 'ground', a: 'a', b: 'b', status: 'preliminary-engineering', removal: { ...PASSAGE } };
  if (structure) d.structure = structure;
  return d;
}

/** synthetic sections and members: header 13 ft (12 ft + 2 × 6 in) in each wall, two jambs 8 ft in each wall */
function reinforced(): StructureDesign {
  const s = emptyStructure();
  s.sections.hss = { id: 'hss', shape: 'hss-square', designation: 'HSS 6x6x1/4', weightPlf: 18, weightSource: 'test input', stockFt: [20, 24] };
  s.sections.pl = { id: 'pl', shape: 'plate', designation: 'PL 1/4', weightPsf: 10.2, weightSource: 'test input' };
  s.members.h = { id: 'h', elementId: 'j', role: 'header', sectionId: 'hss', length: 'span-plus-bearing', bearingIn: 6, count: 1, perWall: true, location: 'shop' };
  s.members.jb = { id: 'jb', elementId: 'j', role: 'jamb', sectionId: 'hss', length: 'height', count: 2, perWall: true, location: 'site' };
  s.members.p = { id: 'p', elementId: 'j', role: 'reinforcement-plate', sectionId: 'pl', length: 'fixed', plateWIn: 12, plateLIn: 12, count: 4, location: 'shop' };
  s.connections.w = { id: 'w', elementId: 'j', category: 'opening-reinforcement', method: 'gmaw', location: 'site', basis: 'detail', joints: 8, segmentsPerJoint: 2, segmentLengthIn: 6, weldSize: '1/4 in fillet (test)' };
  return s;
}
/** synthetic welding rates (test inputs) */
const GMAW = { filler_lb: 0.05, gas_cf: 1, weld_lfph: 4, crewSize: 2, prep_hr: 0.25, discLife_lf: 4, repair_sf: 0.5 };

const recs = (d: Design) => computeTakeoffV2(d).records;
const of = (rs: QuantityRecord[], key: string) => rs.filter((r) => r.itemKey === key);
const sum = (rs: QuantityRecord[], key: string) => of(rs, key).reduce((t, r) => t + (r.required ?? 0), 0);

function cutsOf(d: Design): SteelCut[] {
  const out: SteelCut[] = [];
  const h = (c: Parameters<typeof interiorSize>[0]) => interiorSize(c).H;
  for (const e of Object.values(d.entities)) {
    if (e.kind === 'join') {
      const a = d.entities[e.a];
      const b = d.entities[e.b];
      if (a?.kind === 'container' && b?.kind === 'container') out.push({ ownerId: e.id, kind: 'removal', pieces: removalPieces(a, b, e, h) });
    }
    if (e.kind === 'opening' && e.hostId) {
      const host = d.entities[e.hostId];
      if (host?.kind === 'container') out.push({ ownerId: e.id, kind: 'opening', pieces: openingPieces(e, host, null, e.widthMm, e.heightMm, h) });
    }
  }
  void netCuts;
  return out;
}

describe('members: lengths from the element geometry, sizes only as entered', () => {
  const d = pair(reinforced());
  const rs = recs(d);

  it('header: span 12 ft + 2 × 6 in bearing = 13 ft, one per steel wall (2) = 26 lf; jambs 8 ft × 2 × 2 walls = 32 lf', () => {
    const bars = of(rs, 'steel.member.hss-6x6x1-4');
    expect(bars.map((r) => [r.inputs.n!.value, r.inputs.L!.value, r.required])).toEqual([
      [2, 13, 26],
      [4, 8, 32],
    ]);
    expect(bars.every((r) => r.confidence === 'preliminary-engineering' && r.engineering)).toBe(true);
  });

  it('weight: (26 + 32) lf × 18 lb/ft = 1,044 lb; plates 4 × 1 sf × 10.2 lb/sf = 40.8 lb; total 1,084.8 lb', () => {
    expect(sum(rs, 'steel.plate.pl-1-4')).toBe(4);
    expect(sum(rs, 'steel.structural-weight')).toBeCloseTo(1084.8, 9);
  });

  it('shop and site fabrication are tracked apart: shop 2 headers + 4 plates, site 4 jambs', () => {
    expect(sum(rs, 'fabrication.member-shop')).toBe(6);
    expect(sum(rs, 'fabrication.member-site')).toBe(4);
  });

  it('a member without a section is a missing specification, never a default size', () => {
    const s = reinforced();
    s.members.h!.sectionId = null;
    const r = recs(pair(s)).filter((x) => x.subject.kind === 'member' && x.subject.id === 'h');
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.required === null && /Missing reinforcement specification/.test(x.gap ?? ''))).toBe(true);
  });

  it('no bearing entered: the header length is a gap that says what to enter; no weight without the section weight', () => {
    const s = reinforced();
    delete s.members.h!.bearingIn;
    delete s.sections.hss!.weightPlf;
    const r = recs(pair(s)).filter((x) => x.subject.id === 'h');
    expect(of(r, 'steel.member.hss-6x6x1-4')[0]!.gap).toMatch(/bearing length at each end/);
    const jb = recs(pair(s)).filter((x) => x.subject.id === 'jb');
    expect(of(jb, 'steel.member.hss-6x6x1-4')[0]!.required).toBe(32);
    expect(of(jb, 'steel.structural-weight')[0]!.gap).toMatch(/weight per foot of HSS 6x6x1\/4/);
  });

  it('a wider removal lengthens the header and recomputes incrementally like a full recompute', () => {
    const eng = new TakeoffV2Engine();
    const d1 = pair(reinforced());
    eng.update(d1, 1);
    const d2: Design = { ...d1, entities: { ...d1.entities, j: { ...(d1.entities.j as Extract<Design['entities'][string], { kind: 'join' }>), removal: { ...PASSAGE, offsetMm: PASSAGE.offsetMm - FT, widthMm: 14 * FT } } } };
    const inc = eng.update(d2, 2);
    const full = computeTakeoffV2(d2);
    // 14 ft + 1 ft bearing = 15 ft × 2 walls = 30 lf
    expect(of(inc.records, 'steel.member.hss-6x6x1-4')[0]!.required).toBe(30);
    expect(inc.records.map((r) => [r.id, r.required])).toEqual(full.records.map((r) => [r.id, r.required]));
  });
});

describe('welding: quantities only from the connection detail or an explicit allowance', () => {
  const d = pair(reinforced());
  d.takeoff = { overrides: { 'connection.gmaw': GMAW } };
  const rs = recs(d);
  const conn = (key: string) => of(rs, key).filter((r) => r.subject.kind === 'connection');

  it('8 joints × 2 segments × 6 in = 8 lf of weld (opening reinforcement, on site), 8 joints, 16 segments', () => {
    expect(conn('weld.opening-reinforcement.site').map((r) => r.required)).toEqual([8]);
    expect(conn('weld.joints').map((r) => r.required)).toEqual([8]);
    expect(conn('weld.segments').map((r) => r.required)).toEqual([16]);
  });

  it('consumables and hours: wire 8 × 0.05 = 0.4 lb, gas 8 cf, 8 ÷ 4 = 2 crew-hours (4 labour-hours), prep 8 × 0.25 = 2 hr, discs 2, repair 4 sf, 8 joints inspected', () => {
    expect(conn('welding.wire')[0]!.required).toBeCloseTo(0.4, 9);
    expect(conn('welding.shielding-gas')[0]!.required).toBe(8);
    expect(conn('crew.welding')[0]!.required).toBe(2);
    expect(conn('labor.welding')[0]!.required).toBe(4);
    expect(conn('equipment.welder')[0]!.required).toBe(2);
    expect(conn('labor.weld-prep')[0]!.required).toBe(2);
    expect(conn('consumable.grinding-disc')[0]!.withWaste).toBe(2);
    expect(conn('coating.weld-repair')[0]!.required).toBe(4);
    expect(conn('inspection.weld')[0]!.required).toBe(8);
  });

  it('the weld is never the cut length: the passage cuts 80 lf, the weld is 8 lf; without a detail it is a gap', () => {
    expect(sum(rs, 'steel.cut-perimeter')).toBe(80);
    const s = reinforced();
    delete s.connections.w!.segmentLengthIn;
    const r = of(recs(pair(s)), 'weld.opening-reinforcement.site')[0]!;
    expect(r.required).toBeNull();
    expect(r.gap).toMatch(/never a weld length/);
  });

  it('rates not entered are gaps (no invented consumption)', () => {
    const r = of(recs(pair(reinforced())), 'welding.wire')[0]!;
    expect(r.required).toBeNull();
    expect(r.gap).toMatch(/Welding wire per linear foot/);
  });

  it('an allowance is a weld length the user entered: 20 lf of structural welding in the shop', () => {
    const s = reinforced();
    s.connections.a = { id: 'a', elementId: null, category: 'structural', method: 'smaw', location: 'shop', basis: 'allowance', allowanceLf: 20, joints: 4 };
    const r = of(recs(pair(s)), 'weld.structural.shop')[0]!;
    expect(r.required).toBe(20);
    expect(r.assumptions.join(' ')).toMatch(/estimating allowance/);
  });

  it('bolted: 6 joints × 4 bolts = 24 bolts, no weld lines', () => {
    const s = reinforced();
    s.connections.w = { id: 'w', elementId: 'j', category: 'container-joining', method: 'bolted', location: 'site', basis: 'detail', joints: 6, boltsPerJoint: 4, boltSpec: 'test' };
    const r = recs(pair(s));
    expect(sum(r, 'fastener.structural-bolt')).toBe(24);
    expect(r.some((x) => x.itemKey.startsWith('weld.'))).toBe(false);
  });
});

describe('engineering documents: approval clears preliminary engineering until the design changes', () => {
  function approved(): Design {
    const d = pair(reinforced());
    d.structure!.documents.doc = { id: 'doc', title: 'S-1 opening reinforcement', kind: 'drawing', engineer: 'Test Engineer', elements: ['j'] };
    d.structure!.documents.doc.approval = { at: NOW.toISOString(), fingerprints: approvalFingerprints(d, d.structure!.documents.doc) };
    return d;
  }

  it('approved and current: the element’s lines are engineer-specified with the document named', () => {
    const d = approved();
    expect(documentStatus(d, d.structure!.documents.doc!).state).toBe('approved');
    const bars = of(recs(d), 'steel.member.hss-6x6x1-4');
    expect(bars.every((r) => r.confidence === 'engineer-specified' && !r.engineering)).toBe(true);
    expect(bars[0]!.assumptions.join(' ')).toMatch(/S-1 opening reinforcement/);
  });

  it('moving the removal, changing a member or a container invalidates the approval', () => {
    for (const change of [
      (d: Design) => ((d.entities.j as { removal: JoinRemoval }).removal.widthMm -= 100),
      (d: Design) => (d.structure!.members.h!.bearingIn = 8),
      (d: Design) => (d.structure!.sections.hss!.designation = 'HSS 8x8x1/4'),
      (d: Design) => (d.structure!.connections.w!.joints = 10),
      (d: Design) => ((d.entities.b as { cx: number }).cx = 100),
    ]) {
      const d = approved();
      change(d);
      const s = documentStatus(d, d.structure!.documents.doc!);
      expect(s.state).toBe('invalidated');
      expect(of(recs(d), 'steel.member.hss-6x6x1-4').every((r) => r.confidence !== 'engineer-specified')).toBe(true);
    }
  });

  it('notes, labels and the document reference do not invalidate it', () => {
    const d = approved();
    const before = elementFingerprint(d, 'j');
    d.structure!.members.h!.note = 'see sheet S-1';
    (d.entities.a as { label?: string }).label = 'Kitchen';
    expect(elementFingerprint(d, 'j')).toBe(before);
  });

  it('the design file keeps the structure; an invalid structure is dropped with a warning', () => {
    const d = approved();
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.design.structure?.members.h?.bearingIn).toBe(6);
    const bad = JSON.parse(JSON.stringify(d));
    bad.structure.members.h.sectionId = 'nope';
    const r2 = validateDesign(bad);
    expect(r2.ok && r2.design.structure).toBeUndefined();
    expect(r2.ok && r2.issues.some((i) => /structure/.test(i.path))).toBe(true);
  });
});

describe('steel schedule and cut list: no splicing', () => {
  const d = pair(reinforced());
  const sched = steelSchedule(d, recs(d));

  it('pieces per section from the takeoff: 2 × 13 ft headers and 4 × 8 ft jambs = 58 lf, 1,044 lb; plates listed apart', () => {
    const hss = sched.sections.find((s) => s.section.id === 'hss')!;
    expect(hss.pieces.map((p) => Math.round(p.lengthMm / FT))).toEqual([13, 13, 8, 8, 8, 8]);
    expect(hss.totalLf).toBe(58);
    expect(hss.weightLb).toBe(1044);
    const pl = sched.sections.find((s) => s.section.id === 'pl')!;
    expect(pl.plates).toEqual([{ label: expect.any(String), wIn: 12, lIn: 12, count: 4 }]);
  });

  it('24 ft stock: 3 bars (13 + 8, 13 + 8, 8 + 8), the lower bound ⌈58 ÷ 24⌉ = 3, proven; 20 ft stock needs 4', () => {
    const plan = steelCutPlan(sched.sections);
    const hss = plan.find((p) => p.sectionId === 'hss')!;
    const by = Object.fromEntries(hss.results.map((r) => [r.stock.id, r]));
    expect(by['24ft']!.sticks).toBe(3);
    expect(by['24ft']!.proven).toBe(true);
    expect(by['20ft']!.sticks).toBe(4);
    // 3 × 24 = 72 ft bought against 4 × 20 = 80 ft
    expect(hss.recommended).toBe('24ft');
  });

  it('a member longer than every stock length is listed, never spliced', () => {
    const s = reinforced();
    s.sections.hss!.stockFt = [12];
    const d2 = pair(s);
    const plan = steelCutPlan(steelSchedule(d2, recs(d2)).sections);
    const r = plan.find((p) => p.sectionId === 'hss')!.results[0]!;
    expect(r.splices).toBe(0);
    expect(r.tooLong.length).toBe(2);
    expect(plan.find((p) => p.sectionId === 'hss')!.recommended).toBeNull();
  });
});

describe('flags and safety', () => {
  it('passage with reinforcement but no connection; a door without reinforcement; large opening; posts on the ground', () => {
    const s = reinforced();
    delete s.connections.w;
    const d = pair(s);
    d.entities.o = { id: 'o', kind: 'opening', levelId: 'ground', type: 'door', hostId: 'a', side: 'N', offsetMm: 6096, widthMm: 3 * FT, heightMm: 80 * 25.4, sillMm: 0 };
    const els = structuralElements(d, cutsOf(d));
    const flags = structureChecks(d, els, (id) => interiorSize(d.entities[id] as Parameters<typeof interiorSize>[0]).H, false);
    const codes = (el: string | null) => flags.filter((f) => f.elementId === el).map((f) => f.code);
    expect(codes('j')).toEqual(expect.arrayContaining(['missing-connection', 'large-opening', 'concentrated-load', 'no-document']));
    expect(codes('o')).toEqual(['missing-reinforcement']);
    expect(codes(null)).toEqual(['safety-open']);
  });

  it('a door at the corner post and a window to the top rail are flagged', () => {
    const d = pair();
    d.entities.o = { id: 'o', kind: 'opening', levelId: 'ground', type: 'door', hostId: 'a', side: 'N', offsetMm: 0.5 * FT, widthMm: 3 * FT, heightMm: 80 * 25.4, sillMm: 0 };
    d.entities.w = { id: 'w', kind: 'opening', levelId: 'ground', type: 'window', hostId: 'a', side: 'N', offsetMm: 20 * FT, widthMm: 4 * FT, heightMm: 4 * FT, sillMm: interiorSize(d.entities.a as Parameters<typeof interiorSize>[0]).H - 4 * FT };
    const flags = structureChecks(d, structuralElements(d, cutsOf(d)), () => interiorSize(d.entities.a as Parameters<typeof interiorSize>[0]).H, false);
    expect(flags.some((f) => f.elementId === 'o' && f.code === 'corner-casting')).toBe(true);
    expect(flags.some((f) => f.elementId === 'w' && f.code === 'rail-modified')).toBe(true);
    expect(flags.some((f) => f.elementId === 'w' && f.code === 'corner-casting')).toBe(false);
  });

  it('foam insulation with hot work: finish the hot work first, until ticked', () => {
    const d = pair(reinforced());
    const els = structuralElements(d, cutsOf(d));
    const H = () => 2600;
    expect(structureChecks(d, els, H, true).some((f) => f.code === 'hot-work-before-foam')).toBe(true);
    d.structure!.safety = { 'hot-work-before-foam': true, coatings: true, ventilation: true, 'fire-prevention': true, inspection: true };
    expect(structureChecks(d, els, H, true).some((f) => f.code === 'hot-work-before-foam' || f.code === 'safety-open')).toBe(false);
  });

  it('an upper-level post bears on the container below (floor deflection)', () => {
    const d = pair(reinforced());
    d.levels.push({ id: 'l2', name: 'Level 2', elevationMm: 2896 } as Design['levels'][number]);
    for (const id of ['a', 'b', 'j']) (d.entities[id] as { levelId: string }).levelId = 'l2';
    const flags = structureChecks(d, structuralElements(d, cutsOf(d)), () => 2600, false);
    expect(flags.some((f) => f.elementId === 'j' && f.code === 'floor-deflection')).toBe(true);
  });
});

describe('scheme comparison: geometry only', () => {
  it('partial 12 × 8 ft passage vs the whole 40 ft wall: steel removed and cut, members by role, never a size', () => {
    const rows = compareSchemes(pair(), 'j', { fullLenMm: 40 * FT, partialLenMm: 12 * FT, heightMm: 8 * FT, fullHeightMm: 8 * FT });
    const partial = rows.find((r) => r.scheme === 'partial-removal')!;
    // 2 walls × 12 × 8 = 192 sf; 2 walls × 2 × (12 + 8) = 80 lf
    expect([partial.removedSf, partial.cutLf]).toEqual([192, 80]);
    const clear = rows.find((r) => r.scheme === 'clear-span')!;
    expect([clear.removedSf, clear.cutLf, clear.clearFt]).toEqual([640, 192, 40]);
    expect(rows.every((r) => r.members.every((m) => !/HSS|W\d/.test(m.role)))).toBe(true);
    expect(rows.find((r) => r.scheme === 'intermediate-supports')!.members.find((m) => /Intermediate/.test(m.role))!.count).toBe(1);
  });
});
