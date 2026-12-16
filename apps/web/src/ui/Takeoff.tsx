/**
 * Material takeoff (T1): item totals from the assembly library, each expandable to the records
 * behind it with formula, inputs, waste, rounding, confidence and source geometry. Quantities
 * only: prices come from the purchase step, never from here.
 */
import { useState } from 'react';
import type { ItemTotal, QuantityRecord, TakeoffV2 } from '@contain3r/engine';
import { directorySearchUrl, suppliersForTrade } from '@contain3r/catalog';
import { focusItem } from '../actions';
import { download } from '../export';
import { useEditor, usePlan, useUi } from './hooks';

const CONF_LABEL: Record<QuantityRecord['confidence'], string> = {
  measured: 'measured',
  derived: 'derived (ratio)',
  'preliminary-engineering': 'engineering',
  'engineer-specified': 'engineer-specified',
  allowance: 'allowance',
};

export const fmtQty = (q: number | null, unit: string) =>
  q === null ? '—' : unit === 'ea' ? String(Math.round(q)) : q.toLocaleString('en-US', { maximumFractionDigits: unit === 'cy' || unit === 'gal' ? 2 : 1 });

/** CSV cell: quoted, with spreadsheet formula injection neutralised. */
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export function takeoffCsv(t: TakeoffV2): string {
  const head = ['record id', 'item', 'label', 'unit', 'required', 'with waste', 'waste factor', 'waste source', 'rounding', 'confidence', 'formula', 'inputs', 'gap', 'engineering', 'assembly', 'subject', 'level', 'trade', 'CSI', 'design revision'];
  const rows = t.records.map((r) => [
    r.id,
    r.itemKey,
    r.label,
    r.unit,
    r.required,
    r.withWaste,
    r.waste?.factor ?? '',
    r.waste?.source ?? '',
    r.rounding,
    r.confidence,
    r.formula ?? '',
    Object.entries(r.inputs)
      .map(([k, v]) => `${k}=${+v.value.toFixed(4)} ${v.unit} (${v.from})`)
      .join('; '),
    r.gap ?? '',
    r.engineering ? `${r.engineering.checklistItem}: ${r.engineering.reason}` : '',
    `${r.assembly.id}@${r.assembly.version}`,
    `${r.subject.kind} ${r.subject.label} ${r.subject.id}`,
    r.levelId ?? '',
    r.trade,
    r.csi,
    r.revision,
  ]);
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

function RecordDetail({ r }: { r: QuantityRecord }) {
  const ed = useEditor();
  const plan = usePlan();
  const first = r.sources[0]?.entityId;
  return (
    <li className="to-rec" data-record={r.id}>
      <div>
        <b>{r.label}</b> · {r.subject.label}{' '}
        {first && ed.store.doc.entities[first] && (
          <button className="linklike" onClick={() => focusItem(ed, plan.current, [first])}>
            show
          </button>
        )}
      </div>
      {r.gap ? (
        <div className="to-gap">
          <b>Not quantified:</b> {r.gap}
        </div>
      ) : (
        <>
          <div className="to-formula">
            <code>{r.formula}</code> = {fmtQty(r.required, r.unit)} {r.unit}
            {r.waste && (
              <>
                {' '}
                × (1 + {r.waste.factor}) waste{r.rounding === 'ceil' ? ', rounded up' : ''} = <b>{fmtQty(r.withWaste, r.unit)}</b>
              </>
            )}
            {!r.waste && r.rounding === 'ceil' && <> → rounded up {fmtQty(r.withWaste, r.unit)}</>}
          </div>
          <ul className="to-inputs">
            {Object.entries(r.inputs).map(([k, v]) => (
              <li key={k}>
                <code>{k}</code> = {+v.value.toFixed(4)} {v.unit} — {v.from}
              </li>
            ))}
            {r.waste && (
              <li>
                waste <code>{r.waste.param}</code> = {r.waste.factor} — {r.waste.source}
              </li>
            )}
          </ul>
        </>
      )}
      {r.engineering && (
        <div className="to-eng">
          <span className="tag eng">engineering</span> {r.engineering.reason} Checklist: {r.engineering.checklistItem}.
        </div>
      )}
      {r.assumptions.length > 0 && <div className="fine">Assumptions: {r.assumptions.join(' ')}</div>}
      <div className="fine">
        {r.assembly.id} v{r.assembly.version} · {CONF_LABEL[r.confidence]} · CSI {r.csi} · computed at revision {r.revision}
      </div>
    </li>
  );
}

function ItemRow({ it, records, changed }: { it: ItemTotal; records: QuantityRecord[]; changed: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr data-item={it.itemKey} className={changed ? 'to-changed' : undefined}>
        <td>
          <button className="linklike" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? '▾' : '▸'} {it.label}
          </button>{' '}
          {it.gaps < it.records && it.confidence === 'preliminary-engineering' && <span className="tag eng">engineering</span>}
          {it.gaps < it.records && it.confidence === 'derived' && <span className="tag">ratio</span>}
          {it.gaps > 0 && <span className="tag warn">{it.gaps === it.records ? 'missing quantity' : `${it.gaps} missing`}</span>}
        </td>
        <td className="n">{it.gaps === it.records ? '—' : fmtQty(it.withWaste, it.unit)}</td>
        <td>{it.unit}</td>
      </tr>
      {open && (
        <tr className="to-detail">
          <td colSpan={3}>
            <ul>
              {records.map((r) => (
                <RecordDetail key={r.id} r={r} />
              ))}
            </ul>
            <SupplierLinks query={it.label} trade={it.trade} />
          </td>
        </tr>
      )}
    </>
  );
}

