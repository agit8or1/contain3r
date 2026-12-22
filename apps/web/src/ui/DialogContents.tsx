/**
 * What the samples, build plans, allowances and help dialogs show, built into a separate script
 * loaded with the first of them (scripts/build-web.mjs; apps/web/src/dialogsLoader.tsx): it keeps
 * the editor under its size budget.
 */
import { useEffect, useMemo, useState } from 'react';
import { ALLOWANCE_DISCLAIMER, ALLOWANCE_KEYS, MARKET_AVERAGES, allowanceSourceText } from '@contain3r/model/v4';
import { resetAllowances, setAllowanceRate } from '@contain3r/editor-core';
import { BUILD_PLAN_PARTS, type BuildPlanPart } from '@contain3r/reports';
import { SAMPLES, preloadSamples, type SampleInfo } from '../samples';
import { money } from '../format';
import { useEditor, useStore } from './hooks';

/* ------------------------------------------------------------------ samples */

const SORTS = {
  boxes: 'Containers, fewest first',
  boxesDown: 'Containers, most first',
  storeys: 'Storeys',
  beds: 'Beds, most first',
  area: 'Floor area, largest first',
  name: 'Name',
} as const;
type Sort = keyof typeof SORTS;
const SIZES: readonly { label: string; lo: number; hi: number }[] = [
  { label: 'Any number', lo: 0, hi: Infinity },
  { label: '1 container', lo: 1, hi: 1 },
  { label: '2 containers', lo: 2, hi: 2 },
  { label: '3 or 4', lo: 3, hi: 4 },
  { label: '5 or 6', lo: 5, hi: 6 },
  { label: '7 or more', lo: 7, hi: Infinity },
];
const boxes = (n: number) => `${n} container${n === 1 ? '' : 's'}`;
const compare: Record<Sort, (a: SampleInfo, b: SampleInfo) => number> = {
  boxes: (a, b) => a.boxes - b.boxes || a.areaSf - b.areaSf,
  boxesDown: (a, b) => b.boxes - a.boxes || b.areaSf - a.areaSf,
  storeys: (a, b) => a.storeys - b.storeys || a.boxes - b.boxes,
  beds: (a, b) => b.beds - a.beds || a.boxes - b.boxes,
  area: (a, b) => b.areaSf - a.areaSf,
  name: () => 0,
};
/** the heading a sample stands under in the chosen order; none when every line would have its own */
const groupOf: Record<Sort, ((x: SampleInfo) => string) | null> = {
  boxes: (x) => boxes(x.boxes),
  boxesDown: (x) => boxes(x.boxes),
  storeys: (x) => (x.storeys === 1 ? 'One storey' : `${x.storeys} storeys`),
  beds: (x) => (x.beds === 0 ? 'No beds' : `${x.beds} bed${x.beds === 1 ? '' : 's'}`),
  area: null,
  name: null,
};

