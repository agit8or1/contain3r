import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { assemblySchedule, computeTakeoffV2, insulationSurvey } from '@contain3r/engine';
import { approvalFingerprints, emptyDesign, emptyStructure, presetDesign, sampleDesign, starterRoofing, starterWeatherproofing, type Design } from '@contain3r/model/v4';
import { CONSTRUCTION_SECTIONS, cellText, constructionReport, quoteRequest, quoteTrades, toCsv, toDocx, toXlsx, type ConstructionInput, type ReportDoc } from '../src/index.js';

const FT = 304.8;
const at = new Date('2026-12-22T12:00:00Z');
const project = { name: 'Test', revision: 3, appVersion: '0' };
/** directive §19's 12 × 8 ft passage, with a header, jambs and plates; SYNTHETIC sections and rates */
function pair(): Design {
  const d = emptyDesign('pair', at);
  const L = d.levels[0]!.id;
  d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
  d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
  d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
  const s = (d.structure = emptyStructure());
  s.sections.hss = { id: 'hss', shape: 'hss-square', designation: 'HSS TEST', weightPlf: 18, stockFt: [20, 24] };
  s.members.h = { id: 'h', elementId: 'j', role: 'header', sectionId: 'hss', length: 'span-plus-bearing', bearingIn: 6, count: 1, perWall: true, location: 'shop' };
  s.members.jb = { id: 'jb', elementId: 'j', role: 'jamb', sectionId: 'hss', length: 'height', count: 2, perWall: true, location: 'site' };
  s.members.x = { id: 'x', elementId: null, role: 'anchorage', sectionId: null, length: 'fixed', lengthFt: 2, count: 4, location: 'site' };
  s.connections.w = { id: 'w', elementId: 'j', category: 'opening-reinforcement', method: 'gmaw', location: 'site', basis: 'detail', joints: 8, segmentsPerJoint: 2, segmentLengthIn: 6 };
  s.documents.doc = { id: 'doc', title: 'S-1', kind: 'drawing', elements: ['j'] };
  d.rates = { c: { id: 'c', category: 'container', unit: 'ea', items: ['container.40hc'], rateCents: 123_400, priceClass: 'quote', diy: false, include: true } };
  return d;
}
const approve = (d: Design) => {
  const doc = d.structure!.documents.doc!;
  doc.approval = { at: at.toISOString(), fingerprints: approvalFingerprints(d, doc) };
  return d;
};
const input = (doc: Design): ConstructionInput => {
  return { project, at, doc, takeoff: computeTakeoffV2(doc), prices: null };
};
const make = (doc: Design, prices = true) => constructionReport(input(doc), { prices, sections: CONSTRUCTION_SECTIONS });
const sec = (r: ReportDoc, h: string) => r.sections.find((s) => s.heading === h || s.key === h);
const text = (r: ReportDoc) => r.sections.flatMap((s) => [s.heading, ...(s.paragraphs ?? []), ...(s.table?.rows ?? []).flatMap((row) => row.map((c, i) => cellText(c, s.table!.columns[i]!)))]).join('\n');

describe('construction schedules', () => {
  it('without an approval no steel is ready for fabrication; every member is listed as unresolved', () => {
    const r = make(pair());
    expect(sec(r, 'Ready for fabrication')!.table).toBeUndefined();
    const held = sec(r, 'UNRESOLVED: do not fabricate or order')!.table!;
    expect(held.rows.length).toBe(3);
    expect(String(sec(r, 'structure')!.table!.rows[0]!.at(-1))).toMatch(/UNRESOLVED/);
  });

  it('approved: 2 headers of 13 ft and 4 jambs of 8 ft, 58 lf × 18 = 1,044 lb, 3 bars of 24 ft; the member without a section stays out', () => {
    const r = make(approve(pair()));
    const ready = sec(r, 'Ready for fabrication')!.table!;
    expect(ready.rows.map((x) => [x[2], x[4], x[5]])).toEqual([[2, 1044, '3 × 24 ft'], [4, null, '']]);
    expect(sec(r, 'UNRESOLVED: do not fabricate or order')!.table!.rows.map((x) => x[3])).toEqual(['No section entered']);
    expect(String(sec(r, 'structure')!.table!.rows[0]!.at(-1))).toBe('Approved: S-1');
  });

  it('a change after the approval takes the steel out of the ready schedule again', () => {
    const d = approve(pair());
    (d.entities.j as { removal: { widthMm: number } }).removal.widthMm -= 300;
    const r = make(d);
    expect(sec(r, 'Ready for fabrication')!.table).toBeUndefined();
    expect(sec(r, 'UNRESOLVED: do not fabricate or order')!.table!.rows.map((x) => x[3])).toContain('The design changed after the engineer’s approval');
  });

  it('welds: 8 joints × 2 × 6 in = 8 ft, never the cut length', () => {
    expect(sec(make(pair()), 'welding')!.table!.rows[0]!.slice(3, 5)).toEqual([8, 8]);
  });

  it('preliminary quantities are apart from what can be ordered', () => {
    const r = make(pair());
    const rows = sec(r, 'takeoff')!.table!.rows;
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.some((x) => /ENGINEERING/.test(String(x[4])))).toBe(false);
    expect(sec(r, 'Do not order yet: engineering outstanding')!.table!.rows.every((x) => /ENGINEERING/.test(String(x[4])))).toBe(true);
  });

  it('priced: 2 containers × $1,234 in the takeoff and the total; an item without a price says so, never $0', () => {
    const r = make(pair());
    expect(text(r)).toContain('$2,468.00');
    expect(text(r)).toContain('No price');
    expect(sec(r, 'costs')!.paragraphs![0]).toMatch(/^INCOMPLETE/);
    for (const s of r.sections) for (const row of s.table?.rows ?? []) row.forEach((c, i) => s.table!.columns[i]!.kind === 'money' && expect(c).not.toBe(0));
  });

  it('unpriced: no money anywhere, and no cost section', () => {
    const r = make(pair(), false);
    expect(sec(r, 'costs')).toBeUndefined();
    expect(text(r)).not.toMatch(/\$|No price/);
    expect(r.sections.every((s) => (s.table?.columns ?? []).every((c) => c.kind !== 'money'))).toBe(true);
  });

  it('a furnished sample with every design: all sections, each writer', () => {
    const d = sampleDesign('courtyard-six', at) ?? pair();
    d.roofing = starterRoofing();
    d.weatherproofing = starterWeatherproofing();
    const r = make(d);
    expect(r.sections.filter((s) => s.key).map((s) => s.key)).toEqual([...CONSTRUCTION_SECTIONS]);
    expect(sec(r, 'openings')!.table!.rows.length).toBe(Object.values(d.entities).filter((e) => e.kind === 'opening').length);
    expect(sec(r, 'roofing')!.table!.rows.length).toBeGreaterThan(0);
    for (const s of r.sections) for (const row of s.table?.rows ?? []) expect(row.length, s.heading).toBe(s.table!.columns.length);
    expect(strFromU8(unzipSync(toDocx(r, at))['word/document.xml']!)).toContain('Construction checklist');
    expect(Object.keys(unzipSync(toXlsx(r, at))).filter((k) => /sheet\d+\.xml$/.test(k)).length).toBeGreaterThan(8);
    expect(toCsv(sec(r, 'checklist')!.table!)).toContain('Final verification');
  });
});

