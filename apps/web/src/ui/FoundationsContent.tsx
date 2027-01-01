/** The kinds of foundation side by side for this home and site (directive R1 2026-12-27, phase 13). */
import { useMemo } from 'react';
import { chooseFoundation } from '@contain3r/editor-core';
import { inText, CONDITIONS, type FoundationSystem } from '@contain3r/model/v4';
import { FOUNDATION_OPTIONS_NOTICE, foundationOptions, type FoundationPoint } from '@contain3r/reports';
import { goToSection } from './goto';
import { useEditor, useStore } from './hooks';

const TONE: Readonly<Record<FoundationPoint['tone'], readonly [string, string]>> = { fits: ['met', 'Suits'], against: ['bad', 'Speaks against'], ask: ['partial', 'Settle'] };
const dollars = (n: number) => `$${(Math.round(n / 100) * 100).toLocaleString('en-US')}`;

export function FoundationsContent() {
  const ed = useEditor();
  const s = useStore();
  const all = useMemo(() => foundationOptions(s.doc), [s.doc]);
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
