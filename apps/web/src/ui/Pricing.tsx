/**
 * Supplier pricing in the browser (sup-4, sup-6, cat-4): link a product to a supplier, record a
 * dated supplier quote or a user-observed price, read an offer's price history, import a
 * supplier price file (column mapping, dry-run check, then import), see a supplier's linked
 * products and import history, and compare products side by side with each supplier's current
 * price at a ZIP code.
 *
 * Every price shown carries its basis, date and source (ADR 0016); an offer without a current
 * price shows "No price". Nothing here creates prices from anything but what the user enters
 * or a file the supplier gave them. Prices of different sell units are never ranked together.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BASIS_LABEL, SELL_UNITS, dollarsToCents, parseCsv } from '@contain3r/catalog';
import { money, when, type ServerApi } from '../server';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local
/** A date input as an instant: today means "now"; another day means local noon of that day. */
export function dayToIso(d: string): string {
  return d === today() ? new Date().toISOString() : new Date(`${d}T12:00:00`).toISOString();
}
/** The end of a local day, for "valid until" dates. */
export const endOfDayIso = (d: string) => new Date(`${d}T23:59:59`).toISOString();
const errText = (r: { error?: string; detail?: unknown }) => [r.error, r.detail ? flattenDetail(r.detail).join('; ') : ''].filter(Boolean).join(' ');
function flattenDetail(d: unknown): string[] {
  if (!d || typeof d !== 'object') return [];
  const o = d as { errors?: string[]; properties?: Record<string, unknown>; items?: unknown[] };
  return [...(o.errors ?? []), ...Object.entries(o.properties ?? {}).flatMap(([k, v]) => flattenDetail(v).map((m) => `${k}: ${m}`)), ...(o.items ?? []).flatMap((v) => flattenDetail(v))];
}

function Msg({ msg, bad }: { msg: string | null; bad?: boolean }) {
  return msg ? (
    <div className={`note ${bad ? 'bad' : 'info'}`} role={bad ? 'alert' : 'status'}>
      {msg}
    </div>
  ) : null;
}

/** "$455.00 / ea — Dated supplier quote · 2026-12-12 · Q-1 · expires 2027-01-12" or "No price". */
export function PriceText({ p, unit }: { p: Row | null; unit: string }) {
  if (!p) return <b>No price</b>;
  return (
    <>
      <b>{money(p.observation.packPriceCents)}</b> / {unit} <span className="fine">— {p.description.text}</span>
      {p.observation.zip && <span className="fine"> · ZIP {p.observation.zip}</span>}
      {p.sourceLabel && (
        <span className="fine price-source" title="Chosen by the price source priority in Data sources & integrations → Settings">
          {' '}
          · used: {p.sourceLabel} (priority {p.rank}){p.alternatives?.length ? ` · ${p.alternatives.length} other current price${p.alternatives.length === 1 ? '' : 's'} not used` : ''}
        </span>
      )}
      {p.stale && <> <span className="chip partial">stale — check before buying</span></>}
    </>
  );
}

/* ------------------------------------------------------------ offers */

/** Link a product to a supplier: SKU, sell unit and an optional product page. */
export function LinkOffer({ api, productId, onDone }: { api: ServerApi; productId: string; onDone: () => Promise<void> }) {
  const [suppliers, setSuppliers] = useState<Row[]>([]);
  const [f, setF] = useState({ supplierId: '', sku: '', unit: 'ea', url: '' });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    void api.req<Row[]>('GET', 'suppliers').then((r) => {
      if (!r.ok) return;
      const list = r.data.filter((s) => s.kind !== 'data-source');
      setSuppliers(list);
      setF((x) => ({ ...x, supplierId: x.supplierId || list[0]?.id || '' }));
    });
  }, [api]);
  if (!suppliers.length) return <p className="fine">Add a supplier in the Suppliers tab to link this product to it.</p>;
  return (
    <form
      className="row"
      id="offer-link"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api.req('POST', `products/${productId}/offers`, {
          supplierId: f.supplierId,
          sellUnit: { unit: f.unit },
          ...(f.sku.trim() ? { supplierSku: f.sku.trim() } : {}),
          ...(f.url.trim() ? { url: f.url.trim() } : {}),
        });
        setMsg(r.ok ? null : errText(r));
        if (r.ok) {
          setF({ ...f, sku: '', url: '' });
          await onDone();
        }
      }}
    >
      <select className="input" style={{ width: 190 }} aria-label="Supplier" value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}>
        {suppliers.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <input className="input" style={{ width: 120 }} placeholder="Supplier SKU" aria-label="Supplier SKU" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} id="offer-sku" />
      <select className="input" style={{ width: 80 }} aria-label="Sold per" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} id="offer-unit">
        {SELL_UNITS.map((u) => (
          <option key={u}>{u}</option>
        ))}
      </select>
      <input className="input" style={{ width: 190 }} placeholder="Product page https://… (optional)" aria-label="Product page" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
      <button className="btn" type="submit" id="offer-link-submit">
        Link to supplier
      </button>
      <Msg msg={msg} bad />
    </form>
  );
}

