import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import type { DeliveredCost, MatchResult, SupplierTerms } from '@contain3r/catalog';
import {
  deliveryText,
  shoppingReport,
  shoppingSuppliers,
  toCsv,
  toDocx,
  toXlsx,
  type ShoppingInput,
} from '../src/index.js';

const at = new Date('2026-12-16T12:00:00Z');
type Opt = NonNullable<MatchResult['approved']> & { supplierName: string };
const opt = (o: Partial<Opt>): Opt => ({
  productId: 'p1',
  productName: 'Synthetic 1/2 in board',
  manufacturer: 'Synthetic Gypsum (test)',
  model: 'SG-1',
  offerId: 'o1',
  supplierId: 'sA',
  supplierName: 'Alpha Supply (test)',
  supplierSku: 'A-1',
  url: 'https://example.test/p/a-1',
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
  price: null,
  gaps: [],
  steps: [],
  ...o,
});
const res = (
  itemKey: string,
  label: string,
  status: MatchResult['status'],
  approved: Opt | null,
  quantity = 632,
  unit: MatchResult['unit'] = 'sf',
  extra: Partial<MatchResult> = {},
): MatchResult => ({
  itemKey,
  label,
  unit,
  quantity,
  status,
  categories: [],
  approved,
  recommended: null,
  options: [],
  candidates: 0,
  ...extra,
});
const terms: SupplierTerms[] = [
  {
    supplierId: 'sA',
    supplierName: 'Alpha Supply (test)',
    taxDelivery: false,
    delivery: {
      id: 'd',
      supplierId: 'sA',
      feeCents: 5_000,
      freeOverCents: 100_000,
      leadTimeDays: 2,
      basis: 'user',
      observedAt: '2026-12-10T00:00:00Z',
      source: { kind: 'user', ref: 'counter', at: '2026-12-10T00:00:00Z' },
    } as never,
  },
  { supplierId: 'sB', supplierName: 'Beta Lumber (test)', taxDelivery: false, delivery: null },
];
const delivered = {
  orders: [
    {
      supplierId: 'sA',
      supplierName: 'Alpha Supply (test)',
      itemKeys: ['drywall.gypsum-board'],
      leadTimeDays: 2,
      subtotalCents: 26_000,
      deliveryCents: 5_000,
      taxCents: 1_950,
      totalCents: 32_950,
      gaps: [],
      notes: [],
    },
    {
      supplierId: 'sB',
      supplierName: 'Beta Lumber (test)',
      itemKeys: ['framing.furring'],
      leadTimeDays: null,
      subtotalCents: null,
      deliveryCents: null,
      taxCents: null,
      totalCents: null,
      gaps: [{ kind: 'no-current-price', message: 'some lines have no current price' }],
      notes: [],
    },
  ],
} as unknown as DeliveredCost;
const input: ShoppingInput = {
  project: { name: 'Test house', revision: 7, appVersion: '0.10.0-dev' },
  at,
  matches: [
    res('drywall.gypsum-board', 'Gypsum board', 'approved', opt({})),
    res(
      'framing.furring',
      'Furring strips',
      'approved-problem',
      opt({
        supplierId: 'sB',
        supplierName: 'Beta Lumber (test)',
        productName: 'Furring 1x3',
        model: undefined,
        supplierSku: undefined,
        url: undefined,
        packs: 40,
        sellUnit: 'ea',
        purchased: null,
        extendedCents: null,
        packPriceCents: null,
      }),
      316,
      'lf',
      { approvedProblem: 'The approved product has no current price.' },
    ),
    res('paint.interior', 'Interior paint', 'no-candidates', null, 1149, 'sf', {
      reason: 'No catalog product is offered yet.',
    }),
    res('measure.skin', 'Wall skin', 'not-matchable', null, 470),
  ],
  terms,
  contacts: [
    {
      supplierId: 'sA',
      website: 'https://alpha.example.test',
      locations: [{ name: 'Alpha Jacksonville', address: '1 Main St', zip: '32202' }],
    },
  ],
  delivered,
  zip: '32202',
  pickup: false,
};

