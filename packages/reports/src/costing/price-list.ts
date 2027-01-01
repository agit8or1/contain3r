/** A list of prices read from CSV, Excel or JSON, row by row: what cannot be read is named and left out, nothing is guessed. */
import { strFromU8, unzipSync } from 'fflate';
import { ALLOWANCE_KEYS, MARKET_AVERAGES, PRICE_NOTE_LIMIT, PRICE_UNITS, priceNoteSchema, type PriceNote, type PriceUnit } from '@contain3r/model/v4';
import { PLAN_AVERAGES, PLAN_RATE_KEYS } from '../cost-averages.js';
import type { Table } from '../doc.js';

const AVERAGES: Readonly<Record<string, { unit: string; label?: string }>> = { ...MARKET_AVERAGES, ...PLAN_AVERAGES } as never;
/** every line of the estimate a price can be given for */
export const PRICE_LINES: readonly { key: string; label: string; unit: PriceUnit }[] = [...new Set([...ALLOWANCE_KEYS, ...PLAN_RATE_KEYS])].flatMap((key) => {
  const a = AVERAGES[key];
  return a && (PRICE_UNITS as readonly string[]).includes(a.unit) ? [{ key, label: a.label ?? key, unit: a.unit as PriceUnit }] : [];
});
const LINE = new Map(PRICE_LINES.map((x) => [x.key, x]));

