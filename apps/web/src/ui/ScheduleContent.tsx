/** Order of the work and the time it takes (cost directive, section 61). */
import { useMemo, useState } from 'react';
import { TIME_FROM, buildSchedule, dayOf, formatMoney, scheduleText, type PlannedTask } from '@contain3r/reports';
import { setSchedule, setTaskTime } from '@contain3r/editor-core';
import type { TaskTime } from '@contain3r/model/v4';
import { useEditor, useStore } from './hooks';

const num = (s: string): number | undefined => (s.trim() === '' || !Number.isFinite(Number(s)) ? undefined : Number(s));

export function ScheduleContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const x = useMemo(() => buildSchedule(doc), [doc]);
  const [open, setOpen] = useState<string | null>(null);
  if (!x.tasks.length) return <p id="schedule-none">There is no container yet, so there is no work to put in order.</p>;
  const at = (n: number) => (x.start ? dayOf(x.start, n) : `day ${n}`);
  return (
    <div id="schedule" data-length={x.length} data-open={x.open}>
      <p id="schedule-text">{scheduleText(x)}</p>
      <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
        <label>Led by <select id="schedule-by" value={x.by} onChange={(e) => ed.run(setSchedule({ by: e.target.value as 'contractor' | 'owner' }))}><option value="contractor">a contractor</option><option value="owner">the owner</option></select></label>
        <label>Begins <input id="schedule-start" className="input" type="date" value={x.start ?? ''} onChange={(e) => ed.run(setSchedule({ start: e.target.value || undefined }))} /></label>
        <label>People at work <Count id="schedule-people" value={doc.schedule?.people} hint={x.people} set={(people) => ed.run(setSchedule({ people }))} /></label>
        <label>Days a week <Count id="schedule-week" value={doc.schedule?.week} hint={x.week} set={(week) => ed.run(setSchedule({ week }))} /></label>
      </div>
      <p className="fine">Grey numbers are assumptions until you enter your own. Striped bars are waiting; the strong color is the longest chain: a day lost there is a day lost at the end. A task without a time counts as none.</p>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {x.tasks.map((t) => <Row key={t.task.id} t={t} length={Math.max(1, x.length)} at={at} open={open === t.task.id} toggle={() => setOpen(open === t.task.id ? null : t.task.id)} names={new Map(x.tasks.map((y) => [y.task.id, y.task.label]))} own={doc.schedule?.tasks?.[t.task.id]} />)}
      </ol>
      {x.payments.length > 0 && (
        <details id="schedule-money">
          <summary><b>Money by stage</b></summary>
          <p className="fine">What each stage costs in the estimate, and the task with which it is reached. When money is due is for the contracts to say.</p>
          <table>
            <thead><tr><th scope="col">Stage</th><th scope="col">Cost</th><th scope="col">Reached with</th><th scope="col">At the earliest</th></tr></thead>
            <tbody>{x.payments.map((p) => <tr key={p.label}><th scope="row">{p.label}</th><td>{formatMoney(p.cents)}{p.unpriced ? `, ${p.unpriced} without a price` : ''}</td><td>{p.after}</td><td>{at(p.day)}</td></tr>)}</tbody>
          </table>
        </details>
      )}
    </div>
  );
}
function Count({ id, value, hint, set, label }: { id?: string; value: number | undefined; hint?: number | string; set: (n: number | undefined) => unknown; label?: string }) {
  const [text, setText] = useState<string | null>(null);
  return <input id={id} aria-label={label} className="input" inputMode="decimal" style={{ width: 70 }} placeholder={hint === undefined ? '' : String(hint)} value={text ?? (value === undefined ? '' : String(value))} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text !== null && num(text) !== value) set(num(text)); setText(null); }} />;
}
function Row({ t, length, at, open, toggle, names, own }: { t: PlannedTask; length: number; at: (n: number) => string; open: boolean; toggle: () => void; names: Map<string, string>; own: TaskTime | undefined }) {
  const ed = useEditor();
  const id = t.task.id;
  const pct = (n: number) => `${(100 * n) / length}%`;
  const color = t.critical ? 'var(--accent, #3b82f6)' : 'var(--muted, #94a3b8)';
  const set = (p: TaskTime) => ed.run(setTaskTime(id, JSON.parse(JSON.stringify({ ...own, ...p })) as TaskTime));
  return (
    <li data-plan-task={id} data-from={t.from} data-critical={t.critical} style={{ borderBottom: '1px solid var(--line, #33415555)', padding: '4px 0' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, 2fr) 3fr', gap: 8, alignItems: 'center' }}>
        <button className="linklike" aria-expanded={open} onClick={toggle} style={{ textAlign: 'left' }}>{t.task.label}</button>
        <span>
          <span aria-hidden="true" style={{ display: 'block', position: 'relative', height: 10 }}>
            {t.wait > 0 && <span style={{ position: 'absolute', left: pct(t.start), width: pct(t.wait), height: 10, background: `repeating-linear-gradient(45deg, ${color} 0 3px, transparent 3px 7px)` }} />}
            {t.end > t.start + t.wait && <span style={{ position: 'absolute', left: pct(t.start + t.wait), width: pct(t.end - t.start - t.wait), height: 10, borderRadius: 2, background: color }} />}
            {t.end === t.start && <span style={{ position: 'absolute', left: `min(${pct(t.start)}, calc(100% - 8px))`, width: 8, height: 8, border: `1px solid ${color}`, borderRadius: 4 }} />}
          </span>
          <span className="fine">{t.from === 'done' ? 'done' : t.days === null ? `time not known${t.wait ? `, waits ${t.wait} days` : ''}` : `${at(t.start)} to ${at(t.end)}, ${TIME_FROM[t.from]}`}</span>
        </span>
      </div>
      {open && (
        <div className="fine" style={{ padding: '4px 0 8px' }}>
          <p>{t.task.detail}</p>
          {t.task.after.length > 0 && <p>After: {t.task.after.map((a) => names.get(a)).join(', ')}.</p>}
          {t.hours > 0 && <p>About {Math.round(t.hours)} hours are known for this task.</p>}
          {t.risks.length > 0 && <p>May be held up: {t.risks.join('; ')}.</p>}
          {t.from !== 'done' && !t.critical && <p>Can slip {t.slack} days without moving the end, by the times that are known.</p>}
          <label>Days of work <Count label={`${t.task.label}: days of work`} value={own?.days} {...(t.days === null ? {} : { hint: Math.round(t.days * 10) / 10 })} set={(days) => set({ days })} /></label>{' '}
          <label>Waits first, calendar days <Count label={`${t.task.label}: days of waiting`} value={own?.wait} set={(wait) => set({ wait })} /></label>
        </div>
      )}
    </li>
  );
}
