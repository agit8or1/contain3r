/**
 * Two versions of a design over each other (directive 2026-12-27, phase 32): this design and the copies kept with
 * it, here or on the server. What was there, what is there now, every change by kind, and the open findings only one of them has.
 * Nothing is changed by looking.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FINDING_SEVERITY, changeSummary, changedIds, healthChange, type Finding } from '@contain3r/reports';
import { validateDesign, type Design } from '@contain3r/model/v4';
import { inBackground } from '../background';
import { getLink, when, type ServerApi } from '../server';
import { useApi } from './api';
import { useEditor, useStore } from './hooks';
import { FloorSketch } from './WizardSketch';

const THIS = '';
/** findings by design, so that looking at the same pair again costs nothing */
const known = new WeakMap<object, Finding[]>();
let last: { a: string; b: string; of: string } = { a: '', b: '', of: '' };

/** a revision on the server: chosen in the list as “rev:3” */
interface Revision {
  rev: number;
  at: string;
}
const REV = 'rev:';
/** revisions fetched while the page is open, by project and number: they never change */
const fetched = new Map<string, Design>();
/** the versions of this project on the server; none without a server, an account or a saved project */
function useRevisions(api: ServerApi | null, id: string): { project: string; list: Revision[] } {
  const ed = useEditor();
  const [found, setFound] = useState<{ project: string; list: Revision[] }>({ project: '', list: [] });
  useEffect(() => {
    let live = true;
    setFound({ project: '', list: [] });
    void (async () => {
      const link = api && (await getLink(ed.repo, id));
      const r = link && (await api.req<{ rev: number; created_at: string }[]>('GET', `projects/${link.projectId}/revisions`));
      if (live && r && r.ok) setFound({ project: link.projectId, list: r.data.map((x) => ({ rev: x.rev, at: x.created_at })).sort((x, y) => y.rev - x.rev) });
    })().catch(() => {});
    return () => void (live = false);
  }, [api, ed, id]);
  return found;
}

