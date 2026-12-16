/**
 * Report builder: bill of materials, shopping lists and requests for quotation. Each is built
 * from one snapshot (the takeoff of the current design revision plus the last product check)
 * and rendered to PDF, Word (DOCX), Excel (XLSX) or CSV. Files are downloaded only: nothing is
 * sent to suppliers or ordered.
 */
import { useState } from 'react';
import { deliveredCost, type MatchResult } from '@contain3r/catalog';
import {
  bomReport,
  shoppingReport,
  shoppingSuppliers,
  toCsv,
  toDocx,
  toXlsx,
  type BomGroup,
  type ReportDoc,
  type Table,
} from '@contain3r/reports';
import { download, safeFileName } from '../export';
import { reportPdf } from '../reportPdf';
import { useMatching } from '../matchingStore';
import { RELEASE, fetchDeployment } from '../version';
import { useStore, useUi } from './hooks';

type Format = 'pdf' | 'docx' | 'xlsx' | 'csv';
type Kind = 'bom' | 'list' | 'rfq';
const MIME: Record<Format, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv;charset=utf-8',
};
const KIND_FILE: Record<Kind, string> = { bom: 'bom', list: 'shopping-list', rfq: 'rfq' };

/** A table without its tick-box columns (CSV has nothing to tick). */
function withoutChecks(t: Table): Table {
  const keep = t.columns.map((c) => c.kind !== 'check');
  const pick = <T,>(xs: T[]) => xs.filter((_, i) => keep[i]);
  return { columns: pick(t.columns), rows: t.rows.map(pick), ...(t.total ? { total: pick(t.total) } : {}) };
}

