/**
 * Minimal Office Open XML spreadsheet (ECMA-376) writer: one worksheet per table, real numeric
 * cells (money in dollars with a currency format, so sums work), inline strings, bold headers,
 * frozen header row, column widths. Null cells hold their column's `empty` text ("No price"),
 * never 0. Zipped with fflate (MIT).
 */
import { strToU8, zipSync } from 'fflate';
import { xmlText, type Cell, type Column, type ReportDoc, type Table } from './doc.js';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

// style ids in cellXfs
const S = { text: 0, header: 1, money: 2, number: 3, totalMoney: 4, totalText: 5, wrap: 6, title: 7 };

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${NS}">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0.##"/></numFmts>
<fonts count="3"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8ECF2"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** Column letters: 0 → A, 25 → Z, 26 → AA. */
export function colName(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const str = (ref: string, s: string, style = S.text) =>
  `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xmlText(s.slice(0, 32_000))}</t></is></c>`;
/** a number that is none is said to be unknown: a zero would be read as a price or a quantity */
const num = (ref: string, v: number, style: number) => (Number.isFinite(v) ? `<c r="${ref}" s="${style}"><v>${v}</v></c>` : str(ref, 'not known'));

function cellXml(ref: string, c: Cell, col: Column, total = false): string {
  // total rows leave unknown cells blank (the placeholder belongs to the lines)
  if (c === null || c === undefined) return col.empty && !total ? str(ref, col.empty) : '';
  if (typeof c === 'string') return str(ref, c, total ? S.totalText : c.length > 60 ? S.wrap : S.text);
  if (col.kind === 'money') return num(ref, c / 100, total ? S.totalMoney : S.money);
  if (col.kind === 'quantity' || col.kind === 'number') return num(ref, c, S.number);
  return num(ref, c, S.text);
}

/** Excel sheet names: ≤ 31 characters, none of []:*?/\ , unique. */
export function sheetName(name: string, used: Set<string>): string {
  const base =
    name
      .replace(/[[\]:*?/\\]/g, ' ')
      .trim()
      .slice(0, 31) || 'Sheet';
  let n = base;
  for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
  used.add(n.toLowerCase());
  return n;
}

function sheetXml(t: Table, intro: string[]): string {
  const rows: string[] = [];
  let r = 1;
  for (const line of intro) rows.push(`<row r="${r}">${str(`A${r++}`, line, r === 2 ? S.title : S.text)}</row>`);
  if (intro.length) r++;
  const headerRow = r;
  rows.push(`<row r="${r}">${t.columns.map((c, i) => str(`${colName(i)}${r}`, c.label, S.header)).join('')}</row>`);
  r++;
  for (const row of t.rows) {
    rows.push(
      `<row r="${r}">${t.columns.map((c, i) => cellXml(`${colName(i)}${r}`, row[i] ?? null, c)).join('')}</row>`,
    );
    r++;
  }
  if (t.total)
    rows.push(
      `<row r="${r}">${t.columns.map((c, i) => cellXml(`${colName(i)}${r}`, t.total![i] ?? null, c, true)).join('')}</row>`,
    );
  const cols = t.columns
    .map(
      (c, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(8, c.width ?? c.label.length + 2))}" customWidth="1"/>`,
    )
    .join('');
  const pane = `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${NS}" xmlns:r="${REL}">${pane}<cols>${cols}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`;
}

/** The report as an .xlsx file: a summary sheet, then one sheet per table section. */
export function toXlsx(doc: ReportDoc, at: Date = new Date()): Uint8Array {
  const used = new Set<string>();
  const sheets: { name: string; xml: string }[] = [];
  const summary: Table = {
    columns: [
      { key: 'k', label: 'Item', kind: 'text', width: 28 },
      { key: 'v', label: 'Value', kind: 'text', width: 70 },
    ],
    rows: [
      ...doc.meta,
      ...doc.sections
        .filter((s) => !s.table && (s.paragraphs?.length || s.figures?.length))
        .map(
          (s) =>
            [
              s.heading,
              [
                ...(s.paragraphs ?? []),
                ...(s.figures?.length
                  ? [`Drawings (in the PDF and Word versions): ${s.figures.map((f) => f.caption).join('; ')}.`]
                  : []),
              ].join(' '),
            ] as [string, string],
        ),
      ...(doc.cover ? [['Notice', doc.cover.notice] as [string, string]] : []),
      ['Note', doc.footer],
    ],
  };
  sheets.push({
    name: sheetName('Summary', used),
    xml: sheetXml(summary, [doc.title, ...(doc.subtitle ? [doc.subtitle] : [])]),
  });
  for (const s of doc.sections)
    if (s.table)
      sheets.push({ name: sheetName(s.heading, used), xml: sheetXml(s.table, [s.heading, ...(s.paragraphs ?? [])]) });

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    ),
    'docProps/core.xml': strToU8(coreProps(doc.title, at)),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': strToU8(STYLES),
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(s.xml)));
  return zipSync(files, { level: 6, mtime: at });
}

export function coreProps(title: string, at: Date): string {
  const d = at.toISOString().replace(/\.\d{3}Z$/, 'Z');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlText(title)}</dc:title><dc:creator>Contain3r</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${d}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${d}</dcterms:modified></cp:coreProperties>`;
}
