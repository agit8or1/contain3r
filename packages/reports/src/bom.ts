/**
 * Bill of materials report from one snapshot: takeoff item totals (geometry) plus the approved
 * products from material matching. Unpriced items are never dropped: they are listed with
 * "No price" and again under missing prices; items whose quantity has gaps or depends on
 * engineering are listed separately. Prices are estimates from recorded price observations,
 * labelled by source; quotes, catalog prices and user entries are kept distinct.
 */
import type { DeliveredCost, MatchResult } from '@contain3r/catalog';
import type { Cell, Column, ReportDoc, Section, Table } from './doc.js';
import { formatMoney } from './doc.js';

export const REPORT_PLANNING_NOTE =
  'Planning information only — not engineering, not a permit approval, not a quote. Prices are estimates from recorded price observations unless marked as a supplier quote.';

export interface BomItem {
  itemKey: string;
  label: string;
  unit: string;
  required: number;
  withWaste: number;
  confidence: string;
  /** takeoff lines of this item that have no quantity */
  gaps: number;
  trade: string;
  csi: string;
}

export interface BomInput {
  project: { name: string; revision: number; appVersion: string; build?: string; address?: string };
  at: Date;
  items: readonly BomItem[];
  /** matching results (from POST /api/matching, whose options carry supplierName); absent when not checked */
  matches?: readonly MatchResult[];
  delivered?: DeliveredCost | null;
  zip?: string;
}

export type BomGroup = 'trade' | 'supplier' | 'csi' | 'none';

export interface BomOptions {
  group: BomGroup;
  /** false: an RFQ-style list without any prices */
  prices: boolean;
  /** 'detailed' adds the CSI, confidence, price source and requirement columns */
  form: 'condensed' | 'detailed';
}

const NOT_SELECTED = 'Not selected';
const productText = (m: MatchResult['approved']) =>
  m ? [m.manufacturer, m.productName, m.model].filter(Boolean).join(' · ') : NOT_SELECTED;
const statusText: Record<string, string> = {
  approved: 'approved',
  'approved-problem': 'approved — check',
  suggested: 'not selected (suggestion available)',
  'no-priced-candidate': 'not selected (no price)',
  'no-eligible-candidate': 'not selected (none meets requirements)',
  'no-candidates': 'not selected (no product offered)',
  'not-matchable': 'chosen per opening / not a product',
  engineering: 'engineering required',
};

interface Line {
  item: BomItem;
  match: MatchResult | undefined;
  group: string;
  extended: number | null;
  /** false for lines that are not products to buy (measurements, labour, per-opening choices) */
  product: boolean;
}

const supplierOf = (a: NonNullable<MatchResult['approved']>) =>
  (a as { supplierName?: string }).supplierName ?? a.supplierId;

