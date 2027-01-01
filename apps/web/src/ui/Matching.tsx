/**
 * Products and prices for the takeoff (material matching). The server suggests catalog products
 * for each takeoff item with packs and prices chosen by the price-source priority; the user
 * approves a product (an undoable edit saved in the design). Only approved products are priced
 * in the total; suggestions are never counted, and a missing price is "No price", never zero.
 */
import { useEffect, useRef, useState } from 'react';
import { GYPSUM_ITEM, purchaseSheetCounts } from '@contain3r/engine';
import {
  approveMaterial,
  approveMaterials,
  clearFrozenEstimate,
  clearMaterial,
  setFrozenEstimate,
  setMaterialRequirement,
} from '@contain3r/editor-core';
import { OrderPlans } from './OrderPlans';
import { RequirementEditor, requirementText } from './MatchRequirements';
import { TAKEOFF_MATCH_UNITS, openingUnitRequirement } from '@contain3r/catalog';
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
import { useApi } from './api';
import { mergeable, mergeMatching, setMatching, suppliersOf, useMatching, type MatchingSnapshot } from '../matchingStore';
import type { SupplierContact } from '@contain3r/reports';
import { useEditor, useStore, useUi } from './hooks';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const BATCH = 40;
/** how long a check waits for provider syncs it queued before checking prices anyway */
const SYNC_WAIT_MS = 120_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
          ? `${o.packs} × ${o.sellUnit}${
              o.sheetLayout
                ? `${o.sheetLayout.perPack > 1 ? ` = ${o.packs * o.sheetLayout.perPack} sheets` : ''} (${o.sheetLayout.label}, sheet layout: ${o.sheetLayout.sheets} sheets, ${o.sheetLayout.proven ? 'proven' : 'heuristic'})`
                : o.purchased !== null && o.sellUnit !== unit
                  ? ` = ${fmtQty(o.purchased, unit)} ${unit}${o.overage ? `, ${fmtQty(o.overage, unit)} ${unit} over` : ''}`
                  : ''
            }`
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
      {o.availability && (
        <div className={`fine stock stock-${o.availability.level}`} data-role="availability" data-level={o.availability.level}>
          {o.availability.level === 'problem' ? '⚠ ' : ''}
          {o.availability.text}
        </div>
      )}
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
  const [stockOnly, setStockOnly] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const reqs = s.doc.materialRequirements ?? {};
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [syncFirst, setSyncFirst] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  useEffect(() => {
    if (!api) return;
    let live = true;
    void api.me().then((me) => live && setAdmin(me?.user.role === 'admin'));
    return () => {
      live = false;
    };
  }, [api]);

  const t = derived.takeoff2;
  const checkable = t.items
    // labour and equipment hours are not products: they are priced from rates, not matched
    .filter((i) => i.withWaste > 0 && (TAKEOFF_MATCH_UNITS as readonly string[]).includes(i.unit))
    .map((i) => ({ itemKey: i.itemKey, label: i.label, unit: i.unit, quantity: i.withWaste, confidence: i.confidence }));
  /** a partial check is merged only into a check whose other quantities are still those of the takeoff */
  const current = mergeable(res as MatchingSnapshot | null, checkable);
  /**
   * Check items in batches (progress and cancel); a cancelled or failed check keeps the previous
   * results. With `only`, just those items are checked and merged into the last full check.
   */
  const run = async (approved = materials, only?: readonly string[], keepNote = false) => {
    if (!api) return;
    const partial = only !== undefined && current;
    const want = partial ? new Set(only) : null;
    setBusy(true);
    setErr(null);
    setInfo(null);
    if (!keepNote) setSyncNote(null);
    cancelled.current = false;
    // gypsum board is bought by the sheet layout for each product's size (MATERIAL-ESTIMATING.md §10)
    const sheetLayout = checkable.some((i) => i.itemKey === GYPSUM_ITEM && (!want || want.has(i.itemKey)))
      ? purchaseSheetCounts(ed.store.doc, t)
      : null;
    const items = checkable
      .filter((i) => !want || want.has(i.itemKey))
      .map((i) => ({
        ...i,
        label: i.label.slice(0, 300),
        ...(ed.store.doc.materialRequirements?.[i.itemKey]
          ? { requirement: ed.store.doc.materialRequirements[i.itemKey] }
          : {}),
        ...(i.itemKey === GYPSUM_ITEM && sheetLayout ? { sheetLayout } : {}),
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
    const checkedAt = new Date().toISOString();
    if (partial && res) {
      setRes(mergeMatching(res as MatchingSnapshot, { checkedAt, designRevision: t.designRevision, results, terms, contacts: [...contacts.values()], taxRate }));
      return setInfo(
        `Checked ${items.length} item${items.length === 1 ? '' : 's'} again${zip !== (res.zip ?? '') ? ` (ZIP ${zip || 'any'}; the other rows keep ZIP ${res.zip ?? 'any'})` : ''}. The other rows are from the check of ${new Date(res.checkedAt).toLocaleString()}.`,
      );
    }
    setSelected(new Set());
    setRes({
      zip: zip || null,
      checkedAt,
      designRevision: t.designRevision,
      pickup,
      results,
      terms,
      contacts: [...contacts.values()],
      taxRate,
      summary: summariseMatches(results as MatchResult[]),
    });
  };
  /**
   * Re-checks the selected items; first, if asked (administrators), queues a sync of every
   * enabled integration of the suppliers offering them and waits for it (cancel stops waiting).
   */
  const checkSelected = async () => {
    if (!api || !res || !selected.size) return;
    const keys = [...selected];
    setSyncNote(null);
    if (syncFirst && admin) {
      const sids = suppliersOf(res as MatchingSnapshot, keys);
      if (!sids.length) setSyncNote('No supplier offers the selected items yet, so there is no provider to sync.');
      else {
        setBusy(true);
        setErr(null);
        setInfo('Queuing provider syncs…');
        cancelled.current = false;
        const q = await api.req<Row>('POST', 'matching/sync', { supplierIds: sids.slice(0, 100) });
        if (!q.ok) {
          setBusy(false);
          setInfo(null);
          return setErr(`Provider syncs could not be queued (${q.error ?? 'error'}). Nothing was checked.`);
        }
        const queued = q.data.queued as Row[];
        const parts: string[] = [];
        const jobIds = queued.map((j) => j.jobId as number);
        const done = new Map<number, Row>();
        const until = Date.now() + SYNC_WAIT_MS;
        while (jobIds.length && done.size < jobIds.length && Date.now() < until && !cancelled.current) {
          setInfo(`Syncing ${jobIds.length - done.size} of ${jobIds.length} provider${jobIds.length === 1 ? '' : 's'}…`);
          await sleep(1500);
          const st = await api.req<Row[]>('POST', 'matching/sync-status', { jobIds });
          if (st.ok) for (const j of st.data) if (j.status === 'done' || j.status === 'failed') done.set(j.id, j);
        }
        for (const j of queued) {
          const r = done.get(j.jobId);
          parts.push(
            `${j.supplierName} (${j.adapter}): ${
              !r
                ? 'still running; prices from it appear in a later check'
                : r.status === 'failed'
                  ? `failed — ${r.last_error ?? 'see Synchronization history'}`
                  : `${r.result?.status ?? 'done'}${r.result?.productsSeen ? `, ${r.result.productsSeen} products seen` : ''}${r.result?.message ? ` — ${r.result.message}` : ''}`
            }`,
          );
        }
        for (const x of q.data.skipped as Row[]) parts.push(`${x.supplierName} (${x.adapter}): not synced — ${x.reason}`);
        const none = (q.data.withoutIntegration as string[]).length;
        if (none) parts.push(`${none} supplier${none === 1 ? ' has' : 's have'} no integration (prices come from files, quotes or entries)`);
        setSyncNote(parts.join('\n'));
        setBusy(false);
        if (cancelled.current) return setInfo('Stopped waiting for provider syncs; nothing was checked. Syncs already queued still run.');
      }
    }
    await run(materials, keys, true);
  };
  const toggle = (k: string, on: boolean) =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (on) n.add(k);
      else n.delete(k);
      return n;
    });
  const snapshotEstimate = (): FrozenEstimate | null =>
    res ? freezeEstimate(res.results as never, new Date(res.checkedAt), res.zip ?? undefined) : null;
  const freeze = () => {
    const est = snapshotEstimate();
    if (!est || !Object.keys(est.lines).length)
      return setErr('Approve at least one product before freezing the estimate.');
    const r = ed.run(setFrozenEstimate(est));
    if (!r.ok) return setErr(r.error ?? 'Could not freeze the estimate.');
    setInfo(
      `Estimate frozen: ${Object.keys(est.lines).length} approved lines, ${est.totalCents === null ? 'No price' : money(est.totalCents)}. Later checks are compared with it.`,
    );
  };
  const frozen = s.doc.frozenEstimate ?? null;
  const cmp: EstimateComparison | null = frozen && res ? compareWithFrozen(frozen as FrozenEstimate, snapshotEstimate()!) : null;
  const changeOf = new Map(cmp?.lines.map((l) => [l.itemKey, l]) ?? []);
  const choiceOf = (o: Row) => ({
    productId: o.productId,
    offerId: o.offerId,
    productName: o.productName,
    ...(o.manufacturer ? { manufacturer: o.manufacturer } : {}),
    ...(o.model ? { model: o.model } : {}),
    ...(o.supplierName ? { supplierName: o.supplierName } : {}),
  });
  const approveAll = (choices: Record<string, Row>) => {
    const list = Object.entries(choices);
    const r = ed.run(approveMaterials(list.map(([itemKey, o]) => ({ itemKey, choice: choiceOf(o) }))));
    if (!r.ok) return setErr(r.error ?? 'Could not approve.');
    void run({ ...materials, ...(Object.fromEntries(list.map(([k, o]) => [k, { productId: o.productId, offerId: o.offerId }])) as never as typeof materials) }, list.map(([k]) => k));
  };
  const approve = (itemKey: string, o: Row) => {
    const r = ed.run(approveMaterial(itemKey, choiceOf(o)));
    if (!r.ok) return setErr(r.error ?? 'Could not approve.');
    void run({ ...materials, [itemKey]: { productId: o.productId, offerId: o.offerId } as never }, [itemKey]);
  };
  const unapprove = (itemKey: string) => {
    const r = ed.run(clearMaterial(itemKey));
    if (!r.ok) return setErr(r.error ?? 'Could not remove the approval.');
    const rest = { ...materials };
    delete rest[itemKey];
    void run(rest, [itemKey]);
  };

  const sum = res?.summary;
  const delivered = res
    ? deliveredCost(res.results as MatchResult[], res.terms, res.taxRate, new Date(res.checkedAt), { pickup })
    : null;
  const results: Row[] = res?.results ?? [];
  const stockIssue = (r: Row) => ['problem', 'attention'].includes(r.approved?.availability?.level ?? '');
  const shown = results.filter(
    (r) => (showAll || !['not-matchable', 'engineering'].includes(r.status)) && (!stockOnly || stockIssue(r)),
  );
  const stock = sum?.availability as Record<'ok' | 'attention' | 'problem' | 'unknown', number> | undefined;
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
            suggestion; {sum.unmatched} without a product; {sum.notMatchable} labor, measurement or engineering items).
          </span>
          {sum.withLowerPrice > 0 && (
            <span className="fine" id="matching-savings">
              {' '}
              Lower prices available for {sum.withLowerPrice} approved item{sum.withLowerPrice === 1 ? '' : 's'} (up to{' '}
              {money(sum.possibleSavingsCents)}), used only if you approve them.
            </span>
          )}
          {stock && sum.approved > 0 && (
            <span className="fine" id="matching-stock">
              {' '}
              Stock of the approved products, as last reported by the suppliers: {stock.ok} available
              {stock.problem ? `, ${stock.problem} out of stock or short` : ''}
              {stock.attention ? `, ${stock.attention} limited, special order or out of date` : ''}
              {stock.unknown ? `, ${stock.unknown} not reported` : ''}.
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
          <OrderPlans results={results as unknown as MatchResult[]} terms={res!.terms} taxRate={res!.taxRate} at={new Date(res!.checkedAt)} pickup={pickup} busy={busy} use={(p) => approveAll(p.choices as never)} />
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
          <div className="row" id="matching-selection">
            <button
              className="btn small"
              id="btn-matching-check-selected"
              disabled={busy || !selected.size || !current || (zip.length > 0 && zip.length !== 5)}
              title={current ? undefined : 'Quantities changed since the last check: check all items first.'}
              onClick={() => void checkSelected()}
            >
              Check selected{selected.size ? ` (${selected.size})` : ''}
            </button>
            {admin && (
              <label className="check fine">
                <input
                  type="checkbox"
                  id="matching-sync-first"
                  checked={syncFirst}
                  onChange={(e) => setSyncFirst(e.target.checked)}
                />{' '}
                Sync their providers first
              </label>
            )}
            {selected.size > 0 && (
              <button className="btn small ghost" id="btn-matching-select-none" onClick={() => setSelected(new Set())}>
                Clear selection
              </button>
            )}
            <span className="fine">
              {current
                ? 'Tick items to check their prices again without checking everything.'
                : 'Quantities changed since the last check: check all items first.'}
            </span>
          </div>
          {syncNote && (
            <div className="note" id="matching-sync-note">
              <b>Provider sync</b>
              <ul className="fine">
                {syncNote.split('\n').map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          <table className="qty" id="matching-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    id="matching-select-all"
                    aria-label="Select all shown items"
                    checked={shown.length > 0 && shown.every((r) => selected.has(r.itemKey))}
                    onChange={(e) =>
                      setSelected(e.target.checked ? new Set([...selected, ...shown.map((r) => r.itemKey as string)]) : new Set())
                    }
                  />
                </th>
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
                      <input
                        type="checkbox"
                        data-action="select"
                        aria-label={`Select ${r.label}`}
                        checked={selected.has(r.itemKey)}
                        onChange={(e) => toggle(r.itemKey, e.target.checked)}
                      />
                    </td>
                    <td>
                      {r.label}
                      {r.checkedAt && (
                        <div className="fine" data-role="checked-at">
                          checked again {new Date(r.checkedAt).toLocaleTimeString()}
                        </div>
                      )}
                      {reqs[r.itemKey] && (
                        <div className="fine" data-role="requirement">
                          Must meet: {requirementText(reqs[r.itemKey]!)}
                        </div>
                      )}
                      {openingUnitRequirement(r.itemKey) && (
                        <div className="fine" data-role="unit-size">
                          Size: {openingUnitRequirement(r.itemKey)!.why}
                          {reqs[r.itemKey]?.ranges?.some((x) => x.key === 'width' || x.key === 'height')
                            ? ' Your own width or height requirement replaces it.'
                            : ''}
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
                      {r.availableAlternative && (
                        <div className="fine" data-role="available-alternative">
                          In stock for the whole quantity: {r.availableAlternative.productName} from{' '}
                          {r.availableAlternative.supplierName} (
                          {r.availableAlternative.extendedCents === null
                            ? 'No price'
                            : money(r.availableAlternative.extendedCents)}
                          ; not used unless you approve it){' '}
                          <button
                            className="btn small ghost"
                            data-action="approve-available"
                            onClick={() => approve(r.itemKey, r.availableAlternative)}
                          >
                            Approve this instead
                          </button>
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
                            void run(ed.store.doc.materials ?? {}, [r.itemKey]);
                          }}
                          onSave={(req) => {
                            const x = ed.run(setMaterialRequirement(r.itemKey, req));
                            if (!x.ok) return x.error ?? 'Not saved.';
                            setEditing(null);
                            void run(ed.store.doc.materials ?? {}, [r.itemKey]);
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
            Show labor, measurement and engineering items too
          </label>{' '}
          <label className="check fine">
            <input
              type="checkbox"
              checked={stockOnly}
              onChange={(e) => setStockOnly(e.target.checked)}
              id="matching-stock-only"
            />{' '}
            Only approved products with a stock problem or warning
          </label>
        </>
      )}
    </div>
  );
}
