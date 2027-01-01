/** The lot and the home on it: drawn here or read from a survey (cost directive, section 37). Every change is one undo step. */
import { useMemo, useState } from 'react';
import { CONDITION_SOURCES, CONDITION_SOURCE_LABELS, LOT_EDGES, LOT_EDGE_LABELS, LOT_THINGS, formatArea, lotArea, lotCrosses, newId, readSurvey, type ConditionSource, type LotEdge, type LotPt, type LotThing, type LotThingKind, type Property } from '@contain3r/model/v4';
import { setCondition, setProperty } from '@contain3r/editor-core';
import { craneStands, freeCells, homePlaces, lotTurn, onLot, propertyCheck, thingShape, type HomePlace } from '@contain3r/engine';
import { containerRect } from '@contain3r/geometry';
import { useEditor, useStore } from './hooks';

const SIZE = 560;
const show = (mm: number, m: boolean) => Math.round((mm / (m ? 1000 : 304.8)) * 100) / 100;
function Src({ value, label, save }: { value: ConditionSource | undefined; label: string; save(s: ConditionSource): void }) {
  return <select aria-label={label} value={value ?? 'own'} onChange={(e) => save(e.target.value as ConditionSource)}>{CONDITION_SOURCES.map((s) => <option key={s} value={s}>{CONDITION_SOURCE_LABELS[s]}</option>)}</select>;
}
function Len({ value, label, m, save, min = 0 }: { value: number | undefined; label: string; m: boolean; save(mm: number | undefined): void; min?: number }) {
  const v = value === undefined ? '' : String(show(value, m));
  return <input type="number" aria-label={label} key={v} defaultValue={v} min={min} step="any" style={{ width: 80 }} onBlur={(e) => { if (e.target.value !== v) save(e.target.value === '' ? undefined : Number(e.target.value) * (m ? 1000 : 304.8)); }} />;
}

