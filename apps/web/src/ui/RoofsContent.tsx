/** The roofs side by side for this home (directive of 2027-01-01, section 17). Nothing changes until one is chosen. */
import { useMemo } from 'react';
import { chooseRoof } from '@contain3r/editor-core';
import { ROOF_NOT_HERE, ROOF_OPTIONS_NOTICE, roofAreaSteps, roofOptions, withRoofKind } from '@contain3r/reports';
import { formatArea } from '@contain3r/model/v4';
import { useEditor, useStore } from './hooks';

const dollars = (cents: number) => `$${(Math.round(cents / 10000) * 100).toLocaleString('en-US')}`;

export function RoofsContent() {
  const ed = useEditor();
  const s = useStore();
  const steps = useMemo(() => roofAreaSteps(s.doc), [s.doc]);
  const all = useMemo(() => roofOptions(s.doc), [s.doc]);
  if (!all) return <p id="roofs-none">There is no container roof open to the sky yet.</p>;
  return (
    <div id="roofs">
      <p className="note">{ROOF_OPTIONS_NOTICE}</p>
      {all.missing.length > 0 && <p id="roofs-missing">Not entered yet, and it decides: {all.missing.join(', ')}.</p>}
      {all.joints > 0 && (
        <p className="fine">
          {all.joints === 1 ? 'One joint' : `${all.joints} joints`} between the container roofs need a detail whatever is chosen; a new roof has to cross them without tearing.
        </p>
      )}
      {steps.length > 0 && (
        <details id="roof-area">
          <summary>What the area of the covering is made of</summary>
          <table className="qty"><tbody>{steps.map((x) => <tr key={x.label}><th scope="row">{x.label}</th><td className="n">{x.sf < 0 ? '−' : ''}{formatArea(Math.abs(x.sf) * 92903.04, s.doc.units)}</td></tr>)}</tbody></table>
          <p className="fine">Overlaps, cutting loss and spare pieces are added once, in the material list.</p>
        </details>
      )}
      {all.options.map((o) => (
        <section key={o.id} data-roof={o.id} aria-label={o.kind.label}>
          <div className="row">
            <h3>{o.kind.label}</h3>
            {o.chosen ? (
              <span className="chip met">Chosen</span>
            ) : (
              <button className="btn small" data-do="choose" onClick={() => void ed.run(chooseRoof(withRoofKind(s.doc, o.id)))}>
                Choose
              </button>
            )}
          </div>
          <p data-role="cost">
            {o.id === 'factory' ? 'No new roof is charged.' : o.more ? `About ${dollars(o.more.cents)} more than keeping the original roofs (${dollars(o.more.lowCents)} to ${dollars(o.more.highCents)}) by average prices.` : all.ownSum ? 'Your own sum for the outside has the roof in it: no roof is priced beside it.' : 'No average price is on record: ask for quotes.'}
            {o.open.length > 0 && ` Without a price: ${o.open.join(', ').toLowerCase()}.`}
          </p>
          <ul className="fine">
            <li>
              <b>What it adds:</b> {o.kind.adds}
            </li>
            <li>
              <b>Height:</b> {o.height}.
            </li>
            <li>
              <b>Upkeep:</b> {o.kind.upkeep}
            </li>
            <li>
              <b>Moisture:</b> {o.kind.damp}
            </li>
            <li>
              <b>Solar panels:</b> {o.kind.solar}
            </li>
            <li>
              <b>Warmth:</b> {o.kind.energy}
            </li>
          </ul>
        </section>
      ))}
      <p className="fine">{ROOF_NOT_HERE}</p>
    </div>
  );
}
