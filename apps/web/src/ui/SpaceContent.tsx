/**
 * The design and what the space engine would make of it, side by side (space-planning directive 2026-12-28,
 * sections 18 and 20). Each change is taken or left out on its own; what is chosen is checked again in full before
 * it can be tried. The design stays as it is until the trial is applied.
 */
import { useRef, useState } from 'react';
import { RECOVERY_KINDS, SPACE_LEVELS, applyCorrection, changedIds, type RecoveryKind, type SpaceChoice, type SpaceFigures, type SpaceLevel, type SpacePlan } from '@contain3r/reports';
import { alternativesFull, saveAlternative, saveSnapshot } from '@contain3r/editor-core';
import { formatArea, formatLength } from '@contain3r/model/v4';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';
import { PlansIn3D } from './PlansIn3D';
import { FloorSketch } from './WizardSketch';

const money = (c: number) => (Math.abs(c) < 50 ? 'no change' : `${c > 0 ? '+' : '−'}$${Math.round(Math.abs(c) / 100).toLocaleString('en-US')}`);
/** kept while the page is open, so that closing the dialog to look at the drawing loses nothing */
const SEARCH = {
  fast: { label: 'Fast: at most 15 seconds', ms: 15_000 },
  usual: { label: 'Usual: at most 1 minute', ms: 60_000 },
  thorough: { label: 'Thorough: until nothing better is found', ms: Infinity },
} as const;
let last: { time: keyof typeof SEARCH; kinds: ReadonlySet<RecoveryKind>; plan: SpacePlan | null; wanted: ReadonlySet<number>; choice: SpaceChoice | null } = { time: 'usual', kinds: new Set(SPACE_LEVELS[1].kinds), plan: null, wanted: new Set(), choice: null };

