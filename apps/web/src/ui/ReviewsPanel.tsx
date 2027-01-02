/** Documents of professionals by discipline, beside the questions that are open (cost directive, section 58). */
import { useState } from 'react';
import { REVIEW_KINDS, REVIEW_SAYS, type DocumentFile, type ReviewGroup, type ReviewKind, type ReviewSays } from '@contain3r/model/v4';
import { confirmReview, removeReview, saveReview } from '@contain3r/editor-core';
import type { ReviewDesk, ReviewState } from '@contain3r/reports';
import { ATTACH_TYPES, attachFile, openStored } from '../attach';
import { useApi } from './api';
import { useEditor } from './hooks';

const WORDS: Readonly<Record<ReviewState, string>> = { none: 'nothing recorded, no question found', open: 'no document yet', changed: 'the design has changed since', asks: 'a document asks for changes', recorded: 'recorded for the design as it is' };
export function ReviewsPanel({ desks }: { desks: readonly ReviewDesk[] }) {
  return (
    <div id="reviews">
      <p className="fine">A document is the record of the person named on it, for the design on the day it was recorded. It settles nothing in another discipline, and none approves the whole project. The program does not read it, and a question stays listed until the design or an entry answers it.</p>
      {desks.map((k) => <Desk key={k.group} k={k} />)}
    </div>
  );
}
function Desk({ k }: { k: ReviewDesk }) {
  const ed = useEditor();
  const api = useApi();
  const [adding, setAdding] = useState(false);
  return (
    <details data-desk={k.group} data-state={k.state}>
      <summary><b>{k.label}:</b> {k.questions.length} open {k.questions.length === 1 ? 'question' : 'questions'}, {WORDS[k.state]}</summary>
      {k.questions.length > 0 && <ul>{k.questions.map((q) => <li key={q.id}>{q.text}</li>)}</ul>}
      {k.records.map(({ r, current }) => (
        <div className={current ? 'note' : 'note warn'} key={r.id} data-review={r.id} data-current={current}>
          <b>{r.title}</b>, {REVIEW_KINDS[r.kind].toLowerCase()}{r.revision ? `, revision ${r.revision}` : ''}. {r.by}, {r.date}. {REVIEW_SAYS[r.says]}.{!current && ' The design has changed since: ask whether it still applies.'}{' '}
          {r.file && (r.file.storedId && api ? <button className="btn small" onClick={() => void openStored(ed, api, r.file!)}>Open file</button> : <span className="fine">File: {r.file.name}. </span>)}
          {!current && <button className="btn small" data-act="confirm" onClick={() => ed.run(confirmReview(r.id))}>It still applies</button>}{' '}
          <button className="btn small" data-act="remove" onClick={() => ed.run(removeReview(r.id))}>Remove</button>
        </div>
      ))}
      {adding ? <Form group={k.group} done={() => setAdding(false)} /> : <button className="btn small" data-act="add" onClick={() => setAdding(true)}>Record a document</button>}
    </details>
  );
}
function Form({ group, done }: { group: ReviewGroup; done: () => void }) {
  const ed = useEditor();
  const api = useApi();
  const [kind, setKind] = useState<ReviewKind>('calculation');
  const [says, setSays] = useState<ReviewSays>('applies');
  const [title, setTitle] = useState('');
  const [by, setBy] = useState('');
  const [date, setDate] = useState('');
  const [revision, setRevision] = useState('');
  const [file, setFile] = useState<DocumentFile | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const attach = async (f: File) => { try { const r = await attachFile(ed, api, f, setSaid); setFile(r.file); setSaid(r.note); } catch { setSaid('The file could not be read here.'); } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); const r = ed.run(saveReview({ group, kind, says, title: title.trim(), by: by.trim(), date, ...(revision.trim() ? { revision: revision.trim() } : {}), ...(file ? { file } : {}) })); if (r.ok) done(); else setSaid(r.error ?? 'It could not be recorded.'); }}>
      <label>Kind <select value={kind} onChange={(e) => setKind(e.target.value as ReviewKind)}>{Object.entries(REVIEW_KINDS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
      <label>Title or number <input className="input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Responsible person or company <input className="input" required maxLength={120} value={by} onChange={(e) => setBy(e.target.value)} /></label>
      <label>Date of the document <input className="input" required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label>Revision <input className="input" maxLength={40} value={revision} onChange={(e) => setRevision(e.target.value)} /></label>
      <label>What it says <select value={says} onChange={(e) => setSays(e.target.value as ReviewSays)}>{Object.entries(REVIEW_SAYS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
      <label>File <input type="file" accept={ATTACH_TYPES} onChange={(e) => e.target.files?.[0] && void attach(e.target.files[0])} /></label>
      {said && <p className="fine" role="status">{said}</p>}
      <button className="btn small" type="submit">Record</button> <button className="btn small" type="button" onClick={done}>Cancel</button>
    </form>
  );
}