describe('shopping lists', () => {
  it('one section per supplier with website, branch, delivery terms, order total, links and tick boxes', () => {
    const doc = shoppingReport(input, { kind: 'list', prices: true });
    expect(doc.title).toBe('Shopping list');
    expect(doc.sections.map((s) => s.heading)).toEqual([
      'Alpha Supply (test)',
      'Beta Lumber (test)',
      'No product chosen yet',
    ]);
    const a = doc.sections[0]!;
    expect(a.paragraphs).toEqual([
      'Website: https://alpha.example.test',
      'Branch: Alpha Jacksonville, 1 Main St, 32202',
      'Delivery: $50.00 delivery, free over $1,000.00, 2 days lead time (noted 2026-12-10).',
      'Order total $329.50 (materials $260.00, delivery $50.00, tax $19.50).',
    ]);
    const cols = a.table!.columns.map((c) => c.key);
    expect(cols).toEqual(['item', 'product', 'model', 'sku', 'qty', 'covers', 'pack', 'ext', 'link', 'bought', 'recv']);
    expect(a.table!.rows[0]).toEqual([
      'Gypsum board',
      'Synthetic Gypsum (test) · Synthetic 1/2 in board',
      'SG-1',
      'A-1',
      '20 × ea',
      '640 sf (need 632)',
      1_300,
      26_000,
      'https://example.test/p/a-1',
      null,
      null,
    ]);
    expect(a.table!.total![7]).toBe(26_000);
    const b = doc.sections[1]!;
    expect(b.paragraphs).toEqual([
      'Delivery: no delivery terms recorded for this supplier: ask for a delivery price.',
      'Order total incomplete: some lines have no current price.',
      'Check before buying: Furring strips: The approved product has no current price.',
    ]);
    expect(b.table!.rows[0]!.slice(4, 9)).toEqual(['40 × ea', 'need 316 lf', null, null, null]);
    // the measurement line is not listed; the unselected product line is
    expect(doc.sections[2]!.table!.rows).toEqual([
      ['Interior paint', 1149, 'sf', 'No catalog product is offered yet.'],
    ]);
    expect(doc.footer).toMatch(/Nothing has been ordered/);
  });

  it('one supplier only; pickup; without prices', () => {
    const doc = shoppingReport({ ...input, pickup: true }, { kind: 'list', prices: false, supplierId: 'sB' });
    expect(doc.title).toBe('Shopping list — Beta Lumber (test)');
    expect(doc.sections.map((s) => s.heading)).toEqual(['Beta Lumber (test)']);
    expect(doc.sections[0]!.paragraphs![0]).toBe('Fulfilment: pickup (no delivery).');
    expect(JSON.stringify(doc)).not.toMatch(/\$|Unit price|Extended|Order total/);
  });

  it('request for quotation: no prices anywhere, blank columns for the supplier, request text', () => {
    const doc = shoppingReport(input, { kind: 'rfq', prices: true });
    const flat = JSON.stringify(doc);
    expect(flat).not.toMatch(/\$|26000|1300|Order total|Purchased/);
    expect(doc.title).toBe('Request for quotation');
    const a = doc.sections[0]!;
    expect(a.paragraphs![0]).toMatch(/^Please quote the items below for delivery to ZIP 32202\. .*revision 7/);
    expect(a.table!.columns.map((c) => c.label)).toEqual([
      'For',
      'Product',
      'Model',
      'SKU',
      'Buy',
      'Covers',
      'Your unit price',
      'Available',
      'Lead time',
    ]);
    expect(a.table!.rows[0]!.slice(6)).toEqual([null, null, null]);
    expect(doc.sections[2]!.paragraphs![0]).toMatch(/Also quote these/);
  });

  it('stock reports that need a look are listed per supplier, never in a request for quotation', () => {
    const short = { status: 'in-stock', level: 'problem', covers: 'no', stale: false, qty: 12, text: 'In stock: 12 available for 20 needed (8 short) (reported 2026-12-16)' } as const;
    const ok = { status: 'in-stock', level: 'ok', covers: 'yes', stale: false, qty: 50, text: 'In stock: 50 available for 40 needed (reported 2026-12-16)' } as const;
    const m = [
      res('drywall.gypsum-board', 'Gypsum board', 'approved', opt({ availability: short })),
      res('framing.furring', 'Furring strips', 'approved', opt({ supplierId: 'sB', supplierName: 'Beta Lumber (test)', availability: ok }), 316, 'lf'),
    ];
    const doc = shoppingReport({ ...input, matches: m }, { kind: 'list', prices: true });
    expect(doc.sections[0]!.paragraphs).toContain('Stock: Gypsum board: In stock: 12 available for 20 needed (8 short) (reported 2026-12-16).');
    expect(JSON.stringify(doc.sections[1])).not.toMatch(/Stock:/);
    expect(JSON.stringify(shoppingReport({ ...input, matches: m }, { kind: 'rfq', prices: false }))).not.toMatch(/Stock:|short/);
  });

  it('nothing approved: says so', () => {
    const doc = shoppingReport(
      { ...input, matches: input.matches.filter((m) => !m.approved) },
      { kind: 'list', prices: true },
    );
    expect(doc.sections[0]!.heading).toBe('Nothing to list');
    expect(shoppingSuppliers([], terms)).toEqual([]);
  });

  it('writers: tick boxes in Word, blank in Excel and CSV; links as text', () => {
    const doc = shoppingReport(input, { kind: 'list', prices: true });
    const d = strFromU8(unzipSync(toDocx(doc, at))['word/document.xml']!);
    expect(d.match(/☐/g)!.length).toBe(4); // 2 lines × purchased/received
    expect(d).toContain('https://example.test/p/a-1');
    const x = strFromU8(unzipSync(toXlsx(doc, at))['xl/worksheets/sheet2.xml']!);
    expect(x).not.toContain('☐');
    expect(x).toContain('https://example.test/p/a-1');
    expect(toCsv(doc.sections[0]!.table!).split('\r\n')[1]).toBe(
      'Gypsum board,Synthetic Gypsum (test) · Synthetic 1/2 in board,SG-1,A-1,20 × ea,640 sf (need 632),13.00,260.00,https://example.test/p/a-1,,',
    );
  });

  it('delivery text for quotes shows validity', () => {
    expect(
      deliveryText(
        {
          ...terms[0]!,
          delivery: {
            ...terms[0]!.delivery!,
            basis: 'quote',
            expiresAt: '2027-01-10T00:00:00Z',
            freeOverCents: undefined,
          } as never,
        },
        false,
      ),
    ).toBe('Delivery: $50.00 delivery, 2 days lead time (quoted 2026-12-10, valid until 2027-01-10).');
  });
});
