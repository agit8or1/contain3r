/** Ways to heat and cool, fresh air, damp rooms and cold steel (cost directive, sections 44 and 45). */
import { useMemo, useState } from 'react';
import { dampRooms, freshAirNeed, steelTemps } from '@contain3r/engine';
import { climateWays } from '@contain3r/reports';
import { useStore } from './hooks';

const usd = (c: number) => `$${(Math.round(c / 10000) * 100).toLocaleString('en-US')}`;

export function ClimatePanel() {
  const doc = useStore().doc;
  const [open, setOpen] = useState(false);
  const x = useMemo(() => (open ? { ways: climateWays(doc), fresh: freshAirNeed(doc), damp: dampRooms(doc), steel: steelTemps(doc) } : null), [open, doc]);
  return (
    <details id="climate" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Heating, cooling and damp air: the ways side by side</summary>
      {x && !x.ways && <p>There is no room yet.</p>}
      {x?.ways && (
        <>
          <p className="fine">Published national averages, installed. Nothing is sized: that takes a load calculation.</p>
          <table className="qty" id="climate-ways">
            <thead><tr><th>Way</th><th>Average</th><th>For it, and against it</th></tr></thead>
            <tbody>
              {x.ways.ways.map((w) => (
                <tr key={w.id} data-way={w.id}>
                  <th scope="row">{w.label}<div className="fine">{w.what}</div></th>
                  <td className="n">{w.cents ? <>{usd(w.cents.mid)}<div className="fine">{usd(w.cents.low)} to {usd(w.cents.high)}</div></> : 'no price'}</td>
                  <td>{w.good} <span className="fine">{w.bad}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {x.ways.indirect.length > 0 && <p id="climate-indirect">Without air of their own as drawn: {x.ways.indirect.join(', ')}. That is no fault by itself, but somebody has to decide how air gets there; an open door is not enough.</p>}
        </>
      )}
      {x?.fresh && (
        <p id="climate-fresh">Fresh air: about {Math.ceil(x.fresh.wholeCfm)} cubic feet a minute by ASHRAE 62.2 for this floor and {x.fresh.bedrooms} {x.fresh.bedrooms === 1 ? 'bedroom' : 'bedrooms'}. {x.fresh.unit ? 'A unit that brings it in is drawn.' : 'No unit that brings it in is drawn.'}</p>
      )}
      {x && x.damp.length > 0 && <><h4>Damp air without a way out</h4><ul id="climate-damp">{x.damp.map((r) => <li key={`${r.key}${r.from}`}>{r.name}: {r.open}</li>)}</ul></>}
      {x && (
        <>
          <h4>Does damp air condense on the steel?</h4>
          {x.steel.missing.length > 0 && <p className="fine">Not entered: {x.steel.missing.join(', ')}. The figures go under Quantities, Heating and cooling in a year.</p>}
          <ul id="climate-steel">{x.steel.rows.map((r) => <li key={r.mark} data-state={r.state}>{r.label} ({r.mark}): {r.winterF === null ? '' : `${r.winterF.toFixed(0)} °F in winter, dry up to ${Math.floor(r.maxRhPct!)}% humidity. `}{r.text}</li>)}</ul>
        </>
      )}
    </details>
  );
}
