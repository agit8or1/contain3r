/**
 * Settings → Data Sources & Integrations (administrators) and Product search (everyone).
 *
 * Every provider has its own screen: what it offers, what it costs, where to register, how to
 * configure it, its storage and attribution limits, and how far Contain3r's implementation goes.
 * Credentials are write-only (names and dates are shown, never values). Paid providers stay off
 * until limits and a budget are set; free-data-only mode is the default.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { categoryPaths } from '@contain3r/catalog';
import type { Me, ServerApi } from '../server';
import { when } from '../server';
import { useApi } from './Server';
import { useEditor } from './hooks';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const GROUPS = [
  { id: 'overview', label: 'Overview' },
  { id: 'product-database', label: 'Product databases' },
  { id: 'retail', label: 'Retail suppliers' },
  { id: 'manufacturer', label: 'Manufacturers' },
  { id: 'local', label: 'Local suppliers' },
  { id: 'pricing', label: 'Pricing providers' },
  { id: 'ai', label: 'AI providers' },
  { id: 'import', label: 'Import center' },
  { id: 'history', label: 'Synchronization history' },
  { id: 'usage', label: 'API usage and expenses' },
] as const;
type Tab = (typeof GROUPS)[number]['id'];

const IMPL: Record<string, { label: string; cls: string }> = {
  working: { label: 'Working', cls: 'ok' },
  'awaiting-credentials': { label: 'Built, awaiting credentials', cls: 'info' },
  'reference-only': { label: 'Reference only (no API)', cls: 'muted' },
  'not-implemented': { label: 'Not implemented', cls: 'warn' },
  'not-available': { label: 'No access available', cls: 'muted' },
};
const COST: Record<string, string> = { free: 'Free', 'free-tier': 'Free tier', paid: 'Paid', contract: 'Contract / licence', unknown: 'Cost unknown' };
const money = (cents: number | null | undefined) => (cents == null ? '—' : `$${(cents / 100).toFixed(2)}`);

function Msg({ m }: { m: { tone: 'ok' | 'bad' | 'info'; text: string } | null }) {
  return m ? (
    <div className={`note ${m.tone === 'bad' ? 'bad' : m.tone === 'ok' ? 'good' : ''}`} role={m.tone === 'bad' ? 'alert' : 'status'}>
      {m.text}
    </div>
  ) : null;
}
const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);
function Stat({ label, value, id, tone }: { label: string; value: ReactNode; id: string; tone?: 'warn' | 'bad' }) {
  return (
    <div className={`ds-stat ${tone ?? ''}`} id={id}>
      <div className="ds-stat-value">{value}</div>
      <div className="ds-stat-label">{label}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ the workspace */

