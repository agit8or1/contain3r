import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import type { MatchResult } from '@contain3r/catalog';
import {
  bomReport,
  colName,
  sheetName,
  xmlText,
  csvText,
  toCsv,
  toDocx,
  toXlsx,
  type BomInput,
  type ReportDoc,
} from '../src/index.js';

/** Tag-balance well-formedness check (enough to catch broken writers; no DTDs or CDATA here). */
function wellFormed(xml: string): boolean {
  const body = xml.replace(/^<\?xml[^>]*\?>\s*/, '');
  const stack: string[] = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g)) {
    if (m[4]) continue;
    if (m[1]) {
      if (stack.pop() !== m[2]) return false;
    } else stack.push(m[2]!);
  }
  // every < must belong to a tag
  const stripped = body.replace(/<\/?[A-Za-z_][\w:.-]*(?:\s+[\w:.-]+="[^"<]*")*\s*\/?>/g, '');
  return stack.length === 0 && !stripped.includes('<');
}

const at = new Date('2026-12-15T12:00:00Z');
const opt = (
  o: Partial<NonNullable<MatchResult['approved']>>,
): NonNullable<MatchResult['approved']> & { supplierName?: string } => ({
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
  ...o,
});
const match = (
  itemKey: string,
  status: MatchResult['status'],
  approved: MatchResult['approved'],
  extra: Partial<MatchResult> = {},
): MatchResult => ({
  itemKey,
  label: itemKey,
  unit: 'sf',
  quantity: 0,
  status,
  categories: [],
  approved,
  recommended: null,
  options: [],
  candidates: 0,
  ...extra,
});
const input: BomInput = {
  project: { name: 'Test <house> & "co"', revision: 42, appVersion: '0.10.0-dev', build: 'Build 21' },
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
      itemKey: 'paint.interior',
      label: 'Interior paint',
      unit: 'gal',
      required: 4.2,
      withWaste: 5,
      confidence: 'derived',
      gaps: 1,
      trade: 'finishes',
      csi: '09 91 00',
    },
    {
      itemKey: 'framing.stud',
      label: 'Steel studs',
      unit: 'ea',
      required: 80,
      withWaste: 88,
      confidence: 'preliminary-engineering',
      gaps: 0,
      trade: 'framing',
      csi: '05 40 00',
    },
    {
      itemKey: 'measure.wall-skin',
      label: 'Exposed wall skin',
      unit: 'sf',
      required: 470,
      withWaste: 470,
      confidence: 'measured',
      gaps: 0,
      trade: 'exterior',
      csi: '',
    },
    {
      itemKey: 'roof.coating',
      label: 'Roof coating',
      unit: 'sf',
      required: 0,
      withWaste: 0,
      confidence: 'derived',
      gaps: 1,
      trade: 'roofing',
      csi: '07 56 00',
    },
  ],
  matches: [
    match('drywall.gypsum-board', 'approved', opt({})),
    match(
      'paint.interior',
      'approved-problem',
      opt({
        productName: 'Paint',
        productId: 'p2',
        offerId: 'o2',
        extendedCents: null,
        packPriceCents: null,
        price: null,
        gaps: ['no current price'],
      }),
      { approvedProblem: 'The approved product has no current price.' },
    ),
    match('framing.stud', 'engineering', null, { reason: 'Engineering-dependent' }),
    match('measure.wall-skin', 'not-matchable', null, { reason: 'A measurement used by other lines, not a product.' }),
  ],
};

