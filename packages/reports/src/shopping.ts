/**
 * Shopping lists and requests for quotation, one section per supplier, from the approved
 * products of the last product check. They are documents for the user to print, send or take
 * to the counter themselves: the app orders nothing and sends nothing.
 *
 * - Shopping list: what to buy (packs, SKU, model), prices with their source when included,
 *   the order total with delivery and tax, the supplier's website and nearby branches, a link
 *   (QR code in the PDF) per line, and Purchased / Received boxes to tick.
 * - Request for quotation: the same lines without any price, with blank columns for the
 *   supplier's price, availability and lead time.
 */
import type { DeliveredCost, MatchResult, SupplierTerms } from '@contain3r/catalog';
import { REPORT_PLANNING_NOTE } from './bom.js';
import { formatMoney, formatQuantity, type Cell, type Column, type ReportDoc, type Section } from './doc.js';

export interface SupplierContact {
  supplierId: string;
  website?: string;
  locations: { name: string; address?: string; zip?: string }[];
}

export interface ShoppingInput {
  project: { name: string; revision: number; appVersion: string; build?: string };
  at: Date;
  matches: readonly MatchResult[];
  terms: readonly SupplierTerms[];
  contacts: readonly SupplierContact[];
  delivered: DeliveredCost | null;
  zip?: string;
  pickup: boolean;
}

export interface ShoppingOptions {
  kind: 'list' | 'rfq';
  /** shopping list only: include prices and order totals */
  prices: boolean;
  /** one supplier, or all when absent */
  supplierId?: string;
}

type Opt = NonNullable<MatchResult['approved']> & { supplierName?: string };
const nameOf = (o: Opt, terms: ReadonlyMap<string, SupplierTerms>) =>
  o.supplierName ?? terms.get(o.supplierId)?.supplierName ?? o.supplierId;

export function deliveryText(t: SupplierTerms | undefined, pickup: boolean): string {
  if (pickup) return 'Fulfilment: pickup (no delivery).';
  const d = t?.delivery;
  if (!d) return 'Delivery: no delivery terms recorded for this supplier: ask for a delivery price.';
  const parts = [`${formatMoney(d.feeCents)} delivery`];
  if (d.freeOverCents !== undefined) parts.push(`free over ${formatMoney(d.freeOverCents)}`);
  if (d.minOrderCents !== undefined) parts.push(`minimum order ${formatMoney(d.minOrderCents)}`);
  if (d.leadTimeDays !== undefined) parts.push(`${d.leadTimeDays} days lead time`);
  return `Delivery: ${parts.join(', ')} (${d.basis === 'quote' ? 'quoted' : 'noted'} ${d.observedAt.slice(0, 10)}${d.expiresAt ? `, valid until ${d.expiresAt.slice(0, 10)}` : ''}).`;
}

/** Suppliers that have approved lines, by name. */
export function shoppingSuppliers(
  matches: readonly MatchResult[],
  terms: readonly SupplierTerms[],
): { supplierId: string; name: string; lines: number }[] {
  const tm = new Map(terms.map((t) => [t.supplierId, t]));
  const out = new Map<string, { supplierId: string; name: string; lines: number }>();
  for (const m of matches) {
    const a = m.approved as Opt | null;
    if (!a) continue;
    const e = out.get(a.supplierId) ?? { supplierId: a.supplierId, name: nameOf(a, tm), lines: 0 };
    e.lines++;
    out.set(a.supplierId, e);
  }
  return [...out.values()].sort((x, y) => x.name.localeCompare(y.name));
}