export function SpaceContent() {
  const ed = useEditor();
  const s = useStore();
  const [, again] = useState(0);
  const put = (p: Partial<typeof last>) => {
    last = { ...last, ...p };
    again((n) => n + 1);
  };
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const stop = useRef<boolean | 'keep'>(false);
  const doc = s.doc;
  const plan = last.plan && last.plan.base.id === doc.id ? last.plan : null;
  const stale = !!plan && plan.base !== doc && (plan.base.entities !== doc.entities || plan.base.levels !== doc.levels || plan.base.space !== doc.space);
  const all = !!plan && last.wanted.size === plan.steps.length;
  const result = plan && (all ? { next: plan.next, now: plan.now, cents: plan.cents, skipped: [] } : last.choice);
  const level = (Object.entries(SPACE_LEVELS) as [string, (typeof SPACE_LEVELS)[SpaceLevel]][]).find(([, l]) => l.kinds.length === last.kinds.size && l.kinds.every((k) => last.kinds.has(k)))?.[0];

  const work = async (first: string, f: () => Promise<void>) => {
    stop.current = false;
    setSaid(null);
    setBusy(first);
    try {
      await f();
    } catch (e) {
      setSaid({ text: e instanceof Error ? e.message : String(e), bad: true });
    }
    setBusy(null);
  };
  const go = () =>
    work('Starting…', async () => {
      const until = Date.now() + SEARCH[last.time].ms;
      const p = await inBackground('improveSpace', ed.store.doc, [[...last.kinds]], (t) => setBusy(`Looking at ${t}…`), () => stop.current || (Date.now() > until && 'keep'));
      if (!p) setSaid({ text: 'Stopped. Nothing was changed.' });
      else put({ plan: p, wanted: new Set(p.steps.map((_, i) => i)), choice: null });
    });
  const choose = (i: number, yes: boolean) => {
    const wanted = new Set(last.wanted);
    if (yes) wanted.add(i);
    else wanted.delete(i);
    put({ wanted, choice: null });
  };
  const recheck = () =>
    work('Checking your choice…', async () => {
      const c = await inBackground('chooseSpace', ed.store.doc, [{ base: plan!.base, steps: plan!.steps }, last.wanted], (t) => setBusy(`Checking ${t}…`), () => stop.current);
      if (c) put({ choice: c });
    });
  const none = !!result && !changedIds(plan!.base, result.next).size;
  const label = `Better use of the floor: ${last.wanted.size} ${last.wanted.size === 1 ? 'change' : 'changes'}`;
  const tryIt = () => {
    if (!result || !ed.store.startTrial()) return;
    const own = ed.store.doc;
    const r = ed.store.execute(applyCorrection(own, result.next, label, []));
    if (!r.ok) {
      ed.store.cancelTrial();
      return setSaid({ text: r.error ?? 'That did not work.', bad: true });
    }
    // part of the trial: kept when it is applied, gone when it is cancelled
    ed.run(saveSnapshot(`Before a better use of the floor, ${new Date().toLocaleString()}`, own, new Date(), 'optimize'));
    ed.setUi({ modal: null });
  };
  const keep = () => {
    const r = ed.run(saveAlternative(label, result!.next, { id: `space-${Date.now().toString(36)}` }));
    setSaid(r.ok ? { text: `Kept with your design under “Try changes and compare alternatives”: ${label}.` } : { text: r.error ?? 'That did not work.', bad: true });
  };
  const area = (mm2: number) => formatArea(mm2, doc.units);
  const row = (name: string, f: (x: SpaceFigures) => string, role: string) => {
    const [a, b] = [f(plan!.was), f(result!.now)];
    return (
      <tr key={role} data-role={role} className={a === b ? undefined : 'sheet-best'}>
        <th scope="row">{name}</th>
        <td>{a}</td>
        <td>{b}</td>
      </tr>
    );
  };
  return (
    <div id="space">
      <p className="fine">Looks for bedrooms that are too small or too tight and for floor nobody uses, and makes one change at a time. Each is checked in full, and none is kept that causes a new problem. Nothing in your design changes until you try it and then apply it. Sizes are comfort values, not limits of a code.</p>
      <fieldset disabled={!!busy}>
        <legend>How much may change</legend>
        {(Object.entries(SPACE_LEVELS) as [string, (typeof SPACE_LEVELS)[SpaceLevel]][]).map(([k, l]) => (
          <label className="check" key={k}>
            <input type="radio" name="space-level" id={`space-level-${k}`} checked={level === k} onChange={() => put({ kinds: new Set(l.kinds) })} /> <b>{l.label}</b>: {l.about}
          </label>
        ))}
        <div className="row wrap">
          {(Object.keys(RECOVERY_KINDS) as RecoveryKind[]).map((k) => (
            <label className="check" key={k}>
              <input
                type="checkbox"
                id={`space-kind-${k}`}
                checked={last.kinds.has(k)}
                onChange={(e) => {
                  const kinds = new Set(last.kinds);
                  if (e.target.checked) kinds.add(k);
                  else kinds.delete(k);
                  put({ kinds });
                }}
              />{' '}
              {RECOVERY_KINDS[k]}
            </label>
          ))}
        </div>
        <label>
          Time for the search{' '}
          <select id="space-time" value={last.time} onChange={(e) => put({ time: e.target.value as keyof typeof SEARCH })}>
            {Object.entries(SEARCH).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <p className="fine">
          Other room layouts, other arrangements of the containers and new openings in steel are whole new plans:{' '}
          <button className="linklike" type="button" onClick={() => ed.setUi({ modal: 'optimize' })}>
            Optimize Design
          </button>
          .
        </p>
      </fieldset>
      <div className="row">
        <button className="btn primary" id="btn-space-go" disabled={!!busy || !last.kinds.size || s.trialBase !== null} onClick={() => void go()}>
          {plan ? 'Look again' : 'Look for improvements'}
        </button>
        {busy && (
          <>
            <button className="btn" id="btn-space-stop" onClick={() => (stop.current = true)}>
              Stop
            </button>
            <button className="btn" id="btn-space-enough" onClick={() => (stop.current = 'keep')} title="Ends the search and shows the best found so far">
              Show the best so far
            </button>
            <span role="status">{busy}</span>
          </>
        )}
      </div>
      {said && (
        <div className={said.bad ? 'note bad' : 'note'} role={said.bad ? 'alert' : 'status'}>
          {said.text}
        </div>
      )}
      {plan && !busy && (
        <>
          {stale && <p className="note warn">The design changed after this: look again.</p>}
          {!plan.steps.length && (
            <p className="note" id="space-none">
              Nothing was found that makes the rooms better without another problem.
            </p>
          )}
          {plan.steps.length > 0 && (
            <>
              <h3>Changes</h3>
              <ul className="checks" id="space-steps">
                {plan.steps.map((x, i) => {
                  const no = result?.skipped.find((q) => q.step === i);
                  return (
                    <li key={i} data-step={i}>
                      <label className="check">
                        <input type="checkbox" checked={last.wanted.has(i)} onChange={(e) => choose(i, e.target.checked)} /> {x.label}
                      </label>
                      <span className="fine">
                        {RECOVERY_KINDS[x.kind]}; score {x.from.toFixed(1)} to {x.to.toFixed(1)}; building cost: {money(x.cents)}{x.kind === 'storage' && ', the closet itself is furniture and not in the estimate'}
                      </span>
                      {no && <div className="fine">Not taken: {no.why}.</div>}
                    </li>
                  );
                })}
              </ul>
              {!result && (
                <button className="btn" id="btn-space-recheck" disabled={!last.wanted.size} onClick={() => void recheck()}>
                  Check what I chose
                </button>
              )}
            </>
          )}
          {result && plan.steps.length > 0 && (
            <>
              <table className="tbl optimize-table" id="space-table">
                <thead>
                  <tr>
                    <th />
                    <th>Your design</th>
                    <th>With the changes</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Floor plans, changes marked</th>
                    <td>
                      <FloorSketch design={plan.base} furnished id="space-was" />
                    </td>
                    <td>
                      <FloorSketch design={result.next} furnished marks={changedIds(plan.base, result.next)} id="space-now" />
                    </td>
                  </tr>
                  <PlansIn3D designs={[plan.base, result.next]} id="space-3d" />
                  {row('Score', (x) => (x.score.value === null ? 'not measured' : `${x.score.value.toFixed(1)} of 100`), 'score')}
                  {plan.was.score.parts.filter((p) => p.value !== null).map((p) => row(p.label, (x) => `${Math.round(x.score.parts.find((q) => q.part === p.part)?.value ?? 0)}`, `part-${p.part}`))}
                  {row('Floor of no use', (x) => area(x.spareMm2), 'spare')}
                  {row('Halls', (x) => `${area(x.hallMm2)}, ${Math.round((100 * x.hallMm2) / Math.max(1, x.totalMm2))} %`, 'halls')}
                  {row('Floor under closets, dressers and shelves', (x) => area(x.storageMm2), 'storage')}
                  {row('Share of the steel walls cut away', (x) => `${(100 * x.steel).toFixed(1)} %`, 'steel')}
                  {row('Has to be solved whatever the score', (x) => String(x.score.mustSolve.length), 'must')}
                  <tr data-role="cost">
                    <th scope="row">Estimated cost</th>
                    <td />
                    <td>{money(result.cents)}; furniture is not in the estimate</td>
                  </tr>
                  {plan.was.rooms.flatMap((r) => {
                    const n = result.now.rooms.find((q) => q.key === r.key);
                    const text = (q: typeof r) => `${area(q.areaMm2)}${q.narrowMm ? `, ${formatLength(q.narrowMm, doc.units)} at its narrowest` : ''}`;
                    if (n && Math.abs(n.areaMm2 - r.areaMm2) < 5e4) return [];
                    return [
                      <tr key={r.key} data-role="room">
                        <th scope="row">{r.name}</th>
                        <td>{text(r)}</td>
                        <td>{n ? text(n) : 'changed with its walls'}</td>
                      </tr>,
                    ];
                  })}
                </tbody>
              </table>
              <div className="row">
                <button className="btn primary" id="btn-space-try" disabled={stale || s.trialBase !== null || none} onClick={tryIt} title="Shows it in place of your design until you apply or cancel it">
                  Try it in the drawing
                </button>
                <button className="btn" id="btn-space-keep" disabled={s.trialBase !== null || alternativesFull(doc) || none} onClick={keep}>
                  Keep as an alternative
                </button>
              </div>
            </>
          )}
          {plan.left.length > 0 && (
            <details>
              <summary>Rooms for which nothing more was found ({plan.left.length})</summary>
              <ul className="fine">
                {plan.left.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