export function PropertyContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const p = doc.property;
  const m = doc.units === 'metric';
  const u = m ? 'm' : 'ft';
  const k = m ? 1000 : 304.8;
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState<LotPt[] | null>(null);
  const [text, setText] = useState('');
  const [span, setSpan] = useState(200);
  const [tool, setTool] = useState<'none' | 'home' | LotThingKind>('none');
  const [places, setPlaces] = useState<HomePlace[] | null>(null);
  const c = useMemo(() => propertyCheck(doc), [doc]);
  const free = useMemo(() => (p && c?.freeMm2 ? freeCells(p) : null), [p, c]);
  const cranes = useMemo(() => craneStands(doc), [doc]);
  const save = (next: Property | null) => {
    const r = ed.run(setProperty(next));
    setErr(r.ok ? null : `Not changed: ${r.error}`);
    setPlaces(null);
    return r.ok;
  };
  const start = (corners: LotPt[], source: ConditionSource) => {
    const mid = { e: (Math.min(...corners.map((q) => q.e)) + Math.max(...corners.map((q) => q.e))) / 2, n: (Math.min(...corners.map((q) => q.n)) + Math.max(...corners.map((q) => q.n))) / 2 };
    const edges = corners.map((_, i): LotEdge => (p && p.corners.length === corners.length ? p.edges[i]! : 'side'));
    if (save({ things: [], home: mid, ...p, corners, edges, source })) { setDraft(null); setText(''); }
  };
  const turn = lotTurn(doc);
  const quads = (home: LotPt, deg: number) => Object.values(doc.entities).flatMap((e) => { if (e.kind !== 'container') return []; const f = onLot(home, deg); const r = containerRect(e); return [[f(r.minX, r.minY), f(r.maxX, r.minY), f(r.maxX, r.maxY), f(r.minX, r.maxY)]]; });

  // the picture: the lot with a margin, or an empty field to draw in
  const all = draft || !p ? [{ e: 0, n: 0 }, { e: span * k, n: span * k }] : [...p.corners, ...quads(p.home, turn).flat(), ...p.things.map((t) => t.at)];
  const [e0, e1, n0, n1] = [Math.min(...all.map((q) => q.e)), Math.max(...all.map((q) => q.e)), Math.min(...all.map((q) => q.n)), Math.max(...all.map((q) => q.n))];
  const pad = Math.max(e1 - e0, n1 - n0) * 0.08;
  const s = SIZE / Math.max(e1 - e0 + 2 * pad, n1 - n0 + 2 * pad);
  const X = (q: LotPt) => [(q.e - e0 + pad) * s, (n1 + pad - q.n) * s] as const;
  const pts = (l: readonly LotPt[]) => l.map((q) => X(q).map((v) => v.toFixed(1)).join(',')).join(' ');
  const click = (ev: React.MouseEvent<SVGSVGElement>) => {
    const box = ev.currentTarget.getBoundingClientRect();
    const f = SIZE / box.width;
    const snap = (v: number) => Math.round(v / k) * k;
    const q = { e: snap(((ev.clientX - box.left) * f) / s + e0 - pad), n: snap(n1 + pad - ((ev.clientY - box.top) * f) / s) };
    if (draft) return setDraft([...draft, q]);
    if (!p || tool === 'none') return;
    if (tool === 'home') {
      // the middle of the home goes where the click is
      const flat = quads({ e: 0, n: 0 }, turn).flat();
      const mid = flat.length ? { e: (Math.min(...flat.map((x) => x.e)) + Math.max(...flat.map((x) => x.e))) / 2, n: (Math.min(...flat.map((x) => x.n)) + Math.max(...flat.map((x) => x.n))) / 2 } : { e: 0, n: 0 };
      save({ ...p, home: { e: q.e - mid.e, n: q.n - mid.n } });
    } else save({ ...p, things: [...p.things, { id: newId(), kind: tool, at: q, source: 'own' }] });
    setTool('none');
  };
  const edit = (t: LotThing, o: Partial<LotThing>) => { const x = { ...t, ...o }; for (const key of Object.keys(x) as (keyof LotThing)[]) if (x[key] === undefined || x[key] === '') delete x[key]; save({ ...p!, things: p!.things.map((q) => (q.id === t.id ? x : q)) }); };
  const limit = (o: Partial<Property>) => { const x = { ...p!, ...o }; for (const key of Object.keys(x) as (keyof Property)[]) if (x[key] === undefined) delete x[key]; save(x); };
  const read = () => { const r = readSurvey(text, m ? 'm' : 'ft'); if (!r.ok) return setErr(r.error); start(r.value.corners, 'own'); };

  return (
    <div id="property">
      <p className="fine">Draw the lot or paste its corners from the survey. North is up. The program looks nothing up and does not say that a lot can be built on: the surveyor and the building department do.</p>
      {err && <div className="note bad" role="alert">{err}</div>}
      <div className="row">
        {draft ? (
          <>
            <b>Click the corners in order.</b> {draft.length} set
            <label>Field <input type="number" aria-label="Width of the field" min={20} max={20000} value={span} style={{ width: 70 }} disabled={draft.length > 0} onChange={(e) => setSpan(Math.max(20, Number(e.target.value) || 200))} /> {u}</label>
            <button className="btn small" disabled={!draft.length} onClick={() => setDraft(draft.slice(0, -1))}>Take back</button>
            <button className="btn small primary" id="property-close" disabled={draft.length < 3 || lotCrosses(draft)} onClick={() => start(draft, 'own')}>Close the lot</button>
            <button className="btn small" onClick={() => setDraft(null)}>Cancel</button>
          </>
        ) : (
          <>
            <button className="btn small" id="property-draw" onClick={() => setDraft([])}>{p ? 'Draw it again' : 'Draw the lot'}</button>
            {p && <label>Put on the lot <select id="property-tool" value={tool} onChange={(e) => setTool(e.target.value as typeof tool)}><option value="none">Nothing</option><option value="home">The home</option>{(Object.keys(LOT_THINGS) as LotThingKind[]).map((t) => <option key={t} value={t}>{LOT_THINGS[t].label}</option>)}</select></label>}
            {tool !== 'none' && <span>Click where it goes.</span>}
            {p && <button className="btn small" onClick={() => save(null)}>Remove the lot</button>}
          </>
        )}
      </div>
      <svg id="property-plan" viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ width: '100%', maxWidth: SIZE, background: '#fff', cursor: draft || tool !== 'none' ? 'crosshair' : 'default' }} role="img" aria-label="Site plan, north up" onClick={click}>
        {!draft && p && (
          <>
            {free?.cells.map((q, i) => { const [x, y] = X({ e: q.e - free.cellMm / 2, n: q.n + free.cellMm / 2 }); return <rect key={i} x={x} y={y} width={free.cellMm * s + 0.3} height={free.cellMm * s + 0.3} fill="#dcfce7" />; })}
            <polygon points={pts(p.corners)} fill="none" stroke="#111827" strokeWidth={2} strokeDasharray="12 3 3 3" />
            {p.things.map((t) => { const [x, y] = X(t.at); return <g key={t.id}>{t.widthMm || t.depthMm ? <polygon points={pts(thingShape(t))} fill="none" stroke="#b45309" strokeDasharray="5 3" /> : <circle cx={x} cy={y} r={4} fill="#b45309" />}<text x={x} y={y - 7} fontSize={11} textAnchor="middle" fill="#92400e">{LOT_THINGS[t.kind].label}</text></g>; })}
            {quads(p.home, turn).map((q, i) => <polygon key={i} points={pts(q)} fill="#cbd5e1" stroke="#111827" />)}
            {c?.edges.map((e) => { const [a, b] = [X(p.corners[e.index]!), X(p.corners[(e.index + 1) % p.corners.length]!)]; return <text key={e.index} x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 4} fontSize={12} textAnchor="middle" fill={e.ok === false ? '#b91c1c' : '#111827'}>{e.index + 1}: {show(e.lengthMm, m)} {u}</text>; })}
          </>
        )}
        {draft && <><polyline points={pts(draft)} fill="none" stroke="#111827" strokeWidth={2} />{draft.map((q, i) => <circle key={i} cx={X(q)[0]} cy={X(q)[1]} r={4} fill="#111827" />)}</>}
        <text x={SIZE - 18} y={20} fontSize={14} fill="#111827">N↑</text>
      </svg>
      <details open={!p && !draft}>
        <summary>Paste corners from a survey</summary>
        <p className="fine">One in a line: east and north in {m ? 'meters' : 'feet'} (0, 0), or the calls of the deed (N 45°30'15" E 120.50).</p>
        <textarea id="property-text" aria-label="Corners of the lot" rows={5} style={{ width: '100%' }} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn small" id="property-read" disabled={!text.trim()} onClick={read}>Use these corners</button>
      </details>
      {p && c && (
        <>
          <div className={c.problems.length ? 'note warn' : 'note'} id="property-result">
            Lot {formatArea(lotArea(p.corners), doc.units)}; the containers cover {c.coverPct.toFixed(1)}%. {c.freeMm2 === null ? 'How much is free to build on is not known: a setback is missing.' : `About ${m ? `${Math.round(c.freeMm2 / 1e6)} m²` : `${(Math.round(c.freeMm2 / 929030.4) * 10).toLocaleString('en-US')} sq ft`} lies inside every limit entered (green).`}{' '}
            {c.problems.length ? c.problems.join(' ') : 'No limit that was entered is broken.'}
          </div>
          <table className="qty" id="property-sides">
            <thead><tr><th>Side</th><th>Kind</th><th>Length</th><th>Home stands</th><th>Asked</th></tr></thead>
            <tbody>{c.edges.map((e) => <tr key={e.index}><td>{e.index + 1}</td><td><select aria-label={`Kind of side ${e.index + 1}`} value={e.edge} onChange={(x) => save({ ...p, edges: p.edges.map((q, i) => (i === e.index ? (x.target.value as LotEdge) : q)) })}>{LOT_EDGES.map((q) => <option key={q} value={q}>{LOT_EDGE_LABELS[q]}</option>)}</select></td><td className="n">{show(e.lengthMm, m)} {u}</td><td className="n">{Number.isFinite(e.haveMm) ? `${show(e.haveMm, m)} ${u}` : '—'}</td><td className="n">{e.needMm === null ? 'not entered' : `${show(e.needMm, m)} ${u}${e.ok === false ? ', not kept' : ''}`}</td></tr>)}</tbody>
          </table>
          <div className="row">
            <label>Corners from <Src label="Source of the corners" value={p.source} save={(source) => limit({ source })} /></label>
            <label>Survey or deed <input aria-label="Survey or deed" maxLength={300} defaultValue={p.reference ?? ''} key={p.reference ?? ''} onBlur={(e) => e.target.value.trim() !== (p.reference ?? '') && limit({ reference: e.target.value.trim() || undefined })} /></label>
          </div>
          <div className="row" id="property-setbacks">
            {[...new Set(p.edges)].map((e) => <label key={e}>Setback, {LOT_EDGE_LABELS[e].toLowerCase()} <Len label={`Setback ${e}`} m={m} value={p.setbacks?.[e]} save={(v) => { const x = { ...p.setbacks }; if (v === undefined) delete x[e]; else x[e] = v; limit({ setbacks: x }); }} /> {u}</label>)}
            <label>from <Src label="Source of the setbacks" value={p.setbackSource} save={(setbackSource) => limit({ setbackSource })} /></label>
          </div>
          <div className="row">
            <label>May cover at most <input type="number" aria-label="Largest cover, percent" min={1} max={100} style={{ width: 60 }} key={p.maxCoverPct ?? ''} defaultValue={p.maxCoverPct ?? ''} onBlur={(e) => limit({ maxCoverPct: e.target.value === '' ? undefined : Number(e.target.value) })} /> %</label>
            <label>At most this high <Len label="Largest height" m={m} value={p.maxHeightMm} save={(maxHeightMm) => limit({ maxHeightMm })} /> {u}</label>
            <label>from <Src label="Source of the limits" value={p.limitSource} save={(limitSource) => limit({ limitSource })} /></label>
          </div>
          {p.things.length > 0 && (
            <table className="qty" id="property-things">
              <thead><tr><th>On the lot</th><th>East-west</th><th>North-south</th><th>Keep free</th><th>Height</th><th>Note</th><th>From</th><th /></tr></thead>
              <tbody>{p.things.map((t) => { const n = LOT_THINGS[t.kind].label; return <tr key={t.id}><td>{n}</td><td><Len label={`${n}: east-west`} m={m} value={t.widthMm} save={(widthMm) => edit(t, { widthMm })} /></td><td><Len label={`${n}: north-south`} m={m} value={t.depthMm} save={(depthMm) => edit(t, { depthMm })} /></td><td><Len label={`${n}: keep free`} m={m} value={t.awayMm} save={(awayMm) => edit(t, { awayMm })} /></td><td>{t.kind === 'elevation' ? <Len label={`${n}: height`} min={-10000} m={m} value={t.heightMm} save={(heightMm) => edit(t, { heightMm })} /> : '—'}</td><td><input aria-label={`${n}: note`} maxLength={200} defaultValue={t.note ?? ''} onBlur={(e) => e.target.value !== (t.note ?? '') && edit(t, { note: e.target.value })} /></td><td><Src label={`${n}: source`} value={t.source} save={(source) => edit(t, { source })} /></td><td><button className="btn small" aria-label={`Remove ${n}`} onClick={() => save({ ...p, things: p.things.filter((q) => q.id !== t.id) })}>×</button></td></tr>; })}</tbody>
            </table>
          )}
          <button className="btn small" id="property-places" onClick={() => setPlaces(homePlaces(doc))}>Where does this home fit?</button>
          {places && (places.length === 0 ? <p id="property-none">In none of the four directions tried does this home keep every limit entered. A smaller or other layout, or a word with the building department, is the way on.</p> : (
            <ul id="property-fits">{places.map((q) => <li key={q.turnDeg}>Top of the plan at {Math.round(q.turnDeg)}° from north, moved {show(q.movedMm, m)} {u}, {show(q.spareMm, m)} {u} to spare where it is tightest. {q.turnDeg === turn && q.movedMm < 1 ? 'This is where it stands.' : q.turnDeg === turn ? <button className="btn small" onClick={() => limit({ home: q.home })}>Move it there</button> : <button className="btn small" onClick={() => { const r = ed.run(setCondition('facingDeg', { value: Math.round(q.turnDeg), source: 'own' })); if (r.ok) limit({ home: q.home }); else setErr(r.error ?? null); }}>Turn and move it</button>}</li>)}</ul>
          ))}
          {cranes.map((x, i) => <p key={x.thing.id} data-role="crane">Crane place {i + 1}: {show(x.farthestMm, m)} {u} to the middle of the farthest container ({x.lifts[0]?.label}). {x.onHome ? 'It stands on the home. ' : ''}Which crane can lift that there is for the crane company.</p>)}
          {c.open.length > 0 && <details id="property-open"><summary>{c.open.length} points nobody has confirmed or entered</summary><ul>{c.open.map((t) => <li key={t}>{t}</li>)}</ul></details>}
        </>
      )}
    </div>
  );
}
