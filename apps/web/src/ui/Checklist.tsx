/**
 * Construction checklist (construction estimating directive §17): the tasks this design needs, in
 * order, with what each waits for, its open points and who has to review it. The owner ticks them;
 * a tick is kept in the design and is never an approval.
 */
import { useMemo, useState } from 'react';
import { CHECKLIST_NOTE, CHECKLIST_PHASES, TASK_STATUS_LABELS, constructionChecklist, type ChecklistPhase, type ChecklistTask, type TaskStatus } from '@contain3r/engine';
import { markChecklistTask } from '@contain3r/editor-core';
import { useEditor, useStore, useUi } from './hooks';

const TAG: Record<TaskStatus, string> = { done: 'ok', 'not-needed': '', attention: 'warn', ready: 'user', blocked: '' };
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export function ChecklistSection() {
  const s = useStore();
  const { derived } = useUi();
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => constructionChecklist(s.doc, derived.takeoff2), [s.doc, derived.takeoff2]);
  const label = new Map(list.tasks.map((t) => [t.id, t.label]));
  return (
    <div className="section" id="construction-checklist">
      <h2>Construction checklist</h2>
      {!list.tasks.length ? (
        <p className="fine">Add containers to get the tasks this design needs.</p>
      ) : (
        <>
          <p className="fine">{CHECKLIST_NOTE}</p>
          <p data-role="summary">
            <b>
              {list.done} of {list.tasks.length} finished
            </b>
            . {list.reviews} need a professional, {list.unresolved} open point{list.unresolved === 1 ? '' : 's'}.
          </p>
          {(Object.keys(CHECKLIST_PHASES) as ChecklistPhase[]).map((p) => {
            const tasks = list.tasks.filter((t) => t.phase === p);
            if (!tasks.length) return null;
            return (
              <div key={p}>
                <h3>{CHECKLIST_PHASES[p]}</h3>
                <ul className="checklist">
                  {tasks.map((t) => (
                    <Task key={t.id} t={t} label={label} open={open === t.id} toggle={() => setOpen(open === t.id ? null : t.id)} />
                  ))}
                </ul>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

function Task({ t, label, open, toggle }: { t: ChecklistTask; label: Map<string, string>; open: boolean; toggle: () => void }) {
  const ed = useEditor();
  const [note, setNote] = useState<string | null>(null);
  const state = t.mark?.state ?? null;
  return (
    <li data-task={t.id} data-status={t.status} {...(t.hold ? { 'data-hold': '' } : {})}>
      <div className="checklist-row">
        <input type="checkbox" aria-label={`${t.label}: done`} checked={state === 'done'} onChange={(e) => ed.run(markChecklistTask(t.id, e.target.checked ? 'done' : null))} />
        <button className="linklike" aria-expanded={open} onClick={toggle}>
          {t.label}
        </button>
        {t.issues.length > 0 && t.status !== 'not-needed' && <span className="tag warn">{t.issues.length} open</span>}
        <span className={`tag ${TAG[t.status]}`}>{TASK_STATUS_LABELS[t.status]}</span>
      </div>
      {open && (
        <div className="checklist-detail fine">
          <p>{t.detail}</p>
          {t.professional && (
            <p>
              Needs: <b>{t.professional}</b>
            </p>
          )}
          {t.waitingFor.length > 0 && <p data-role="waiting">Waiting for: {t.waitingFor.map((a) => label.get(a)).join(', ')}.</p>}
          {t.issues.length > 0 && (
            <ul data-role="issues">
              {t.issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
          <label>
            Note{' '}
            <input
              className="input"
              data-role="note"
              maxLength={500}
              value={note ?? t.mark?.note ?? ''}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => {
                if (note !== null && note.trim() !== (t.mark?.note ?? '')) ed.run(markChecklistTask(t.id, state, note));
                setNote(null);
              }}
            />
          </label>
          <div className="row">
            {t.where && (
              <button className="btn small" onClick={() => jump(t.where!)}>
                Go to its settings
              </button>
            )}
            {!t.professional && (
              <button className="btn small" data-role="not-needed" onClick={() => ed.run(markChecklistTask(t.id, state === 'not-needed' ? null : 'not-needed'))}>
                {state === 'not-needed' ? 'Needed after all' : 'Not needed'}
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
