/**
 * Material takeoff (T1): item totals from the assembly library, each expandable to the records
 * behind it with formula, inputs, waste, rounding, confidence and source geometry. Quantities
 * only: prices come from the purchase step, never from here.
 */
import { inText } from '@contain3r/model/v4';
import { BoardCuttingSection } from './BoardCutting';
import { useMemo, useState } from 'react';
import { GYPSUM_ITEM, SHEET_SIZES, boardSurfaces, cutAll, floorSheetPlan, planLinear, planSheets, sheetSavings, sheetsAtHand, type BoardSurface, type ItemTotal, type QuantityRecord, type SheetSize, type StockResult, type TakeoffV2 } from '@contain3r/engine';
import { directorySearchUrl, suppliersForTrade } from '@contain3r/catalog';
import { focusItem } from '../actions';
import { download } from '../export';
import { useEditor, usePlan, useStore, useUi } from './hooks';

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
  const ed = useEditor();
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
            <button className="linklike" data-role="show-item" onClick={() => ed.setUi({ inspectItem: it.itemKey })}>
              Show in model
            </button>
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
      <SheetSizeSection t={t} />
      <FloorSheets />
      <LinearStockSection t={t} />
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
          <b>{gaps.length} items cannot be quantified from the design yet</b> (for example {inText(gaps[0]!.label)}: {gaps[0]!.gap})
        </div>
      )}
    </div>
  );
}

/**
 * Sheet sizes for the gypsum board (data-sources directive §7): every boarded surface laid out
 * with each stock size; board bought, waste and butt joints; proven optimal where the layout
 * reaches the area lower bound, heuristic otherwise. Board only, never prices.
 */
