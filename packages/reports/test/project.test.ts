import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import type { MatchResult } from '@contain3r/catalog';
import {
  CHECKS_NOT_APPROVAL,
  FINISHES_NOT_PRODUCTS,
  PROJECT_SECTIONS,
  REPORT_PLANNING_NOTE,
  contentsEntries,
  projectReport,
  toDocx,
  toXlsx,
  type ProjectReportInput,
} from '../src/index.js';

const at = new Date('2026-12-16T12:00:00Z');
const approved = {
  productId: 'p1',
  productName: 'Synthetic 1/2 in board',
  manufacturer: 'Synthetic Gypsum (test)',
  model: 'SG-1',
  offerId: 'o1',
  supplierId: 's1',
  supplierSku: 'SKU-1',
  supplierName: 'Synthetic Board Supply (test)',
  preferred: false,
  eligible: true,
  requirement: 'meets',
  checks: [],
  sellUnit: 'ea',
  packs: 20,
  purchased: 640,
  overage: 8,
  packPriceCents: 1_300,
  extendedCents: 26_000,
  price: {
    basis: 'user',
    text: '$13.00',
    source: 'user',
    sourceLabel: 'User-entered price',
    rank: 7,
    stale: false,
    observationId: 'ob1',
    observedAt: '2026-12-14T00:00:00Z',
  },
  gaps: [],
  steps: [],
} as unknown as NonNullable<MatchResult['approved']>;

const base: ProjectReportInput = {
  project: { name: 'Two-storey test house', revision: 7, appVersion: '0.10.0-dev', build: 'Build 23' },
  at,
  items: [
    {
      itemKey: 'drywall.gypsum-board',
      label: 'Gypsum board',
      unit: 'sf',
      required: 600,
      withWaste: 632,
      confidence: 'measured',
      gaps: 0,
      trade: 'drywall',
      csi: '09 29 00',
    },
    {
      itemKey: 'foundation.pier',
      label: 'Concrete piers',
      unit: 'ea',
      required: 8,
      withWaste: 8,
      confidence: 'preliminary-engineering',
      gaps: 0,
      trade: 'foundation',
      csi: '03 30 00',
    },
    {
      itemKey: 'paint.interior',
      label: 'Interior paint',
      unit: 'gal',
      required: 4,
      withWaste: 5,
      confidence: 'derived',
      gaps: 1,
      trade: 'finishes',
      csi: '09 91 00',
    },
  ],
  matches: [
    {
      itemKey: 'drywall.gypsum-board',
      label: 'Gypsum board',
      unit: 'sf',
      quantity: 632,
      status: 'approved',
      categories: [],
      approved,
      recommended: null,
      options: [],
      candidates: 1,
    },
    {
      itemKey: 'paint.interior',
      label: 'Interior paint',
      unit: 'gal',
      quantity: 5,
      status: 'no-priced-candidate',
      categories: [],
      approved: null,
      recommended: null,
      options: [],
      candidates: 1,
    },
  ] as MatchResult[],
  facts: {
    levels: [
      { name: 'Ground', elevation: "0'", containers: 2, footprint: '640 sf', rooms: 3 },
      { name: 'Upper', elevation: '9\' 6"', containers: 1, footprint: '320 sf', rooms: 1 },
    ],
    containerTypes: [
      { label: '40 ft high cube', count: 2 },
      { label: '20 ft standard', count: 1 },
    ],
    totals: {
      containers: 3,
      doors: 2,
      windows: 4,
      rooms: 4,
      footprint: '960 sf',
      netInterior: '880 sf',
      interiorWall: '24\' 0"',
    },
    units: 'imperial',
  },
  checks: [
    { severity: 'warning', level: 'Upper', message: 'Upper container bears on one corner only.', engineering: true },
    { severity: 'error', level: 'Ground', message: 'Containers A and B overlap.', engineering: false },
  ],
  drawings: [
    { ref: 'plan-1', caption: 'Ground — plan, scale 1/4" = 1\'-0"' },
    { ref: 'plan-2', caption: 'Upper — plan, scale 1/4" = 1\'-0"' },
    { ref: 'view-3d', caption: '3D view (illustration, not to scale)' },
  ],
  finishes: [
    { level: 'Ground', surface: 'Exterior walls', finish: 'Painted container steel', colour: '#336699', paintable: true, items: [{ name: '40 ft high cube', count: 2 }], chosen: true },
    { level: 'Ground', surface: 'Floor', finish: 'Plywood', colour: '', paintable: false, items: [{ name: '40 ft high cube', count: 2 }, { name: 'Kitchen', count: 1 }], chosen: false },
    { level: 'Upper', surface: 'Roof', finish: 'Painted container steel', colour: '', paintable: true, items: [{ name: '20 ft standard', count: 1 }], chosen: false },
  ],
};

