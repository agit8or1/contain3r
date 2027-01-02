/**
 * Construction alternatives (construction estimating directive §15): designs kept beside this one
 * and compared with it on quantities, cost, living area, insulation, engineering and price
 * coverage. Comparing never changes the design; editing one happens as a trial.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HomeTraits } from '@contain3r/reports';
import { compareEstimates, type ProjectEstimate } from '@contain3r/engine';
import { formatLength, type AlternativeDesign, type Design, type DesignAlternative } from '@contain3r/model/v4';
import { alternativesFull, applyAlternative, removeAlternative, renameAlternative, saveAlternative } from '@contain3r/editor-core';
import { inBackground } from '../background';
import { loadReports } from '../reportsLoader';
import { SAMPLES, loadSample, preloadSamples } from '../samples';
import { estimateOf, useEstimate } from '../estimates';
import { ChangeDetails, pct, sf, signed, unpricedAll, usd } from './CostParts';
import { useEditor, useStore, useUi } from './hooks';

const SURFACE = { 'exterior-wall': 'walls', roof: 'roof', floor: 'floor' } as Record<string, string>;
const PRICES = ['rates', 'contractors', 'materials'] as const;
/** the alternative with this design's rates, contractors and approved products */
function withPricesOf(a: AlternativeDesign, d: Design): AlternativeDesign {
  const c = { ...a };
  for (const k of PRICES) {
    if (d[k] === undefined) delete c[k];
    else (c as Record<string, unknown>)[k] = d[k];
  }
  return c;
}
const amount = (e: ProjectEstimate, cents: number) => (unpricedAll(e) ? '–' : usd(cents));
const samePrices = (a: AlternativeDesign, d: Design) => PRICES.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(d[k] ?? null));

const MM2_PER_SF = 92903.04;
const known = new WeakMap<object, HomeTraits>();
/** what each layout gives up for another, worked out after the table is on screen */
function useTraits(designs: readonly (Design | AlternativeDesign)[]) {
  const [, again] = useState(0);
  useEffect(() => {
    let on = true;
    void (async () => {
      const r = await loadReports().catch(() => null);
      for (const d of designs) {
        if (!r || !on) return;
        if (known.has(d)) continue;
        known.set(d, r.homeTraits(d as Design));
        again((n) => n + 1);
        await new Promise((ok) => setTimeout(ok));
      }
    })();
    return () => void (on = false);
  }, [designs]);
  return (d: object) => known.get(d);
}

