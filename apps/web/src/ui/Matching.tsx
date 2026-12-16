/**
 * Products and prices for the takeoff (material matching). The server suggests catalog products
 * for each takeoff item with packs and prices chosen by the price-source priority; the user
 * approves a product (an undoable edit saved in the design). Only approved products are priced
 * in the total; suggestions are never counted, and a missing price is "No price", never zero.
 */
import { useRef, useState } from 'react';
import {
  approveMaterial,
  clearFrozenEstimate,
  clearMaterial,
  setFrozenEstimate,
  setMaterialRequirement,
} from '@contain3r/editor-core';
import { RequirementEditor, requirementText } from './MatchRequirements';
import {
  deliveredCost,
  type SupplierTerms,
  type TaxRate,
  compareWithFrozen,
  freezeEstimate,
  summariseMatches,
  type EstimateComparison,
  type FrozenEstimate,
  type MatchResult,
} from '@contain3r/catalog';
import { money } from '../server';
import { fmtQty } from './Takeoff';
import { useApi } from './Server';
import { setMatching, useMatching, type MatchingSnapshot } from '../matchingStore';
import type { SupplierContact } from '@contain3r/reports';
import { useEditor, useStore, useUi } from './hooks';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const BATCH = 40;

const CHANGE: Record<string, string> = {
  up: 'price up',
  down: 'price down',
  product: 'other product',
  quantity: 'quantity changed',
  'now-missing': 'price gone',
  'now-priced': 'now priced',
  new: 'new since freeze',
};

/** "2 lines: 1 up, 1 without a price now" — only the counts that are not zero. */
function changeText(c: EstimateComparison): string {
  const m = c.summary;
  const parts: [number, string][] = [
    [m.up, 'up'],
    [m.down, 'down'],
    [m.unchanged, 'unchanged'],
    [m.changed, 'with another product or quantity'],
    [m.missing, 'without a price now'],
    [m.newlyPriced, 'newly priced'],
    [m.added, 'approved since'],
    [m.removed, 'no longer approved'],
  ];
  const list = parts.filter(([n]) => n > 0).map(([n, t]) => `${n} ${t}`);
  return `${m.compared} line${m.compared === 1 ? '' : 's'}${list.length ? `: ${list.join(', ')}` : ''}`;
}

const STATUS: Record<string, string> = {
  approved: 'approved',
  'approved-problem': 'approved — check',
  suggested: 'suggestion',
  'no-priced-candidate': 'No price',
  'no-eligible-candidate': 'none meets requirements',
  'no-candidates': 'no product yet',
  'not-matchable': 'not a product',
  engineering: 'engineering',
};

function OptionText({ o, unit }: { o: Row; unit: string }) {
  return (
    <>
      <b>{o.productName}</b>
      {o.manufacturer ? ` · ${o.manufacturer}` : ''}
      {o.model ? ` ${o.model}` : ''}{' '}
      <span className="fine">
        from {o.supplierName}
        {o.preferred ? ' (preferred)' : ''}
      </span>
      <div className="fine">
        {o.packs !== null
          ? `${o.packs} × ${o.sellUnit}${o.purchased !== null && o.sellUnit !== unit ? ` = ${fmtQty(o.purchased, unit)} ${unit}${o.overage ? `, ${fmtQty(o.overage, unit)} ${unit} over` : ''}` : ''}`
          : `cannot convert ${unit} into ${o.sellUnit}`}
        {' · '}
        {o.extendedCents !== null ? (
          <>
            <b>{money(o.extendedCents)}</b> ({money(o.packPriceCents)} / {o.sellUnit}; {o.price?.sourceLabel}, priority{' '}
            {o.price?.rank}
            {o.price?.stale ? ', stale' : ''})
          </>
        ) : (
          <b>No price</b>
        )}
      </div>
      {o.checks?.length > 0 && (
        <div className="fine" data-role="checks">
          {(o.checks as Row[])
            .map((c) => `${c.result === 'meets' ? '✓' : c.result === 'fails' ? '✗' : '?'} ${c.what}: ${c.detail}`)
            .join(' · ')}
        </div>
      )}
    </>
  );
}