export function SamplesContent() {
  const ed = useEditor();
  const metric = useStore().doc.units === 'metric';
  const [storeys, setStoreys] = useState<'all' | 'one' | 'multi'>('all');
  const [size, setSize] = useState(0);
  const [sort, setSort] = useState<Sort>('boxes');
  const [find, setFind] = useState('');
  useEffect(preloadSamples, []);
  const shown = useMemo(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    const z = SIZES[size]!;
    return SAMPLES.filter((x) => (storeys === 'all' || (storeys === 'one' ? x.storeys <= 1 : x.storeys >= 2)) && x.boxes >= z.lo && x.boxes <= z.hi && words.every((w) => `${x.name} ${x.description}`.toLowerCase().includes(w))).sort(
      (a, b) => compare[sort](a, b) || a.name.localeCompare(b.name),
    );
  }, [storeys, size, sort, find]);
  const groups = new Map<string, SampleInfo[]>();
  for (const x of shown) {
    const g = groupOf[sort]?.(x) ?? '';
    groups.set(g, [...(groups.get(g) ?? []), x]);
  }
  const label = { all: `All (${SAMPLES.length})`, one: 'One storey', multi: 'Two storeys or more' };
  const facts = (x: SampleInfo) =>
    [
      x.storeys === 1 ? 'One storey' : `${x.storeys} storeys`,
      boxes(x.boxes),
      ...(x.beds ? [`${x.beds} bed${x.beds === 1 ? '' : 's'}`] : []),
      ...(x.baths ? [`${x.baths} bathroom${x.baths === 1 ? '' : 's'}`] : []),
      metric ? `${Math.round(x.areaSf / 10.7639)} m²` : `${x.areaSf.toLocaleString('en-US')} sf`,
    ].join(' · ');
  return (
    <>
      <p className="fine">
        Furnished layouts to explore the editor, quantities and the 3D walkthrough. Opening one creates a new project with a copy of it; your current project stays saved. Joins,
        cantilevers, stairs, decks and wiring in the samples are drawings, not engineered designs. Areas are outside dimensions, all floors.
      </p>
      <p className="fine">
        Or{' '}
        <button className="btn small" id="samples-wizard" onClick={() => ed.setUi({ modal: 'wizard' })}>
          Design wizard…
        </button>{' '}
        to build a furnished home from the rooms you need.
      </p>
      <div className="row wrap sample-tools">
        <label>
          Sort by{' '}
          <select id="samples-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {(Object.keys(SORTS) as Sort[]).map((k) => (
              <option key={k} value={k}>
                {SORTS[k]}
              </option>
            ))}
          </select>
        </label>{' '}
        <label>
          Containers{' '}
          <select id="samples-size" value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {SIZES.map((z, i) => (
              <option key={z.label} value={i}>
                {z.label}
              </option>
            ))}
          </select>
        </label>{' '}
        <label>
          Find <input id="samples-find" type="search" value={find} placeholder="theater, sauna, deck…" onChange={(e) => setFind(e.target.value)} />
        </label>
      </div>
      <div className="seg" role="group" aria-label="Show samples" id="samples-filter">
        {(['all', 'one', 'multi'] as const).map((f) => (
          <button key={f} className="btn small" id={`samples-filter-${f}`} aria-pressed={storeys === f} onClick={() => setStoreys(f)}>
            {label[f]}
          </button>
        ))}
      </div>
      {!shown.length && (
        <p id="samples-none" role="status">
          No sample matches. Change the choices above, or build one with the design wizard.
        </p>
      )}
      {[...groups].map(([g, list]) => (
        <section key={g}>
          {g && (
            <h3 className="sample-group">
              {g} <span className="fine">({list.length})</span>
            </h3>
          )}
          <ul className="sample-list">
            {list.map((x) => (
              <li key={x.id}>
                <div>
                  <strong>{x.name}</strong>
                  <div className="fine">{x.description}</div>
                  <div className="fine sample-facts">{facts(x)}</div>
                </div>
                <button className="btn small" onClick={() => void ed.openSample(x.id)} id={`sample-${x.id}`} aria-label={`Open sample: ${x.name}`}>
                  Open
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ build plans */

export interface BuildPlansActions {
  /** makes and downloads the PDF; its name and number of drawings */
  make(parts: readonly BuildPlanPart[]): Promise<{ name: string; sheets: number }>;
  /** places outlets, switches and lights; how many */
  layOut(): Promise<number>;
}
const PARTS = Object.keys(BUILD_PLAN_PARTS) as BuildPlanPart[];

export function BuildPlansContent({ make, layOut }: BuildPlansActions) {
  const ed = useEditor();
  const doc = useStore().doc;
  const [parts, setParts] = useState<readonly BuildPlanPart[]>(PARTS);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const es = Object.values(doc.entities);
  const devices = es.filter((e) => e.kind === 'device').length;
  const empty = !es.some((e) => e.kind === 'container');
  const run = async (what: string, f: () => Promise<string>) => {
    setBusy(what);
    setSaid(null);
    try {
      setSaid({ text: await f() });
    } catch (e) {
      setSaid({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <p className="fine">
        One PDF of everything this design needs: dimensioned drawings to scale, schedules, cut lists and materials. It is a planning set. The structural, electrical and plumbing work must be
        designed and approved by licensed professionals before anything is built or cut.
      </p>
      <fieldset id="build-plans-parts">
        <legend>Include</legend>
        {PARTS.map((p) => (
          <label key={p} className="line">
            <input type="checkbox" id={`build-plans-${p}`} checked={parts.includes(p)} onChange={(e) => setParts(PARTS.filter((q) => (q === p ? e.target.checked : parts.includes(q))))} /> {BUILD_PLAN_PARTS[p]}
          </label>
        ))}
      </fieldset>
      {parts.includes('electrical') && !empty && (
        <p id="build-plans-devices">
          {devices ? `${devices} outlets, switches, lights and other devices are in the design. ` : 'This design has no outlets, switches or lights yet. '}
          <button className="btn small" id="btn-build-plans-electrical" disabled={busy !== null} onClick={() => void run('electrical', async () => `${await layOut()} devices placed. Undo takes them away again.`)}>
            {devices ? 'Lay out electrical again' : 'Lay out electrical'}
          </button>{' '}
          <span className="fine">Devices you placed or changed yourself stay.</span>
        </p>
      )}
      {empty && <p role="status">Place at least one container first.</p>}
      {said && (
        <div className={`note${said.bad ? ' bad' : ''}`} role={said.bad ? 'alert' : 'status'} id="build-plans-status">
          {said.text}
        </div>
      )}
      <div className="actions">
        <button className="btn" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
        <button
          className="btn primary"
          id="btn-build-plans"
          disabled={empty || busy !== null || !parts.length}
          onClick={() =>
            void run('pdf', async () => {
              const r = await make(parts);
              return `${r.name} downloaded, with ${r.sheets} drawings.`;
            })
          }
        >
          {busy === 'pdf' ? 'Making the plans…' : 'Download PDF'}
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ help and allowances */

export function HelpContent() {
  const ed = useEditor();
  const rows: [string, string][] = [
    ['Click / Shift+click', 'Select / add to selection'],
    ['Drag on empty space', 'Box select'],
    ['Drag an item', 'Move with snapping (faces, corners, ½-ft grid)'],
    ['Shift while dragging', 'Constrain to horizontal/vertical'],
    ['Arrow keys', 'Nudge 1" (Shift: 1 ft) — metric: 10 mm / 100 mm'],
    ['R / Shift+R', 'Rotate 90° clockwise / counter-clockwise'],
    ['D', 'Duplicate'],
    ['Delete / Backspace', 'Delete'],
    ['Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z)', 'Undo / redo'],
    ['Ctrl+A', 'Select all on this level'],
    ['Ctrl+G / Ctrl+Shift+G', 'Group / ungroup'],
    ['[ and ]', 'Select previous / next item (keyboard selection)'],
    ['W', 'Draw walls'],
    ['PageUp / PageDown', 'Level above / below'],
    ['Space+drag, middle drag, 1 finger', 'Pan'],
    ['Wheel, pinch, + / −', 'Zoom'],
    ['F or 0', 'Zoom to fit'],
    ['Shift+F', '3D: frame the selection (all when nothing is selected)'],
    ['1 / 2 / 3', '2D plan / 3D view / split'],
    ['4 / 5', '3D camera: 3D view / top (north up)'],
    ['6 / 7', '3D camera: front (south) / back (north)'],
    ['8 / 9', '3D camera: left (west) / right (east)'],
    ['Ctrl+S', 'Save to file (projects also save automatically)'],
    ['Esc', 'Cancel / deselect'],
  ];
  return (
    <>
      <table className="qty">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>
                <span className="kbd">{k}</span>
              </td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="actions">
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </>
  );
}

export function AllowancesContent() {
  const ed = useEditor();
  const s = useStore();
  const [bad, setBad] = useState<string | null>(null);
  return (
    <>
      <div className="note warn" id="allowances-disclaimer">
        <b>NOT an estimate or a quote.</b> {ALLOWANCE_DISCLAIMER}
      </div>
      <table className="qty" style={{ marginTop: 10 }} id="allowances-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Unit</th>
            <th className="n">Rate ($)</th>
            <th>Source</th>
            <th>Typical range and sources</th>
          </tr>
        </thead>
        <tbody>
          {ALLOWANCE_KEYS.map((k) => {
            const a = s.doc.allowances[k]!;
            return (
              <tr key={k}>
                <td>{a.label}</td>
                <td>{a.unit}</td>
                <td className="n">
                  <input
                    className="input"
                    style={{ width: 110, textAlign: 'right' }}
                    data-key={k}
                    aria-label={`${a.label} rate in dollars per ${a.unit}`}
                    aria-invalid={bad === k}
                    defaultValue={(a.rateCents / 100).toFixed(2)}
                    key={`${k}:${a.rateCents}`}
                    onBlur={(e) => {
                      const v = Number(e.target.value.replace(/[$,\s]/g, ''));
                      if (!e.target.value.trim() || !Number.isFinite(v) || v < 0) return setBad(k);
                      setBad(null);
                      const cents = Math.round(v * 100);
                      if (cents !== a.rateCents) ed.run(setAllowanceRate(k, cents));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      e.stopPropagation();
                    }}
                  />
                </td>
                <td>
                  <span className={`tag${a.source === 'user' ? ' user' : ''}`} data-role="source">
                    {allowanceSourceText(a)}
                  </span>
                </td>
                <td className="fine" data-role="market">
                  {MARKET_AVERAGES[k] && (
                    <details>
                      <summary>
                        ${MARKET_AVERAGES[k]!.low.toLocaleString('en-US')}–${MARKET_AVERAGES[k]!.high.toLocaleString('en-US')} per {a.unit}, middle $
                        {MARKET_AVERAGES[k]!.mid.toLocaleString('en-US')}
                        {MARKET_AVERAGES[k]!.weak ? ` (${MARKET_AVERAGES[k]!.weak})` : ''}
                      </summary>
                      <div>{MARKET_AVERAGES[k]!.includes}</div>
                      <div>{MARKET_AVERAGES[k]!.method}</div>
                      <ul>
                        {MARKET_AVERAGES[k]!.sources.map((src) => (
                          <li key={src.url + src.title}>
                            <a href={src.url} target="_blank" rel="noopener noreferrer">
                              {src.title}
                            </a>{' '}
                            ({src.date})
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="fine">10&apos; and 45&apos; containers, custom sizes and wall removals have no allowance and are shown as &quot;No price&quot;. Rates: {money(0)} or more.</p>
      <div className="actions">
        <button
          className="btn"
          id="allowances-reset"
          onClick={() => {
            if (window.confirm('Reset every allowance to the published average prices? Your own rates are replaced.')) ed.run(resetAllowances());
          }}
        >
          Reset to published averages
        </button>
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Done
        </button>
      </div>
    </>
  );
}
