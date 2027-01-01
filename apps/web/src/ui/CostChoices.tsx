/** How the estimate is made, and the prices that may have the same work in them: chosen here, kept with the design, undone like any other change. */
import { useMemo } from 'react';
import { BUILD_WAYS, FINISH_LEVELS, INTERIOR_METHODS, WORK_TRADES, WORK_TRADE_IDS, type BuildWay, type FinishLevel, type InteriorMethod } from '@contain3r/model/v4';
import { planCost } from '@contain3r/reports';
import { setCosting } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

const usd = (cents: number) => `$${(Math.round(cents / 1000) * 10).toLocaleString('en-US')}`;

export function CostChoices() {
  const ed = useEditor();
  const doc = useStore().doc;
  const c = useMemo(() => planCost(doc), [doc]);
  const now = doc.costing ?? {};
  if (!c.rows.length) return null;
  const { interior } = c;
  const self = new Set(now.self ?? []);
  const spared = c.rows.reduce((t, r) => t + (r.self ? (r.hiredCents ?? r.cents) - r.cents : 0), 0);
  const open = c.overlaps.filter((o) => !o.chosen).length;
  return (
    <section id="cost-choices">
      <h3>How the estimate is made</h3>
      <p id="cost-choices-total">
        <b>{usd(c.totalCents)}</b> for what has a price. {c.excluded.length} things are not in it: the build plans list them.
      </p>
      <label style={{ display: 'block', margin: '6px 0' }}>
        Interior{' '}
        <select id="cost-interior" value={interior.method} onChange={(e) => ed.run(setCosting({ interior: e.target.value as InteriorMethod }, 'Change how the interior is counted'))}>
          {Object.entries(INTERIOR_METHODS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
      </label>
      <p className="fine" id="cost-interior-both">
        {usd(interior.cents)} this way{interior.otherCents === null ? '' : `, ${usd(interior.otherCents)} the other way`}. Only one of the two is in the total.
      </p>
      <label style={{ display: 'block', margin: '6px 0' }}>
        Level of finish{' '}
        <select id="cost-level" value={interior.level} onChange={(e) => ed.run(setCosting({ level: e.target.value as FinishLevel }, 'Change the level of finish'))}>
          {Object.entries(FINISH_LEVELS).map(([k, x]) => (
            <option key={k} value={k}>{x.label}</option>
          ))}
        </select>
      </label>
      <p className="fine">Where the estimate stands between the low and the high end of each published price for the inside and the outside walls. The materials are those of the design.</p>
      <label style={{ display: 'block', margin: '6px 0' }}>
        Who does the work{' '}
        <select id="cost-way" value={now.way ?? 'contracted'} onChange={(e) => ed.run(setCosting({ way: e.target.value as BuildWay, ...(e.target.value === 'custom' ? {} : { self: undefined }) }, 'Change who does the work'))}>
          {Object.entries(BUILD_WAYS).map(([k, x]) => (
            <option key={k} value={k}>{x.label}</option>
          ))}
        </select>
      </label>
      {now.way === 'custom' && (
        <fieldset id="cost-trades">
          <legend>You do</legend>
          {WORK_TRADE_IDS.map((t) => (
            <label key={t} style={{ display: 'inline-block', marginRight: 12 }}>
              <input type="checkbox" checked={self.has(t)} onChange={(e) => ed.run(setCosting({ self: WORK_TRADE_IDS.filter((x) => (x === t ? e.target.checked : self.has(x))) }, 'Change who does the work'))} /> {WORK_TRADES[t]}
            </label>
          ))}
        </fieldset>
      )}
      {spared > 0 && (
        <p className="fine" id="cost-spared">
          {usd(spared)} less to pay than with contractors, for your own hours. Tools, permits, inspections and the engineer stay as they are. Some work may need a licensed person: ask the building department.
        </p>
      )}
      {c.overlaps.length > 0 && (
        <div id="cost-overlaps">
          <h3>The same work in two prices{open ? `: ${open} to settle` : ''}</h3>
          <p className="fine">Nothing is taken off until you say so.</p>
          {c.overlaps.map((o) => (
            <fieldset key={o.id} data-overlap={o.id} style={{ margin: '8px 0' }}>
              <legend>
                <b>{o.title}</b>
                {o.cents !== null && `, up to ${usd(o.cents)}`}
              </legend>
              <p className="fine">{o.sure ? 'Both have it. ' : 'It may be in both. '}{o.why}</p>
              {o.options.map((x) => (
                <label key={x.id} style={{ display: 'block' }}>
                  <input type="radio" name={`overlap-${o.id}`} checked={o.chosen === x.id} onChange={() => ed.run(setCosting({ settled: { ...now.settled, [o.id]: x.id } }, `Settle: ${o.title}`))} /> {x.label}
                </label>
              ))}
              {o.chosen && (
                <button
                  className="btn"
                  onClick={() => {
                    const { [o.id]: _gone, ...rest } = now.settled ?? {};
                    void _gone;
                    ed.run(setCosting({ settled: rest }, `Open again: ${o.title}`));
                  }}
                >
                  Open again
                </button>
              )}
            </fieldset>
          ))}
        </div>
      )}
    </section>
  );
}