/** Build the report document; every format writer renders it. */
export function bomReport(input: BomInput, opts: BomOptions): ReportDoc {
  const byKey = new Map((input.matches ?? []).map((m) => [m.itemKey, m]));
  const lines: Line[] = input.items.map((item) => {
    const match = byKey.get(item.itemKey);
    const a = match?.approved ?? null;
    const extended = a && a.eligible ? a.extendedCents : null;
    const supplier = a ? supplierOf(a) : NOT_SELECTED;
    const group =
      opts.group === 'trade'
        ? item.trade || 'other'
        : opts.group === 'csi'
          ? item.csi || '—'
          : opts.group === 'supplier'
            ? supplier
            : '';
    return { item, match, group, extended, product: match?.status !== 'not-matchable' };
  });
  lines.sort((x, y) =>
    x.group === y.group
      ? x.item.label.localeCompare(y.item.label)
      : x.group === NOT_SELECTED
        ? 1
        : y.group === NOT_SELECTED
          ? -1
          : x.group.localeCompare(y.group),
  );

  const groupLabel = { trade: 'Trade', supplier: 'Supplier', csi: 'CSI division', none: '' }[opts.group];
  const cols: Column[] = [];
  if (opts.group !== 'none') cols.push({ key: 'group', label: groupLabel, kind: 'text', width: 16 });
  cols.push({ key: 'item', label: 'Item', kind: 'text', width: 28 });
  if (opts.form === 'detailed' && opts.group !== 'csi') cols.push({ key: 'csi', label: 'CSI', kind: 'text', width: 8 });
  cols.push(
    { key: 'req', label: 'Required', kind: 'quantity', width: 11 },
    { key: 'qty', label: 'With waste', kind: 'quantity', width: 11, empty: 'gap' },
    { key: 'unit', label: 'Unit', kind: 'text', width: 7 },
  );
  if (opts.form === 'detailed') cols.push({ key: 'conf', label: 'Quantity basis', kind: 'text', width: 14 });
  cols.push({ key: 'product', label: 'Product', kind: 'text', width: 30 });
  if (opts.group !== 'supplier') cols.push({ key: 'supplier', label: 'Supplier', kind: 'text', width: 18 });
  cols.push(
    { key: 'sku', label: 'SKU', kind: 'text', width: 10 },
    { key: 'buy', label: 'Purchase', kind: 'text', width: 14 },
  );
  if (opts.prices) {
    cols.push(
      { key: 'pack', label: 'Unit price', kind: 'money', width: 10, empty: 'No price' },
      { key: 'ext', label: 'Extended', kind: 'money', width: 11, empty: 'No price' },
    );
    if (opts.form === 'detailed') cols.push({ key: 'src', label: 'Price source', kind: 'text', width: 22 });
  }
  cols.push({ key: 'status', label: 'Status', kind: 'text', width: 16 });
  if (opts.form === 'detailed') cols.push({ key: 'reqs', label: 'Requirements', kind: 'text', width: 20 });

  /** an item without a matching result: no quantity (never sent) or products not checked */
  const noMatch = (l: Line) => (l.item.withWaste === 0 ? 'no quantity (see Missing quantities)' : 'not checked');
  const row = (l: Line): Cell[] => {
    const a = l.match?.approved ?? null;
    const v: Record<string, Cell> = {
      group: l.group,
      item: l.item.label,
      csi: l.item.csi,
      req: l.item.required,
      qty: l.item.gaps > 0 && l.item.withWaste === 0 ? null : l.item.withWaste,
      unit: l.item.unit,
      conf: l.item.confidence + (l.item.gaps ? ` (${l.item.gaps} gap${l.item.gaps === 1 ? '' : 's'})` : ''),
      product: productText(a),
      supplier: a ? supplierOf(a) : '',
      sku: a?.supplierSku ?? '',
      buy: a && a.packs !== null ? `${a.packs} × ${a.sellUnit}` : '',
      pack: !l.product ? 'n/a' : a?.eligible ? a.packPriceCents : null,
      ext: !l.product ? 'n/a' : l.extended,
      src: a?.price
        ? `${a.price.sourceLabel}, ${a.price.observedAt.slice(0, 10)}${a.price.stale ? ' (stale)' : ''}`
        : '',
      status: l.match ? (statusText[l.match.status] ?? l.match.status) : noMatch(l),
      reqs: a ? a.requirement : '',
    };
    return cols.map((c) => v[c.key] ?? null);
  };

  const sumOrNull = (xs: (number | null)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0);
  const priced = lines.filter((l) => l.extended !== null);
  const buyable = lines.filter((l) => l.product);
  const pricedTotal = sumOrNull(priced.map((l) => l.extended));
  const totalRow = (): Cell[] =>
    cols.map((c, i) =>
      i === 0 ? `Priced lines (${priced.length} of ${buyable.length})` : c.key === 'ext' ? pricedTotal : null,
    );
  const bom: Table = { columns: cols, rows: lines.map(row), ...(opts.prices ? { total: totalRow() } : {}) };

  const sections: Section[] = [];
  const approved = lines.filter((l) => l.match?.approved).length;
  const unpriced = buyable.filter((l) => l.extended === null);
  const gapItems = lines.filter((l) => l.item.gaps > 0);
  const eng = lines.filter((l) => l.item.confidence === 'preliminary-engineering');
  const summary = [
    `${lines.length} takeoff item${lines.length === 1 ? '' : 's'}; ${approved} with an approved product${input.matches ? '' : ' (products not checked: run Products and prices first)'}.`,
    ...(opts.prices
      ? [
          priced.length
            ? `Priced lines total ${formatMoney(pricedTotal)} (${priced.length} of ${buyable.length} product lines). ${
                unpriced.length
                  ? `${unpriced.length} line${unpriced.length === 1 ? ' has' : 's have'} no price and ${unpriced.length === 1 ? 'is' : 'are'} listed under "Missing prices"; the total is incomplete.`
                  : 'Every product line is priced.'
              }`
            : 'No line has a price yet: No price.',
        ]
      : ['Prices are not included in this version (request for quotation).']),
    ...(gapItems.length
      ? [
          `${gapItems.length} item${gapItems.length === 1 ? ' has' : 's have'} quantity gaps (missing specification or design); see "Missing quantities".`,
        ]
      : []),
    ...(eng.length
      ? [
          `${eng.length} item${eng.length === 1 ? ' depends' : 's depend'} on engineering and ${eng.length === 1 ? 'is' : 'are'} preliminary.`,
        ]
      : []),
  ];
  sections.push({ key: 'summary', heading: 'Summary', paragraphs: summary });
  sections.push({ key: 'bom', heading: 'Bill of materials', table: bom });

  if (opts.prices && opts.group !== 'none') {
    const groups = [...new Set(buyable.map((l) => l.group))];
    sections.push({
      key: 'subtotals',
      heading: `Subtotals by ${groupLabel.toLowerCase()}`,
      table: {
        columns: [
          { key: 'g', label: groupLabel, kind: 'text', width: 24 },
          { key: 'n', label: 'Lines', kind: 'number', width: 6 },
          { key: 'p', label: 'Priced', kind: 'number', width: 7 },
          { key: 's', label: 'Priced subtotal', kind: 'money', width: 14, empty: 'No price' },
          { key: 'c', label: 'Complete', kind: 'text', width: 9 },
        ],
        rows: groups.map((g) => {
          const ls = buyable.filter((l) => l.group === g);
          const ps = ls.filter((l) => l.extended !== null);
          return [
            g,
            ls.length,
            ps.length,
            ps.length ? sumOrNull(ps.map((l) => l.extended)) : null,
            ps.length === ls.length ? 'yes' : 'no',
          ];
        }),
      },
    });
  }

  if (opts.prices) {
    sections.push({
      key: 'missing-prices',
      heading: 'Missing prices',
      paragraphs: unpriced.length
        ? ['These lines are not in the total. Approve a product with a current price, or record a quote.']
        : ['Every line has a price.'],
      table: {
        columns: [
          { key: 'i', label: 'Item', kind: 'text', width: 30 },
          { key: 'q', label: 'Quantity', kind: 'quantity', width: 10 },
          { key: 'u', label: 'Unit', kind: 'text', width: 5 },
          { key: 'w', label: 'Why', kind: 'text', width: 60 },
        ],
        rows: unpriced.map((l) => [
          l.item.label,
          l.item.withWaste,
          l.item.unit,
          l.match?.approvedProblem ??
            (l.match?.approved
              ? (l.match.approved.gaps[0] ?? 'No price')
              : l.match
                ? (l.match.reason ?? statusText[l.match.status] ?? l.match.status)
                : l.item.withWaste === 0
                  ? 'No quantity yet (see Missing quantities).'
                  : 'Products not checked.'),
        ]),
      },
    });
  }
  if (gapItems.length)
    sections.push({
      key: 'missing-quantities',
      heading: 'Missing quantities',
      paragraphs: [
        'Some takeoff lines of these items have no quantity; the quantities shown cover only the lines that could be measured.',
      ],
      table: {
        columns: [
          { key: 'i', label: 'Item', kind: 'text', width: 30 },
          { key: 'g', label: 'Lines without quantity', kind: 'number', width: 12 },
          { key: 'q', label: 'Measured quantity', kind: 'quantity', width: 12 },
          { key: 'u', label: 'Unit', kind: 'text', width: 5 },
        ],
        rows: gapItems.map((l) => [l.item.label, l.item.gaps, l.item.withWaste, l.item.unit]),
      },
    });
  if (eng.length)
    sections.push({
      key: 'engineering',
      heading: 'Engineering-dependent items',
      paragraphs: ['Quantities are preliminary until an engineer specifies them; they are not matched to products.'],
      table: {
        columns: [
          { key: 'i', label: 'Item', kind: 'text', width: 40 },
          { key: 'q', label: 'Preliminary quantity', kind: 'quantity', width: 14 },
          { key: 'u', label: 'Unit', kind: 'text', width: 5 },
        ],
        rows: eng.map((l) => [l.item.label, l.item.withWaste, l.item.unit]),
      },
    });

  const d = input.delivered;
  if (opts.prices && d && d.orders.length)
    sections.push({
      key: 'delivered',
      heading: d.pickup ? 'Supplier orders (pickup)' : 'Delivered cost by supplier',
      paragraphs: [
        d.totalCents === null
          ? 'The delivered total is incomplete: some part of an order is unknown (see Gaps).'
          : `Delivered total ${formatMoney(d.totalCents)}.`,
        ...(d.unavailable.length ? [`Approved but no longer available: ${d.unavailable.join(', ')}.`] : []),
      ],
      table: {
        columns: [
          { key: 's', label: 'Supplier', kind: 'text', width: 24 },
          { key: 'n', label: 'Lines', kind: 'number', width: 6 },
          { key: 'm', label: 'Materials', kind: 'money', width: 12, empty: 'unknown' },
          { key: 'd', label: 'Delivery', kind: 'money', width: 11, empty: 'unknown' },
          { key: 't', label: 'Tax', kind: 'money', width: 10, empty: 'unknown' },
          { key: 'o', label: 'Total', kind: 'money', width: 12, empty: 'unknown' },
          { key: 'l', label: 'Lead time', kind: 'text', width: 9 },
          { key: 'g', label: 'Gaps', kind: 'text', width: 40 },
        ],
        rows: d.orders.map((o) => [
          o.supplierName,
          o.itemKeys.length,
          o.subtotalCents,
          o.deliveryCents,
          o.taxCents,
          o.totalCents,
          o.leadTimeDays === null ? '' : `${o.leadTimeDays} d`,
          o.gaps.map((g) => g.message).join('; '),
        ]),
        total: [
          'All suppliers',
          d.orders.reduce((s, o) => s + o.itemKeys.length, 0),
          d.subtotalCents,
          d.deliveryCents,
          d.taxCents,
          d.totalCents,
          '',
          '',
        ],
      },
    });

  sections.push({
    key: 'method',
    heading: 'Method and assumptions',
    paragraphs: [
      'Quantities come from the takeoff of this design revision: geometry measured by the app, waste factors and rounding per assembly. "Quantity basis" gives the weakest basis among each item\'s lines (measured, derived, allowance, preliminary-engineering).',
      'Products are those approved under Products and prices. Prices are the current price observation chosen by the price-source priority, with its source and date; they are estimates, not quotes, unless the source says supplier quote. Unpriced lines are shown as "No price", never as zero.',
      REPORT_PLANNING_NOTE,
    ],
  });

  return {
    title: opts.prices ? 'Bill of materials' : 'Bill of materials — request for quotation',
    subtitle: input.project.name,
    meta: [
      ['Project', input.project.name],
      ...(input.project.address ? [['Address', input.project.address] as [string, string]] : []),
      ['Design revision', String(input.project.revision)],
      ['Generated', input.at.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'],
      ...(input.zip ? [['Price location (ZIP)', input.zip] as [string, string]] : []),
      ['Grouping', opts.group === 'none' ? 'none' : groupLabel],
      ['App', `Contain3r ${input.project.appVersion}${input.project.build ? ` (${input.project.build})` : ''}`],
    ],
    sections,
    footer: `${input.project.name} · revision ${input.project.revision} · ${REPORT_PLANNING_NOTE.split(' — ')[0]}`,
  };
}
