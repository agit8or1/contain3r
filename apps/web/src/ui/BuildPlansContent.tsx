/**
 * The build plans dialog: what goes into the PDF, laying out what is missing, and the checks of the
 * design (owner request 2026-12-23): will it work as drawn, a structural check and a code check.
 * In the on-demand dialogs script; the checks themselves run in the reports script.
 */
import { useEffect, useRef, useState } from 'react';
import { BUILD_PLAN_PARTS, EXTRA_PLAN_PARTS, BUILD_PLAN_PROFILES, PLAN_PAPERS, CHECK_STATUS, CODE_CHECK_NOTICE, CODE_RESULTS, SCREENING, PLAN_CHECK_NOTICE, READ_LABELS, RULE_METHOD, engineerQuestions, limitsOf, STATUS_ORDER, STRUCTURE_CHECK_NOTICE, packTitle, ruleKey, ruleStamp, type BuildPlanPart, type CheckItem, type CheckStatus, type CodeResult, type CodeRow, type ExportState, type PlanChecks, type RulePack, type RuleReview } from '@contain3r/reports';
import type { DrawingPrecision } from '@contain3r/model/v4';
import type { Mutation } from '@contain3r/editor-core';
import type { AnswerEffect } from '@contain3r/reports';
import type { CheckResults } from '../buildPlans';
import { openDesignCheck } from './DesignCheckContent';
import { MissingAnswer } from './MissingAnswer';
import { useEditor, useStore } from './hooks';
import { download, safeFileName } from '../export';
import type { PdfInspection } from '@contain3r/reports';
import { LastPlansNote } from './LastPlansNote';

export interface MadePlans {
  name: string;
  sheets: number;
  /** what was found when the finished file was opened again; null when it could not be */
  look: PdfInspection | null;
  unread: string | null;
  /** made again on larger paper, because the lettering did not fit */
  mended: boolean;
}
export interface BuildPlansActions {
  /** makes and downloads the PDF; its name and number of drawings; null when it was stopped */
  make(parts: readonly BuildPlanPart[], checks: PlanChecks, precision: DrawingPrecision, paper: string, step: (text: string) => void, stopped: () => boolean): Promise<MadePlans | null>;
  /** places outlets, switches and lights; how many */
  layOut(): Promise<number>;
  /** places heating and cooling units, range hoods and a water heater; how many */
  layOutHvac(): Promise<number>;
  check(c: PlanChecks & { reviews: Reviews }): Promise<CheckResults>;
  /** what is open in the design as it is now */
  state(checks: PlanChecks): Promise<ExportState>;
  /** what a choice would settle and bring, worked out on a copy */
  effect(m: Mutation, checks: PlanChecks): Promise<AnswerEffect>;
}
type Reviews = Record<string, RuleReview>;
const PARTS = Object.keys(BUILD_PLAN_PARTS) as BuildPlanPart[];
/** the full package, and what is only made when asked for */
const EVERY = { ...BUILD_PLAN_PARTS, ...EXTRA_PLAN_PARTS };
const ALL = Object.keys(EVERY) as BuildPlanPart[];
const REVIEWS_KEY = 'contain3r.rule-reviews';
const NAME_KEY = 'contain3r.rule-reviewer';

export function loadReviews(): Reviews {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(REVIEWS_KEY) ?? '{}') as unknown;
    const out: Reviews = {};
    if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw as Record<string, Partial<RuleReview>>)) if (typeof v?.by === 'string' && typeof v.at === 'string' && typeof v.stamp === 'string') out[k] = { by: v.by, at: v.at, stamp: v.stamp };
    return out;
  } catch {
    return {};
  }
}
function keep(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* private window or full storage: it lasts until the page closes */
  }
}
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const CHIP: Readonly<Record<CheckStatus, string>> = { fix: 'bad', professional: 'partial', look: 'partial', unknown: 'open', clear: 'met' };
const CODE_CHIP: Readonly<Record<CodeResult, string>> = { below: 'bad', unknown: 'open', product: 'open', confirm: 'partial', compare: 'open', meets: 'met', none: 'open', outside: 'open' };

/** kept while the page is open, so results survive a look at the plan */
const memo: { made: (MadePlans & { doc: string }) | null; results: CheckResults | null; plan: boolean; structure: boolean; code: boolean; date: string | null } = { made: null, results: null, plan: true, structure: false, code: false, date: null };

