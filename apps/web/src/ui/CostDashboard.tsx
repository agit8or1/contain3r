/**
 * Construction estimate dashboard (construction estimating directive §14): the whole estimate by
 * category, price certainty, container, room, opening, phase and trade; what is missing; budget;
 * saved revisions. Figures come from packages/engine/src/estimate.ts. An item without a price is
 * listed as such, never counted as $0.
 */
import { useState } from 'react';
import { COST_CATEGORIES, COST_CATEGORY_IDS, COST_PHASES, PRICE_CLASSES, PRICE_CLASS_LABELS, newId, type CostCategory, type CostPhase, type EstimateRevision } from '@contain3r/model/v4';
import { estimateRevision, type CostLine } from '@contain3r/engine';
import { removeEstimateRevision, saveEstimateRevision, setBudget } from '@contain3r/editor-core';
import { useEstimate, useLastChange } from '../estimates';
import { parseDollars } from './Contractors';
import { Bar, BarTable, ChangeDetails, Completeness, pct, qty, sf, signed, usd } from './CostParts';
import { useEditor, useUi } from './hooks';

const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export function CostDashboardSection() {
  const ed = useEditor();
  const { derived } = useUi();
  const { est, prices, doc } = useEstimate();
  const last = useLastChange(est, doc.id);
  const [open, setOpen] = useState<CostCategory | null>(null);
  const [by, setBy] = useState<'byContainer' | 'byRoom' | 'byOpening' | 'byPhase' | 'byTrade'>('byContainer');
  const t = est.totals;
  const total = t.totalCents;
  const cats = est.categories.filter((c) => c.totalCents !== 0 || c.unpriced > 0);
  const max = Math.max(0, ...cats.map((c) => c.totalCents));
  const budget = doc.budget;
  const over = budget?.totalCents !== undefined ? total - budget.totalCents : null;
  const columns: [string, string, number][] = [
    ['material', 'Materials', t.materialCents],
    ['labour', 'Labour', t.labourCents],
    ['equipment', 'Equipment', t.equipmentCents],
    ['contract', 'Contractors', t.contractCents],
    ['other', 'Fees, tax and other', t.otherCents],
  ];
  return (
    <div className="section" id="cost-dashboard">
      <h2>Construction estimate</h2>
      <div className="cost-total">
        <b data-role="total">{est.priced === 0 && est.toPrice > 0 ? 'Not priced yet' : usd(total)}</b> <Completeness e={est} />
      </div>
      <p className="fine">
        An estimate from this design, the prices you approved or entered, and nothing else. Items without a price are not in the total.
      </p>
      <dl className="cost-facts">
        <dt>Known prices (verified, quoted, catalog)</dt>
        <dd data-role="known">{usd(est.knownCents)}</dd>
        <dt>Your estimates and allowances</dt>
        <dd data-role="allowances">{usd(est.allowanceCents)}</dd>
        <dt>Without a price</dt>
        <dd data-role="unpriced">{est.unpriced.length ? `${est.unpriced.length} items` : 'none'}</dd>
        <dt>Per finished living square foot ({sf(est.livingSf)})</dt>
        <dd data-role="per-sf">{est.perLivingSfCents === null ? '—' : `${usd(est.perLivingSfCents)}${est.complete ? '' : ' so far'}`}</dd>
        {over !== null && (
          <>
            <dt>Budget {usd(budget!.totalCents!)}</dt>
            <dd data-role="budget" className={over > 0 ? 'warn' : ''}>
              {over > 0 ? `${usd(over)} over` : `${usd(-over)} left`}
              {!est.complete && ' so far'}
            </dd>
          </>
        )}
      </dl>
      {last && (
        <details className="note" id="last-change">
          <summary>
            Last change: <b data-role="delta">{signed(last.deltaCents)}</b>
            {pct(last.percent)}
          </summary>
          <ChangeDetails c={last} />
        </details>
      )}

      <h3>Cost by category</h3>
      {!cats.length && <p className="fine">Nothing to price yet: add containers.</p>}
      <table className="qty cost-table" id="cost-categories">
        <tbody>
          {cats.map((c) => {
            const plan = budget?.byCategory?.[c.id];
            return [
              <tr key={c.id} data-category={c.id}>
                <td>
                  <button className="linklike" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                    {open === c.id ? '▾' : '▸'} {COST_CATEGORIES[c.id]}
                  </button>{' '}
                  {c.unpriced > 0 && <span className="tag warn">{c.unpriced} without a price</span>}
                  {plan !== undefined && (
                    <span className={`fine${c.totalCents > plan ? ' warn' : ''}`}>
                      {' '}
                      budget {usd(plan)}
                      {c.totalCents > plan ? `, ${usd(c.totalCents - plan)} over` : ''}
                    </span>
                  )}
                  <Bar value={c.totalCents} max={max} title={`Materials ${usd(c.materialCents)}, labour ${usd(c.labourCents)}, equipment ${usd(c.equipmentCents)}, contractors ${usd(c.contractCents)}, other ${usd(c.otherCents)}`} />
                </td>
                <td className="n" data-role="cost">
                  {c.totalCents === 0 && c.unpriced > 0 ? 'not priced' : usd(c.totalCents)}
                </td>
              </tr>,
              open === c.id && (
                <tr key={`${c.id}-lines`} className="to-detail">
                  <td colSpan={2}>
                    <ul>
                      {est.lines
                        .filter((l) => l.category === c.id)
                        .map((l) => (
                          <Line key={l.key} l={l} />
                        ))}
                      {est.unpriced
                        .filter((u) => u.category === c.id && u.key.startsWith('rate:'))
                        .map((u) => (
                          <li key={u.key}>
                            {u.label} <span className="tag warn">no price</span> <span className="fine">{u.why}</span>
                          </li>
                        ))}
                    </ul>
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>Total estimated project cost{est.complete ? '' : ' (priced items only)'}</td>
            <td className="n">
              <b>{usd(total)}</b>
            </td>
          </tr>
        </tfoot>
      </table>

      <BarTable id="cost-columns" head="Materials, labour and equipment" total={total} rows={columns.filter((x) => x[2] !== 0).map(([key, label, cents]) => ({ key, label, cents }))} />
      <BarTable id="cost-classes" head="How sure the prices are" total={total} rows={PRICE_CLASSES.filter((k) => est.byClass[k]).map((k) => ({ key: k, label: PRICE_CLASS_LABELS[k], cents: est.byClass[k]! }))} />

      <h3>
        <label>
          Cost by{' '}
          <select id="cost-by" value={by} onChange={(e) => setBy(e.target.value as typeof by)}>
            <option value="byContainer">container</option>
            <option value="byRoom">room</option>
            <option value="byOpening">opening</option>
            <option value="byPhase">construction phase</option>
            <option value="byTrade">trade</option>
          </select>
        </label>
      </h3>
      <BarTable
        id="cost-breakdown"
        head="Share"
        total={total}
        rows={est[by].map((b) => ({ key: b.key || 'rest', bare: b.cents === 0 && b.unpriced > 0, label: by === 'byPhase' ? COST_PHASES[b.key as CostPhase] : b.label, cents: b.cents, ...(b.unpriced ? { note: `${b.unpriced} without a price` } : {}) }))}
      />
      {(by === 'byContainer' || by === 'byRoom' || by === 'byOpening') && (
        <p className="fine">Each item’s cost is shared by the quantities behind it{by === 'byRoom' ? '; a container’s share is split among its rooms by floor area' : ''}. Fees, tax and lump sums belong to none.</p>
      )}

      <h3>Missing information</h3>
      <ul className="fine" id="cost-missing">
        {est.missing.map((m) => (
          <li key={m.code} data-code={m.code} className={m.severity === 'warning' ? 'warn' : ''}>
            {m.text}{' '}
            {m.where && (
              <button className="linklike" onClick={() => jump(m.where!)}>
                go there
              </button>
            )}
          </li>
        ))}
        {!est.missing.length && <li>None.</li>}
      </ul>
      {derived.takeoff.allowances.totalCents > 0 && (
        <p className="fine">
          The published average allowances at the end of this tab ({usd(derived.takeoff.allowances.totalCents)}) are a reference and are not in this estimate.
        </p>
      )}

      <Budget />
      <Revisions
        history={doc.estimateHistory ?? []}
        now={total}
        labels={new Map(est.lines.flatMap((l) => (l.itemKey ? [[l.itemKey, l.label] as const] : [])))}
        onSave={(label) => ed.run(saveEstimateRevision(estimateRevision(est, prices, newId(), label, new Date())))}
        onRemove={(id) => ed.run(removeEstimateRevision(id))}
      />
    </div>
  );
}

function Line({ l }: { l: CostLine }) {
  return (
    <li data-line={l.key}>
      <details>
        <summary>
          {l.label}
          {l.quantity !== null && l.unit !== '$' && l.unit !== '' && <span className="fine"> {qty(l.quantity, l.unit)}</span>}{' '}
          {l.status === 'unpriced' ? <span className="tag warn">no price</span> : l.status === 'covered' ? <span className="tag">in a contractor’s price</span> : <b>{usd(l.totalCents)}</b>}
          {l.confidence === 'preliminary-engineering' && <span className="tag eng">engineering</span>}
          {l.repriced && (
            <span className="tag" title="Pack price of the last check on the new quantity">
              new quantity
            </span>
          )}
        </summary>
        <div className="fine">
          Materials {usd(l.materialCents)} · labour {usd(l.labourCents)} · equipment {usd(l.equipmentCents)}
          {l.contractCents !== 0 && <> · contractor {usd(l.contractCents)}</>} · other {usd(l.otherCents)} · installed {usd(l.totalCents)}
          {l.product && (
            <div>
              {l.product.name}
              {l.product.supplier && ` from ${l.product.supplier}`}: {PRICE_CLASS_LABELS[l.product.class].toLowerCase()}
              {l.product.observedAt && `, ${l.product.observedAt.slice(0, 10)}`}
            </div>
          )}
          {l.how.map((h, i) => (
            <div key={i}>{h}</div>
          ))}
          {l.gaps > 0 && l.quantity !== null && <div className="warn">Part of its quantity is missing in the takeoff.</div>}
        </div>
      </details>
    </li>
  );
}

function Budget() {
  const ed = useEditor();
  const { doc } = useEstimate();
  const b = doc.budget;
  const field = (id: string, label: string, value: number | undefined, save: (c: number | undefined) => void) => (
    <label key={id} style={{ display: 'block' }}>
      {label} ${' '}
      <input
        id={id}
        key={`${id}-${value ?? ''}`}
        inputMode="decimal"
        size={10}
        placeholder="none"
        defaultValue={value === undefined ? '' : (value / 100).toFixed(2)}
        onBlur={(e) => {
          const c = parseDollars(e.target.value);
          if (c === false) return ed.toast('Enter dollars, for example 180,000');
          if (c !== value) save(c);
        }}
      />
    </label>
  );
  const set = (totalCents: number | undefined, byCategory = b?.byCategory) => ed.run(setBudget({ ...(totalCents !== undefined ? { totalCents } : {}), ...(byCategory ? { byCategory } : {}) }));
  return (
    <div id="cost-budget">
      <h3>Budget</h3>
      {field('budget-total', 'Whole project', b?.totalCents, (c) => set(c))}
      <details>
        <summary className="fine">Budget by category</summary>
        {COST_CATEGORY_IDS.map((id) =>
          field(`budget-${id}`, COST_CATEGORIES[id], b?.byCategory?.[id], (c) => {
            const next = { ...(b?.byCategory ?? {}) };
            if (c === undefined) delete next[id];
            else next[id] = c;
            set(b?.totalCents, next);
          }),
        )}
      </details>
    </div>
  );
}

function Revisions({ history, now, labels, onSave, onRemove }: { history: readonly EstimateRevision[]; now: number; labels: ReadonlyMap<string, string>; onSave: (label: string) => void; onRemove: (id: string) => void }) {
  const [label, setLabel] = useState('');
  return (
    <div id="cost-revisions">
      <h3>Estimate revisions and price history</h3>
      <div className="row">
        <input id="revision-label" aria-label="Name of the revision" placeholder={`Revision ${history.length + 1}`} maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} />
        <button
          className="btn small"
          id="btn-revision-save"
          onClick={() => {
            onSave(label.trim() || `Revision ${history.length + 1}`);
            setLabel('');
          }}
        >
          Save this estimate
        </button>
      </div>
      <ul className="fine">
        {history
          .map((r, i) => ({ r, before: history[i - 1] }))
          .toReversed()
          .map(({ r, before }) => {
            const prices = Object.entries(r.unitPrices ?? {}).flatMap(([k, c]) => {
              const was = before?.unitPrices?.[k];
              return was !== undefined && was !== c ? [`${labels.get(k) ?? k}: ${usd(was)} → ${usd(c)}`] : [];
            });
            return (
              <li key={r.id} data-revision={r.id}>
                {r.at.slice(0, 10)} <b>{r.label}</b>: {usd(r.totalCents)}
                {before && ` (${signed(r.totalCents - before.totalCents)} on the one before)`}, {r.priced} of {r.toPrice} priced, {sf(r.livingSf)}; now {signed(now - r.totalCents)}{' '}
                <button className="linklike" aria-label={`Remove revision ${r.label}`} onClick={() => onRemove(r.id)}>
                  remove
                </button>
                {prices.length > 0 && <div>Product prices changed: {prices.join('; ')}</div>}
              </li>
            );
          })}
        {!history.length && <li>None saved. A revision keeps the totals and the product prices of that day in the design.</li>}
      </ul>
    </div>
  );
}
