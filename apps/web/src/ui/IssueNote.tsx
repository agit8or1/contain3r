/** What people decided about one finding: who looks at it, why it waits, or why it does not apply here. */
import { useState } from 'react';
import { ISSUE_LIMITS, ISSUE_STATES, type Design, type IssueState } from '@contain3r/model/v4';
import { setIssue } from '@contain3r/editor-core';
import { issueView, type Finding } from '@contain3r/reports';
import { useEditor } from './hooks';

const CHIP: Readonly<Record<IssueState, string>> = { review: 'partial', deferred: 'partial', 'not-applicable': 'open', reopened: 'open' };

export function IssueNote({ x, doc, disabled, noted }: { x: Finding; doc: Design; disabled: boolean; /** the design has the note now: nothing was found anew */ noted(): void }) {
  const ed = useEditor();
  const [form, setForm] = useState<{ state: IssueState; who: string; note: string } | null>(null);
  const [no, setNo] = useState('');
  const v = issueView(x, doc);
  const settled = v && v.now.state !== 'reopened';
  const save = (e: { state: IssueState; who?: string; note?: string } | null) => {
    const r = ed.run(setIssue(x.id, { rule: x.rule, text: x.text }, e));
    if (!r.ok) return setNo(r.error ?? 'That could not be saved.');
    setNo('');
    setForm(null);
    noted();
  };
  return (
    <div className="issue-note" data-issue={x.id} data-state={v?.now.state ?? ''}>
      {v && (
        <p className="fine">
          <span className={`chip ${CHIP[v.now.state]}`}>{ISSUE_STATES[v.now.state].label}</span> {v.now.at.slice(0, 10)}
          {v.now.who ? `, ${v.now.who}` : ''}
          {v.now.note ? `: ${v.now.note}` : ''} {v.says && <b>{v.says}</b>}
        </p>
      )}
      {!form && (
        <span className="row wrap">
          <button className="btn small" data-do="decide" disabled={disabled} onClick={() => setForm({ state: settled ? v.now.state : 'review', who: v?.now.who ?? '', note: '' })}>
            {v ? 'Change note' : 'Add a note'}
          </button>
          {settled && (
            <button className="btn small" data-do="reopen" disabled={disabled} onClick={() => save({ state: 'reopened' })}>
              Open again
            </button>
          )}
        </span>
      )}
      {form && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({ state: form.state, who: form.who, note: form.note });
          }}
        >
          <label>
            <span>What is decided</span>
            <select data-field="state" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value as IssueState })}>
              {(['review', 'deferred', 'not-applicable'] as const).map((k) => (
                <option key={k} value={k}>
                  {ISSUE_STATES[k].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{ISSUE_STATES[form.state].who}</span>
            <input data-field="who" value={form.who} maxLength={ISSUE_LIMITS.who} onChange={(e) => setForm({ ...form, who: e.target.value })} />
          </label>
          <label>
            <span>{ISSUE_STATES[form.state].note}</span>
            <textarea data-field="note" rows={2} value={form.note} maxLength={ISSUE_LIMITS.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
          <span className="row wrap">
            <button className="btn small primary" type="submit" data-do="save-note" disabled={disabled}>
              Save
            </button>
            <button className="btn small" type="button" onClick={() => (setForm(null), setNo(''))}>
              Cancel
            </button>
            {v && (
              <button className="btn small" type="button" data-do="remove-note" disabled={disabled} onClick={() => save(null)}>
                Remove the note
              </button>
            )}
          </span>
        </form>
      )}
      {no && (
        <p className="note bad" role="alert">
          {no}
        </p>
      )}
      {v && v.mark.log.length > 1 && (
        <details>
          <summary className="fine">What was decided before</summary>
          <ul className="checks">
            {v.mark.log.slice(0, -1).map((e, i) => (
              <li key={i} className="fine">
                {e.at.slice(0, 10)}: {ISSUE_STATES[e.state].label}
                {e.who ? `, ${e.who}` : ''}
                {e.note ? `: ${e.note}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