export function MaterialTakeoffSection() {
  const ed = useEditor();
  const { derived } = useUi();
  const t = derived.takeoff2;
  const [trade, setTrade] = useState('all');
  const byItem = new Map<string, QuantityRecord[]>();
  for (const r of t.records) {
    let a = byItem.get(r.itemKey);
    if (!a) byItem.set(r.itemKey, (a = []));
    a.push(r);
  }
  const changed = new Set(t.changed);
  const trades = [...new Set(t.items.map((i) => i.trade))];
  const items = t.items.filter((i) => trade === 'all' || i.trade === trade);
  const eng = t.records.filter((r) => r.confidence === 'preliminary-engineering');
  const gaps = t.records.filter((r) => r.gap);
  return (
    <div className="section" id="takeoff2">
      <h2>Material takeoff (assemblies)</h2>
      <p className="fine">
        Quantities from the design through the assembly library: {t.records.length} records ({t.byConfidence.measured} measured, {t.byConfidence.derived} from ratios,{' '}
        {t.byConfidence['preliminary-engineering']} needing engineering). Waste factors and ratios are editable defaults marked “contain3r default — verify”. No prices here.
      </p>
      <div className="row">
        <label>
          Trade{' '}
          <select value={trade} onChange={(e) => setTrade(e.target.value)} id="takeoff2-trade">
            <option value="all">All</option>
            {trades.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <button className="btn small" id="btn-takeoff2-settings" onClick={() => ed.setUi({ modal: 'takeoff-settings' })}>
          Takeoff settings…
        </button>
        <button className="btn small" id="btn-takeoff2-csv" onClick={() => download('material-takeoff.csv', new Blob([takeoffCsv(t)], { type: 'text/csv' }))}>
          Export CSV
        </button>
      </div>
      {t.items.length === 0 ? (
        <p className="fine">Add containers, walls, openings or outdoor items to see quantities.</p>
      ) : (
        <table className="qty" id="takeoff2-table">
          <thead>
            <tr>
              <th>Item (click for formula and sources)</th>
              <th className="n">Qty incl. waste</th>
              <th>Unit</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <ItemRow key={it.itemKey} it={it} records={byItem.get(it.itemKey) ?? []} changed={(byItem.get(it.itemKey) ?? []).some((r) => changed.has(r.id))} />
            ))}
          </tbody>
        </table>
      )}
      {t.changed.length > 0 && t.designRevision > 1 && (
        <p className="fine" id="takeoff2-changed">
          Last edit changed {t.changed.length} record{t.changed.length === 1 ? '' : 's'} (highlighted).
        </p>
      )}
      {eng.length > 0 && (
        <div className="note warn" id="takeoff2-engineering">
          <b>{eng.length} quantities are placeholders until a licensed engineer sizes them:</b>{' '}
          {[...new Set(eng.map((r) => r.engineering?.checklistItem).filter(Boolean))].join('; ')}.
        </div>
      )}
      {gaps.length > 0 && (
        <div className="note" id="takeoff2-gaps">
          <b>{gaps.length} items cannot be quantified from the design yet</b> (for example {gaps[0]!.label.toLowerCase()}: {gaps[0]!.gap})
        </div>
      )}
    </div>
  );
}

/** "Search at" links to the suppliers' own websites (supplier directory): links only, no prices. */
export function SupplierLinks({ query, trade }: { query: string; trade: string }) {
  const q = query.replace(/\s*\([^)]*\)\s*$/, '');
  const list = suppliersForTrade(trade);
  if (!list.length || !q.trim()) return null;
  return (
    <p className="supplier-links fine" data-trade={trade}>
      Search at:{' '}
      {list.map((sup, i) => (
        <span key={sup.key}>
          {i > 0 && ' · '}
          <a href={directorySearchUrl(sup, q)!} target="_blank" rel="noopener noreferrer" title={`${sup.name} (${sup.coverage}): ${sup.notes}`}>
            {sup.name}
          </a>
        </span>
      ))}{' '}
      <span>— links, no API key needed: they open the supplier&apos;s own site; its prices are not imported (record a quote to use one).</span>
    </p>
  );
}