export function ReportsSection() {
  const s = useStore();
  const { derived } = useUi();
  const m = useMatching();
  const [kind, setKind] = useState<Kind>('bom');
  const [group, setGroup] = useState<BomGroup>('trade');
  const [detailed, setDetailed] = useState(false);
  const [prices, setPrices] = useState(true);
  const [supplier, setSupplier] = useState('');
  const [busy, setBusy] = useState<Format | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const t = derived.takeoff2;
  const items = t.items.filter((i) => i.withWaste > 0 || i.gaps > 0);
  const stale = m !== null && m.designRevision !== t.designRevision;
  const usable = m && !stale ? m : null;
  const suppliers = usable ? shoppingSuppliers(usable.results as MatchResult[], [...usable.terms.values()]) : [];
  const needsProducts = kind !== 'bom';
  const pickedSupplier = suppliers.some((x) => x.supplierId === supplier) ? supplier : '';

  const build = async (): Promise<ReportDoc> => {
    const dep = await fetchDeployment();
    const at = new Date();
    const project = {
      name: s.doc.name || 'Untitled design',
      revision: t.designRevision,
      appVersion: dep?.version ?? RELEASE.version,
      ...(dep ? { build: `Build ${dep.build}, ${dep.commit}` } : {}),
    };
    const delivered = usable
      ? deliveredCost(usable.results as MatchResult[], usable.terms, usable.taxRate, new Date(usable.checkedAt), {
          pickup: usable.pickup,
        })
      : null;
    if (kind !== 'bom') {
      if (!usable) throw new Error('check products first');
      return shoppingReport(
        {
          project,
          at,
          matches: usable.results as MatchResult[],
          terms: [...usable.terms.values()],
          contacts: usable.contacts ?? [],
          delivered,
          pickup: usable.pickup,
          ...(usable.zip ? { zip: usable.zip } : {}),
        },
        { kind, prices, ...(pickedSupplier ? { supplierId: pickedSupplier } : {}) },
      );
    }
    return bomReport(
      {
        project,
        at,
        items: items.map((i) => ({
          itemKey: i.itemKey,
          label: i.label,
          unit: i.unit,
          required: i.required,
          withWaste: i.withWaste,
          confidence: i.confidence,
          gaps: i.gaps,
          trade: i.trade,
          csi: i.csi,
        })),
        ...(usable
          ? { matches: usable.results as MatchResult[], delivered, ...(usable.zip ? { zip: usable.zip } : {}) }
          : {}),
      },
      { group, prices, form: detailed ? 'detailed' : 'condensed' },
    );
  };

  const make = async (f: Format) => {
    setBusy(f);
    setErr(null);
    try {
      const doc = await build();
      const tables = doc.sections.filter((x) => x.table);
      // CSV holds the bill of materials table, or each supplier's lines under its name
      const csv = () =>
        '﻿' +
        (kind === 'bom'
          ? toCsv(doc.sections.find((x) => x.heading === 'Bill of materials')!.table!)
          : tables.map((x) => `${x.heading}\r\n${toCsv(withoutChecks(x.table!))}`).join('\r\n'));
      const bytes =
        f === 'pdf' ? await reportPdf(doc) : f === 'docx' ? toDocx(doc) : f === 'xlsx' ? toXlsx(doc) : csv();
      const who = pickedSupplier
        ? `-${safeFileName(suppliers.find((x) => x.supplierId === pickedSupplier)!.name)}`
        : '';
      const name = `${safeFileName(s.doc.name || 'design')}-${kind === 'bom' && !prices ? 'bom-rfq' : KIND_FILE[kind]}${who}-r${t.designRevision}.${f}`;
      download(name, bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type: MIME[f] }));
      setLast(`${name} (${tables.reduce((n, x) => n + x.table!.rows.length, 0)} lines)`);
    } catch (e) {
      setErr(`The report could not be made: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="section" id="reports">
      <h3>Reports</h3>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <label className="fine">
          Report{' '}
          <select className="input" id="report-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            <option value="bom">Bill of materials</option>
            <option value="list">Shopping list per supplier</option>
            <option value="rfq">Request for quotation per supplier</option>
          </select>
        </label>
        {kind === 'bom' ? (
          <>
            <label className="fine">
              Group by{' '}
              <select
                className="input"
                id="report-group"
                value={group}
                onChange={(e) => setGroup(e.target.value as BomGroup)}
              >
                <option value="trade">trade</option>
                <option value="supplier">supplier</option>
                <option value="csi">CSI division</option>
                <option value="none">no grouping</option>
              </select>
            </label>
            <label className="check fine">
              <input
                type="checkbox"
                id="report-detailed"
                checked={detailed}
                onChange={(e) => setDetailed(e.target.checked)}
              />{' '}
              Detailed columns
            </label>
          </>
        ) : (
          <label className="fine">
            Supplier{' '}
            <select
              className="input"
              id="report-supplier"
              value={pickedSupplier}
              onChange={(e) => setSupplier(e.target.value)}
            >
              <option value="">all ({suppliers.length})</option>
              {suppliers.map((x) => (
                <option key={x.supplierId} value={x.supplierId}>
                  {x.name} ({x.lines})
                </option>
              ))}
            </select>
          </label>
        )}
        {kind !== 'rfq' && (
          <label className="check fine">
            <input type="checkbox" id="report-prices" checked={prices} onChange={(e) => setPrices(e.target.checked)} />{' '}
            Include prices
            {kind === 'bom' ? ' (off: request for quotation)' : ''}
          </label>
        )}
      </div>
      <p className="fine">
        {kind === 'bom'
          ? `From this design's takeoff (revision ${t.designRevision}, ${items.length} items)${usable ? ` and the products approved at the last check (${new Date(usable.checkedAt).toLocaleString()}${usable.zip ? `, ZIP ${usable.zip}` : ''}).` : '.'}`
          : kind === 'list'
            ? 'What to buy from each supplier: packs, SKU, a link (QR code in the PDF), and boxes to tick when purchased and received. Nothing is ordered.'
            : 'The approved lines for each supplier without any price, with blank columns for their price, availability and lead time. You send it yourself; the app sends nothing.'}
      </p>
      {!m && (
        <p className="fine" id="reports-note">
          {needsProducts
            ? 'Check products under Products and prices first: shopping lists and requests for quotation list approved products.'
            : 'Products have not been checked in this session: the bill of materials lists quantities, with products "Not selected".'}
        </p>
      )}
      {stale && (
        <p className="note warn" id="reports-note">
          The design changed after products were checked:{' '}
          {needsProducts
            ? 'check products again to make this report.'
            : 'the report lists the current quantities without products. Check products again to include them.'}
        </p>
      )}
      <div className="row">
        {(['pdf', 'docx', 'xlsx', 'csv'] as Format[]).map((f) => (
          <button
            key={f}
            className="btn small"
            id={`btn-report-${f}`}
            disabled={busy !== null || !items.length || (needsProducts && !usable)}
            onClick={() => void make(f)}
          >
            {busy === f ? 'Making…' : { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', csv: 'CSV' }[f]}
          </button>
        ))}
      </div>
      {last && (
        <p className="fine" id="report-last">
          Downloaded {last}.
        </p>
      )}
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
    </div>
  );
}
