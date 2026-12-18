/**
 * Contractor pricing (owner request 2026-12-18): trade contractors' quotes or the owner's own
 * estimates beside the materials, each included in the project total or left out. Every edit is
 * one undo step. Nothing is priced for the owner: no default rates, and a line without an amount
 * is "not priced", never $0. See packages/model/src/v4/contractors.ts.
 */
import { useState } from 'react';
import {
  CONTRACTOR_BASIS_LABELS,
  CONTRACTOR_TRADES,
  CONTRACTOR_TRADE_IDS,
  contractorSummary,
  type ContractorPrice,
  type ContractorTrade,
} from '@contain3r/model/v4';
import { removeContractorPrice, setContractorPrice } from '@contain3r/editor-core';
import { money } from '../export';
import { useMatching } from '../matchingStore';
import { useEditor, useStore, useUi } from './hooks';

/** "18,500" or "18500.50" → cents; empty → undefined; anything else → false */
export function parseDollars(v: string): number | undefined | false {
  const t = v.replace(/[$,\s]/g, '');
  if (!t) return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return false;
  return Math.round(Number(t) * 100);
}

export function ContractorsSection() {
  const ed = useEditor();
  const s = useStore();
  const { derived } = useUi();
  const match = useMatching();
  const [trade, setTrade] = useState<ContractorTrade>('electrical');
  const [err, setErr] = useState<string | null>(null);
  const lines = s.doc.contractors ?? {};
  const tradeOf = new Map(derived.takeoff2.items.map((i) => [i.itemKey, i.trade]));
  const approved = (match?.results ?? [])
    .filter((r) => r.status === 'approved' && r.approved)
    .map((r) => ({ itemKey: String(r.itemKey), trade: tradeOf.get(String(r.itemKey)) ?? '', extendedCents: (r.approved.extendedCents as number | null) ?? null }));
  const sum = contractorSummary(lines, new Date(), approved);
  const statusOf = new Map(sum.lines.map((l) => [l.id, l]));
  const materialsCents = (match?.summary?.approvedTotalCents as number | null | undefined) ?? null;

  const save = (p: ContractorPrice, change: Partial<ContractorPrice>) => {
    const next = { ...p, ...change };
    for (const k of Object.keys(change) as (keyof ContractorPrice)[]) if (change[k] === undefined) delete next[k];
    const r = ed.run(setContractorPrice(next));
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const add = () => {
    const r = ed.run(setContractorPrice({ trade, basis: 'quote', includesMaterials: false, include: true }));
    setErr(r.ok ? null : `Not added: ${r.error}`);
  };
  const ordered = sum.lines.map((l) => lines[l.id]!).filter(Boolean);

  return (
    <div className="section" id="contractors">
      <h2>Contractors</h2>
      <p className="fine">
        Add the trades you will hire (electrical, plumbing, HVAC and others) with the contractor’s quote or your own estimate, and choose
        which lines count in the project total. No rates are filled in for you: a line without an amount is <i>not priced</i>, never $0.
      </p>
      <div className="row">
        <label>
          Trade{' '}
          <select id="contractor-trade" value={trade} onChange={(e) => setTrade(e.target.value as ContractorTrade)}>
            {CONTRACTOR_TRADE_IDS.map((t) => (
              <option key={t} value={t}>
                {CONTRACTOR_TRADES[t].label}
              </option>
            ))}
          </select>
        </label>{' '}
        <button className="btn small" id="btn-contractor-add" onClick={add}>
          Add contractor
        </button>
      </div>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      {ordered.length > 0 && (
        <>
          <table className="tbl" id="contractors-table">
            <thead>
              <tr>
                <th>In total</th>
                <th>Trade and contractor</th>
                <th>Price</th>
                <th>Basis</th>
                <th>Dates</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ordered.map((p) => {
                const st = statusOf.get(p.id)!;
                return (
                  <tr key={p.id} data-contractor={p.id} data-trade={p.trade}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label="Count in the project total"
                        data-role="include"
                        checked={p.include}
                        onChange={(e) => save(p, { include: e.target.checked })}
                      />
                    </td>
                    <td>
                      <select aria-label="Trade" data-role="trade" value={p.trade} onChange={(e) => save(p, { trade: e.target.value as ContractorTrade })}>
                        {CONTRACTOR_TRADE_IDS.map((t) => (
                          <option key={t} value={t}>
                            {CONTRACTOR_TRADES[t].label}
                          </option>
                        ))}
                      </select>
                      <input
                        key={`c-${p.contractor ?? ''}`}
                        aria-label="Contractor"
                        data-role="contractor"
                        placeholder="Contractor"
                        defaultValue={p.contractor ?? ''}
                        maxLength={200}
                        onBlur={(e) => e.target.value.trim() !== (p.contractor ?? '') && save(p, { contractor: e.target.value.trim() || undefined })}
                      />
                      <input
                        key={`s-${p.scope ?? ''}`}
                        aria-label="Scope"
                        data-role="scope"
                        placeholder="What the price covers"
                        defaultValue={p.scope ?? ''}
                        maxLength={500}
                        onBlur={(e) => e.target.value.trim() !== (p.scope ?? '') && save(p, { scope: e.target.value.trim() || undefined })}
                      />
                    </td>
                    <td>
                      <input
                        key={`a-${p.amountCents ?? ''}`}
                        aria-label="Price in dollars"
                        data-role="amount"
                        inputMode="decimal"
                        placeholder="not priced"
                        defaultValue={p.amountCents === undefined ? '' : (p.amountCents / 100).toFixed(2)}
                        onBlur={(e) => {
                          const c = parseDollars(e.target.value);
                          if (c === false) return setErr('Enter the price in dollars, for example 18500 or 18,500.00.');
                          if (c !== p.amountCents) save(p, { amountCents: c });
                        }}
                      />
                      <label className="check fine">
                        <input
                          type="checkbox"
                          data-role="materials"
                          checked={p.includesMaterials}
                          onChange={(e) => save(p, { includesMaterials: e.target.checked })}
                        />{' '}
                        includes materials
                      </label>
                      {st.overlapItems.length > 0 && (
                        <div className="fine warn" data-role="overlap">
                          Counted twice? {st.overlapItems.length} approved product{st.overlapItems.length === 1 ? '' : 's'} of this trade (
                          {money(st.overlapCents)}) are also in Products and prices: remove them there, or untick “includes materials”.
                        </div>
                      )}
                    </td>
                    <td>
                      <select aria-label="Basis" data-role="basis" value={p.basis} onChange={(e) => save(p, { basis: e.target.value as ContractorPrice['basis'] })}>
                        {(['quote', 'estimate'] as const).map((b) => (
                          <option key={b} value={b}>
                            {CONTRACTOR_BASIS_LABELS[b]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="date"
                        aria-label="Date of the quote or estimate"
                        data-role="date"
                        value={p.date ?? ''}
                        onChange={(e) => save(p, { date: e.target.value || undefined })}
                      />
                      {p.basis === 'quote' && (
                        <input
                          type="date"
                          aria-label="Quote expires"
                          data-role="expires"
                          value={p.expires ?? ''}
                          onChange={(e) => save(p, { expires: e.target.value || undefined })}
                        />
                      )}
                      {st.expired && (
                        <span className="chip partial" data-role="expired">
                          expired
                        </span>
                      )}
                    </td>
                    <td>
                      <button className="btn small" aria-label="Remove contractor" data-role="remove" onClick={() => ed.run(removeContractorPrice(p.id))}>
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="note" id="contractors-total">
            <b>Contractors in the total: {money(sum.includedCents)}</b> (quotes {money(sum.quotedCents)}, your estimates{' '}
            {money(sum.estimatedCents)})
            {sum.includedUnpriced > 0 && <>; {sum.includedUnpriced} not priced, so the total is incomplete</>}
            {sum.expired > 0 && <>; {sum.expired} expired quote{sum.expired === 1 ? '' : 's'}</>}
            {sum.excluded > 0 && <>; {sum.excluded} left out</>}.
            {materialsCents !== null && (
              <div id="project-total">
                Approved products {money(materialsCents)} + contractors {money(sum.includedCents)} ={' '}
                <b>{money(materialsCents + sum.includedCents)}</b>
                {sum.doubleCounted > 0 ? ' (check the lines marked “counted twice?”)' : ''}. An estimate unless every line is a quote.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
