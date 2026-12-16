/**
 * Server: sign-in and first setup, server projects (upload browser projects, save revisions,
 * open, history and restore), supplier integration management, catalog lookup, and the
 * administrator's health and backup view. Talks to apps/api through the same-origin /api/ proxy.
 * Prices appear only with their basis, source and date; otherwise "No price".
 */
import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { Design } from '@contain3r/model/v4';
import { SPEC_KEYS, SUPPLIER_DIRECTORY, SUPPLIER_DIRECTORY_CHECKED, UNITS, categoryPaths, directoryByWebsite, directorySearchUrl } from '@contain3r/catalog';
import { ServerApi, apiBase, bytes, canonical, getLink, saveToServer, setLink, sha256, when, type Me } from '../server';
import { useEditor, useStore, useUi } from './hooks';
import { PasswordChange, Sharing, Users } from './Accounts';
import { Compare, DeliveryTerms, ImportHistory, LinkOffer, OfferPrices, PriceFileImport, PriceText, SupplierOffers } from './Pricing';

type Tab = 'account' | 'projects' | 'users' | 'suppliers' | 'catalog' | 'status';
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

let shared: ServerApi | null = null;
export function useApi(): ServerApi | null {
  const { ui } = useUi();
  const base = apiBase(ui.deployment);
  return useMemo(() => {
    if (!base) return null;
    if (!shared || shared.base !== base) shared = new ServerApi(base);
    return shared;
  }, [base]);
}

function Field({ label, children, id }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}
function Err({ msg }: { msg: string | null }) {
  return msg ? (
    <div className="note bad" role="alert">
      {msg}
    </div>
  ) : null;
}

