/** What the home costs over the years (cost directive, section 53). */
import { useMemo, useState } from 'react';
import { LIFE_SOURCE, lifecycle } from '@contain3r/reports';
import type { LifeChoices } from '@contain3r/model/v4';
import { setCosting } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

const usd = (c: number) => `$${(Math.round(c / 1000) * 10).toLocaleString('en-US')}`;
const RATES = [['inflationPct', 'Prices rise a year'], ['energyPct', 'Electricity rises a year'], ['discountPct', 'Discount rate']] as const;

export function LifePanel() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [open, setOpen] = useState(false);
  const x = useMemo(() => (open ? lifecycle(doc) : null), [open, doc]);
  const now = doc.costing?.life ?? {};
  const save = (change: { [K in keyof LifeChoices]?: LifeChoices[K] | undefined }) => ed.run(setCosting({ life: Object.fromEntries(Object.entries({ ...now, ...change }).filter(([, v]) => v !== undefined && (typeof v !== 'object' || Object.keys(v).length))) as LifeChoices }, 'Change the cost over the years'));
  const num = (t: string) => (t.trim() === '' || !(Number(t) >= 0) ? undefined : Number(t));
  const into = <T extends Record<string, number>>(all: T | undefined, k: string, v: number | undefined) => { const next: Record<string, number> = { ...all }; if (v === undefined) delete next[k]; else next[k] = v; return next as T; };
  return (
    <details id="life" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>What the home costs over 5 to 30 years</summary>
      {x && (
        <>
          <table className="qty" id="life-totals">
            <thead><tr><th>Built, used and kept up for</th><th>Together</th>{x.rates.discount !== null && <th>In today’s value</th>}</tr></thead>
            <tbody>{x.totals.map((t) => <tr key={t.years}><th scope="row">{t.years} years</th><td className="n">at least {usd(t.cents)}</td>{t.presentCents !== null && <td className="n">{usd(t.presentCents)}</td>}</tr>)}</tbody>
          </table>
          <p>Lay aside about {usd(x.reserveCents)} a year for upkeep and what wears out{x.energyCents !== null && `, and pay ${usd(x.energyCents)} for electricity${x.energyOpen.length ? ' as far as it is known' : ''}`}.</p>
          <p className="fine">{x.rates.inflation || x.rates.energy ? '' : 'At the prices of today: no rise is entered. '}Not counted: {x.open.join('; ')}. It compares designs with the same things entered and names none the cheapest to keep.</p>
          {RATES.map(([k, label]) => (
            <label key={k}>{label} <input className="input" type="number" min={0} max={20} step={0.1} style={{ width: 70 }} aria-label={`${label}, percent`} key={String(now[k])} defaultValue={now[k] ?? ''} onBlur={(e) => { const v = num(e.target.value); if (v !== now[k]) save({ [k]: v }); }} /> % </label>
          ))}
          <table className="qty">
            <thead><tr><th>Every year</th><th>$</th></tr></thead>
            <tbody>
              {([['hvac', 'Service of heating and cooling'], ['pests', 'Pest prevention'], ['water', 'Water and sewer'], ['other', 'Other upkeep']] as const).map(([id, label]) => {
                const y = x.yearly.find((q) => q.id === id);
                return <tr key={id}><th scope="row">{label}{y?.source && <div className="fine"><a href={y.source.url} target="_blank" rel="noreferrer">{y.source.title}</a>, {y.source.date}</div>}</th><td><input className="input" type="number" min={0} step="any" style={{ width: 90 }} aria-label={`${label}, dollars a year`} key={String(now.yearly?.[id])} placeholder={y && !y.own ? String(Math.round(y.cents / 100)) : 'not counted'} defaultValue={now.yearly?.[id] === undefined ? '' : now.yearly[id]! / 100} onBlur={(e) => { const v = num(e.target.value); const c = v === undefined ? undefined : Math.round(v * 100); if (c !== now.yearly?.[id]) save({ yearly: into(now.yearly, id, c) }); }} /></td></tr>;
              })}
            </tbody>
          </table>
          <table className="qty" id="life-items">
            <thead><tr><th>Wears out</th><th>Lasts, years</th><th>Anew, today</th></tr></thead>
            <tbody>{x.items.map((i) => <tr key={i.key}><th scope="row">{i.label}</th><td><input className="input" type="number" min={1} max={200} step={0.5} style={{ width: 70 }} aria-label={`${i.label}, lasts years`} key={String(now.lives?.[i.key])} placeholder={String(i.own ? '' : i.years)} defaultValue={now.lives?.[i.key] ?? ''} onBlur={(e) => { const v = num(e.target.value); const y = v && v >= 1 ? v : undefined; if (y !== now.lives?.[i.key]) save({ lives: into(now.lives, i.key, y) }); }} /></td><td className="n">{usd(i.cents)}</td></tr>)}</tbody>
          </table>
          <p className="fine">Service lives: the middle of <a href={LIFE_SOURCE.url} target="_blank" rel="noreferrer">{LIFE_SOURCE.title}</a>, a guide and no promise. What is replaced costs what the estimate has for it; taking the old one out is not in it.</p>
        </>
      )}
    </details>
  );
}
