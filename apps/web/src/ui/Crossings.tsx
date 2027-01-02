/** What is settled for each place where a service passes the steel or the floor (cost directive, section 60). */
import { useMemo, useState } from 'react';
import { CROSSING_SERVICES, CROSSING_SIDES, crossingBook, crossingPlace, crossingSpot, designSnapshot, type SettledCrossing } from '@contain3r/engine';
import { CROSSING_STATES, CROSSING_TEXTS, type CrossingEntry, type CrossingState, type CrossingText, type Design } from '@contain3r/model/v4';
import { setCrossing, settleCrossings } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

export function CrossingsSection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const book = useMemo(() => crossingBook(doc), [doc]);
  const marks = useMemo(() => designSnapshot(doc).marks.containers, [doc]);
  const [open, setOpen] = useState<string | null>(null);
  if (!book.list.length && !book.gone.length) return null;
  return (
    <div className="section" id="crossings" data-settled={book.settled}>
      <h2>Where services pass the steel</h2>
      <p className="fine">{book.list.length} places, {book.settled} settled{book.problems ? `, ${book.problems} that do not fit` : ''}. Write down what the trades and the engineer decide; nothing here is an approval, and no hole or price is added.</p>
      <details id="crossings-all">
        <summary>Entries for all that have none</summary>
        <Fill doc={doc} ids={book.list.map((x) => x.x.id)} />
      </details>
      {book.gone.length > 0 && <p className="note warn" id="crossings-gone">{book.gone.length} {book.gone.length === 1 ? 'entry belongs' : 'entries belong'} to something the design no longer has. <button className="btn small" onClick={() => ed.run(settleCrossings(Object.fromEntries(book.gone.map((k) => [k, null]))))}>Remove</button></p>}
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {book.list.map((s) => <Row key={s.x.id} s={s} doc={doc} box={s.x.containerId ? marks.get(s.x.containerId) : undefined} open={open === s.x.id} toggle={() => setOpen(open === s.x.id ? null : s.x.id)} />)}
      </ul>
    </div>
  );
}
function Text({ label, value, set, type = 'text' }: { label: string; value: string; set: (v: string) => unknown; type?: string }) {
  const [t, setT] = useState<string | null>(null);
  return <label style={{ display: 'block' }}>{label} <input className="input" type={type} maxLength={120} value={t ?? value} onChange={(e) => setT(e.target.value)} onBlur={() => { if (t !== null && t.trim() !== value) set(t.trim()); setT(null); }} /></label>;
}
function Row({ s, doc, box, open, toggle }: { s: SettledCrossing; doc: Design; box: string | undefined; open: boolean; toggle: () => void }) {
  const ed = useEditor();
  const { x, entry } = s;
  const put = (p: Partial<Record<keyof CrossingEntry, unknown>>) => ed.run(setCrossing(x.id, { ...entry, ...p } as CrossingEntry));
  // what somebody said holds for the place it was said of
  const say = (p: Partial<Record<keyof CrossingEntry, unknown>>) => { const state = 'state' in p ? p.state : entry.state; return put({ ...p, place: state && state !== 'open' ? crossingSpot(x) : undefined }); };
  return (
    <li data-crossing={x.id} data-problems={s.problems.length}>
      <button className="linklike" aria-expanded={open} onClick={toggle}>{x.mark}</button> {CROSSING_SERVICES[x.service]}, {x.of}{' '}
      <span className={`tag ${s.problems.length ? 'warn' : !s.open.length ? 'ok' : ''}`}>{s.problems.length ? 'does not fit' : CROSSING_STATES[entry.state ?? 'open']}</span>
      {s.problems.length > 0 && <ul className="fine">{s.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {open && (
        <div className="fine">
          <p>{box ? `${box}, ` : ''}{x.side ? CROSSING_SIDES[x.side] : x.through}{x.fromWestMm !== null ? `, ${crossingPlace(x.fromWestMm, doc)} from west` : ''}{x.fromNorthMm !== null ? `, ${crossingPlace(x.fromNorthMm, doc)} from north` : ''}{x.pipeIn !== null ? `, pipe ${x.pipeIn} in` : ''}.{x.near.length ? ` Near: ${x.near.join(', ')}.` : ''}{x.shares.length ? ` Could share a hole with ${x.shares.join(', ')}.` : ''}</p>
          <Text label="Hole, diameter in inches" value={entry.holeIn === undefined ? '' : String(entry.holeIn)} set={(v) => put({ holeIn: v === '' ? undefined : Number(v) })} />
          {(Object.keys(CROSSING_TEXTS) as CrossingText[]).map((k) => <Text key={k} label={CROSSING_TEXTS[k]} value={entry[k] ?? ''} set={(v) => put({ [k]: v || undefined })} />)}
          <Text label="Hole used by several, same name" value={entry.hole ?? ''} set={(v) => put({ hole: v || undefined })} />
          <label>State <select value={entry.state ?? 'open'} onChange={(e) => say({ state: e.target.value as CrossingState })}>{Object.entries(CROSSING_STATES).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
          <Text label="Said by" value={entry.by ?? ''} set={(v) => say({ by: v || undefined })} />
          <Text label="On" type="date" value={entry.date ?? ''} set={(v) => say({ date: v || undefined })} />
          {entry.place !== undefined && entry.place !== crossingSpot(x) && <button className="btn small" data-act="here" onClick={() => say({})}>It holds for the new place too</button>}
          {s.open.length > 0 && <p>Still open: {s.open.join(', ')}.</p>}
        </div>
      )}
    </li>
  );
}
/** The same words for every place that has none yet: a house has one way to close a hole, not thirty. */
function Fill({ doc, ids }: { doc: Design; ids: string[] }) {
  const ed = useEditor();
  const [what, setWhat] = useState<CrossingText>('sleeve');
  const [text, setText] = useState('');
  const free = ids.filter((id) => !doc.crossings?.[id]?.[what]);
  return (
    <div className="row">
      <select aria-label="Which entry" value={what} onChange={(e) => setWhat(e.target.value as CrossingText)}>{Object.entries(CROSSING_TEXTS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
      <input className="input" aria-label="Words for all" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn small" disabled={!text.trim() || !free.length} onClick={() => ed.run(settleCrossings(Object.fromEntries(free.map((id) => [id, { ...doc.crossings?.[id], [what]: text.trim() }]))))}>Enter for {free.length}</button>
    </div>
  );
}
