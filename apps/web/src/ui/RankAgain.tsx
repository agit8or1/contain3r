/** The plans that were found, put in order by what matters: the same figures, other weights, nothing worked out again (cost directive, section 63). */
import { useEffect, useMemo, useState } from 'react';
import { RANK_GOALS, comparisonFigures, rankPlans, type ComparisonFigure } from '@contain3r/reports';
import type { Design } from '@contain3r/model/v4';

const WEIGHTS = [[0, 'does not count'], [1, 'counts'], [2, 'matters'], [4, 'matters most']] as const;
const LEVEL: Readonly<Record<number, string>> = Object.fromEntries(WEIGHTS);

export function RankAgain({ plans }: { plans: readonly { name: string; design: Design }[] }) {
  const [open, setOpen] = useState(false);
  const [made, setMade] = useState<{ of: string; list: ComparisonFigure[][] } | null>(null);
  const [w, setW] = useState<Record<string, number>>({});
  const key = plans.map((p) => `${p.name}|${p.design.id}|${p.design.updatedAt}|${Object.keys(p.design.entities).length}`).join('\n');
  useEffect(() => {
    if (!open || made?.of === key) return;
    // one plan at a time, so that the page stays alive
    let stop = false;
    const list: ComparisonFigure[][] = [];
    const next = () => { if (stop) return; const p = plans[list.length]; if (!p) return setMade({ of: key, list }); list.push(comparisonFigures(p)); setTimeout(next, 0); };
    const t = setTimeout(next, 30);
    return () => { stop = true; clearTimeout(t); };
  }, [open, key, made, plans]);
  const ready = made?.of === key ? made.list : null;
  const order = useMemo(() => (ready ? rankPlans(plans, ready, w) : []), [ready, plans, w]);
  return (
    <details id="rank-again" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Put these plans in order by what matters to you</summary>
      <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
        {RANK_GOALS.map((g) => <label key={g.goal}>{g.goal} <select data-weight={g.goal} value={w[g.goal] ?? 1} onChange={(e) => setW((x) => ({ ...x, [g.goal]: Number(e.target.value) }))}>{WEIGHTS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></label>)}
      </div>
      {open && !ready && <p role="status">Measuring the plans…</p>}
      {order.length > 0 && (
        <ol id="rank-order" style={{ listStyle: 'none', padding: 0 }}>
          {order.map((r) => (
            <li key={r.name} data-rank={r.place} className="note">
              <b>{r.place}. {r.name}</b> <span className="fine">{r.goals.map((g) => `${g.goal}: place ${Math.round(g.mean * 10) / 10}, ${LEVEL[w[g.goal] ?? 1]}`).join('; ')}</span>
              <div className="fine">{r.ahead.length ? `Ahead of all others in ${r.ahead.join('; ')}.` : 'Ahead of all others in nothing.'} {r.behind.length ? `Behind all others in ${r.behind.join('; ')}.` : ''}</div>
            </li>
          ))}
        </ol>
      )}
      <p className="fine">The place of each plan in every goal, and their mean by the weights. A plan whose sum leaves out work that another plan has a price for is not put before it for its cost. What is not known for every plan does not count.</p>
    </details>
  );
}
