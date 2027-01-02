/**
 * Insulation design (construction estimating directive §8, §9; milestone 5): layered systems per
 * surface class, presets A and B, nominal R-value (never the effective value), warnings, the
 * finished interior and a preset A vs B comparison. The compiled build-up is each container's
 * interior in the takeoff (packages/engine/src/insulation.ts). Every edit is one undo step.
 */
import { useMemo, useState } from 'react';
import {
  BOARD_LABELS,
  BOARD_MATERIALS,
  BATT_MATERIALS,
  CAVITY_FRAMING,
  CAVITY_LABELS,
  CLIMATES,
  CLIMATE_LABELS,
  HELD_KINDS,
  HOLD_LABELS,
  INSULATING_KINDS,
  LAYER_HOLDS,
  LAYER_KINDS,
  LAYER_LABELS,
  OVERHEAD,
  OVERHEAD_IDS,
  PRESET_LABELS,
  SURFACE_CLASSES,
  SUPPORT_ITEMS,
  SUPPORT_LABELS,
  SURFACE_LABELS,
  VAPOR_CLASSES,
  formatArea,
  formatLength,
  presetDesign,
  type Design,
  type InsulationLayer,
  type InsulationSystem,
  type LayerKind,
  type PresetId,
  corrugationFillMm,
} from '@contain3r/model/v4';
import {
  addInsulationSystem,
  chooseInsulationDesign,
  clearInsulation,
  freeInsulationOfShell,
  removeInsulationSystem,
  setContainerConditioned,
  setInsulationOptions,
  setInsulationSurface,
  setInsulationSystem,
  setShellException,
  setOverhead,
  startInsulation,
} from '@contain3r/editor-core';
import { PolicyPart } from './AttachmentPolicy';
import { CAUSES, CAUSE_WORDS, attachmentText, boundaryText, envelopeCauses, thermalBoundary, insulationSurvey, insulationWarnings, layerR, shellOthers, shellPreview, shellSurvey, systemPerformance, wallOptions, type ShellState } from '@contain3r/engine';
import { useEditor, useStore } from './hooks';
import { BackingPart } from './Backing';
import { ServicesPart } from './Services';
import { SoundPart } from './Sound';

const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
const inch = (mm: number) => Math.round((mm / 25.4) * 100) / 100;
/** layer kinds with a thickness that matters */
const THICK: ReadonlySet<LayerKind> = new Set(['ventilated-cavity', 'rigid-board', 'spray-foam-closed', 'spray-foam-open', 'batt', 'service-cavity', 'vapor-retarder', 'thermal-barrier', 'drywall', 'custom']);

/** How far ducts and beams hang down: entered by hand, for the height left under them. */
function OverheadPart() {
  const ed = useEditor();
  const { doc } = useStore();
  const metric = doc.units === 'metric';
  const [err, setErr] = useState('');
  return (
    <div className="section" id="overhead">
      <h2>Ducts and beams overhead</h2>
      <p className="fine">From the drawings of their designers; this program sizes neither. Once entered, Check design works out the height left in every room they cross.</p>
      {OVERHEAD_IDS.map((id) => {
        const mm = doc.overhead?.[id];
        const shown = mm === undefined ? '' : String(metric ? Math.round(mm) : inch(mm));
        return (
          <div className="field" key={id}>
            <label htmlFor={`overhead-${id}`}>{`${OVERHEAD[id].label} (${metric ? 'mm' : 'in'})`}</label>
            <input
              id={`overhead-${id}`}
              key={shown}
              defaultValue={shown}
              placeholder="Not entered"
              onKeyDown={(e) => e.stopPropagation()}
              onBlur={(e) => {
                const v = num(e.target.value);
                if (e.target.value.trim() === shown) return;
                const r = v !== undefined && !Number.isFinite(v) ? { ok: false, error: 'enter a number' } : ed.run(setOverhead(id, v === undefined ? null : metric ? v : v * 25.4));
                setErr(r.ok ? '' : `Not changed: ${r.error}.`);
              }}
            />
          </div>
        );
      })}
      {err && <div className="note bad" role="alert">{err}</div>}
    </div>
  );
}

export const InsulationSection = () => (
  <>
    <InsulationPart />
    <OverheadPart />
  </>
);

