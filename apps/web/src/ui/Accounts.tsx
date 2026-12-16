/**
 * Accounts and sharing on the server: the administrator's user list (add people with a temporary
 * password, rename, change role, reset the password, disable), your own password change (asked
 * for after an administrator set it), and a project's sharing (members by email, with a role).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { when, type ServerApi } from '../server';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export const PROJECT_ROLE_TEXT: Record<string, string> = {
  owner: 'Owner: edits, shares, archives',
  designer: 'Designer: edits the design',
  estimator: 'Estimator: views (quantities and costs)',
  purchaser: 'Purchaser: views (shopping lists)',
  viewer: 'Viewer: views only',
};
const ROLES = Object.keys(PROJECT_ROLE_TEXT);

/** A temporary password: 16 random characters from an unambiguous alphabet, in groups of four. */
export function temporaryPassword(): string {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = new Uint32Array(16);
  crypto.getRandomValues(r);
  const s = Array.from(r, (n) => A[n % A.length]).join('');
  return s.match(/.{4}/g)!.join('-');
}

function Msg({ m }: { m: { tone: 'info' | 'bad' | 'warn'; text: string } | null }) {
  return m ? (
    <div className={`note ${m.tone}`} role={m.tone === 'bad' ? 'alert' : 'status'}>
      {m.text}
    </div>
  ) : null;
}

/* ------------------------------------------------------------ your password */

export function PasswordChange({ api, required, onDone }: { api: ServerApi; required: boolean; onDone: () => Promise<void> }) {
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [m, setM] = useState<{ tone: 'info' | 'bad'; text: string } | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.next !== f.again) return setM({ tone: 'bad', text: 'The new passwords do not match.' });
    const r = await api.req('POST', 'auth/password', { current: f.current, next: f.next });
    if (!r.ok) return setM({ tone: 'bad', text: r.error ?? 'The password was not changed.' });
    setF({ current: '', next: '', again: '' });
    setM({ tone: 'info', text: 'Password changed. Your other sessions were signed out.' });
    await onDone();
  };
  return (
    <form onSubmit={submit} id="password-change" style={{ maxWidth: 460 }}>
      {required ? (
        <div className="note warn" id="password-required">
          An administrator set your password. Choose your own now (at least 12 characters).
        </div>
      ) : (
        <h3>Change your password</h3>
      )}
      <div className="field">
        <label htmlFor="pw-current">{required ? 'Temporary password' : 'Current password'}</label>
        <input id="pw-current" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required />
      </div>
      <div className="field">
        <label htmlFor="pw-next">New password</label>
        <input id="pw-next" type="password" autoComplete="new-password" minLength={12} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required />
      </div>
      <div className="field">
        <label htmlFor="pw-again">New password again</label>
        <input id="pw-again" type="password" autoComplete="new-password" minLength={12} value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} required />
      </div>
      <Msg m={m} />
      <button className="btn primary" type="submit" id="pw-submit">
        Change password
      </button>
    </form>
  );
}

/* ------------------------------------------------------------ users (administrator) */