export function ServerContent() {
  const api = useApi();
  const [tab, setTab] = useState<Tab>('account');
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [tokenRequired, setTokenRequired] = useState(false);
  const refresh = useCallback(async () => {
    if (!api) return;
    const s = await api.req<{ needsSetup: boolean; tokenRequired?: boolean }>('GET', 'auth/setup');
    setNeedsSetup(!!s.data?.needsSetup);
    setTokenRequired(!!s.data?.tokenRequired);
    setMe(await api.me());
  }, [api]);
  useEffect(() => void refresh(), [refresh]);
  if (!api)
    return (
      <div className="note warn" id="server-none">
        No server is connected to this copy of Contain3r. Your designs are kept in this browser (and in files you save). On the development
        server, the administrator connects the server by running <code>sudo bash deploy/install-root.sh</code> once (DEVELOPMENT.md).
      </div>
    );
  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: 'account', label: me ? 'Account' : 'Sign in', show: true },
    { id: 'projects', label: 'Projects', show: !!me },
    { id: 'users', label: 'Users', show: me?.user.role === 'admin' },
    { id: 'suppliers', label: 'Suppliers', show: !!me },
    { id: 'catalog', label: 'Catalog', show: !!me },
    { id: 'status', label: 'Server status', show: me?.user.role === 'admin' },
  ];
  return (
    <div className="about">
      <div className="tabs" role="tablist" aria-label="Server">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} id={`server-tab-${t.id}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
      </div>
      <div className="about-body" role="tabpanel">
        {me === undefined && <p>Connecting…</p>}
        {me !== undefined && tab === 'account' && <Account api={api} me={me} needsSetup={needsSetup} tokenRequired={tokenRequired} onChange={refresh} />}
        {me?.user.must_change_password && tab !== 'account' && <PasswordChange api={api} required onDone={refresh} />}
        {me && !me.user.must_change_password && tab === 'projects' && <Projects api={api} meId={me.user.id} />}
        {me && !me.user.must_change_password && tab === 'users' && <Users api={api} meId={me.user.id} />}
        {me && !me.user.must_change_password && tab === 'suppliers' && <Suppliers api={api} admin={me.user.role === 'admin'} />}
        {me && !me.user.must_change_password && tab === 'catalog' && <Catalog api={api} />}
        {me && !me.user.must_change_password && tab === 'status' && <Status api={api} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ account */

function Account({ api, me, needsSetup, tokenRequired, onChange }: { api: ServerApi; me: Me | null; needsSetup: boolean; tokenRequired: boolean; onChange: () => Promise<void> }) {
  const [f, setF] = useState({ email: '', password: '', name: '', token: '' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (me)
    return (
      <div id="server-account">
        <p>
          Signed in as <b>{me.user.display_name}</b> ({me.user.email}, {me.user.role === 'admin' ? 'administrator' : 'member'}).
        </p>
        {me.user.must_change_password ? <PasswordChange api={api} required onDone={onChange} /> : null}
        <button
          className="btn"
          id="server-signout"
          onClick={async () => {
            await api.req('POST', 'auth/logout');
            api.csrf = '';
            await onChange();
          }}
        >
          Sign out
        </button>
        {!me.user.must_change_password && <PasswordChange api={api} required={false} onDone={onChange} />}
      </div>
    );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    if (needsSetup) {
      const r = await api.req('POST', 'auth/setup', { ...(tokenRequired ? { setupToken: f.token.trim() } : {}), email: f.email, displayName: f.name, password: f.password });
      if (!r.ok) {
        setErr(r.error ?? 'Setup failed');
        setBusy(false);
        return;
      }
    }
    const r = await api.login(f.email, f.password);
    setBusy(false);
    if (!r.ok) setErr(r.error ?? 'Sign-in failed');
    else await onChange();
  };
  return (
    <form onSubmit={submit} id="server-signin" style={{ maxWidth: 460 }}>
      {needsSetup && (
        <div className="note info">
          {tokenRequired ? (
            <>
              First start: create the administrator account. You are connecting from a public address, so the one-time setup token from <code>~/contain3r-data/secrets/setup-token</code> on the server is needed.
            </>
          ) : (
            <>First start: no accounts exist yet. Create the administrator account; it can manage users, data sources and backups.</>
          )}
        </div>
      )}
      {needsSetup && (
        <>
          {tokenRequired && (
            <Field label="Setup token" id="srv-token">
              <input id="srv-token" value={f.token} onChange={set('token')} autoComplete="off" required />
            </Field>
          )}
          <Field label="Your name" id="srv-name">
            <input id="srv-name" value={f.name} onChange={set('name')} required maxLength={120} />
          </Field>
        </>
      )}
      <Field label="Email" id="srv-email">
        <input id="srv-email" type="email" value={f.email} onChange={set('email')} autoComplete="username" required />
      </Field>
      <Field label="Password" id="srv-password">
        <input id="srv-password" type="password" value={f.password} onChange={set('password')} autoComplete={needsSetup ? 'new-password' : 'current-password'} required minLength={needsSetup ? 12 : 1} />
      </Field>
      <Err msg={err} />
      <button className="btn primary" type="submit" disabled={busy} id="srv-submit">
        {needsSetup ? 'Create administrator and sign in' : 'Sign in'}
      </button>
    </form>
  );
}

/* ------------------------------------------------------------ projects */

function Projects({ api, meId }: { api: ServerApi; meId: string }) {
  const ed = useEditor();
  const s = useStore();
  const [server, setServer] = useState<Row[]>([]);
  const [local, setLocal] = useState<{ id: string; name: string; updatedAt: string; status: string }[]>([]);
  const [link, setLinkState] = useState<Awaited<ReturnType<typeof getLink>>>(null);
  const [msg, setMsg] = useState<{ tone: 'info' | 'bad' | 'warn'; text: string } | null>(null);
  const [conflict, setConflict] = useState(false);
  const [history, setHistory] = useState<{ project: Row; revs: Row[] } | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await api.req<Row[]>('GET', 'projects');
    if (r.ok) setServer(r.data);
    const list = await ed.repo.list();
    const rows = [];
    for (const p of list) {
      const l = await getLink(ed.repo, p.id);
      rows.push({ id: p.id, name: p.name, updatedAt: p.updatedAt, status: l ? `on server (revision ${l.rev})` : 'only in this browser' });
    }
    setLocal(rows);
    setLinkState(await getLink(ed.repo, ed.store.doc.id));
  }, [api, ed]);
  useEffect(() => void load(), [load, s.doc.id]);

  const saveCurrent = async () => {
    setBusy(true);
    setConflict(false);
    await ed.saver.flush();
    const r = await saveToServer(api, ed.repo, ed.store.doc);
    setBusy(false);
    if (r.kind === 'conflict') {
      setConflict(true);
      setMsg({ tone: 'warn', text: `${r.message} Nothing was overwritten.` });
    } else if (r.kind === 'error') setMsg({ tone: 'bad', text: r.message });
    else setMsg({ tone: 'info', text: r.kind === 'created' ? 'Saved to the server as a new project (revision 1).' : r.unchanged ? 'The server already has this version.' : `Saved as revision ${r.rev}.` });
    await load();
  };

  /** Open a server project; a different local copy of the same design is kept as a duplicate first. */
  const open = async (id: string, rev?: number) => {
    setBusy(true);
    const r = rev ? await api.req<Row>('GET', `projects/${id}/revisions/${rev}`) : await api.req<Row>('GET', `projects/${id}`);
    if (!r.ok) {
      setBusy(false);
      return setMsg({ tone: 'bad', text: r.error ?? 'Could not open' });
    }
    const doc = r.data.doc as Design;
    const serverSha = r.data.doc_sha256 as string;
    await ed.saver.flush();
    const localCopy = await ed.repo.load(doc.id).catch(() => null);
    let kept = '';
    if (localCopy?.ok && (await sha256(canonical(localCopy.design))) !== serverSha) {
      const { newId } = await import('@contain3r/model/v4');
      const copy = structuredClone(localCopy.design);
      copy.id = newId();
      copy.name = `${copy.name} (local copy ${new Date().toLocaleDateString()})`.slice(0, 120);
      await ed.repo.save(copy);
      kept = ` Your different local version was kept as “${copy.name}”.`;
    }
    ed.store.load(doc);
    ed.saver.markDirty();
    await ed.saver.flush();
    const projectRev = rev ? (await api.req<Row>('GET', `projects/${id}`)).data?.current_rev : r.data.current_rev;
    await setLink(ed.repo, doc.id, { projectId: id, rev: projectRev ?? r.data.rev, sha256: serverSha, at: new Date().toISOString() });
    await ed.repo.setSetting('lastProject', doc.id).catch(() => {});
    setBusy(false);
    setMsg({ tone: 'info', text: `Opened “${doc.name}” from the server.${kept}` });
    await load();
  };

  const uploadAll = async () => {
    setBusy(true);
    await ed.saver.flush();
    const results: string[] = [];
    for (const p of local) {
      const r = await ed.repo.load(p.id);
      if (!r.ok) {
        results.push(`${p.name}: could not be read (${r.error})`);
        continue;
      }
      const up = await api.req<Row>('POST', 'projects/import', { text: JSON.stringify(r.design), source: 'browser-import' });
      if (!up.ok) results.push(`${p.name}: ${up.error}`);
      else {
        if (up.data.status !== 'exists-different') await setLink(ed.repo, p.id, { projectId: up.data.id, rev: up.data.rev, sha256: up.data.sha256, at: new Date().toISOString() });
        results.push(`${p.name}: ${{ imported: 'uploaded', 'already-imported': 'already on the server', 'exists-different': 'on the server with different content (not changed; open it or save from the editor to resolve)' }[up.data.status as string]}`);
      }
    }
    setBusy(false);
    setMsg({ tone: 'info', text: `Upload finished. Browser copies are unchanged. ${results.join(' · ')}` });
    await load();
  };

  return (
    <div id="server-projects">
      <h3>This design</h3>
      <p className="fine">
        “{s.doc.name}” — {link ? `on the server, revision ${link.rev} (saved ${when(link.at)})` : 'not on the server yet'}.
      </p>
      <div className="row">
        <button className="btn primary" onClick={() => void saveCurrent()} disabled={busy} id="server-save">
          Save to server
        </button>
        {conflict && link && (
          <button className="btn" onClick={() => void open(link.projectId)} disabled={busy} id="server-load-theirs">
            Load the server version (keeps yours as a copy)
          </button>
        )}
      </div>
      {msg && (
        <div className={`note ${msg.tone}`} role="status" id="server-msg">
          {msg.text}
        </div>
      )}
      <h3>Projects in this browser</h3>
      <p className="fine">Uploading copies browser projects to the server as revision 1. Nothing in the browser is changed or deleted, and a project already uploaded is not duplicated.</p>
      <table className="qty" id="server-local">
        <tbody>
          {local.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td className="fine">{when(p.updatedAt)}</td>
              <td>{p.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn" onClick={() => void uploadAll()} disabled={busy || !local.length} id="server-upload-all">
        Upload browser projects to the server
      </button>
      {(
        [
          ['My projects', server.filter((p) => p.mine), 'You have no projects on the server yet. Save this design to the server to start one.'],
          ['Shared with me', server.filter((p) => !p.mine), 'Nothing is shared with you yet. A project owner shares it under Sharing.'],
        ] as [string, Row[], string][]
      ).map(([title, rows, empty]) => (
        <div className="project-group" key={title}>
          <h3>{title}</h3>
          <table className="qty" id={title === 'My projects' ? 'server-list' : 'server-shared'}>
            <thead>
              <tr>
                <th>Name</th>
                {title !== 'My projects' && <th>Owner</th>}
                <th className="n">Revision</th>
                <th>Saved</th>
                <th>Your role</th>
                <th>People</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <Fragment key={p.id}>
                  <tr data-project={p.name}>
                    <td>{p.name}</td>
                    {title !== 'My projects' && <td>{p.owner_name}</td>}
                    <td className="n">{p.current_rev}</td>
                    <td>{when(p.saved_at)}</td>
                    <td>{p.role}</td>
                    <td className="fine">{p.member_count > 1 ? `${p.member_count} people` : 'only you'}</td>
                    <td className="row">
                      <button className="btn small" onClick={() => void open(p.id)} disabled={busy}>
                        Open
                      </button>
                      <button className="btn small" onClick={async () => setHistory({ project: p, revs: (await api.req<Row[]>('GET', `projects/${p.id}/revisions`)).data ?? [] })}>
                        History
                      </button>
                      <button className="btn small" aria-expanded={sharing === p.id} onClick={() => setSharing(sharing === p.id ? null : p.id)}>
                        Sharing
                      </button>
                    </td>
                  </tr>
                  {sharing === p.id && (
                    <tr>
                      <td colSpan={7}>
                        <Sharing api={api} project={p} meId={meId} onChange={load} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={7} className="fine">
                    {empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ))}
      {history && (
        <div id="server-history">
          <h4>History of “{history.project.name}”</h4>
          <table className="qty">
            <tbody>
              {history.revs.map((r) => (
                <tr key={r.rev}>
                  <td className="n">{r.rev}</td>
                  <td>{when(r.created_at)}</td>
                  <td>{r.created_by}</td>
                  <td>{r.source === 'restore' ? `restored from ${r.restored_from}` : r.source}</td>
                  <td className="fine">{bytes(r.bytes)}</td>
                  <td className="row">
                    <button className="btn small" onClick={() => void open(history.project.id, r.rev)}>
                      Open this version
                    </button>
                    {r.rev !== history.project.current_rev && (
                      <button
                        className="btn small"
                        onClick={async () => {
                          const x = await api.req<Row>('POST', `projects/${history.project.id}/revisions/${r.rev}/restore`);
                          if (!x.ok) return setMsg({ tone: 'bad', text: x.error ?? 'Restore failed' });
                          setMsg({ tone: 'info', text: `Revision ${r.rev} restored as revision ${x.data.rev}. Nothing was deleted.` });
                          setHistory(null);
                          await open(history.project.id);
                        }}
                      >
                        Restore
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ suppliers */

function Suppliers({ api, admin }: { api: ServerApi; admin: boolean }) {
  const [list, setList] = useState<Row[]>([]);
  const [adapters, setAdapters] = useState<Row[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', kind: 'distributor', website: '' });
  const load = useCallback(async () => {
    const r = await api.req<Row[]>('GET', 'suppliers');
    if (r.ok) setList(r.data);
    else setErr(r.error ?? null);
    const a = await api.req<Row[]>('GET', 'integrations/adapters');
    if (a.ok) setAdapters(a.data);
  }, [api]);
  useEffect(() => void load(), [load]);
  return (
    <div id="server-suppliers">
      <p className="fine">
        Suppliers and their data connections. Only legitimate sources: open datasets, the supplier’s own account APIs under its terms, files the supplier gives you, and quotes.
        No scraping. Pricing coverage = linked products with a current price.
      </p>
      <Err msg={err} />
      <table className="qty" id="supplier-table">
        <thead>
          <tr>
            <th>Supplier</th>
            <th>Status</th>
            <th>Last successful sync</th>
            <th className="n">Products</th>
            <th className="n">Pricing coverage</th>
            <th>Last sync</th>
          </tr>
        </thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id} className="area-row" onClick={() => setOpen(open === s.id ? null : s.id)}>
              <td>
                <button className="linklike">{s.name}</button> <span className="fine">{s.kind}</span>
              </td>
              <td>{s.integrations_enabled ? `${s.integrations_enabled} enabled` : 'not connected'}</td>
              <td>{when(s.last_successful_sync)}</td>
              <td className="n">{s.product_count}</td>
              <td className="n">{s.pricing_coverage == null ? '—' : `${s.pricing_coverage}% (${s.priced_offer_count}/${s.offer_count})`}</td>
              <td className={s.last_sync?.errors ? 'bad' : ''}>{s.last_sync ? `${s.last_sync.status}${s.last_sync.errors ? `, ${s.last_sync.errors} errors` : ''}` : '—'}</td>
            </tr>
          ))}
          {!list.length && (
            <tr>
              <td colSpan={6} className="fine">
                No suppliers yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {open && <SupplierDetail api={api} admin={admin} supplier={list.find((s) => s.id === open)!} adapters={adapters} onChange={load} />}
      {admin && !list.some((s) => s.name === 'US EPA ENERGY STAR') && <EnergyStarPreset api={api} onDone={load} />}
      {admin && <DirectoryAdd api={api} existing={list} onDone={load} />}
      {admin && (
        <form
          className="row"
          style={{ marginTop: 10 }}
          id="supplier-add"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await api.req('POST', 'suppliers', { name: form.name, kind: form.kind, ...(form.website ? { website: form.website } : {}) });
            if (!r.ok) return setErr(r.error ?? null);
            setForm({ name: '', kind: 'distributor', website: '' });
            await load();
          }}
        >
          <input className="input" style={{ width: 200 }} placeholder="Supplier name" aria-label="Supplier name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <select className="input" style={{ width: 130 }} aria-label="Kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {['retail', 'distributor', 'manufacturer', 'dealer', 'service', 'data-source'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input className="input" style={{ width: 200 }} placeholder="https://… (optional)" aria-label="Website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          <button className="btn" type="submit">
            Add supplier
          </button>
        </form>
      )}
    </div>
  );
}

/** Add suppliers from the built-in directory (name, kind, website and a note; no products or prices). */
function DirectoryAdd({ api, existing, onDone }: { api: ServerApi; existing: Row[]; onDone: () => Promise<void> }) {
  // already added: the same website, or the same name
  const have = new Set(existing.map((s) => directoryByWebsite(s.website)?.key).filter(Boolean));
  const names = new Set(existing.map((s) => String(s.name).trim().toLowerCase()));
  const left = SUPPLIER_DIRECTORY.filter((d) => !have.has(d.key) && !names.has(d.name.toLowerCase()));
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  if (!left.length) return null;
  return (
    <div id="supplier-directory" className="panel-box">
      <button className="linklike" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} Add from the supplier directory ({left.length} available)
      </button>
      {open && (
        <>
          <p className="fine">
            Well-known US suppliers with their websites (checked {SUPPLIER_DIRECTORY_CHECKED}). None of these need an API key: they are links. Adding one records its name and website only: no products, prices or
            availability. Quantity lines link to the supplier&apos;s own site search; to use a price, record a quote or import the supplier&apos;s price file.
          </p>
          <div className="row" style={{ marginBottom: 6 }}>
            <button className="btn small" onClick={() => setPick(new Set(left.map((d) => d.key)))}>
              Select all
            </button>
            <button className="btn small" onClick={() => setPick(new Set())}>
              Clear
            </button>
          </div>
          <table className="qty">
            <tbody>
              {left.map((d) => (
                <tr key={d.key} data-key={d.key}>
                  <td>
                    <label>
                      <input type="checkbox" checked={pick.has(d.key)} onChange={(e) => setPick((p) => { const n = new Set(p); if (e.target.checked) n.add(d.key); else n.delete(d.key); return n; })} /> {d.name}
                    </label>
                  </td>
                  <td className="fine">{d.categories.join(', ')}</td>
                  <td className="fine">{d.coverage}</td>
                  <td>
                    <a href={d.website} target="_blank" rel="noopener noreferrer">
                      website
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            className="btn primary"
            id="supplier-directory-add"
            disabled={!pick.size}
            onClick={async () => {
              const errs: string[] = [];
              for (const d of left.filter((x) => pick.has(x.key))) {
                const r = await api.req('POST', 'suppliers', { name: d.name, kind: d.kind, website: d.website, notes: `${d.coverage}. ${d.notes} (supplier directory ${SUPPLIER_DIRECTORY_CHECKED})` });
                if (!r.ok) errs.push(`${d.name}: ${r.error}`);
              }
              setMsg(errs.length ? errs.join(' · ') : `Added ${pick.size} supplier${pick.size === 1 ? '' : 's'}.`);
              setPick(new Set());
              await onDone();
            }}
          >
            Add selected
          </button>
          {msg && <p className="fine" role="status">{msg}</p>}
        </>
      )}
    </div>
  );
}

function SupplierSearch({ website }: { website: string | null }) {
  const d = directoryByWebsite(website);
  const [q, setQ] = useState('');
  if (!d?.searchUrl) return null;
  const url = directorySearchUrl(d, q);
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (url) window.open(url, '_blank', 'noopener,noreferrer'); }} id="supplier-site-search">
      <input className="input" style={{ width: 220 }} placeholder={`Search ${d.name}…`} aria-label={`Search ${d.name}`} value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn small" type="submit" disabled={!url}>
        Open search on their site
      </button>
    </form>
  );
}

function EnergyStarPreset({ api, onDone }: { api: ServerApi; onDone: () => Promise<void> }) {
  const [ok, setOk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="supplier-detail" id="energystar-preset">
      <h4>Real certified products: US EPA ENERGY STAR (open data)</h4>
      <p className="fine">
        Imports certified records from data.energystar.gov: every listed water heater, dehumidifier, ventilating and bath fan, ceiling fan and storm window, and single-zone
        mini-split heat pumps of 9,000–24,000 Btu/h (about 14,000 records). Specifications only: ENERGY STAR publishes no prices or availability, so these products show
        “No price” until a supplier quote or price file is added. Refreshed weekly.
      </p>
      <label className="fine">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} id="energystar-terms" /> I accept the use of data.energystar.gov open data (US EPA, US
        government work) for this catalog; the ENERGY STAR name and mark are not used to imply endorsement.
      </label>
      <div className="row">
        <button
          className="btn"
          id="energystar-add"
          disabled={!ok}
          onClick={async () => {
            const r = await api.req<Row>('POST', 'integrations/presets/energystar', { acceptTerms: true });
            setMsg(r.ok ? 'Added. The import runs in the background (a few minutes); its result appears in the supplier list.' : (r.error ?? 'failed'));
            await onDone();
          }}
        >
          Add and import
        </button>
      </div>
      {msg && <p className="fine">{msg}</p>}
    </div>
  );
}

function SupplierDetail({ api, admin, supplier, adapters, onChange }: { api: ServerApi; admin: boolean; supplier: Row; adapters: Row[]; onChange: () => Promise<void> }) {
  const [ints, setInts] = useState<Row[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState(adapters[0]?.key ?? 'manual');
  const [version, setVersion] = useState(0);
  const load = useCallback(async () => {
    const r = await api.req<Row[]>('GET', `suppliers/${supplier.id}/integrations`);
    if (r.ok) setInts(r.data);
  }, [api, supplier.id]);
  useEffect(() => void load(), [load]);
  const act = async (p: Promise<{ ok: boolean; error?: string }>) => {
    const r = await p;
    setErr(r.ok ? null : (r.error ?? 'failed'));
    await load();
    await onChange();
  };
  return (
    <div className="supplier-detail" id="supplier-detail">
      <h4>{supplier.name}</h4>
      <SupplierSearch website={supplier.website ?? null} />
      {supplier.website && (
        <p className="fine">
          <a href={supplier.website} target="_blank" rel="noopener noreferrer">
            {supplier.website}
          </a>
        </p>
      )}
      <Err msg={err} />
      {ints.map((i) => (
        <Integration key={i.id} api={api} admin={admin} i={i} adapter={adapters.find((a) => a.key === i.adapter)} act={act} />
      ))}
      {!ints.length && <p className="fine">No data connections. Quotes and price files do not need one: link products below and import the supplier’s price file, or record quotes from a product in the Catalog tab.</p>}
      {admin && (
        <div className="row">
          <select className="input" style={{ width: 300 }} value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Integration type">
            {adapters.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </select>
          <button className="btn" onClick={() => void act(api.req('POST', `suppliers/${supplier.id}/integrations`, { adapter: adding }))} id="integration-add">
            Add integration
          </button>
        </div>
      )}
      {supplier.kind !== 'data-source' && (
        <>
          <DeliveryTerms api={api} admin={admin} supplier={supplier} onChange={onChange} />
          <SupplierOffers api={api} supplierId={supplier.id} version={version} />
          <PriceFileImport
            api={api}
            supplierId={supplier.id}
            onDone={() => {
              setVersion((v) => v + 1);
              void onChange();
            }}
          />
          <ImportHistory api={api} supplierId={supplier.id} version={version} />
        </>
      )}
    </div>
  );
}

function Integration({ api, admin, i, adapter, act }: { api: ServerApi; admin: boolean; i: Row; adapter?: Row; act: (p: Promise<{ ok: boolean; error?: string }>) => Promise<void> }) {
  const [terms, setTerms] = useState({ version: i.terms_version ?? '', uses: (i.permitted_uses as string[]) ?? [] });
  const [creds, setCreds] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<Record<string, string>>(Object.fromEntries(Object.entries(i.settings ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? JSON.stringify(v) : String(v)])));
  const setNames = (i.credentials as { name: string; updatedAt: string }[]).map((c) => c.name);
  const run = i.last_run as Row | null;
  return (
    <div className="integration" data-adapter={i.adapter}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>{adapter?.name ?? i.adapter}</b>
        <span className={i.enabled ? 'chip met' : 'chip open'}>{i.enabled ? 'enabled' : 'disabled'}</span>
      </div>
      <p className="fine">
        {adapter?.description} <b>Needs:</b> {adapter?.requirements}
      </p>
      {run && (
        <p className={`fine ${run.status === 'failed' ? 'bad' : ''}`}>
          Last sync {when(run.finishedAt ?? run.startedAt)}: <b>{run.status}</b> — {run.message} {run.errors?.length ? `(${run.errors.length} errors: ${run.errors.slice(0, 3).map((e: Row) => e.message).join('; ')})` : ''}
        </p>
      )}
      {i.terms_accepted_at && (
        <p className="fine">
          Terms “{i.terms_version}” accepted {when(i.terms_accepted_at)} for: {(i.permitted_uses as string[]).join(', ')}.
        </p>
      )}
      {admin && (
        <>
          {!i.terms_accepted_at && (
            <div className="row">
              <input className="input" style={{ width: 260 }} placeholder="Terms version you accepted (e.g. title and date)" aria-label="Terms version" value={terms.version} onChange={(e) => setTerms({ ...terms, version: e.target.value })} />
              {['own-purchasing', 'estimating', 'price-comparison', 'catalog'].map((u) => (
                <label key={u} className="fine">
                  <input type="checkbox" checked={terms.uses.includes(u)} onChange={(e) => setTerms({ ...terms, uses: e.target.checked ? [...terms.uses, u] : terms.uses.filter((x) => x !== u) })} /> {u}
                </label>
              ))}
            </div>
          )}
          {(adapter?.settingFields ?? []).map((f: Row) => (
            <Field key={f.name} label={f.label} id={`set-${i.id}-${f.name}`}>
              <input id={`set-${i.id}-${f.name}`} value={settings[f.name] ?? ''} onChange={(e) => setSettings({ ...settings, [f.name]: e.target.value })} />
            </Field>
          ))}
          {(adapter?.credentialFields ?? []).map((f: Row) => (
            <Field key={f.name} label={`${f.label}${setNames.includes(f.name) ? ' (set)' : ''}`} id={`cred-${i.id}-${f.name}`}>
              <input id={`cred-${i.id}-${f.name}`} type="password" autoComplete="off" placeholder={setNames.includes(f.name) ? 'stored encrypted — type to replace' : ''} value={creds[f.name] ?? ''} onChange={(e) => setCreds({ ...creds, [f.name]: e.target.value })} />
            </Field>
          ))}
          <div className="row">
            <button
              className="btn small"
              onClick={() => {
                const parsed = Object.fromEntries(
                  Object.entries(settings)
                    .filter(([, v]) => v !== '')
                    .map(([k, v]) => [k, k === 'datasets' || k === 'zips' ? v.split(/[,\s]+/).filter(Boolean) : /^\d+$/.test(v) ? Number(v) : jsonObject(v) ?? v]),
                );
                const body: Row = { settings: parsed };
                if (!i.terms_accepted_at && terms.version && terms.uses.length) body.acceptTerms = { version: terms.version, permittedUses: terms.uses };
                void act(api.req('PATCH', `integrations/${i.id}`, body)).then(() => (Object.keys(creds).length ? act(api.req('PUT', `integrations/${i.id}/credentials`, { values: creds })) : undefined)).then(() => setCreds({}));
              }}
            >
              Save settings
            </button>
            <button className="btn small" onClick={() => void act(api.req('PATCH', `integrations/${i.id}`, { enabled: !i.enabled }))}>
              {i.enabled ? 'Disable' : 'Enable'}
            </button>
            {adapter?.canSync && (
              <button className="btn small" disabled={!i.enabled} onClick={() => void act(api.req('POST', `integrations/${i.id}/sync`))}>
                Sync now
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ catalog */

function Catalog({ api }: { api: ServerApi }) {
  const [mode, setMode] = useState<'q' | 'gtin' | 'model' | 'sku'>('q');
  const [term, setTerm] = useState('');
  const [mfr, setMfr] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [cat, setCat] = useState('');
  const [rng, setRng] = useState({ key: '', min: '', max: '', unit: 'mm' });
  const keyDef = rng.key ? (SPEC_KEYS as Record<string, { dimension?: string }>)[rng.key] : undefined;
  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const qs = new URLSearchParams({ ...(term || mode !== 'q' ? { [mode]: term } : {}), ...(mode === 'model' && mfr ? { manufacturer: mfr } : {}) });
    if (mode === 'q') {
      if (cat) qs.set('category', cat);
      if (rng.key && (rng.min || rng.max)) qs.append('spec', `${rng.key}:${rng.min}..${rng.max}${keyDef?.dimension ? `:${rng.unit}` : ''}`);
    }
    const r = await api.req<Row[]>('GET', `products?${qs}`);
    setErr(r.ok ? null : (r.error ?? null));
    setRows(r.ok ? r.data : []);
  };
  return (
    <div id="server-catalog">
      <form className="row" onSubmit={search}>
        <select className="input" style={{ width: 150 }} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="Search by">
          <option value="q">Text</option>
          <option value="gtin">UPC / GTIN</option>
          <option value="model">Model number</option>
          <option value="sku">Supplier SKU</option>
        </select>
        {mode === 'model' && <input className="input" style={{ width: 160 }} placeholder="Manufacturer (optional)" aria-label="Manufacturer" value={mfr} onChange={(e) => setMfr(e.target.value)} />}
        <input className="input" style={{ width: 240 }} placeholder="Search" aria-label="Search term" value={term} onChange={(e) => setTerm(e.target.value)} id="catalog-term" />
        <button className="btn" type="submit" id="catalog-search">
          Find
        </button>
      </form>
      {mode === 'q' && (
        <div className="row" style={{ marginTop: 6 }}>
          <select className="input" style={{ width: 230 }} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category" id="catalog-category">
            <option value="">All categories</option>
            {categoryPaths().map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select className="input" style={{ width: 200 }} value={rng.key} onChange={(e) => setRng({ ...rng, key: e.target.value })} aria-label="Specification" id="catalog-spec">
            <option value="">Any specification</option>
            {Object.entries(SPEC_KEYS as Record<string, { type: string; label: string }>)
              .filter(([, d]) => d.type === 'number')
              .map(([k, d]) => (
                <option key={k} value={k}>
                  {d.label}
                </option>
              ))}
          </select>
          <input className="input" style={{ width: 70 }} placeholder="min" aria-label="Minimum" value={rng.min} onChange={(e) => setRng({ ...rng, min: e.target.value })} id="catalog-min" />
          <input className="input" style={{ width: 70 }} placeholder="max" aria-label="Maximum" value={rng.max} onChange={(e) => setRng({ ...rng, max: e.target.value })} id="catalog-max" />
          {keyDef?.dimension && (
            <select className="input" style={{ width: 70 }} value={rng.unit} onChange={(e) => setRng({ ...rng, unit: e.target.value })} aria-label="Unit">
              {Object.entries(UNITS as Record<string, { dimension: string }>)
                .filter(([, u]) => u.dimension === keyDef.dimension)
                .map(([u]) => (
                  <option key={u}>{u}</option>
                ))}
            </select>
          )}
        </div>
      )}
      <Err msg={err} />
      {rows && (
        <table className="qty" id="catalog-results">
          <thead>
            <tr>
              <th>Manufacturer</th>
              <th>Product</th>
              <th>Model</th>
              <th>Data level</th>
              <th>Compare</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="area-row" onClick={async () => setDetail((await api.req<Row>('GET', `products/${p.id}`)).data)} data-product={p.id}>
                <td>{p.manufacturer}</td>
                <td>
                  <button className="linklike">{p.name}</button>
                  {p.synthetic && <span className="fine"> (synthetic test record)</span>}
                </td>
                <td>{p.model ?? '—'}</td>
                <td>
                  {p.level}
                  {p.matched &&
                    Object.entries(p.matched as Record<string, { value: number; unit: string | null }>).map(([k, v]) => (
                      <div key={k} className="fine">
                        {k}: {v.value} {v.unit ?? ''}
                      </div>
                    ))}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    aria-label={`Compare ${p.manufacturer} ${p.model ?? p.name}`}
                    checked={picked.includes(p.id)}
                    disabled={!picked.includes(p.id) && picked.length >= 4}
                    onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))}
                  />
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="fine">
                  Nothing found. Missing products are not invented: add them from a data sheet or a supplier file.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {picked.length > 0 && (
        <div className="row" style={{ marginTop: 6 }}>
          <button className="btn" id="compare-open" disabled={picked.length < 2} onClick={() => setComparing(true)}>
            Compare {picked.length} {picked.length < 2 ? '(choose 2 to 4)' : ''}
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              setPicked([]);
              setComparing(false);
            }}
          >
            Clear
          </button>
        </div>
      )}
      {comparing && picked.length >= 2 && <Compare api={api} ids={picked} onClose={() => setComparing(false)} />}
      {detail && <ProductDetail api={api} id={detail.id} initial={detail} key={detail.id} />}
    </div>
  );
}

function ProductDetail({ api, id, initial }: { api: ServerApi; id: string; initial: Row }) {
  const [p, setP] = useState<Row>(initial);
  const [zip, setZip] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (zip && !/^\d{5}$/.test(zip)) return;
    const r = await api.req<Row>('GET', `products/${id}${zip ? `?zip=${zip}` : ''}`);
    if (r.ok) setP(r.data);
  }, [api, id, zip]);
  useEffect(() => void reload(), [reload]);
  const r = p.record as Row;
  return (
    <div className="supplier-detail" id="product-detail">
      <h4>
        {r.manufacturer} {r.model} — {r.name}
      </h4>
      <p className="fine">
        Data level <b>{p.level}</b> · source: {r.verification?.source?.ref}
        {r.verification?.source?.retrievedAt ? `, retrieved ${when(r.verification.source.retrievedAt)}` : ''}
      </p>
      {r.specs?.length > 0 && (
        <table className="qty">
          <tbody>
            {(r.specs as Row[]).map((s, k) => (
              <tr key={k}>
                <td>{s.key}</td>
                <td>
                  {String(s.value)} {s.unit ?? ''}
                </td>
                <td className="fine">{s.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h4>Suppliers and prices</h4>
        <input className="input" style={{ width: 90 }} placeholder="ZIP" aria-label="Prices for ZIP" inputMode="numeric" value={zip} onChange={(e) => setZip(e.target.value.trim())} id="product-zip" />
      </div>
      <p className="fine">{zip ? `Prices for ZIP ${zip} and prices that apply everywhere.` : 'Prices that apply everywhere. A price recorded for one ZIP code shows only when you enter that ZIP.'}</p>
      <table className="qty" id="product-offers">
        <tbody>
          {(p.offers as Row[]).map((o) => (
            <Fragment key={o.offer.id}>
              <tr data-offer={o.offer.id}>
                <td>{o.supplierName}</td>
                <td>{o.offer.supplierSku ?? ''}</td>
                <td>
                  <PriceText p={o.price} unit={o.offer.sellUnit.unit} />
                </td>
                <td>
                  <button className="linklike" onClick={() => setOpen(open === o.offer.id ? null : o.offer.id)} aria-expanded={open === o.offer.id}>
                    {open === o.offer.id ? 'Hide prices' : `Prices (${o.history})`}
                  </button>
                </td>
              </tr>
              {open === o.offer.id && (
                <tr>
                  <td colSpan={4}>
                    <OfferPrices api={api} offer={o.offer} onChange={reload} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {!p.offers.length && (
            <tr>
              <td className="fine">No supplier offers linked. No price.</td>
            </tr>
          )}
        </tbody>
      </table>
      <LinkOffer api={api} productId={id} onDone={reload} />
    </div>
  );
}

/* ------------------------------------------------------------ status */

function Status({ api }: { api: ServerApi }) {
  const [h, setH] = useState<Row | null>(null);
  const [backups, setBackups] = useState<Row[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    setH((await api.req<Row>('GET', 'admin/health')).data);
    setBackups((await api.req<Row[]>('GET', 'admin/backups')).data ?? []);
  }, [api]);
  useEffect(() => void load(), [load]);
  if (!h) return <p>Loading…</p>;
  const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
  return (
    <div id="server-status">
      {h.warnings?.length > 0 && (
        <div className="note warn" id="server-warnings">
          {(h.warnings as string[]).map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
      )}
      <table className="qty kv">
        <tbody>
          <tr>
            <th>API</th>
            <td>
              {h.version}, up {Math.round(h.uptimeS / 60)} min, schema {h.schema.current}/{h.schema.latest}
            </td>
          </tr>
          <tr>
            <th>CPU load</th>
            <td>
              {h.load.join(' / ')} (1/5/15 min) on {h.cpus} CPUs
            </td>
          </tr>
          <tr>
            <th>Memory</th>
            <td>
              {bytes(h.memory.availableBytes)} free of {bytes(h.memory.totalBytes)} ({pct(h.memory.availableBytes, h.memory.totalBytes)}); API process {bytes(h.memory.processRssBytes)}
            </td>
          </tr>
          {(h.disks as Row[]).map((d) => (
            <tr key={d.path}>
              <th>Disk</th>
              <td>
                {bytes(d.freeBytes)} free of {bytes(d.totalBytes)} at {d.path}
              </td>
            </tr>
          ))}
          <tr>
            <th>Database</th>
            <td>
              {bytes(h.database.bytes)}, {h.database.connections} connections
            </td>
          </tr>
          <tr>
            <th>Jobs</th>
            <td>{Object.entries(h.jobs).map(([k, v]) => `${v} ${k}`).join(', ') || 'none'}</td>
          </tr>
          <tr>
            <th>Backups</th>
            <td>{bytes(h.backupBytes)} on disk</td>
          </tr>
        </tbody>
      </table>
      <div className="row">
        <button
          className="btn"
          id="backup-now"
          onClick={async () => {
            const r = await api.req<Row>('POST', 'admin/backups');
            setMsg(r.ok ? (r.data.alreadyQueued ? 'A backup is already queued.' : 'Backup queued; it is restore-tested when done.') : (r.error ?? 'failed'));
            setTimeout(() => void load(), 3000);
          }}
        >
          Back up now
        </button>
        <button className="btn" onClick={() => void load()}>
          Refresh
        </button>
      </div>
      {msg && <p className="fine">{msg}</p>}
      <table className="qty" id="backup-list">
        <thead>
          <tr>
            <th>Started</th>
            <th>Status</th>
            <th>Size</th>
            <th>Restore test</th>
          </tr>
        </thead>
        <tbody>
          {backups.map((b) => (
            <tr key={b.id}>
              <td>{when(b.started_at)}</td>
              <td>{b.status}</td>
              <td>{bytes(b.bytes)}</td>
              <td>{b.verified_at ? `passed ${when(b.verified_at)}` : b.status === 'ok' ? 'not yet' : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A setting typed as a JSON object (for example per-dataset filters) is kept as an object. */
function jsonObject(v: string): Record<string, unknown> | null {
  if (!v.trim().startsWith('{')) return null;
  try {
    const o = JSON.parse(v) as unknown;
    return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