describe('bill of materials', () => {
  it('lists every item, never drops or zeroes unpriced lines, separates gaps and engineering items', () => {
    const doc = bomReport(input, { group: 'trade', prices: true, form: 'detailed' });
    const bom = doc.sections.find((s) => s.heading === 'Bill of materials')!.table!;
    expect(bom.rows).toHaveLength(5);
    const ext = bom.columns.findIndex((c) => c.key === 'ext');
    const status = bom.columns.findIndex((c) => c.key === 'status');
    const supplier = bom.columns.findIndex((c) => c.key === 'supplier');
    expect(bom.rows.map((r) => [r[0], r[1], r[ext], r[status]])).toEqual([
      ['drywall', 'Gypsum board', 26_000, 'approved'],
      ['exterior', 'Exposed wall skin', 'n/a', 'chosen per opening / not a product'],
      ['finishes', 'Interior paint', null, 'approved — check'],
      ['framing', 'Steel studs', null, 'engineering required'],
      ['roofing', 'Roof coating', null, 'no quantity (see Missing quantities)'],
    ]);
    expect(bom.rows[0]![supplier]).toBe('Synthetic Board Supply (test)');
    expect(bom.columns[ext]!.empty).toBe('No price');
    expect(bom.total![ext]).toBe(26_000);
    // the measurement line is not a product: not counted, not "missing a price"
    expect(bom.total![0]).toBe('Priced lines (1 of 4)');
    const missing = doc.sections.find((s) => s.heading === 'Missing prices')!.table!;
    expect(missing.rows.map((r) => [r[0], r[3]])).toEqual([
      ['Interior paint', 'The approved product has no current price.'],
      ['Steel studs', 'Engineering-dependent'],
      ['Roof coating', 'No quantity yet (see Missing quantities).'],
    ]);
    expect(doc.sections.find((s) => s.heading === 'Missing quantities')!.table!.rows).toEqual([
      ['Interior paint', 1, 5, 'gal'],
      ['Roof coating', 1, 0, 'sf'],
    ]);
    expect(doc.sections.find((s) => s.heading === 'Engineering-dependent items')!.table!.rows[0]![0]).toBe(
      'Steel studs',
    );
    expect(doc.sections[0]!.paragraphs!.join(' ')).toMatch(
      /Priced lines total \$260\.00 \(1 of 4 product lines\)\. 3 lines have no price and are listed under "Missing prices"; the total is incomplete\./,
    );
    const sub = doc.sections.find((s) => s.heading === 'Subtotals by trade')!.table!;
    expect(sub.rows).toEqual([
      ['drywall', 1, 1, 26_000, 'yes'],
      ['finishes', 1, 0, null, 'no'],
      ['framing', 1, 0, null, 'no'],
      ['roofing', 1, 0, null, 'no'],
    ]);
  });

  it('when every product line is priced the summary says so', () => {
    const doc = bomReport(
      { ...input, items: input.items.slice(0, 1), matches: input.matches!.slice(0, 1) },
      { group: 'none', prices: true, form: 'condensed' },
    );
    expect(doc.sections[0]!.paragraphs![1]).toBe(
      'Priced lines total $260.00 (1 of 1 product lines). Every product line is priced.',
    );
    expect(doc.sections.find((s) => s.heading === 'Missing prices')!.paragraphs).toEqual(['Every line has a price.']);
  });

  it('RFQ form has no prices anywhere; supplier grouping puts unselected last', () => {
    const doc = bomReport(input, { group: 'supplier', prices: false, form: 'condensed' });
    const flat = JSON.stringify(doc);
    expect(flat).not.toMatch(/\$|260|Unit price|Extended|Missing prices/);
    expect(doc.title).toBe('Bill of materials — request for quotation');
    const bom = doc.sections.find((s) => s.heading === 'Bill of materials')!.table!;
    expect(bom.rows.map((r) => [r[0], r[1]])).toEqual([
      ['Synthetic Board Supply (test)', 'Gypsum board'],
      ['Synthetic Board Supply (test)', 'Interior paint'],
      ['Not selected', 'Exposed wall skin'],
      ['Not selected', 'Roof coating'],
      ['Not selected', 'Steel studs'],
    ]);
  });

  it('without matching results it says products were not checked', () => {
    const doc = bomReport({ ...input, matches: undefined }, { group: 'none', prices: true, form: 'condensed' });
    expect(doc.sections[0]!.paragraphs![0]).toMatch(/products not checked/);
    expect(doc.sections.find((s) => s.heading === 'Bill of materials')!.table!.rows[0]).toContain('Not selected');
  });
});

