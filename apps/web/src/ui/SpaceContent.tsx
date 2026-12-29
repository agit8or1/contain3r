/**
 * The design and what the space engine would make of it, side by side (space-planning directive 2026-12-28,
 * sections 18 and 20). Each change is taken or left out on its own; what is chosen is checked again in full before
 * it can be tried. The design stays as it is until the trial is applied.
 */
import { useRef, useState } from 'react';
import { CHANGE_KINDS, SPACE_LEVELS, applyCorrection, changedIds, spaceComparison, spaceFalls, spaceRows, stepsAt, type ChangeKind, type SpaceChoice, type SpaceLevel, type SpacePlan } from '@contain3r/reports';
import { alternativesFull, saveAlternative, saveSnapshot } from '@contain3r/editor-core';
import { inBackground } from '../background';
import { planSheets, safeFileName } from '../export';
import { download } from '../format';
import { reportPdf, type PdfFigure } from '../reportPdf';
import { makerLabel } from '@contain3r/render2d';
import { madeBy } from '../version';
import { loadView3D } from '../view3dLoader';
import { useEditor, useStore, useUi } from './hooks';
import { PlansIn3D } from './PlansIn3D';
import { FloorSketch } from './WizardSketch';

const money = (c: number) => (Math.abs(c) < 50 ? 'no change' : `${c > 0 ? '+' : '−'}$${Math.round(Math.abs(c) / 100).toLocaleString('en-US')}`);
/** kept while the page is open, so that closing the dialog to look at the drawing loses nothing */
const SEARCH = {
  fast: { label: 'Fast: at most 15 seconds', ms: 15_000 },
  usual: { label: 'Usual: at most 1 minute', ms: 60_000 },
  thorough: { label: 'Thorough: until nothing better is found', ms: Infinity },
} as const;
let last: { time: keyof typeof SEARCH; kinds: ReadonlySet<ChangeKind>; plan: SpacePlan | null; wanted: ReadonlySet<number>; choice: SpaceChoice | null } = { time: 'usual', kinds: new Set(SPACE_LEVELS[1].kinds), plan: null, wanted: new Set(), choice: null };

export function SpaceContent() {
  const ed = useEditor();
  const s = useStore();
  const at = useUi().ui.spaceAt;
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
      else put({ plan: p, wanted: new Set(at ? stepsAt(p.steps, at.levelId, at.rects) : p.steps.map((_, i) => i)), choice: null });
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
  // for one part of the floor only its changes are taken, the others stay on offer
  const here = plan && at ? stepsAt(plan.steps, at.levelId, at.rects) : null;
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
  const print = () =>
    work('Making the PDF…', async () => {
      const now = new Date();
      const by = madeBy(ed.ui.deployment);
      const figures = new Map<string, PdfFigure>();
      const { render3DImage } = await loadView3D().catch(() => ({ render3DImage: () => null }));
      let pictures = true;
      for (const [which, d] of [['was', plan!.base], ['now', result!.next]] as const) {
        planSheets({ ...d, name: `${d.name}: ${which === 'was' ? 'before' : 'after'}` }, [], now.toISOString().slice(0, 10), makerLabel(by)).forEach((sheet, i) => figures.set(`${which}-${i + 1}`, { kind: 'sheet', sheet }));
        const url = render3DImage(d, 1600, 1000, true);
        if (url) figures.set(`${which}-3d`, { kind: 'image', dataUrl: url, format: 'JPEG', widthPx: 1600, heightPx: 1000 });
        else pictures = false;
      }
      const report = spaceComparison(plan!, last.wanted, result!, { meta: [['Design', doc.name], ['Date', now.toISOString().slice(0, 10)], ['Made with', makerLabel(by)]], pictures });
      const file = `${safeFileName(doc.name || 'design')}-before-and-after.pdf`;
      download(file, await reportPdf(report, figures));
      setSaid({ text: `Saved: ${file}` });
    });
  return (
    <div id="space">
      <p className="fine">Corrects what is wrong first, then looks for bedrooms that are too small or too tight and for floor nobody uses, one change after another. Each is checked in full, and none is kept that causes a new problem. Nothing in your design changes until you try it and then apply it. Sizes are comfort values, not limits of a code.</p>
      {at && (
        <p className="note" id="space-at">
          For: <b>{at.name}</b>. The whole home is looked at, for one change leads to another; only the changes on this part are chosen.{' '}
          <button className="linklike" type="button" onClick={() => { ed.setUi({ spaceAt: null }); if (plan) put({ wanted: new Set(plan.steps.map((_, i) => i)), choice: null }); }}>
            Choose for the whole home
          </button>
        </p>
      )}
      <fieldset disabled={!!busy}>
        <legend>How much may change</legend>
        {(Object.entries(SPACE_LEVELS) as [string, (typeof SPACE_LEVELS)[SpaceLevel]][]).map(([k, l]) => (
          <label className="check" key={k}>
            <input type="radio" name="space-level" id={`space-level-${k}`} checked={level === k} onChange={() => put({ kinds: new Set(l.kinds) })} /> <b>{l.label}</b>: {l.about}
          </label>
        ))}
        <div className="row wrap">
          {(Object.keys(CHANGE_KINDS) as ChangeKind[]).map((k) => (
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
              {CHANGE_KINDS[k]}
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
              {here && !here.length && (
                <p className="note" id="space-none-here">
                  Nothing was found for this part. {plan.steps.length === 1 ? 'One change' : `${plan.steps.length} changes`} elsewhere in the home would make it better.
                </p>
              )}
              <ul className="checks" id="space-steps">
                {plan.steps.map((x, i) => {
                  const no = result?.skipped.find((q) => q.step === i);
                  return (
                    <li key={i} data-step={i}>
                      <label className="check">
                        <input type="checkbox" checked={last.wanted.has(i)} onChange={(e) => choose(i, e.target.checked)} /> {x.label}
                        {here?.includes(i) && <b> (on this part)</b>}
                      </label>
                      <span className="fine">
                        {CHANGE_KINDS[x.kind]}; score {x.from.toFixed(1)} to {x.to.toFixed(1)}; building cost: {money(x.cents)}{(x.kind === 'storage' || x.kind === 'places') && ', the closet itself is furniture and not in the estimate'}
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
                  {spaceRows(plan.was, result.now, doc.units).map((r, i) => (
                    <tr key={i} data-role={r.role} className={r.was === r.now ? undefined : 'sheet-best'}>
                      <th scope="row">{r.label}</th>
                      <td>{r.was}</td>
                      <td>{r.now}</td>
                    </tr>
                  ))}
                  <tr data-role="cost">
                    <th scope="row">Estimated cost</th>
                    <td />
                    <td>{money(result.cents)}; furniture is not in the estimate</td>
                  </tr>
                </tbody>
              </table>
              {spaceFalls(plan.was, result.now).length > 0 && (
                <p id="space-falls" role="note">
                  <strong>Gets worse with these changes:</strong> {spaceFalls(plan.was, result.now).join('; ')}. The total score does not show this. Leave changes out above to see which one does it.
                </p>
              )}
              <div className="row">
                <button className="btn primary" id="btn-space-try" disabled={stale || s.trialBase !== null || none} onClick={tryIt} title="Shows it in place of your design until you apply or cancel it">
                  Try it in the drawing
                </button>
                <button className="btn" id="btn-space-keep" disabled={s.trialBase !== null || alternativesFull(doc) || none} onClick={keep}>
                  Keep as an alternative
                </button>
                <button className="btn" id="btn-space-pdf" onClick={() => void print()}>
                  Save the comparison as PDF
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
