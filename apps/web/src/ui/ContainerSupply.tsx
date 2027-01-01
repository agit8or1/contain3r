/** What each kind of container was offered for, with the work to make it ready. An empty field is not known; 0 is nothing to pay. */
import { useState } from 'react';
import {
  PREP_ITEMS, PREP_ITEM_IDS, SUPPLY_KINDS, SUPPLY_KIND_IDS, SUPPLY_LIMITS, supplyAdvice, supplyRoomText, supplySizeLabel, supplyTotals,
  type PrepItem, type SupplyKind, type SupplyOffer, type SupplySize,
} from '@contain3r/model/v4';
import { CONTAINER_PRICES, CONTAINER_PRICES_READ } from '@contain3r/reports';
import { chooseSupply, setSupplyOffer } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

const usd = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

export function ContainerSupplySection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [kind, setKind] = useState<SupplyKind>(doc.containerSupply?.chosen ?? 'one-trip');
  const [err, setErr] = useState<string | null>(null);
  const specs = Object.values(doc.entities).flatMap((e): SupplySize[] => (e.kind === 'container' ? [e.spec] : []));
  if (!specs.length) return null;
  const s = doc.containerSupply;
  const o: SupplyOffer = s?.offers[kind] ?? {};
  const totals = supplyTotals(s, specs);
  const run = (m: ReturnType<typeof setSupplyOffer>) => {
    const r = ed.run(m);
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const save = (next: SupplyOffer) => run(setSupplyOffer(kind, Object.keys(next).length ? next : null));
  const without = <T extends object>(x: T, k: keyof T): T => {
    const { [k]: _old, ...rest } = x;
    void _old;
    return rest as T;
  };
  const inGroup = (group: 'buy' | 'prep', k: SupplySize | PrepItem, cents: number | undefined) => {
    const was = { ...(o[group] as Record<string, number> | undefined) };
    const next = cents === undefined ? without(was, k) : { ...was, [k]: cents };
    save(Object.keys(next).length ? { ...o, [group]: next } : without(o, group));
  };
  const field = (label: string, now: number | undefined, set: (cents: number | undefined) => void) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0' }} key={`${kind}|${label}`}>
      <span style={{ flex: 1 }}>{label}</span>$
      <input
        type="number"
        min={0}
        step="any"
        style={{ width: 90 }}
        aria-label={`${label}, dollars for each container`}
        placeholder="not known"
        key={now ?? 'none'}
        defaultValue={now === undefined ? '' : now / 100}
        onBlur={(e) => {
          const v = e.target.value.trim();
          const cents = v === '' ? undefined : Math.round(Number(v) * 100);
          if (cents !== now) set(cents);
        }}
      />
    </label>
  );
  return (
    <div className="section" id="container-supply">
      <h2>Kinds of container</h2>
      <p className="fine">Enter what you were offered, for one container. Leave a field empty while you do not know it; enter 0 when there is nothing to pay. Where a published price for the condition could be read, you can start from it. Transport already in the price is 0 here.</p>
      <label>
        Kind{' '}
        <select aria-label="Kind of container to enter" value={kind} onChange={(e) => setKind(e.target.value as SupplyKind)}>
          {SUPPLY_KIND_IDS.map((k) => (
            <option key={k} value={k}>
              {SUPPLY_KINDS[k]}
            </option>
          ))}
        </select>
      </label>
      {[...new Set(specs)].map((x) => {
        const seen = x === 'custom' ? undefined : CONTAINER_PRICES[kind]?.[x];
        return (
          <div key={x}>
            {field(`Price, ${supplySizeLabel(x)}`, o.buy?.[x], (c) => inGroup('buy', x, c))}
            {seen && o.buy?.[x] === undefined && (
              <p className="fine" data-published={x}>
                Published: ${seen.low.toLocaleString('en-US')} to ${seen.high.toLocaleString('en-US')} without transport. {seen.from}.{' '}
                <button className="btn small" onClick={() => save({ ...o, buy: { ...o.buy, [x]: seen.mid * 100 }, from: o.from ?? `Published, read ${CONTAINER_PRICES_READ}: ${seen.from}` })}>
                  Use ${seen.mid.toLocaleString('en-US')}
                </button>
              </p>
            )}
          </div>
        );
      })}
      {field('Transport', o.transportCents, (c) => save(c === undefined ? without(o, 'transportCents') : { ...o, transportCents: c }))}
      {PREP_ITEM_IDS.map((k) => field(PREP_ITEMS[k], o.prep?.[k], (c) => inGroup('prep', k, c)))}
      <label>
        Offered by, and when{' '}
        <input
          aria-label="Offered by, and when"
          maxLength={SUPPLY_LIMITS.text}
          key={`${kind}|${o.from ?? ''}`}
          defaultValue={o.from ?? ''}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v !== (o.from ?? '')) save(v ? { ...o, from: v } : without(o, 'from'));
          }}
        />
      </label>
      {totals.length > 0 && (
        <>
          <table className="qty" id="supply-compare">
            <thead>
              <tr>
                <th>{specs.length === 1 ? 'For the container' : `For all ${specs.length} containers`}</th>
                <th>Buying</th>
                <th>Transport</th>
                <th>Making ready</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {totals.map((t) => (
                <tr key={t.kind} data-kind={t.kind} data-complete={!t.unknown.length}>
                  <td>
                    {t.label}
                    {t.unknown.length > 0 && <div className="fine">{t.unknown.length} not known</div>}
                  </td>
                  <td className="n">{usd(t.buyCents)}</td>
                  <td className="n">{usd(t.transportCents)}</td>
                  <td className="n">{usd(t.prepCents)}</td>
                  <td className="n">
                    {t.unknown.length ? 'at least ' : ''}
                    {usd(t.totalCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p data-role="supply-advice">{supplyAdvice(totals)}</p>
          {supplyRoomText(totals, specs.length).map((t) => (
            <p key={t} data-role="supply-room">{t}</p>
          ))}
          <label>
            The estimate in the build plans counts with{' '}
            <select aria-label="Kind of container in the estimate" value={s?.chosen ?? ''} onChange={(e) => run(chooseSupply((e.target.value || null) as SupplyKind | null))}>
              <option value="">the averages of the program</option>
              {totals.map((t) => (
                <option key={t.kind} value={t.kind}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