function InsulationPart() {
  const ed = useEditor();
  const s = useStore();
  const doc = s.doc;
  const ins = doc.insulation;
  const profile = doc.weatherproofing?.wallProfile;
  const fillIn = profile ? Math.round((corrugationFillMm(profile) / 25.4) * 100) / 100 : 0;
  const [err, setErr] = useState<string | null>(null);
  const [newPreset, setNewPreset] = useState<PresetId>('B');
  const run = (m: Parameters<typeof ed.run>[0]) => {
    const r = ed.run(m);
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const survey = useMemo(() => insulationSurvey(doc), [doc]);
  const warnings = useMemo(() => (ins ? insulationWarnings(ins, survey.present, survey.containers.map((c) => c.id)) : []), [ins, survey]);
  const u = doc.units;

  if (!ins)
    return (
      <div className="section" id="insulation">
        <h2>Insulation design</h2>
        <p className="fine">
          Layered build-ups for exterior walls, courtyard walls, shared walls, the roof and exposed floors. The chosen build-up becomes
          each container&apos;s interior in the takeoff, and the finished room sizes follow its thickness. Shared walls between two
          conditioned containers are only finished, never insulated twice.
        </p>
        <div className="row">
          <button className="btn small" id="btn-insulation-a" onClick={() => run(startInsulation('A'))} title={PRESET_LABELS.A}>
            Start from preset A (exterior insulation)
          </button>{' '}
          <button className="btn small" id="btn-insulation-b" onClick={() => run(startInsulation('B'))} title={PRESET_LABELS.B}>
            Start from preset B (interior spray foam)
          </button>
        </div>
        {err && (
          <div className="note bad" role="alert">
            {err}
          </div>
        )}
      </div>
    );

  const systems = Object.values(ins.systems);
  return (
    <div className="section" id="insulation">
      <h2>Insulation design</h2>
      <p className="fine">
        R-values are the manufacturer-rated values you enter from the product data. The nominal R-value is their sum; the effective
        whole-assembly value is <i>not calculated</i> (steel ribs, frames and fasteners bridge the insulation: it needs a thermal
        analysis). No energy target is checked here.
      </p>
      <div className="row">
        <label>
          Climate{' '}
          <select id="insulation-climate" value={ins.climate ?? ''} onChange={(e) => run(setInsulationOptions({ climate: (e.target.value || null) as never }))}>
            <option value="">(not chosen)</option>
            {CLIMATES.map((c) => (
              <option key={c} value={c}>
                {CLIMATE_LABELS[c]}
              </option>
            ))}
          </select>
        </label>{' '}
        <label title="Average extra depth closed-cell foam fills in the corrugation, from the container profile drawing">
          Corrugation fill, in{' '}
          <input
            id="insulation-fill"
            type="number"
            min={0}
            max={6}
            step={0.05}
            style={{ width: 70 }}
            defaultValue={ins.corrugationFillIn ?? ''}
            key={`fill${ins.corrugationFillIn}`}
            onBlur={(e) => run(setInsulationOptions({ corrugationFillIn: num(e.target.value) ?? null }))}
          />
        </label>{' '}
        {ins.corrugationFillIn === undefined && profile && (
          <button className="btn small" id="btn-insulation-fill" title="From the wall corrugation entered under Weatherproofing, for foam sprayed level with the innermost face of the steel" onClick={() => run(setInsulationOptions({ corrugationFillIn: fillIn }))}>
            Use {fillIn} in, from your wall profile
          </button>
        )}{' '}
        <label title="From the data sheet of the outlet and switch boxes, with the room the cable needs behind them. Without it the check cannot say whether they fit in the walls.">
          Box depth, in{' '}
          <input
            id="insulation-box-depth"
            type="number"
            min={0.5}
            max={11}
            step={0.125}
            style={{ width: 70 }}
            defaultValue={ins.boxDepthMm ? Math.round((ins.boxDepthMm / 25.4) * 1000) / 1000 : ''}
            key={`box${ins.boxDepthMm}`}
            onBlur={(e) => run(setInsulationOptions({ boxDepthMm: num(e.target.value) ? num(e.target.value)! * 25.4 : null }))}
          />
        </label>{' '}
        <label title="Stamped in the box, or in its data sheet">
          Room inside a box, cu in{' '}
          <input id="insulation-box-volume" type="number" min={1} max={500} step={0.5} style={{ width: 70 }} defaultValue={ins.boxCuIn ?? ''} key={`vol${ins.boxCuIn}`} onBlur={(e) => run(setInsulationOptions({ boxCuIn: num(e.target.value) || null }))} />
        </label>{' '}
        <label title="From the data sheet of the cable, as a radius">
          Tightest bend of the cable, in{' '}
          <input id="insulation-bend" type="number" min={0.1} max={39} step={0.125} style={{ width: 70 }} defaultValue={ins.cableBendMm ? Math.round((ins.cableBendMm / 25.4) * 1000) / 1000 : ''} key={`bend${ins.cableBendMm}`} onBlur={(e) => run(setInsulationOptions({ cableBendMm: num(e.target.value) ? num(e.target.value)! * 25.4 : null }))} />
        </label>{' '}
        <button className="btn small" id="btn-insulation-remove" onClick={() => run(clearInsulation())} title="Containers go back to the interior assembly of the takeoff settings">
          Remove insulation design
        </button>
      </div>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}

      <h3>Surfaces</h3>
      <div id="insulation-surfaces">
        {SURFACE_CLASSES.map((cls) => {
          const id = ins.surfaces[cls] ?? '';
          const sys = id ? ins.systems[id] : undefined;
          const perf = sys ? systemPerformance(sys, cls) : null;
          return (
            <div key={cls} data-surface={cls} className={`ins-item${survey.present.has(cls) ? '' : ' muted'}`}>
              <div className="ins-head">
                <span>{SURFACE_LABELS[cls]}</span>
                <span className="n" data-role="area">
                  {formatArea(survey.areaIn[cls], u)}
                </span>
                <span className="n" data-role="nominal-r">
                  {perf ? (!perf.layers.length ? '—' : perf.nominalR === null ? 'R ?' : `R ${perf.nominalR}`) : ''}
                </span>
              </div>
              <select aria-label={`System for ${SURFACE_LABELS[cls]}`} value={id} onChange={(e) => run(setInsulationSurface(cls, e.target.value || null))}>
                <option value="">Not insulated or finished</option>
                {systems.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
      <p className="fine">Area: inside face, net of openings and wall removals. R ?: a layer&apos;s rated R-value is not entered.</p>

      <h3>Systems (layers outside → in)</h3>
      {systems.map((sys) => (
        <SystemEditor key={sys.id} sys={sys} onSave={(n) => run(setInsulationSystem(n))} onRemove={() => run(removeInsulationSystem(sys.id))} />
      ))}
      <div className="row">
        <select id="insulation-new-preset" value={newPreset} onChange={(e) => setNewPreset(e.target.value as PresetId)}>
          {(Object.keys(PRESET_LABELS) as PresetId[]).map((p) => (
            <option key={p} value={p}>
              {PRESET_LABELS[p]}
            </option>
          ))}
        </select>{' '}
        <button className="btn small" id="btn-insulation-add-system" onClick={() => run(addInsulationSystem(newPreset).mutation)}>
          Add system
        </button>
      </div>

      <h3>Warnings</h3>
      <ul className="fine" id="insulation-warnings">
        {warnings.map((w, i) => (
          <li key={i} data-code={w.code} className={w.severity === 'warning' ? 'warn' : ''}>
            {w.text}
          </li>
        ))}
      </ul>

      <FinishedInterior doc={doc} survey={survey} onConditioned={(id, c) => run(setContainerConditioned(id, c))} />
      <PolicyPart doc={doc} run={run} />
      <ShellPart doc={doc} run={run} />
      <WaysPart doc={doc} run={run} />
      <ServicesPart doc={doc} run={run} />
      <BackingPart doc={doc} run={run} />
      <SoundPart doc={doc} run={run} />
      <Comparison doc={doc} />
    </div>
  );
}

function SystemEditor({ sys, onSave, onRemove }: { sys: InsulationSystem; onSave: (s: InsulationSystem) => void; onRemove: () => void }) {
  const [add, setAdd] = useState<LayerKind>('rigid-board');
  const save = (layers: InsulationLayer[]) => onSave({ ...sys, layers });
  const change = (i: number, more: Partial<InsulationLayer>) =>
    save(
      sys.layers.map((l, k) => {
        if (k !== i) return l;
        const n = { ...l, ...more } as InsulationLayer;
        for (const key of Object.keys(more) as (keyof InsulationLayer)[]) if (more[key] === undefined) delete n[key];
        return n;
      }),
    );
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= sys.layers.length) return;
    const next = [...sys.layers];
    [next[i], next[j]] = [next[j]!, next[i]!];
    save(next);
  };
  const perf = systemPerformance(sys, 'exterior-wall');
  const nextId = () => {
    let n = sys.layers.length + 1;
    while (sys.layers.some((l) => l.id === `l${n}`)) n++;
    return `l${n}`;
  };
  return (
    <details className="insulation-system" data-system={sys.id}>
      <summary>
        {sys.name} · {perf.nominalR === null ? 'nominal R not known' : `nominal R ${perf.nominalR}`}
      </summary>
      <div className="row">
        <label>
          Name{' '}
          <input defaultValue={sys.name} key={sys.name} maxLength={120} onBlur={(e) => e.target.value.trim() && e.target.value !== sys.name && onSave({ ...sys, name: e.target.value.trim() })} />
        </label>{' '}
        <button className="btn small" data-role="remove-system" onClick={onRemove}>
          Remove system
        </button>
      </div>
      <div className="ins-layers">
        {sys.layers.map((l, i) => {
          const r = layerR(l);
          return (
            <div key={l.id} data-layer={l.kind} className={`ins-item${l.enabled ? '' : ' muted'}`}>
              <div className="ins-head">
                <label>
                  <input type="checkbox" aria-label={`Use ${LAYER_LABELS[l.kind]}`} checked={l.enabled} disabled={l.kind === 'container-steel'} onChange={(e) => change(i, { enabled: e.target.checked })} /> {l.label ?? LAYER_LABELS[l.kind]}
                </label>
                <span className="n">
                  <button className="btn small" aria-label="Move out" onClick={() => move(i, -1)} disabled={i === 0}>
                    ↑
                  </button>
                  <button className="btn small" aria-label="Move in" onClick={() => move(i, 1)} disabled={i === sys.layers.length - 1}>
                    ↓
                  </button>
                  {l.kind !== 'container-steel' && (
                    <button className="btn small" aria-label="Remove layer" onClick={() => save(sys.layers.filter((_, k) => k !== i))}>
                      ×
                    </button>
                  )}
                </span>
              </div>
              <div className="row">
                {l.kind === 'rigid-board' && (
                  <select aria-label="Board" value={l.board ?? ''} onChange={(e) => change(i, { board: (e.target.value || undefined) as never })}>
                    <option value="">(material)</option>
                    {BOARD_MATERIALS.map((b) => (
                      <option key={b} value={b}>
                        {BOARD_LABELS[b]}
                      </option>
                    ))}
                  </select>
                )}
                {l.kind === 'batt' && (
                  <select aria-label="Batt" value={l.batt ?? ''} onChange={(e) => change(i, { batt: (e.target.value || undefined) as never })}>
                    <option value="">(material)</option>
                    {BATT_MATERIALS.map((b) => (
                      <option key={b} value={b}>
                        {b === 'fiberglass' ? 'Fiberglass' : 'Mineral wool'}
                      </option>
                    ))}
                  </select>
                )}
                {l.kind === 'service-cavity' && (
                  <>
                    <select aria-label="Framing" value={l.framing ?? 'wood-furring'} onChange={(e) => change(i, { framing: e.target.value as never })}>
                      {CAVITY_FRAMING.map((f) => (
                        <option key={f} value={f}>
                          {CAVITY_LABELS[f]}
                        </option>
                      ))}
                    </select>
                    <label title="Spacing, inches on centre">
                      @ <input type="number" aria-label="Spacing, in" min={1} max={96} style={{ width: 48 }} defaultValue={l.spacingIn ?? ''} key={`s${l.spacingIn}`} onBlur={(e) => change(i, { spacingIn: num(e.target.value) })} /> in
                    </label>
                    {(l.framing === 'steel-furring' || l.framing === 'steel-stud') && (
                      <label>
                        <input type="checkbox" checked={!!l.thermalBreak} onChange={(e) => change(i, { thermalBreak: e.target.checked || undefined })} /> thermal break
                      </label>
                    )}
                  </>
                )}
                {(l.kind === 'vapor-retarder' || l.kind === 'custom') && (
                  <select aria-label="Vapor class" value={l.vaporClass ?? ''} onChange={(e) => change(i, { vaporClass: (e.target.value || undefined) as never })}>
                    <option value="">(vapor class)</option>
                    {VAPOR_CLASSES.map((v) => (
                      <option key={v} value={v}>
                        class {v}
                      </option>
                    ))}
                  </select>
                )}
                {HELD_KINDS.has(l.kind) && !(l.kind === 'service-cavity' && l.framing === 'none') && (
                  <select aria-label="Held by" value={l.held ?? ''} onChange={(e) => change(i, { held: (e.target.value || undefined) as never })}>
                    <option value="">{l.kind === 'service-cavity' && (l.framing ?? 'wood-furring').endsWith('furring') ? '(as before: screwed to the steel)' : '(how it is held)'}</option>
                    {LAYER_HOLDS.map((h) => (
                      <option key={h} value={h}>
                        {HOLD_LABELS[h]}
                      </option>
                    ))}
                  </select>
                )}
                {(l.kind === 'drywall' || l.kind === 'thermal-barrier') && (
                  <label title="Length of the screws through this board. Their tips must end before the ribs of the container.">
                    Screws, mm{' '}
                    <input type="number" aria-label="Screw length, mm" min={1} max={300} style={{ width: 56 }} defaultValue={l.screwMm ?? ''} key={`w${l.screwMm}`} onBlur={(e) => change(i, { screwMm: num(e.target.value) })} />
                  </label>
                )}
                {l.held && l.held !== 'shell-fastened' && (
                  <details>
                    <summary>Where its support is documented</summary>
                    {SUPPORT_ITEMS.filter((x) => (x === 'bond') === (l.held === 'shell-bonded') || x === 'movement').map((x) => (
                      <label key={x} style={{ display: 'block' }}>
                        {SUPPORT_LABELS[x]}{' '}
                        <input
                          type="text"
                          maxLength={300}
                          placeholder="Drawing, table or calculation"
                          defaultValue={l.support?.[x] ?? ''}
                          key={`${x}${l.support?.[x]}`}
                          onKeyDown={(e) => e.stopPropagation()}
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v === (l.support?.[x] ?? '')) return;
                            const support = { ...l.support, [x]: v || undefined };
                            if (!v) delete support[x];
                            change(i, { support: Object.keys(support).length ? support : undefined });
                          }}
                        />
                      </label>
                    ))}
                  </details>
                )}
                {l.kind === 'container-steel' && (
                  <label>
                    <input type="checkbox" checked={!!l.prepared} onChange={(e) => change(i, { prepared: e.target.checked || undefined })} /> cleaned and primed
                  </label>
                )}
                {THICK.has(l.kind) && (
                  <label title={l.thicknessMm ? `${inch(l.thicknessMm)} in` : 'thickness'}>
                    <input type="number" aria-label="Thickness, mm" min={0} max={600} style={{ width: 56 }} defaultValue={l.thicknessMm ?? ''} key={`t${l.thicknessMm}`} onBlur={(e) => change(i, { thicknessMm: num(e.target.value) })} /> mm
                    {l.thicknessMm ? <span className="fine"> ({inch(l.thicknessMm)} in)</span> : null}
                  </label>
                )}
                {INSULATING_KINDS.has(l.kind) && (
                  <label title="Manufacturer-rated R per inch, from the product data">
                    R/in{' '}
                    <input type="number" aria-label="Rated R per inch" min={0} max={20} step={0.1} style={{ width: 50 }} defaultValue={l.rPerInch ?? ''} key={`r${l.rPerInch}`} onBlur={(e) => change(i, { rPerInch: num(e.target.value) || undefined })} />
                    {r !== null && <span className="fine"> = R {r}</span>}
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="row">
        <select aria-label="Layer to add" value={add} onChange={(e) => setAdd(e.target.value as LayerKind)}>
          {LAYER_KINDS.filter((k) => k !== 'container-steel' && k !== 'custom').map((k) => (
            <option key={k} value={k}>
              {LAYER_LABELS[k]}
            </option>
          ))}
        </select>{' '}
        <button className="btn small" data-role="add-layer" onClick={() => save([...sys.layers, { id: nextId(), kind: add, enabled: true }])}>
          Add layer (innermost)
        </button>
      </div>
      <p className="fine">{perf.bridging}</p>
    </details>
  );
}

function FinishedInterior({ doc, survey, onConditioned }: { doc: Design; survey: ReturnType<typeof insulationSurvey>; onConditioned: (id: string, c: boolean) => void }) {
  const u = doc.units;
  const lost = survey.originalMm2 - survey.finishedMm2;
  return (
    <>
      <h3>Finished interior</h3>
      <p className="fine" id="insulation-usable">
        Usable floor {formatArea(survey.finishedMm2, u)} of {formatArea(survey.originalMm2, u)} inside the steel: {formatArea(lost, u)} (
        {survey.originalMm2 ? Math.round((lost / survey.originalMm2) * 1000) / 10 : 0} %) lost to the build-up. Typical published
        interior sizes, unverified.
      </p>
      <table className="qty" id="insulation-finished">
        <thead>
          <tr>
            <th>Container</th>
            <th>Conditioned</th>
            <th>Width</th>
            <th>Length</th>
            <th>Ceiling height</th>
          </tr>
        </thead>
        <tbody>
          {survey.containers.map((c) => (
            <tr key={c.id} data-container={c.id}>
              <td>{c.label}</td>
              <td>
                <input type="checkbox" aria-label={`${c.label} conditioned`} checked={c.conditioned} onChange={(e) => onConditioned(c.id, e.target.checked)} />
              </td>
              <td className="n">{c.conditioned ? `${formatLength(c.finished.finished.W, u)} (of ${formatLength(c.finished.original.W, u)})` : '—'}</td>
              <td className="n">{c.conditioned ? formatLength(c.finished.finished.L, u) : '—'}</td>
              <td className="n">{c.conditioned ? formatLength(c.finished.finished.H, u) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const SHELL_WORDS: Readonly<Record<ShellState, string>> = { failed: 'Failed', unverified: 'Not verified', verified: 'Documented', 'not-applicable': 'Not applicable' };

/** What is fastened to the container steel, and the same home with nothing fastened to it: looked at first, then one undo step. */
const EXCEPTION_FIELDS = [['location', 'Where exactly'], ['reason', 'Why it has to go into the steel'], ['sealing', 'How the holes are sealed'], ['corrosion', 'Protection against corrosion'], ['reviewedBy', 'Reviewed by, and when']] as const;
/** One layer that may go into the steel after all. The check goes on failing until every field is filled in. */
function ExceptionPart({ doc, systemId, layerId, run }: { doc: Design; systemId: string; layerId: string; run: (m: ReturnType<typeof setShellException>) => void }) {
  const kept = Object.values(doc.insulation?.shellExceptions ?? {}).find((e) => e.systemId === systemId && e.layerId === layerId);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const value = (k: (typeof EXCEPTION_FIELDS)[number][0]) => draft[k] ?? kept?.[k] ?? '';
  return (
    <details className="fine" data-exception={layerId}>
      <summary>{kept ? 'Exception entered' : 'Ask for an exception'}</summary>
      {EXCEPTION_FIELDS.map(([k, label]) => (
        <label key={k} style={{ display: 'block' }}>
          {label} <input data-field={k} maxLength={200} value={value(k)} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
        </label>
      ))}
      <button
        className="btn small"
        data-act="save"
        disabled={!value('location').trim() || !value('reason').trim()}
        onClick={() => {
          const e: Parameters<typeof setShellException>[2] = { location: value('location').trim(), reason: value('reason').trim() };
          for (const k of ['sealing', 'corrosion', 'reviewedBy'] as const) if (value(k).trim()) e[k] = value(k).trim();
          run(setShellException(systemId, layerId, e));
          setDraft({});
        }}
      >
        Keep
      </button>{' '}
      {kept && (
        <button className="btn small" data-act="remove" onClick={() => run(setShellException(systemId, layerId, null))}>
          Remove
        </button>
      )}
      <p>The check counts it as failed until every field is filled in. A name entered here is your note; the program approves nothing.</p>
    </details>
  );
}

function ShellPart({ doc, run }: { doc: Design; run: (m: ReturnType<typeof freeInsulationOfShell>) => void }) {
  const [open, setOpen] = useState(false);
  const now = useMemo(() => shellSurvey(doc), [doc]);
  const next = useMemo(() => shellPreview(doc), [doc]);
  const others = useMemo(() => shellOthers(doc), [doc]);
  const causes = useMemo(() => envelopeCauses(doc), [doc]);
  const warm = useMemo(() => thermalBoundary(doc), [doc]);
  if (!now) return null;
  const list = now.attachments.filter((a) => a.state === 'failed' || a.state === 'unverified' || a.exceptionId);
  return (
    <div id="shell-attachments" data-state={now.state}>
      {warm && (
        <div id="thermal-boundary" data-closed={warm.closed}>
          <h3>Insulation all round</h3>
          <p>{boundaryText(warm)}</p>
          <table className="qty">
            <thead><tr><th>Outside surface</th><th>Insulated</th><th>Nominal</th></tr></thead>
            <tbody>{warm.parts.map((p) => <tr key={p.surface}><th scope="row">{SURFACE_LABELS[p.surface]}</th><td>{p.state === 'closed' ? 'all of it' : p.state === 'part' ? `${Math.round((100 * p.insulatedMm2) / p.areaMm2)}%` : 'not at all'}</td><td>{p.r}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <h3>Fastened to the container</h3>
      <p>
        {now.counts.failed} failed, {now.counts.unverified} not verified, {now.counts.verified} documented.
      </p>
      {list.length > 0 && (
        <ul>
          {list.map((a) => (
            <li key={`${a.systemId}|${a.layerId}|${a.surfaces.join()}`} data-state={a.state}>
              <b>{SHELL_WORDS[a.state]}:</b> {attachmentText(a)}
              {a.layerId && (a.held === 'shell-fastened' || (a.held === null && a.state === 'failed')) && !a.missing.length && <ExceptionPart doc={doc} systemId={a.systemId} layerId={a.layerId} run={run} />}
            </li>
          ))}
        </ul>
      )}
      {causes.length > 0 && (
        <details id="envelope-causes">
          <summary>Why, cause by cause: {causes.filter((c) => c.status === 'confirmed').length} wrong as entered, {causes.filter((c) => c.status === 'presumed').length} presumed, {causes.filter((c) => c.status === 'missing').length} missing</summary>
          <ul>{causes.map((c, i) => <li key={i} data-status={c.status}><b>{CAUSE_WORDS[c.status]}:</b> {c.layer}, {SURFACE_LABELS[c.surface].toLowerCase()}. {CAUSES[c.cause]}. {c.text} {c.next}</li>)}</ul>
        </details>
      )}
      {next && !open && (
        <button className="btn small" id="btn-shell-preview" onClick={() => setOpen(true)}>
          Preview without screws into the steel
        </button>
      )}
      {next && open && (
        <div className="note" id="shell-preview">
          <p>
            Failed: {next.before.counts.failed} now, {next.after.counts.failed} after. Not verified: {next.before.counts.unverified} now, {next.after.counts.unverified} after.
          </p>
          <p>
            The screws and glue into the steel leave the quantities. The supports that replace them are listed there as unresolved until somebody designs them. Layers keep their thickness, so rooms stay
            as they are for now; a designed support can need more depth.
          </p>
          <button
            className="btn small"
            id="btn-shell-apply"
            onClick={() => {
              run(freeInsulationOfShell());
              setOpen(false);
            }}
          >
            Change this design
          </button>{' '}
          <button className="btn small" id="btn-shell-cancel" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      )}
      {others.length > 0 && (
        <>
          <h3>What else touches the container</h3>
          <ul id="shell-others">
            {others.map((x) => (
              <li key={x.id} data-other={x.id} data-state={x.state}>
                <b>{SHELL_WORDS[x.state]}:</b> {x.what}. {x.text}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="fine">“Documented” means that each part of a support names where it is documented. It is not an engineer’s approval.</p>
    </div>
  );
}

/** Ways to hold the inner lining without touching the steel: measured only when asked for, chosen as one undo step. */
function WaysPart({ doc, run }: { doc: Design; run: (m: ReturnType<typeof chooseInsulationDesign>) => void }) {
  const [open, setOpen] = useState(false);
  const ways = useMemo(() => (open ? wallOptions(doc) : []), [doc, open]);
  const u = doc.units;
  if (!open)
    return (
      <button className="btn small" id="btn-ways" onClick={() => setOpen(true)}>
        Compare ways to hold the walls
      </button>
    );
  return (
    <>
      <h3>Ways to hold the walls</h3>
      <table className="qty" id="wall-ways">
        <thead>
          <tr>
            <th>Way</th>
            <th>Usable floor</th>
            <th>Lost</th>
            <th>Narrowest</th>
            <th>Lowest</th>
            <th>Room behind outer walls</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {ways.map((w) => (
            <tr key={w.id} data-way={w.id}>
              <td>
                <b>{w.label}</b>
                <div className="fine">
                  {w.what} {w.failed ? `${w.failed} layers go into the steel. ` : ''}
                  {w.open.length ? `Not in the figures: ${w.open.join('; ')}.` : ''}
                </div>
              </td>
              <td className="n">{formatArea(w.finishedMm2, u)}</td>
              <td className="n">{w.id === 'now' ? '—' : w.lostMm2 <= 0 && w.open.length ? 'not known' : `${w.open.length ? 'at least ' : ''}${formatArea(Math.max(0, w.lostMm2), u)}`}</td>
              <td className="n">{formatLength(w.widthMm, u)}</td>
              <td className="n">{formatLength(w.heightMm, u)}</td>
              <td className="n">{w.cavityMm[0] === w.cavityMm[1] ? formatLength(w.cavityMm[0], u) : `${formatLength(w.cavityMm[0], u)} to ${formatLength(w.cavityMm[1], u)}`}</td>
              <td>
                {w.id !== 'now' && (
                  <button className="btn small" aria-label={`Use: ${w.label}`} onClick={() => run(chooseInsulationDesign(w.label, w.design))}>
                    Use
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">
        None of these is a structural design. Heights, spans and connections come from a table or an engineer. Costs are not compared: no price is on record for these supports. Check the furniture after a
        change, for rooms get narrower.
      </p>
    </>
  );
}

/** Preset A vs B over this design: usable space and the main insulation quantities (cost: milestone 9 scenarios). */
function Comparison({ doc }: { doc: Design }) {
  const rows = useMemo(() => {
    const base = doc.insulation;
    return (['A', 'B'] as const).map((p) => {
      const ins = { ...presetDesign(p), ...(base?.climate ? { climate: base.climate } : {}), ...(base?.unconditioned ? { unconditioned: base.unconditioned } : {}) };
      const sv = insulationSurvey({ ...doc, insulation: ins });
      const walls = sv.areaIn['exterior-wall'] + sv.areaIn['courtyard-wall'];
      return { p, usable: sv.finishedMm2, walls, warnings: insulationWarnings(ins, sv.present).filter((w) => w.severity === 'warning').length };
    });
  }, [doc]);
  const u = doc.units;
  return (
    <>
      <h3>Preset A vs preset B</h3>
      <table className="qty" id="insulation-compare">
        <thead>
          <tr>
            <th />
            <th>Usable floor</th>
            <th>Exposed wall (inside)</th>
            <th>Warnings</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.p} data-preset={r.p}>
              <td>{PRESET_LABELS[r.p]}</td>
              <td className="n">{formatArea(r.usable, u)}</td>
              <td className="n">{formatArea(r.walls, u)}</td>
              <td className="n">{r.warnings}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">
        Starting presets as given (thicknesses to change, R-values to enter). Material and installed cost of each come with the cost
        scenarios; the takeoff lists the quantities of the design in use. Area difference:{' '}
        {formatArea(Math.abs(rows[0]!.usable - rows[1]!.usable), u)}.
      </p>
    </>
  );
}
