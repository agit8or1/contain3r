/** Pieces shared by the cost dashboard, the alternatives and the cost bar. */
import type { ReactNode } from 'react';
import { CHANGE_GROUP_LABELS, type EstimateChange, type ProjectEstimate } from '@contain3r/engine';
import { money } from '../format';

export const usd = (c: number) => (c < 0 ? `−${money(-c)}` : money(c));
export const signed = (c: number) => (c > 0 ? `+${money(c)}` : c < 0 ? `−${money(-c)}` : money(0));
export const pct = (p: number | null) => (p === null ? '' : ` (${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)} %)`);
export const sf = (n: number) => `${Math.round(n).toLocaleString('en-US')} sf`;
export const qty = (n: number | null, unit: string) => (n === null ? 'no quantity' : `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`);

/** nothing in it has a price: an amount would read as free */
export const unpricedAll = (e: ProjectEstimate) => e.toPrice > 0 && e.priced === 0;

export function Completeness({ e }: { e: ProjectEstimate }) {
  return e.complete ? <span className="chip met">complete</span> : <span className="chip partial">incomplete: {e.priced} of {e.toPrice} priced</span>;
}

/** A row's share of the largest value: one hue, the figure beside it in text. */
export function Bar({ value, max, title }: { value: number; max: number; title: string }) {
  return (
    <div className="cost-bar" title={title} aria-hidden="true">
      {value > 0 && max > 0 && <span style={{ width: `${Math.max(0.5, (value / max) * 100)}%` }} />}
    </div>
  );
}

export interface BarRow {
  key: string;
  label: ReactNode;
  cents: number;
  note?: string;
  /** nothing in it has a price: no amount is shown */
  bare?: boolean;
}
/** a table of amounts with bars: chart and table view in one */
export function BarTable({ id, head, rows, total }: { id: string; head: string; rows: readonly BarRow[]; total: number }) {
  const max = Math.max(0, ...rows.map((r) => r.cents));
  return (
    <table className="qty cost-table" id={id}>
      <thead>
        <tr>
          <th>{head}</th>
          <th className="n">Cost</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const share = total > 0 ? `${((r.cents / total) * 100).toFixed(1)} % of the total` : '';
          return (
            <tr key={`${r.key} ${r.label}`} data-key={r.key}>
              <td>
                {r.label}
                {r.note && <span className="fine"> {r.note}</span>}
                <Bar value={r.cents} max={max} title={`${usd(r.cents)}${share ? `, ${share}` : ''}`} />
              </td>
              <td className="n" title={share}>
                {r.bare ? 'not priced' : usd(r.cents)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const SHOWN = 40;
/** what differs between two estimates, grouped as the directive lists it */
export function ChangeDetails({ c, id }: { c: EstimateChange; id?: string }) {
  const groups = c.groups.filter((g) => g.changed);
  return (
    <div id={id} className="cost-change">
      {!groups.length && <p className="fine">No quantity or cost changes.</p>}
      {groups.map((g) => {
        const items = c.items.filter((i) => i.group === g.id);
        return (
          <details key={g.id} data-group={g.id}>
            <summary>
              {CHANGE_GROUP_LABELS[g.id]}: <b>{g.cents === 0 && items.every((i) => i.unpriced) ? 'no price' : signed(g.cents)}</b> <span className="fine">({g.changed} changed)</span>
            </summary>
            <ul className="fine">
              {items.slice(0, SHOWN).map((i) => (
                <li key={i.key} data-item={i.key}>
                  {i.label}: {qty(i.before ?? (i.key.startsWith('item:') ? 0 : null), i.unit).replace(/^no quantity$/, '')}
                  {i.key.startsWith('item:') && <> → {qty(i.after ?? 0, i.unit)}</>} {i.unpriced ? <span className="tag warn">no price</span> : <b>{signed(i.afterCents - i.beforeCents)}</b>}
                </li>
              ))}
              {items.length > SHOWN && <li>and {items.length - SHOWN} more</li>}
            </ul>
          </details>
        );
      })}
      <div className="fine" data-role="area">
        Living area: {sf(c.beforeSf)}
        {Math.round(c.afterSf) !== Math.round(c.beforeSf) && (
          <>
            {' '}
            → <b>{sf(c.afterSf)}</b>
          </>
        )}
      </div>
      {(c.engineeringAdded.length > 0 || c.engineeringRemoved.length > 0) && (
        <details data-role="engineering">
          <summary>
            Engineering: {c.engineeringAdded.length} added, {c.engineeringRemoved.length} no longer needed
          </summary>
          <ul className="fine">
            {c.engineeringAdded.map((x) => (
              <li key={`a${x}`}>Added: {x}</li>
            ))}
            {c.engineeringRemoved.map((x) => (
              <li key={`r${x}`}>No longer: {x}</li>
            ))}
          </ul>
        </details>
      )}
      {c.unpricedChanges > 0 && (
        <div className="fine warn" data-role="unpriced">
          {c.unpricedChanges} changed item{c.unpricedChanges === 1 ? ' has' : 's have'} no price: not in these figures.
        </div>
      )}
    </div>
  );
}