export function Users({ api, meId }: { api: ServerApi; meId: string }) {
  const [list, setList] = useState<Row[]>([]);
  const [m, setM] = useState<{ tone: 'info' | 'bad' | 'warn'; text: string } | null>(null);
  const [f, setF] = useState({ name: '', email: '', role: 'member', password: temporaryPassword() });
  const load = useCallback(async () => {
    const r = await api.req<Row[]>('GET', 'users');
    if (r.ok) setList(r.data);
    else setM({ tone: 'bad', text: r.error ?? 'Could not list accounts' });
  }, [api]);
  useEffect(() => void load(), [load]);
  const act = async (p: Promise<{ ok: boolean; error?: string }>, ok: string) => {
    const r = await p;
    setM(r.ok ? { tone: 'info', text: ok } : { tone: 'bad', text: r.error ?? 'Failed' });
    await load();
    return r.ok;
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const pw = f.password;
    const done = await act(api.req('POST', 'users', { email: f.email.trim(), displayName: f.name.trim(), role: f.role, password: pw }), `Added ${f.name.trim()}. Give them their email and this temporary password: ${pw} (they choose their own at the first sign-in).`);
    if (done) setF({ name: '', email: '', role: 'member', password: temporaryPassword() });
  };
  return (
    <div id="server-users">
      <p className="fine">
        People who can sign in to this server. Members see only their own projects and the ones shared with them; administrators also manage accounts, suppliers, data
        sources and backups. Nothing is emailed: tell people their temporary password yourself.
      </p>
      <Msg m={m} />
      <table className="qty" id="users-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th className="n">Projects</th>
            <th>Last active</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((u) => (
            <tr key={u.id} data-email={u.email}>
              <td>
                <input
                  className="input"
                  aria-label={`Name of ${u.email}`}
                  defaultValue={u.display_name}
                  maxLength={120}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== u.display_name) void act(api.req('PATCH', `users/${u.id}`, { displayName: v }), `Renamed to ${v}.`);
                  }}
                />
              </td>
              <td>{u.email}</td>
              <td>
                <select className="input" aria-label={`Role of ${u.email}`} value={u.role} disabled={u.id === meId} onChange={(e) => void act(api.req('PATCH', `users/${u.id}`, { role: e.target.value }), `${u.display_name} is now ${e.target.value === 'admin' ? 'an administrator' : 'a member'}.`)}>
                  <option value="member">Member</option>
                  <option value="admin">Administrator</option>
                </select>
              </td>
              <td className="n">{u.project_count}</td>
              <td className="fine">{u.last_seen_at ? when(u.last_seen_at) : 'never'}</td>
              <td>{u.disabled_at ? <span className="bad">disabled</span> : u.must_change_password ? <span className="fine">temporary password</span> : 'active'}</td>
              <td className="row">
                {u.id !== meId && (
                  <>
                    <button
                      className="btn small"
                      onClick={() => {
                        const pw = temporaryPassword();
                        void act(api.req('PATCH', `users/${u.id}`, { password: pw }), `New temporary password for ${u.display_name}: ${pw} (their sessions were signed out).`);
                      }}
                    >
                      Reset password
                    </button>
                    <button className="btn small" onClick={() => void act(api.req('PATCH', `users/${u.id}`, { disabled: !u.disabled_at }), u.disabled_at ? `${u.display_name} can sign in again.` : `${u.display_name} is disabled and signed out. Their projects stay.`)}>
                      {u.disabled_at ? 'Enable' : 'Disable'}
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Add a person</h3>
      <form className="row wrap" onSubmit={add} id="user-add">
        <input className="input" style={{ width: 160 }} placeholder="Name" aria-label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={120} />
        <input className="input" style={{ width: 210 }} type="email" placeholder="Email" aria-label="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        <select className="input" style={{ width: 140 }} aria-label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
          <option value="member">Member</option>
          <option value="admin">Administrator</option>
        </select>
        <input className="input" style={{ width: 190 }} aria-label="Temporary password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={12} required />
        <button className="btn" type="button" onClick={() => setF({ ...f, password: temporaryPassword() })} title="Make another temporary password">
          New password
        </button>
        <button className="btn primary" type="submit" id="user-add-submit">
          Add
        </button>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------ sharing a project */

export function Sharing({ api, project, meId, onChange }: { api: ServerApi; project: Row; meId: string; onChange: () => Promise<void> }) {
  const [members, setMembers] = useState<Row[]>([]);
  const [m, setM] = useState<{ tone: 'info' | 'bad'; text: string } | null>(null);
  const [f, setF] = useState({ email: '', role: 'designer' });
  const canManage = project.role === 'owner';
  const load = useCallback(async () => {
    const r = await api.req<Row[]>('GET', `projects/${project.id}/members`);
    if (r.ok) setMembers(r.data);
  }, [api, project.id]);
  useEffect(() => void load(), [load]);
  const act = async (p: Promise<{ ok: boolean; error?: string }>, ok: string) => {
    const r = await p;
    setM(r.ok ? { tone: 'info', text: ok } : { tone: 'bad', text: r.error ?? 'Failed' });
    await load();
    await onChange();
    return r.ok;
  };
  return (
    <div id="server-sharing" className="panel-box">
      <h4>People on “{project.name}”</h4>
      <table className="qty">
        <tbody>
          {members.map((x) => (
            <tr key={x.id} data-email={x.email}>
              <td>
                {x.display_name}
                {x.id === meId ? ' (you)' : ''}
              </td>
              <td className="fine">{x.email}</td>
              <td>
                {canManage ? (
                  <select className="input" aria-label={`Role of ${x.email}`} value={x.role} onChange={(e) => void act(api.req('PUT', `projects/${project.id}/members`, { email: x.email, role: e.target.value }), `${x.display_name}: ${e.target.value}.`)}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                ) : (
                  x.role
                )}
              </td>
              <td>
                {canManage && (
                  <button className="btn small" aria-label={`Remove ${x.email}`} onClick={() => void act(api.req('DELETE', `projects/${project.id}/members/${x.id}`), `${x.display_name} no longer has access.`)}>
                    Remove
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Msg m={m} />
      {canManage ? (
        <form
          className="row wrap"
          id="share-add"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(api.req('PUT', `projects/${project.id}/members`, f), `Shared with ${f.email.trim()} as ${f.role}.`)) setF({ ...f, email: '' });
          }}
        >
          <input className="input" style={{ width: 220 }} type="email" placeholder="Their email on this server" aria-label="Share with (email)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          <select className="input" style={{ width: 240 }} aria-label="Their role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {PROJECT_ROLE_TEXT[r]}
              </option>
            ))}
          </select>
          <button className="btn primary" type="submit">
            Share
          </button>
        </form>
      ) : (
        <p className="fine">Only an owner can share this project.</p>
      )}
      <p className="fine">The person needs an account on this server (an administrator adds it under Users). Saves from several people never overwrite each other: a save based on an older revision is refused and both versions are kept.</p>
    </div>
  );
}
