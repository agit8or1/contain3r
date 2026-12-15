/**
 * Products and prices for the takeoff (material matching). The server suggests catalog products
 * for each takeoff item with packs and prices chosen by the price-source priority; the user
 * approves a product (an undoable edit saved in the design). Only approved products are priced
 * in the total; suggestions are never counted, and a missing price is "No price", never zero.
 */
import { useState } from 'react';
import { approveMaterial, clearMaterial } from '@contain3r/editor-core';
import { money } from '../server';
import { fmtQty } from './Takeoff';
import { useApi } from './Server';
import { useEditor, useStore, useUi } from './hooks';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const STATUS: Record<string, string> = {
  approved: 'approved',
  'approved-problem': 'approved — check',
  suggested: 'suggestion',
  'no-priced-candidate': 'No price',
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
        {o.packs !== null ? `${o.packs} × ${o.sellUnit}` : `cannot convert ${unit} into ${o.sellUnit}`}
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
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const t = derived.takeoff2;
  const run = async (approved = materials) => {
    if (!api) return;
    setBusy(true);
    setErr(null);
    const items = t.items
      .filter((i) => i.withWaste > 0)
      .map((i) => ({
        itemKey: i.itemKey,
        label: i.label.slice(0, 300),
        unit: i.unit,
        quantity: i.withWaste,
        confidence: i.confidence,
      }));
    const r = await api.req<Row>('POST', 'matching', {
      items,
      approved: Object.fromEntries(
        Object.entries(approved).map(([k, v]) => [k, { productId: v.productId, offerId: v.offerId }]),
      ),
      ...(zip ? { zip } : {}),
    });
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? 'Matching failed.');
    setRes(r.data);
  };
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
      {sum && (
        <p id="matching-summary">
          <b>Approved products: {sum.approvedTotalCents === null ? 'No price' : money(sum.approvedTotalCents)}</b>{' '}
          <span className="fine">
            ({sum.priced} of {sum.approved} approved items priced
            {sum.approvedUnpriced ? `, ${sum.approvedUnpriced} without a usable price` : ''}; {sum.suggested} with a
            suggestion; {sum.unmatched} without a product; {sum.notMatchable} labour, measurement or engineering items).
            Delivery and tax not included.
          </span>
        </p>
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
                      <div className="fine">
                        <span
                          className={`chip ${r.status === 'approved' ? 'met' : r.status === 'suggested' ? 'open' : 'partial'}`}
                        >
                          {STATUS[r.status] ?? r.status}
                        </span>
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
                      </div>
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
