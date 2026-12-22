/**
 * Labour and equipment rate library (construction estimating directive §12, milestone 4): the
 * project's own labour, equipment, fee and percentage rates, priced on takeoff quantities. Nothing
 * is filled in for the owner; a rate without an amount is "not priced", never $0. Every edit is one
 * undo step. See packages/model/src/v4/rates.ts.
 */
import { useRef, useState } from 'react';
import {
  CONTRACTOR_TRADES,
  PERCENT_BASES,
  PERCENT_BASE_LABELS,
  PRICE_CLASSES,
  PRICE_CLASS_LABELS,
  RATE_CATEGORIES,
  RATE_CATEGORY_IDS,
  RATE_GROUP_LABELS,
  RATE_STATUS_LABELS,
  RATE_TAKEOFF_UNIT,
  RATE_UNITS,
  RATE_UNIT_LABELS,
  hourKind,
  rateTemplateCsv,
  ratesFromCsv,
  ratesToCsv,
  type RateCategory,
  type RateLine,
} from '@contain3r/model/v4';
import { importRateLines, removeRateLine, setRateLine } from '@contain3r/editor-core';
import { download, money } from '../format';
import { itemScope } from '@contain3r/catalog';
import { useEstimate } from '../estimates';
import { Completeness } from './CostParts';
import { parseDollars } from './Contractors';
import { useEditor, useStore, useUi } from './hooks';

/** a new line's unit and switches, by category */
function starter(category: RateCategory): Omit<RateLine, 'id'> {
  const group = RATE_CATEGORIES[category].group;
  const base = { category, priceClass: 'estimate', diy: category === 'owner-labour', include: true } as const;
  if (group === 'adjustment') return { ...base, unit: 'percent', percentOf: category === 'sales-tax' ? 'materials' : 'costs' };
  if (group === 'materials') return { ...base, unit: category === 'container' ? 'ea' : 'sf' };
  if (group === 'labour') return { ...base, unit: 'hr', hourBasis: 'labour-hour' };
  if (group === 'equipment') return { ...base, unit: category === 'crane' ? 'day' : 'hr' };
  if (group === 'owner-materials') return { ...base, unit: 'ea' };
  return { ...base, unit: 'lump' };
}

const fmtQ = (n: number) => String(Math.round(n * 100) / 100);

