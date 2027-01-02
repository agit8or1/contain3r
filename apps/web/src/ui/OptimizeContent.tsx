/**
 * Optimize Design (directive R2 2026-12-27, section 19): what matters, how much, and up to three plans side by
 * side with the design. The design stays as it is: a plan is kept as an alternative, or tried and then applied
 * or cancelled in the bar under the drawing.
 */
import { RankAgain } from './RankAgain';
import { useRef, useState } from 'react';
import { FIVE_GOALS, GOALS, GOALS_NOT_MEASURED, GOAL_IDS, MEASURES, MEASURE_IDS, MOST_GOALS, MOST_WEIGHT, OPTIMIZE_NOTICE, OPTIMIZE_PRIORITIES, budgetText, costInputsChanged, measureText, type GoalId, type MeasuredPlan, type OptimizePriority, type OptimizeResult, type OptimizedPlan, type PriorityWeights } from '@contain3r/reports';
import { alternativesFull, applyAlternative, saveAlternative, saveSnapshot, setBudget, setNeed } from '@contain3r/editor-core';
import { inText, ESTIMATE_LIMITS, type Design } from '@contain3r/model/v4';
import { parseDollars } from '../format';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';
import { PlansIn3D } from './PlansIn3D';
import { FloorSketch } from './WizardSketch';

const WORDS = ['off', 'a little', 'some', 'usual', 'much', 'most'];
/** kept while the page is open, so that closing the dialog to look at the drawing loses nothing */
let last: { weights: PriorityWeights; each: boolean; counts: boolean; five: boolean; goals: readonly GoalId[]; seed: number; limit: boolean; bedrooms: number; bathrooms: number; of: Design | null; result: OptimizeResult | null; kept: Record<string, string> } = { weights: { balanced: 3 }, each: true, counts: false, five: true, goals: FIVE_GOALS, seed: 1, limit: false, bedrooms: 0, bathrooms: 0, of: null, result: null, kept: {} };

/** whether other plans were looked for since the page was opened, for the list of steps */
export const optimizedFor = (d: Design): boolean => last.of?.id === d.id && !!last.result;