describe('alternatives in the schedules', () => {
  it('one row each, with their own totals; the comparison stays in the unpriced version without money', () => {
    const d = pair();
    const smaller = JSON.parse(JSON.stringify(d)) as Design;
    delete smaller.entities.b;
    delete smaller.entities.j;
    smaller.structure!.members = {};
    smaller.structure!.connections = {};
    const i = { ...input(d), alternatives: [{ name: 'One box', design: smaller }] };
    const rows = sec(constructionReport(i, { prices: true, sections: ['alternatives'] }), 'alternatives')!.table!.rows;
    expect(rows.map((r) => [r[0], r[4]])).toEqual([['This design', 246_800], ['One box', 123_400]]);
    expect(sec(constructionReport(i, { prices: false, sections: ['alternatives'] }), 'alternatives')!.table!.columns.some((c) => c.kind === 'money')).toBe(false);
  });
});

describe('quote request for a trade', () => {
  it('has the trade’s quantities, blank price columns and no price of the owner; preliminary work is a budget figure only', () => {
    const i = input(pair());
    const trades = quoteTrades(i.takeoff);
    expect(trades).toContain('steel');
    for (const t of trades) {
      const r = quoteRequest(i, t);
      expect(text(r)).not.toMatch(/\$|1,234/);
      const n = r.sections.reduce((k, s) => k + (s.table?.rows.length ?? 0), 0);
      expect(n, t).toBe(i.takeoff.items.filter((x) => x.trade === t && (x.withWaste > 0 || x.gaps > 0)).length);
      for (const s of r.sections) for (const row of s.table?.rows ?? []) expect(row.slice(3, 5)).toEqual(['', '']);
    }
    expect(sec(quoteRequest(i, 'steel'), 'Budget figure only: engineering outstanding')).toBeTruthy();
  });

  it('build-ups: one mark each, every layer with how it is held, and a wall of its own by name', () => {
    const d: Design = { ...pair(), insulation: presetDesign('A') };
    d.insulation = { ...d.insulation!, faces: { a: { N: { framing: 'wood-stud', thicknessMm: 89, held: 'self-supporting' } } } };
    const r = make(d);
    const marks = sec(r, 'insulation')!.table!.rows;
    const layers = sec(r, 'Build-ups, layer by layer')!.table!.rows;
    expect(marks.map((x) => x[0])).toEqual(marks.map((_, i) => `BU${i + 1}`));
    expect(new Set(layers.map((x) => x[0]))).toEqual(new Set(marks.map((x) => x[0])));
    const own = marks.filter((x) => /framing of its own/.test(String(x[2])));
    expect(own.map((x) => x[3])).toEqual(['North, side N']);
    expect(marks.filter((x) => x[1] === own[0]![1]).length).toBe(2);
    const cavity = (mark: unknown) => layers.find((x) => x[0] === mark && /service cavity/.test(String(x[2])))!;
    expect(cavity(own[0]![0])[5]).toBe('not verified');
    expect(cavity(own[0]![0])[6]).toMatch(/what holds its top/);
    // the others are screwed to the steel as before, and it says so
    expect(cavity(marks.find((x) => x[1] === own[0]![1] && x !== own[0])![0]).slice(4, 6)).toEqual(['fastened into the container steel', 'FAILED']);
    // no wall is counted twice, and none is lost
    const survey = insulationSurvey(d);
    const sum = assemblySchedule(d).filter((b) => b.surface === 'exterior-wall').reduce((n, b) => n + b.areaMm2, 0);
    expect(sum / survey.areaIn['exterior-wall']).toBeCloseTo(1, 3);
    expect(sec(make(pair()), 'insulation')!.table).toBeUndefined();
  });
});
