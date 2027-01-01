/** Optional upgrades, priced apart from the home (cost directive, sections 41 to 43 and 52). */
import { useMemo } from 'react';
import { UPGRADES, type UpgradeChoice, type UpgradeId } from '@contain3r/model/v4';
import { planCost, regionOf, upgradePlan } from '@contain3r/reports';
import { setCosting } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

const usd = (c: number) => `$${(Math.round(c / 1000) * 10).toLocaleString('en-US')}`;
const GROUPS = [...new Set(Object.values(UPGRADES).map((u) => u.group))];

export function UpgradesPanel() {
  const ed = useEditor();
  const doc = useStore().doc;
  const home = useMemo(() => planCost(doc).totalCents, [doc]);
  const u = useMemo(() => upgradePlan(doc, regionOf(doc)?.pct), [doc]);
  const save = (id: UpgradeId, change: { [K in keyof UpgradeChoice]: UpgradeChoice[K] | undefined }) => {
    const one = Object.fromEntries(Object.entries({ ...doc.costing?.upgrades?.[id], ...change }).filter(([, v]) => v !== undefined)) as UpgradeChoice;
    const rest = { ...doc.costing?.upgrades };
    delete rest[id];
    ed.run(setCosting({ upgrades: Object.keys(one).length ? { ...rest, [id]: one } : rest }, 'Change the upgrades'));
  };
  const num = (t: string) => (t.trim() === '' || !(Number(t) >= 0) ? undefined : Number(t));
  return (
    <details id="upgrades">
      <summary>Optional upgrades: {u.cents ? usd(u.cents) : 'none counted'}</summary>
      <p id="upgrades-total">
        The home {usd(home)}, the upgrades {usd(u.cents)}{u.cents ? ` (${usd(u.lowCents)} to ${usd(u.highCents)})` : ''}, both together {usd(home + u.cents)}. The upgrades are in no other total.{u.open.length > 0 && ` Without a price: ${u.open.join(', ')}.`}
      </p>
      <p className="fine">What is drawn or entered is counted already. Put in another number to change that, 0 for none.</p>
      {GROUPS.map((g) => (
        <table className="qty" key={g}>
          <thead><tr><th>{g}</th><th>How many</th><th>For one, $</th><th>Together</th></tr></thead>
          <tbody>
            {u.lines.filter((l) => UPGRADES[l.id].group === g).map((l) => (
              <tr key={l.id} data-upgrade={l.id}>
                <th scope="row">{l.label}<div className="fine">{l.needs}{l.price && <> {l.price.includes} {l.price.weak} {l.price.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title} </a>)}</>}</div></th>
                <td><input className="input" type="number" min={0} step="any" style={{ width: 80 }} aria-label={`${l.label}, how many${l.unit === 'each' ? '' : ` ${l.unit}`}`} key={`n${l.quantity}`} defaultValue={l.quantity || ''} placeholder="0" onBlur={(e) => { const v = num(e.target.value); if (v !== (l.quantity || undefined)) save(l.id, { count: v === l.drawn ? undefined : v }); }} /> {l.unit === 'each' ? '' : l.unit}</td>
                <td><input className="input" type="number" min={0} step="any" style={{ width: 90 }} aria-label={`${l.label}, your price for one, dollars`} key={`c${l.own ? l.eachCents : ''}`} defaultValue={l.own ? l.eachCents! / 100 : ''} placeholder={l.eachCents === null ? 'no price' : String(Math.round(l.eachCents) / 100)} onBlur={(e) => { const v = num(e.target.value); const c = v === undefined ? undefined : Math.round(v * 100); if (c !== (l.own ? l.eachCents : undefined)) save(l.id, { cents: c }); }} /></td>
                <td className="n">{!l.quantity ? '' : l.cents === null ? 'no price' : usd(l.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </details>
  );
}