const COLUMNS: Record<string, readonly string[]> = {
  key: ['key', 'item', 'item key', 'line'], cents: ['price', 'unit price', 'price each', 'cost'], unit: ['unit', 'uom'], supplier: ['supplier', 'vendor', 'contractor', 'from whom'], date: ['date', 'price date', 'quote date'],
  includes: ['includes', 'type', 'installed or material'], place: ['place', 'location', 'region', 'zip'], product: ['product', 'product id', 'sku', 'description'], from: ['from quantity', 'minimum quantity', 'quantity break'],
  taxBp: ['tax %', 'tax', 'sales tax %'], deliveryCents: ['delivery', 'delivery $'], expires: ['expires', 'valid until'], quote: ['quote', 'quoted for this home'],
};
const UNITS: Readonly<Record<string, PriceUnit>> = { ea: 'ea', each: 'ea', pc: 'ea', piece: 'ea', sf: 'sf', sqft: 'sf', 'sq ft': 'sf', 'sq. ft.': 'sf', 'square foot': 'sf', lf: 'lf', ft: 'lf', 'linear foot': 'lf', 'lin ft': 'lf' };
const INCLUDES: Readonly<Record<string, PriceNote['includes']>> = { installed: 'installed', 'with work': 'installed', 'labor and material': 'installed', material: 'material', 'material only': 'material', 'materials only': 'material' };
const number = (t: string): number | null => (/^\$?\s*(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?\s*%?$/.test(t) && /\d/.test(t) ? Number(t.replace(/[$,%\s]/g, '')) : null);

export interface PriceList { notes: PriceNote[]; errors: { row: number; message: string }[] }
/** the first row names the columns; rows are counted as a spreadsheet counts them */
export function readPriceRows(rows: readonly (readonly string[])[]): PriceList {
  const errors: PriceList['errors'] = [];
  const notes: PriceNote[] = [];
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/\s+/g, ' '));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, head.findIndex((h) => names.includes(h))])) as Record<string, number>;
  const lacks = ['key', 'cents', 'unit', 'supplier', 'date', 'includes'].filter((k) => at[k]! < 0);
  if (lacks.length) return { notes, errors: [{ row: 1, message: `no column for ${lacks.map((k) => `“${COLUMNS[k]![0]}”`).join(', ')}` }] };
  const seen = new Set<string>();
  rows.slice(1).forEach((cells, i) => {
    const row = i + 2;
    const get = (k: string) => (at[k]! < 0 ? '' : (cells[at[k]!] ?? '').trim());
    // a template has a line for each price: one without an amount was not filled in
    if (cells.every((c) => !c.trim()) || !get('cents')) return;
    const bad = (message: string) => void errors.push({ row, message });
    const line = LINE.get(get('key'));
    if (!line) return bad(`“${get('key').slice(0, 60)}” is no line of the estimate`);
    const unit = UNITS[get('unit').toLowerCase()];
    if (unit !== line.unit) return bad(`${line.label} is counted by the ${line.unit}, not by “${get('unit').slice(0, 20)}”`);
    const includes = INCLUDES[get('includes').toLowerCase()];
    if (!includes) return bad('say “installed” or “material”');
    const price = number(get('cents'));
    if (price === null || !(price > 0)) return bad(`“${get('cents').slice(0, 30)}” is no price above zero`);
    const extra: Record<string, unknown> = {};
    for (const [k, times] of [['from', 1], ['taxBp', 100], ['deliveryCents', 100]] as const) {
      const t = get(k);
      if (!t) continue;
      const n = number(t);
      if (n === null) return bad(`“${t.slice(0, 30)}” under “${COLUMNS[k]![0]}” is no number`);
      extra[k] = times === 1 ? n : Math.round(n * times);
    }
    for (const k of ['place', 'product', 'expires']) if (get(k)) extra[k] = get(k);
    if (/^(yes|true|1|x)$/i.test(get('quote'))) extra.quote = true;
    const r = priceNoteSchema.safeParse({ key: line.key, cents: Math.round(price * 100), unit, supplier: get('supplier'), date: get('date'), includes, ...extra });
    if (!r.success) return bad(`check ${[...new Set(r.error.issues.map((x) => { const k = String(x.path[0]); return k === 'date' || k === 'expires' ? `the ${k} (YYYY-MM-DD)` : `“${COLUMNS[k]?.[0] ?? k}”`; }))].join(', ')}`);
    const id = JSON.stringify(r.data);
    if (seen.has(id)) return bad('the same price is in the list already');
    seen.add(id);
    if (notes.length >= PRICE_NOTE_LIMIT) return bad(`more than ${PRICE_NOTE_LIMIT} prices`);
    notes.push(r.data as PriceNote);
  });
  return { notes, errors };
}
/** a list of objects with the same names as the columns; amounts in dollars */
export function readPriceJson(text: string): PriceList {
  let v: unknown;
  try { v = JSON.parse(text); } catch { return { notes: [], errors: [{ row: 1, message: 'this is no JSON' }] }; }
  const list = Array.isArray(v) ? v : v && typeof v === 'object' && Array.isArray((v as { prices?: unknown }).prices) ? (v as { prices: unknown[] }).prices : null;
  if (!list || list.some((x) => !x || typeof x !== 'object' || Array.isArray(x))) return { notes: [], errors: [{ row: 1, message: 'a list of prices is expected' }] };
  const names = [...new Set(list.flatMap((x) => Object.keys(x as object)))].slice(0, 100);
  const text1 = (x: unknown) => (typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean' ? String(x) : '');
  return readPriceRows([names, ...list.map((x) => names.map((n) => (Object.hasOwn(x as object, n) ? text1((x as Record<string, unknown>)[n]) : '')))]);
}

const MAX_SHEET = 20_000_000;
const plain = (x: string) => x.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-f]{1,6}|#\d{1,7});/gi, (_, e: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e.toLowerCase()] ?? codePoint(e));
const codePoint = (e: string) => { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n <= 0x10ffff ? String.fromCodePoint(n) : ''; };
const texts = (x: string) => [...x.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => plain(m[1]!)).join('');
/** The cells of the first sheet of an Excel file, as text. Formulas are not worked out: the value kept in the file is read. Dates come as YYYY-MM-DD in a date column. */
export function readXlsxRows(bytes: Uint8Array): string[][] {
  let size = 0;
  const files = unzipSync(bytes, { filter: (f) => { const want = /^xl\/(worksheets\/sheet\d+|sharedStrings|workbook)\.xml$/.test(f.name); if (want && (size += f.originalSize) > MAX_SHEET) throw new Error('this Excel file is too large'); return want; } });
  const names = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort((a, b) => Number(/\d+/.exec(a)![0]) - Number(/\d+/.exec(b)![0]));
  if (!names.length) throw new Error('no sheet in this Excel file');
  const shared = files['xl/sharedStrings.xml'] ? [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]!)) : [];
  const from1904 = files['xl/workbook.xml'] ? /date1904="(1|true)"/.test(strFromU8(files['xl/workbook.xml'])) : false;
  const rows: string[][] = [];
  for (const m of strFromU8(files[names[0]!]!).matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const n = Number(/\br="(\d+)"/.exec(m[1]!)?.[1] ?? rows.length + 1);
    if (n > 100_000) throw new Error('this sheet has too many rows');
    const cells: string[] = [];
    for (const c of m[2]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = /\br="([A-Z]{1,3})\d+"/.exec(c[1]!)?.[1];
      const i = col ? [...col].reduce((t, x) => t * 26 + x.charCodeAt(0) - 64, 0) - 1 : cells.length;
      const type = /\bt="(\w+)"/.exec(c[1]!)?.[1];
      const v = /<v>([^<]*)<\/v>/.exec(c[2] ?? '')?.[1] ?? '';
      while (cells.length < i) cells.push('');
      cells[i] = type === 's' ? (shared[Number(v)] ?? '') : type === 'inlineStr' ? texts(c[2] ?? '') : type === 'e' ? '' : plain(v);
    }
    while (rows.length < n - 1) rows.push([]);
    rows[n - 1] = cells;
  }
  const days = (rows[0] ?? []).flatMap((h, i) => (COLUMNS.date!.includes(h.trim().toLowerCase()) || COLUMNS.expires!.includes(h.trim().toLowerCase()) ? [i] : []));
  for (const r of rows.slice(1)) for (const i of days) if (/^\d{4,5}(\.\d+)?$/.test(r[i] ?? '')) r[i] = new Date((Math.floor(Number(r[i])) - (from1904 ? 24107 : 25569)) * 86_400_000).toISOString().slice(0, 10);
  return rows;
}

/** A list to fill in, or to send to a supplier: the lines this home has, with their quantities and no price. */
export const priceTemplate = (rows: readonly { key: string; label: string; quantity: number; unit: string }[]): Table => ({
  columns: [['Key', 'text'], ['Description of the line', 'text'], ['Quantity', 'number'], ['Unit', 'text'], ['Price', 'text'], ['Includes', 'text'], ['Supplier', 'text'], ['Date', 'text'], ['Place', 'text'], ['Product', 'text'], ['From quantity', 'text'], ['Tax %', 'text'], ['Delivery', 'text'], ['Expires', 'text'], ['Quote', 'text']].map(([label, kind], i) => ({ key: `c${i}`, label: label!, kind: kind as 'text', width: 14 })),
  rows: rows.filter((r) => LINE.has(r.key)).map((r) => [r.key, r.label, r.quantity, r.unit, '', '', '', '', '', '', '', '', '', '', '']),
});