export function VersionsContent() {
  const s = useStore();
  const api = useApi();
  const doc = s.trialBase ?? s.doc;
  const kept = Object.values(s.doc.alternatives ?? {}).sort((x, y) => y.createdAt.localeCompare(x.createdAt) || x.id.localeCompare(y.id));
  const [pair, setPair] = useState(() => (last.of === doc.id ? last : { a: kept[0]?.id ?? THIS, b: THIS, of: doc.id }));
  const choose = (p: Partial<typeof last>) => setPair((last = { ...pair, ...p }));
  const server = useRevisions(api, doc.id);
  const [failed, setFailed] = useState('');
  const [, arrived] = useState(0);
  const wanted = [pair.a, pair.b].filter((v) => v.startsWith(REV)).map((v) => v.slice(REV.length)).filter((rev) => !fetched.has(`${server.project}/${rev}`)).join(',');
  useEffect(() => {
    if (!api || !server.project || !wanted) return;
    let live = true;
    setFailed('');
    void (async () => {
      for (const rev of wanted.split(',')) {
        const r = await api.req<{ doc: unknown }>('GET', `projects/${server.project}/revisions/${rev}`);
        const v = r.ok ? validateDesign(r.data.doc) : null;
        if (v?.ok) fetched.set(`${server.project}/${rev}`, v.design);
        else if (live) return setFailed(`Revision ${rev} could not be opened: ${r.ok ? 'it is damaged' : (r.error ?? 'the server did not answer')}.`);
      }
      if (live) arrived((n) => n + 1);
    })();
    return () => void (live = false);
  }, [api, server.project, wanted]);
  const find = (id: string) => (id.startsWith(REV) ? ((x) => x && { name: `Revision ${id.slice(REV.length)}`, design: x })(fetched.get(`${server.project}/${id.slice(REV.length)}`)) : id === THIS ? { name: 'This design', design: doc } : ((x) => x && { name: x.name, design: x.design as Design })(kept.find((k) => k.id === id)));
  const [a, b] = [find(pair.a), find(pair.b)];
  if (!kept.length && !server.list.length)
    return (
      <p id="versions-none">
        There is no other version of this design yet. Keep one under Quantities → Try changes and compare alternatives; Auto-Correct and Optimize Design also keep a copy of the design as it was.
      </p>
    );
  const pick = (label: string, which: 'a' | 'b') => (
    <label>
      {label}{' '}
      <select id={`versions-${which}`} value={pair[which]} onChange={(e) => choose({ [which]: e.target.value })}>
        <option value={THIS}>This design</option>
        {kept.map((k) => (
          <option key={k.id} value={k.id}>
            {k.name} ({k.createdAt.slice(0, 10)})
          </option>
        ))}
        {server.list.length > 0 && (
          <optgroup label="On the server">
            {server.list.map((r) => (
              <option key={r.rev} value={`${REV}${r.rev}`}>
                Revision {r.rev} ({when(r.at)})
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  );
  return (
    <>
      <div className="row">
        {pick('From', 'a')}
        {pick('to', 'b')}
        <button className="btn small" id="versions-swap" onClick={() => choose({ a: pair.b, b: pair.a })}>
          Swap
        </button>
      </div>
      {failed ? (
        <p className="note bad" role="alert">
          {failed}
        </p>
      ) : wanted && server.project ? (
        <p className="fine" role="status">
          Loading from the server…
        </p>
      ) : !a || !b ? (
        <p className="note">That version is no longer kept. Choose another.</p>
      ) : pair.a === pair.b ? (
        <p className="note">Choose two different versions.</p>
      ) : (
        <Compared key={`${pair.a}|${pair.b}`} from={a} to={b} />
      )}
    </>
  );
}
type Version = { name: string; design: Design };

function Compared({ from, to }: { from: Version; to: Version }) {
  const { groups, ids } = useMemo(() => ({ groups: changeSummary(from.design, to.design), ids: changedIds(from.design, to.design) }), [from.design, to.design]);
  const changed = groups.filter((g) => g.texts.length);
  return (
    <>
      <h3>Drawn over each other</h3>
      <p className="fine">
        <span className="key was">only in “{from.name}”</span> <span className="key will">new or changed in “{to.name}”</span> What is the same in both is drawn thin.
      </p>
      <FloorSketch design={to.design} under={from.design} furnished marks={ids} id="versions-overlay" />
      <h3>What changes</h3>
      {changed.length ? (
        <dl id="versions-changes">
          {changed.map((g) => (
            <div key={g.group} data-group={g.group}>
              <dt>{g.label}</dt>
              <dd>
                <ul>
                  {g.texts.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p id="versions-changes">Containers, walls, openings, furniture and devices are the same.</p>
      )}
      <p className="fine">Cost and quantities of each version are in the table under Quantities → Try changes and compare alternatives.</p>
      <Findings from={from} to={to} />
    </>
  );
}

/** the open findings of both, on request: a whole check of two designs takes a while */
function Findings({ from, to }: { from: Version; to: Version }) {
  const [busy, setBusy] = useState(false);
  const [, again] = useState(0);
  const [failed, setFailed] = useState('');
  const stop = useRef(false);
  const [x, y] = [known.get(from.design.entities), known.get(to.design.entities)];
  const look = async () => {
    stop.current = false;
    setBusy(true);
    setFailed('');
    try {
      for (const v of [from, to]) {
        if (known.has(v.design.entities)) continue;
        const r = await inBackground('check', v.design, [{}], () => {}, () => stop.current);
        if (!r) break;
        known.set(v.design.entities, r.findings);
        again((n) => n + 1);
      }
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const list = (label: string, id: string, fs: Finding[]) => (
    <details id={id} data-count={fs.length} open={fs.length > 0 && fs.length <= 12}>
      <summary>
        {label}: {fs.length}
      </summary>
      <ul>
        {fs.map((f) => (
          <li key={f.id}>
            <b>{FINDING_SEVERITY[f.severity]}</b> {f.where && `${f.where}: `}
            {f.text}
          </li>
        ))}
      </ul>
    </details>
  );
  const counts = x && y ? healthChange(x, y, from.design, to.design) : [];
  return (
    <>
      <h3>Open findings</h3>
      {!(x && y) && (
        <div className="row">
          <button className="btn small" id="versions-check" disabled={busy} onClick={() => void look()}>
            {busy ? 'Checking both versions…' : 'Check both versions'}
          </button>
          {busy && (
            <button className="btn small" onClick={() => (stop.current = true)}>
              Stop
            </button>
          )}
        </div>
      )}
      {failed && <p className="note warn">{failed}</p>}
      {x && y && (
        <div id="versions-findings">
          {list(`Only in “${from.name}”`, 'versions-gone', x.filter((f) => !y.some((g) => g.id === f.id)))}
          {list(`Only in “${to.name}”`, 'versions-new', y.filter((f) => !x.some((g) => g.id === f.id)))}
          <p className="fine">{x.filter((f) => y.some((g) => g.id === f.id)).length} findings are in both.</p>
          {counts.length > 0 && (
            <table className="tbl">
              <caption>Problems by part of the design</caption>
              <thead>
                <tr>
                  <th scope="col">Part</th>
                  <th scope="col">{from.name}</th>
                  <th scope="col">{to.name}</th>
                </tr>
              </thead>
              <tbody>
                {counts.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.label}</th>
                    <td>{r.before}</td>
                    <td>{r.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </>
  );
}
