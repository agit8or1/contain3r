/** From idea to build plans (directive R2 2026-12-27, phase 35): the steps, where the design stands, and the way to each. */
import { inText } from '@contain3r/model/v4';
import { lastPlansOf } from '../lastPlans';
import { READERS, STEPS, STEP_STATES, isReader, nextStep, stepsOf, type Reader, type StepId, type StepState } from '../steps';
import { checkState, openDesignCheck } from './DesignCheckContent';
import { goToSection } from './goto';
import { useEditor, useStore, useUi } from './hooks';
import { optimizedFor } from './OptimizeContent';

const CHIP: Readonly<Record<StepState, string>> = { done: 'met', next: 'open', again: 'partial', skip: 'open', wait: 'open' };

export function StepsContent() {
  const ed = useEditor();
  const s = useStore();
  const { ui } = useUi();
  const doc = s.trialBase ?? s.doc;
  const reader: Reader = isReader(ui.settings.reader) ? ui.settings.reader : 'owner';
  const last = lastPlansOf(doc);
  const steps = stepsOf({ design: doc, check: checkState(doc), optimized: optimizedFor(doc), plans: last && { current: last.current, file: last.file, wrong: last.wrong ?? null } });
  const next = nextStep(steps);
  const open = (modal: 'wizard' | 'optimize' | 'versions' | 'build-plans') => () => ed.setUi({ modal });
  const act: Readonly<Record<StepId, readonly [string, () => void]>> = {
    create: ['Open the wizard', open('wizard')],
    wishes: ['Write them down', () => goToSection(ed, 'checks', 'asked-for')],
    layout: ['To the plan', () => ed.setUi({ modal: null, view: ui.view === '3d' ? 'split' : ui.view })],
    check: ['Check design', () => openDesignCheck(ed, 'check')],
    review: ['See the list', () => goToSection(ed, 'checks')],
    correct: ['Auto-Correct', () => openDesignCheck(ed, 'all')],
    optimize: ['Optimize Design', open('optimize')],
    compare: ['Compare versions', open('versions')],
    selections: ['Choose', () => goToSection(ed, 'qty', !doc.insulation ? 'insulation' : !doc.foundation ? 'foundation' : !doc.roofing ? 'roofing' : 'weatherproofing')],
    costs: ['See the costs', () => goToSection(ed, 'qty', 'cost-dashboard')],
    quality: ['Build plans', open('build-plans')],
    plans: ['Build plans', open('build-plans')],
  };
  const done = steps.filter((x) => x.state === 'done').length;
  return (
    <div id="steps">
      <p className="fine">The way from an idea to a set of preliminary build plans, for any design: from the wizard, a file or drawn by hand. You can take the steps in any order and come back to each. Being through all of them does not mean that a home may be built: an engineer and the building department decide that.</p>
      <label>
        Explain for{' '}
        <select id="steps-reader" value={reader} onChange={(e) => isReader(e.target.value) && ed.setSettings({ reader: e.target.value })}>
          {(Object.keys(READERS) as Reader[]).map((r) => (
            <option key={r} value={r}>
              {READERS[r]}
            </option>
          ))}
        </select>
      </label>
      {s.trialBase !== null && <p className="note">You are trying changes: this is about the design without them.</p>}
      <p role="status" id="steps-status">
        {done} of {steps.length} done. {next ? `Next: ${inText(STEPS[next.id].label)}.` : 'Nothing is open on this list.'}
      </p>
      <ol className="steps">
        {steps.map((x) => (
          <li key={x.id} data-step={x.id} data-state={x.state} aria-current={x.id === next?.id ? 'step' : undefined}>
            <div>
              <b>{STEPS[x.id].label}</b> <span className={`chip ${CHIP[x.state]}`}>{STEP_STATES[x.state]}</span>
              <div data-role="now">{x.now}</div>
              <div className="fine" data-role="why">
                {STEPS[x.id].why[reader]}
              </div>
            </div>
            <button className={`btn small${x.id === next?.id ? ' primary' : ''}`} disabled={x.state === 'wait'} onClick={act[x.id][1]}>
              {act[x.id][0]}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
