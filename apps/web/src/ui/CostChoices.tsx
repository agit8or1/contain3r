/** How the estimate is made, and the prices that may have the same work in them: chosen here, kept with the design, undone like any other change. */
import { useMemo } from 'react';
import { PLACING_WAYS, type Placing, type PlacingWay, BUILD_WAYS, FINISH_LEVELS, SHOP_FIELDS, SHOP_FIELD_IDS, STEEL_METHODS, INTERIOR_METHODS, WORK_TRADES, WORK_TRADE_IDS, type BuildWay, type FinishLevel, type InteriorMethod, type LaborTrade, type SteelMethod } from '@contain3r/model/v4';
import { PACE, SHOP_PUBLISHED, WAGES, laborOf, planCost, steelWork } from '@contain3r/reports';
import { setCosting } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

const usd = (cents: number) => `$${(Math.round(cents / 1000) * 10).toLocaleString('en-US')}`;

/** how the containers are set down, in how many visits and loads */
function PlacingChoice() {
  const ed = useEditor();
  const doc = useStore().doc;
  const p = doc.costing?.placing ?? {};
  const boxes = Object.values(doc.entities).filter((e) => e.kind === 'container').length;
  const save = (o: Placing) => { const x = { ...p, ...o }; for (const k of Object.keys(x) as (keyof Placing)[]) if (x[k] === undefined) delete x[k]; ed.run(setCosting({ placing: x }, 'Change how the containers are set')); };
  const whole = (v: string) => (Number(v) >= 1 ? Math.round(Number(v)) : undefined);
  return (
    <div id="cost-placing">
      <label>Setting the containers <select aria-label="Setting the containers" value={p.way ?? 'crane'} onChange={(e) => save({ way: e.target.value as PlacingWay })}>{Object.entries(PLACING_WAYS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>{' '}
      <label>Visits <input type="number" aria-label="Visits of the crane" min={1} max={100} style={{ width: 60 }} key={`v${p.visits ?? ''}`} defaultValue={p.visits ?? ''} placeholder="1" onBlur={(e) => whole(e.target.value) !== p.visits && save({ visits: whole(e.target.value) })} /></label>{' '}
      <label>Loads charged <input type="number" aria-label="Loads charged" min={1} max={500} style={{ width: 60 }} key={`l${p.loads ?? ''}`} defaultValue={p.loads ?? ''} placeholder={String(boxes)} onBlur={(e) => whole(e.target.value) !== p.loads && save({ loads: whole(e.target.value) })} /></label>
      <p className="fine">Without an entry one visit of the crane and one load for every container are counted. {boxes > 1 ? `Whether one visit is enough for ${boxes} containers, and whether the hauler takes less for several, is for them to say: enter what they offer.` : ''}</p>
    </div>
  );
}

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
      {BUILD_WAYS[now.way ?? 'contracted'].note && <p className="fine">{BUILD_WAYS[now.way ?? 'contracted'].note}</p>}
      {spared > 0 && (
        <p className="fine" id="cost-spared">
          {usd(spared)} less to pay than with contractors, for your own hours. Tools, permits, inspections and the engineer stay as they are. Some work may need a licensed person: ask the building department.
        </p>
      )}
      <LaborHours />
      <PlacingChoice />
      <label style={{ display: 'block', margin: '6px 0' }}>
        Steel{' '}
        <select id="cost-steel" value={now.steel ?? 'opening'} onChange={(e) => ed.run(setCosting({ steel: e.target.value as SteelMethod }, 'Change how the steel is counted'))}>
          {Object.entries(STEEL_METHODS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
      </label>
      {now.steel === 'work' && <ShopFigures />}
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

/** what a shop quoted or the owner knows; lengths come from the design, sizes of steel from the engineer */
function ShopFigures() {
  const ed = useEditor();
  const doc = useStore().doc;
  const w = useMemo(() => steelWork(doc), [doc]);
  const shop = doc.costing?.shop ?? {};
  const set = (k: (typeof SHOP_FIELD_IDS)[number], v: number | undefined) => {
    const next = { ...shop };
    if (v === undefined) delete next[k];
    else next[k] = v;
    ed.run(setCosting({ shop: next }, 'Change a figure of the steel work'));
  };
  return (
    <div id="cost-shop">
      <p className="fine">
        In this design: {Math.round(w.cutFt)} ft of cuts, {Math.round(w.panels)} panels to take out, {Math.round(w.frameFt)} ft of frames, {Math.round(w.beamFt)} ft of beams, {Math.round(w.postFt)} ft of posts
        {w.memberLb === null ? '. Their weight comes from the engineer: the program chooses no sizes.' : `; the members entered weigh ${Math.round(w.memberLb).toLocaleString('en-US')} pounds.`}
      </p>
      <p id="cost-shop-state">{w.wants.length ? <>Not used yet. Still needed: {w.wants.join('; ')}.</> : <>In use: about {Math.round(w.hours)} hours of work.{w.open.length ? ` Without a figure: ${w.open.join(', ')}.` : ''}</>}</p>
      <table className="qty">
        <tbody>
          {SHOP_FIELD_IDS.map((k) => {
            const f = SHOP_FIELDS[k];
            const scale = 'money' in f ? 100 : 1;
            const hint = SHOP_PUBLISHED[k];
            return (
              <tr key={k}>
                <th scope="row">{f.label}</th>
                <td>
                  <input
                    className="input" type="number" min={0} step="any" style={{ width: 100 }} data-shop={k}
                    aria-label={`${f.label}, ${f.unit.replace('$', 'dollars')}`}
                    key={`${k}:${shop[k]}`}
                    defaultValue={shop[k] === undefined ? '' : shop[k] / scale}
                    onBlur={(e) => {
                      const t = e.target.value.trim();
                      const v = t === '' ? undefined : Number(t) * scale;
                      if (v !== shop[k] && (v === undefined || (Number.isFinite(v) && v >= 0))) set(k, v);
                    }}
                  />{' '}
                  {f.unit}
                </td>
                <td className="fine">
                  {hint ? (
                    <>
                      {hint.from}.{' '}
                      {shop[k] === undefined && (
                        <button className="btn small" onClick={() => set(k, hint.value)}>Use {'money' in f ? `$${(hint.value / 100).toLocaleString('en-US', { maximumFractionDigits: 3 })}` : hint.value}</button>
                      )}
                    </>
                  ) : (
                    'No published figure could be read: ask the shop.'
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <label>
        From, and when{' '}
        <input className="input" maxLength={200} aria-label="Where the figures of the steel work are from" key={doc.costing?.shopFrom ?? ''} defaultValue={doc.costing?.shopFrom ?? ''} onBlur={(e) => { const v = e.target.value.trim() || undefined; if (v !== doc.costing?.shopFrom) ed.run(setCosting({ shopFrom: v }, 'Say where the figures are from')); }} />
      </label>
    </div>
  );
}

/** hours from the quantities, with what an hour costs; beside the total, never in it */
function LaborHours() {
  const ed = useEditor();
  const doc = useStore().doc;
  const w = useMemo(() => laborOf(doc, planCost(doc)), [doc]);
  const { wages = {}, paces = {}, ownHourCents } = doc.costing ?? {};
  const n = (x: number) => Math.round(x).toLocaleString('en-US');
  const setWage = (t: LaborTrade, v: { cents: number; full?: true } | null) => {
    const next = { ...wages };
    if (v) next[t] = v;
    else delete next[t];
    ed.run(setCosting({ wages: next }, 'Change what an hour costs'));
  };
  const amount = (e: { target: HTMLInputElement }) => { const t = e.target.value.trim(); return t === '' ? null : Number(t); };
  return (
    <details id="cost-labor">
      <summary>Hours of work: about {n(w.hours)}{w.ownHours ? `, ${n(w.ownHours)} of them yours` : ''}</summary>
      <p className="fine">Between {n(w.lowHours)} and {n(w.highHours)} by the sources. They are part of the installed prices and are not added to the total. No hours are on record for: {w.unknown.join(', ')}.</p>
      <label>
        An hour of yours is worth ${' '}
        <input className="input" type="number" min={0} step="any" style={{ width: 80 }} aria-label="Value of an hour of your own work, dollars" key={ownHourCents} defaultValue={ownHourCents === undefined ? '' : ownHourCents / 100} onBlur={(e) => { const v = amount(e); const c = v === null || !(v >= 0) ? undefined : Math.round(v * 100); if (c !== ownHourCents) ed.run(setCosting({ ownHourCents: c }, 'Value of your own hours')); }} />
      </label>
      {w.ownValueCents !== null && w.ownHours > 0 && <p id="cost-economic">Your hours are worth {usd(w.ownValueCents)}. They are not paid, and not in the total.</p>}
      <table className="qty">
        <thead><tr><th>Trade</th><th>Hours</th><th>An hour, $</th><th>Everything in it</th><th>Cost of the hours</th></tr></thead>
        <tbody>
          {w.trades.map((t) => (
            <tr key={t.trade} data-trade={t.trade}>
              <th scope="row">{t.label}</th>
              <td className="n">{n(t.hours)}</td>
              <td><input className="input" type="number" min={0.01} step="any" style={{ width: 80 }} aria-label={`${t.label}, dollars an hour`} key={t.wageCents} defaultValue={t.wageCents / 100} onBlur={(e) => { const v = amount(e); const c = v === null || !(v > 0) ? null : Math.round(v * 100); if (c === null || c === WAGES[t.trade]) { if (wages[t.trade] && !wages[t.trade]!.full) setWage(t.trade, null); } else if (c !== t.wageCents) setWage(t.trade, { cents: c, ...(wages[t.trade]?.full ? { full: true } : {}) }); }} /></td>
              <td><input type="checkbox" aria-label={`${t.label}: taxes, insurance and the contractor’s share are in this rate`} checked={!!wages[t.trade]?.full} onChange={(e) => setWage(t.trade, e.target.checked ? { cents: t.wageCents, full: true } : t.wageCents === WAGES[t.trade] ? null : { cents: t.wageCents })} /></td>
              <td className="n">{usd(t.cents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">Wages are US medians of May 2025, with 44.2% for what an employer pays on top, unless everything is in the rate.</p>
      <table className="qty">
        <thead><tr><th>Work</th><th>Hours for each unit</th><th>Hours</th><th>From</th></tr></thead>
        <tbody>
          {w.lines.filter((x) => PACE[x.key]).map((x) => (
            <tr key={x.key}>
              <th scope="row">{x.label}</th>
              <td><input className="input" type="number" min={0.0001} step="any" style={{ width: 80 }} aria-label={`${x.label}, hours for each ${x.unit}`} key={x.hours / x.quantity} defaultValue={Number((x.hours / x.quantity).toFixed(4))} onBlur={(e) => { const v = amount(e); const next = { ...paces }; if (v === null || !(v > 0) || v === PACE[x.key]!.mid) delete next[x.key]; else next[x.key] = v; if (next[x.key] !== paces[x.key]) ed.run(setCosting({ paces: next }, 'Change the pace of work')); }} />/{x.unit}</td>
              <td className="n">{n(x.hours)}</td>
              <td className="fine">{x.from}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