export function OptimizeContent() {
  const ed = useEditor();
  const s = useStore();
  const [, again] = useState(0);
  const put = (p: Partial<typeof last>) => {
    last = { ...last, ...p };
    again((n) => n + 1);
  };
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const stop = useRef(false);
  const doc = s.doc;
  const { weights, each, counts, five, goals, result } = last;
  // keeping a plan changes only the list of alternatives, so what a plan and its price are made from is compared
  const stale = !!last.of && costInputsChanged(last.of, doc);
  const full = alternativesFull(doc);
  const weigh = (k: OptimizePriority, v: number) => put({ weights: { ...weights, [k]: v } });
  const budget = doc.budget?.totalCents;
  const limit = last.limit && budget !== undefined;
  const any = counts ? true : each ? !five || goals.length > 0 : Object.values(weights).some((v) => v > 0);
  const mode = counts ? 'counts' : !each ? 'best' : five ? 'five' : 'each';

  const go = async (seed = 1) => {
    stop.current = false;
    put({ seed });
    setSaid(null);
    setBusy('Starting…');
    try {
      const own = ed.store.doc;
      const r = await inBackground('optimize', own, [weights, { withinBudget: limit, ...(last.bedrooms || last.bathrooms ? { rooms: { bedrooms: last.bedrooms, bathrooms: last.bathrooms } } : {}), ...(counts ? { counts } : each ? { each, seed, ...(five ? { goals } : {}) } : {}) }], (t) => setBusy(`Looking at ${t}…`), () => stop.current);
      if (!r) setSaid({ text: 'Stopped. Nothing was changed.' });
      else put({ of: own, result: r, kept: {} });
    } catch (e) {
      setSaid({ text: e instanceof Error ? e.message : String(e), bad: true });
    }
    setBusy(null);
  };
  /** the id of the plan among the alternatives, put there first when it is not */
  const keep = (p: OptimizedPlan): string | null => {
    const had = last.kept[p.name];
    if (had && ed.store.doc.alternatives?.[had]) return had;
    const id = `optimized-${Date.now().toString(36)}`;
    const r = ed.run(saveAlternative(`Optimized: ${p.name}`, p.next, { id }));
    if (!r.ok) {
      setSaid({ text: r.error ?? 'That did not work.', bad: true });
      return null;
    }
    put({ kept: { ...last.kept, [p.name]: id } });
    return id;
  };
  const tryIt = (p: OptimizedPlan) => {
    const id = keep(p);
    const own = ed.store.doc;
    if (!id || !ed.store.startTrial()) return;
    // part of the trial: kept when it is applied, gone when it is cancelled
    ed.run(saveSnapshot(`Before Optimize Design, ${new Date().toLocaleString()}`, own, new Date(), 'optimize'));
    const r = ed.run(applyAlternative(id));
    // another number of rooms was asked for here: what the project asks for says the same
    if (r.ok) for (const k of ['bedrooms', 'bathrooms'] as const) {
      const [was, now] = [own.intent?.needs[k], p.next.intent?.needs[k]];
      if (was && now && was.want !== now.want) ed.run(setNeed(k, now));
    }
    if (r.ok) ed.setUi({ modal: null });
    else setSaid({ text: r.error ?? 'That did not work.', bad: true });
  };

  const columns: { name: string; design: Design; m: MeasuredPlan }[] = result && last.of ? [{ name: 'Your design', design: last.of, m: result.base }, ...result.plans.map((p) => ({ name: p.name, design: p.next, m: p }))] : [];
  const row = (label: string, f: (m: MeasuredPlan) => string, role: string, about?: string) => (
    <tr data-role={role} key={role}>
      <th scope="row" title={about}>
        {label}
      </th>
      {columns.map((c, i) => (
        <td key={i}>{f(c.m)}</td>
      ))}
    </tr>
  );
  return (
    <div id="optimize">
      <p className="fine">Auto-Correct mends the plan you have. This looks for other plans that serve what matters to you better: yours with changes, and new ones from what you asked for. Your design is not changed.</p>
      <fieldset disabled={!!busy} className="optimize-weights">
        <legend>What to look for</legend>
        <label className="check">
          <input type="radio" name="optimize-mode" id="optimize-mode-five" checked={mode === 'five'} onChange={() => put({ each: true, five: true, counts: false })} /> Up to five really different designs, one for each of these
        </label>
        <label className="check">
          <input type="radio" name="optimize-mode" id="optimize-mode-best" checked={mode === 'best'} onChange={() => put({ each: false, counts: false })} /> The best plans for what matters to me
        </label>
        <label className="check">
          <input type="radio" name="optimize-mode" id="optimize-mode-each" checked={mode === 'each'} onChange={() => put({ each: true, five: false, counts: false })} /> One plan for every goal
        </label>
        <label className="check">
          <input type="radio" name="optimize-mode" id="optimize-mode-counts" checked={mode === 'counts'} onChange={() => put({ each: false, counts: true })} /> How many containers: the best plan for each number near yours
        </label>
        {mode === 'five' && (
          <div id="optimize-goals">
            {GOAL_IDS.map((g) => (
              <label className="check" key={g}>
                <input type="checkbox" id={`optimize-goal-${g}`} checked={goals.includes(g)} disabled={!goals.includes(g) && goals.length >= MOST_GOALS} onChange={(e) => put({ goals: e.target.checked ? [...goals, g] : goals.filter((x) => x !== g) })} /> {GOALS[g].label}
              </label>
            ))}
            <p className="fine">At most {MOST_GOALS}. Not offered, because a drawing does not tell it: {GOALS_NOT_MEASURED.map(([what, why]) => `${what.toLowerCase()} (${why})`).join('; ')}.</p>
          </div>
        )}
        {mode === 'each' && <p className="fine">{Object.values(GOALS).map((g) => g.label).join(', ')}. Only plans that are really different are shown: one plan can be the best for several goals.</p>}
      </fieldset>
      {mode === 'best' && <fieldset disabled={!!busy} className="optimize-weights">
        <legend>What matters, and how much</legend>
        {(Object.keys(OPTIMIZE_PRIORITIES) as OptimizePriority[]).map((k) => {
          const v = weights[k] ?? 0;
          return (
            <div key={k} className="optimize-weight">
              <label className="check">
                <input type="checkbox" id={`optimize-on-${k}`} checked={v > 0} onChange={(e) => weigh(k, e.target.checked ? 3 : 0)} /> {OPTIMIZE_PRIORITIES[k]}
              </label>
              {v > 0 && (
                <span>
                  <input type="range" id={`optimize-${k}`} aria-label={`How much: ${OPTIMIZE_PRIORITIES[k]}`} aria-valuetext={WORDS[v]} min={1} max={MOST_WEIGHT} step={1} value={v} onChange={(e) => weigh(k, Number(e.target.value))} /> {WORDS[v]}
                </span>
              )}
            </div>
          );
        })}
      </fieldset>}
      <fieldset disabled={!!busy} className="optimize-weights">
        <legend>Rooms</legend>
        {(['bedrooms', 'bathrooms'] as const).map((k) => (
          <label key={k}>
            {k === 'bedrooms' ? 'Bedrooms' : 'Bathrooms'}{' '}
            <select id={`optimize-rooms-${k}`} value={last[k]} onChange={(e) => put({ [k]: Number(e.target.value) })}>
              <option value={0}>as many as now</option>
              <option value={1}>one more</option>
              <option value={-1}>one fewer</option>
            </select>{' '}
          </label>
        ))}
        {(last.bedrooms !== 0 || last.bathrooms !== 0) && <p className="fine">Another number of rooms needs a new plan: nothing of your drawing is kept in it. Your design stays as it is until you apply one.</p>}
      </fieldset>
      <fieldset disabled={!!busy} className="optimize-weights">
        <legend>Budget</legend>
        <label>
          Whole project ${' '}
          <input
            id="optimize-budget"
            key={budget ?? 'none'}
            inputMode="decimal"
            size={10}
            placeholder="none"
            defaultValue={budget === undefined ? '' : (budget / 100).toFixed(2)}
            onBlur={(e) => {
              const c = parseDollars(e.target.value);
              if (c === false) return ed.toast('Enter dollars, for example 180,000');
              if (c === budget) return;
              const by = ed.store.doc.budget?.byCategory;
              ed.run(setBudget({ ...(c !== undefined ? { totalCents: c } : {}), ...(by ? { byCategory: by } : {}) }));
              if (c !== undefined && budget === undefined) put({ limit: true });
            }}
          />
        </label>{' '}
        <label className="check">
          <input type="checkbox" id="optimize-within" checked={limit} disabled={budget === undefined} onChange={(e) => put({ limit: e.target.checked })} /> Leave out plans over it
        </label>
        <p className="fine">Compared with the middle of the estimate in the build plans, which has a wide range and does not cover everything. No plan gives up a room you asked for, or gets more problems, to cost less.</p>
      </fieldset>
      <div className="row wrap">
        <button className="btn primary" id="btn-optimize-go" disabled={!!busy || !any || s.trialBase !== null} onClick={() => void go()}>
          Find other plans
        </button>
        {each && result?.goalsKept && !busy && (
          <button className="btn" id="btn-optimize-more" disabled={s.trialBase !== null} title="Tries other arrangements besides the usual layouts" onClick={() => void go(last.seed + 1)}>
            Try other arrangements
          </button>
        )}
        {busy && (
          <button className="btn" id="btn-optimize-stop" onClick={() => (stop.current = true)}>
            Stop
          </button>
        )}
      </div>
      {s.trialBase !== null && <p className="note">You are trying changes: apply or cancel them first, in the bar under the drawing.</p>}
      {!any && <p className="note">Choose at least one thing that matters.</p>}
      {busy && (
        <p role="status" id="optimize-busy">
          {busy}
        </p>
      )}
      {said && (
        <p className={`note${said.bad ? ' bad' : ''}`} role={said.bad ? 'alert' : 'status'} id="optimize-said">
          {said.text}
        </p>
      )}
      {result && !busy && (
        <>
          {stale && <p className="note warn">The design or its prices changed after this: look again to compare with it as it is now.</p>}
          {result.advice && (
            <p className="note" id="optimize-advice">
              {result.advice}
            </p>
          )}
          {!result.plans.length && !result.advice && (
            <p className="note" id="optimize-none">
              No plan serves what you chose better than your design, of {result.tried} made and checked. {result.noNew ?? 'The reasons are below; other weights may give another answer.'}
            </p>
          )}
          {result.plans.length > 0 && (
            <div className="cost-scroll">
              <table className="tbl optimize-table" id="optimize-table">
                <thead>
                  <tr>
                    <th />
                    {columns.map((c, i) => (
                      <th key={i} data-plan={i}>
                        {c.name}
                        {i > 0 && result.plans[i - 1]!.goals?.map((g) => (
                          <div key={g} className="fine" data-goal={g}>
                            {g === 'J' ? <b>{GOALS[g].label}</b> : GOALS[g].label}
                          </div>
                        ))}
                        {i > 0 && result.plans[i - 1]!.nextBest && (
                          <div className="fine" data-next-best={result.plans[i - 1]!.nextBest}>
                            Next best: {inText(GOALS[result.plans[i - 1]!.nextBest!].label)}
                          </div>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Floor plans</th>
                    {columns.map((c, i) => (
                      <td key={i}>
                        <FloorSketch design={c.design} furnished id={`optimize-plan-${i}`} />
                      </td>
                    ))}
                  </tr>
                  <PlansIn3D designs={columns.map((c) => c.design)} id="optimize-3d" />
                  {row('Bedrooms, bathrooms', (m) => `${m.traits.counts.bedrooms}, ${m.traits.counts.bathrooms}${m.traits.noToilet.length ? ` (${m.traits.noToilet.length} without a toilet)` : ''}`, 'rooms')}
                  {row('Containers, floors', (m) => `${m.traits.counts.containers}, ${m.traits.counts.floors}`, 'containers')}
                  {MEASURE_IDS.map((id) => row(MEASURES[id].label, (m) => measureText(id, m.measures[id], doc.units), id, MEASURES[id].about))}
                  {row('Share of the steel walls cut away', (m) => `${(100 * m.traits.steel.share).toFixed(1)} %`, 'steel-share', 'Of the walls of all containers. An engineer designs every opening.')}
                  {budget !== undefined && row(`Against your budget of ${measureText('cost', budget, doc.units)}`, (m) => budgetText(m.measures.cost, budget), 'budget')}
                  {row('Kinds of work without a price', (m) => String(m.traits.cost.unpriced.length), 'unpriced', 'They are not in the estimated cost, so the cost of every plan here is higher than its figure. The build plans name them.')}
                  {row('Remaining problems', (m) => (m.problems.critical + m.problems.warning ? `${m.problems.critical} critical, ${m.problems.warning} warnings` : 'none found'), 'problems')}
                  {row('Open for you or a professional', (m) => String(m.problems.open), 'open')}
                  <tr data-role="better">
                    <th scope="row">Gets better</th>
                    <td />
                    {result.plans.map((p) => (
                      <td key={p.name}>{p.better.length ? <ul>{p.better.map((x) => <li key={x}>{x}</li>)}</ul> : 'nothing measured'}</td>
                    ))}
                  </tr>
                  <tr data-role="worse">
                    <th scope="row">Gets worse</th>
                    <td />
                    {result.plans.map((p) => (
                      <td key={p.name}>{p.worse.length ? <ul>{p.worse.map((x) => <li key={x}>{x}</li>)}</ul> : 'nothing measured'}</td>
                    ))}
                  </tr>
                  <tr data-role="what">
                    <th scope="row">What it is</th>
                    <td />
                    {result.plans.map((p) => (
                      <td key={p.name}>{p.changes.slice(0, 6).map((x) => x.replace(/\.$/, '')).join('. ')}{p.changes.length > 6 && `, and ${p.changes.length - 6} more`}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" />
                    <td />
                    {result.plans.map((p, i) => (
                      <td key={p.name}>
                        <button className="btn small primary" data-try={i} disabled={stale || s.trialBase !== null || (full && !last.kept[p.name])} title="Shows it in place of your design until you apply or cancel it" onClick={() => tryIt(p)}>
                          Try it
                        </button>{' '}
                        <button className="btn small" data-keep={i} disabled={s.trialBase !== null || full || !!last.kept[p.name]} onClick={() => keep(p) && setSaid({ text: `“${p.name}” is kept with the alternatives in the Quantities tab. Your design is as it was.` })}>
                          {last.kept[p.name] ? 'Kept' : 'Keep as an alternative'}
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          {result.fewer && (
            <p className="note" id="optimize-fewer">
              {result.fewer}
            </p>
          )}
          {result.plans.length > 0 && <RankAgain plans={columns} />}
          {!!result.figures?.length && (
            <details id="optimize-figures">
              <summary>Every figure side by side</summary>
              {result.figures.map((x) => (
                <div key={x.heading} className="cost-scroll">
                  <h3>{x.heading}</h3>
                  {x.paragraphs?.map((t) => <p className="fine" key={t}>{t}</p>)}
                  <table className="tbl optimize-table">
                    <thead>
                      <tr>{x.table!.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
                    </thead>
                    <tbody>
                      {x.table!.rows.map((r, i) => (
                        <tr key={i}>{r.map((v, k) => (k ? <td key={k}>{String(v ?? '')}</td> : <th scope="row" key={k}>{String(v ?? '')}</th>))}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </details>
          )}
          {!result.fewer && !!result.goalsKept?.length && (
            <p className="note" id="optimize-goals-kept">
              No plan that was made is better than your design for: {result.goalsKept.map((g) => inText(GOALS[g].label)).join('; ')}.
            </p>
          )}
          {full && <p className="note">At most {ESTIMATE_LIMITS.maxAlternatives} alternatives are kept: remove one in the Quantities tab to keep another.</p>}
          {result.noNew && result.plans.length > 0 && <p className="fine">{result.noNew}</p>}
          {result.leftOut.length > 0 && (
            <details id="optimize-left-out">
              <summary>Looked at and left out ({result.leftOut.length})</summary>
              <ul className="fine">
                {result.leftOut.map((x) => (
                  <li key={x.name}>
                    <b>{x.name}</b>: {x.why}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="fine">{OPTIMIZE_NOTICE} Check that a new plan fits your lot.</p>
        </>
      )}
    </div>
  );
}
