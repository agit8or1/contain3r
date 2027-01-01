/** The kinds of foundation side by side for this home and site (directive R1 2026-12-27, phase 13). */
import { useMemo } from 'react';
import { chooseFoundation } from '@contain3r/editor-core';
import { formatLength, inText, CONDITIONS, type FoundationSystem } from '@contain3r/model/v4';
import { FOUNDATION_OPTIONS_NOTICE, foundationOptions, heights, supportText, type FoundationPoint } from '@contain3r/reports';
import { goToSection } from './goto';
import { useEditor, useStore } from './hooks';

const TONE: Readonly<Record<FoundationPoint['tone'], readonly [string, string]>> = { fits: ['met', 'Suits'], against: ['bad', 'Speaks against'], ask: ['partial', 'Settle'] };
const dollars = (n: number) => `$${(Math.round(n / 100) * 100).toLocaleString('en-US')}`;

export function FoundationsContent() {
  const ed = useEditor();
  const s = useStore();
  const all = useMemo(() => foundationOptions(s.doc), [s.doc]);
  const doc = s.doc;
  const hs = useMemo(() => heights(doc), [doc]);
  if (!all) return <p id="foundations-none">There is no container on the ground floor yet.</p>;
  const choose = (system: FoundationSystem) => void ed.run(chooseFoundation(system));
  return (
    <div id="foundations">
      <p className="note">{FOUNDATION_OPTIONS_NOTICE}</p>
      {all.missing.length > 0 && (
        <p id="foundations-missing">
          Not entered yet, and it decides: {all.missing.map((id) => inText(CONDITIONS[id].label)).join(', ')}.{' '}
          <button className="btn small" id="foundations-site" onClick={() => goToSection(ed, 'qty', 'site-conditions')}>
            Enter site conditions
          </button>
        </p>
      )}
      <ul className="fine" id="foundations-supports">{supportText(doc, (mm) => formatLength(mm, doc.units)).map((t) => <li key={t}>{t}</li>)}</ul>
      {hs && (
        <details id="foundations-heights">
          <summary>Heights from the floor to the sewer</summary>
          <table className="qty"><tbody>{hs.rows.map((r) => <tr key={r.id}><th scope="row">{r.label}</th><td className="n">{r.mm === null ? 'not known' : Math.abs(r.mm) < 1 ? '0' : `${formatLength(Math.abs(r.mm), doc.units)} ${r.mm < 0 ? 'below' : 'above'}`}</td><td className="n">{r.elevationFt === null ? '' : `${r.elevationFt.toFixed(2)} ft`}</td></tr>)}</tbody></table>
          {hs.missing.length > 0 && <p className="fine">Not entered: {hs.missing.join(', ')}.</p>}
          <ul className="fine">{hs.needs.map((x) => <li key={x.id}>{x.label}: finished floor at {x.floorFt.toFixed(2)} ft or higher{x.raiseMm === null ? '' : x.raiseMm > 1 ? `, ${formatLength(x.raiseMm, doc.units)} above the one entered` : ', as it is now'}.</li>)}</ul>
        </details>
      )}
      {all.options.map((o) => (
        <section key={o.system} data-system={o.system} aria-label={o.label}>
          <div className="row">
            <h3>{o.label}</h3>
            {o.chosen ? (
              <span className="chip met">Chosen</span>
            ) : (
              <button className="btn small" data-do="choose" onClick={() => choose(o.system)}>
                Choose
              </button>
            )}
          </div>
          <p data-role="amount">
            {o.amount}. {o.dollars ? `About ${dollars(o.dollars.low)} to ${dollars(o.dollars.high)} by average prices.` : 'No average price is on record: ask for quotes.'}
          </p>
          <ul className="fine">
            {o.points.map((p) => (
              <li key={p.text}>
                <span className={`chip ${TONE[p.tone][0]}`}>{TONE[p.tone][1]}</span> {p.text}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
