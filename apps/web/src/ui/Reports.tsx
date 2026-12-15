/**
 * Report builder (first report: bill of materials). One snapshot (takeoff of the current
 * design revision plus the last product check) rendered to PDF, Word (DOCX), Excel (XLSX) or
 * CSV. Options: grouping, condensed or detailed columns, with or without prices (RFQ).
 */
import { useState } from 'react';
import { deliveredCost, type MatchResult } from '@contain3r/catalog';
import { bomReport, toCsv, toDocx, toXlsx, type BomGroup, type ReportDoc } from '@contain3r/reports';
import { download, safeFileName } from '../export';
import { reportPdf } from '../reportPdf';
import { useMatching } from '../matchingStore';
import { RELEASE, fetchDeployment } from '../version';
import { useStore, useUi } from './hooks';

type Format = 'pdf' | 'docx' | 'xlsx' | 'csv';
const MIME: Record<Format, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv;charset=utf-8',
};

export function ReportsSection() {
  const s = useStore();
  const { derived } = useUi();
  const m = useMatching();
  const [group, setGroup] = useState<BomGroup>('trade');
  const [detailed, setDetailed] = useState(false);
  const [prices, setPrices] = useState(true);
  const [busy, setBusy] = useState<Format | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const t = derived.takeoff2;
  const items = t.items.filter((i) => i.withWaste > 0 || i.gaps > 0);
  const stale = m !== null && m.designRevision !== t.designRevision;

  const build = async (): Promise<ReportDoc> => {
    const dep = await fetchDeployment();
    const at = new Date();
    return bomReport(
      {
        project: {
          name: s.doc.name || 'Untitled design',
          revision: t.designRevision,
          appVersion: dep?.version ?? RELEASE.version,
          ...(dep ? { build: `Build ${dep.build}, ${dep.commit}` } : {}),
        },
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
        ...(m && !stale
          ? {
              matches: m.results as (MatchResult & { supplierName?: string })[],
              delivered: deliveredCost(m.results as MatchResult[], m.terms, m.taxRate, new Date(m.checkedAt), {
                pickup: m.pickup,
              }),
              ...(m.zip ? { zip: m.zip } : {}),
            }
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
      const bytes =
        f === 'pdf'
          ? await reportPdf(doc)
          : f === 'docx'
            ? toDocx(doc)
            : f === 'xlsx'
              ? toXlsx(doc)
              : '﻿' + toCsv(doc.sections.find((x) => x.heading === 'Bill of materials')!.table!);
      const name = `${safeFileName(s.doc.name || 'design')}-${prices ? 'bom' : 'rfq'}-r${t.designRevision}.${f}`;
      download(name, bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type: MIME[f] }));
      setLast(`${name} — ${doc.sections.find((x) => x.heading === 'Bill of materials')!.table!.rows.length} lines`);
    } catch (e) {
      setErr(`The report could not be made: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="section" id="reports">
      <h3>Reports</h3>
      <p className="fine">
        Bill of materials from this design's takeoff (revision {t.designRevision}, {items.length} items)
        {m && !stale
          ? ` and the products approved at the last check (${new Date(m.checkedAt).toLocaleString()}${m.zip ? `, ZIP ${m.zip}` : ''}).`
          : '.'}
      </p>
      {!m && (
        <p className="fine" id="reports-note">
          Products have not been checked in this session: the report lists quantities, with products "Not selected". Run
          Products and prices first for products and prices.
        </p>
      )}
      {stale && (
        <p className="note warn" id="reports-note">
          The design changed after products were checked: the report lists the current quantities without products.
          Check products again to include them.
        </p>
      )}
      <div className="row" style={{ flexWrap: 'wrap' }}>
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
        <label className="check fine">
          <input type="checkbox" id="report-prices" checked={prices} onChange={(e) => setPrices(e.target.checked)} />{' '}
          Include prices (off: request for quotation)
        </label>
      </div>
      <div className="row">
        {(['pdf', 'docx', 'xlsx', 'csv'] as Format[]).map((f) => (
          <button
            key={f}
            className="btn small"
            id={`btn-report-${f}`}
            disabled={busy !== null || !items.length}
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