const section = (doc: ReturnType<typeof projectReport>, key: string) => doc.sections.find((s) => s.key === key);

describe('projectReport', () => {
  it('lists the finish schedule as given, with its source and no price', () => {
    const doc = projectReport(base, { group: 'trade', prices: true });
    const s = section(doc, 'finishes')!;
    expect(s.heading).toBe('Finish schedule');
    expect(s.paragraphs![0]).toBe('1 row chosen in the design, 2 rows with the default the 3D view draws.');
    expect(s.paragraphs).toContain(FINISHES_NOT_PRODUCTS);
    expect(s.table!.columns.map((c) => c.kind)).not.toContain('money');
    expect(s.table!.rows).toEqual([
      ['Ground', 'Exterior walls', 'Painted container steel', '#336699', '40 ft high cube ×2', 2, 'chosen'],
      ['Ground', 'Floor', 'Plywood', '—', '40 ft high cube ×2, Kitchen', 3, 'default'],
      ['Upper', 'Roof', 'Painted container steel', 'default', '20 ft standard', 1, 'default'],
    ]);
    // left out when the caller gives no schedule, or when the section is not wanted
    expect(section(projectReport({ ...base, finishes: undefined }, { group: 'trade', prices: true }), 'finishes')).toBeUndefined();
    expect(section(projectReport(base, { group: 'trade', prices: true, sections: ['summary'] }), 'finishes')).toBeUndefined();
    const none = projectReport({ ...base, finishes: base.finishes!.map((r) => ({ ...r, chosen: false })) }, { group: 'trade', prices: true });
    expect(section(none, 'finishes')!.paragraphs![0]).toMatch(/^No finishes have been chosen yet/);
  });

  it('has a cover with the planning and screening notices, contents, and every section in order', () => {
    const doc = projectReport(base, { group: 'trade', prices: true });
    expect(doc.title).toBe('Project report');
    expect(doc.cover?.notice).toContain(REPORT_PLANNING_NOTE);
    expect(doc.cover?.notice).toContain(CHECKS_NOT_APPROVAL);
    expect(doc.contents).toBe(true);
    expect(doc.sections.filter((s) => (s.level ?? 1) === 1).map((s) => s.key)).toEqual([...PROJECT_SECTIONS]);
    expect(doc.meta.some(([k]) => k === 'Grouping')).toBe(false);
    expect(doc.meta).toContainEqual(['Design revision', '7']);
  });

  it('summarises levels, container types and areas as given (nothing computed or invented)', () => {
    const doc = projectReport(base, { group: 'trade', prices: true });
    const s = section(doc, 'summary')!;
    expect(s.paragraphs![0]).toBe('3 containers on 2 levels, 960 sf of container footprint (all levels), 4 rooms.');
    expect(s.table!.rows).toContainEqual(['Net interior area of rooms (unverified)', '880 sf']);
    expect(section(doc, 'levels')!.table!.rows).toEqual([
      ['Ground', "0'", 2, '640 sf', 3],
      ['Upper', '9\' 6"', 1, '320 sf', 1],
    ]);
    expect(section(doc, 'container-types')!.table!.rows).toEqual([
      ['40 ft high cube', 2],
      ['20 ft standard', 1],
    ]);
    const status = section(doc, 'status')!.table!.rows;
    expect(status).toContainEqual(['Design checks', '1 error, 1 warning, 1 need engineering']);
    expect(status).toContainEqual(['Quantity gaps', '1']);
    expect(status).toContainEqual(['Engineering-dependent items', '1']);
  });

  it('lists design checks errors first and says they are not a code review or permit approval', () => {
    const s = section(projectReport(base, { group: 'trade', prices: true }), 'checks')!;
    expect(s.table!.rows.map((r) => r[0])).toEqual(['error', 'warning']);
    expect(s.table!.rows[1]![3]).toBe('required');
    expect(s.paragraphs).toContain(CHECKS_NOT_APPROVAL);
    const none = section(projectReport({ ...base, checks: [] }, { group: 'trade', prices: true }), 'checks')!;
    expect(none.paragraphs![0]).toBe('The design checks found no problems.');
    expect(none.table).toBeUndefined();
  });

  it('cost summary uses only recorded prices and says the total is incomplete', () => {
    const doc = projectReport(base, { group: 'trade', prices: true });
    const c = section(doc, 'costs')!;
    expect(c.paragraphs!.join(' ')).toContain('Priced lines total $260.00 (1 of 3 product lines)');
    expect(c.paragraphs!.join(' ')).toContain('the total is incomplete');
    expect(section(doc, 'subtotals')!.level).toBe(2);
    // unpriced lines stay "No price" (null), never 0
    const bom = section(doc, 'bom')!.table!;
    const ext = bom.columns.findIndex((x) => x.key === 'ext');
    const paint = bom.rows.find((r) => r.includes('Interior paint'))!;
    expect(paint[ext]).toBeNull();
    expect(bom.columns[ext]!.empty).toBe('No price');
    expect(section(doc, 'missing-prices')!.level).toBe(2);
    expect(section(doc, 'engineering')!.table!.rows).toEqual([['Concrete piers', 8, 'ea']]);
  });

  it('without prices: no cost summary and no price column', () => {
    const doc = projectReport(base, { group: 'trade', prices: false });
    expect(section(doc, 'costs')).toBeUndefined();
    expect(section(doc, 'bom')!.table!.columns.some((c) => c.kind === 'money')).toBe(false);
  });

  it('drawings section carries the figures; sections can be left out', () => {
    const doc = projectReport(base, { group: 'trade', prices: true, sections: ['drawings', 'method'] });
    expect(doc.sections.map((s) => s.key)).toEqual(['drawings', 'method']);
    expect(section(doc, 'drawings')!.figures!.map((f) => f.ref)).toEqual(['plan-1', 'plan-2', 'view-3d']);
    // method starts its own page when the bill of materials is not before it
    expect(section(doc, 'method')!.pageBreak).toBe(true);
    expect(section(doc, 'method')!.paragraphs!.at(-1)).toBe(REPORT_PLANNING_NOTE);
    const empty = projectReport({ ...base, drawings: [] }, { group: 'trade', prices: true, sections: ['drawings'] });
    expect(empty.sections[0]!.paragraphs).toEqual(['No drawing could be made for this design.']);
  });

  it('contents entries list sections and figures in document order', () => {
    const doc = projectReport(base, { group: 'trade', prices: true, sections: ['summary', 'drawings'] });
    expect(contentsEntries(doc).map((e) => [e.level, e.text])).toEqual([
      [1, 'Project summary'],
      [2, 'Levels'],
      [2, 'Containers by type'],
      [2, 'Estimate status'],
      [1, 'Drawing sheets'],
      [3, 'Ground — plan, scale 1/4" = 1\'-0"'],
      [3, 'Upper — plan, scale 1/4" = 1\'-0"'],
      [3, '3D view (illustration, not to scale)'],
    ]);
  });
});

