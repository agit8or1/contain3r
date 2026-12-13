/**
 * Choose a door or window from the server catalog for an opening (C2). Lists products whose
 * published size fits the opening (exact fits first), with each record's data level and source.
 * The chosen record's sourced values are copied into the design as a snapshot (ProductRef);
 * the opening is never resized. Without a server or sign-in it says so and changes nothing.
 */
import { useCallback, useEffect, useState } from 'react';
import { numericSpec, type Product } from '@contain3r/catalog';
import type { ProductRef } from '@contain3r/model/v4';
import { useApi } from './Server';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const mm = (p: Product, key: string) => {
  const v = numericSpec(p, key, 'mm');
  return v && 'value' in v ? Math.round(v.value * 10) / 10 : null;
};

/** The design-side snapshot of a catalog record: only sourced values, nothing filled in. */
export function refFromRecord(id: string, p: Product): ProductRef {
  const src = [p.verification.source.ref, p.verification.source.url].filter(Boolean).join(' — ');
  const ro = [mm(p, 'rough-opening-width'), mm(p, 'rough-opening-height')];
  const unit = [mm(p, 'width'), mm(p, 'height')];
  return {
    productId: id,
    category: p.category,
    manufacturer: p.manufacturer,
    ...(p.model ? { model: p.model } : {}),
    name: p.name,
    level: p.verification.level,
    source: `Catalog: ${src}`.slice(0, 500),
    ...(ro[0] && ro[1] ? { roughOpening: { widthMm: ro[0], heightMm: ro[1], source: src.slice(0, 300) } } : {}),
    ...(unit[0] && unit[1] ? { unitSize: { widthMm: unit[0], heightMm: unit[1], source: src.slice(0, 300) } } : {}),
    ...(p.synthetic ? { synthetic: true as const } : {}),
  };
}

export function CatalogPicker({ kind, widthMm, heightMm, onChoose, onCancel }: { kind: 'door' | 'window'; widthMm: number; heightMm: number; onChoose: (ref: ProductRef) => void; onCancel: () => void }) {
  const api = useApi();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [onlyFit, setOnlyFit] = useState(true);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const category = kind === 'door' ? 'doors' : 'windows';
  const load = useCallback(async () => {
    if (!api) return;
    const qs = new URLSearchParams({ category, limit: '40', ...(q.trim() ? { q: q.trim() } : {}), ...(onlyFit ? { fits: `${Math.round(widthMm)}x${Math.round(heightMm)}` } : {}) });
    const r = await api.req<Row[]>('GET', `products?${qs}`);
    if (r.status === 401) setMsg('Sign in under File → Server, suppliers and catalog to use the shared catalog.');
    else if (!r.ok) setMsg(r.error ?? 'The catalog could not be searched.');
    else setMsg(null);
    setRows(r.ok ? r.data : []);
  }, [api, category, onlyFit, q, widthMm, heightMm]);
  useEffect(() => void load(), [load]);
  if (!api) return <div className="note warn" id="catalog-none">No catalog server is connected; enter the product from its data sheet instead.</div>;
  const choose = async (id: string) => {
    const r = await api.req<Row>('GET', `products/${id}`);
    if (!r.ok) return setMsg(r.error ?? 'Could not read the product.');
    onChoose(refFromRecord(id, r.data.record as Product));
  };
  return (
    <div id="catalog-picker">
      <div className="row">
        <input className="input" style={{ width: 150 }} placeholder="Search" aria-label="Search catalog" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <label className="fine">
          <input type="checkbox" checked={onlyFit} onChange={(e) => setOnlyFit(e.target.checked)} id="catalog-only-fit" /> only sizes that fit
        </label>
      </div>
      <p className="fine">
        Opening {Math.round(widthMm)} × {Math.round(heightMm)} mm. Products without a published size are shown only when “only sizes that fit” is off.
      </p>
      {msg && <div className="note warn">{msg}</div>}
      {rows && rows.length === 0 && !msg && <p className="fine" id="catalog-empty">No catalog {category} {onlyFit ? 'fit this opening' : 'found'}. Nothing is invented: add one from its data sheet.</p>}
      {rows?.map((p) => (
        <div key={p.id} className="catalog-row">
          <div>
            <b>{p.manufacturer}</b> {p.model ?? ''} — {p.name}
            {p.synthetic && <span className="fine"> (synthetic test record)</span>}
          </div>
          <div className="fine">
            {p.level}
            {p.fit ? ` · ${p.fit.status === 'fits' ? 'fits' : 'smaller than the opening'}: ${p.fit.message}` : ''}
          </div>
          <button type="button" className="btn small" onClick={() => void choose(p.id)}>
            Choose
          </button>
        </div>
      ))}
      <button type="button" className="btn small" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