export function RatesSection() {
  const ed = useEditor();
  const s = useStore();
  const { derived } = useUi();
  const { est } = useEstimate();
  const [category, setCategory] = useState<RateCategory>('labour');
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const lines = s.doc.rates ?? {};
  const items = derived.takeoff2.items;
  const sum = est.rates;
  const resultOf = new Map(sum.lines.map((l) => [l.id, l]));
  const contractors = Object.values(s.doc.contractors ?? {});

  const save = (r: RateLine, change: Partial<RateLine>) => {
    const next = { ...r, ...change } as RateLine;
    for (const k of Object.keys(change) as (keyof RateLine)[]) if (change[k] === undefined) delete next[k];
    const res = ed.run(setRateLine(next));
    setErr(res.ok ? null : `Not changed: ${res.error}`);
  };
  const add = () => {
    // a container price is for the containers of the design
    const boxes = category === 'container' ? items.filter((i) => i.itemKey.startsWith('container.') && i.trade === 'containers').map((i) => i.itemKey) : [];
    const res = ed.run(setRateLine({ ...starter(category), ...(boxes.length ? { items: boxes } : {}) }));
    setErr(res.ok ? null : `Not added: ${res.error}`);
  };
  const importFile = async (f: File) => {
    const r = ratesFromCsv(await f.text());
    if (!r.lines.length) return setErr(`Nothing imported: ${r.errors.map((e) => `row ${e.row}: ${e.message}`).join('; ') || 'no rows'}`);
    const res = ed.run(importRateLines(r.lines));
    if (!res.ok) return setErr(`Not imported: ${res.error}`);
    setErr(r.errors.length ? `Imported ${r.lines.length}; skipped ${r.errors.map((e) => `row ${e.row}: ${e.message}`).join('; ')}` : null);
    setNote(`Imported ${r.lines.length} rate line${r.lines.length === 1 ? '' : 's'} (one undo step).`);
  };
  const ordered = sum.lines.map((l) => lines[l.id]!).filter(Boolean);

  return (
    <div className="section" id="rates">
      <h2>Labour and equipment rates</h2>
      <p className="fine">
        Your own rates for materials without an approved product, labour, equipment, deliveries, fees, tax, overhead, markup and contingency, priced on the takeoff quantities. No
        rates are filled in for you: a rate without an amount is <i>not priced</i>, never $0. Crew-hours and labour-hours are kept apart: a
        rate per crew-hour prices crew-hours only.
      </p>
      <div className="row">
        <label>
          Kind{' '}
          <select id="rate-category" value={category} onChange={(e) => setCategory(e.target.value as RateCategory)}>
            {RATE_CATEGORY_IDS.map((c) => (
              <option key={c} value={c}>
                {RATE_CATEGORIES[c].label}
              </option>
            ))}
          </select>
        </label>{' '}
        <button className="btn small" id="btn-rate-add" onClick={add}>
          Add rate
        </button>{' '}
        <button
          className="btn small"
          id="btn-rate-template"
          title="A CSV of the materials and hours in this takeoff and the usual fees, with the rates left empty"
          onClick={() => download('contain3r-rate-template.csv', new Blob([rateTemplateCsv(items, (k) => itemScope(k) !== 'measure' && itemScope(k) !== 'work')], { type: 'text/csv' }))}
        >
          Download rate template
        </button>{' '}
        {ordered.length > 0 && (
          <button className="btn small" id="btn-rate-export" onClick={() => download('contain3r-rates.csv', new Blob([ratesToCsv(lines)], { type: 'text/csv' }))}>
            Export rates
          </button>
        )}{' '}
        <button className="btn small" id="btn-rate-import" onClick={() => file.current?.click()}>
          Import rates…
        </button>
        <input
          ref={file}
          type="file"
          accept=".csv,text/csv"
          hidden
          id="rate-import-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
      </div>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      {note && !err && <div className="note">{note}</div>}
      {ordered.length > 0 && (
        <table className="tbl" id="rates-table">
          <thead>
            <tr>
              <th>In total</th>
              <th>Rate</th>
              <th>Priced on</th>
              <th>Cost</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {ordered.map((r) => {
              const res = resultOf.get(r.id)!;
              const tUnit = RATE_TAKEOFF_UNIT[r.unit];
              const choices = tUnit ? items.filter((i) => i.unit === tUnit || r.items?.includes(i.itemKey)) : [];
              const isLabour = RATE_CATEGORIES[r.category].group === 'labour';
              return (
                <tr key={r.id} data-rate={r.id} data-category={r.category} data-status={res.status}>
                  <td>
                    <input type="checkbox" aria-label="Count in the total" data-role="include" checked={r.include} onChange={(e) => save(r, { include: e.target.checked })} />
                  </td>
                  <td>
                    <select aria-label="Kind" data-role="category" value={r.category} onChange={(e) => save(r, { category: e.target.value as RateCategory, diy: e.target.value === 'owner-labour' ? true : r.diy })}>
                      {RATE_CATEGORY_IDS.map((c) => (
                        <option key={c} value={c}>
                          {RATE_CATEGORIES[c].label}
                        </option>
                      ))}
                    </select>
                    <input
                      key={`l-${r.label ?? ''}`}
                      aria-label="Description"
                      data-role="label"
                      placeholder="Description"
                      defaultValue={r.label ?? ''}
                      maxLength={200}
                      onBlur={(e) => e.target.value.trim() !== (r.label ?? '') && save(r, { label: e.target.value.trim() || undefined })}
                    />
                    <div className="row">
                      {r.unit === 'percent' ? (
                        <>
                          <input
                            key={`p-${r.percentBp ?? ''}`}
                            aria-label="Percent"
                            data-role="percent"
                            inputMode="decimal"
                            placeholder="not priced"
                            size={6}
                            defaultValue={r.percentBp === undefined ? '' : (r.percentBp / 100).toFixed(2)}
                            onBlur={(e) => {
                              const t = e.target.value.replace(/[%\s]/g, '');
                              if (t && !/^\d+(\.\d{1,2})?$/.test(t)) return setErr('Enter the percentage, for example 7 or 8.25.');
                              const bp = t ? Math.round(Number(t) * 100) : undefined;
                              if (bp !== r.percentBp) save(r, { percentBp: bp });
                            }}
                          />
                          % of{' '}
                          <select aria-label="Percent of" data-role="percent-of" value={r.percentOf ?? 'costs'} onChange={(e) => save(r, { percentOf: e.target.value as RateLine['percentOf'] })}>
                            {PERCENT_BASES.map((b) => (
                              <option key={b} value={b}>
                                {PERCENT_BASE_LABELS[b]}
                              </option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <>
                          $
                          <input
                            key={`r-${r.rateCents ?? ''}`}
                            aria-label="Rate in dollars"
                            data-role="rate"
                            inputMode="decimal"
                            placeholder="not priced"
                            size={8}
                            defaultValue={r.rateCents === undefined ? '' : (r.rateCents / 100).toFixed(2)}
                            onBlur={(e) => {
                              const c = parseDollars(e.target.value);
                              if (c === false) return setErr('Enter the rate in dollars, for example 65 or 1,250.00.');
                              if (c !== r.rateCents) save(r, { rateCents: c });
                            }}
                          />
                        </>
                      )}{' '}
                      <select
                        aria-label="Unit"
                        data-role="unit"
                        value={r.unit}
                        onChange={(e) => {
                          const unit = e.target.value as RateLine['unit'];
                          const pct = unit === 'percent';
                          save(r, { unit, rateCents: pct ? undefined : r.rateCents, percentBp: pct ? r.percentBp : undefined, items: unit === 'lump' || pct ? undefined : r.items });
                        }}
                      >
                        {RATE_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {RATE_UNIT_LABELS[u]}
                          </option>
                        ))}
                      </select>
                      {isLabour && (r.unit === 'hr' || r.unit === 'day') && (
                        <select aria-label="Per crew-hour or labour-hour" data-role="hour-basis" value={r.hourBasis ?? ''} onChange={(e) => save(r, { hourBasis: (e.target.value || undefined) as RateLine['hourBasis'] })}>
                          <option value="">choose: crew or labour hour</option>
                          <option value="labour-hour">per labour-hour (one person)</option>
                          <option value="crew-hour">per crew-hour (whole crew)</option>
                        </select>
                      )}
                    </div>
                    <div className="row fine">
                      <select aria-label="Price class" data-role="class" value={r.priceClass} onChange={(e) => save(r, { priceClass: e.target.value as RateLine['priceClass'] })}>
                        {PRICE_CLASSES.map((c) => (
                          <option key={c} value={c}>
                            {PRICE_CLASS_LABELS[c]}
                          </option>
                        ))}
                      </select>
                      <input
                        key={`s-${r.source ?? ''}`}
                        aria-label="Source"
                        data-role="source"
                        placeholder="Source (crew, hire company, quote)"
                        defaultValue={r.source ?? ''}
                        maxLength={300}
                        onBlur={(e) => e.target.value.trim() !== (r.source ?? '') && save(r, { source: e.target.value.trim() || undefined })}
                      />
                      <input type="date" aria-label="Date of the price" data-role="date" value={r.date ?? ''} onChange={(e) => save(r, { date: e.target.value || undefined })} />
                      {r.unit !== 'percent' && (
                        <label>
                          minimum $
                          <input
                            key={`m-${r.minimumCents ?? ''}`}
                            aria-label="Minimum charge in dollars"
                            data-role="minimum"
                            inputMode="decimal"
                            size={7}
                            defaultValue={r.minimumCents === undefined ? '' : (r.minimumCents / 100).toFixed(2)}
                            onBlur={(e) => {
                              const c = parseDollars(e.target.value);
                              if (c === false) return setErr('Enter the minimum charge in dollars.');
                              if (c !== r.minimumCents) save(r, { minimumCents: c });
                            }}
                          />
                        </label>
                      )}
                      {isLabour && (
                        <label className="check">
                          <input type="checkbox" data-role="diy" checked={r.diy} disabled={r.category === 'owner-labour'} onChange={(e) => save(r, { diy: e.target.checked })} /> I do this work
                          myself (DIY)
                        </label>
                      )}
                    </div>
                  </td>
                  <td>
                    {tUnit && RATE_CATEGORIES[r.category].group !== 'adjustment' ? (
                      <details data-role="items">
                        <summary>
                          {r.items?.length ? `${r.items.length} takeoff item${r.items.length === 1 ? '' : 's'}` : r.quantity !== undefined ? `${fmtQ(r.quantity)} ${r.unit} entered` : 'choose items'}
                        </summary>
                        {choices.length === 0 && <div className="fine">No {tUnit} items in the takeoff.</div>}
                        {choices.map((i) => (
                          <label key={i.itemKey} className="check fine" style={{ display: 'block' }}>
                            <input
                              type="checkbox"
                              data-item={i.itemKey}
                              checked={!!r.items?.includes(i.itemKey)}
                              onChange={(e) => {
                                const set = new Set(r.items ?? []);
                                if (e.target.checked) set.add(i.itemKey);
                                else set.delete(i.itemKey);
                                save(r, { items: set.size ? [...set] : undefined });
                              }}
                            />{' '}
                            {i.label} ({fmtQ(i.withWaste)} {i.unit}
                            {i.unit === 'hr' ? `, ${hourKind(i.itemKey) === 'crew' ? 'crew-hours' : hourKind(i.itemKey) === 'labour' ? 'labour-hours' : 'equipment hours'}` : ''})
                          </label>
                        ))}
                        {!r.items?.length && (
                          <label className="fine">
                            or quantity{' '}
                            <input
                              key={`q-${r.quantity ?? ''}`}
                              aria-label="Quantity entered"
                              data-role="quantity"
                              inputMode="decimal"
                              size={6}
                              defaultValue={r.quantity ?? ''}
                              onBlur={(e) => {
                                const t = e.target.value.trim();
                                const q = t ? Number(t) : undefined;
                                if (q !== undefined && !(Number.isFinite(q) && q >= 0)) return setErr('Enter a quantity, for example 3 or 2.5.');
                                if (q !== r.quantity) save(r, { quantity: q });
                              }}
                            />
                          </label>
                        )}
                      </details>
                    ) : (
                      <span className="fine">{r.unit === 'percent' ? PERCENT_BASE_LABELS[r.percentOf ?? 'costs'] : 'fixed price'}</span>
                    )}
                    {r.unit === 'day' && (
                      <label className="fine">
                        hours in a hire day{' '}
                        <input
                          key={`h-${r.hoursPerDay ?? ''}`}
                          aria-label="Working hours in a hire day"
                          data-role="hours-per-day"
                          inputMode="decimal"
                          size={4}
                          defaultValue={r.hoursPerDay ?? ''}
                          onBlur={(e) => {
                            const t = e.target.value.trim();
                            const h = t ? Number(t) : undefined;
                            if (h !== undefined && !(h > 0 && h <= 24)) return setErr('Enter the hours in a hire day (more than 0, at most 24).');
                            if (h !== r.hoursPerDay) save(r, { hoursPerDay: h });
                          }}
                        />
                      </label>
                    )}
                    {contractors.length > 0 && (
                      <label className="fine" style={{ display: 'block' }}>
                        already in{' '}
                        <select aria-label="Already in a contractor's price" data-role="covered" value={r.coveredBy ?? ''} onChange={(e) => save(r, { coveredBy: e.target.value || undefined })}>
                          <option value="">no contractor’s price</option>
                          {contractors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {CONTRACTOR_TRADES[c.trade].label}
                              {c.contractor ? `: ${c.contractor}` : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {ordered.length > 1 && (
                      <label className="fine" style={{ display: 'block' }}>
                        replaces{' '}
                        <select aria-label="Replaces another rate" data-role="replaces" value={r.replaces ?? ''} onChange={(e) => save(r, { replaces: e.target.value || undefined })}>
                          <option value="">nothing</option>
                          {ordered
                            .filter((o) => o.id !== r.id)
                            .map((o) => (
                              <option key={o.id} value={o.id}>
                                {resultOf.get(o.id)!.label} ({PRICE_CLASS_LABELS[o.priceClass].toLowerCase()})
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                  </td>
                  <td>
                    <b data-role="cost">{res.costCents === null ? '—' : money(res.costCents)}</b>
                    <div className={`fine ${res.status === 'priced' || res.status === 'diy' ? '' : 'warn'}`} data-role="status">
                      {RATE_STATUS_LABELS[res.status]}
                    </div>
                    {res.formula && (
                      <details className="fine">
                        <summary>how</summary>
                        <span data-role="formula">{res.formula}</span>
                        {res.from.length > 0 && (
                          <ul>
                            {res.from.map((f) => (
                              <li key={f.itemKey}>
                                {f.label}: {fmtQ(f.quantity)}
                              </li>
                            ))}
                          </ul>
                        )}
                      </details>
                    )}
                    {res.quantityIncomplete && <div className="fine warn">a quantity has gaps in the takeoff</div>}
                    {res.possibleDoubleCharge.length > 0 && (
                      <div className="fine warn" data-role="double">
                        Charged twice? An included contractor’s price covers this trade: choose it under “already in”, or leave the contractor out.
                      </div>
                    )}
                  </td>
                  <td>
                    <button className="btn small" aria-label="Remove rate" data-role="remove" onClick={() => ed.run(removeRateLine(r.id))}>
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="note" id="rates-summary">
        <div>
          Hours in the takeoff: <b data-role="crew-hours">{fmtQ(sum.hours.crew)}</b> crew-hours, <b data-role="labour-hours">{fmtQ(sum.hours.labour)}</b>{' '}
          labour-hours, {fmtQ(sum.hours.equipment)} equipment hours{sum.hours.owner > 0 && <>; {fmtQ(sum.hours.owner)} hours your own work</>}.
        </div>
        {sum.unpricedHours.length > 0 && (
          <div className="warn" data-role="unpriced-hours">
            Not priced: {sum.unpricedHours.map((h) => `${h.label} (${fmtQ(h.hours)} ${h.kind === 'crew' ? 'crew-hours' : h.kind === 'labour' ? 'labour-hours' : h.kind === 'equipment' ? 'equipment hours' : 'hr'})`).join('; ')}.
          </div>
        )}
        {ordered.length > 0 && (
          <div id="rates-total">
            {sum.materialRateCents > 0 && <>{RATE_GROUP_LABELS.materials} {money(sum.materialRateCents)} · </>}
            {RATE_GROUP_LABELS.labour} {money(sum.labourCents)} · {RATE_GROUP_LABELS.equipment} {money(sum.equipmentCents)} · {RATE_GROUP_LABELS.other.toLowerCase()}{' '}
            {money(sum.otherCents)} · {RATE_GROUP_LABELS.adjustment.toLowerCase()} {money(sum.adjustmentCents)}
            {sum.ownerSuppliedCents > 0 && <> · owner-supplied materials −{money(sum.ownerSuppliedCents)}</>}
            {sum.ownerValueCents > 0 && <> · your own work is worth {money(sum.ownerValueCents)} (not cash)</>}
            {sum.unpriced > 0 && <>; {sum.unpriced} line{sum.unpriced === 1 ? '' : 's'} not counted (see each line)</>}
            {sum.doubleCharge > 0 && <>; {sum.doubleCharge} possibly charged twice</>}.
          </div>
        )}
        {ordered.length > 0 && sum.byTrade.length > 0 && (
          <table className="tbl" id="installed-by-trade">
            <thead>
              <tr>
                <th>Installed, by trade</th>
                <th>Materials</th>
                <th>Labour</th>
                <th>Equipment</th>
                <th>Other</th>
                <th>Installed</th>
              </tr>
            </thead>
            <tbody>
              {sum.byTrade.map((t) => (
                <tr key={t.key} data-trade={t.key}>
                  <td>{t.label}</td>
                  <td className="n">{money(t.materialCents ?? 0)}</td>
                  <td className="n">{money(t.labourCents)}</td>
                  <td className="n">{money(t.equipmentCents)}</td>
                  <td className="n">{money(t.otherCents)}</td>
                  <td className="n" data-role="installed">
                    <b>{money(t.installedCents ?? 0)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {ordered.length > 0 && (
          <div id="installed-total">
            Materials {sum.materialsCents === null ? '(run Products and prices)' : money(sum.materialsCents)} + contractors {money(sum.contractorCents)} + labour,
            equipment and other costs {money(sum.labourCents + sum.equipmentCents + sum.otherCents)} + percentages {money(sum.adjustmentCents)} ={' '}
            <b data-role="total">{money(sum.totalCents ?? 0)}</b>{' '}
            <Completeness e={est} />. An estimate unless every line is a quote or a verified price.
          </div>
        )}
      </div>
    </div>
  );
}
