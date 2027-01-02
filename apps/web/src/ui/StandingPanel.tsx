/** Design, price, review and permit, each for itself, and the papers of the building department (cost directive, section 71). */
import { useMemo, useState } from 'react';
import { PERMIT_STEPS, PERMIT_STEP_IDS, permitCurrent, type PermitStep } from '@contain3r/model/v4';
import { removePermit, savePermit } from '@contain3r/editor-core';
import { STANDING_NOTICE, findings, planCost, standingFaults, standings, type Readiness } from '@contain3r/reports';
import { useEditor, useStore } from './hooks';

export function StandingPanel({ r }: { r: Readiness }) {
  const doc = useStore().doc;
  const { all, faults } = useMemo(() => { const list = findings(doc); return { all: standings(doc, r, planCost(doc), list), faults: standingFaults(list) }; }, [doc, r]);
  return (
    <section id="standing">
      <h3>Where the project stands</h3>
      {faults && <div className="note bad" role="alert" id="standing-faults">{faults}</div>}
      <p className="fine">{STANDING_NOTICE}</p>
      {all.map((s) => (
        <details key={s.id} data-standing={s.id}>
          <summary><b>{s.label}:</b> {s.now}</summary>
          <ol>
            {s.steps.map((x) => <li key={x.label} data-reached={x.reached}><b>{x.label}</b>{x.reached ? ', reached' : ', not reached'}. {x.needs}</li>)}
          </ol>
          {s.open.length > 0 && <><p className="fine">Open before the next step:</p><ul>{s.open.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {s.id === 'permit' && <Papers />}
        </details>
      ))}
    </section>
  );
}
function Papers() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [step, setStep] = useState<PermitStep>('submitted');
  const [date, setDate] = useState('');
  const [by, setBy] = useState('');
  const [no, setNo] = useState('');
  return (
    <>
      {(doc.permits ?? []).map((p) => (
        <div className={permitCurrent(doc, p) ? 'note' : 'note warn'} key={p.step} data-permit={p.step} data-current={permitCurrent(doc, p)}>
          <b>{PERMIT_STEPS[p.step]}</b>, {p.date}, {p.by}{p.number ? `, number ${p.number}` : ''}.{!permitCurrent(doc, p) && ' The design has changed since: ask the department whether it still holds, and record it again if it does.'}{' '}
          <button className="btn small" type="button" onClick={() => ed.run(removePermit(p.step))}>Remove</button>
        </div>
      ))}
      <form id="permit-form" onSubmit={(e) => { e.preventDefault(); const ok = ed.run(savePermit({ step, date, by: by.trim(), ...(no.trim() ? { number: no.trim() } : {}) })); if (ok) { setDate(''); setNo(''); } }}>
        <label>What the paper says <select className="input" id="permit-step" value={step} onChange={(e) => setStep(e.target.value as PermitStep)}>{PERMIT_STEP_IDS.map((s) => <option key={s} value={s}>{PERMIT_STEPS[s]}</option>)}</select></label>
        <label>Date on the paper <input className="input" id="permit-date" required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Department or designer <input className="input" id="permit-by" required maxLength={120} value={by} onChange={(e) => setBy(e.target.value)} /></label>
        <label>Number <input className="input" id="permit-number" maxLength={60} value={no} onChange={(e) => setNo(e.target.value)} /></label>
        <button className="btn small" type="submit">Record</button>
      </form>
    </>
  );
}