// 1×1 PNG
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);

describe('project report writers', () => {
  const doc = projectReport(base, { group: 'trade', prices: true });

  it('DOCX: cover notice, contents field, page breaks, embedded drawings and a note for missing ones', () => {
    const files = unzipSync(
      toDocx(doc, at, new Map([['plan-1', { data: PNG, type: 'png', widthPx: 2, heightPx: 1 }]])),
    );
    const xml = strFromU8(files['word/document.xml']!);
    expect(xml).toContain('<w:pStyle w:val="Notice"/>');
    expect(xml).toContain('TOC \\o "1-3" \\h \\z \\u');
    expect(xml).toContain('<w:pStyle w:val="TOC3"/>');
    expect(xml.match(/<w:fldChar w:fldCharType="begin"/g)!.length).toBe(1);
    expect(xml).toContain('<w:pageBreakBefore/>');
    expect(xml).toContain('r:embed="rIdFig1"');
    // 2:1 image fitted to the page width (9.8 in)
    expect(xml).toContain(`<wp:extent cx="${(15840 - 2 * 864) * 635}" cy="${((15840 - 2 * 864) * 635) / 2}"/>`);
    expect(xml.match(/This drawing is in the PDF version of the report\./g)!.length).toBe(2);
    expect(files['word/media/figure1.png']).toEqual(PNG);
    expect(strFromU8(files['word/_rels/document.xml.rels']!)).toContain('Target="media/figure1.png"');
    expect(strFromU8(files['[Content_Types].xml']!)).toContain('<Default Extension="png" ContentType="image/png"/>');
    expect(strFromU8(files['word/settings.xml']!)).toContain('<w:updateFields w:val="true"/>');
  });

  it('DOCX without contents does not ask Word to update fields', () => {
    const files = unzipSync(toDocx({ ...doc, contents: false, cover: undefined }, at));
    expect(strFromU8(files['word/settings.xml']!)).not.toContain('updateFields');
    expect(Object.keys(files).some((k) => k.startsWith('word/media/'))).toBe(false);
  });

  it('XLSX names the drawings and carries the notice', () => {
    const files = unzipSync(toXlsx(doc, at));
    const summary = strFromU8(files['xl/worksheets/sheet1.xml']!);
    expect(summary).toContain('Drawings (in the PDF and Word versions): Ground');
    expect(summary).toContain('Notice');
  });
});

