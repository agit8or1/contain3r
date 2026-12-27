import { problems } from '../problems';
import { Fragment, useEffect, useState } from 'react';
import type { AboutTab } from '../editor';
import type { ProjectDetails } from 'contain3r:project-info';
import { RELEASE, fetchDeployment, loadProjectDetails, type Deployment } from '../version';

/** Status and changelog, loaded on first use; null while loading, a string on failure. */
function useProjectDetails(): ProjectDetails | string | null {
  const [d, setD] = useState<ProjectDetails | string | null>(null);
  useEffect(() => {
    let live = true;
    loadProjectDetails().then(
      (x) => live && setD(x),
      (e: Error) => live && setD(e.message),
    );
    return () => {
      live = false;
    };
  }, []);
  return d;
}
import { useEditor, useUi } from './hooks';

interface Health {
  status: string;
  version: string;
  schemaVersion: number | null;
  database: string;
}

/** Backend health, or null when no backend answers (opened from disk or not deployed). */
async function fetchHealth(api: string | undefined): Promise<Health | null> {
  if (location.protocol === 'file:' || !api) return null;
  try {
    const r = await fetch(new URL('health', new URL(api, location.href)).toString(), {
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (!r.ok) return null;
    return (await r.json()) as Health;
  } catch {
    return null;
  }
}

const TABS: { id: AboutTab; label: string }[] = [
  { id: 'about', label: 'Version' },
  { id: 'changes', label: "What's new" },
  { id: 'status', label: 'Development status' },
  { id: 'limitations', label: 'Known limitations' },
  { id: 'updates', label: 'Updates' },
];

const when = (iso: string | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export function AboutContent() {
  const ed = useEditor();
  const { ui } = useUi();
  const [tab, setTab] = useState<AboutTab>(ui.aboutTab);
  const [health, setHealth] = useState<Health | null | undefined>(undefined);
  const [live, setLive] = useState<Deployment | null | undefined>(undefined);
  const d = ui.deployment;
  useEffect(() => {
    void fetchHealth(d?.backend?.url).then(setHealth);
  }, [d?.backend?.url]);
  const pd = useProjectDetails();
  const st = pd && typeof pd === 'object' ? pd.status : null;
  const pending = (
    <p className="fine" id="about-details-pending">
      {typeof pd === 'string' ? pd : 'Loading…'}
    </p>
  );
  return (
    <div className="about">
      <div className="tabs" role="tablist" aria-label="About">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'active' : ''}
            id={`about-tab-${t.id}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === 'updates' && ui.update && <span className="update-dot" aria-label="update available" />}
          </button>
        ))}
      </div>
      <div className="about-body" role="tabpanel">
        {tab === 'about' && (
          <>
            <Acknowledgments />
            <table className="qty kv" id="about-versions">
              <tbody>
                <tr>
                  <th>Application</th>
                  <td>
                    <b>Contain3r v{d?.version ?? RELEASE.version}</b> ({d?.channel ?? RELEASE.channel})
                  </td>
                </tr>
                <tr>
                  <th>Build</th>
                  <td id="about-build">
                    {d
                      ? `${d.build} · commit ${d.commit}${d.dirty ? ' (with uncommitted changes)' : ''}`
                      : 'Local build (opened from disk or not deployed)'}
                  </td>
                </tr>
                <tr>
                  <th>Deployed</th>
                  <td>{when(d?.deployedAt)}</td>
                </tr>
                <tr>
                  <th>Frontend</th>
                  <td>
                    {RELEASE.version} <span className="fine">{d?.app ?? ''}</span>
                  </td>
                </tr>
                <tr>
                  <th>Backend</th>
                  <td id="about-backend">
                    {health === undefined
                      ? 'Checking…'
                      : health
                        ? `${health.version} (${health.status})`
                        : d?.backend
                          ? 'Not reachable — projects are kept in this browser'
                          : 'Not connected — projects are kept in this browser'}
                  </td>
                </tr>
                <tr>
                  <th>Database schema</th>
                  <td id="about-schema">
                    {health?.schemaVersion != null ? `migration ${health.schemaVersion} (${health.database})` : '—'}
                  </td>
                </tr>
                <tr>
                  <th>Current phase</th>
                  <td>
                    {RELEASE.phase.id} — {RELEASE.phase.name}
                  </td>
                </tr>
                {st ? (
                  <>
                <tr>
                  <th>Development</th>
                  <td>
                    <Bar percent={st.overall.percent} /> {st.overall.percent}% of {st.overall.total} acceptance criteria{' '}
                    <button className="linklike" onClick={() => setTab('status')}>
                      details
                    </button>
                  </td>
                </tr>
                <tr>
                  <th>Testing</th>
                  <td>
                    <Bar percent={st.overall.testedPercent} /> {st.overall.testedPercent}% proven by automated tests
                  </td>
                </tr>
                <tr>
                  <th>Release readiness</th>
                  <td>
                    <Bar percent={st.release.percent} /> {st.release.percent}% of {st.release.total} release criteria
                  </td>
                </tr>
                  </>
                ) : (
                  <tr>
                    <th>Development</th>
                    <td>{pending}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <p>Contain3r is a self-hosted, open-source planning tool for shipping-container homes.</p>
            <div className="note warn">
              Planning information only. Contain3r does not perform structural engineering, does not approve permits and
              does not provide prices. Container sizes follow ISO 668; interior sizes are typical published values.
            </div>
            <p className="fine">
              Includes Three.js (MIT), jsPDF (MIT), React (MIT), Immer (MIT), RBush (ISC), zod (MIT) and the Inter
              typeface (SIL OFL 1.1).
            </p>
          </>
        )}
        {tab === 'changes' && (
          <div id="about-changelog">
            {!pd || typeof pd === 'string' ? pending : null}
            {(pd && typeof pd === 'object' ? pd.changelog : []).map((c) => (
              <section key={c.title + c.date} className="change">
                <h3>
                  {c.title} {c.date && <span className="fine">{c.date}</span>}
                </h3>
                {c.groups.map((g) => (
                  <div key={g.heading}>
                    <h4>{g.heading}</h4>
                    <ul>
                      {g.items.map((it, i) => (
                        <li key={i}>{it}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))}
            <p className="fine">The full history is in CHANGELOG.md.</p>
          </div>
        )}
        {tab === 'status' && (st ? <StatusPage st={st} /> : pending)}
        {tab === 'limitations' && (
          <>
            <ProblemList />
            <ul id="about-limitations" className="limits">
              {!st && <li>{pending}</li>}
              {(st?.limitations ?? []).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </>
        )}
        {tab === 'updates' && (
          <div id="about-updates">
            {ui.update ? (
              <>
                <p>
                  <b>
                    Version {ui.update.version} build {ui.update.build}
                  </b>{' '}
                  (commit {ui.update.commit}, deployed {when(ui.update.deployedAt)}) is live. You are running{' '}
                  {d ? `build ${d.build}` : 'an older build'}.
                </p>
                <p>Reloading saves the open design first. If it cannot be saved, the page is not reloaded.</p>
                <button className="btn primary" disabled={ui.updating} onClick={() => void ed.applyUpdate()}>
                  {ui.updating ? 'Saving…' : 'Save and reload'}
                </button>
              </>
            ) : (
              <p>
                {d
                  ? `You are running the latest deployed build (${d.build}).`
                  : 'Update checks need the deployed app; this copy was opened from disk.'}
              </p>
            )}
            <button
              className="btn"
              style={{ marginTop: 8 }}
              onClick={() =>
                void fetchDeployment().then((x) => {
                  setLive(x);
                  if (x && d && x.app !== d.app) ed.setUi({ update: x, updateDismissed: false });
                })
              }
            >
              Check now
            </button>
            {live !== undefined && (
              <p className="fine">
                {live
                  ? `Server: build ${live.build}, deployed ${when(live.deployedAt)}.`
                  : 'No deployment information on the server.'}
              </p>
            )}
            {d?.history && d.history.length > 0 && (
              <>
                <h4>Recent deployments</h4>
                <table className="qty">
                  <thead>
                    <tr>
                      <th>Build</th>
                      <th>Version</th>
                      <th>Commit</th>
                      <th>Deployed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.history.slice(0, 10).map((h) => (
                      <tr key={h.build}>
                        <td>{h.build}</td>
                        <td>{h.version}</td>
                        <td>
                          {h.commit}
                          {h.dirty ? '+' : ''}
                        </td>
                        <td>{when(h.deployedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Bar({ percent }: { percent: number }) {
  return (
    <span className="pbar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}

function StatusPage({ st }: { st: ProjectDetails['status'] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div id="status-page">
      <p className="fine">
        Computed from {st.overall.total} documented acceptance criteria (docs/status/acceptance.json, updated{' '}
        {st.updated}). {st.rule}. A criterion counts only with a test or document as evidence; mocked features count as
        not done. Development, testing and release readiness are measured separately: implemented work counts toward
        development whether or not it has an automated test yet.
      </p>
      <table className="qty status-table">
        <tbody>
          {st.areas.map((a) => (
            <Fragment key={a.id}>
              <tr className="area-row" onClick={() => setOpen(open === a.id ? null : a.id)}>
                <th>
                  <button className="linklike" aria-expanded={open === a.id} id={`status-${a.id}`}>
                    {open === a.id ? '▾' : '▸'} {a.name}
                  </button>
                </th>
                <td>
                  <Bar percent={a.percent} />
                </td>
                <td className="n">
                  <b>{a.percent}%</b>
                </td>
                <td className="fine">
                  {a.met} met · {a.partial} partial · {a.open} open · tested {a.testedPercent}%
                </td>
              </tr>
              {open === a.id && (
                <tr>
                  <td colSpan={4}>
                    <ul className="criteria">
                      {a.criteria.map((c) => (
                        <li key={c.id} className={c.status}>
                          <span className={`chip ${c.status}`}>{c.status}</span> {c.text}
                          {c.status !== 'open' && !c.tested && <span className="fine"> · no automated test yet</span>}
                          {c.note && <span className="fine"> — {c.note}</span>}
                          <span className="fine"> ({c.source})</span>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          <tr className="overall">
            <th>Overall</th>
            <td>
              <Bar percent={st.overall.percent} />
            </td>
            <td className="n">
              <b id="status-overall">{st.overall.percent}%</b>
            </td>
            <td className="fine">
              {st.overall.met} met · {st.overall.partial} partial of {st.overall.total} · tested <b id="status-tested">{st.overall.testedPercent}%</b>
            </td>
          </tr>
          <tr className="overall">
            <th>Release readiness</th>
            <td>
              <Bar percent={st.release.percent} />
            </td>
            <td className="n">
              <b id="status-release">{st.release.percent}%</b>
            </td>
            <td className="fine">
              {st.release.met} met · {st.release.partial} partial of {st.release.total} release criteria
            </td>
          </tr>
        </tbody>
      </table>
      <ul className="criteria" id="status-release-criteria">
        {st.release.criteria.map((c) => (
          <li key={c.id} className={c.status}>
            <span className={`chip ${c.status}`}>{c.status}</span> {c.text}
            {c.note && <span className="fine"> — {c.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const EXT = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** Acknowledgment of the original project (always visible at the top of About). */
function Acknowledgments() {
  return (
    <section className="ack-card" id="about-acknowledgments" aria-labelledby="ack-title">
      <h3 id="ack-title">Acknowledgments &amp; Project Origins</h3>
      <p>
        Contain3r originated from the open-source{' '}
        <a href="https://github.com/oasiseng/container_home_layout_tool" {...EXT}>
          Container Home Layout Tool
        </a>
        , originally developed by{' '}
        <a href="https://oasisengineering.com" {...EXT}>
          Oasis Engineering
        </a>
        .
      </p>
      <p>
        We sincerely appreciate Oasis Engineering for making their original work available to the open-source community and
        providing the foundation upon which Contain3r was built.
      </p>
      <p>
        Contain3r has since evolved into an independently maintained project with expanded architectural design capabilities,
        construction estimating, material management, product sourcing, procurement planning, and backend infrastructure.
      </p>
      <dl className="ack-facts">
        <div>
          <dt>Original developer</dt>
          <dd>Oasis Engineering</dd>
        </div>
        <div>
          <dt>Original project</dt>
          <dd>
            <a href="https://github.com/oasiseng/container_home_layout_tool" {...EXT}>
              Container Home Layout Tool
            </a>{' '}
            <span className="fine">(its application is titled Container Home Studio)</span>
          </dd>
        </div>
        <div>
          <dt>Continued development</dt>
          <dd>Dewey Straughn (agit8or1)</dd>
        </div>
        <div>
          <dt>Contain3r repository</dt>
          <dd>
            <a href="https://github.com/agit8or1/contain3r" {...EXT}>
              github.com/agit8or1/contain3r
            </a>{' '}
            <span className="fine">(private while in development)</span>
          </dd>
        </div>
        <div>
          <dt>Copyright</dt>
          <dd>
            Copyright © 2025 Oasis Engineering
            <br />
            Copyright © 2026 Dewey Straughn
          </dd>
        </div>
        <div>
          <dt>License</dt>
          <dd>
            MIT License, for the original work and for Contain3r&apos;s contributions. The full text ships with the application
            (LICENSE) and is in the repository.
          </dd>
        </div>
      </dl>
      <p className="fine">
        Links:{' '}
        <a href="https://github.com/oasiseng/container_home_layout_tool" {...EXT}>
          original repository
        </a>{' '}
        ·{' '}
        <a href="https://oasisengineering.com" {...EXT}>
          oasisengineering.com
        </a>{' '}
        ·{' '}
        <a href="https://github.com/agit8or1/contain3r" {...EXT}>
          Contain3r on GitHub
        </a>
      </p>
      <p className="fine ack-independent">
        Contain3r is independently maintained and is not affiliated with or endorsed by Oasis Engineering.
      </p>
    </section>
  );
}

/** what went wrong in this browser, to copy into a report */
function ProblemList() {
  const list = problems();
  if (!list.length) return null;
  const text = list.map((p) => `${p.at}\n${p.what}\n${p.where ?? ''}`).join('\n\n');
  return (
    <details id="about-problems">
      <summary>Problems seen in this browser ({list.length})</summary>
      <p className="fine">Kept in this browser only. Select the text and copy it to report a problem.</p>
      <textarea readOnly rows={8} style={{ width: '100%' }} value={text} onFocus={(e) => e.target.select()} aria-label="Problems seen in this browser" />
    </details>
  );
}
