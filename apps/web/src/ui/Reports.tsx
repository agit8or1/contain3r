/**
 * Report builder: the complete project report, bill of materials, shopping lists and requests
 * for quotation. Each is built
 * from one snapshot (the takeoff of the current design revision plus the last product check)
 * and rendered to PDF, Word (DOCX), Excel (XLSX) or CSV. Files are downloaded only: nothing is
 * sent to suppliers or ordered.
 */
import type { Design } from '@contain3r/model/v4';
import { useState } from 'react';
import { deliveredCost, type MatchResult } from '@contain3r/catalog';
import {
  CONSTRUCTION_SECTIONS,
  CONSTRUCTION_SECTION_LABEL,
  PRICED_ONLY,
  PROJECT_SECTIONS,
  PROJECT_SECTION_LABEL,
  quoteTrades,
  shoppingSuppliers,
  csvText,
  toCsv,
  type BomGroup,
  type BomInput,
  type ConstructionSection,
  type ProjectSection,
  type ReportDoc,
  type Table,
} from '@contain3r/reports';
import { finishSchedule } from '@contain3r/render3d';
import { download, safeFileName } from '../export';
import { reportPdf } from '../reportPdf';
import { loadReports } from '../reportsLoader';
import { docxImages, projectChecks, projectContractors, projectDrawings, projectFacts, type ProjectDrawings } from '../projectReport';
import { priceBook } from '../priceBook';
import { useMatching } from '../matchingStore';
import { makerLabel } from '@contain3r/render2d';
import { madeBy } from '../version';
import { useStore, useUi } from './hooks';

type Format = 'pdf' | 'docx' | 'xlsx' | 'csv';
type Kind = 'comparison' | 'project' | 'construction' | 'quote' | 'bom' | 'list' | 'rfq';
const MIME: Record<Format, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv;charset=utf-8',
};
/** versions beside this design in one comparison */
const MOST_VERSIONS = 4;
const KIND_FILE: Record<Kind, string> = { comparison: 'design-comparison', project: 'project-report', construction: 'construction-schedules', quote: 'quote-request', bom: 'bom', list: 'shopping-list', rfq: 'rfq' };

/** A table without its tick-box columns (CSV has nothing to tick). */
function withoutChecks(t: Table): Table {
  const keep = t.columns.map((c) => c.kind !== 'check');
  const pick = <T,>(xs: T[]) => xs.filter((_, i) => keep[i]);
  return { columns: pick(t.columns), rows: t.rows.map(pick), ...(t.total ? { total: pick(t.total) } : {}) };
}