/** One offer's price history and the form to record a quote or an observed price. */
export function OfferPrices({ api, offer, onChange }: { api: ServerApi; offer: Row; onChange: () => Promise<void> }) {
  const [hist, setHist] = useState<Row[] | null>(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => {
    const r = await api.req<Row[]>('GET', `offers/${offer.id}/prices`);
    setHist(r.ok ? r.data : []);
  }, [api, offer.id]);
  useEffect(() => void load(), [load]);
  return (
    <div className="offer-prices" data-offer={offer.id}>
      {hist && hist.length > 0 && (
        <table className="qty price-history">
          <thead>
            <tr>
              <th>Date</th>
              <th className="n">Price</th>
              <th>Basis</th>
              <th>Source</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {hist.map((h) => (
              <tr key={h.observation.id} className={h.description.state === 'current' ? '' : 'fine'}>
                <td>{h.description.observedOn}</td>
                <td className="n">
                  {money(h.observation.packPriceCents)} / {offer.sellUnit.unit}
                  {(h.observation.breaks as Row[]).map((b) => (
                    <div key={b.minPacks} className="fine">
                      {money(b.packPriceCents)} from {b.minPacks}
                    </div>
                  ))}
                </td>
                <td>
                  {h.description.label}
                  {h.observation.zip ? ` · ZIP ${h.observation.zip}` : ''}
                </td>
                <td>
                  {h.observation.source.url ? (
                    <a href={h.observation.source.url} target="_blank" rel="noopener noreferrer">
                      {h.observation.source.ref}
                    </a>
                  ) : (
                    h.observation.source.ref
                  )}
                  {h.observation.availability && <div className="fine">availability: {h.observation.availability.status}</div>}
                </td>
                <td>
                  <span className={`chip ${h.description.state === 'current' ? 'met' : 'open'}`}>{h.description.state}</span>
                  {h.observation.expiresAt && <div className="fine">until {h.observation.expiresAt.slice(0, 10)}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {hist && !hist.length && <p className="fine">No prices recorded for this supplier: No price.</p>}
      {adding ? (
        <RecordPrice
          api={api}
          offer={offer}
          onDone={async (ok) => {
            setAdding(false);
            if (ok) {
              await load();
              await onChange();
            }
          }}
        />
      ) : (
        <button className="btn ghost" onClick={() => setAdding(true)} data-action="record-price">
          Record a quote or price…
        </button>
      )}
    </div>
  );
}

function L({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

function RecordPrice({ api, offer, onDone }: { api: ServerApi; offer: Row; onDone: (ok: boolean) => Promise<void> }) {
  const [f, setF] = useState({ basis: 'quote' as 'quote' | 'user', price: '', date: today(), expires: '', reference: '', url: '', zip: '', avail: '', lead: '', delivery: '', breakQty: '', breakPrice: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const id = (k: string) => `price-${k}-${offer.id}`;
  const submit = async () => {
    const cents = dollarsToCents(f.price.trim());
    if (cents === null || cents <= 0) return setMsg('Enter the price as an amount, e.g. 455.00.');
    if (f.date > today()) return setMsg('The price date cannot be in the future.');
    if (f.basis === 'quote' && !f.expires) return setMsg('A quote needs its valid-until date (it is on the quote).');
    if (f.expires && f.expires < f.date) return setMsg('The valid-until date must be after the price date.');
    const breaks = [];
    if (f.breakQty || f.breakPrice) {
      const bq = Number(f.breakQty);
      const bc = dollarsToCents(f.breakPrice.trim());
      if (!Number.isInteger(bq) || bq < 2 || bc === null || bc <= 0) return setMsg('A quantity break needs a whole quantity of 2 or more and its price.');
      breaks.push({ minPacks: bq, packPriceCents: bc });
    }
    const body = {
      basis: f.basis,
      packPriceCents: cents,
      breaks,
      observedAt: dayToIso(f.date),
      reference: f.reference.trim(),
      ...(f.expires ? { expiresAt: endOfDayIso(f.expires) } : {}),
      ...(f.url.trim() ? { url: f.url.trim() } : {}),
      ...(f.zip.trim() ? { zip: f.zip.trim() } : {}),
      ...(f.avail ? { availability: { status: f.avail, ...(f.lead ? { leadTimeDays: Number(f.lead) } : {}) } } : {}),
      ...(f.delivery ? { delivery: { feeCents: dollarsToCents(f.delivery) ?? undefined } } : {}),
    };
    const r = await api.req('POST', `offers/${offer.id}/prices`, body);
    if (!r.ok) return setMsg(errText(r));
    await onDone(true);
  };
  return (
    <form
      className="record-price"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="row">
        <L id={id('basis')} label="What is it?">
          <select className="input" id={id('basis')} value={f.basis} onChange={set('basis')}>
            <option value="quote">{BASIS_LABEL.quote}</option>
            <option value="user">{BASIS_LABEL.user} (seen on a shelf, website or flyer)</option>
          </select>
        </L>
        <L id={id('price')} label={`Price per ${offer.sellUnit.unit} (USD)`}>
          <input className="input" style={{ width: 100 }} id={id('price')} inputMode="decimal" placeholder="0.00" value={f.price} onChange={set('price')} required />
        </L>
        <L id={id('date')} label="Price date">
          <input className="input" type="date" id={id('date')} max={today()} value={f.date} onChange={set('date')} required />
        </L>
        <L id={id('expires')} label={f.basis === 'quote' ? 'Valid until (required)' : 'Valid until (optional)'}>
          <input className="input" type="date" id={id('expires')} value={f.expires} onChange={set('expires')} required={f.basis === 'quote'} />
        </L>
      </div>
      <div className="row">
        <L id={id('reference')} label={f.basis === 'quote' ? 'Quote number or reference' : 'Where you saw it'}>
          <input className="input" style={{ width: 230 }} id={id('reference')} value={f.reference} onChange={set('reference')} required maxLength={500} />
        </L>
        <L id={id('url')} label="Link (optional)">
          <input className="input" style={{ width: 200 }} id={id('url')} placeholder="https://…" value={f.url} onChange={set('url')} />
        </L>
        <L id={id('zip')} label="ZIP (optional)">
          <input className="input" style={{ width: 70 }} id={id('zip')} inputMode="numeric" pattern="\d{5}" value={f.zip} onChange={set('zip')} />
        </L>
      </div>
      <div className="row">
        <L id={id('avail')} label="Availability (optional)">
          <select className="input" id={id('avail')} value={f.avail} onChange={set('avail')}>
            <option value="">not stated</option>
            {['in-stock', 'limited', 'out-of-stock', 'special-order', 'unknown'].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </L>
        <L id={id('lead')} label="Lead time, days">
          <input className="input" style={{ width: 60 }} id={id('lead')} inputMode="numeric" value={f.lead} onChange={set('lead')} />
        </L>
        <L id={id('delivery')} label="Delivery fee (USD)">
          <input className="input" style={{ width: 80 }} id={id('delivery')} inputMode="decimal" value={f.delivery} onChange={set('delivery')} />
        </L>
        <L id={id('breakQty')} label="Break: from qty">
          <input className="input" style={{ width: 60 }} id={id('breakQty')} inputMode="numeric" value={f.breakQty} onChange={set('breakQty')} />
        </L>
        <L id={id('breakPrice')} label="… price (USD)">
          <input className="input" style={{ width: 80 }} id={id('breakPrice')} inputMode="decimal" value={f.breakPrice} onChange={set('breakPrice')} />
        </L>
      </div>
      <Msg msg={msg} bad />
      <div className="row">
        <button className="btn" type="submit" data-action="save-price">
          Save price
        </button>
        <button className="btn ghost" type="button" onClick={() => void onDone(false)}>
          Cancel
        </button>
        <span className="fine">Saved prices are never edited or deleted; a newer price of the same kind supersedes the older one.</span>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------ price files */

const GUESS: Record<string, RegExp> = {
  sku: /^(sku|item|item ?(no|number|#)|part ?(no|number|#)?|product ?code|code)$/i,
  price: /^(price|unit ?price|cost|net|net ?price|sell ?price|each)$/i,
  effectiveDate: /^(date|effective( date)?|price ?date|as ?of)$/i,
  expires: /^(expires?|expiry|expiration( date)?|valid ?(until|thru|through|to))$/i,
  minPacks: /^(min|min ?qty|break|qty ?break|minimum)$/i,
  zip: /^(zip|zip ?code|postal ?code)$/i,
};
const MAP_FIELDS: { key: keyof typeof GUESS; label: string; required?: boolean }[] = [
  { key: 'sku', label: 'Supplier SKU column', required: true },
  { key: 'price', label: 'Price column', required: true },
  { key: 'effectiveDate', label: 'Price date column' },
  { key: 'expires', label: 'Valid-until column' },
  { key: 'minPacks', label: 'Minimum quantity column' },
  { key: 'zip', label: 'ZIP column' },
];
/** Header of a CSV text and a first guess at which column holds what. */
export function guessMapping(text: string): { header: string[]; mapping: Record<string, string> } {
  const firstLines = text.split(/\r?\n/).slice(0, 2).join('\n');
  const header = (parseCsv(firstLines)[0] ?? []).map((h) => h.trim()).filter(Boolean);
  const mapping: Record<string, string> = {};
  for (const [k, re] of Object.entries(GUESS)) {
    const h = header.find((x) => re.test(x));
    if (h) mapping[k] = h;
  }
  return { header, mapping };
}

export function PriceFileImport({ api, supplierId, onDone }: { api: ServerApi; supplierId: string; onDone: () => void }) {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [expires, setExpires] = useState('');
  const [check, setCheck] = useState<{ key: string; rows: number; accepted: number; errors: Row[] } | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const header = useMemo(() => guessMapping(text).header, [text]);
  const takeText = (t: string) => {
    setText(t);
    setMapping(guessMapping(t).mapping);
    setCheck(null);
    setMsg(null);
  };
  const body = (dryRun: boolean) => ({
    text,
    sourceName: sourceName.trim(),
    mapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)),
    ...(expires ? { defaultExpiresAt: endOfDayIso(expires) } : {}),
    dryRun,
  });
  const key = JSON.stringify(body(false));
  const run = async (dryRun: boolean) => {
    if (!sourceName.trim()) return setMsg({ text: 'Name the source, e.g. "ABC Supply price sheet, December 2026".', bad: true });
    if (!mapping.sku || !mapping.price) return setMsg({ text: 'Choose the SKU and price columns.', bad: true });
    const r = await api.req<Row>('POST', `suppliers/${supplierId}/price-file`, body(dryRun));
    if (!r.ok) return setMsg({ text: errText(r), bad: true });
    if (dryRun) {
      setCheck({ key, rows: r.data.rows, accepted: r.data.accepted, errors: r.data.errors });
      setMsg(null);
    } else {
      setMsg({ text: `Imported: ${r.data.accepted} of ${r.data.rows} rows priced${r.data.errors.length ? `, ${r.data.errors.length} rejected (listed in the import history)` : ''}.`, bad: false });
      setText('');
      setFileName('');
      setCheck(null);
      onDone();
    }
  };
  return (
    <div className="price-file" id="price-file">
      <h4>Import a price file</h4>
      <p className="fine">
        A CSV the supplier gave you (price sheet, contractor price list). Rows are matched to products already linked to this supplier by SKU; a price file never creates products.
        Prices are recorded as “{BASIS_LABEL.catalog}” with this file as the source.
      </p>
      <div className="row">
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          aria-label="Price file"
          id="price-file-input"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > 8 * 1024 * 1024) return setMsg({ text: 'The file is larger than 8 MB.', bad: true });
            setFileName(file.name);
            if (!sourceName) setSourceName(file.name);
            takeText(await file.text());
          }}
        />
        <span className="fine">or paste it below</span>
      </div>
      <textarea className="input" rows={4} style={{ width: '100%', fontFamily: 'monospace' }} aria-label="Price file text" id="price-file-text" value={text} onChange={(e) => takeText(e.target.value)} placeholder="SKU,Price,Date" />
      {header.length > 0 && (
        <>
          <div className="row">
            <div className="field">
              <label htmlFor="price-file-source">Source name</label>
              <input className="input" style={{ width: 280 }} id="price-file-source" value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder={fileName || 'Supplier price sheet, month year'} />
            </div>
            <div className="field">
              <label htmlFor="price-file-expires">Valid until, if the file does not say (optional)</label>
              <input className="input" type="date" id="price-file-expires" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </div>
          </div>
          <div className="row">
            {MAP_FIELDS.map((m) => (
              <div className="field" key={m.key}>
                <label htmlFor={`price-map-${m.key}`}>{m.label}</label>
                <select className="input" id={`price-map-${m.key}`} value={mapping[m.key] ?? ''} onChange={(e) => setMapping({ ...mapping, [m.key]: e.target.value })}>
                  <option value="">{m.required ? 'choose…' : 'none'}</option>
                  {header.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="row">
            <button className="btn ghost" id="price-file-check" onClick={() => void run(true)}>
              Check file
            </button>
            <button className="btn" id="price-file-import" disabled={!check || check.key !== key || check.accepted === 0} onClick={() => void run(false)}>
              Import {check && check.key === key ? `${check.accepted} prices` : ''}
            </button>
            {!check && <span className="fine">Check the file first; nothing is saved by a check.</span>}
          </div>
        </>
      )}
      {check && check.key === key && (
        <div id="price-file-result">
          <p>
            <b>{check.rows}</b> rows: <b>{check.accepted}</b> will be priced, <b>{check.errors.length}</b> rejected.
          </p>
          {check.errors.length > 0 && <RowErrors errors={check.errors} />}
        </div>
      )}
      {msg && <Msg msg={msg.text} bad={msg.bad} />}
    </div>
  );
}

function RowErrors({ errors }: { errors: Row[] }) {
  return (
    <table className="qty row-errors">
      <thead>
        <tr>
          <th className="n">Row</th>
          <th>Why it was rejected</th>
        </tr>
      </thead>
      <tbody>
        {errors.slice(0, 100).map((e) => (
          <tr key={e.row}>
            <td className="n">{e.row}</td>
            <td>{e.message}</td>
          </tr>
        ))}
        {errors.length > 100 && (
          <tr>
            <td colSpan={2} className="fine">
              … and {errors.length - 100} more
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export function ImportHistory({ api, supplierId, version }: { api: ServerApi; supplierId: string; version: number }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    void api.req<Row[]>('GET', `suppliers/${supplierId}/imports`).then((r) => setRows(r.ok ? r.data : []));
  }, [api, supplierId, version]);
  if (!rows?.length) return null;
  return (
    <>
      <h4>Import history</h4>
      <table className="qty" id="import-history">
        <thead>
          <tr>
            <th>When</th>
            <th>Source</th>
            <th>By</th>
            <th className="n">Rows</th>
            <th className="n">Priced</th>
            <th className="n">Rejected</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id} className="area-row" onClick={() => setOpen(open === b.id ? null : b.id)} title={`SHA-256 ${b.file_sha256}`}>
              <td>{when(b.imported_at)}</td>
              <td>{b.source_name}</td>
              <td>{b.imported_by_name ?? '—'}</td>
              <td className="n">{b.rows}</td>
              <td className="n">{b.accepted}</td>
              <td className={`n ${b.errors.length ? 'bad' : ''}`}>{b.errors.length ? <button className="linklike">{b.errors.length}</button> : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {open && rows.find((b) => b.id === open)?.errors.length > 0 && <RowErrors errors={rows.find((b) => b.id === open)!.errors} />}
    </>
  );
}

/** Products linked to a supplier, with their current price at a ZIP or "No price". */
export function SupplierOffers({ api, supplierId, version }: { api: ServerApi; supplierId: string; version: number }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [zip, setZip] = useState('');
  useEffect(() => {
    if (zip && !/^\d{5}$/.test(zip)) return;
    void api.req<Row[]>('GET', `suppliers/${supplierId}/offers${zip ? `?zip=${zip}` : ''}`).then((r) => setRows(r.ok ? r.data : []));
  }, [api, supplierId, version, zip]);
  if (!rows) return null;
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h4>Linked products ({rows.length})</h4>
        <input className="input" style={{ width: 90 }} placeholder="ZIP" aria-label="Prices for ZIP" inputMode="numeric" value={zip} onChange={(e) => setZip(e.target.value.trim())} />
      </div>
      {rows.length ? (
        <table className="qty" id="supplier-offers">
          <thead>
            <tr>
              <th>SKU</th>
              <th>Product</th>
              <th>Current price</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.offer.id}>
                <td>{o.offer.supplierSku ?? '—'}</td>
                <td>
                  {o.manufacturer} {o.model ?? ''} <span className="fine">{o.productName}</span>
                  {o.synthetic && <span className="fine"> (synthetic test record)</span>}
                </td>
                <td>
                  <PriceText p={o.price} unit={o.offer.sellUnit.unit} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="fine">No products are linked to this supplier yet. Link them from a product in the Catalog tab (by its supplier SKU) before importing a price file.</p>
      )}
    </>
  );
}

/* ------------------------------------------------------------ comparison */

/** Lowest current price per sell unit among a product's offers. */
export function lowestBySellUnit(offers: Row[]): Map<string, Row> {
  const best = new Map<string, Row>();
  for (const o of offers) {
    if (!o.price) continue;
    const u = o.offer.sellUnit.unit as string;
    const b = best.get(u);
    if (!b || o.price.observation.packPriceCents < b.price.observation.packPriceCents) best.set(u, o);
  }
  return best;
}

const specCell = (specs: Row[], key: string) => {
  const vals = specs.filter((s) => s.key === key);
  return vals.length ? vals.map((s) => `${String(s.value)}${s.unit ? ` ${s.unit}` : ''}`).join(' / ') : '—';
};

export function Compare({ api, ids, onClose }: { api: ServerApi; ids: string[]; onClose: () => void }) {
  const [zip, setZip] = useState('');
  const [items, setItems] = useState<Row[] | null>(null);
  useEffect(() => {
    if (zip && !/^\d{5}$/.test(zip)) return;
    void Promise.all(ids.map((id) => api.req<Row>('GET', `products/${id}${zip ? `?zip=${zip}` : ''}`))).then((rs) => setItems(rs.filter((r) => r.ok).map((r) => r.data)));
  }, [api, ids, zip]);
  if (!items) return <p>Loading…</p>;
  const specKeys = [...new Set(items.flatMap((p) => (p.record.specs as Row[]).map((s) => s.key as string)))].sort();
  const suppliers = [...new Map(items.flatMap((p) => (p.offers as Row[]).map((o) => [o.offer.supplierId, o.supplierName] as const))).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const lows = items.map((p) => lowestBySellUnit(p.offers));
  // only products sold in the same unit are ranked against each other
  const units = new Set(lows.flatMap((m) => [...m.keys()]));
  const cheapest = new Map<string, number>();
  for (const u of units) {
    const priced = lows.map((m) => m.get(u)?.price.observation.packPriceCents as number | undefined).filter((c): c is number => c !== undefined);
    if (priced.length > 1) cheapest.set(u, Math.min(...priced));
  }
  return (
    <div className="supplier-detail" id="compare">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h4>Compare {items.length} products</h4>
        <div className="row">
          <input className="input" style={{ width: 90 }} placeholder="ZIP" aria-label="Compare prices for ZIP" inputMode="numeric" value={zip} onChange={(e) => setZip(e.target.value.trim())} id="compare-zip" />
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="qty compare-table">
          <thead>
            <tr>
              <th></th>
              {items.map((p) => (
                <th key={p.id}>
                  {p.record.manufacturer} {p.record.model ?? ''}
                  <div className="fine">{p.record.name}</div>
                  {p.synthetic && <div className="fine">synthetic test record</div>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Category</td>
              {items.map((p) => (
                <td key={p.id}>{p.record.category}</td>
              ))}
            </tr>
            <tr>
              <td>Data level</td>
              {items.map((p) => (
                <td key={p.id}>{p.level}</td>
              ))}
            </tr>
            {specKeys.map((k) => (
              <tr key={k}>
                <td>{k}</td>
                {items.map((p) => (
                  <td key={p.id}>{specCell(p.record.specs, k)}</td>
                ))}
              </tr>
            ))}
            <tr className="compare-section">
              <td colSpan={items.length + 1}>
                <b>Supplier prices{zip ? ` for ZIP ${zip}` : ''}</b>
              </td>
            </tr>
            {suppliers.map(([sid, name]) => (
              <tr key={sid} data-supplier={sid}>
                <td>{name}</td>
                {items.map((p) => {
                  const o = (p.offers as Row[]).find((x) => x.offer.supplierId === sid);
                  return <td key={p.id}>{o ? <PriceText p={o.price} unit={o.offer.sellUnit.unit} /> : <span className="fine">not sold here</span>}</td>;
                })}
              </tr>
            ))}
            {!suppliers.length && (
              <tr>
                <td colSpan={items.length + 1} className="fine">
                  None of these products is linked to a supplier: No price.
                </td>
              </tr>
            )}
            <tr className="compare-lowest">
              <td>Lowest current price</td>
              {items.map((p, i) => (
                <td key={p.id}>
                  {lows[i]!.size ? (
                    [...lows[i]!.entries()].map(([u, o]) => (
                      <div key={u} className={cheapest.get(u) === o.price.observation.packPriceCents ? 'lowest' : ''}>
                        <b>{money(o.price.observation.packPriceCents)}</b> / {u} <span className="fine">
                          at {o.supplierName} — {o.price.description.text}
                        </span>
                        {cheapest.get(u) === o.price.observation.packPriceCents && <span className="chip met">lowest</span>}
                      </div>
                    ))
                  ) : (
                    <b>No price</b>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="fine">
        Products are ranked only against products sold in the same unit; check pack contents and specifications before treating them as equivalent. Delivery and tax are not
        included here.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------ delivery terms */

/** "$75.00 delivery, free over $1,000.00, minimum order $100.00, 2 days; delivery taxed — Branch phone call, 2026-12-15" */
export function termsText(t: Row): string {
  const parts = [`${money(t.feeCents)} delivery`];
  if (t.freeOverCents !== undefined) parts.push(`free over ${money(t.freeOverCents)}`);
  if (t.minOrderCents !== undefined) parts.push(`minimum order ${money(t.minOrderCents)}`);
  if (t.leadTimeDays !== undefined) parts.push(`${t.leadTimeDays} days lead time`);
  parts.push(t.taxDelivery ? 'delivery taxed' : 'delivery not taxed');
  return `${parts.join(', ')} — ${t.basis === 'quote' ? 'quoted' : 'noted'}: ${t.reference}, ${String(t.observedAt).slice(0, 10)}${t.expiresAt ? `, valid until ${String(t.expiresAt).slice(0, 10)}` : ''}`;
}

/** A supplier's delivery terms: shown to everyone, edited by administrators. Used for delivered cost. */
export function DeliveryTerms({ api, admin, supplier, onChange }: { api: ServerApi; admin: boolean; supplier: Row; onChange: () => Promise<void> }) {
  const t = supplier.delivery_terms as Row | null;
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [f, setF] = useState({ fee: '', freeOver: '', minOrder: '', lead: '', taxDelivery: false, basis: 'user' as 'user' | 'quote', reference: '', date: today(), expires: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const money$ = (v: string, label: string, required = false): number | undefined | false => {
    if (!v.trim()) return required ? (setMsg(`${label} is required (enter 0 for free delivery).`), false) : undefined;
    const c = dollarsToCents(v);
    if (c === null) return (setMsg(`${label}: enter an amount such as 75.00.`), false);
    return c;
  };
  const save = async () => {
    setMsg(null);
    const fee = money$(f.fee, 'Delivery fee', true);
    const freeOver = money$(f.freeOver, 'Free over');
    const minOrder = money$(f.minOrder, 'Minimum order');
    if (fee === false || freeOver === false || minOrder === false) return;
    if (!f.reference.trim()) return setMsg('Say where the terms come from (quote number, web page, phone call).');
    if (f.basis === 'quote' && !f.expires) return setMsg('Quoted terms need their valid-until date.');
    const terms = {
      feeCents: fee,
      ...(freeOver !== undefined ? { freeOverCents: freeOver } : {}),
      ...(minOrder !== undefined ? { minOrderCents: minOrder } : {}),
      ...(f.lead.trim() ? { leadTimeDays: Number(f.lead) } : {}),
      taxDelivery: f.taxDelivery,
      basis: f.basis,
      reference: f.reference.trim(),
      observedAt: dayToIso(f.date),
      ...(f.expires ? { expiresAt: endOfDayIso(f.expires) } : {}),
    };
    const r = await api.req('PUT', `suppliers/${supplier.id}/delivery-terms`, { terms });
    if (!r.ok) return setMsg(errText(r));
    setOpen(false);
    await onChange();
  };
  const clear = async () => {
    const r = await api.req('PUT', `suppliers/${supplier.id}/delivery-terms`, { terms: null });
    if (!r.ok) return setMsg(errText(r));
    await onChange();
  };
  const id = (k: string) => `dt-${k}`;
  return (
    <div className="ds-section" id="delivery-terms">
      <h4>Delivery terms</h4>
      <p className={t ? '' : 'fine'} id="delivery-terms-text">
        {t ? termsText(t) : 'No delivery terms recorded: delivered cost stays open for this supplier.'}
      </p>
      {admin && !open && (
        <div className="row">
          <button className="btn small" id="dt-edit" onClick={() => setOpen(true)}>
            {t ? 'Change delivery terms…' : 'Record delivery terms…'}
          </button>
          {t && (
            <button className="btn small ghost" id="dt-clear" onClick={() => void clear()}>
              Remove
            </button>
          )}
        </div>
      )}
      {admin && open && (
        <div className="price-form" id="dt-form">
          <div className="ds-grid">
            <L id={id('fee')} label="Delivery fee ($)">
              <input className="input" id={id('fee')} value={f.fee} onChange={set('fee')} inputMode="decimal" />
            </L>
            <L id={id('free')} label="Free over ($, optional)">
              <input className="input" id={id('free')} value={f.freeOver} onChange={set('freeOver')} inputMode="decimal" />
            </L>
            <L id={id('min')} label="Minimum order ($, optional)">
              <input className="input" id={id('min')} value={f.minOrder} onChange={set('minOrder')} inputMode="decimal" />
            </L>
            <L id={id('lead')} label="Lead time (days, optional)">
              <input className="input" id={id('lead')} type="number" min={0} max={365} value={f.lead} onChange={set('lead')} />
            </L>
            <L id={id('basis')} label="Where from">
              <select className="input" id={id('basis')} value={f.basis} onChange={set('basis')}>
                <option value="user">Noted (web page, phone call, counter)</option>
                <option value="quote">Written quote</option>
              </select>
            </L>
            <L id={id('ref')} label="Reference">
              <input className="input" id={id('ref')} value={f.reference} onChange={set('reference')} placeholder="quote number, page, or who you spoke to" />
            </L>
            <L id={id('date')} label="Date">
              <input className="input" id={id('date')} type="date" value={f.date} onChange={set('date')} />
            </L>
            <L id={id('expires')} label={f.basis === 'quote' ? 'Valid until (required)' : 'Valid until (optional)'}>
              <input className="input" id={id('expires')} type="date" value={f.expires} onChange={set('expires')} />
            </L>
          </div>
          <label className="check">
            <input type="checkbox" id={id('tax')} checked={f.taxDelivery} onChange={(e) => setF({ ...f, taxDelivery: e.target.checked })} /> The supplier charges sales tax on delivery
          </label>
          <div className="row">
            <button className="btn small primary" id="dt-save" onClick={() => void save()}>
              Save delivery terms
            </button>
            <button className="btn small ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {msg && (
        <div className="note bad" role="alert">
          {msg}
        </div>
      )}
    </div>
  );
}