export function shoppingReport(input: ShoppingInput, opts: ShoppingOptions): ReportDoc {
  const rfq = opts.kind === 'rfq';
  const prices = !rfq && opts.prices;
  const tm = new Map(input.terms.map((t) => [t.supplierId, t]));
  const contacts = new Map(input.contacts.map((c) => [c.supplierId, c]));
  const orders = new Map((input.delivered?.orders ?? []).map((o) => [o.supplierId, o]));
  const suppliers = shoppingSuppliers(input.matches, input.terms).filter(
    (s) => !opts.supplierId || s.supplierId === opts.supplierId,
  );
  const where = input.pickup ? 'for pickup' : input.zip ? `for delivery to ZIP ${input.zip}` : 'for delivery';

  const cols: Column[] = [
    { key: 'item', label: 'For', kind: 'text', width: 18 },
    { key: 'product', label: 'Product', kind: 'text', width: 26 },
    { key: 'model', label: 'Model', kind: 'text', width: 10 },
    { key: 'sku', label: 'SKU', kind: 'text', width: 10 },
    { key: 'qty', label: 'Buy', kind: 'text', width: 9 },
    { key: 'covers', label: 'Covers', kind: 'text', width: 14 },
  ];
  if (prices)
    cols.push(
      { key: 'pack', label: 'Unit price', kind: 'money', width: 9, empty: 'No price' },
      { key: 'ext', label: 'Extended', kind: 'money', width: 10, empty: 'No price' },
    );
  if (rfq)
    cols.push(
      { key: 'yprice', label: 'Your unit price', kind: 'text', width: 10 },
      { key: 'avail', label: 'Available', kind: 'text', width: 8 },
      { key: 'lead', label: 'Lead time', kind: 'text', width: 8 },
    );
  else
    cols.push(
      { key: 'link', label: 'Link', kind: 'link', width: 11 },
      { key: 'bought', label: 'Purchased', kind: 'check', width: 9 },
      { key: 'recv', label: 'Received', kind: 'check', width: 9 },
    );

  const sections: Section[] = [];
  let lineCount = 0;
  for (const s of suppliers) {
    const rows = input.matches
      .filter((m) => m.approved?.supplierId === s.supplierId)
      .sort((a, b) => a.label.localeCompare(b.label));
    lineCount += rows.length;
    const c = contacts.get(s.supplierId);
    const o = orders.get(s.supplierId);
    const paras: string[] = [];
    if (rfq)
      paras.push(
        `Please quote the items below ${where}. For each line give your unit price, availability and lead time, plus delivery charges and how long the quote is valid. Quantities come from a design takeoff (revision ${input.project.revision}); equivalent products may be offered if marked as substitutes.`,
      );
    if (c?.website) paras.push(`Website: ${c.website}`);
    for (const l of c?.locations ?? []) paras.push(`Branch: ${[l.name, l.address, l.zip].filter(Boolean).join(', ')}`);
    if (!rfq) paras.push(deliveryText(tm.get(s.supplierId), input.pickup));
    if (prices && o)
      paras.push(
        o.totalCents === null
          ? `Order total incomplete: ${o.gaps.map((g) => g.message).join('; ')}.`
          : `Order total ${formatMoney(o.totalCents)} (materials ${formatMoney(o.subtotalCents!)}, ${input.pickup ? 'pickup' : `delivery ${formatMoney(o.deliveryCents!)}`}, tax ${formatMoney(o.taxCents!)}).${o.gaps.length ? ` Not settled: ${o.gaps.map((g) => g.message).join('; ')}.` : ''}`,
      );
    const problems = rows.filter((r) => r.status === 'approved-problem');
    if (problems.length)
      paras.push(
        `Check before buying: ${problems.map((r) => `${r.label}: ${r.approvedProblem ?? 'approved product has a problem'}`).join(' ')}`,
      );
    // the supplier's last stock report, where it needs a look (never in a request for quotation)
    const stock = rfq ? [] : rows.filter((r) => r.approved?.availability && ['problem', 'attention'].includes(r.approved.availability.level));
    if (stock.length) paras.push(`Stock: ${stock.map((r) => `${r.label}: ${r.approved!.availability!.text}.`).join(' ')}`);
    const table = {
      columns: cols,
      rows: rows.map((r): Cell[] => {
        const a = r.approved!;
        const v: Record<string, Cell> = {
          item: r.label,
          product: [a.manufacturer, a.productName].filter(Boolean).join(' · '),
          model: a.model ?? '',
          sku: a.supplierSku ?? '',
          qty: a.packs !== null ? `${a.packs} × ${a.sellUnit}` : `${formatQuantity(r.quantity)} ${r.unit}`,
          covers:
            a.purchased !== null && a.sellUnit !== r.unit
              ? `${formatQuantity(a.purchased)} ${r.unit} (need ${formatQuantity(r.quantity)})`
              : `need ${formatQuantity(r.quantity)} ${r.unit}`,
          pack: a.eligible ? a.packPriceCents : null,
          ext: a.eligible ? a.extendedCents : null,
          link: a.url ?? null,
        };
        return cols.map((col) => v[col.key] ?? null);
      }),
      ...(prices
        ? {
            total: cols.map((col, i): Cell =>
              i === 0 ? 'Materials' : col.key === 'ext' ? (o?.subtotalCents ?? null) : null,
            ),
          }
        : {}),
    };
    sections.push({ heading: s.name, paragraphs: paras, table });
  }

  // lines with no approved product: listed so nothing is forgotten (not for any one supplier)
  if (!opts.supplierId) {
    const open = input.matches.filter((m) => !m.approved && m.quantity > 0 && m.status !== 'not-matchable' && m.status !== 'engineering');
    const held = input.matches.filter((m) => !m.approved && m.status === 'engineering' && m.quantity > 0);
    if (open.length)
      sections.push({
        heading: 'No product chosen yet',
        paragraphs: [
          rfq
            ? 'Also quote these if you carry a suitable product; give the product and model.'
            : 'Choose a product for these under Products and prices before buying.',
        ],
        table: {
          columns: [
            { key: 'i', label: 'Item', kind: 'text', width: 30 },
            { key: 'q', label: 'Quantity', kind: 'quantity', width: 10 },
            { key: 'u', label: 'Unit', kind: 'text', width: 6 },
            { key: 'w', label: rfq ? 'Notes' : 'Status', kind: 'text', width: 40 },
          ],
          rows: open.map((m) => [
            m.label,
            m.quantity,
            m.unit,
            rfq
              ? ''
              : (m.reason ?? m.status),
          ]),
        },
      });
    if (held.length)
      sections.push({
        heading: 'Do not order: engineering outstanding',
        paragraphs: ['These wait for a licensed engineer’s design. The quantities are preliminary and are not part of any order or quote here.'],
        table: {
          columns: [
            { key: 'i', label: 'Item', kind: 'text', width: 40 },
            { key: 'q', label: 'Preliminary quantity', kind: 'quantity', width: 14 },
            { key: 'u', label: 'Unit', kind: 'text', width: 6 },
          ],
          rows: held.map((m) => [m.label, m.quantity, m.unit]),
        },
      });
  }

  const one = opts.supplierId ? suppliers[0]?.name : undefined;
  const title = rfq ? 'Request for quotation' : 'Shopping list';
  return {
    title: one ? `${title} — ${one}` : title,
    subtitle: input.project.name,
    meta: [
      ['Project', input.project.name],
      ['Design revision', String(input.project.revision)],
      ['Date', input.at.toISOString().slice(0, 10)],
      ['Fulfilment', input.pickup ? 'pickup' : input.zip ? `delivery to ZIP ${input.zip}` : 'delivery'],
      ['Suppliers', suppliers.length ? suppliers.map((s) => s.name).join(', ') : 'none (no approved products)'],
      ['Lines', String(lineCount)],
      ['App', `Contain3r ${input.project.appVersion}${input.project.build ? ` (${input.project.build})` : ''}`],
    ],
    sections: suppliers.length
      ? sections
      : [
          {
            heading: 'Nothing to list',
            paragraphs: ['No product is approved yet. Approve products under Products and prices first.'],
          },
          ...sections,
        ],
    footer: rfq
      ? `${input.project.name} · revision ${input.project.revision} · Quantities are estimates from a design takeoff, not engineering.`
      : `${input.project.name} · revision ${input.project.revision} · Nothing has been ordered: this list is for your own purchasing. ${REPORT_PLANNING_NOTE.split(' — ')[0]}`,
  };
}