function SheetSizeSection({ t }: { t: TakeoffV2 }) {
  const { doc } = useStore();
  const [all, setAll] = useState(false);
  const [detail, setDetail] = useState(false);
  const [diagram, setDiagram] = useState<string | null>(null);
  const metric = doc.units === 'metric';
  const { plan, skipped } = useMemo(() => {
    const { surfaces, skipped } = boardSurfaces(doc, t);
    return { plan: planSheets(surfaces, all ? SHEET_SIZES : SHEET_SIZES.filter((z) => z.system === (metric ? 'metric' : 'imperial'))), skipped };
  }, [doc, t, all, metric]);
  if (!plan.surfaces.length) return null;
  const area = (m2: number) => (metric ? `${m2.toFixed(1)} m²` : `${Math.round(m2 * 10.7639)} sf`);
  const takeoffSf = t.items.find((i) => i.itemKey === GYPSUM_ITEM)?.withWaste ?? null;
  const best = plan.results.find((r) => r.size.id === plan.recommended) ?? null;
  const surf = new Map(plan.surfaces.map((x) => [x.id, x]));
  const saved = sheetSavings(plan);
  return (
    <div id="sheet-sizes" style={{ marginTop: 10 }}>
      <h3>Sheet sizes (gypsum board)</h3>
      <p className="fine">
        {plan.surfaces.length} boarded surfaces laid out with each stock size. The takeoff counts board as an area{takeoffSf !== null ? ` (${fmtQty(takeoffSf, 'sf')} sf with waste)` : ''}; this shows which length to buy for these walls and ceilings.
      </p>
      <table className="qty" id="sheet-sizes-table">
        <thead>
          <tr>
            <th>Size</th>
            <th className="n">Sheets</th>
            <th className="n">Board</th>
            <th className="n">Waste</th>
            <th className="n" title="Butt joints: where two sheet ends meet inside a run">
              Joints
            </th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {plan.results.map((r) => (
            <tr key={r.size.id} data-size={r.size.id} className={r.size.id === plan.recommended ? 'sheet-best' : undefined}>
              <td>
                {r.size.label.replace(/ × /, '×')}
                {r.size.id === plan.recommended && <span className="tag ok">least board</span>}
              </td>
              <td className="n">{r.sheets}</td>
              <td className="n">{area(r.boardAreaM2)}</td>
              <td className="n">{Math.round(r.waste * 100)}%</td>
              <td className="n">{r.buttJoints}</td>
              <td title={r.proven ? `Reaches the area lower bound (${r.lowerBound} sheets): no layout uses fewer` : `Heuristic: the area lower bound is ${r.lowerBound} sheets; a better layout may exist`}>{r.proven ? 'proven' : 'heuristic'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {best && saved && (
        <dl className="find-details" id="sheet-savings">
          <dt>Measured</dt>
          <dd>{area(best.surfaceAreaM2)} of walls and ceilings</dd>
          <dt>To buy</dt>
          <dd>
            {best.sheets - sheetsAtHand(doc, best)} sheets of {best.size.label}{sheetsAtHand(doc, best) > 0 ? ` (${best.sheets} needed, ${sheetsAtHand(doc, best)} at hand)` : ''}, {area((best.boardAreaM2 * (best.sheets - sheetsAtHand(doc, best))) / Math.max(1, best.sheets))}
          </dd>
          <dt>Waste</dt>
          <dd>
            {area(Math.max(0, best.boardAreaM2 - best.surfaceAreaM2))}, of which {area(saved.reusableM2)} in pieces long enough to use again
          </dd>
          <dt>Potential saving</dt>
          <dd>{saved.savedM2 > 0.05 ? `${area(saved.savedM2)} less board than with ${saved.against.label}` : 'none: the sizes compared take the same amount'}</dd>
        </dl>
      )}
      <p className="fine">
        <i>Proven</i>: the count equals the area lower bound, so no layout uses fewer sheets. <i>Heuristic</i>: a good layout, not shown to be the best (hover for the bound).
      </p>
      <BoardCuttingSection />
      <div className="row">
        <label className="fine">
          <input type="checkbox" id="sheet-sizes-all" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show imperial and metric sizes
        </label>
        {best && (
          <button className="linklike" id="sheet-sizes-detail" aria-expanded={detail} onClick={() => setDetail(!detail)}>
            {detail ? '▾' : '▸'} Layout per surface ({best.size.label})
          </button>
        )}
      </div>
      {detail && best && (
        <table className="qty" id="sheet-sizes-layout">
          <thead>
            <tr>
              <th>Surface</th>
              <th className="n">Size</th>
              <th>Hung</th>
              <th className="n">Sheets</th>
              <th>Cutting diagram</th>
            </tr>
          </thead>
          <tbody>
            {best.layouts.map((l) => {
              const x = surf.get(l.surfaceId)!;
              const len = (mm: number) => (metric ? `${Math.round(mm)}` : `${(mm / 304.8).toFixed(2)}′`);
              return (
                <tr key={l.surfaceId}>
                  <td title={x.from}>{x.label}</td>
                  <td className="n">
                    {len(x.runMm)} × {len(x.acrossMm)}
                  </td>
                  <td>{l.orientation === 'vertical' ? (x.kind === 'ceiling' ? 'across' : 'vertical') : x.kind === 'ceiling' ? 'lengthwise' : 'horizontal'}</td>
                  <td className="n">{l.sheets}</td>
                  <td>
                    <button className="linklike" data-role="diagram" aria-expanded={diagram === l.surfaceId} onClick={() => setDiagram(diagram === l.surfaceId ? null : l.surfaceId)}>
                      {diagram === l.surfaceId ? 'Hide' : 'Show'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {detail && best && diagram && surf.get(diagram) && <SheetDiagram s={surf.get(diagram)!} all={plan.surfaces} size={best.size} metric={metric} />}
      {skipped.length > 0 && <p className="fine">Not laid out (sizes unknown): {skipped.join(', ')}.</p>}
      <ul className="fine">
        {plan.assumptions.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </div>
  );
}

const lenLabel = (mm: number, metric: boolean) => {
  if (metric) return `${Math.round(mm).toLocaleString('en-US')} mm`;
  const inches = mm / 25.4;
  let ft = Math.floor(inches / 12 + 1e-9);
  let i = Math.round((inches - ft * 12) * 8) / 8;
  if (i >= 12) {
    ft++;
    i = 0;
  }
  const frac = i % 1 ? ` ${['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'][Math.round((i % 1) * 8)]}` : '';
  return `${ft}′ ${Math.floor(i)}${frac}″`;
};

/**
 * Cutting diagram of one surface: where each piece of board goes, numbered by the sheet it is
 * cut from (the same layout that counts the sheets). Drawn to scale, seen from the room.
 */
/** The new floors of the containers, sawn from the sheet entered under Foundation. */
function FloorSheets() {
  const { doc } = useStore();
  const plan = useMemo(() => floorSheetPlan(doc), [doc]);
  const [open, setOpen] = useState<string | null>(null);
  if (!plan) return null;
  const metric = doc.units === 'metric';
  const r = plan.results[0]!;
  const s = plan.surfaces.find((x) => x.id === open);
  return (
    <div id="floor-sheets" style={{ marginTop: 10 }}>
      <h3>Replacement floor sheets</h3>
      <p className="fine">
        {r.sheets} sheets of {plan.size.label} for {plan.surfaces.length} {plan.surfaces.length === 1 ? 'container' : 'containers'}, {Math.round(r.waste * 100)}% waste, {r.buttJoints} joints between sheet ends.
      </p>
      <table className="qty">
        <tbody>
          {r.layouts.map((l) => (
            <tr key={l.surfaceId}>
              <td>{plan.surfaces.find((x) => x.id === l.surfaceId)!.label}</td>
              <td className="n">{l.sheets} sheets</td>
              <td>
                <button className="linklike" aria-expanded={open === l.surfaceId} onClick={() => setOpen(open === l.surfaceId ? null : l.surfaceId)}>
                  {open === l.surfaceId ? 'Hide the cuts' : 'Show the cuts'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {s && <SheetDiagram s={s} all={plan.surfaces} size={plan.size} metric={metric} kerfMm={plan.kerfMm} />}
      <ul className="fine">
        {plan.assumptions.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </div>
  );
}

function SheetDiagram({ s, all, size, metric, kerfMm = 0 }: { s: BoardSurface; all: readonly BoardSurface[]; size: SheetSize; metric: boolean; kerfMm?: number }) {
  const c = useMemo(() => cutAll(all, size, kerfMm), [all, size, kerfMm])[all.indexOf(s)]!;
  const W = s.runMm;
  const H = s.acrossMm;
  const font = Math.max(W, H) / 40;
  const fill = { whole: 'var(--panel-2)', new: 'var(--warn-bg)', offcut: 'var(--ok)' } as const;
  const reused = c.pieces.filter((p) => p.cut === 'offcut');
  return (
    <div id="sheet-diagram" data-surface={s.id} style={{ marginTop: 8 }}>
      <div className="fine">
        <b>{s.label}</b>, {lenLabel(W, metric)} × {lenLabel(H, metric)}: {c.sheets} sheets of {size.label}, {s.kind === 'floor' ? 'laid' : 'hung'} {c.orientation === 'vertical' ? (s.kind !== 'wall' ? 'across' : 'vertically') : s.kind !== 'wall' ? 'lengthwise' : 'horizontally'}. Numbers are the sheet each piece is cut from.
      </div>
      <svg viewBox={`${-font} ${-font} ${W + 2 * font} ${H + 2 * font}`} style={{ width: '100%', maxHeight: 260, background: 'var(--bg)' }} role="img" aria-label={`Cutting diagram, ${s.label}`}>
        <g transform={`translate(0 ${H}) scale(1 -1)`}>
          {c.pieces.map((p, k) => (
            <rect key={k} x={p.x} y={p.y} width={p.w} height={p.h} fill={fill[p.cut]} fillOpacity={p.cut === 'offcut' ? 0.35 : 1} stroke="var(--text)" strokeWidth={font / 12} data-sheet={p.sheet} data-cut={p.cut} />
          ))}
          <rect x={0} y={0} width={W} height={H} fill="none" stroke="var(--text)" strokeWidth={font / 5} />
        </g>
        {c.pieces.map((p, k) => (
          <text key={k} x={p.x + p.w / 2} y={H - (p.y + p.h / 2)} fontSize={font} textAnchor="middle" dominantBaseline="middle" fill="var(--text)">
            {p.sheet}
            {p.ripped ? '*' : ''}
          </text>
        ))}
      </svg>
      <div className="fine">
        <span style={{ background: 'var(--panel-2)', padding: '0 6px', whiteSpace: 'nowrap', display: 'inline-block' }}>whole length</span> <span style={{ background: 'var(--warn-bg)', padding: '0 6px', whiteSpace: 'nowrap', display: 'inline-block' }}>cut from a new sheet</span>{' '}
        <span style={{ outline: '2px solid var(--ok)', padding: '0 6px', whiteSpace: 'nowrap', display: 'inline-block' }}>cut from an offcut</span> * ripped to the strip width.
        {reused.length > 0 && ` Offcuts reused: ${reused.map((p) => `sheet ${p.sheet}${p.elsewhere ? ' (from another surface)' : ''} → strip ${p.strip + 1}`).join(', ')}.`}
        {c.offcutsMm.length > 0 && ` Left over: ${c.offcutsMm.map((m) => lenLabel(m, metric)).join(', ')}.`}
      </div>
    </div>
  );
}

/**
 * Linear stock (HANDOFF item 1): trim and plates cut from stock lengths. Per item, every length
 * compared on sticks, length bought, waste and splices; proven where the cut list reaches the
 * length lower bound, heuristic otherwise; the cut list of a chosen length. Material, never prices.
 */
function LinearStockSection({ t }: { t: TakeoffV2 }) {
  const { doc } = useStore();
  const metric = doc.units === 'metric';
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<{ item: string; stock: string } | null>(null);
  const plan = useMemo(() => planLinear(doc, t, all ? 'both' : metric ? 'metric' : 'imperial'), [doc, t, all, metric]);
  if (!plan.items.length) return null;
  const lf = (mm: number) => (metric ? `${(mm / 1000).toFixed(1)} m` : `${Math.round(mm / 304.8)} lf`);
  return (
    <div id="linear-stock" style={{ marginTop: 10 }}>
      <h3>Linear stock (trim and plates)</h3>
      <p className="fine">Each item’s pieces (a run per wall, a head and legs per opening, a plate per wall) cut from each stock length. The takeoff counts these in linear feet plus a flat waste allowance; this shows which length to buy and how to cut it.</p>
      <table className="qty" id="linear-stock-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Best length</th>
            <th className="n">Sticks</th>
            <th className="n">Bought</th>
            <th className="n">Waste</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {plan.items.map((it) => {
            const r = it.results.find((x) => x.stock.id === it.recommended);
            return (
              <tr key={it.itemKey} data-item={it.itemKey}>
                <td>
                  <button className="linklike" data-role="lengths" aria-expanded={open?.item === it.itemKey} onClick={() => setOpen(open?.item === it.itemKey ? null : { item: it.itemKey, stock: it.recommended ?? '' })}>
                    {open?.item === it.itemKey ? '▾' : '▸'} {it.label}
                  </button>
                </td>
                <td data-role="best">{r ? r.stock.label : '—'}</td>
                <td className="n">{r?.sticks ?? '—'}</td>
                <td className="n">{r ? lf(r.boughtMm) : '—'}</td>
                <td className="n">{r ? `${Math.round(r.waste * 100)}%` : '—'}</td>
                <td title={r ? (r.proven ? `Reaches the length lower bound (${r.lowerBound} sticks): no cut list uses fewer` : `Heuristic: the length lower bound is ${r.lowerBound} sticks`) : undefined}>{r ? (r.proven ? 'proven' : 'heuristic') : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row">
        <label className="fine">
          <input type="checkbox" id="linear-stock-all" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show imperial and metric lengths
        </label>
      </div>
      {plan.items
        .filter((it) => it.itemKey === open?.item)
        .map((it) => (
          <div key={it.itemKey} id="linear-stock-detail" data-item={it.itemKey}>
            <h4>{it.label}: lengths compared</h4>
            <p className="fine" data-role="summary">
              {it.pieces.length} pieces, {lf(it.pieces.reduce((a, p) => a + p.lengthMm, 0))} as cut; the takeoff counts {fmtQty(it.takeoffLf, 'lf')} lf with its flat waste allowance. {(() => {
                const best = it.results.find((r) => r.stock.id === it.recommended);
                const most = Math.max(...it.results.map((r) => r.boughtMm));
                return best ? `With ${best.stock.label}: ${lf(best.boughtMm)} to buy, ${lf(best.boughtMm - best.requiredMm)} of it waste with ${lf(best.reusableMm)} in rests long enough to use again; potential saving ${lf(most - best.boughtMm)} against the length that takes most. ` : '';
              })()}
              Splices: joints where a run longer than the stock is made of several pieces.
            </p>
            <table className="qty" id="linear-stock-lengths">
              <thead>
                <tr>
                  <th>Length</th>
                  <th className="n">Sticks</th>
                  <th className="n">Bought</th>
                  <th className="n">Waste</th>
                  <th className="n">Splices</th>
                  <th>Result</th>
                  <th>Cut list</th>
                </tr>
              </thead>
              <tbody>
                {it.results.map((r) => (
                  <tr key={r.stock.id} data-stock={r.stock.id} className={r.stock.id === it.recommended ? 'sheet-best' : undefined}>
                    <td>
                      {r.stock.label}
                      {r.stock.id === it.recommended && <span className="tag ok">least bought</span>}
                    </td>
                    <td className="n">{r.sticks}</td>
                    <td className="n">{lf(r.boughtMm)}</td>
                    <td className="n">{Math.round(r.waste * 100)}%</td>
                    <td className="n">{r.splices}</td>
                    <td>{r.proven ? 'proven' : 'heuristic'}</td>
                    <td>
                      <button className="linklike" data-role="cutlist" aria-expanded={open?.stock === r.stock.id} onClick={() => setOpen({ item: it.itemKey, stock: r.stock.id })}>
                        {open?.stock === r.stock.id ? 'Shown below' : 'Show'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {it.results
              .filter((r) => r.stock.id === open?.stock)
              .map((r) => (
                <CutList key={r.stock.id} r={r} metric={metric} />
              ))}
            {it.skipped.length > 0 && <p className="fine">Not cut (pieces unknown): {it.skipped.map((x) => `${x.label} (${x.why})`).join('; ')}.</p>}
          </div>
        ))}
      <ul className="fine">
        {plan.assumptions.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </div>
  );
}

/** The cut list of one stock length: a bar per stick, to scale, with its pieces and leftover. */
function CutList({ r, metric }: { r: StockResult; metric: boolean }) {
  const L = r.stock.lengthMm;
  return (
    <div id="linear-cut-list" data-stock={r.stock.id} style={{ marginTop: 6 }}>
      <div className="fine">
        {r.sticks} sticks of {r.stock.label}, longest pieces first. Pieces are cut length (mitred trim is cut long).
      </div>
      <ol className="cut-list" style={{ paddingLeft: 24, margin: '4px 0' }}>
        {r.cutList.map((s, k) => (
          <li key={k} data-role="stick" style={{ marginBottom: 4 }}>
            <div style={{ display: 'flex', height: 14, border: '1px solid var(--border)', maxWidth: 520 }} aria-hidden="true">
              {s.cuts.map((c, j) => (
                <div key={j} style={{ width: `${(100 * c.lengthMm) / L}%`, background: 'var(--ok)', opacity: c.part ? 0.45 : 0.75, borderRight: '2px solid var(--bg)' }} />
              ))}
            </div>
            <span className="fine">
              {s.cuts.map((c) => `${lenLabel(c.lengthMm, metric)} ${c.label}${c.part ? ` (part ${c.part[0]} of ${c.part[1]})` : ''}`).join(' · ')}
              {s.leftoverMm > 1 ? ` — left over ${lenLabel(s.leftoverMm, metric)}` : ''}
            </span>
          </li>
        ))}
      </ol>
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