describe('project report: contractors (owner request 2026-12-18)', () => {
  const contractors = {
    rows: [
      { trade: 'Electrical', contractor: 'Synthetic Electric', basis: 'quote' as const, amountCents: 1_850_000, date: '2026-12-01', expires: '2027-01-31', expired: false, included: true, includesMaterials: false, overlapCents: 0 },
      { trade: 'Plumbing', scope: 'Rough-in and fixtures', basis: 'estimate' as const, amountCents: 900_000, expired: false, included: true, includesMaterials: true, overlapCents: 28_000 },
      { trade: 'Roofing', basis: 'quote' as const, amountCents: null, expired: false, included: true, includesMaterials: false, overlapCents: 0 },
    ],
    includedCents: 2_750_000,
    quotedCents: 1_850_000,
    estimatedCents: 900_000,
    includedUnpriced: 1,
    materialsCents: 1_000_000,
  };
  it('a Contractors subsection under the cost summary: totals, the project total and the double count', () => {
    const doc = projectReport({ ...base, contractors }, { group: 'trade', prices: true });
    const s = section(doc, 'contractors')!;
    expect(s.level).toBe(2);
    // $18,500 + $9,000 = $27,500; + approved products $10,000 = $37,500
    expect(s.paragraphs![0]).toContain('$27,500.00');
    expect(s.paragraphs![0]).toContain('1 line not priced');
    expect(s.paragraphs![1]).toContain('= $37,500.00');
    expect(s.paragraphs![1]).toContain('counted twice');
    expect(s.table!.rows[1]).toEqual(['Plumbing', '', 'Rough-in and fixtures; includes materials', 'owner estimate', '', 900_000, 'yes', 28_000]);
    expect(s.table!.rows[2]![5]).toBeNull();
    // after the other cost parts, before the drawings
    const keys = doc.sections.map((x) => x.key);
    expect(keys.indexOf('contractors')).toBeGreaterThan(keys.indexOf('costs'));
    expect(keys.indexOf('contractors')).toBeLessThan(keys.indexOf('drawings'));
  });
  it('left out without contractors or without prices', () => {
    expect(section(projectReport(base, { group: 'trade', prices: true }), 'contractors')).toBeUndefined();
    expect(section(projectReport({ ...base, contractors }, { group: 'trade', prices: false }), 'contractors')).toBeUndefined();
  });
});
