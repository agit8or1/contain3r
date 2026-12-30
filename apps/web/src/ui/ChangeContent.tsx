/**
 * Change wizard (owner request 2026-12-29): tick one or a few things to change on the open home, see what would come of
 * it, then make the change or look at it on trial first. One change is one undo step; the undo button is here as well.
 */
import { useRef, useState } from 'react';
import { EXTERIOR_LOOKS, FINISHES, PAINT_COLORS, finishesFor, type Design, type FinishChoice, type FinishSurface } from '@contain3r/model/v4';
import { HOME_CHANGES, SPACE_LEVELS, STORAGE_NOTICE, UNIT_USES, changedIds, wishesFor, type ChangedHome, type HomeChangeKind, type HomeWishes, type SpaceLevel, type StorageWish, type UnitUse } from '@contain3r/reports';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';
import { tryDesign } from './tryDesign';
import { FloorSketch } from './WizardSketch';

type Look = readonly [string, FinishChoice];
const plain = (s: FinishSurface): Look[] => finishesFor(s).filter((id) => id !== 'paint-white').map((id) => [FINISHES[id].label, { id }] as const);
const paint: Look[] = PAINT_COLORS.map(([color, name]) => [`Paint, ${name.toLowerCase()}`, { id: 'paint-white', color }] as const);
const LOOKS: Readonly<Partial<Record<FinishSurface, { label: string; looks: readonly Look[] }>>> = {
  exterior: { label: 'Outside walls', looks: EXTERIOR_LOOKS },
  interiorWalls: { label: 'Inside walls', looks: [...paint, ...plain('interiorWalls')] },
  floor: { label: 'Floors', looks: plain('floor') },
  ceiling: { label: 'Ceilings', looks: [...paint, ...plain('ceiling')] },
};
const SURFACES = Object.keys(LOOKS) as FinishSurface[];
const BEFORE = 'Before the change wizard';

