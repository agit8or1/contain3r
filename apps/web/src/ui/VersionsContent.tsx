/**
 * Two versions of a design over each other (directive 2026-12-27, phase 32): this design and the copies kept with
 * it, here or on the server. What was there, what is there now, every change by kind, and the open findings only one of them has.
 * Nothing is changed by looking.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FINDING_SEVERITY, changeSummary, changedIds, healthChange, type Finding, type VersionDifference } from '@contain3r/reports';
import { validateDesign, type Design } from '@contain3r/model/v4';
import { inBackground } from '../background';
import { getLink, when, type ServerApi } from '../server';
import { useApi } from './api';
import { useEditor, useStore } from './hooks';
import { FloorSketch } from './WizardSketch';
import { fmtQty } from './Takeoff';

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
      <Figures from={from} to={to} />
      <Findings from={from} to={to} />
    </>
  );
}

const usd = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-US')}`;
const signed = (cents: number) => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${usd(Math.abs(cents))}`;
const measured = new WeakMap<object, WeakMap<object, VersionDifference>>();
/** cost, material, steel and rooms of both, on request */
function Figures({ from, to }: { from: Version; to: Version }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState('');
  const [, again] = useState(0);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => void (gone.current = true); }, []);
  const r = measured.get(from.design)?.get(to.design);
  const look = async () => {
    setBusy('');
    setFailed('');
    try {
      const x = await inBackground('versions', from.design, [to.design], (t) => setBusy(t), () => gone.current);
      if (x) (measured.get(from.design) ?? measured.set(from.design, new WeakMap()).get(from.design)!).set(to.design, x);
      again((n) => n + 1);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  };
  const lacks = r && [...new Set([...r.total.fromLacks, ...r.total.toLacks])];
  const head = (what: string, by?: string) => <thead><tr><th scope="col">{what}</th><th scope="col">{from.name}</th><th scope="col">{to.name}</th>{by && <th scope="col">{by}</th>}</tr></thead>;
  return (
    <>
      <h3>Cost, material and sizes</h3>
      {!r && <button className="btn small" id="versions-figures" disabled={busy !== null} onClick={() => void look()}>{busy === null ? 'Work out the difference' : `Working out ${busy || 'the difference'}…`}</button>}
      {failed && <p className="note warn">{failed}</p>}
      {r && (
        <div id="versions-difference">
          <p>Estimated cost: {usd(r.total.from)} and {usd(r.total.to)}, <b id="versions-by">{r.total.from === r.total.to ? 'no difference' : signed(r.total.to - r.total.from)}</b>. Both are worked out now at the same published prices and your entries: only the design makes the difference. An estimate you kept stays as it was.</p>
          {lacks!.length > 0 && <p className="fine">Not in these sums, because they have no price: {r.total.fromLacks.length} kinds of work in the first and {r.total.toLacks.length} in the second. Less money can also mean that more is left out.</p>}
          {r.cost.length > 0 && <table className="tbl" id="versions-cost">{head('Kind of work', 'Difference')}<tbody>{r.cost.map((x) => <tr key={x.label}><th scope="row">{x.label}</th><td>{usd(x.from)}</td><td>{usd(x.to)}</td><td>{signed(x.to - x.from)}</td></tr>)}</tbody></table>}
          {r.figures.length > 0 && <table className="tbl" id="versions-sizes">{head('What')}<tbody>{r.figures.map((x) => <tr key={`${x.group} ${x.label}`}><th scope="row">{x.group}: {x.label}</th><td>{x.from}</td><td>{x.to}</td></tr>)}</tbody></table>}
          {r.materials.length > 0 && <details id="versions-materials"><summary>Material to buy, waste included: {r.materials.length} differ</summary><table className="tbl">{head('Material')}<tbody>{r.materials.map((x) => <tr key={`${x.label} ${x.unit}`}><th scope="row">{x.label}</th><td>{fmtQty(x.before, x.unit)} {x.unit}</td><td>{fmtQty(x.after, x.unit)} {x.unit}</td></tr>)}</tbody></table></details>}
        </div>
      )}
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
