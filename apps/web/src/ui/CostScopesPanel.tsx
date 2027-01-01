/** Every part of the project with its state, the totals apart, and what each stage costs. Here the owner enters quotes and says what is not needed. */
import { useMemo, useState } from 'react';
import { COST_SCOPES, FIXED_SCOPES, SCOPE_SAYS, type CostScope, type ScopeSay } from '@contain3r/model/v4';
import { SCOPE_STATES, costPer, costStages, costTotals, openScopes, planCost, roomCosts, scopeLines, scopeTrust } from '@contain3r/reports';
import { setCosting } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

const usd = (cents: number | null) => (cents === null ? 'not known' : `$${(Math.round(cents / 1000) * 10).toLocaleString('en-US')}`);

export function CostScopesPanel() {
  const ed = useEditor();
  const doc = useStore().doc;
  const c = useMemo(() => planCost(doc), [doc]);
  const lines = useMemo(() => scopeLines(c), [c]);
  const byRoom = useMemo(() => roomCosts(doc, c), [doc, c]);
  const [only, setOnly] = useState(false);
  const [edit, setEdit] = useState<CostScope | null>(null);
  if (!c.containers) return null;
  const t = costTotals(c);
  const stages = costStages(c);
  const trust = new Map(scopeTrust(c).map((x) => [x.id, x.word]));
  const open = new Set(openScopes(lines).map((x) => x.id));
  const shown = lines.filter((x) => (only ? open.has(x.id) : x.id !== 'other' || x.state !== 'none'));
  const totals: [string, number | null][] = [
    ['Quotes you have', t.quotesCents], ['At your own rates', t.ownCents], ['Counted from the drawing', t.countedCents], ['Provisional', t.provisionalCents],
    ['Material for your own work', t.ownerSuppliedCents], ['Above the typical price', t.upgradesCents], ['Overhead', t.overheadCents], ['Profit', t.profitCents], ['Sales tax', t.taxCents], ['Reserve', t.reserveCents],
  ];
  return (
    <section id="cost-scopes">
      <h3>The whole project</h3>
      <table className="qty" id="cost-totals">
        <tbody>
          {totals.filter(([, n]) => n !== 0).map(([label, n]) => (
            <tr key={label}><th scope="row">{label}</th><td className="n">{usd(n)}</td></tr>
          ))}
          <tr data-total="construction"><th scope="row">Construction{t.complete ? '' : ', incomplete'}</th><td className="n"><b>{usd(t.constructionCents)}</b></td></tr>
          <tr><th scope="row">Land</th><td className="n">{usd(t.landCents)}</td></tr>
          <tr><th scope="row">Financing</th><td className="n">{usd(t.financingCents)}</td></tr>
          <tr data-total="all-in"><th scope="row">All in{t.complete && t.landCents !== null && t.financingCents !== null ? '' : ', of what has a price'}</th><td className="n"><b>{usd(t.allInCents)}</b></td></tr>
        </tbody>
      </table>
      {!t.complete && <p id="cost-open">{t.open} {t.open === 1 ? 'part has' : 'parts have'} no price, or none for all of it. The finished home costs more than this.</p>}
      <details>
        <summary>For each square foot, bedroom and container</summary>
        <ul>{costPer(c).map((x) => <li key={x.label}>{usd(x.cents)} for each {x.unit ? 'square foot of ' : ''}{x.label} ({Math.round(x.of).toLocaleString('en-US')}{x.unit ? ` ${x.unit}` : ''})</li>)}</ul>
      </details>
      <details id="cost-rooms">
        <summary>Cost by room</summary>
        <table className="qty">
          <thead><tr><th>Room</th><th>In the room</th><th>Finishes and wiring, by floor</th><th>Together</th></tr></thead>
          <tbody>
            {byRoom.rooms.map((r) => <tr key={r.key}><th scope="row">{r.name}</th><td className="n">{usd(r.ownCents)}</td><td className="n">{usd(r.sharedCents)}</td><td className="n">{usd(r.cents)}</td></tr>)}
            <tr><th scope="row">The whole home, in no room</th><td /><td /><td className="n">{usd(byRoom.restCents)}</td></tr>
          </tbody>
        </table>
        <p className="fine">A smaller room saves only a part of its figure. Shell, steel, foundation, machines and papers belong to the whole home.</p>
      </details>
      <details id="cost-stages">
        <summary>Cost to reach each stage</summary>
        <table className="qty">
          <thead><tr><th>Stage</th><th>For it</th><th>Up to here</th><th>Without a price</th></tr></thead>
          <tbody>{stages.stages.map((s) => <tr key={s.stage}><th scope="row">{s.label}</th><td className="n">{usd(s.cents)}</td><td className="n">{usd(s.upToCents)}</td><td className="fine">{s.open.join(', ')}</td></tr>)}</tbody>
        </table>
        <p className="fine">Paid over the whole job, in no stage: {stages.whole.cents ? usd(stages.whole.cents) : 'nothing with a price'}{stages.whole.open.length ? `. Without a price: ${stages.whole.open.join(', ')}` : ''}.</p>
      </details>
      <h3>Every part</h3>
      <label><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Only what is open ({open.size})</label>
      <p className="fine">A quote or allowance takes the place of everything the estimate has for that part, and stays the same when the design changes.</p>
      <table className="qty" id="cost-parts">
        <thead><tr><th>Part</th><th>State</th><th>Amount</th><th /></tr></thead>
        <tbody>
          {shown.map((x) => (
            <tr key={x.id} data-scope={x.id} data-state={x.state}>
              <th scope="row">{x.label}</th>
              <td>
                {SCOPE_STATES[x.state]}{trust.has(x.id) ? `, ${trust.get(x.id)}` : ''}
                <div className="fine">{x.why}{x.cents !== null && x.gaps.length ? `. Without a price: ${x.gaps.join(', ')}` : ''}</div>
                {edit === x.id && <Say id={x.id} done={() => setEdit(null)} />}
              </td>
              <td className="n">{x.cents === null ? '—' : usd(x.cents)}</td>
              <td>
                {!FIXED_SCOPES.has(x.id) && edit !== x.id && (
                  <button className="btn small" aria-label={`Change ${x.label}`} onClick={() => setEdit(x.id)}>Change</button>
                )}
                {x.said && edit !== x.id && (
                  <button
                    className="btn small" aria-label={`Count ${x.label} again`}
                    onClick={() => { const { [x.id]: _gone, ...rest } = doc.costing?.scopes ?? {}; void _gone; ed.run(setCosting({ scopes: rest }, `Count again: ${x.label}`)); }}
                  >
                    Count again
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Say({ id, done }: { id: CostScope; done: () => void }) {
  const ed = useEditor();
  const scopes = useStore().doc.costing?.scopes ?? {};
  const was = scopes[id];
  const [say, setSay] = useState<ScopeSay>(was?.say ?? 'quote');
  const [sum, setSum] = useState(was?.cents === undefined ? '' : String(was.cents / 100));
  const [note, setNote] = useState(was?.note ?? '');
  const money = say === 'quote' || say === 'sum';
  const cents = Math.round(Number(sum) * 100);
  const ok = !money || (sum.trim() !== '' && Number.isFinite(cents) && cents > 0);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        const r = ed.run(setCosting({ scopes: { ...scopes, [id]: { say, ...(money ? { cents } : {}), ...(note.trim() ? { note: note.trim() } : {}) } } }, `${COST_SCOPES[id]}: ${SCOPE_SAYS[say].toLowerCase()}`));
        if (r.ok) done();
      }}
    >
      <select aria-label={`What about ${COST_SCOPES[id]}`} value={say} onChange={(e) => setSay(e.target.value as ScopeSay)}>
        {Object.entries(SCOPE_SAYS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>{' '}
      {money && <>$ <input className="input" type="number" min={0.01} step="any" style={{ width: 110 }} aria-label="Amount in dollars for the whole project" value={sum} onChange={(e) => setSum(e.target.value)} />{' '}</>}
      <input className="input" maxLength={200} placeholder={money ? 'From, and when' : 'Why'} aria-label={money ? 'Who it is from, and when' : 'Why'} value={note} onChange={(e) => setNote(e.target.value)} />{' '}
      <button className="btn small" type="submit" disabled={!ok}>Save</button> <button className="btn small" type="button" onClick={done}>Cancel</button>
    </form>
  );
}