export function DataSourcesContent() {
  const api = useApi();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('overview');
  const [providers, setProviders] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [wizard, setWizard] = useState(false);
  const loadProviders = useCallback(async () => {
    if (!api) return;
    const r = await api.req<Row[]>('GET', 'datasources/providers');
    setProviders(r.ok ? r.data : []);
  }, [api]);
  useEffect(() => {
    if (!api) return;
    void api.me().then(setMe);
  }, [api]);
  useEffect(() => {
    if (me?.user.role === 'admin') void loadProviders();
  }, [me, loadProviders]);
  useEffect(() => {
    if (!api || me?.user.role !== 'admin') return;
    void api.req<Row>('GET', 'datasources/settings').then((r) => r.ok && !r.data.settings.setupCompleted && setWizard(true));
  }, [api, me]);
  if (!api) return <div className="note warn">No server is connected; data sources are managed on the server.</div>;
  if (me === undefined) return <p className="fine">Loading…</p>;
  if (!me || me.user.role !== 'admin')
    return (
      <div className="note" id="ds-admins-only">
        Data sources and integrations are managed by administrators. Everyone can use <b>Product search</b> for the sources an administrator has made available.
      </div>
    );
  const selected = providers?.find((p) => p.key === open) ?? null;
  return (
    <div className="ds" id="data-sources">
      {wizard && <SetupWizard api={api} providers={providers ?? []} onDone={() => (setWizard(false), void loadProviders())} />}
      <div className="tabs ds-tabs" role="tablist" aria-label="Data sources">
        {GROUPS.map((g) => (
          <button key={g.id} role="tab" aria-selected={tab === g.id} className={tab === g.id ? 'active' : ''} id={`ds-tab-${g.id}`} onClick={() => (setTab(g.id), setOpen(null))}>
            {g.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="ds-panel">
        {tab === 'overview' && <Overview api={api} onWizard={() => setWizard(true)} />}
        {['product-database', 'retail', 'manufacturer', 'local', 'pricing', 'ai'].includes(tab) &&
          (selected ? (
            <ProviderScreen api={api} p={selected} onBack={() => setOpen(null)} onChange={loadProviders} />
          ) : (
            <ProviderList list={(providers ?? []).filter((p) => p.group === tab)} onOpen={setOpen} loading={!providers} />
          ))}
        {tab === 'import' && <ImportCenter api={api} />}
        {tab === 'history' && <History api={api} />}
        {tab === 'usage' && <Usage api={api} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ overview + settings */

function Overview({ api, onWizard }: { api: ServerApi; onWizard: () => void }) {
  const [o, setO] = useState<Row | null>(null);
  useEffect(() => void api.req<Row>('GET', 'datasources/overview').then((r) => r.ok && setO(r.data)), [api]);
  if (!o) return <p className="fine">Loading…</p>;
  const p = o.products;
  const i = o.integrations;
  const u = o.usage;
  return (
    <div id="ds-overview">
      <div className="ds-stats">
        <Stat id="ds-total" label="Products in the catalog" value={p.total} />
        <Stat id="ds-verified" label="With verified specifications" value={p.verifiedSpecifications} />
        <Stat id="ds-priced" label="With a current price" value={p.withCurrentPrice} />
        <Stat id="ds-missing" label="Missing a price" value={p.missingPrice} tone={p.missingPrice ? 'warn' : undefined} />
        <Stat id="ds-stale" label={`Stale prices (> ${o.staleAfterDays} days)`} value={p.stalePrice} tone={p.stalePrice ? 'warn' : undefined} />
        <Stat id="ds-connected" label="Connected sources" value={i.connected} />
        <Stat id="ds-disconnected" label="Disconnected sources" value={i.disconnected} />
        <Stat id="ds-failed" label="Failed syncs (30 days)" value={i.failedSyncs30d} tone={i.failedSyncs30d ? 'bad' : undefined} />
        <Stat id="ds-last" label="Last successful update" value={i.lastSuccessfulUpdate ? when(i.lastSuccessfulUpdate) : 'never'} />
        <Stat id="ds-scheduled" label="Scheduled updates" value={i.scheduled ? `${i.scheduled} · next ${i.nextScheduledUpdate ? when(i.nextScheduledUpdate) : '—'}` : 'none'} />
        <Stat id="ds-requests" label="API requests today / this month" value={`${u.requestsToday} / ${u.requestsThisMonth}`} />
        <Stat id="ds-expenses" label="Estimated API expenses this month" value={`${money(u.estimatedCostThisMonthCents)} of ${money(u.globalMonthlyBudgetCents)}`} />
      </div>
      <p className="fine" id="ds-provider-summary">
        {o.providers.total} providers researched: {o.providers.working} working, {o.providers.awaitingCredentials} built and awaiting credentials, {o.providers.referenceOnly} reference only,{' '}
        {o.providers.notImplemented} not implemented, {o.providers.notAvailable} without available access. {o.freeOnly ? 'Free-data-only mode is ON: no paid provider is contacted.' : 'Free-data-only mode is off.'}
        {p.synthetic ? ` ${p.synthetic} catalog records are synthetic test data.` : ''}
      </p>
      <h4>Location, units and pricing</h4>
      <SettingsForm api={api} />
      <p>
        <button className="btn ghost" id="ds-open-wizard" onClick={onWizard}>
          Run the setup wizard again
        </button>
      </p>
    </div>
  );
}

function useSettings(api: ServerApi) {
  const [s, setS] = useState<Row | null>(null);
  const [sources, setSources] = useState<{ key: string; label: string }[]>([]);
  useEffect(
    () =>
      void api.req<Row>('GET', 'datasources/settings').then((r) => {
        if (r.ok) {
          setS(r.data.settings);
          setSources(r.data.priceSources);
        }
      }),
    [api],
  );
  const save = async (next: Row) => {
    const r = await api.req<Row>('PUT', 'datasources/settings', next);
    if (r.ok) setS(r.data.settings);
    return r;
  };
  return { s, setS, sources, save };
}

function SettingsForm({ api }: { api: ServerApi }) {
  const { s, setS, sources, save } = useSettings(api);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  if (!s) return null;
  const set = (k: string, v: unknown) => setS({ ...s, [k]: v });
  const move = (i: number, d: -1 | 1) => {
    const p = [...s.priorities];
    const j = i + d;
    if (j < 0 || j >= p.length) return;
    [p[i], p[j]] = [p[j], p[i]];
    set('priorities', p);
  };
  return (
    <form
      className="ds-settings"
      id="ds-settings"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save(s);
        setMsg(r.ok ? { tone: 'ok', text: 'Saved.' } : { tone: 'bad', text: r.error ?? 'Not saved.' });
      }}
    >
      <div className="ds-grid">
        <label>
          Country
          <input className="input" value={s.country} maxLength={2} onChange={(e) => set('country', e.target.value.toUpperCase())} id="ds-country" />
        </label>
        <label>
          ZIP code
          <input className="input" value={s.zip} inputMode="numeric" maxLength={5} onChange={(e) => set('zip', e.target.value.replace(/\D/g, ''))} id="ds-zip" />
        </label>
        <label>
          Place
          <input className="input" value={s.place} onChange={(e) => set('place', e.target.value)} id="ds-place" />
        </label>
        <label>
          Purchasing radius (miles)
          <input className="input" type="number" min={1} max={500} value={s.radiusMiles} onChange={(e) => set('radiusMiles', Number(e.target.value))} id="ds-radius" />
        </label>
        <label>
          Units
          <select className="input" value={s.units} onChange={(e) => set('units', e.target.value)} id="ds-units">
            <option value="imperial">Imperial (ft, in)</option>
            <option value="metric">Metric (m, mm)</option>
          </select>
        </label>
        <label>
          Currency
          <input className="input" value={s.currency} maxLength={3} onChange={(e) => set('currency', e.target.value.toUpperCase())} id="ds-currency" />
        </label>
        <label>
          Sales tax rate (%)
          <input
            className="input"
            type="number"
            min={0}
            max={30}
            step={0.01}
            value={s.tax.ratePercent ?? ''}
            placeholder="not set"
            onChange={(e) => set('tax', { ...s.tax, ratePercent: e.target.value === '' ? null : Number(e.target.value) })}
            id="ds-tax"
          />
        </label>
        <label>
          Prices are stale after (days)
          <input className="input" type="number" min={1} max={3650} value={s.staleAfterDays} onChange={(e) => set('staleAfterDays', Number(e.target.value))} id="ds-stale-days" />
        </label>
        <label className="ds-wide">
          Preferred stores (comma separated)
          <input className="input" value={s.preferredStores.join(', ')} onChange={(e) => set('preferredStores', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} id="ds-stores" />
        </label>
        <label className="ds-wide">
          Preferred suppliers (comma separated)
          <input className="input" value={s.preferredSuppliers.join(', ')} onChange={(e) => set('preferredSuppliers', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} id="ds-suppliers" />
        </label>
        <label className="check">
          <input type="checkbox" checked={s.autoUpdate} onChange={(e) => set('autoUpdate', e.target.checked)} id="ds-auto" /> Automatic pricing updates (scheduled syncs of enabled sources)
        </label>
      </div>
      <h4>Price source priority</h4>
      <p className="fine">When a product has current prices from several sources, the first source in this order is used on product pages, supplier lists and comparisons (and for estimate lines once takeoff materials are matched to products), and each price says which source it came from. Expired prices and allowances are never used, whatever their place. A live price older than the stale limit counts as a previously verified price.</p>
      <ol className="ds-priorities" id="ds-priorities">
        {s.priorities.map((k: string, i: number) => (
          <li key={k} data-source={k}>
            <span>{sources.find((x) => x.key === k)?.label ?? k}</span>
            <button type="button" className="btn ghost icon" aria-label={`Move ${k} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </button>
            <button type="button" className="btn ghost icon" aria-label={`Move ${k} down`} disabled={i === s.priorities.length - 1} onClick={() => move(i, 1)}>
              ↓
            </button>
          </li>
        ))}
        <li className="fine">then: Missing price (always shown as “No price”, never zero)</li>
      </ol>
      <button className="btn primary" type="submit" id="ds-settings-save">
        Save settings
      </button>
      <Msg m={msg} />
    </form>
  );
}

/* ------------------------------------------------------------------ setup wizard */

function SetupWizard({ api, providers, onDone }: { api: ServerApi; providers: Row[]; onDone: () => void }) {
  const { s, setS, save } = useSettings(api);
  const [step, setStep] = useState(0);
  const [free, setFree] = useState(true);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  if (!s) return null;
  const freeProviders = providers.filter((p) => p.implementation === 'working' && !p.paid && p.adapter);
  const finish = async () => {
    const r = await save({ ...s, setupCompleted: true });
    if (!r.ok) return setMsg({ tone: 'bad', text: r.error ?? 'Not saved.' });
    if (free)
      for (const p of freeProviders) {
        const c = await api.req<Row>('POST', `datasources/providers/${p.key}/connect`, { acceptTerms: true, permittedUses: ['estimating', 'catalog'] });
        if (!c.ok) return setMsg({ tone: 'bad', text: `${p.name}: ${c.error}` });
        const t = await api.req<Row>('POST', `integrations/${c.data.integrationId}/test`);
        setMsg({ tone: t.ok && t.data.ok ? 'ok' : 'bad', text: `${p.name}: ${t.data?.message ?? t.error}` });
      }
    onDone();
  };
  return (
    <div className="ds-wizard" id="ds-wizard" role="region" aria-label="Data sources setup">
      <h4>
        Set up data sources ({step + 1} of 3) <span className="fine">— nothing paid is ever required</span>
      </h4>
      {step === 0 && (
        <div className="ds-grid">
          <label>
            Country
            <input className="input" value={s.country} maxLength={2} onChange={(e) => setS({ ...s, country: e.target.value.toUpperCase() })} />
          </label>
          <label>
            ZIP code
            <input className="input" value={s.zip} maxLength={5} inputMode="numeric" onChange={(e) => setS({ ...s, zip: e.target.value.replace(/\D/g, '') })} id="wiz-zip" />
          </label>
          <label>
            Place
            <input className="input" value={s.place} onChange={(e) => setS({ ...s, place: e.target.value })} />
          </label>
          <label>
            Purchasing radius (miles)
            <input className="input" type="number" min={1} max={500} value={s.radiusMiles} onChange={(e) => setS({ ...s, radiusMiles: Number(e.target.value) })} />
          </label>
          <label>
            Units
            <select className="input" value={s.units} onChange={(e) => setS({ ...s, units: e.target.value })}>
              <option value="imperial">Imperial</option>
              <option value="metric">Metric</option>
            </select>
          </label>
          <label>
            Currency
            <input className="input" value={s.currency} maxLength={3} onChange={(e) => setS({ ...s, currency: e.target.value.toUpperCase() })} />
          </label>
          <label>
            Sales tax (%)
            <input className="input" type="number" step={0.01} min={0} max={30} placeholder="not set" value={s.tax.ratePercent ?? ''} onChange={(e) => setS({ ...s, tax: { ...s.tax, ratePercent: e.target.value === '' ? null : Number(e.target.value) } })} />
          </label>
          <label className="ds-wide">
            Preferred stores and suppliers (comma separated)
            <input className="input" value={s.preferredStores.join(', ')} onChange={(e) => setS({ ...s, preferredStores: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
          </label>
        </div>
      )}
      {step === 1 && (
        <div>
          <label className="check">
            <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} id="wiz-free" /> Enable the available free sources and accept their terms:
          </label>
          <ul>
            {freeProviders.map((p) => (
              <li key={p.key}>
                <b>{p.name}</b> — {p.storage} {p.termsUrl && <Ext href={p.termsUrl}>Terms</Ext>}
              </li>
            ))}
          </ul>
          <label className="check">
            <input type="checkbox" checked={s.autoUpdate} onChange={(e) => setS({ ...s, autoUpdate: e.target.checked })} /> Automatic updates of enabled free sources (weekly)
          </label>
        </div>
      )}
      {step === 2 && (
        <div>
          <p>
            <b>Optional paid providers</b> (for example live retail prices through SearchAPI) and <b>AI providers</b> stay off. Free-data-only mode stays on until you turn it off under
            “API usage and expenses”, and each paid provider also needs its own budget. You can configure them later from each provider’s page.
          </p>
          <label className="check">
            <input type="checkbox" checked={s.freeOnly} onChange={(e) => setS({ ...s, freeOnly: e.target.checked })} id="wiz-free-only" /> Free-data-only mode (recommended)
          </label>
        </div>
      )}
      <div className="actions">
        <button className="btn ghost" id="wiz-later" onClick={onDone}>
          Configure later
        </button>
        {step > 0 && (
          <button className="btn ghost" onClick={() => setStep(step - 1)}>
            Back
          </button>
        )}
        {step < 2 ? (
          <button className="btn primary" id="wiz-next" onClick={() => setStep(step + 1)}>
            Next
          </button>
        ) : (
          <button className="btn primary" id="wiz-finish" onClick={() => void finish()}>
            Finish
          </button>
        )}
      </div>
      <Msg m={msg} />
    </div>
  );
}

/* ------------------------------------------------------------------ providers */

export const KEY_TEXT: Record<string, { label: string; cls: string }> = {
  none: { label: 'No key needed', cls: 'ok' },
  'self-serve-key': { label: 'Your own API key', cls: 'warn' },
  approval: { label: 'Account or contract', cls: '' },
};

function ProviderList({ list, onOpen, loading }: { list: Row[]; onOpen: (k: string) => void; loading: boolean }) {
  const [noKey, setNoKey] = useState(false);
  if (loading) return <p className="fine">Loading…</p>;
  const shown = noKey ? list.filter((p) => p.apiKey === 'none') : list;
  return (
    <>
    <label className="row fine" style={{ margin: '4px 0' }}>
      <input type="checkbox" id="ds-filter-nokey" checked={noKey} onChange={(e) => setNoKey(e.target.checked)} /> Only sources that need no API key or account ({list.filter((p) => p.apiKey === 'none').length})
    </label>
    <table className="qty ds-providers" id="ds-provider-list">
      <thead>
        <tr>
          <th>Provider</th>
          <th>API key</th>
          <th>Cost</th>
          <th>Prices</th>
          <th>Contain3r</th>
          <th>State</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {shown.map((p) => (
          <tr key={p.key} data-provider={p.key} data-key-need={p.apiKey}>
            <td>
              <b>{p.name}</b>
            </td>
            <td>
              <span className={`tag ${KEY_TEXT[p.apiKey]?.cls ?? ''}`} title={p.apiKeyNote}>
                {KEY_TEXT[p.apiKey]?.label ?? '—'}
              </span>
            </td>
            <td>{COST[p.cost] ?? p.cost}</td>
            <td>{p.prices === 'yes' ? 'yes' : p.prices === 'account-pricing' ? 'your quotes' : p.prices === 'no' ? 'no' : 'unconfirmed'}</td>
            <td>
              <span className={`tag ${IMPL[p.implementation]?.cls ?? ''}`}>{IMPL[p.implementation]?.label ?? p.implementation}</span>
            </td>
            <td>{p.integration ? (p.integration.enabled ? 'enabled' : 'connected, off') : p.adapter ? 'not connected' : '—'}</td>
            <td>
              <button className="btn ghost" onClick={() => onOpen(p.key)} id={`ds-open-${p.key}`}>
                Details
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}

function ProviderScreen({ api, p, onBack, onChange }: { api: ServerApi; p: Row; onBack: () => void; onChange: () => Promise<void> }) {
  const i = p.integration;
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [terms, setTerms] = useState(false);
  const [creds, setCreds] = useState<Record<string, string>>({});
  const [limits, setLimits] = useState({
    dailyLimit: i?.dailyLimit ?? '',
    monthlyLimit: i?.monthlyLimit ?? '',
    monthlyBudget: i?.monthlyBudgetCents != null ? (i.monthlyBudgetCents / 100).toFixed(2) : '',
    costPerRequest: i ? (i.costPerRequestMicro / 1_000_000).toString() : '',
  });
  const [grantMembers, setGrantMembers] = useState<boolean>(!!i?.grants?.some((g: Row) => g.subject_kind === 'role' && g.subject === 'member'));
  const [accessClass, setAccessClass] = useState<string>(i?.accessClass ?? 'private-admin');
  const run = async (f: () => Promise<{ ok: boolean; error?: string; data?: any }>, ok: string) => {
    const r = await f();
    setMsg(r.ok ? { tone: r.data?.ok === false ? 'bad' : 'ok', text: r.data?.message ?? ok } : { tone: 'bad', text: r.error ?? 'Failed.' });
    await onChange();
  };
  const num = (v: string | number) => (v === '' ? null : Number(v));
  return (
    <div className="ds-provider" id="ds-provider" data-provider={p.key}>
      <button className="btn ghost" onClick={onBack} id="ds-back">
        ← All providers
      </button>
      <h3>{p.name}</h3>
      <p>
        <span className={`tag ${IMPL[p.implementation]?.cls ?? ''}`} id="ds-impl">
          {IMPL[p.implementation]?.label}
        </span>{' '}
        <span className="tag">{COST[p.cost]}</span>{' '}
        <span className={`tag ${KEY_TEXT[p.apiKey]?.cls ?? ''}`} id="ds-key-need">
          {KEY_TEXT[p.apiKey]?.label}
        </span>{' '}
        <span className="fine">{p.apiKeyNote}</span> {p.paid && <span className="tag warn">Paid: administrator-funded, private by default</span>}
      </p>
      <p>{p.description}</p>
      <p className="note" id="ds-impl-note">
        {p.implementationNote}
      </p>
      <table className="qty kv">
        <tbody>
          <tr>
            <th>Products supported</th>
            <td>{p.productsSupported}</td>
          </tr>
          <tr>
            <th>Data available</th>
            <td>{p.dataAvailable.join('; ')}</td>
          </tr>
          <tr>
            <th>Prices / availability</th>
            <td>
              {p.prices} / {p.availability}
            </td>
          </tr>
          <tr>
            <th>Account needed</th>
            <td>{p.account}</td>
          </tr>
          <tr>
            <th>Cost</th>
            <td>{p.costDetail}</td>
          </tr>
          <tr>
            <th>Geography</th>
            <td>{p.geographic}</td>
          </tr>
          <tr>
            <th>Storage and redistribution</th>
            <td>{p.storage}</td>
          </tr>
          <tr>
            <th>Attribution</th>
            <td>{p.attribution}</td>
          </tr>
          <tr>
            <th>Integration effort</th>
            <td>{p.complexity}</td>
          </tr>
          <tr>
            <th>Links</th>
            <td>
              {p.registrationUrl && <Ext href={p.registrationUrl}>Registration</Ext>} {p.docsUrl && <Ext href={p.docsUrl}>API documentation</Ext>} {p.termsUrl && <Ext href={p.termsUrl}>Terms</Ext>}
              {!p.registrationUrl && !p.docsUrl && !p.termsUrl && '—'}
            </td>
          </tr>
          <tr>
            <th>Checked</th>
            <td>{p.checkedOn}</td>
          </tr>
        </tbody>
      </table>
      {p.steps.length > 0 && (
        <>
          <h4>How to set it up</h4>
          <ol id="ds-steps">
            {p.steps.map((s: string) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      )}
      {p.adapter && !i && (
        <div className="ds-connect" id="ds-connect">
          <label className="check">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} id="ds-accept-terms" /> I have read and accept {p.name}’s terms{p.termsUrl ? ' (linked above)' : ''} for estimating and catalog use.
          </label>
          <button className="btn primary" disabled={!terms} id="ds-connect-btn" onClick={() => void run(() => api.req('POST', `datasources/providers/${p.key}/connect`, { acceptTerms: true, permittedUses: ['estimating', 'catalog'] }), p.paid ? 'Connected (off until limits and a budget are set).' : 'Connected and enabled.')}>
            Connect
          </button>
        </div>
      )}
      {i && (
        <>
          <h4>Connection</h4>
          <p id="ds-state">
            {i.enabled ? 'Enabled' : 'Disabled'} · terms accepted {i.termsAcceptedAt ? when(i.termsAcceptedAt) : '—'} · access: <b>{i.accessClass}</b>
            {i.lastTest && (
              <>
                {' '}
                · last test {when(i.lastTest.at)}: <span className={i.lastTest.ok ? 'good' : 'bad'}>{i.lastTest.message}</span>
              </>
            )}
            {i.lastRun && (
              <>
                {' '}
                · last sync {when(i.lastRun.started_at)}: {i.lastRun.status} — {i.lastRun.message}
              </>
            )}
          </p>
          <div className="actions-left">
            <button className="btn" id="ds-toggle" onClick={() => void run(() => api.req('PATCH', `integrations/${i.id}`, { enabled: !i.enabled }), i.enabled ? 'Disabled.' : 'Enabled.')}>
              {i.enabled ? 'Disable' : 'Enable'}
            </button>
            <button className="btn" id="ds-test" onClick={() => void run(() => api.req('POST', `integrations/${i.id}/test`), 'Tested.')}>
              Test connection
            </button>
            {p.key === 'energystar' && (
              <button className="btn" id="ds-sync" onClick={() => void run(() => api.req('POST', `integrations/${i.id}/sync`), 'Sync queued; see Synchronization history.')}>
                Sync now
              </button>
            )}
            {p.key === 'energystar' && (
              <label>
                Refresh every{' '}
                <select
                  className="input"
                  value={i.refreshIntervalHours ?? ''}
                  onChange={(e) => void run(() => api.req('PATCH', `integrations/${i.id}`, { refreshIntervalHours: e.target.value ? Number(e.target.value) : null }), 'Schedule saved.')}
                  id="ds-refresh"
                >
                  <option value="">never (manual)</option>
                  <option value="24">day</option>
                  <option value="168">week</option>
                  <option value="720">30 days</option>
                </select>
              </label>
            )}
          </div>
          {p.group === 'ai' && <AiSettings api={api} p={p} i={i} onSaved={onChange} />}
          {p.credentials.length > 0 && (
            <>
              <h4>Credentials</h4>
              <p className="fine">Stored encrypted on the server (AES-256-GCM); never shown again, never sent to browsers, logs or exports. Leave a field empty to keep the saved value.</p>
              {p.credentials.map((c: Row) => {
                const saved = i.credentials.find((x: Row) => x.name === c.name);
                return (
                  <div className="field" key={c.name}>
                    <label htmlFor={`cred-${c.name}`}>
                      {c.label} {c.required ? '' : '(optional)'} {saved && <span className="tag ok">saved {when(saved.updatedAt)}</span>}
                    </label>
                    <input className="input" type="password" autoComplete="off" id={`cred-${c.name}`} placeholder={saved ? '•••••••• (saved)' : ''} value={creds[c.name] ?? ''} onChange={(e) => setCreds({ ...creds, [c.name]: e.target.value })} />
                    <div className="fine">Where to get it: {c.whereToGet}</div>
                  </div>
                );
              })}
              <div className="actions-left">
                <button
                  className="btn primary"
                  id="ds-cred-save"
                  disabled={!Object.values(creds).some(Boolean)}
                  onClick={() =>
                    void run(async () => {
                      const r = await api.req('PUT', `integrations/${i.id}/credentials`, { values: Object.fromEntries(Object.entries(creds).filter(([, v]) => v)) });
                      setCreds({});
                      return r;
                    }, 'Credentials saved.')
                  }
                >
                  Save credentials
                </button>
                {i.credentials.length > 0 && (
                  <button className="btn ghost" id="ds-cred-remove" onClick={() => void run(() => api.req('PUT', `integrations/${i.id}/credentials`, { values: Object.fromEntries(i.credentials.map((c: Row) => [c.name, null])) }), 'Credentials removed.')}>
                    Remove saved credentials
                  </button>
                )}
              </div>
            </>
          )}
          <h4>Limits and spending</h4>
          {p.paid && <p className="fine">A paid provider makes no request until it has a monthly budget and a cost per request, and free-data-only mode is off. Limits are enforced atomically before each request; there are no automatic retries.</p>}
          <div className="ds-grid">
            <label>
              Requests per day
              <input className="input" type="number" min={0} value={limits.dailyLimit} onChange={(e) => setLimits({ ...limits, dailyLimit: e.target.value })} id="ds-daily" placeholder="no limit" />
            </label>
            <label>
              Requests per month
              <input className="input" type="number" min={0} value={limits.monthlyLimit} onChange={(e) => setLimits({ ...limits, monthlyLimit: e.target.value })} id="ds-monthly" placeholder="no limit" />
            </label>
            <label>
              Monthly budget ($)
              <input className="input" type="number" min={0} step={0.01} value={limits.monthlyBudget} onChange={(e) => setLimits({ ...limits, monthlyBudget: e.target.value })} id="ds-budget" placeholder={p.paid ? 'none: no spending' : 'free'} />
            </label>
            <label>
              Cost per request ($)
              <input className="input" type="number" min={0} step={0.0001} value={limits.costPerRequest} onChange={(e) => setLimits({ ...limits, costPerRequest: e.target.value })} id="ds-cost" />
            </label>
          </div>
          <button
            className="btn"
            id="ds-limits-save"
            onClick={() =>
              void run(
                () =>
                  api.req('PUT', `integrations/${i.id}/limits`, {
                    dailyLimit: num(limits.dailyLimit),
                    monthlyLimit: num(limits.monthlyLimit),
                    monthlyBudgetCents: limits.monthlyBudget === '' ? null : Math.round(Number(limits.monthlyBudget) * 100),
                    costPerRequestMicro: Math.round(Number(limits.costPerRequest || 0) * 1_000_000),
                    categories: i.categories ?? [],
                  }),
                'Limits saved.',
              )
            }
          >
            Save limits
          </button>
          <p className="fine" id="ds-usage">
            Usage: {p.usage.today} requests today, {p.usage.month} this month, {money(p.usage.monthCostCents)} estimated.
          </p>
          <h4>Who may use it</h4>
          <div className="ds-grid">
            <label>
              Access
              <select className="input" value={accessClass} onChange={(e) => setAccessClass(e.target.value)} id="ds-access-class">
                <option value="public-free" disabled={p.paid}>
                  Public free: everyone, including visitors
                </option>
                <option value="free-account" disabled={p.paid}>
                  Signed-in users
                </option>
                <option value="private-admin">Private: administrators, plus explicit grants</option>
              </select>
            </label>
            {accessClass === 'private-admin' && (
              <label className="check">
                <input type="checkbox" checked={grantMembers} onChange={(e) => setGrantMembers(e.target.checked)} id="ds-grant-members" /> Allow all members to search it {p.paid ? '(uses your budget)' : ''}
              </label>
            )}
          </div>
          <button
            className="btn"
            id="ds-access-save"
            onClick={() =>
              void run(
                () => api.req('PUT', `integrations/${i.id}/access`, { accessClass, grants: accessClass === 'private-admin' && grantMembers ? [{ subjectKind: 'role', subject: 'member', permissions: ['discover', 'search', 'view-specs', 'view-standard-price'] }] : [] }),
                'Access saved.',
              )
            }
          >
            Save access
          </button>
        </>
      )}
      {p.troubleshooting.length > 0 && (
        <>
          <h4>Troubleshooting</h4>
          <ul>
            {p.troubleshooting.map((t: string) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </>
      )}
      <Msg m={msg} />
    </div>
  );
}

/* ------------------------------------------------------------------ import center */

/** Model and server address of an AI provider (ADR 0024); the key is a credential, never shown. */
function AiSettings({ api, p, i, onSaved }: { api: ServerApi; p: Row; i: Row; onSaved: () => Promise<void> }) {
  const openAi = p.adapter === 'ai-openai-compatible';
  const [model, setModel] = useState<string>(i.settings?.model ?? (p.key === 'anthropic-api' ? 'claude-opus-5-5' : ''));
  const [baseUrl, setBaseUrl] = useState<string>(i.settings?.baseUrl ?? (p.key === 'ollama' ? 'http://localhost:11434/v1' : p.key === 'openai-api' ? 'https://api.openai.com/v1' : ''));
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  return (
    <div id="ds-ai-settings">
      <h4>AI settings</h4>
      <p className="fine">
        Used only for suggestions (Quantities → Products and prices → AI price check). The model never sets a price: what it suggests is labelled “AI-suggested — not verified” until you check it against the source.
      </p>
      <div className="ds-grid">
        <label>
          Model
          <input className="input" value={model} onChange={(e) => setModel(e.target.value)} id="ds-ai-model" placeholder="as your account lists it" />
        </label>
        {openAi && (
          <label>
            Server address (base URL)
            <input className="input" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} id="ds-ai-base-url" />
          </label>
        )}
      </div>
      <button
        className="btn"
        id="ds-ai-save"
        disabled={!model.trim() || (openAi && !/^https?:\/\//.test(baseUrl.trim()))}
        onClick={async () => {
          const r = await api.req('PATCH', `integrations/${i.id}`, { settings: { ...(i.settings ?? {}), model: model.trim(), ...(openAi ? { baseUrl: baseUrl.trim() } : {}) } });
          setMsg(r.ok ? { tone: 'ok', text: 'AI settings saved.' } : { tone: 'bad', text: r.error ?? 'Not saved.' });
          await onSaved();
        }}
      >
        Save AI settings
      </button>
      <Msg m={msg} />
    </div>
  );
}

function ImportCenter({ api }: { api: ServerApi }) {
  return (
    <div id="ds-import">
      <h4>Product URL import</h4>
      <UrlImport api={api} />
      <h4>Other imports</h4>
      <ul>
        <li>Supplier price files (CSV) and quotes: Server → Suppliers → the supplier.</li>
        <li>ENERGY STAR datasets: Product databases → ENERGY STAR → Sync now.</li>
        <li className="fine">Barcode, PDF, Excel, quote and receipt extraction are in development; nothing here pretends otherwise.</li>
      </ul>
    </div>
  );
}

export function UrlImport({ api, initialUrl }: { api: ServerApi; initialUrl?: string }) {
  const [url, setUrl] = useState(initialUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Row | null>(null);
  const [f, setF] = useState<Row | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [suppliers, setSuppliers] = useState<Row[]>([]);
  const cats = useMemo(() => categoryPaths(), []);
  useEffect(() => void api.req<Row[]>('GET', 'suppliers').then((r) => r.ok && setSuppliers(r.data)), [api]);
  const fetchIt = async () => {
    setBusy(true);
    setMsg(null);
    const r = await api.req<Row>('POST', 'catalog/import-url', { url });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: 'bad', text: r.error ?? 'Failed.' });
    if (!r.data.ok) {
      setRes(null);
      setF(null);
      return setMsg({ tone: 'bad', text: `${r.data.message} You can still enter the product by hand from the page.` });
    }
    const d = r.data.draft;
    setRes(r.data);
    setF({
      kind: 'supplier-listing',
      category: '',
      manufacturer: d.manufacturer?.value ?? d.brand?.value ?? '',
      brand: d.brand?.value ?? '',
      name: d.name?.value ?? '',
      model: d.model?.value ?? d.mpn?.value ?? '',
      sku: d.sku?.value ?? '',
      gtin: d.gtin?.value ?? '',
      description: d.description?.value ?? '',
      images: d.images.map((x: Row) => x.value).filter((u: string) => u.startsWith('https://')),
      documents: d.documents.map((x: Row) => ({ title: x.title, url: x.url, kind: /install/i.test(x.title) ? 'installation' : /warrant/i.test(x.title) ? 'warranty' : /spec|data/i.test(x.title) ? 'datasheet' : 'other' })),
      specs: d.specs.map((x: Row) => ({ name: x.name, value: `${x.value}${x.unit ? ` ${x.unit}` : ''}` })),
      warranty: d.warranty?.value ?? '',
      priceAmount: d.price?.value?.currency === 'USD' ? d.price.value.amount : '',
      useP: false,
      supplierId: '',
      sellUnit: 'ea',
    });
    setMsg({ tone: 'info', text: `Read ${r.data.bytes} bytes from ${new URL(r.data.finalUrl).host}. Check every field against the page before saving.` });
  };
  const save = async () => {
    if (!f || !res) return;
    const body: Row = {
      url: res.finalUrl,
      fetchedAt: res.fetchedAt,
      sha256: res.sha256,
      kind: f.kind,
      category: f.category,
      manufacturer: f.manufacturer,
      ...(f.brand ? { brand: f.brand } : {}),
      name: f.name,
      ...(f.model ? { model: f.model } : {}),
      ...(f.gtin ? { gtin: f.gtin } : {}),
      ...(f.description ? { description: f.description } : {}),
      images: f.images,
      documents: f.documents,
      specs: f.specs,
      ...(f.warranty ? { warranty: f.warranty } : {}),
      ...(f.useP && f.priceAmount ? { price: { supplierId: f.supplierId, ...(f.sku ? { supplierSku: f.sku } : {}), amountCents: Math.round(Number(f.priceAmount) * 100), sellUnit: f.sellUnit, packQty: 1 } } : {}),
    };
    const r = await api.req<Row>('POST', 'catalog/import-url/save', body);
    setMsg(r.ok ? { tone: 'ok', text: `Saved to the catalog (${r.data.action}).${r.data.offerId ? ' The price was recorded with the page as its source.' : ''}` } : { tone: 'bad', text: r.error ?? 'Not saved.' });
  };
  const d = res?.draft;
  const set = (k: string, v: unknown) => f && setF({ ...f, [k]: v });
  const src = (k: string) => (d?.[k]?.from ? <span className="fine"> ({d[k].from})</span> : <span className="fine"> (not published)</span>);
  return (
    <div className="url-import" id="url-import">
      <form
        className="actions-left"
        onSubmit={(e) => {
          e.preventDefault();
          void fetchIt();
        }}
      >
        <input className="input" style={{ flex: 1, minWidth: 260 }} type="url" placeholder="https://… product page" aria-label="Product page address" value={url} onChange={(e) => setUrl(e.target.value)} id="url-import-url" />
        <button className="btn primary" disabled={busy || !/^https?:\/\//.test(url)} id="url-import-fetch">
          {busy ? 'Fetching…' : 'Fetch'}
        </button>
      </form>
      <p className="fine">Only the page you name is fetched, once. Sites that ask robots not to read a page are respected. Page content is treated as data: nothing on it is run or followed.</p>
      <Msg m={msg} />
      {f && d && (
        <div className="url-import-review" id="url-import-review">
          {d.notes.length > 0 && (
            <ul className="note warn">
              {d.notes.map((n: string) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <div className="ds-grid">
            <label>
              Source type
              <select className="input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
                <option value="supplier-listing">Supplier’s product page</option>
                <option value="manufacturer-document">Manufacturer’s product page</option>
              </select>
            </label>
            <label>
              Category (required)
              <select className="input" value={f.category} onChange={(e) => set('category', e.target.value)} id="url-import-category">
                <option value="">Choose…</option>
                {cats.map((c: string) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Name{src('name')}
              <input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} id="url-import-name" />
            </label>
            <label>
              Manufacturer{src('manufacturer')}
              <input className="input" value={f.manufacturer} onChange={(e) => set('manufacturer', e.target.value)} id="url-import-manufacturer" />
            </label>
            <label>
              Brand{src('brand')}
              <input className="input" value={f.brand} onChange={(e) => set('brand', e.target.value)} />
            </label>
            <label>
              Model / part number{d.model ? src('model') : src('mpn')}
              <input className="input" value={f.model} onChange={(e) => set('model', e.target.value)} id="url-import-model" />
            </label>
            <label>
              Supplier SKU{src('sku')}
              <input className="input" value={f.sku} onChange={(e) => set('sku', e.target.value)} />
            </label>
            <label>
              UPC / GTIN{src('gtin')}
              <input className="input" value={f.gtin} onChange={(e) => set('gtin', e.target.value)} />
            </label>
            <label className="ds-wide">
              Warranty{src('warranty')}
              <input className="input" value={f.warranty} onChange={(e) => set('warranty', e.target.value)} />
            </label>
          </div>
          {f.specs.length > 0 && (
            <table className="qty" id="url-import-specs">
              <thead>
                <tr>
                  <th>Specification (as published)</th>
                  <th>Value</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {f.specs.map((s: Row, i: number) => (
                  <tr key={i}>
                    <td>{s.name}</td>
                    <td>{s.value}</td>
                    <td>
                      <button className="btn ghost" onClick={() => set('specs', f.specs.filter((_: Row, j: number) => j !== i))}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {f.documents.length > 0 && (
            <p>
              Documents (kept as links):{' '}
              {f.documents.map((x: Row) => (
                <span key={x.url}>
                  <Ext href={x.url}>{x.title}</Ext> ({x.kind}){' '}
                </span>
              ))}
            </p>
          )}
          <fieldset className="ds-price">
            <legend>Price</legend>
            {d.price ? (
              <>
                <p>
                  The page shows {d.price.value.currency} {d.price.value.amount}
                  {d.price.value.availability ? ` (${d.price.value.availability})` : ''} <span className="fine">({d.price.from})</span>.
                </p>
                <label className="check">
                  <input type="checkbox" checked={f.useP} onChange={(e) => set('useP', e.target.checked)} id="url-import-use-price" /> Record this price (valid 7 days, as a user-recorded price citing this page)
                </label>
                {f.useP && (
                  <div className="ds-grid">
                    <label>
                      Supplier
                      <select className="input" value={f.supplierId} onChange={(e) => set('supplierId', e.target.value)} id="url-import-supplier">
                        <option value="">Choose…</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Price ($)
                      <input className="input" type="number" step={0.01} min={0.01} value={f.priceAmount} onChange={(e) => set('priceAmount', e.target.value)} />
                    </label>
                    <label>
                      Sold per
                      <select className="input" value={f.sellUnit} onChange={(e) => set('sellUnit', e.target.value)}>
                        {['ea', 'pr', 'sheet', 'board', 'piece', 'box', 'case', 'bag', 'roll', 'bundle', 'gal', 'lf', 'sf'].map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </>
            ) : (
              <p className="fine">No machine-readable price on the page: the product is saved without one (“No price”). Record a quote for it later.</p>
            )}
          </fieldset>
          <button className="btn primary" id="url-import-save" disabled={!f.category || !f.name || !f.manufacturer || (f.useP && !f.supplierId)} onClick={() => void save()}>
            Save to catalog
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ history and usage */

function History({ api }: { api: ServerApi }) {
  const [h, setH] = useState<Row | null>(null);
  useEffect(() => void api.req<Row>('GET', 'datasources/history').then((r) => r.ok && setH(r.data)), [api]);
  if (!h) return <p className="fine">Loading…</p>;
  return (
    <div id="ds-history">
      <h4>Synchronization runs</h4>
      {h.runs.length === 0 ? (
        <p className="fine">No synchronization has run yet.</p>
      ) : (
        <table className="qty" id="ds-runs">
          <thead>
            <tr>
              <th>Started</th>
              <th>Source</th>
              <th>Status</th>
              <th>Products</th>
              <th>Prices</th>
              <th>Errors</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {h.runs.map((r: Row) => (
              <tr key={r.id}>
                <td>{when(r.started_at)}</td>
                <td>{r.supplier}</td>
                <td className={r.status === 'failed' ? 'bad' : ''}>{r.status}</td>
                <td>{r.products_seen}</td>
                <td>{r.prices_recorded}</td>
                <td>{r.error_count}</td>
                <td className="fine">{r.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h4>Recent provider requests</h4>
      <table className="qty" id="ds-requests">
        <thead>
          <tr>
            <th>When</th>
            <th>Provider</th>
            <th>Purpose</th>
            <th>Result</th>
            <th>Cost</th>
          </tr>
        </thead>
        <tbody>
          {h.requests.map((r: Row) => (
            <tr key={r.id}>
              <td>{when(r.at)}</td>
              <td>{r.provider}</td>
              <td>{r.purpose}</td>
              <td>{r.blocked ? `blocked (${r.blocked})` : r.cached ? 'from cache' : r.ok ? 'ok' : `failed${r.note ? `: ${r.note}` : ''}`}</td>
              <td>{money(Math.round(Number(r.cost_micro) / 10_000))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Usage({ api }: { api: ServerApi }) {
  const { s, setS, save } = useSettings(api);
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const load = useCallback(() => void api.req<Row[]>('GET', 'datasources/usage').then((r) => r.ok && setRows(r.data)), [api]);
  useEffect(load, [load]);
  if (!s) return null;
  return (
    <div id="ds-usage-tab">
      <div className="ds-grid">
        <label className="check">
          <input type="checkbox" checked={s.freeOnly} onChange={(e) => setS({ ...s, freeOnly: e.target.checked })} id="ds-free-only" /> <b>Free-data-only mode</b>: never contact a paid provider
        </label>
        <label className="check">
          <input type="checkbox" checked={!!s.aiConsent} onChange={(e) => setS({ ...s, aiConsent: e.target.checked })} id="ds-ai-consent" /> <b>AI assistance</b>: allow AI suggestions (price check) through a connected AI provider. Suggestions stay “AI-suggested — not verified”; each check asks the person to agree to what is sent.
        </label>
        <label>
          Overall monthly API budget ($)
          <input className="input" type="number" min={0} step={0.01} value={(s.globalMonthlyBudgetCents / 100).toFixed(2)} onChange={(e) => setS({ ...s, globalMonthlyBudgetCents: Math.round(Number(e.target.value) * 100) })} id="ds-global-budget" />
        </label>
        <label>
          Warn at (% of a budget)
          <input className="input" type="number" min={1} max={100} value={s.notifyAtPercent} onChange={(e) => setS({ ...s, notifyAtPercent: Number(e.target.value) })} />
        </label>
      </div>
      <div className="actions-left">
        <button
          className="btn primary"
          id="ds-usage-save"
          onClick={async () => {
            const r = await save(s);
            setMsg(r.ok ? { tone: 'ok', text: 'Saved.' } : { tone: 'bad', text: r.error ?? 'Not saved.' });
          }}
        >
          Save
        </button>
        <button
          className="btn danger"
          id="ds-disable-paid"
          onClick={async () => {
            const r = await api.req<Row>('POST', 'datasources/disable-paid');
            setMsg(r.ok ? { tone: 'ok', text: `All paid services disabled (${r.data.disabled}) and free-data-only mode switched on.` } : { tone: 'bad', text: r.error ?? 'Failed.' });
            const again = await api.req<Row>('GET', 'datasources/settings');
            if (again.ok) setS(again.data.settings);
            load();
          }}
        >
          Emergency: disable all paid services
        </button>
      </div>
      <Msg m={msg} />
      <h4>This month by provider</h4>
      {rows.length === 0 ? (
        <p className="fine">No provider requests this month.</p>
      ) : (
        <table className="qty" id="ds-usage-table">
          <thead>
            <tr>
              <th>Provider</th>
              <th>Today</th>
              <th>Month</th>
              <th>Cached</th>
              <th>Failed</th>
              <th>Blocked</th>
              <th>Estimated cost</th>
              <th>Budget</th>
              <th>Limits (day / month)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.provider}-${r.integration_id}`}>
                <td>{r.provider}</td>
                <td>{r.today}</td>
                <td>{r.month}</td>
                <td>{r.cached}</td>
                <td>{r.failed}</td>
                <td>{r.blocked}</td>
                <td>{money(Math.round(Number(r.cost_micro) / 10_000))}</td>
                <td>{r.paid ? money(r.monthly_budget_cents == null ? null : Number(r.monthly_budget_cents)) : 'free'}</td>
                <td>
                  {r.daily_request_limit ?? '—'} / {r.monthly_request_limit ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ product search (everyone) */

const EXAMPLES = ['36 x 80 exterior fiberglass door', '24,000 BTU mini split', 'heat pump water heater', '1/2 inch drywall 4x8', '2x4x8 pressure-treated lumber', 'bath exhaust fan'];

export function ProductSearchContent() {
  const api = useApi();
  const ed = useEditor();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<{ source: string; priced: boolean; sort: 'relevance' | 'price' | 'name' }>({ source: '', priced: false, sort: 'relevance' });
  const [cmp, setCmp] = useState<number[]>([]);
  const [saved, setSaved] = useState<Record<number, string>>({});
  if (!api) return <div className="note warn">Product search needs the server.</div>;
  const search = async (term = q) => {
    if (term.trim().length < 2) return;
    setBusy(true);
    setErr(null);
    setCmp([]);
    setSaved({});
    const res = await api.req<Row>('GET', `search?q=${encodeURIComponent(term.trim())}`);
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? 'Search failed.');
    setR(res.data);
  };
  const results: (Row & { idx: number })[] = (r?.results ?? []).map((x: Row, idx: number) => ({ ...x, idx }));
  let shown = results.filter((x) => (!filter.source || x.source === filter.source) && (!filter.priced || x.price));
  if (filter.sort === 'price') shown = [...shown].sort((a, b) => (a.price?.amountCents ?? Infinity) - (b.price?.amountCents ?? Infinity));
  if (filter.sort === 'name') shown = [...shown].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const compared = results.filter((x) => cmp.includes(x.idx));
  return (
    <div className="product-search" id="product-search">
      <form
        className="actions-left"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input className="input" style={{ flex: 1, minWidth: 240 }} placeholder="Search products, e.g. 24,000 BTU mini split" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} id="ps-q" />
        <button className="btn primary" disabled={busy || q.trim().length < 2} id="ps-go">
          {busy ? 'Searching…' : 'Search'}
        </button>
      </form>
      <p className="fine">
        Examples:{' '}
        {EXAMPLES.map((x) => (
          <button
            key={x}
            className="btn ghost small"
            onClick={() => {
              setQ(x);
              void search(x);
            }}
          >
            {x}
          </button>
        ))}
      </p>
      {err && <div className="note bad">{err}</div>}
      {r && (
        <>
          <p className="fine" id="ps-sources">
            {r.sources.map((s: Row) => (
              <span key={s.source} className={`tag ${s.status === 'ok' ? 'ok' : s.status === 'failed' ? 'bad' : ''}`} title={s.message ?? ''}>
                {s.label}: {s.status === 'ok' ? `${s.count}${s.cached ? ' (cached)' : ''}` : s.status}
                {s.message ? ` — ${s.message}` : ''}
              </span>
            ))}{' '}
            Prices near {r.zip}. Only the search words are sent to outside sources.
          </p>
          <div className="actions-left">
            <label>
              Source{' '}
              <select className="input" value={filter.source} onChange={(e) => setFilter({ ...filter, source: e.target.value })} id="ps-filter-source">
                <option value="">all</option>
                {r.sources.map((s: Row) => (
                  <option key={s.source} value={s.source}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={filter.priced} onChange={(e) => setFilter({ ...filter, priced: e.target.checked })} /> with a price
            </label>
            <label>
              Sort{' '}
              <select className="input" value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value as 'relevance' })} id="ps-sort">
                <option value="relevance">by source</option>
                <option value="price">price, low to high (unpriced last)</option>
                <option value="name">name</option>
              </select>
            </label>
          </div>
          {shown.length === 0 ? (
            <p id="ps-none">No products found. Try fewer words, a brand or a model number.</p>
          ) : (
            <table className="qty" id="ps-results">
              <thead>
                <tr>
                  <th>Compare</th>
                  <th>Product</th>
                  <th>Manufacturer / model</th>
                  <th>Identifiers</th>
                  <th>Key specifications</th>
                  <th>Price</th>
                  <th>Source</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={x.idx} data-source={x.source}>
                    <td>
                      <input type="checkbox" aria-label={`Compare ${x.name}`} checked={cmp.includes(x.idx)} onChange={(e) => setCmp(e.target.checked ? [...cmp, x.idx].slice(-4) : cmp.filter((c) => c !== x.idx))} />
                    </td>
                    <td>
                      {x.url ? <Ext href={x.url}>{x.name}</Ext> : x.name}
                      {x.category && <div className="fine">{x.category}</div>}
                    </td>
                    <td>
                      {x.manufacturer}
                      {x.brand && x.brand !== x.manufacturer ? ` · ${x.brand}` : ''}
                      {x.model && <div className="fine">model {x.model}</div>}
                    </td>
                    <td className="fine">
                      {x.sku && <div>SKU {x.sku}</div>}
                      {x.gtin && <div>GTIN {x.gtin}</div>}
                      {x.mpn && <div>MPN {x.mpn}</div>}
                    </td>
                    <td className="fine">{x.specs.slice(0, 4).map((s: Row) => `${s.name}: ${s.value}`).join('; ') || '—'}</td>
                    <td>
                      {x.price ? (
                        <>
                          <b>${(x.price.amountCents / 100).toFixed(2)}</b>
                          {x.price.sellUnit ? ` / ${x.price.sellUnit}` : ''}
                          <div className="fine">
                            {x.price.basis} · {x.price.supplier ?? ''} · {when(x.price.observedAt)}
                            {x.price.zip ? ` · ${x.price.zip}` : ''}
                            {x.price.stale ? ' · stale' : ''}
                          </div>
                          <div className="fine">{x.price.source}</div>
                        </>
                      ) : (
                        <span className="muted">No price</span>
                      )}
                      {x.availability && <div className="fine">{x.availability}</div>}
                      {x.delivery && <div className="fine">{x.delivery}</div>}
                    </td>
                    <td className="fine">
                      {x.sourceLabel}
                      <div>verified {x.verifiedAt ? when(x.verifiedAt) : '—'}</div>
                    </td>
                    <td>
                      {x.record && !saved[x.idx] && (
                        <button
                          className="btn ghost"
                          onClick={async () => {
                            const s = await api.req<Row>('POST', 'catalog/save-external', { record: x.record });
                            setSaved({ ...saved, [x.idx]: s.ok ? 'saved' : (s.status === 401 ? 'sign in to save' : s.error ?? 'failed') });
                          }}
                        >
                          Save to catalog
                        </button>
                      )}
                      {saved[x.idx] && <span className="fine">{saved[x.idx]}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {compared.length >= 2 && (
            <div id="ps-compare">
              <h4>Side by side</h4>
              <table className="qty">
                <tbody>
                  {[
                    ['Product', (x: Row) => x.name],
                    ['Manufacturer', (x: Row) => x.manufacturer ?? '—'],
                    ['Model', (x: Row) => x.model ?? '—'],
                    ['Price', (x: Row) => (x.price ? `$${(x.price.amountCents / 100).toFixed(2)} (${x.price.basis}, ${when(x.price.observedAt)})` : 'No price')],
                    ['Specifications', (x: Row) => x.specs.map((s: Row) => `${s.name}: ${s.value}`).join('; ') || '—'],
                    ['Source', (x: Row) => x.sourceLabel],
                  ].map(([label, f]) => (
                    <tr key={label as string}>
                      <th>{label as string}</th>
                      {compared.map((x) => (
                        <td key={x.idx}>{(f as (x: Row) => string)(x)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <p className="fine">
        <button className="btn ghost small" onClick={() => ed.setUi({ modal: 'data-sources' })}>
          Data sources…
        </button>
      </p>
    </div>
  );
}
