/**
 * Format-neutral report document: a title, metadata, and sections of paragraphs and tables.
 * Every writer (XLSX, DOCX, CSV, PDF) renders the same document, so all formats of one report
 * carry the same content from one snapshot.
 */

/** 'check': an empty box to tick by hand; 'link': an http(s) URL (a QR code in the PDF, text elsewhere) */
export type CellKind = 'text' | 'number' | 'money' | 'quantity' | 'check' | 'link';
/** Money is integer cents; null is shown as the column's `empty` text (e.g. "No price"), never 0. */
export type Cell = string | number | null;

export interface Column {
  key: string;
  label: string;
  kind: CellKind;
  /** shown for null cells */
  empty?: string;
  /** relative width (characters) */
  width?: number;
}

export interface Table {
  columns: Column[];
  rows: Cell[][];
  /** optional bold total row (same length as columns) */
  total?: Cell[];
}

/**
 * A drawing the writer gets from its caller by `ref` (a plan sheet or an image). Writers that
 * cannot carry drawings (XLSX, CSV) print the caption and `missing` text instead.
 */
export interface Figure {
  ref: string;
  caption: string;
}

export interface Section {
  heading: string;
  /** stable identifier for builders that reuse sections (headings may change) */
  key?: string;
  /** 1 = section, 2 = subsection */
  level?: 1 | 2;
  paragraphs?: string[];
  table?: Table;
  /** drawings, each on its own page in the PDF and Word versions */
  figures?: Figure[];
  /** start this section on a new page */
  pageBreak?: boolean;
}

export interface ReportDoc {
  title: string;
  subtitle?: string;
  /** label/value pairs shown under the title (project, revision, date, version …) */
  meta: [string, string][];
  sections: Section[];
  /** shown on every page / at the end */
  footer: string;
  /** a cover page: title, subtitle, metadata and `notice` on a page of their own */
  cover?: { notice: string };
  /** a contents page listing the sections and the figures */
  contents?: boolean;
}

/** Contents entries in document order: sections (level 1 and 2) and figures (level 3). */
export function contentsEntries(doc: ReportDoc): { text: string; level: 1 | 2 | 3; section: number; figure?: number }[] {
  const out: { text: string; level: 1 | 2 | 3; section: number; figure?: number }[] = [];
  doc.sections.forEach((s, i) => {
    out.push({ text: s.heading, level: s.level ?? 1, section: i });
    (s.figures ?? []).forEach((f, k) => out.push({ text: f.caption, level: 3, section: i, figure: k }));
  });
  return out;
}

export const formatMoney = (cents: number): string =>
  `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const formatQuantity = (q: number): string => q.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** A cell as display text (CSV, DOCX, PDF). */
export function cellText(c: Cell, col: Column): string {
  if (col.kind === 'check') return '☐';
  if (c === null || c === undefined) return col.empty ?? '';
  if (typeof c === 'string') return c;
  if (col.kind === 'money') return formatMoney(c);
  if (col.kind === 'quantity' || col.kind === 'number') return formatQuantity(c);
  return String(c);
}

/** Characters XML 1.0 cannot carry (C0 controls except tab/LF/CR, U+FFFE, U+FFFF). */
// eslint-disable-next-line no-control-regex -- removing these characters is the point
const XML_INVALID = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\uFFFE\\uFFFF]', 'g');

/** Remove characters XML 1.0 cannot carry, then escape. */
export function xmlText(s: string): string {
  return s
    .replace(XML_INVALID, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Numeric columns are right-aligned in every format. */
export const isNumericKind = (k: CellKind): boolean => k === 'number' || k === 'money' || k === 'quantity';
