/**
 * AI price check (owner request 2026-12-18, ADR 0024): after a Products and prices check, send the
 * checked lines (takeoff label, quantity, the chosen product, supplier, pack price and date) to the
 * AI provider an administrator connected, and show what it suggests: prices that look odd or out
 * of date, units or packs that look wrong, supplier pages to look at. Everything shown is
 * "AI-suggested — not verified"; nothing is changed, priced or approved here. A suggested page
 * can be opened, or read with the product-page import, where a person reviews and records it.
 */
import { useEffect, useState } from 'react';
import { money } from '../server';
import { useMatching } from '../matchingStore';
import { UrlImport } from './DataSources';
import { useApi } from './Server';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const KIND_LABEL: Record<string, string> = {
  'odd-price': 'Price looks odd',
  'stale-price': 'Price may be out of date',
  'unit-or-pack': 'Unit or pack to check',
  'missing-price': 'No price',
  'supplier-page': 'Supplier page to look at',
};

const MAX_LINES = 150;

/** The lines sent: each checked item with the product the matching chose (approved, else recommended). */
export function reviewLines(results: readonly Row[]): Row[] {
  return results
    .filter((r) => r.status !== 'not-matchable' && r.status !== 'engineering')
    .slice(0, MAX_LINES)
    .map((r) => {
      const o = r.approved ?? r.recommended ?? null;
      return {
        itemKey: r.itemKey,
        label: String(r.label).slice(0, 300),
        unit: String(r.unit),
        quantity: r.quantity,
        ...(o
          ? {
              product: String(o.productName ?? '').slice(0, 300) || undefined,
              ...(o.manufacturer ? { manufacturer: String(o.manufacturer).slice(0, 200) } : {}),
              ...(o.model ? { model: String(o.model).slice(0, 120) } : {}),
              ...(o.supplierName ? { supplier: String(o.supplierName).slice(0, 200) } : {}),
              ...(o.sellUnit ? { sellUnit: String(o.sellUnit).slice(0, 40) } : {}),
              packPriceCents: o.packPriceCents ?? null,
              extendedCents: o.extendedCents ?? null,
              ...(o.price ? { priceBasis: String(o.price.basis).slice(0, 40), observedAt: String(o.price.observedAt).slice(0, 40) } : {}),
            }
          : { packPriceCents: null }),
      };
    });
}

export function AiPriceCheckSection() {
  const api = useApi();
  const res = useMatching() as Row | null;
  const [status, setStatus] = useState<Row | null>(null);
  const [provider, setProvider] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  useEffect(() => {
    if (!api) return;
    let live = true;
    void api.req<Row>('GET', 'ai/status').then((r) => {
      if (!live || !r.ok) return;
      setStatus(r.data);
      setProvider(r.data.providers?.[0]?.key ?? '');
    });
    return () => {
      live = false;
    };
  }, [api]);
  if (!api || !status) return null;
  const lines = res ? reviewLines(res.results ?? []) : [];
  const chosen = (status.providers as Row[]).find((p) => p.key === provider);
  const run = async () => {
    setBusy(true);
    setErr(null);
    const r = await api.req<Row>('POST', 'ai/price-review', { consent: true, provider, lines, ...(res?.zip ? { zip: res.zip } : {}) });
    setBusy(false);
    setAgree(false);
    if (!r.ok) return setErr(r.error ?? 'The AI price check failed.');
    if (!r.data.ok) return setErr(r.data.message);
    setOut(r.data);
  };
  const labelOf = new Map(lines.map((l) => [l.itemKey, l.label]));
  return (
    <div className="section" id="ai-price-check">
      <h2>AI price check</h2>
      {!status.available ? (
        <p className="fine" id="ai-unavailable">
          {status.reason} AI is optional: everything else works without it.
        </p>
      ) : !res ? (
        <p className="fine">Run “Find products and prices” first; the AI then checks the prices it found.</p>
      ) : (
        <>
          <p className="fine">
            An AI model looks over the prices found above and points out what may need a second look. It only suggests: it never sets, records or approves a price, and its suggestions are labelled{' '}
            <b>AI-suggested — not verified</b>.
          </p>
          <div className="row">
            {status.providers.length > 1 && (
              <label>
                Provider{' '}
                <select className="input" value={provider} onChange={(e) => setProvider(e.target.value)} id="ai-provider">
                  {(status.providers as Row[]).map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label className="check" id="ai-consent-label">
            <input type="checkbox" id="ai-consent" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> Send {lines.length} line{lines.length === 1 ? '' : 's'} (item, quantity, product, supplier, price and its date{res.zip ? `, ZIP ${res.zip}` : ''}) to{' '}
            <b>{chosen?.name ?? 'the AI provider'}</b>
            {chosen?.model ? ` (${chosen.model})` : ''}. Nothing else from the design is sent.{' '}
            {chosen?.local ? 'It runs on your own server.' : chosen?.paid ? 'This is one paid request, counted against the budget an administrator set.' : ''}
          </label>
          <div className="row">
            <button className="btn small primary" id="btn-ai-check" disabled={!agree || busy || !lines.length || !provider} onClick={() => void run()}>
              {busy ? 'Checking…' : 'Check prices with AI'}
            </button>
          </div>
        </>
      )}
      {err && (
        <div className="note bad" role="alert" id="ai-error">
          {err}
        </div>
      )}
      {out && (
        <div id="ai-results">
          <div className="note warn" id="ai-notice">
            <b>AI-suggested — not verified.</b> {out.provider.name}, model {out.model}, {new Date(out.at).toLocaleString()}. Nothing was changed: check each point against the supplier, then record a price yourself (quote, price file or the product-page import).
          </div>
          {!out.findings.length ? (
            <p className="fine" id="ai-none">
              The model pointed out nothing in these {out.lines} lines. That is not a check of the prices.
            </p>
          ) : (
            <table className="qty" id="ai-findings">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Suggestion</th>
                </tr>
              </thead>
              <tbody>
                {(out.findings as Row[]).map((f, k) => (
                  <tr key={k} data-item={f.itemKey} data-kind={f.kind}>
                    <td>{labelOf.get(f.itemKey) ?? f.itemKey}</td>
                    <td>
                      <span className="tag warn">{KIND_LABEL[f.kind] ?? f.kind}</span> <span className="tag">AI-suggested</span> {f.note}
                      {f.checkWhat && <div className="fine">Check: {f.checkWhat}</div>}
                      {f.url && (
                        <div className="fine">
                          <a href={f.url} target="_blank" rel="noopener noreferrer nofollow">
                            {f.url}
                          </a>{' '}
                          {f.page?.ok === true && (
                            <span data-role="page">
                              — read by Contain3r: {f.page.name ?? 'no product name published'}
                              {f.page.price ? `, page price ${f.page.price.currency === 'USD' ? money(Math.round(Number(f.page.price.amount) * 100)) : `${f.page.price.amount} ${f.page.price.currency}`} (not recorded)` : ', no machine-readable price'}
                            </span>
                          )}
                          {f.page?.ok === false && <span data-role="page"> — not read: {f.page.message}</span>}{' '}
                          <button className="btn small ghost" data-role="import" onClick={() => setImporting(importing === f.url ? null : f.url)}>
                            {importing === f.url ? 'Close import' : 'Review and import this page…'}
                          </button>
                          {importing === f.url && <UrlImport api={api} initialUrl={f.url} />}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {out.dropped > 0 && (
            <p className="fine" id="ai-dropped">
              {out.dropped} suggestion{out.dropped === 1 ? ' was' : 's were'} left out (about a line that was not sent, a link that is not a public https page, or repeated).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