export function AlternativesSection() {
  const ed = useEditor();
  const s = useStore();
  const { ui } = useUi();
  const { est, prices } = useEstimate();
  const [shared, setShared] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  // while something is tried, alternatives are compared with the design as it was
  const base = s.trialBase ?? s.doc;
  const baseEst = s.trialBase ? estimateOf(s.trialBase, prices) : est;
  const alts = useMemo(() => Object.values(s.doc.alternatives ?? {}).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)), [s.doc.alternatives]);
  const rows = useMemo(
    () => alts.map((a) => ({ a, own: samePrices(a.design, base), e: estimateOf(shared ? withPricesOf(a.design, base) : a.design, prices) })).map((x) => ({ ...x, c: compareEstimates(baseEst, x.e) })),
    [alts, shared, base, baseEst, prices],
  );
  const layouts = useMemo(() => (alts.length ? [base, ...alts.map((a) => a.design)] : []), [alts, base]);
  const traits = useTraits(layouts);
  const [failed, setFailed] = useState('');
  const ready = async (id: string) => {
    try {
      const d = await loadSample(id);
      // at the owner's own prices: the difference is then the layout's
      if (d) ed.run(saveAlternative(d.name, withPricesOf(d, base)));
      setFailed('');
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    }
  };
  const [steel, setSteel] = useState<{ busy: boolean; text: string } | null>(null);
  const stop = useRef(false);
  /** a version with more of the walls left, kept beside the design; nothing of the design changes */
  const keepSteel = async () => {
    stop.current = false;
    setSteel({ busy: true, text: 'Looking for walls that can stay…' });
    try {
      const doc = ed.store.doc;
      const a = await inBackground('keepSteel', doc, [], (t) => setSteel({ busy: true, text: `Trying ${t}…` }), () => stop.current);
      if (stop.current) return setSteel({ busy: false, text: 'Stopped. Nothing was changed.' });
      if (ed.store.doc !== doc) return setSteel({ busy: false, text: 'The design changed meanwhile. Try it again.' });
      if (!a) return setSteel({ busy: false, text: 'No removed wall can stay without giving up something that works now.' });
      const r = ed.run(saveAlternative(`${doc.name}: more steel kept`.slice(0, 80), a.next));
      setSteel({ busy: false, text: r.ok ? `Kept as an alternative. ${a.changes.join('. ')}. More steel left does not mean that it is strong enough: an engineer designs every opening.` : (r.error ?? 'It could not be kept.') });
    } catch (e) {
      setSteel({ busy: false, text: e instanceof Error ? e.message : String(e) });
    }
  };
  const layout = (label: string, f: (t: HomeTraits) => string, role: string) => (
    <tr data-role={role}>
      <th scope="row">{label}</th>
      {layouts.map((d, i) => {
        const t = traits(d);
        return (
          <td className="n" key={i}>
            {t ? f(t) : '…'}
          </td>
        );
      })}
    </tr>
  );
  const full = alternativesFull(s.doc);
  const tryIt = () => ed.store.startTrial();
  const copy = () => {
    const name = window.prompt('Name of the alternative', `Alternative ${alts.length + 1}`);
    if (name) ed.run(saveAlternative(name, ed.store.doc));
  };
  const edit = (a: DesignAlternative) => {
    if (ed.store.startTrial()) ed.run(applyAlternative(a.id));
  };
  const metric = (label: string, f: (e: ProjectEstimate) => string, role?: string) => (
    <tr data-role={role}>
      <th scope="row">{label}</th>
      <td className="n">{f(baseEst)}</td>
      {rows.map((r) => (
        <td className="n" key={r.a.id}>
          {f(r.e)}
        </td>
      ))}
    </tr>
  );
  const open = rows.find((r) => r.a.id === detail);
  return (
    <div className="section" id="alternatives">
      <h2>Try changes and compare alternatives</h2>
      <p className="fine">
        Try changes with their cost on screen before they become part of the design, or keep them as an alternative to compare. Your design stays as it is until you apply something. Before containers are moved or the construction is changed, a copy is kept here by itself, at most
        one an hour of each; when the list is full, those copies give way to yours.
      </p>
      <div className="row">
        <button className="btn small primary" id="btn-trial-start" disabled={s.trialBase !== null} onClick={tryIt}>
          Try changes
        </button>
        <button className="btn small" id="btn-alternative-copy" disabled={full} onClick={copy}>
          Keep this design as an alternative…
        </button>
      </div>
      <div className="row">
        <button className="btn small" id="btn-alternative-steel" disabled={!!steel?.busy || s.trialBase !== null || full} onClick={() => void keepSteel()}>
          Suggest a version that keeps more steel
        </button>
        {steel?.busy && (
          <button className="btn small" onClick={() => (stop.current = true)}>
            Stop
          </button>
        )}
      </div>
      {steel && (
        <p className="note" role="status" id="alternative-steel">
          {steel.text}
        </p>
      )}
      <label>
        Compare with a ready-made home{' '}
        <select id="alternative-ready" style={{ maxWidth: '100%' }} value="" disabled={full} onFocus={preloadSamples} onChange={(e) => void ready(e.target.value)}>
          <option value="">Choose…</option>
          {SAMPLES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <p className="fine">It is kept beside your design, which stays as it is. Ready-made homes come with outlets and heating laid out; a design without them looks cheaper than it will be.</p>
      {failed && <p className="note warn">{failed}</p>}
      <label className="check" style={{ display: 'block' }}>
        <input type="checkbox" id="trial-auto" checked={ui.settings.tryEdits} onChange={(e) => ed.setSettings({ tryEdits: e.target.checked })} /> Always preview the cost before a design change is applied
      </label>
      <label className="check" style={{ display: 'block' }}>
        <input type="checkbox" id="cost-bar-on" checked={ui.settings.costBar} onChange={(e) => ed.setSettings({ costBar: e.target.checked })} /> Keep the estimate on screen while I design
      </label>
      {!alts.length && <p className="fine">No alternatives yet.</p>}
      {alts.length > 0 && (
        <>
          <label className="check" style={{ display: 'block' }}>
            <input type="checkbox" id="alternatives-shared" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Price every alternative with this design’s rates, contractors and approved products
          </label>
          <div className="cost-scroll">
            <table className="tbl" id="alternatives-table">
              <thead>
                <tr>
                  <th />
                  <th>This design</th>
                  {rows.map((r) => (
                    <th key={r.a.id} data-alternative={r.a.id}>
                      {r.a.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {metric('Total installed cost', (e) => (unpricedAll(e) ? 'no prices yet' : usd(e.totals.totalCents)), 'total')}
                <tr data-role="delta">
                  <th scope="row">Difference</th>
                  <td />
                  {rows.map((r) => (
                    <td className="n" key={r.a.id}>
                      {unpricedAll(r.e) || unpricedAll(baseEst) ? (
                        'cannot be compared'
                      ) : (
                        <>
                          <b>{signed(r.c.deltaCents)}</b>
                          {pct(r.c.percent)}
                          {!r.c.complete && <div className="fine warn">incomplete comparison</div>}
                        </>
                      )}
                    </td>
                  ))}
                </tr>
                {metric('Materials', (e) => amount(e, e.totals.materialCents))}
                {metric('Labor', (e) => amount(e, e.totals.labourCents))}
                {metric('Equipment', (e) => amount(e, e.totals.equipmentCents))}
                {metric('Contractors, fees, tax', (e) => amount(e, e.totals.contractCents + e.totals.otherCents))}
                {layout('Estimate of the build plans, at published averages or your rates', (t) => `${usd(t.cost.cents)} (${usd(t.cost.lowCents)} to ${usd(t.cost.highCents)})`, 'averages')}
                {metric('Living area', (e) => sf(e.livingSf), 'area')}
                {layout('Bedrooms, bathrooms', (t) => `${t.counts.bedrooms}, ${t.counts.bathrooms}${t.noToilet.length ? ` (${t.noToilet.length} without a toilet)` : ''}`, 'rooms')}
                {layout('Toilets are in', (t) => t.bathroomsIn.join('; ') || 'no toilet in any container', 'baths-in')}
                {layout('Finished floor', (t) => sf(t.floorMm2 / MM2_PER_SF), 'floor')}
                {layout('Narrowest hall', (t) => (t.hallMm === null ? 'no hall' : formatLength(t.hallMm, base.units)), 'hall')}
                {layout('Steel wall cut away', (t) => `${sf(t.steel.removedMm2 / MM2_PER_SF)} (${Math.round(t.steel.share * 100)}%)`, 'steel')}
                {layout('Containers cut', (t) => `${t.steel.affected} of ${t.steel.containers}`, 'steel-containers')}
                {layout('Openings of 5 ft or more', (t) => String(t.steel.major), 'steel-major')}
                {layout('Longest opening in one line', (t) => formatLength(t.steel.longestMm, base.units), 'steel-longest')}
                {layout('Open on both long sides', (t) => String(t.steel.opposite.length), 'steel-opposite')}
                {layout('Cut and carrying another container', (t) => String(t.steel.carrying.length), 'steel-carrying')}
                {layout('Reached only outdoors', (t) => t.outdoors.join(', ') || 'nothing', 'outdoors')}
                {metric('Nominal R-value', (e) => (e.insulation.length ? e.insulation.map((i) => `${SURFACE[i.surface] ?? i.surface} ${i.nominalR === null ? 'not one value' : `R-${i.nominalR}`}`).join(', ') : 'no insulation design'))}
                {metric('Engineering outstanding', (e) => String(e.engineering.items.length + e.engineering.flags.length), 'engineering')}
                {metric('Priced', (e) => `${e.priced} of ${e.toPrice}`, 'priced')}
              </tbody>
            </table>
          </div>
          <button className="btn small" id="btn-versions" onClick={() => ed.setUi({ modal: 'versions' })}>
            Compare two versions on the plan…
          </button>
          <ul className="fine" id="alternatives-list">
            {rows.map(({ a, own }) => (
              <li key={a.id} data-alternative={a.id}>
                <b>{a.name}</b> <span>{a.createdAt.slice(0, 10)}</span>
                {!own && !shared && ' · has its own rates, contractors or products'}
                <div className="row">
                  <button className="linklike" data-role="details" aria-expanded={detail === a.id} onClick={() => setDetail(detail === a.id ? null : a.id)}>
                    what differs
                  </button>
                  <button className="linklike" data-role="edit" disabled={s.trialBase !== null} title="Opens it as a trial: apply it, change it, or cancel" onClick={() => edit(a)}>
                    open
                  </button>
                  <button
                    className="linklike"
                    data-role="rename"
                    onClick={() => {
                      const n = window.prompt('Name of the alternative', a.name);
                      if (n) ed.run(renameAlternative(a.id, n));
                    }}
                  >
                    rename
                  </button>
                  <button className="linklike" data-role="duplicate" disabled={full} onClick={() => ed.run(saveAlternative(`${a.name.slice(0, 70)}, copy`, a.design))}>
                    duplicate
                  </button>
                  <button className="linklike" data-role="remove" onClick={() => ed.run(removeAlternative(a.id))}>
                    remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {open && (
            <div className="note" id="alternative-details">
              <b>{open.a.name}</b> against this design
              <ChangeDetails c={open.c} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