describe('writers', () => {
  const doc: ReportDoc = bomReport(input, { group: 'trade', prices: true, form: 'detailed' });

  it('xlsx: valid package, numeric money cells in dollars, "No price" text, escaped strings', () => {
    const files = unzipSync(toXlsx(doc, at));
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        '[Content_Types].xml',
        '_rels/.rels',
        'xl/workbook.xml',
        'xl/styles.xml',
        'xl/worksheets/sheet1.xml',
        'docProps/core.xml',
      ]),
    );
    for (const [n, b] of Object.entries(files)) expect(wellFormed(strFromU8(b)), n).toBe(true);
    const wb = strFromU8(files['xl/workbook.xml']!);
    expect([...wb.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])).toEqual([
      'Summary',
      'Bill of materials',
      'Subtotals by trade',
      'Missing prices',
      'Missing quantities',
      'Engineering-dependent items',
    ]);
    const bom = strFromU8(files['xl/worksheets/sheet2.xml']!);
    expect(bom).toContain('<v>260</v>'); // $260.00 as a number with the currency format
    expect(bom).toContain('<t xml:space="preserve">No price</t>');
    expect(bom).toContain('state="frozen"');
    // the total row: label, the priced sum, and blanks (no placeholder text)
    const last = bom.slice(bom.lastIndexOf('<row '));
    expect(last).toContain('Priced lines (1 of 4)');
    expect(last).toContain('<v>260</v>');
    expect(last).not.toMatch(/No price|gap/);
    const sum = strFromU8(files['xl/worksheets/sheet1.xml']!);
    expect(sum).toContain('Test &lt;house&gt; &amp; &quot;co&quot;');
    // every sheet's rels/content-type entry exists
    const ct = strFromU8(files['[Content_Types].xml']!);
    for (let i = 1; i <= 6; i++) expect(ct).toContain(`/xl/worksheets/sheet${i}.xml`);
  });

  it('docx: valid package with real headings, tables with repeated header rows and a page footer', () => {
    const files = unzipSync(toDocx(doc, at));
    for (const [n, b] of Object.entries(files)) expect(wellFormed(strFromU8(b)), n).toBe(true);
    const d = strFromU8(files['word/document.xml']!);
    expect(d.match(/<w:pStyle w:val="Heading1"\/>/g)!.length).toBe(doc.sections.length);
    expect(d).toContain('<w:tblHeader/>');
    expect(d).toContain('$260.00');
    expect(d).toContain('No price');
    expect(d).toContain('Test &lt;house&gt; &amp; &quot;co&quot;');
    expect(strFromU8(files['word/footer1.xml']!)).toContain(' PAGE ');
  });

  it('csv: quoted fields, dollars, formula injection neutralised', () => {
    const csv = toCsv({
      columns: [
        { key: 'a', label: 'Item', kind: 'text' },
        { key: 'b', label: 'Extended', kind: 'money', empty: 'No price' },
      ],
      rows: [
        ['Board, 1/2 "regular"', 26_000],
        ['=HYPERLINK("x")', null],
      ],
      total: ['Total', 26_000],
    });
    expect(csv).toBe(
      'Item,Extended\r\n"Board, 1/2 ""regular""",260.00\r\n"\'=HYPERLINK(""x"")",No price\r\nTotal,260.00\r\n',
    );
  });

  it('csv rounds quantities to 2 decimals', () => {
    for (const x of ['=1+1', '+1', '@x', '\t=1', '\r=1', '-cmd']) expect(csvText(x).replace(/^"/, '')[0], JSON.stringify(x)).toBe("'");
    expect([csvText('-5.25'), csvText('Roof')]).toEqual(['-5.25', 'Roof']);
    expect(toCsv({ columns: [{ key: 'q', label: 'Qty', kind: 'quantity' }], rows: [[287.16280974228613], [5]] })).toBe(
      'Qty\r\n287.16\r\n5\r\n',
    );
  });

  it('xmlText drops characters XML cannot carry and escapes markup', () => {
    expect(xmlText('a\u0001b\tc\uFFFEd<&>"')).toBe('ab\tcd&lt;&amp;&gt;&quot;');
  });

  it('helpers: column letters and Excel-safe unique sheet names', () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(colName)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
    const used = new Set<string>();
    expect(sheetName('Costs: [by] supplier/phase? and a very long tail', used)).toBe('Costs   by  supplier phase  and');
    expect(sheetName('Summary', used)).toBe('Summary');
    expect(sheetName('summary', used)).toBe('summary 2');
  });
});