export function MaterialMatchingSection() {
  const ed = useEditor();
  const api = useApi();
  const { derived } = useUi();
  const s = useStore();
  const materials = s.doc.materials ?? {};
  const [zip, setZip] = useState('');
  const [pickup, setPickup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const cancelled = useRef(false);
  const res = useMatching() as Row | null;
  const setRes = (r: Row) => setMatching(r as MatchingSnapshot);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const reqs = s.doc.materialRequirements ?? {};

  const t = derived.takeoff2;
  /** Check every item in batches (progress and cancel); a cancelled or failed check keeps the previous results. */
  const run = async (approved = materials) => {
    if (!api) return;
    setBusy(true);
    setErr(null);
    setInfo(null);
    cancelled.current = false;
    const items = t.items
      .filter((i) => i.withWaste > 0)
      .map((i) => ({
        itemKey: i.itemKey,
        label: i.label.slice(0, 300),
        unit: i.unit,
        quantity: i.withWaste,
        confidence: i.confidence,
        ...(ed.store.doc.materialRequirements?.[i.itemKey]
          ? { requirement: ed.store.doc.materialRequirements[i.itemKey] }
          : {}),
      }));
    const ids = Object.fromEntries(
      Object.entries(approved).map(([k, v]) => [k, { productId: v.productId, offerId: v.offerId }]),
    );
    const results: Row[] = [];
    const terms = new Map<string, SupplierTerms>();
    let taxRate: TaxRate | null = null;
    const contacts = new Map<string, SupplierContact>();
    let failed = 0;
    let lastError = '';
    setProgress({ done: 0, total: items.length });
    for (let i = 0; i < items.length; i += BATCH) {
      if (cancelled.current) break;
      const batch = items.slice(i, i + BATCH);
      const r = await api.req<Row>('POST', 'matching', {
        items: batch,
        approved: Object.fromEntries(batch.filter((x) => ids[x.itemKey]).map((x) => [x.itemKey, ids[x.itemKey]])),
        ...(zip ? { zip } : {}),
      });
      if (r.ok) {
        results.push(...r.data.results);
        for (const x of r.data.suppliers as SupplierTerms[]) terms.set(x.supplierId, x);
        for (const x of (r.data.contacts ?? []) as SupplierContact[]) contacts.set(x.supplierId, x);
        taxRate = r.data.taxRate;
      } else {
        failed += batch.length;
        lastError = r.error ?? 'Matching failed.';
      }
      setProgress({ done: Math.min(i + BATCH, items.length), total: items.length });
    }
    setBusy(false);
    setProgress(null);
    if (cancelled.current)
      return setInfo(
        `Cancelled after ${results.length + failed} of ${items.length} items. Nothing changed; the previous results are kept.`,
      );
    if (failed)
      return setErr(
        `${failed} of ${items.length} items could not be checked (${lastError}). The previous results are kept.`,
      );
    setRes({
      zip: zip || null,
      checkedAt: new Date().toISOString(),
      designRevision: t.designRevision,
      pickup,
      results,
      terms,
      contacts: [...contacts.values()],
      taxRate,
      summary: summariseMatches(results as MatchResult[]),
    });
  };
  const current = (): FrozenEstimate | null =>
    res ? freezeEstimate(res.results as never, new Date(res.checkedAt), res.zip ?? undefined) : null;
  const freeze = () => {
    const est = current();
    if (!est || !Object.keys(est.lines).length)
      return setErr('Approve at least one product before freezing the estimate.');
    const r = ed.run(setFrozenEstimate(est));
    if (!r.ok) return setErr(r.error ?? 'Could not freeze the estimate.');
    setInfo(
      `Estimate frozen: ${Object.keys(est.lines).length} approved lines, ${est.totalCents === null ? 'No price' : money(est.totalCents)}. Later checks are compared with it.`,
    );
  };
  const frozen = s.doc.frozenEstimate ?? null;
  const cmp: EstimateComparison | null = frozen && res ? compareWithFrozen(frozen as FrozenEstimate, current()!) : null;
  const changeOf = new Map(cmp?.lines.map((l) => [l.itemKey, l]) ?? []);
  const approve = (itemKey: string, o: Row) => {
    const r = ed.run(
      approveMaterial(itemKey, {
        productId: o.productId,
        offerId: o.offerId,
        productName: o.productName,
        ...(o.manufacturer ? { manufacturer: o.manufacturer } : {}),
        ...(o.model ? { model: o.model } : {}),
        ...(o.supplierName ? { supplierName: o.supplierName } : {}),
      }),
    );
    if (!r.ok) return setErr(r.error ?? 'Could not approve.');
    void run({ ...materials, [itemKey]: { productId: o.productId, offerId: o.offerId } as never });
  };
  const unapprove = (itemKey: string) => {
    const r = ed.run(clearMaterial(itemKey));
    if (!r.ok) return setErr(r.error ?? 'Could not remove the approval.');
    const rest = { ...materials };
    delete rest[itemKey];
    void run(rest);
  };

  const sum = res?.summary;
  const delivered = res
    ? deliveredCost(res.results as MatchResult[], res.terms, res.taxRate, new Date(res.checkedAt), { pickup })
    : null;
  const results: Row[] = res?.results ?? [];
  const shown = results.filter((r) => showAll || !['not-matchable', 'engineering'].includes(r.status));
  const approvedCount = Object.keys(materials).length;
  return (
    <div className="section" id="matching">
      <h2>Products and prices</h2>
      <p className="fine">
        Finds catalog products for the takeoff quantities above, works out how many to buy, and prices them by your
        price-source priority. Only products you approve are priced in the total; suggestions are never counted.{' '}
        {approvedCount ? `${approvedCount} item${approvedCount === 1 ? '' : 's'} approved in this design.` : ''}
      </p>
      {!api ? (
        <p className="fine" id="matching-offline">
          Connect a server (File → Server, suppliers and catalog…) to match products and prices.
        </p>
      ) : (
        <div className="row">
          <label>
            ZIP{' '}
            <input
              className="input"
              id="matching-zip"
              value={zip}
              maxLength={5}
              inputMode="numeric"
              placeholder="any"
              style={{ width: '6em' }}
              onChange={(e) => setZip(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              id="matching-pickup"
              checked={pickup}
              onChange={(e) => {
                setPickup(e.target.checked);
                if (res) setRes({ ...res, pickup: e.target.checked });
              }}
            />{' '}
            Pick up (no delivery)
          </label>
          <button
            className="btn small primary"
            id="btn-matching-run"
            disabled={busy || !t.items.length || (zip.length > 0 && zip.length !== 5)}
            onClick={() => void run()}
          >
            {busy ? 'Matching…' : res ? 'Refresh products and prices' : 'Find products and prices'}
          </button>
        </div>
      )}
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      {progress && (
        <div className="row" id="matching-progress">
          <progress max={progress.total} value={progress.done} />{' '}
          <span className="fine">
            Checked {progress.done} of {progress.total} items
          </span>
          <button className="btn small ghost" id="btn-matching-cancel" onClick={() => (cancelled.current = true)}>
            Cancel
          </button>
        </div>
      )}
      {info && (
        <div className="note" id="matching-info">
          {info}
        </div>
      )}
      {sum && (
        <p id="matching-summary">
          <b>Approved products: {sum.approvedTotalCents === null ? 'No price' : money(sum.approvedTotalCents)}</b>{' '}
          <span className="fine">
            ({sum.priced} of {sum.approved} approved items priced
            {sum.approvedUnpriced ? `, ${sum.approvedUnpriced} without a usable price` : ''}; {sum.suggested} with a
            suggestion; {sum.unmatched} without a product; {sum.notMatchable} labour, measurement or engineering items).
          </span>
          {sum.withLowerPrice > 0 && (
            <span className="fine" id="matching-savings">
              {' '}
              Lower prices available for {sum.withLowerPrice} approved item{sum.withLowerPrice === 1 ? '' : 's'} (up to{' '}
              {money(sum.possibleSavingsCents)}), used only if you approve them.
            </span>
          )}
        </p>
      )}
      {delivered && delivered.orders.length > 0 && (
        <div className="note" id="matching-delivered">
          <b>Delivered cost: {delivered.totalCents === null ? 'not complete' : money(delivered.totalCents)}</b>{' '}
          <span className="fine">
            (products {delivered.subtotalCents === null ? 'No price' : money(delivered.subtotalCents)} +{' '}
            {pickup
              ? 'pickup'
              : `delivery ${delivered.deliveryCents === null ? 'unknown' : money(delivered.deliveryCents)}`}{' '}
            + tax {delivered.taxCents === null ? 'not set' : money(delivered.taxCents)})
          </span>
          <table className="qty">
            <tbody>
              {delivered.orders.map((o) => (
                <tr key={o.supplierId} data-supplier={o.supplierId}>
                  <td>
                    {o.supplierName}{' '}
                    <span className="fine">
                      ({o.itemKeys.length} item{o.itemKeys.length === 1 ? '' : 's'}
                      {o.leadTimeDays !== null ? `, ${o.leadTimeDays} days lead time` : ''})
                    </span>
                  </td>
                  <td className="n">{o.totalCents === null ? '—' : money(o.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {delivered.gaps.length > 0 && (
            <ul className="fine" id="matching-delivered-gaps">
              {delivered.gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          )}
          <div className="fine">
            Delivery terms are set per supplier (Server → Suppliers); the tax rate in Data sources settings. Unknown
            parts are never counted as zero.
          </div>
        </div>
      )}
      {res && (
        <div className="row">
          <button className="btn small" id="btn-estimate-freeze" onClick={freeze} disabled={busy}>
            {frozen ? 'Freeze again (replace)' : 'Freeze estimate'}
          </button>
          {frozen && (
            <button
              className="btn small ghost"
              id="btn-estimate-unfreeze"
              onClick={() => ed.run(clearFrozenEstimate())}
            >
              Remove frozen estimate
            </button>
          )}
        </div>
      )}
      {frozen && !res && (
        <p className="fine" id="estimate-frozen">
          Estimate frozen {frozen.frozenAt.slice(0, 10)}:{' '}
          {frozen.totalCents === null ? 'No price' : money(frozen.totalCents)} ({Object.keys(frozen.lines).length}{' '}
          lines). Check prices to compare.
        </p>
      )}
      {cmp && (
        <div className="note" id="estimate-compare">
          <b>
            Since the estimate frozen {cmp.frozenAt.slice(0, 10)}:{' '}
            {cmp.summary.deltaCents === 0
              ? 'no change'
              : `${cmp.summary.deltaCents > 0 ? '+' : '−'}${money(Math.abs(cmp.summary.deltaCents))}`}
          </b>{' '}
          <span className="fine">
            ({frozen!.totalCents === null ? 'No price' : money(frozen!.totalCents)} →{' '}
            {cmp.summary.afterCents === null ? 'No price' : money(cmp.summary.afterCents)}). {changeText(cmp)}. Lines
            without a price now are left out of the change, never priced from the frozen estimate.
          </span>
        </div>
      )}
      {res && (
        <>
          <table className="qty" id="matching-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="n">Qty</th>
                <th>Product</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const cur = r.approved ?? null;
                const others = (r.options as Row[]).filter(
                  (o) => o.offerId !== cur?.offerId && o.eligible && o.packs !== null,
                );
                return (
                  <tr key={r.itemKey} data-item={r.itemKey} data-status={r.status}>
                    <td>
                      {r.label}
                      {reqs[r.itemKey] && (
                        <div className="fine" data-role="requirement">
                          Must meet: {requirementText(reqs[r.itemKey]!)}
                        </div>
                      )}
                      <div className="fine">
                        <span
                          className={`chip ${r.status === 'approved' ? 'met' : r.status === 'suggested' ? 'open' : 'partial'}`}
                        >
                          {STATUS[r.status] ?? r.status}
                        </span>
                        {CHANGE[changeOf.get(r.itemKey)?.change ?? ''] && (
                          <span className="chip partial" data-change={changeOf.get(r.itemKey)!.change}>
                            {CHANGE[changeOf.get(r.itemKey)!.change]}
                            {changeOf.get(r.itemKey)!.deltaCents
                              ? ` ${changeOf.get(r.itemKey)!.deltaCents! > 0 ? '+' : '−'}${money(Math.abs(changeOf.get(r.itemKey)!.deltaCents!))}`
                              : ''}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="n">
                      {fmtQty(r.quantity, r.unit)} {r.unit}
                    </td>
                    <td>
                      {cur ? (
                        <OptionText o={cur} unit={r.unit} />
                      ) : r.status === 'approved-problem' ? (
                        <span>{materials[r.itemKey]?.productName ?? 'Approved product'}</span>
                      ) : r.recommended ? (
                        <>
                          <span className="fine">Suggested: </span>
                          <OptionText o={r.recommended} unit={r.unit} />
                        </>
                      ) : (
                        <span className="fine">{r.reason}</span>
                      )}
                      {r.approvedProblem && <div className="note warn">{r.approvedProblem}</div>}
                      {cur &&
                        r.recommended &&
                        r.recommended.offerId !== cur.offerId &&
                        r.recommended.extendedCents !== null &&
                        cur.extendedCents !== null &&
                        r.recommended.extendedCents < cur.extendedCents && (
                          <div className="fine">
                            Possible saving {money(cur.extendedCents - r.recommended.extendedCents)}:{' '}
                            {r.recommended.productName} from {r.recommended.supplierName} (not used unless you approve
                            it)
                          </div>
                        )}
                      <div className="row matching-actions">
                        {!cur && r.recommended && r.status !== 'approved-problem' && (
                          <button
                            className="btn small"
                            data-action="approve"
                            onClick={() => approve(r.itemKey, r.recommended)}
                          >
                            Approve
                          </button>
                        )}
                        {others.length > 0 && (
                          <select
                            className="input"
                            aria-label={`Approve another product for ${r.label}`}
                            data-action="approve-other"
                            value=""
                            onChange={(e) => {
                              const o = others.find((x) => x.offerId === e.target.value);
                              if (o) approve(r.itemKey, o);
                            }}
                          >
                            <option value="">
                              {cur || r.status === 'approved-problem' ? 'Replace with…' : 'Other…'}
                            </option>
                            {others.map((o) => (
                              <option key={o.offerId} value={o.offerId}>
                                {o.productName} · {o.supplierName} ·{' '}
                                {o.extendedCents === null ? 'No price' : money(o.extendedCents)}
                              </option>
                            ))}
                          </select>
                        )}
                        {materials[r.itemKey] && (
                          <button
                            className="btn small ghost"
                            data-action="unapprove"
                            onClick={() => unapprove(r.itemKey)}
                          >
                            Remove approval
                          </button>
                        )}
                        {r.categories.length > 0 && editing !== r.itemKey && (
                          <button
                            className="btn small ghost"
                            data-action="edit-requirement"
                            onClick={() => setEditing(r.itemKey)}
                          >
                            {reqs[r.itemKey] ? 'Requirements…' : 'Add requirements…'}
                          </button>
                        )}
                      </div>
                      {editing === r.itemKey && (
                        <RequirementEditor
                          categories={r.categories}
                          value={reqs[r.itemKey] ?? null}
                          onCancel={() => setEditing(null)}
                          onRemove={() => {
                            ed.run(setMaterialRequirement(r.itemKey, null));
                            setEditing(null);
                            void run(ed.store.doc.materials ?? {});
                          }}
                          onSave={(req) => {
                            const x = ed.run(setMaterialRequirement(r.itemKey, req));
                            if (!x.ok) return x.error ?? 'Not saved.';
                            setEditing(null);
                            void run(ed.store.doc.materials ?? {});
                            return null;
                          }}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <label className="check fine">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
              id="matching-show-all"
            />{' '}
            Show labour, measurement and engineering items too
          </label>
        </>
      )}
    </div>
  );
}
