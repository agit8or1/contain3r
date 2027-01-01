/** The budget, and where money can be saved: each proposal with what it gives up, several worked out together, tried before they are kept. */
import { useMemo, useRef, useState } from 'react';
import type { BudgetTerms, Design } from '@contain3r/model/v4';
import { budgetChoices, budgetState, planCost, type ValueIdea, type ValuePlan } from '@contain3r/reports';
import { setBudget, setCosting, takeSavings } from '@contain3r/editor-core';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';

const usd = (cents: number) => `$${(Math.round(cents / 1000) * 10).toLocaleString('en-US')}`;
const SURE = { quoted: 'from quotes', firm: 'firm', fair: 'fair', weak: 'weak: the prices differ widely' } as const;

export function SaveMoney() {
  const ed = useEditor();
  const s = useStore();
  const doc = s.doc;
  const c = useMemo(() => planCost(doc), [doc]);
  const state = useMemo(() => budgetState(doc, c), [doc, c]);
  const terms = doc.costing?.budget ?? {};
  const [found, setFound] = useState<{ of: Design; ideas: ValueIdea[] } | null>(null);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [plan, setPlan] = useState<ValuePlan | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const stop = useRef(false);
  if (!c.containers) return null;
  const old = found && found.of !== doc;
  const work = async (job: () => Promise<void>) => {
    stop.current = false;
    setSaid(null);
    setBusy('looking');
    try { await job(); } catch (e) { setSaid(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };
  const look = () => work(async () => {
    setPlan(null);
    setPicked([]);
    const ideas = await inBackground('value', doc, [], setBusy, () => stop.current);
    if (ideas) setFound({ of: doc, ideas });
  });
  const together = () => work(async () => {
    const p = await inBackground('valueTogether', doc, [picked], setBusy, () => stop.current);
    if (p) setPlan(p);
  });
  const set = (x: { [K in keyof BudgetTerms]?: BudgetTerms[K] | undefined }) => {
    const next = Object.fromEntries(Object.entries({ ...terms, ...x }).filter(([, v]) => v !== undefined)) as BudgetTerms;
    ed.run(setCosting({ budget: next }, 'Change the budget'));
  };
  const amount = (label: string, id: string, now: number | undefined, save: (v: number | undefined) => void, unit = '$') => (
    <label style={{ display: 'block', margin: '4px 0' }}>
      {label} {unit === '$' && '$'}
      <input id={id} className="input" type="number" min={0} step="any" style={{ width: 120 }} key={now ?? 'none'} defaultValue={now ?? ''} onBlur={(e) => { const t = e.target.value.trim(); const v = t === '' ? undefined : Number(t); if (v !== now && (v === undefined || (Number.isFinite(v) && v >= 0))) save(v); }} /> {unit !== '$' && unit}
    </label>
  );
  return (
    <section id="save-money">
      <h3>Your budget</h3>
      {amount('Budget', 'budget-wizard-total', doc.budget?.totalCents === undefined ? undefined : doc.budget.totalCents / 100, (v) => ed.run(setBudget({ ...doc.budget, totalCents: v ? Math.round(v * 100) : undefined } as Parameters<typeof setBudget>[0])))}
      {doc.budget?.totalCents !== undefined && (
        <>
          <label>It is for{' '}
            <select id="budget-wizard-scope" value={terms.scope ?? 'construction'} onChange={(e) => set({ scope: e.target.value as 'construction' | 'all-in' })}>
              <option value="construction">the building</option>
              <option value="all-in">everything, with land and financing</option>
            </select>
          </label>
          {amount('Held back for surprises', 'budget-wizard-reserve', terms.reservePct, (v) => set({ reservePct: v }), '%')}
          {amount('Money at hand', 'budget-wizard-cash', terms.cashCents === undefined ? undefined : terms.cashCents / 100, (v) => set({ cashCents: v === undefined ? undefined : Math.round(v * 100) }))}
          <label>Ready by <input className="input" type="date" key={terms.finishBy} defaultValue={terms.finishBy} aria-label="Wished for day to be ready" onBlur={(e) => { const v = e.target.value || undefined; if (v !== terms.finishBy) set({ finishBy: v }); }} /> <span className="fine">A note: how long the work takes is not worked out.</span></label>
        </>
      )}
      {state && (
        <div id="budget-state" data-state={state.state} className={`note ${state.state === 'short' ? 'warn' : ''}`}>
          <p>{state.text}</p>
          {state.state === 'short' && (<><p>What could be different:</p><ul>{budgetChoices(doc).map((x) => <li key={x}>{x}</li>)}<li>The proposals below: they keep every room.</li></ul></>)}
        </div>
      )}
      <h3>Where money can be saved</h3>
      <p className="fine">Each proposal is the whole home changed, checked and priced again. None takes a room, a bed or a bathroom away or brings a new problem. Other layouts are under Optimize Design.</p>
      {busy ? (
        <p role="status">{busy}… <button className="btn small" onClick={() => (stop.current = true)}>Stop</button></p>
      ) : (
        <button className="btn" id="btn-save-money" disabled={s.trialBase !== null} onClick={() => void look()}>{found ? 'Look again' : 'Look for savings'}</button>
      )}
      {s.trialBase !== null && <p className="fine">You are trying a change: keep it or cancel it first.</p>}
      {said && <p role="alert">{said}</p>}
      {found && !busy && (
        <>
          {old && <p>The design has changed since: look again.</p>}
          {!found.ideas.length && <p>Nothing was found that saves money without giving up a room or bringing a problem.</p>}
          {found.ideas.map((x) => (
            <fieldset key={x.id} data-idea={x.id} disabled={!!old} style={{ margin: '8px 0' }}>
              <legend>
                <label><input type="checkbox" checked={picked.includes(x.id)} onChange={(e) => { setPlan(null); setPicked(e.target.checked ? [...picked, x.id] : picked.filter((i) => i !== x.id)); }} /> <b>{x.title}</b>: about {usd(x.savedCents)} less</label>
              </legend>
              <p className="fine">{x.changes.join('; ')}. The home then costs {usd(x.thenCents)} in place of {usd(x.nowCents)}. How sure: {SURE[x.sure]}.{x.floorSf ? ` Finished floor: ${x.floorSf > 0 ? '+' : ''}${x.floorSf} sq ft.` : ''}</p>
              <p className="fine">Gives up: {x.gives}. Energy: {x.energy}. Upkeep: {x.upkeep}. Engineer: {x.engineer}. To ask: {x.approval}.{x.opens.length > 0 && <b> Before the cost of what then has no price: {x.opens.join(', ')}.</b>}</p>
            </fieldset>
          ))}
          {picked.length > 0 && !old && <button className="btn" id="btn-save-together" onClick={() => void together()}>Work out {picked.length === 1 ? 'this one' : `these ${picked.length} together`}</button>}
          {plan && !old && (
            <div id="save-plan" role="status">
              <p><b>{usd(plan.nowCents - plan.thenCents)} less</b>: {usd(plan.thenCents)} in place of {usd(plan.nowCents)}.{plan.done.length > 1 && plan.aloneCents !== plan.nowCents - plan.thenCents ? ` Each alone would add up to ${usd(plan.aloneCents)}: they work on the same things.` : ''}</p>
              {plan.left.length > 0 && <ul>{plan.left.map((x) => <li key={x.id}>{found.ideas.find((i) => i.id === x.id)?.title}: {x.why}</li>)}</ul>}
              <button
                className="btn" id="btn-save-try" disabled={!plan.done.length}
                onClick={() => {
                  if (!ed.store.startTrial()) return;
                  const r = ed.run(takeSavings(plan.next, `Save ${usd(plan.nowCents - plan.thenCents)}`));
                  if (r.ok) ed.setUi({ modal: null });
                  else setSaid(r.error ?? 'That did not work.');
                }}
              >
                Try it on the design
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