export function ReportsSection() {
  const s = useStore();
  const { derived, ui } = useUi();
  const m = useMatching();
  const [kind, setKind] = useState<Kind>('project');
  const [parts, setParts] = useState<ProjectSection[]>([...PROJECT_SECTIONS]);
  const [cparts, setCparts] = useState<ConstructionSection[]>([...CONSTRUCTION_SECTIONS]);
  const [trade, setTrade] = useState('');
  const [group, setGroup] = useState<BomGroup>('trade');
  const [detailed, setDetailed] = useState(false);
  const [prices, setPrices] = useState(true);
  const [supplier, setSupplier] = useState('');
  const [busy, setBusy] = useState<Format | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const versions = Object.values(s.doc.alternatives ?? {}).sort((x, y) => x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id));
  const [without, setWithout] = useState<string[]>([]);
  // more columns than this cannot be read on a page
  const chosen = versions.map((v) => v.id).filter((id) => !without.includes(id)).slice(0, MOST_VERSIONS);
  const t = derived.takeoff2;
  const items = t.items.filter((i) => i.withWaste > 0 || i.gaps > 0);
  const stale = m !== null && m.designRevision !== t.designRevision;
  const usable = m && !stale ? m : null;
  const suppliers = usable ? shoppingSuppliers(usable.results as MatchResult[], [...usable.terms.values()]) : [];
  const trades = quoteTrades(t);
  const pickedTrade = trades.includes(trade) ? trade : (trades[0] ?? '');
  const needsProducts = kind === 'list' || kind === 'rfq';
  const pickedSupplier = suppliers.some((x) => x.supplierId === supplier) ? supplier : '';

  const build = async (): Promise<{ doc: ReportDoc; drawings: ProjectDrawings | null }> => {
    const { bomReport, comparisonReport, constructionReport, projectReport, quoteRequest, shoppingReport } = await loadReports();
    const at = new Date();
    const project = {
      name: s.doc.name || 'Untitled design',
      revision: t.designRevision,
      ...madeBy(ui.deployment),
    };
    if (kind === 'comparison')
      return { doc: comparisonReport({ project, at, plans: [{ name: 'This design', design: s.doc }, ...versions.filter((v) => chosen.includes(v.id)).map((v) => ({ name: v.name, design: v.design as Design }))] }), drawings: null };
    if (kind === 'quote') return { doc: quoteRequest({ project, at, takeoff: t }, pickedTrade), drawings: null };
    if (kind === 'construction') {
      const doc = constructionReport({ project, at, doc: s.doc, takeoff: t, prices: priceBook(m), alternatives: Object.values(s.doc.alternatives ?? {}) }, { prices, sections: cparts });
      return { doc, drawings: null };
    }
    const delivered = usable
      ? deliveredCost(usable.results as MatchResult[], usable.terms, usable.taxRate, new Date(usable.checkedAt), {
          pickup: usable.pickup,
        })
      : null;
    if (kind === 'list' || kind === 'rfq') {
      if (!usable) throw new Error('check products first');
      const doc = shoppingReport(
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
      return { doc, drawings: null };
    }
    const bomInput: BomInput = {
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
    };
    if (kind === 'project') {
      const drawings = parts.includes('drawings')
        ? await projectDrawings(s.doc, derived, at.toISOString().slice(0, 10), makerLabel(project))
        : null;
      const doc = projectReport(
        {
          ...bomInput,
          facts: projectFacts(s.doc, derived),
          checks: projectChecks(s.doc, derived),
          drawings: drawings?.figures ?? [],
          finishes: finishSchedule(s.doc),
          ...(s.doc.contractors ? { contractors: projectContractors(s.doc, derived, usable) } : {}),
        },
        { group, prices, sections: parts },
      );
      return { doc, drawings };
    }
    return { doc: bomReport(bomInput, { group, prices, form: detailed ? 'detailed' : 'condensed' }), drawings: null };
  };

  const make = async (f: Format) => {
    setBusy(f);
    setErr(null);
    try {
      const { doc, drawings } = await build();
      const tables = doc.sections.filter((x) => x.table);
      // CSV holds the bill of materials table, or each supplier's lines under its name
      const csv = () =>
        '﻿' +
        (kind === 'bom'
          ? toCsv(doc.sections.find((x) => x.heading === 'Bill of materials')!.table!)
          : tables.map((x) => `${csvText(x.heading)}\r\n${toCsv(withoutChecks(x.table!))}`).join('\r\n'));
      const bytes =
        f === 'pdf'
          ? await reportPdf(doc, drawings?.pdf)
          : f === 'docx'
            ? (await loadReports()).toDocx(doc, new Date(), drawings ? await docxImages(drawings) : undefined)
            : f === 'xlsx'
              ? (await loadReports()).toXlsx(doc)
              : csv();
      // the supplier choice belongs to shopping lists and RFQs only
      const who =
        needsProducts && pickedSupplier
          ? `-${safeFileName(suppliers.find((x) => x.supplierId === pickedSupplier)!.name)}`
          : kind === 'quote'
            ? `-${safeFileName(pickedTrade)}`
            : kind === 'construction' && !prices
              ? '-unpriced'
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
            <option value="project">Complete project report</option>
            <option value="construction">Construction schedules for contractors</option>
            <option value="comparison">Design comparison</option>
            <option value="quote">Quote request for a trade</option>
            <option value="bom">Bill of materials</option>
            <option value="list">Shopping list per supplier</option>
            <option value="rfq">Request for quotation per supplier</option>
          </select>
        </label>
        {kind === 'project' || kind === 'bom' ? (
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
            {kind === 'bom' && (
              <label className="check fine">
                <input
                  type="checkbox"
                  id="report-detailed"
                  checked={detailed}
                  onChange={(e) => setDetailed(e.target.checked)}
                />{' '}
                Detailed columns
              </label>
            )}
          </>
        ) : kind === 'quote' ? (
          <label className="fine">
            Trade{' '}
            <select className="input" id="report-trade" value={pickedTrade} onChange={(e) => setTrade(e.target.value)}>
              {trades.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        ) : kind === 'construction' || kind === 'comparison' ? null : (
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
        {kind !== 'rfq' && kind !== 'quote' && (
          <label className="check fine">
            <input type="checkbox" id="report-prices" checked={prices} onChange={(e) => setPrices(e.target.checked)} />{' '}
            Include prices
            {kind === 'bom' ? ' (off: request for quotation)' : ''}
          </label>
        )}
      </div>
      {kind === 'project' && (
        <fieldset className="row" id="report-parts" style={{ flexWrap: 'wrap', border: 0, padding: 0, margin: 0 }}>
          <legend className="fine">Sections (with a cover page and contents)</legend>
          {PROJECT_SECTIONS.map((p) => (
            <label key={p} className="check fine">
              <input
                type="checkbox"
                id={`report-part-${p}`}
                checked={parts.includes(p)}
                disabled={p === 'costs' && !prices}
                onChange={(e) =>
                  setParts((xs) =>
                    e.target.checked
                      ? PROJECT_SECTIONS.filter((x) => x === p || xs.includes(x))
                      : xs.filter((x) => x !== p),
                  )
                }
              />{' '}
              {PROJECT_SECTION_LABEL[p]}
            </label>
          ))}
        </fieldset>
      )}
      {kind === 'comparison' && versions.length > 0 && (
        <fieldset className="row" id="report-versions" style={{ flexWrap: 'wrap', border: 0, padding: 0, margin: 0 }}>
          <legend className="fine">Compared with this design</legend>
          {versions.map((v) => (
            <label key={v.id} className="check fine">
              <input type="checkbox" data-version={v.id} checked={chosen.includes(v.id)} disabled={!chosen.includes(v.id) && chosen.length >= MOST_VERSIONS} onChange={(e) => setWithout((xs) => (e.target.checked ? xs.filter((x) => x !== v.id) : [...xs, v.id]))} /> {v.name}
            </label>
          ))}
        </fieldset>
      )}
      {kind === 'construction' && (
        <fieldset className="row" id="report-cparts" style={{ flexWrap: 'wrap', border: 0, padding: 0, margin: 0 }}>
          <legend className="fine">Sections</legend>
          {CONSTRUCTION_SECTIONS.map((p) => (
            <label key={p} className="check fine">
              <input
                type="checkbox"
                id={`report-cpart-${p}`}
                checked={cparts.includes(p)}
                disabled={PRICED_ONLY.has(p) && !prices}
                onChange={(e) => setCparts((xs) => CONSTRUCTION_SECTIONS.filter((x) => (x === p ? e.target.checked : xs.includes(x))))}
              />{' '}
              {CONSTRUCTION_SECTION_LABEL[p]}
            </label>
          ))}
        </fieldset>
      )}
      <p className="fine">
        {kind === 'comparison'
          ? versions.length
            ? 'Areas, rooms, steel, services, cost and open points of each version, with the difference from this design. What is not known is named.'
            : 'There is no other version yet. Keep one under Try changes and compare alternatives, or from Optimize Design.'
          : kind === 'construction'
          ? `Schedules from revision ${t.designRevision}. Structural work without an approved, current engineering document is listed apart as unresolved, never as ready to fabricate.`
          : kind === 'quote'
            ? 'Quantities for one trade with blank price columns, and no prices of yours. You send it yourself; the app sends nothing.'
            : kind === 'project'
          ? `Cover, contents, project summary, design checks, costs, a plan sheet per level to scale and a 3D view, and the bill of materials, from revision ${t.designRevision}${usable ? ` and the products approved at the last check (${new Date(usable.checkedAt).toLocaleString()})` : ''}.`
          : kind === 'bom'
            ? `From this design's takeoff (revision ${t.designRevision}, ${items.length} items)${usable ? ` and the products approved at the last check (${new Date(usable.checkedAt).toLocaleString()}${usable.zip ? `, ZIP ${usable.zip}` : ''}).` : '.'}`
            : kind === 'list'
              ? 'What to buy from each supplier: packs, SKU, a link (QR code in the PDF), and boxes to tick when purchased and received. Nothing is ordered.'
              : 'The approved lines for each supplier without any price, with blank columns for their price, availability and lead time. You send it yourself; the app sends nothing.'}
      </p>
      {!m && kind !== 'comparison' && (
        <p className="fine" id="reports-note">
          {needsProducts
            ? 'Check products under Products and prices first: shopping lists and requests for quotation list approved products.'
            : kind === 'construction' || kind === 'quote'
              ? 'Products have not been checked in this session: costs use only the prices and rates entered in the project.'
              : `Products have not been checked in this session: the ${kind === 'project' ? 'report' : 'bill of materials'} lists quantities, with products "Not selected".`}
        </p>
      )}
      {stale && kind !== 'comparison' && (
        <p className="note warn" id="reports-note">
          The design changed after products were checked:{' '}
          {needsProducts
            ? 'check products again to make this report.'
            : 'the report lists the current quantities without products. Check products again to include them.'}
        </p>
      )}
      <div className="row">
        {(kind === 'project'
          ? (['pdf', 'docx', 'xlsx'] as Format[])
          : (['pdf', 'docx', 'xlsx', 'csv'] as Format[])
        ).map((f) => (
          <button
            key={f}
            className="btn small"
            id={`btn-report-${f}`}
            disabled={
              busy !== null || (kind === 'comparison' ? !chosen.length : kind === 'project' ? !parts.length : kind === 'construction' ? !cparts.length || !items.length : !items.length) || (needsProducts && !usable)
            }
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