export function ChangeContent() {
  const ed = useEditor();
  const s = useStore();
  const doc = s.doc;
  const [on, setOn] = useState<ReadonlySet<HomeChangeKind>>(new Set());
  const [level, setLevel] = useState<SpaceLevel>(1);
  const [unit, setUnit] = useState<StorageWish>({ use: 'storage', lengthFt: 20, place: 'joined' });
  const [look, setLook] = useState<Partial<Record<FinishSurface, number>>>({});
  const [got, setGot] = useState<{ of: Design; wish: string; r: ChangedHome } | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const stop = useRef(false);

  const finishes = Object.fromEntries(SURFACES.flatMap((k) => (look[k] === undefined ? [] : [[k, LOOKS[k]!.looks[look[k]!]![1]]])));
  const wish: HomeWishes = { ...(on.has('showers') ? { showers: true } : {}), ...(on.has('space') ? { space: level } : {}), ...(on.has('units') ? { units: [unit] } : {}), ...(on.has('finishes') ? { finishes } : {}) };
  const asked = JSON.stringify(wish);
  const any = wishesFor(wish).length > 0;
  const trial = s.trialBase !== null;
  const busy = step !== null;
  const r = got && got.of === doc && got.wish === asked ? got.r : null;
  const changed = !!r && r.design !== doc;
  const label = r ? `Change wizard: ${r.changes.filter((c) => c.done.length).map((c) => HOME_CHANGES[c.kind].toLowerCase()).join(', ')}` : '';

  const flip = (k: HomeChangeKind, v: boolean) => {
    const next = new Set(on);
    if (v) next.add(k);
    else next.delete(k);
    setOn(next);
  };
  const look_ = () => {
    stop.current = false;
    setSaid(null);
    setStep('Starting…');
    inBackground('changeHome', doc, [wish], (t) => setStep(`Looking at ${t}…`), () => stop.current).then(
      (x) => {
        setStep(null);
        if (x) setGot({ of: doc, wish: asked, r: x });
        else setSaid({ text: 'Stopped. Nothing was changed.' });
      },
      (e: Error) => {
        setStep(null);
        setSaid({ text: e.message, bad: true });
      },
    );
  };
  const make = () => {
    const bad = tryDesign(ed, doc, r!.design, label, BEFORE, true);
    if (bad) return setSaid({ text: bad, bad: true });
    if (!ed.store.applyTrial(label)) {
      ed.store.cancelTrial();
      return setSaid({ text: 'That did not work. Nothing was changed.', bad: true });
    }
    setSaid({ text: 'Done. “Undo last change” takes it back.' });
  };
  const undo = () => {
    const what = s.undoLabel;
    ed.store.undo();
    setSaid({ text: `Taken back: ${what}.` });
  };

  const box = (k: HomeChangeKind, about: string, more?: React.ReactNode) => (
    <fieldset disabled={busy} data-change={k}>
      <label className="check">
        <input type="checkbox" id={`change-${k}`} checked={on.has(k)} onChange={(e) => flip(k, e.target.checked)} /> {HOME_CHANGES[k]}
      </label>
      <p className="fine">{about}</p>
      {on.has(k) && more}
    </fieldset>
  );
  return (
    <div id="change-home">
      <p className="fine">Tick what should change. Everything else stays as it is, and nothing is changed until you say so.</p>
      {box('showers', 'Every shower as large as its bathroom takes without anything else moving.')}
      {box(
        'space',
        'Less wasted floor: furniture, closets and, if you like, inside walls.',
        <label>
          How much may change{' '}
          <select id="change-space-level" value={level} onChange={(e) => setLevel(Number(e.target.value) as SpaceLevel)}>
            {(Object.keys(SPACE_LEVELS).map(Number) as SpaceLevel[]).map((n) => (
              <option key={n} value={n}>
                {SPACE_LEVELS[n].label}: {SPACE_LEVELS[n].about}
              </option>
            ))}
          </select>
        </label>,
      )}
      {box(
        'units',
        'A 20 or 40 ft container with shelves, or a room with a gun safe.',
        <>
          <div className="row wrap">
            <label>
              What it is for{' '}
              <select id="change-unit-use" value={unit.use} onChange={(e) => setUnit({ ...unit, use: e.target.value as UnitUse })}>
                {(Object.keys(UNIT_USES) as UnitUse[]).map((k) => (
                  <option key={k} value={k}>
                    {UNIT_USES[k].label}: {UNIT_USES[k].about}
                  </option>
                ))}
              </select>
            </label>{' '}
            <label>
              Container{' '}
              <select id="change-unit-length" value={unit.lengthFt} onChange={(e) => setUnit({ ...unit, lengthFt: Number(e.target.value) as 20 | 40 })}>
                <option value={20}>20 ft</option>
                <option value={40}>40 ft</option>
              </select>
            </label>{' '}
            <label>
              Where{' '}
              <select id="change-unit-place" value={unit.place} onChange={(e) => setUnit({ ...unit, place: e.target.value as StorageWish['place'] })}>
                <option value="joined">Joined to the home, with a door indoors</option>
                <option value="separate">Set apart, with its own door outdoors</option>
              </select>
            </label>
          </div>
          <p className="fine">{STORAGE_NOTICE}</p>
        </>,
      )}
      {box(
        'finishes',
        'The same finish on every container of the home.',
        <div className="row wrap">
          {SURFACES.map((k) => (
            <label key={k}>
              {LOOKS[k]!.label}{' '}
              <select id={`change-finish-${k}`} value={look[k] ?? ''} onChange={(e) => setLook({ ...look, [k]: e.target.value === '' ? undefined : Number(e.target.value) })}>
                <option value="">as now</option>
                {LOOKS[k]!.looks.map(([name], i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>{' '}
            </label>
          ))}
        </div>,
      )}
      <div className="row wrap">
        <button className="btn primary" id="btn-change-look" disabled={busy || !any || trial} onClick={look_}>
          Show what would change
        </button>
        {busy && (
          <button className="btn" id="btn-change-stop" onClick={() => (stop.current = true)}>
            Stop
          </button>
        )}
        <button className="btn" id="btn-change-undo" disabled={busy || trial || !s.canUndo} title={s.undoLabel ? `Take back: ${s.undoLabel}` : 'There is nothing to take back'} onClick={undo}>
          Undo last change
        </button>
      </div>
      {s.canUndo && !trial && s.undoLabel && <p className="fine" id="change-undo-what">Last change: {s.undoLabel}</p>}
      {trial && <p className="note">You are trying changes: apply or cancel them first, in the bar under the drawing.</p>}
      {step && (
        <p className="fine" role="status">
          {step}
        </p>
      )}
      {said && (
        <p className={`note${said.bad ? ' bad' : ''}`} role={said.bad ? 'alert' : 'status'} id="change-said">
          {said.text}
        </p>
      )}
      {r && !busy && (
        <section id="change-result" aria-label="What would change">
          <h3>What would change</h3>
          {r.changes.map((c) => (
            <div key={c.kind} data-result={c.kind}>
              <strong>{HOME_CHANGES[c.kind]}</strong>
              <ul>
                {c.done.map((t, i) => (
                  <li key={`d${i}`}>{t}</li>
                ))}
                {c.not.map((t, i) => (
                  <li key={`n${i}`} className="fine" data-not="">
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {changed ? (
            <>
              <FloorSketch design={r.design} furnished marks={changedIds(doc, r.design)} id="change-sketch" />
              <div className="row wrap">
                <button className="btn primary" id="btn-change-make" disabled={trial} onClick={make}>
                  Make the change
                </button>
                <button
                  className="btn"
                  id="btn-change-try"
                  disabled={trial}
                  title="Shows it in the drawing and in 3D; apply or cancel it there"
                  onClick={() => {
                    const bad = tryDesign(ed, doc, r.design, label, BEFORE);
                    if (bad) setSaid({ text: bad, bad: true });
                  }}
                >
                  Look at it in the drawing first
                </button>
              </div>
            </>
          ) : (
            <p id="change-none">Nothing would change.</p>
          )}
        </section>
      )}
    </div>
  );
}
