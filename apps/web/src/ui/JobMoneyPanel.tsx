/** Quotes side by side, and orders, bills and payments against the estimate (cost directive, sections 65 and 66). Nothing here is sent to anyone. */
import { useMemo, useState } from 'react';
import { BID_PARTS, BID_PART_IDS, COST_SCOPES, COST_SCOPE_IDS, FIXED_SCOPES, JOB_LIMITS, MONEY_KINDS, type Bid, type BidPart, type CostScope, type Costing, type MoneyEntry, type MoneyKind } from '@contain3r/model/v4';
import { choosingBid, compareBids, jobMoney, keepEstimate, paidPrices, planCost } from '@contain3r/reports';
import { setCosting } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

const usd = (c: number | null) => (c === null ? 'not known' : `${c < 0 ? '−' : ''}$${(Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const PARTS = COST_SCOPE_IDS.filter((s) => !FIXED_SCOPES.has(s));
const fresh = (k: string) => `${k}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
const day = () => new Date().toISOString().slice(0, 10);
const cent = (x: string) => (x.trim() === '' ? NaN : Math.round(Number(x) * 100));
const text = (f: FormData, k: string) => { const v = String(f.get(k) ?? '').trim(); return v ? { [k]: v } : {}; };

export function JobMoneyPanel() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [form, setForm] = useState<'bid' | 'money' | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const c = useMemo(() => planCost(doc), [doc]);
  const m = useMemo(() => jobMoney(doc, c), [doc, c]);
  const groups = useMemo(() => compareBids(doc, day()), [doc]);
  if (!c.containers) return null;
  const costing = doc.costing ?? {};
  const [bids, ledger, kept] = [costing.bids ?? [], costing.ledger ?? [], costing.kept ?? []];
  const save = (x: { [K in keyof Costing]?: Costing[K] | undefined }, label: string) => {
    const r = ed.run(setCosting(x, label));
    setBad(r.ok ? null : (r.error ?? 'That could not be kept.'));
    return r.ok;
  };
  const known = new Set((costing.prices ?? []).map((p) => JSON.stringify(p)));
  const mine = paidPrices(doc, c).filter((p) => !known.has(JSON.stringify(p)));
  const shown = m.lines.filter((x) => x.committedCents || x.done || x.originalCents !== null);
  return (
    <section id="job-money">
      <h3>Quotes</h3>
      <p className="fine">A chosen quote takes the place of the estimate for its parts. What a quote does not say is asked, not assumed. Nothing here is sent to anyone; a list for contractors to fill in is under Reports, Quote request.</p>
      {groups.map((g) => (
        <table className="qty" key={g.scopes.join()} data-bids={g.scopes.join(' ')}>
          <caption>{g.scopes.map((s) => COST_SCOPES[s]).join(', ')}</caption>
          <thead><tr><th>From</th><th>Quote</th><th>With what it leaves out</th><th>To ask</th><th /></tr></thead>
          <tbody>
            {g.lines.map((x) => (
              <tr key={x.bid.id} data-bid={x.bid.from}>
                <th scope="row">{x.bid.from}{x.bid.chosen ? ' (chosen)' : ''}<div className="fine">{[x.bid.date, x.bid.validTo && `valid until ${x.bid.validTo}`, x.bid.leadDays !== undefined && `${x.bid.leadDays} days until delivery`, x.bid.terms, x.bid.paper].filter(Boolean).join(', ')}</div>{x.expired && <b>No longer valid</b>}</th>
                <td className="n">{usd(x.bid.cents)}</td>
                <td>{usd(x.sameCents)}{x.missing.length > 0 && <div className="fine">Not in it: {x.missing.map((y) => `${y.label}${y.cents === null ? ', no price' : `, about ${usd(y.cents)}`}`).join('; ')}</div>}{x.lowButLess && <b>The lowest, but it has less in it.</b>}</td>
                <td className="fine">{x.ask.join('; ')}</td>
                <td>
                  <button className="btn small" aria-label={`${x.bid.chosen ? 'Do not use' : 'Choose'} the quote of ${x.bid.from}`} onClick={() => { if (x.bid.chosen) save({ bids: bids.map((b) => { const { chosen: _c, ...rest } = b; void _c; return b.id === x.bid.id ? rest : b; }) }, 'Do not use a quote'); else { const r = choosingBid(costing, x.bid.id); if (r) save(r, `Choose the quote of ${x.bid.from}`); } }}>{x.bid.chosen ? 'Do not use' : 'Choose'}</button>{' '}
                  <button className="btn small" aria-label={`Remove the quote of ${x.bid.from}`} onClick={() => save({ bids: bids.filter((b) => b.id !== x.bid.id) }, 'Remove a quote')}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {form === 'bid' ? <BidForm done={() => setForm(null)} add={(b) => save({ bids: [...bids, b] }, `Quote of ${b.from}`)} /> : <button className="btn" id="btn-add-bid" disabled={bids.length >= JOB_LIMITS.bids} onClick={() => setForm('bid')}>Add a quote</button>}
      <h3>Orders and payments</h3>
      <p>
        <button className="btn" id="btn-keep-estimate" disabled={kept.length >= JOB_LIMITS.kept} onClick={() => save({ kept: [...kept, keepEstimate(c, fresh('kept'), kept.length ? `Estimate ${kept.length + 1}` : 'Original estimate', new Date())] }, 'Keep the estimate of today')}>Keep the estimate of today</button>
        {' '}{form !== 'money' && <button className="btn" id="btn-add-money" disabled={ledger.length >= JOB_LIMITS.entries} onClick={() => setForm('money')}>Add an order or payment</button>}
      </p>
      {kept.length > 0 && <ul id="kept-estimates">{kept.map((k) => <li key={k.id}>{k.label}, {k.at.slice(0, 10)}: {usd(k.cents)}{k.open.length ? `, ${k.open.length} parts without a full price` : ''}</li>)}</ul>}
      {form === 'money' && <MoneyForm lines={c.rows.filter((r) => ['ea', 'sf', 'lf'].includes(r.unit)).map((r) => ({ key: r.key, label: r.label }))} done={() => setForm(null)} add={(e) => save({ ledger: [...ledger, e] }, MONEY_KINDS[e.kind])} />}
      {bad && <p className="note warn" role="alert">{bad}</p>}
      {(ledger.length > 0 || kept.length > 0) && (
        <>
          <table className="qty" id="job-totals">
            <tbody>
              {([['First estimate kept', m.originalCents], ['Estimate of today', m.nowCents], ['Ordered or billed', m.committedCents], ['Paid', m.paidCents], ['Still to pay, as far as known', m.toPayCents], ['Will have cost, of what has a figure', m.forecastCents], ['Budget not yet ordered', m.budgetLeftCents], ['Budget left at the end', m.budgetEndCents]] as [string, number | null][]).filter(([, n]) => n !== null).map(([k, n]) => <tr key={k}><th scope="row">{k}</th><td className="n">{usd(n)}</td></tr>)}
            </tbody>
          </table>
          {m.open.length > 0 && <p id="job-open">{m.open.length} {m.open.length === 1 ? 'part has' : 'parts have'} no full price: the home will cost more than this, and a budget that is left is not free yet.</p>}
          <table className="qty" id="job-lines">
            <thead><tr><th>Part</th><th>First</th><th>Today</th><th>Ordered</th><th>Paid</th><th>Will have cost</th><th>Finished</th></tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id} data-part={x.id}>
                  <th scope="row">{x.label}{x.hours ? <div className="fine">{x.hours} hours</div> : null}</th>
                  <td className="n">{usd(x.originalCents)}</td><td className="n">{x.within && x.nowCents === null ? <span className="fine">{x.within}</span> : usd(x.nowCents)}</td><td className="n">{usd(x.committedCents)}</td><td className="n">{usd(x.paidCents)}</td><td className="n">{x.within && x.forecastCents === null ? '—' : usd(x.forecastCents)}</td>
                  <td><label><input type="checkbox" checked={!!x.done} aria-label={`${x.label} is finished and billed`} onChange={(e) => { const { [x.id]: _was, ...rest } = costing.done ?? {}; void _was; save({ done: e.target.checked ? { ...rest, [x.id]: day() } : rest }, `${x.label}: ${e.target.checked ? 'finished' : 'not finished'}`); }} /> {x.done}</label></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {ledger.length > 0 && (
        <details>
          <summary>All entries ({ledger.length})</summary>
          <table className="qty"><tbody>{ledger.toSorted((a, b) => b.date.localeCompare(a.date)).map((e) => <tr key={e.id}><td>{e.date}</td><td>{MONEY_KINDS[e.kind]}: {COST_SCOPES[e.scope]}<div className="fine">{[e.from, e.note].filter(Boolean).join(', ')}</div></td><td className="n">{usd(e.cents)}</td><td><button className="btn small" aria-label={`Remove ${MONEY_KINDS[e.kind]} of ${e.date}`} onClick={() => save({ ledger: ledger.filter((y) => y.id !== e.id) }, 'Remove an entry')}>Remove</button></td></tr>)}</tbody></table>
        </details>
      )}
      {mine.length > 0 && <p id="paid-prices">{mine.length === 1 ? 'One bill says' : `${mine.length} bills say`} what a unit cost. <button className="btn small" onClick={() => save({ prices: [...(costing.prices ?? []), ...mine] }, 'Use the prices paid')}>Add to the prices you collected</button> They stay in this design.</p>}
    </section>
  );
}

function BidForm({ add, done }: { add: (b: Bid) => boolean; done: () => void }) {
  const [parts, setParts] = useState<CostScope[]>([]);
  return (
    <form
      id="bid-form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const cents = cent(String(f.get('sum')));
        if (!parts.length || !(cents > 0)) return;
        const lead = String(f.get('lead') ?? '').trim();
        const has = Object.fromEntries(BID_PART_IDS.flatMap((p): [BidPart, 'in' | 'out'][] => { const v = f.get(p); return v === 'in' || v === 'out' ? [[p, v]] : []; }));
        if (add({ id: fresh('bid'), from: String(f.get('from')).trim(), scopes: parts, cents, has, ...text(f, 'date'), ...text(f, 'validTo'), ...text(f, 'without'), ...text(f, 'product'), ...text(f, 'warranty'), ...text(f, 'terms'), ...text(f, 'paper'), ...text(f, 'note'), ...(lead ? { leadDays: Math.round(Number(lead)) } : {}) })) done();
      }}
    >
      <p><label>From <input className="input" name="from" required maxLength={120} /></label> <label>Sum $ <input className="input" name="sum" type="number" min={0.01} step="any" required style={{ width: 110 }} /></label></p>
      <p>
        <label>For <select aria-label="Add a part of the project the quote is for" value="" onChange={(e) => { const v = e.target.value as CostScope; if (v) setParts([...parts, v]); }}><option value="">Add a part…</option>{PARTS.filter((s) => !parts.includes(s)).map((s) => <option key={s} value={s}>{COST_SCOPES[s]}</option>)}</select></label>{' '}
        {parts.map((s) => <button key={s} type="button" className="btn small" aria-label={`Not for ${COST_SCOPES[s]}`} onClick={() => setParts(parts.filter((x) => x !== s))}>{COST_SCOPES[s]} ×</button>)}
      </p>
      <p>{BID_PART_IDS.map((p) => <label key={p} style={{ marginRight: 10 }}>{BID_PARTS[p]} <select name={p} defaultValue=""><option value="">not stated</option><option value="in">in it</option><option value="out">not in it</option></select></label>)}</p>
      <p><label>Dated <input className="input" name="date" type="date" /></label> <label>Valid until <input className="input" name="validTo" type="date" /></label> <label>Days until delivery <input className="input" name="lead" type="number" min={0} max={3650} style={{ width: 70 }} /></label></p>
      <p>{([['without', 'Leaves out', 500], ['product', 'Product or specification', 200], ['warranty', 'Warranty', 200], ['terms', 'Payment terms', 200], ['paper', 'Where the paper is', 200], ['note', 'Note', 500]] as const).map(([k, l, n]) => <label key={k} style={{ display: 'block' }}>{l} <input className="input" name={k} maxLength={n} /></label>)}</p>
      <button className="btn" type="submit" disabled={!parts.length}>Save the quote</button> <button className="btn" type="button" onClick={done}>Cancel</button>
    </form>
  );
}

function MoneyForm({ lines, add, done }: { lines: { key: string; label: string }[]; add: (e: MoneyEntry) => boolean; done: () => void }) {
  const [kind, setKind] = useState<MoneyKind>('order');
  const unit = kind === 'invoice' || kind === 'receipt';
  return (
    <form
      id="money-form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const cents = cent(String(f.get('sum')));
        if (!Number.isFinite(cents) || cents === 0) return;
        const [hours, key, q] = [Number(f.get('hours') || 0), String(f.get('line') ?? ''), Number(f.get('quantity') || 0)];
        if (add({ id: fresh('pay'), kind, scope: f.get('scope') as CostScope, cents, date: String(f.get('date')), ...text(f, 'from'), ...text(f, 'note'), ...(hours > 0 ? { hours } : {}), ...(key && q > 0 ? { line: { key, quantity: q, includes: f.get('with') === 'material' ? 'material' : 'installed' } } : {}) })) done();
      }}
    >
      <p>
        <label>What <select value={kind} onChange={(e) => setKind(e.target.value as MoneyKind)}>{Object.entries(MONEY_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>{' '}
        <label>For <select name="scope" required defaultValue=""><option value="" disabled>Choose a part…</option>{PARTS.map((s) => <option key={s} value={s}>{COST_SCOPES[s]}</option>)}</select></label>
      </p>
      <p><label>Sum $ <input className="input" name="sum" type="number" step="any" required {...(kind === 'change' ? {} : { min: 0.01 })} style={{ width: 110 }} /></label> <label>Date <input className="input" name="date" type="date" required defaultValue={day()} /></label>{kind === 'change' && <span className="fine"> Less than zero when work is taken away.</span>}</p>
      <p><label>From or to <input className="input" name="from" maxLength={120} /></label> <label>Hours of work <input className="input" name="hours" type="number" min={0} step="any" style={{ width: 80 }} /></label> <label>Note <input className="input" name="note" maxLength={500} /></label></p>
      {unit && <p><label>To work out a unit price: <select name="line" defaultValue=""><option value="">no</option>{lines.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select></label> <label>How much <input className="input" name="quantity" type="number" min={0} step="any" style={{ width: 80 }} /></label> <select name="with" aria-label="What the bill is for"><option value="installed">with the work</option><option value="material">material only</option></select></p>}
      <button className="btn" type="submit">Save</button> <button className="btn" type="button" onClick={done}>Cancel</button>
    </form>
  );
}
