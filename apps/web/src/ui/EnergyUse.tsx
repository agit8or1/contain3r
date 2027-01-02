/** Heat through the outside of the home in a year, and what less of it would save (directive R1 2026-12-27, phase 31). */
import { useMemo, useState } from 'react';
import { ENERGY_FIGURES, ENERGY_FIGURE_IDS, type EnergyFigure } from '@contain3r/model/v4';
import { ENERGY_NOTICE, EXAMPLE_PRICE_KWH, INSIDE_F, energyIdeas, energyOf, energyYear, type YearOf } from '@contain3r/engine';
import { setEnergyFigure } from '@contain3r/editor-core';
import { goToSection } from './goto';
import { useEditor, useStore } from './hooks';

const n = (v: number) => Math.round(v).toLocaleString('en-US');
const usd = (v: number) => `$${n(v)}`;
const PAY_YEARS = 10;

export function EnergySection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [err, setErr] = useState<string | null>(null);
  const e = useMemo(() => energyOf(doc), [doc]);
  const all = useMemo(() => energyYear(doc), [doc]);
  const ideas = useMemo(() => energyIdeas(doc), [doc]);
  const save = (id: EnergyFigure, raw: string) => {
    const v = raw.trim() === '' ? null : Number(raw);
    if (v === (doc.energyFigures?.[id] ?? null)) return;
    const r = ed.run(setEnergyFigure(id, v));
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const row = (label: string, y: YearOf) => (
    <>
      <dt>{label}</dt>
      <dd>
        {n(y.kwh)} kWh of heat a year{y.electricKwh !== null && `, ${n(y.electricKwh)} kWh of electricity`}
        {y.dollars !== null && `, about ${usd(y.dollars)}`}
      </dd>
    </>
  );
  return (
    <div className="section" id="energy-use">
      <h2>Heating and cooling in a year</h2>
      <p className="fine">{ENERGY_NOTICE}</p>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      <details open={!e.heat}>
        <summary>Figures to enter</summary>
        {ENERGY_FIGURE_IDS.map((id) => {
          const f = ENERGY_FIGURES[id];
          const v = doc.energyFigures?.[id];
          return (
            <div className="site-row" key={id} data-figure={id}>
              <label title={f.from}>
                <span>{f.label}</span>
                <input type="number" min={f.min} max={f.max} step={f.step} key={String(v)} defaultValue={v ?? ''} onBlur={(ev) => save(id, ev.target.value)} />
                <i>{f.unit}</i>
              </label>
              <p className="fine">{f.from}.{id === 'priceKwh' && v === undefined && <> <button className="linklike" id="energy-example-price" onClick={() => save('priceKwh', String(EXAMPLE_PRICE_KWH))}>Try ${EXAMPLE_PRICE_KWH} as an example</button></>}</p>
            </div>
          );
        })}
      </details>
      {e.missing.length > 0 && (
        <div className="note" id="energy-missing">
          Not known yet:
          <ul>
            {e.missing.map((m) => (
              <li key={m.id}>
                {m.text}{' '}
                {(m.id === 'insulation' || m.id === 'r-values') && (
                  <button className="linklike" onClick={() => goToSection(ed, 'qty', 'insulation')}>
                    Go to insulation
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {e.ua !== null && (
        <>
          <table className="qty" id="energy-parts">
            <thead>
              <tr>
                <th>Where heat passes</th>
                <th className="n">Area, sf</th>
                <th className="n">Btu/h per °F</th>
                <th className="n">Share</th>
              </tr>
            </thead>
            <tbody>
              {[...e.parts].sort((a, b) => b.ua - a.ua).map((p) => (
                <tr key={p.key} data-part={p.key}>
                  <td>{p.label}</td>
                  <td className="n">{p.areaSf ? n(p.areaSf) : '—'}</td>
                  <td className="n">{n(p.ua)}</td>
                  <td className="n">{Math.round((p.ua / e.ua!) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="find-details" id="energy-year">
            {e.heat && row('Heating', e.heat)}
            {e.cool && row(e.sunKwh === null ? 'Cooling, through surfaces and leaks only' : `Cooling, ${n(e.sunKwh)} kWh of its heat from the sun`, e.cool)}
          </dl>
          {(e.peak.heatBtuh !== null || e.peak.coolBtuh !== null) && (
            <dl className="find-details" id="energy-peak">
              {e.peak.heatBtuh !== null && (
                <>
                  <dt>Heating at {doc.energyFigures!.coldF} °F outside, {INSIDE_F.heat} °F inside</dt>
                  <dd>about {n(Math.round(e.peak.heatBtuh / 100) * 100)} Btu/h for the whole home, before ducts and reheating after a cold night</dd>
                </>
              )}
              {e.peak.coolBtuh !== null && (
                <>
                  <dt>Cooling at {doc.energyFigures!.hotF} °F outside, {INSIDE_F.cool} °F inside</dt>
                  <dd>about {n(Math.round(e.peak.coolBtuh / 100) * 100)} Btu/h through surfaces and leaks. Sun, people, cooking and damp air come on top and are often more than this</dd>
                </>
              )}
              <dt>Preliminary</dt>
              <dd>An HVAC contractor sizes the units room by room (ACCA Manual J and S). Do not buy equipment by these numbers.</dd>
            </dl>
          )}
          {e.notes.map((t) => (
            <p className="fine" key={t}>
              {t}
            </p>
          ))}
        </>
      )}
      {all.kwh > 0 && (
        <>
          <h3>Electricity of the whole home in a year</h3>
          <table className="qty" id="energy-all">
            <tbody>{all.lines.map((l) => <tr key={l.id} data-line={l.id}><th scope="row">{l.label}<div className="fine">{l.kwh === null ? `Not entered: ${l.missing.join(', ')}` : l.how}</div></th><td className="n">{l.kwh === null ? 'not known' : `${n(l.kwh)} kWh`}</td></tr>)}</tbody>
          </table>
          <p id="energy-all-sum">{all.open.length ? 'At least ' : 'About '}{n(all.kwh)} kWh{all.dollars !== null && `, ${usd(all.dollars)} at the price entered`}{all.eui !== null && `, ${all.eui.toFixed(1)} kBtu for each square foot`}. {all.open.length > 0 && `Open: ${all.open.join(', ')}. `}A screening by degree days: it proves no energy code and calls no home efficient.</p>
        </>
      )}
      {ideas.length > 0 && (
        <>
          <h3>What would lower it</h3>
          <ul className="checks" id="energy-ideas">
            {ideas.map((i) => (
              <li key={i.id} data-idea={i.id}>
                {i.text}{' '}
                <span className="fine">
                  {n(i.savedKwh)} kWh of heat a year less
                  {i.savedDollars !== null && `, about ${usd(i.savedDollars)} a year. It pays back within ${PAY_YEARS} years if it costs less than ${usd(i.savedDollars * PAY_YEARS)} more, at today’s price and without interest`}.
                </span>
              </li>
            ))}
          </ul>
          <p className="fine">Each on its own, against the design as it is; together they save less than their sum. Prices of the improvements are not on record: ask for quotes.</p>
        </>
      )}
    </div>
  );
}