export function BuildPlansContent({ make, layOut, layOutHvac, check, state, effect }: BuildPlansActions) {
  const ed = useEditor();
  const doc = useStore().doc;
  const [parts, setParts] = useState<readonly BuildPlanPart[]>(PARTS);
  const profile = Object.entries(BUILD_PLAN_PROFILES).find(([, p]) => p.parts.length === parts.length && p.parts.every((q) => parts.includes(q)))?.[0] ?? 'custom';
  const [precision, setPrecision] = useState<DrawingPrecision>(8);
  const [paper, setPaper] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState('');
  const stop = useRef(false);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const [before, setBefore] = useState<ExportState | null>(null);
  const [plan, setPlan] = useState(memo.plan);
  const [structure, setStructure] = useState(memo.structure);
  const [code, setCode] = useState(memo.code);
  const [date, setDate] = useState(memo.date ?? today());
  const [results, setResults] = useState(memo.results);
  const [made, setMade] = useState(memo.made);
  const [reviews, setReviews] = useState(loadReviews);
  const [reviewer, setReviewer] = useState(() => globalThis.localStorage?.getItem(NAME_KEY) ?? '');
  const es = Object.values(doc.entities);
  const devices = es.filter((e) => e.kind === 'device').length;
  const climate = es.filter((e) => e.kind === 'device' && ['miniSplit', 'supplyGrille', 'heatPump'].includes(e.type)).length;
  const empty = !es.some((e) => e.kind === 'container');
  const okDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const checks: PlanChecks = { plan, structure, ...(code && okDate ? { code: { permitDate: date, reviews } } : {}) };
  Object.assign(memo, { results, plan, structure, code, date });

  const run = async (what: string, f: () => Promise<string | null>) => {
    setBusy(what);
    setSaid(null);
    try {
      const text = await f();
      if (text) setSaid({ text });
    } catch (e) {
      setSaid({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(null);
    }
  };
  const runChecks = (with_: Reviews = reviews) => run('check', async () => {
    setResults(await check({ ...checks, ...(checks.code ? { code: { ...checks.code, reviews: with_ } } : {}), reviews: with_ }));
    return null;
  });
  const review = (p: RulePack, r: CodeRow, on: boolean) => {
    const next = { ...reviews };
    if (on) next[ruleKey(p, r.rule)] = { by: reviewer.trim(), at: today(), stamp: ruleStamp(r.rule) };
    else delete next[ruleKey(p, r.rule)];
    setReviews(next);
    keep(REVIEWS_KEY, JSON.stringify(next));
    keep(NAME_KEY, reviewer.trim());
    void runChecks(next);
  };
  const show = (ids: readonly string[]) => {
    const found = ids.filter((id) => doc.entities[id]);
    const first = found[0] ? doc.entities[found[0]] : undefined;
    if (!first) return;
    ed.store.setActiveLevel(first.levelId);
    ed.store.setSelection(found.filter((id) => doc.entities[id]!.levelId === first.levelId));
    ed.setUi({ modal: null, ...(ed.ui.view === '3d' ? { view: 'split' as const } : {}) });
  };

  if (before)
    return (
      <Precheck
        state={before}
        changed={before.doc !== doc}
        busy={busy !== null}
        making={busy === 'pdf'}
        step={step}
        said={said}
        effect={(m) => effect(m, checks)}
        questions={() => download(`${safeFileName(doc.name)}-questions-for-the-engineer.txt`, new Blob([engineerQuestions(doc, before.findings, { version: ed.ui.deployment?.version ?? '', date: today() })], { type: 'text/plain' }))}
        prices={() => ed.setUi({ modal: 'allowances' })}
        again={() => void run('state', async () => (setBefore(await state(checks)), null))}
        correct={() => openDesignCheck(ed, 'all')}
        review={() => openDesignCheck(ed, 'check')}
        cancel={() => (busy === 'pdf' ? void (stop.current = true) : setBefore(null))}
        make={() =>
          void run('pdf', async () => {
            stop.current = false;
            setStep('');
            const r = await make(parts, checks, precision, paper, setStep, () => stop.current);
            if (!r) return 'Stopped. No file was made.';
            setBefore(null);
            setMade((memo.made = { ...r, doc: doc.id }));
            return `${r.name} downloaded, with ${r.sheets} drawings.${r.mended ? ' The lettering did not fit at first, so larger sheets were used.' : ''}`;
          })
        }
      />
    );
  return (
    <>
      <p className="fine">
        One PDF of everything this design needs: dimensioned drawings to scale, schedules, cut lists and materials. It is a planning set. The structural, electrical, plumbing and HVAC work must be
        designed and approved by licensed professionals before anything is built or cut.
      </p>
      <label className="line">
        Made for{' '}
        <select id="build-plans-profile" value={profile} onChange={(e) => setParts(ALL.filter((p) => BUILD_PLAN_PROFILES[e.target.value]?.parts.includes(p)))}>
          {Object.entries(BUILD_PLAN_PROFILES).map(([k, p]) => (
            <option key={k} value={k}>
              {p.label}
            </option>
          ))}
          {profile === 'custom' && <option value="custom">Your own selection</option>}
        </select>
      </label>
      <p className="fine">A summary, what is still open and the corrections made are in every set. In the homeowner summary they come last. Plans side by side are in “Optimize design” and in the list of versions.</p>
      <fieldset id="build-plans-parts">
        <legend>Include</legend>
        {ALL.map((p) => (
          <label key={p} className="line">
            <input type="checkbox" id={`build-plans-${p}`} checked={parts.includes(p)} onChange={(e) => setParts(ALL.filter((q) => (q === p ? e.target.checked : parts.includes(q))))} /> {EVERY[p]}
          </label>
        ))}
      </fieldset>
      {doc.units === 'imperial' && (
        <label className="line">
          Dimensions to the nearest{' '}
          <select id="build-plans-precision" value={precision} onChange={(e) => setPrecision(Number(e.target.value) as DrawingPrecision)}>
            {([16, 8, 4, 2] as const).map((n) => (
              <option key={n} value={n}>{`1/${n} in`}</option>
            ))}
          </select>
        </label>
      )}
      <label className="line">
        Sheet of the plans{' '}
        <select id="build-plans-paper" value={paper} onChange={(e) => setPaper(e.target.value)}>
          <option value="">{doc.units === 'metric' ? 'Usual: A1, half size on A3' : 'Usual: ANSI D, half size on 17 × 11 in'}</option>
          {Object.entries(PLAN_PAPERS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
      </label>
      {!empty && (parts.includes('electrical') || parts.includes('hvac')) && (
        <p id="build-plans-devices">
          {parts.includes('electrical') && (
            <button className="btn small" id="btn-build-plans-electrical" disabled={busy !== null} onClick={() => void run('electrical', async () => `${await layOut()} devices placed. Undo takes them away again.`)}>
              {devices ? 'Lay out electrical again' : 'Lay out electrical'}
            </button>
          )}{' '}
          {parts.includes('hvac') && (
            <button className="btn small" id="btn-build-plans-hvac" disabled={busy !== null} onClick={() => void run('hvac', async () => `${await layOutHvac()} heating, cooling and hot water units placed. Undo takes them away again.`)}>
              {climate ? 'Lay out heating and cooling again' : 'Lay out heating and cooling'}
            </button>
          )}{' '}
          <span className="fine">Devices you placed or changed yourself stay.</span>
        </p>
      )}
      <fieldset id="build-plans-checks">
        <legend>Check the design</legend>
        <label className="line">
          <input type="checkbox" id="check-plan" checked={plan} onChange={(e) => setPlan(e.target.checked)} /> Will it work as drawn: access, doors, furniture, services
        </label>
        <label className="line">
          <input type="checkbox" id="check-structure" checked={structure} onChange={(e) => setStructure(e.target.checked)} /> Structural check: what stands on what, and how much steel is cut
        </label>
        <label className="line">
          <input type="checkbox" id="check-code" checked={code} onChange={(e) => setCode(e.target.checked)} /> Building code check: Florida, one- and two-family homes
        </label>
        {code && (
          <label className="line">
            Permit application date <input type="date" id="check-code-date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}
        <p>
          <button className="btn small" id="btn-check-design" disabled={empty || busy !== null || !(plan || structure || code) || (code && !okDate)} onClick={() => void runChecks()}>
            {busy === 'check' ? 'Checking…' : 'Check now'}
          </button>{' '}
          <button className="btn small" id="btn-plans-review" disabled={empty || busy !== null} onClick={() => openDesignCheck(ed, 'check')}>
            Review and correct
          </button>{' '}
          <button className="btn small" id="btn-plans-correct-all" disabled={empty || busy !== null} onClick={() => openDesignCheck(ed, 'all')}>
            Auto-Correct All
          </button>{' '}
          <span className="fine">The checks you tick are also printed in the PDF.</span>
        </p>
      </fieldset>
      {results && (
        <div id="check-results">
          {results.doc !== doc && (
            <p className="note warn" role="status">
              The design has changed since this check. Check it again.
            </p>
          )}
          {results.plan && <Items id="check-results-plan" title="Will it work as drawn?" notice={PLAN_CHECK_NOTICE} items={results.plan} show={show} />}
          {results.structure && <Items id="check-results-structure" title="Structural check" notice={STRUCTURE_CHECK_NOTICE} items={results.structure} show={show} />}
          {results.containers && <Rules id="check-results-containers" title="Compared with the model code’s limits for containers" notice={null} {...results.containers} reviewer={reviewer} setReviewer={setReviewer} review={review} show={show} />}
          {results.code && <Rules id="check-results-code" title={`Code check: ${packTitle(results.code.pack)}`} notice={CODE_CHECK_NOTICE} {...results.code} reviewer={reviewer} setReviewer={setReviewer} review={review} show={show} />}
        </div>
      )}
      <LastPlansNote />
      {made?.doc === doc.id && <PdfLook made={made} />}
      {empty && <p role="status">Place at least one container first.</p>}
      {said && (
        <div className={`note${said.bad ? ' bad' : ''}`} role={said.bad ? 'alert' : 'status'} id="build-plans-status">
          {said.text}
        </div>
      )}
      <div className="actions">
        <button className="btn" id="btn-readiness" disabled={busy !== null} onClick={() => ed.setUi({ modal: 'readiness' })}>
          What do I need to finish?
        </button>
        <button className="btn" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
        <button
          className="btn primary"
          id="btn-build-plans"
          disabled={empty || busy !== null || !parts.length}
          onClick={() =>
            void run('state', async () => (setBefore(await state(checks)), null))
          }
        >
          {busy === 'state' ? 'Checking the design…' : 'Download PDF…'}
        </button>
      </div>
    </>
  );
}

const LOOK_CHIP = { right: ['met', 'Right'], wrong: ['bad', 'Wrong'], 'not-looked-at': ['open', 'Not looked at'] } as const;
/** The finished file, opened again and compared with the design. */
function PdfLook({ made }: { made: MadePlans }) {
  const l = made.look;
  if (!l)
    return (
      <p className="note warn" id="pdf-look" data-wrong="?">
        The finished PDF could not be opened again to check it ({made.unread}). Look through it before you give it to anyone.
      </p>
    );
  const wrong = l.points.filter((p) => p.result === 'wrong').length;
  const text = () => [`Check of the finished file ${made.name}`, `${l.pages} pages, ${l.sheets} drawing sheets, ${l.measured} dimension lines measured`, '', ...l.points.flatMap((p) => [`${LOOK_CHIP[p.result][1].toUpperCase()}: ${p.what}`, ...p.found.map((f) => `  ${f}`)]), '', SCOPE].join('\n');
  return (
    <details id="pdf-look" data-wrong={wrong} open={wrong > 0}>
      <summary>
        {wrong ? `The finished PDF was opened and checked: ${wrong} of ${l.points.length} points are not right` : `The finished PDF was opened and checked against the design: all right (${l.pages} pages, ${l.measured} dimensions measured)`}
      </summary>
      <ul className="checks">
        {l.points.map((p) => (
          <li key={p.id} data-point={p.id} data-result={p.result}>
            <span className={`chip ${LOOK_CHIP[p.result][0]}`}>{LOOK_CHIP[p.result][1]}</span> {p.what}. <span className="fine">{p.found.join('. ')}</span>
          </li>
        ))}
      </ul>
      <p className="fine">{SCOPE}</p>
      <button className="btn small" id="btn-pdf-look-save" onClick={() => download(`${made.name.replace(/\.pdf$/, '')}-check.txt`, new Blob([text()], { type: 'text/plain' }))}>
        Save this list
      </button>
    </details>
  );
}
const SCOPE = 'This compares the file with the design: pages, lettering, contents, scale, counts, names and cost. It does not say that the design is safe, complete or allowed.';

/** The last look before the plans are made: what is open, and four ways on. */
function Precheck({ state, changed, busy, making, step, said, effect, questions, prices, again, correct, review, make, cancel }: { state: ExportState; changed: boolean; busy: boolean; making: boolean; step: string; said: { text: string; bad?: boolean } | null; effect(m: Mutation): Promise<AnswerEffect>; questions(): void; prices(): void; again(): void; correct(): void; review(): void; make(): void; cancel(): void }) {
  const n = (id: string) => state.groups.find((g) => g.id === id)!.items.length;
  const doc = useStore().doc;
  const looked = useRef(state.doc);
  // an answer given here is looked at by itself, once for each state of the design
  useEffect(() => {
    if (!changed || busy || looked.current === doc) return;
    looked.current = doc;
    again();
  });
  return (
    <section id="export-precheck" aria-label="Before the plans are made">
      <h3>Before the plans are made</h3>
      <p className={`note${n('critical') ? ' warn' : ''}`} role="status">
        {n('critical') ? `${n('critical')} ${n('critical') === 1 ? 'point' : 'points'} will not work as drawn. You can still make preliminary plans: these points are printed in them.` : 'The checks found nothing that will not work as drawn. That is not an approval: the plans stay preliminary.'}
      </p>
      {state.groups.map((g) => (
        <details key={g.id} data-group={g.id} open={['critical', 'specs'].includes(g.id) && g.items.length > 0}>
          <summary>
            {g.label}: <b>{g.items.length || 'none'}</b>
          </summary>
          {g.id === 'specs' && g.items.length > 0 && <p className="fine">Only you, or the people you ask, know these. Answer what you can: the design is looked at again after each answer, and every answer can be undone.</p>}
          <ul>
            {g.items.map((t, k) => (
              <li key={g.of[k]?.id ?? k}>
                {t}
                {(g.id === 'specs' || g.id === 'systems') && g.of[k]?.severity === 'missing' && <MissingAnswer x={g.of[k]!} effect={effect} questions={questions} />}
              </li>
            ))}
          </ul>
          {g.id === 'engineering' && g.items.length > 0 && (
            <p>
              A licensed professional decides these. The list has room for their answers.{' '}
              <button className="btn small" id="btn-precheck-questions" onClick={questions}>
                Save the questions
              </button>
            </p>
          )}
          {g.id === 'costs' && g.items.length > 0 && (
            <p>
              No price is on record for these, so none is added. With a quote you can enter your own.{' '}
              <button className="btn small" id="btn-precheck-prices" onClick={prices}>
                Enter prices
              </button>
            </p>
          )}
        </details>
      ))}
      {changed && !busy && looked.current === doc && (
        <p className="note warn" role="status">
          The design has changed since this look.{' '}
          <button className="btn small" id="btn-precheck-again" disabled={busy} onClick={again}>
            Look again
          </button>
        </p>
      )}
      {said && (
        <div className={`note${said.bad ? ' bad' : ''}`} role={said.bad ? 'alert' : 'status'}>
          {said.text}
        </div>
      )}
      {making && <p role="status" id="plans-step">{step || 'Starting…'}</p>}
      <div className="actions">
        <button className="btn" id="btn-precheck-cancel" disabled={busy && !making} onClick={cancel}>
          {making ? 'Stop' : 'Cancel'}
        </button>
        <button className="btn" id="btn-precheck-review" disabled={busy} onClick={review}>
          Review issues
        </button>
        <button className="btn" id="btn-precheck-correct" disabled={busy || !n('correctable')} onClick={correct}>
          Auto-Correct All
        </button>
        <button className="btn primary" id="btn-precheck-export" disabled={busy || changed} onClick={make}>
          {making ? 'Making the plans…' : busy ? 'Looking at the design…' : 'Export preliminary plans'}
        </button>
      </div>
    </section>
  );
}

function Items({ id, title, notice, items, show }: { id: string; title: string; notice: string; items: readonly CheckItem[]; show(ids: readonly string[]): void }) {
  const n = (s: CheckStatus) => items.filter((i) => i.status === s).length;
  return (
    <section id={id}>
      <h3>{title}</h3>
      <p role="status">{STATUS_ORDER.filter(n).map((s) => `${CHECK_STATUS[s]}: ${n(s)}`).join(' · ')}</p>
      <ul className="checks">
        {items.map((i, k) => (
          <li key={k} data-status={i.status}>
            <span className={`chip ${CHIP[i.status]}`}>{CHECK_STATUS[i.status]}</span> <b>{i.area}.</b> {i.text}{' '}
            {i.ids && (
              <button className="btn small" onClick={() => show(i.ids!)}>
                Show
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="fine">{notice}</p>
    </section>
  );
}

function Rules({ id, title, notice, pack, rows, reviewer, setReviewer, review, show }: { id: string; title: string; notice: string | null; pack: RulePack; rows: readonly CodeRow[]; reviewer: string; setReviewer(s: string): void; review(p: RulePack, r: CodeRow, on: boolean): void; show(ids: readonly string[]): void }) {
  const drafts = rows.filter((r) => !r.review).length;
  return (
    <section id={id}>
      <h3>{title}</h3>
      {notice && <p className="note warn">{notice}</p>}
      {pack.note && <p className="fine">{pack.note}</p>}
      {drafts > 0 && (
        <p>
          {drafts} of {rows.length} rules were copied from their source by a computer and not yet compared by a person, so they give no result. “Provisional” says how the drawing looks against the limits as copied, so that you know where to look first. To switch a rule on, open its source, compare the text and the
          numbers, and tick it.{' '}
          <label>
            Your name <input id={`${id}-reviewer`} value={reviewer} maxLength={80} onChange={(e) => setReviewer(e.target.value)} />
          </label>
        </p>
      )}
      <ul className="checks">
        {rows.map((r) => {
          const ids = [...new Set((r.measured.some((m) => m.below || m.short) ? r.measured.filter((m) => m.below || m.short) : r.measured).flatMap((m) => m.ids ?? []))];
          return (
            <li key={r.rule.id} data-rule={r.rule.id} data-result={r.result}>
              <span className={`chip ${CODE_CHIP[r.result]}`}>{CODE_RESULTS[r.result]}</span>{r.screening && <span className={`chip ${r.screening === 'short' ? 'partial' : 'open'}`} data-screening={r.screening}>{SCREENING[r.screening]}</span>} <b>{r.rule.topic}</b> ({r.rule.section}), in short: {r.rule.text}. {r.rule.exceptions}
              {r.measured.length > 0 && (
                <ul>
                  {r.measured.map((m, k) => (
                    <li key={k} className={m.below || m.short ? 'below' : undefined}>
                      {m.text}
                      {m.below ? ': does not meet it' : m.short ? ': looks short' : ''}
                    </li>
                  ))}
                </ul>
              )}
              {RULE_METHOD[r.rule.id] && (
                <details className="fine rule-method">
                  <summary>How it is looked at</summary>
                  Applies to: {RULE_METHOD[r.rule.id]!.applies}. Measured: {RULE_METHOD[r.rule.id]!.measured}. Needs: {RULE_METHOD[r.rule.id]!.inputs}.{limitsOf(r.rule) && ` Limits as copied: ${limitsOf(r.rule)}.`} Copied on {pack.transcribedAt}
                  {r.review ? `, compared on ${r.review.at}` : ', never compared by a person'}.
                </details>
              )}
              <div className="fine">
                <a href={r.rule.sourceUrl} target="_blank" rel="noopener noreferrer">
                  Source
                </a>{' '}
                ({READ_LABELS[r.rule.read].toLowerCase()}).{' '}
                <label title={reviewer.trim() ? undefined : 'Enter your name first'}>
                  <input type="checkbox" checked={!!r.review} disabled={!r.review && !reviewer.trim()} onChange={(e) => review(pack, r, e.target.checked)} /> {r.review ? `Compared by ${r.review.by}, ${r.review.at}` : 'I compared this with the source'}
                </label>{' '}
                {ids.length > 0 && (
                  <button className="btn small" onClick={() => show(ids)}>
                    Show
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
