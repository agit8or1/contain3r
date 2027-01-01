/**
 * Waterproofing, sealing and corrosion protection (construction estimating directive §6, §7;
 * milestone 7). How each kind of joint is sealed, utility penetrations, drainage provisions and a
 * protection system per surface. The takeoff measures every joint once and turns the choices into
 * quantities (packages/engine/src/weatherproofing.ts); anything not entered here (joint size,
 * cartridge volume, roll size, coverage, profile) is a gap there, never zero. Every edit is one
 * undo step.
 */
import { useMemo, useState } from 'react';
import { counted,
  COAT_LABELS,
  COAT_PRODUCTS,
  EXPOSURES,
  EXPOSURE_LABELS,
  FLASHING_METALS,
  FLASHING_METAL_LABELS,
  JOINT_KINDS,
  JOINT_LABELS,
  MEMBRANES,
  MEMBRANE_LABELS,
  PENETRATION_KINDS,
  PENETRATION_LABELS,
  PREP_LABELS,
  PREP_STEPS,
  PROTECTED_LABELS,
  PROTECTED_SURFACES,
  PROTECTION_TEMPLATES,
  SEALANTS,
  SEALANT_LABELS,
  containerLabel,
  corrugationFactor,
  type Design,
  coatCoverage,
  formatArea,
  formatLength,
  sealMaterials,
  type CoatLayer,
  type CorrugationProfile,
  type JointKind,
  type JointSeal,
  type Penetration,
  type ProtectedSurface,
  type ProtectionSystem,
  type ProtectionTemplate,
  type WeatherproofingDesign,
  YARD_OVERFLOWS,
  YARD_OVERFLOW_LABELS,
  YARD_SURFACES,
  YARD_SURFACE_LABELS,
  YARD_PUMPS,
  YARD_PUMP_LABELS,
  type YardDrainage,
} from '@contain3r/model/v4';
import {
  addPenetration,
  applyProtectionTemplate,
  clearWeatherproofing,
  removePenetration,
  setJointSeal,
  setPenetration,
  setProtection,
  setSealantProduct,
  setWeatherproofingOptions,
  startWeatherproofing,
} from '@contain3r/editor-core';
import { passageList, penetrationGaps, weatherproofingSurvey, weatherproofingWarnings, courtyardWater, stormRows, yardFlow, yardPipeFall, type CourtyardWater } from '@contain3r/engine';
import { useEditor, useStore } from './hooks';

const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
type Run = (m: Parameters<ReturnType<typeof useEditor>['run']>[0]) => void;

/** a number field that saves on blur (empty = not entered) */
function Num({ label, value, onSave, step = 0.01, min = 0, max = 10000, unit, width = 60 }: { label: string; value: number | undefined; onSave: (v: number | undefined) => void; step?: number; min?: number; max?: number; unit?: string; width?: number }) {
  return (
    <label title={label}>
      {label}{' '}
      <input type="number" aria-label={label} min={min} max={max} step={step} style={{ width }} defaultValue={value ?? ''} key={`${label}:${value}`} onBlur={(e) => num(e.target.value) !== value && onSave(num(e.target.value))} />
      {unit ? ` ${unit}` : ''}
    </label>
  );
}
function Check({ label, value, onSave }: { label: string; value: boolean | undefined; onSave: (v: boolean) => void }) {
  return (
    <label>
      <input type="checkbox" checked={!!value} onChange={(e) => onSave(e.target.checked)} /> {label}
    </label>
  );
}
/** a copy with the given fields set; undefined removes a field */
function patch<T extends object>(o: T, more: Partial<T>): T {
  const n = { ...o, ...more } as T;
  for (const k of Object.keys(more) as (keyof T)[]) if (more[k] === undefined) delete n[k];
  return n;
}

/** How the courtyard is drained; what is left empty stays on the list of what is open. */
/** how deep rain stands in each courtyard with its drains blocked */
function Storms({ waters, metric }: { waters: readonly CourtyardWater[]; metric: boolean }) {
  const deep = (v: number) => (metric ? `${Math.round(v * 2.54)} cm` : `${Math.round(v * 10) / 10} in`);
  return (
    <div id="wp-storms" className="fine">
      With every drain blocked and nothing soaking in, rain stands this deep:
      <ul>
        {waters.map((w, n) => (
          <li key={w.yard.id}>
            {waters.length > 1 ? `Courtyard ${n + 1}: ` : ''}
            {stormRows(w).map((r) => `${r.rainIn} in of rain (${Math.round(r.skyGal + (r.roofGal ?? 0)).toLocaleString('en-US')} gal): ${deep(r.depthIn)}${r.overSills ? ', over the door sills' : ''}`).join('; ')}.
            {yardFlow(w) && ` At the rainfall entered ${w.roofSf === null ? 'at least ' : ''}about ${Math.round(yardFlow(w)!.gpm)} gallons arrive each minute: the rate its drains are sized from.`}
            {(yardPipeFall(w.plan) ?? 0) > 0 && ` The pipe can fall at most ${Math.round(yardPipeFall(w.plan)! * 10) / 10}%.`}
            {w.notes.map((t) => ` ${t}`)}
            {w.roofSf === null && ' Water from the roofs is not known and comes on top.'}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** parts of the courtyard with a surface of their own; the chosen surface covers the rest */
function MixedSurfaces({ yard, save }: { yard: YardDrainage; save: (y: Partial<YardDrainage>) => void }) {
  const [kind, setKind] = useState<(typeof YARD_SURFACES)[number]>('planting');
  const [sf, setSf] = useState('');
  const list = yard.mixed ?? [];
  const put = (mixed: typeof list) => save({ mixed: mixed.length ? mixed : undefined });
  return (
    <span data-role="yard-mixed">
      Parts with another surface:{' '}
      {list.map((m, i) => <span key={i}>{YARD_SURFACE_LABELS[m.surface]} {m.sf} sq ft <button className="btn small" aria-label={`Remove ${YARD_SURFACE_LABELS[m.surface]}`} onClick={() => put(list.filter((_, j) => j !== i))}>×</button> </span>)}
      <select aria-label="Surface of the part" value={kind} onChange={(e) => setKind(YARD_SURFACES.find((x) => x === e.target.value)!)}>{YARD_SURFACES.map((x) => <option key={x} value={x}>{YARD_SURFACE_LABELS[x]}</option>)}</select>{' '}
      <input type="number" aria-label="Area of the part, sq ft" min={1} style={{ width: 60 }} value={sf} onChange={(e) => setSf(e.target.value)} /> sq ft{' '}
      <button className="btn small" disabled={!(Number(sf) > 0) || list.length >= 12} onClick={() => { put([...list, { surface: kind, sf: Number(sf) }]); setSf(''); }}>Add</button>
    </span>
  );
}
/** the rainfall counts only with the place it was read */
function RainFields({ yard, save }: { yard: YardDrainage; save: (y: Partial<YardDrainage>) => void }) {
  const [inches, setInches] = useState(String(yard.rain?.inches ?? ''));
  const [minutes, setMinutes] = useState(String(yard.rain?.minutes ?? ''));
  const [source, setSource] = useState(yard.rain?.source ?? '');
  const ok = Number(inches) > 0 && Number(minutes) > 0 && source.trim() !== '';
  return (
    <span data-role="yard-rain">
      Rainfall to plan for{' '}
      <input type="number" aria-label="Rain, inches" min={0} step={0.01} style={{ width: 60 }} value={inches} onChange={(e) => setInches(e.target.value)} /> in within{' '}
      <input type="number" aria-label="Rain, minutes" min={1} style={{ width: 60 }} value={minutes} onChange={(e) => setMinutes(e.target.value)} /> minutes, from{' '}
      <input aria-label="Source of the rainfall" maxLength={300} placeholder="for example NOAA Atlas 14, date" value={source} onChange={(e) => setSource(e.target.value)} />{' '}
      <button className="btn small" disabled={!ok} onClick={() => save({ rain: { inches: Number(inches), minutes: Number(minutes), source: source.trim() } })}>Use</button>{' '}
      {yard.rain && <button className="btn small" onClick={() => { save({ rain: undefined }); setInches(''); setMinutes(''); setSource(''); }}>Remove</button>}
    </span>
  );
}

function YardFields({ yard, metric, save, n = 0 }: { n?: number; yard: YardDrainage; metric: boolean; save: (y: Partial<YardDrainage>) => void }) {
  const unit = metric ? 10 : 25.4;
  return (
    <div className="row" id={`wp-yard${n || ''}`}>
      <label>
        Courtyard surface{' '}
        <select id={`wp-yard-surface${n || ''}`} value={yard.surface ?? ''} onChange={(e) => save({ surface: YARD_SURFACES.find((x) => x === e.target.value) })}>
          <option value="">Not chosen</option>
          {YARD_SURFACES.map((x) => (
            <option key={x} value={x}>
              {YARD_SURFACE_LABELS[x]}
            </option>
          ))}
        </select>
      </label>{' '}
      <Num label="Below the door sills" unit={metric ? 'cm' : 'in'} step={0.25} max={metric ? 200 : 78} value={yard.stepMm === undefined ? undefined : Math.round((yard.stepMm / unit) * 100) / 100} onSave={(v) => save({ stepMm: v === undefined ? undefined : v * unit })} />{' '}
      <Num label="Fall to the drain" unit="%" step={0.5} max={50} value={yard.fallPct} onSave={(v) => save({ fallPct: v })} />{' '}
      <Num label="Drains" step={1} max={50} value={yard.drains} onSave={(v) => save({ drains: v === undefined ? undefined : Math.round(v) })} />{' '}
      <label>
        When a drain is blocked{' '}
        <select id={`wp-yard-overflow${n || ''}`} value={yard.overflow ?? ''} onChange={(e) => save({ overflow: YARD_OVERFLOWS.find((x) => x === e.target.value) })}>
          <option value="">Not decided</option>
          {YARD_OVERFLOWS.map((x) => (
            <option key={x} value={x}>
              {YARD_OVERFLOW_LABELS[x]}
            </option>
          ))}
        </select>
      </label>{' '}
      <Num label="Outlet below the drain" unit={metric ? 'cm' : 'in'} step={0.25} min={-390} max={390} value={yard.dropMm === undefined ? undefined : Math.round((yard.dropMm / unit) * 100) / 100} onSave={(v) => save({ dropMm: v === undefined ? undefined : v * unit })} />{' '}
      <Num label="Pipe to the outlet" unit={metric ? 'm' : 'ft'} step={1} max={3000} value={yard.runMm === undefined ? undefined : Math.round((yard.runMm / (metric ? 1000 : 304.8)) * 10) / 10} onSave={(v) => save({ runMm: v ? v * (metric ? 1000 : 304.8) : undefined })} />{' '}
      <label>
        Pump{' '}
        <select id={`wp-yard-pump${n || ''}`} value={yard.pump ?? ''} onChange={(e) => save({ pump: YARD_PUMPS.find((x) => x === e.target.value) })}>
          <option value="">None</option>
          {YARD_PUMPS.map((x) => <option key={x} value={x}>{YARD_PUMP_LABELS[x]}</option>)}
        </select>
      </label>{' '}
      <MixedSurfaces yard={yard} save={save} />
      <RainFields yard={yard} save={save} />
      <Check label="Pipe can be cleaned from an opening" value={yard.cleanout} onSave={(v) => save({ cleanout: v || undefined })} />{' '}
      <label>
        Sized by, for which rainfall{' '}
        <input id={`wp-yard-by${n || ''}`} maxLength={300} defaultValue={yard.designedBy ?? ''} key={yard.designedBy ?? ''} onBlur={(e) => e.target.value.trim() !== (yard.designedBy ?? '') && save({ designedBy: e.target.value.trim() || undefined })} />
      </label>
    </div>
  );
}

export function WeatherproofingSection() {
  const ed = useEditor();
  const s = useStore();
  const doc = s.doc;
  const wp = doc.weatherproofing;
  const [err, setErr] = useState<string | null>(null);
  const run: Run = (m) => {
    const r = ed.run(m);
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const survey = useMemo(() => weatherproofingSurvey(doc), [doc]);
  const waters = useMemo(() => courtyardWater(doc), [doc]);
  const warnings = useMemo(() => weatherproofingWarnings(doc), [doc]);
  const holes = useMemo(() => passageList(doc), [doc]);
  const u = doc.units;

  if (!wp)
    return (
      <div className="section" id="weatherproofing">
        <h2>Weatherproofing</h2>
        <p className="fine">
          Sealing of container joints, roof and floor intersections, windows, doors and penetrations, with drainage and corrosion
          protection. Each joint is measured once, never once per container. The design starts from choices to review; sizes,
          cartridge volumes, rolls and coverage come from your specification and the product data.
        </p>
        <button className="btn small" id="btn-weatherproofing-start" onClick={() => run(startWeatherproofing())}>
          Start weatherproofing design
        </button>
        {err && (
          <div className="note bad" role="alert">
            {err}
          </div>
        )}
      </div>
    );

  const measured = (k: JointKind): string => {
    if (k === 'window') return `${counted(survey.windows.length, 'window')}`;
    if (k === 'door') return `${counted(survey.doors.length, 'door')}`;
    if (k === 'movement') return wp.joints.movement?.lengthFt ? `${wp.joints.movement.lengthFt} ft entered` : 'entered';
    const t = survey.joints.total[k];
    return k === 'exterior-corner' ? `${counted(t.runs, 'corner')}` : `${formatLength(t.lengthMm, u)}${t.runs ? ` · ${counted(t.runs, 'run')}` : ''}`;
  };

  return (
    <div className="section" id="weatherproofing">
      <h2>Weatherproofing</h2>
      <div className="row">
        <label>
          Exposure{' '}
          <select id="wp-exposure" value={wp.exposure ?? ''} onChange={(e) => run(setWeatherproofingOptions({ exposure: (e.target.value || null) as never }))}>
            <option value="">(not chosen)</option>
            {EXPOSURES.map((x) => (
              <option key={x} value={x}>
                {EXPOSURE_LABELS[x]}
              </option>
            ))}
          </select>
        </label>{' '}
        <button className="btn small" id="btn-weatherproofing-remove" onClick={() => run(clearWeatherproofing())} title="The takeoff goes back to the assemblies’ own sealing and coating lines">
          Remove weatherproofing design
        </button>
      </div>
      <div className="row">
        <span id="wp-weeps">
          <Check label="Keep weep and drainage paths open" value={wp.preserveWeeps !== false} onSave={(v) => run(setWeatherproofingOptions({ preserveWeeps: v }))} />
        </span>{' '}
        <span id="wp-drain-roof">
          <Check label="Roof drainage designed" value={wp.drainage?.roof} onSave={(v) => run(setWeatherproofingOptions({ roofDrainage: v }))} />
        </span>{' '}
        <span id="wp-drain-yard">
          <Check label={`Courtyard drainage planned${survey.courtyards ? ` (${survey.courtyards})` : ''}`} value={wp.drainage?.courtyards} onSave={(v) => run(setWeatherproofingOptions({ courtyardDrainage: v }))} />
        </span>
      </div>
      {survey.courtyards > 0 && wp.drainage?.courtyards && (waters.length > 1 ? (
        waters.map((w, n) => (
          <div key={w.yard.id} data-role="yard">
            <b>Courtyard {n + 1}</b> {formatArea(w.yard.areaMm2, u)}
            <YardFields n={n} yard={w.plan} metric={u === 'metric'} save={(yard) => run(setWeatherproofingOptions({ yard, around: w.yard.containerIds }))} />
          </div>
        ))
      ) : (
        <YardFields yard={wp.drainage.yard ?? {}} metric={u === 'metric'} save={(yard) => run(setWeatherproofingOptions({ yard }))} />
      ))}
      {survey.courtyards > 0 && wp.drainage?.courtyards && <Storms waters={waters} metric={u === 'metric'} />}
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}

      <h3>Warnings</h3>
      <ul className="fine" id="wp-warnings">
        {warnings.map((w, i) => (
          <li key={i} data-code={w.code} className={w.severity === 'warning' ? 'warn' : ''}>
            {w.message}
          </li>
        ))}
        {!warnings.length && <li>None.</li>}
      </ul>

      <h3>Joints</h3>
      <div id="wp-joints">
        {JOINT_KINDS.map((k) => (
          <JointEditor key={k} kind={k} seal={wp.joints[k] ?? { enabled: false }} measured={measured(k)} onSave={(n) => run(setJointSeal(k, n))} />
        ))}
      </div>
      <p className="fine">Labor and installed prices: rates per linear foot, square foot or item in the rate library.</p>

      <h3>Sealant products</h3>
      <div id="wp-sealants">
        {SEALANTS.map((x) => {
          const p = wp.sealants?.[x];
          return (
            <div key={x} className="row" data-sealant={x}>
              <span>{SEALANT_LABELS[x]}</span>{' '}
              <Num label="Cartridge" unit="fl oz" value={p?.cartridgeFlOz} onSave={(v) => run(setSealantProduct(x, patch(p ?? {}, { cartridgeFlOz: v })))} />{' '}
              <label>
                Source{' '}
                <input aria-label={`${SEALANT_LABELS[x]} data sheet`} maxLength={300} defaultValue={p?.source ?? ''} key={`src${p?.source}`} onBlur={(e) => (e.target.value.trim() || undefined) !== p?.source && run(setSealantProduct(x, patch(p ?? {}, { source: e.target.value.trim() || undefined })))} />
              </label>
            </div>
          );
        })}
      </div>

      <h3>Penetrations</h3>
      {holes && holes.kinds.length > 0 && (
        <div className="fine" id="wp-holes">
          <p>What is drawn needs these holes. None is added by itself: enter each group once its place is settled.</p>
          <ul>
            {holes.passages.map((p) => (
              <li key={p.what}>
                {p.what}: {p.count ?? 'at least 1'}, through the {p.through}
                {p.note ? ` (${p.note})` : ''}
              </li>
            ))}
          </ul>
          <p>Entered so far: {holes.kinds.map((k) => `${k.kind === 'hvac' ? 'HVAC' : k.kind} ${k.entered} of at least ${k.needed}`).join(', ')}.</p>
        </div>
      )}
      <div id="wp-penetrations">
        {Object.values(wp.penetrations).map((p) => (
          <PenetrationRow key={p.id} p={p} doc={doc} onSave={(n) => run(setPenetration(n))} onRemove={() => run(removePenetration(p.id))} />
        ))}
      </div>
      <div className="row">
        {PENETRATION_KINDS.map((k) => (
          <button key={k} className="btn small" data-add-penetration={k} onClick={() => run(addPenetration(k).mutation)}>
            + {k === 'hvac' ? 'HVAC' : k}
          </button>
        ))}
      </div>

      <ProtectionSection wp={wp} survey={survey} run={run} units={u} />
    </div>
  );
}

function JointEditor({ kind, seal, measured, onSave }: { kind: JointKind; seal: JointSeal; measured: string; onSave: (s: JointSeal) => void }) {
  const set = (more: Partial<JointSeal>) => onSave(patch(seal, more));
  const mats = sealMaterials(seal);
  const opening = kind === 'window' || kind === 'door';
  return (
    <details className="ins-item" data-joint={kind}>
      <summary>
        <span className="ins-head">
          <span>{JOINT_LABELS[kind]}</span>
          <span className="n" data-role="measured">
            {measured}
          </span>
        </span>
        <span className="fine" data-role="materials">
          {mats.length ? mats.join(', ') : 'not sealed'}
        </span>
      </summary>
      <div className="row">
        <Check label="Sealed" value={seal.enabled} onSave={(v) => set({ enabled: v })} />{' '}
        <select aria-label="Sealant" value={seal.sealant ?? ''} onChange={(e) => set({ sealant: (e.target.value || undefined) as never })}>
          <option value="">(no sealant)</option>
          {SEALANTS.map((x) => (
            <option key={x} value={x}>
              {SEALANT_LABELS[x]}
            </option>
          ))}
        </select>
      </div>
      {seal.sealant && (
        <div className="row">
          <Num label="Joint width" unit="in" value={seal.jointWidthIn} onSave={(v) => set({ jointWidthIn: v })} max={12} width={52} />{' '}
          <Num label="Depth" unit="in" value={seal.jointDepthIn} onSave={(v) => set({ jointDepthIn: v })} max={12} width={52} />{' '}
          <Num label="Beads" value={seal.beads} onSave={(v) => set({ beads: v })} step={1} max={4} width={40} />{' '}
          <Check label="Backer rod" value={seal.backerRod} onSave={(v) => set({ backerRod: v || undefined })} />{' '}
          <Check label="Painted over" value={seal.paintOver} onSave={(v) => set({ paintOver: v || undefined })} />
        </div>
      )}
      <div className="row">
        <Check label="Butyl tape" value={seal.butylTape} onSave={(v) => set({ butylTape: v || undefined })} />{' '}
        <Check label="EPDM gasket" value={seal.gasket} onSave={(v) => set({ gasket: v || undefined })} />{' '}
        <select aria-label="Flashing" value={seal.flashing ?? ''} onChange={(e) => set({ flashing: (e.target.value || undefined) as never })}>
          <option value="">(no flashing)</option>
          <option value="metal">Metal flashing</option>
          <option value="flexible">Flexible flashing</option>
        </select>{' '}
        {seal.flashing === 'metal' && (
          <select aria-label="Flashing metal" value={seal.flashingMetal ?? 'galvanized'} onChange={(e) => set({ flashingMetal: e.target.value as never })}>
            {FLASHING_METALS.map((m) => (
              <option key={m} value={m}>
                {FLASHING_METAL_LABELS[m]}
              </option>
            ))}
          </select>
        )}
      </div>
      {seal.flashing && (
        <div className="row">
          <Num label="Width" unit="in" value={seal.flashingWidthIn} onSave={(v) => set({ flashingWidthIn: v })} max={120} width={52} />{' '}
          {opening ? (
            <Num label="Past each corner" unit="in" value={seal.flashingExtIn} onSave={(v) => set({ flashingExtIn: v })} max={48} width={52} />
          ) : (
            <>
              {seal.flashing === 'metal' && <Num label="Piece" unit="ft" value={seal.pieceFt} onSave={(v) => set({ pieceFt: v })} max={100} width={52} />}{' '}
              <Num label="Lap" unit="in" value={seal.lapIn} onSave={(v) => set({ lapIn: v })} max={48} width={52} />{' '}
              {seal.flashing === 'metal' && <Num label="Fasteners every" unit="in" value={seal.fastenerSpacingIn} onSave={(v) => set({ fastenerSpacingIn: v })} max={120} width={52} />}
            </>
          )}
        </div>
      )}
      <div className="row">
        <select aria-label="Membrane" value={seal.membrane ?? ''} onChange={(e) => set({ membrane: (e.target.value || undefined) as never })}>
          <option value="">(no membrane)</option>
          {MEMBRANES.map((m) => (
            <option key={m} value={m}>
              {MEMBRANE_LABELS[m]}
            </option>
          ))}
        </select>{' '}
        {seal.membrane && <Num label="Strip" unit="in" value={seal.membraneWidthIn} onSave={(v) => set({ membraneWidthIn: v })} max={120} width={52} />}{' '}
        {seal.membrane === 'self-adhered' && (
          <>
            <Num label="Roll" unit="in" value={seal.rollWidthIn} onSave={(v) => set({ rollWidthIn: v })} max={240} width={52} />{' '}
            <Num label="×" unit="ft" value={seal.rollLengthFt} onSave={(v) => set({ rollLengthFt: v })} max={1000} width={52} />{' '}
            {!seal.flashing && <Num label="Lap" unit="in" value={seal.lapIn} onSave={(v) => set({ lapIn: v })} max={48} width={52} />}
          </>
        )}
        {seal.membrane === 'liquid' && (
          <>
            <Num label="Coverage" unit="sf/gal" value={seal.liquidCoverageSfGal} onSave={(v) => set({ liquidCoverageSfGal: v })} max={2000} width={60} />{' '}
            <Num label="Coats" value={seal.liquidCoats} onSave={(v) => set({ liquidCoats: v })} step={1} max={6} width={40} />
          </>
        )}
      </div>
      {(opening || kind === 'movement') && (
        <div className="row">
          {opening && <Check label="Sill pan" value={seal.sillPan} onSave={(v) => set({ sillPan: v || undefined })} />}{' '}
          {opening && <Check label="Interior air seal" value={seal.airSeal} onSave={(v) => set({ airSeal: v || undefined })} />}
          {kind === 'movement' && <Num label="Length" unit="ft" value={seal.lengthFt} onSave={(v) => set({ lengthFt: v })} max={100000} width={70} />}
        </div>
      )}
      <div className="row">
        <Num label="Waste" unit="(fraction)" value={seal.waste} onSave={(v) => set({ waste: v })} max={1} width={52} />
      </div>
    </details>
  );
}

function PenetrationRow({ p, doc, onSave, onRemove }: { p: Penetration; doc: Design; onSave: (p: Penetration) => void; onRemove: () => void }) {
  const set = (more: Partial<Penetration>) => onSave(patch(p, more));
  const gaps = penetrationGaps(p);
  const containers = Object.values(doc.entities).filter((e) => e.kind === 'container');
  return (
    <div className="ins-item" data-penetration={p.id}>
      <div className="ins-head">
        <span>{PENETRATION_LABELS[p.kind]}</span>
        <span className="n">
          <button className="btn small" aria-label="Remove penetration" onClick={onRemove}>
            ×
          </button>
        </span>
      </div>
      <div className="row">
        <Num label="Count" value={p.count} onSave={(v) => v && set({ count: v })} step={1} max={1000} width={48} />{' '}
        <Num label="Diameter" unit="in" value={p.diameterIn} onSave={(v) => set({ diameterIn: v })} max={120} width={52} />{' '}
        <Check label="Boot" value={p.boot} onSave={(v) => set({ boot: v })} />{' '}
        <select aria-label="Sealant" value={p.sealant ?? ''} onChange={(e) => set({ sealant: (e.target.value || undefined) as never })}>
          <option value="">(no sealant)</option>
          {SEALANTS.map((x) => (
            <option key={x} value={x}>
              {SEALANT_LABELS[x]}
            </option>
          ))}
        </select>
      </div>
      {p.sealant && (
        <div className="row">
          <Num label="Joint width" unit="in" value={p.jointWidthIn} onSave={(v) => set({ jointWidthIn: v })} max={12} width={52} />{' '}
          <Num label="Depth" unit="in" value={p.jointDepthIn} onSave={(v) => set({ jointDepthIn: v })} max={12} width={52} />
        </div>
      )}
      <div className="row">
        <select aria-label="Container of this hole" value={p.containerId ?? ''} onChange={(e) => set({ containerId: e.target.value || undefined })}>
          <option value="">(which container?)</option>
          {containers.map((c, i) => (
            <option key={c.id} value={c.id}>
              Container {i + 1}, {containerLabel(c)}
            </option>
          ))}
        </select>
      </div>
      {([['reason', 'Why it is needed'], ['corrosion', 'Protection against corrosion'], ['reviewedBy', 'Reviewed by, and when']] as const).map(([k, label]) => (
        <label key={k} className="fine" style={{ display: 'block' }}>
          {label}{' '}
          <input data-field={k} maxLength={k === 'reviewedBy' ? 120 : 300} defaultValue={p[k] ?? ''} key={`${k}${p[k] ?? ''}`} onBlur={(e) => e.target.value.trim() !== (p[k] ?? '') && set({ [k]: e.target.value.trim() || undefined })} />
        </label>
      ))}
      <p className="fine" data-role="gaps">
        {gaps.length ? `Counted as failed: the record lacks ${gaps.join(', ')}.` : 'Recorded. A name entered here is your note; the program approves nothing.'}
      </p>
    </div>
  );
}

function ProfileEditor({ label, value, onSave }: { label: string; value: CorrugationProfile | undefined; onSave: (p: CorrugationProfile | null) => void }) {
  const [draft, setDraft] = useState<Partial<CorrugationProfile>>(value ?? {});
  const ready = draft.pitchMm && draft.depthMm && draft.outerFlatMm !== undefined && draft.innerFlatMm !== undefined && draft.source;
  const f = value ? corrugationFactor(value) : null;
  return (
    <details className="ins-item" data-profile={label}>
      <summary>
        {label}: {f ? `surface factor ${f.toFixed(4)}` : 'not entered (coatings on it are gaps)'}
      </summary>
      <div className="row">
        {(['pitchMm', 'depthMm', 'outerFlatMm', 'innerFlatMm'] as const).map((k) => (
          <Num key={k} label={{ pitchMm: 'Pitch', depthMm: 'Depth', outerFlatMm: 'Outer flat', innerFlatMm: 'Inner flat' }[k]} unit="mm" value={draft[k]} onSave={(v) => setDraft(patch(draft, { [k]: v }))} max={2000} width={56} />
        ))}
      </div>
      <div className="row">
        <label>
          From{' '}
          <input aria-label={`${label} source`} maxLength={300} placeholder="maker’s drawing" defaultValue={draft.source ?? ''} onBlur={(e) => setDraft(patch(draft, { source: e.target.value.trim() || undefined }))} />
        </label>{' '}
        <button className="btn small" disabled={!ready} onClick={() => onSave(draft as CorrugationProfile)}>
          Save profile
        </button>{' '}
        {value && (
          <button className="btn small" onClick={() => onSave(null)}>
            Clear
          </button>
        )}
      </div>
    </details>
  );
}

function ProtectionSection({ wp, survey, run, units }: { wp: WeatherproofingDesign; survey: ReturnType<typeof weatherproofingSurvey>; run: Run; units: Parameters<typeof formatArea>[1] }) {
  const flat: Record<ProtectedSurface, string> = {
    'exterior-walls': formatArea(survey.wallsMm2, units),
    roof: formatArea(survey.roofMm2, units),
    underbody: formatArea(survey.underbodyMm2, units),
    'cut-edges': `${counted(survey.cuts, 'cut')}`,
  };
  return (
    <>
      <h3>Corrosion protection</h3>
      <ProfileEditor label="Wall corrugation" value={wp.wallProfile} onSave={(p) => run(setWeatherproofingOptions({ wallProfile: p }))} />
      <ProfileEditor label="Roof corrugation" value={wp.roofProfile} onSave={(p) => run(setWeatherproofingOptions({ roofProfile: p }))} />
      <div id="wp-protection">
        {PROTECTED_SURFACES.map((surface) => {
          const sys = wp.protection[surface];
          return (
            <div key={surface} className="ins-item" data-surface={surface}>
              <div className="ins-head">
                <span>{PROTECTED_LABELS[surface]}</span>
                <span className="n" data-role="flat">
                  {flat[surface]}
                </span>
              </div>
              {sys ? (
                <SystemEditor surface={surface} sys={sys} onSave={(n) => run(setProtection(surface, n))} onRemove={() => run(setProtection(surface, null))} />
              ) : (
                <select aria-label={`Protection for ${PROTECTED_LABELS[surface]}`} value="" onChange={(e) => e.target.value && run(applyProtectionTemplate(surface, e.target.value as ProtectionTemplate))}>
                  <option value="">No protection system</option>
                  {(Object.keys(PROTECTION_TEMPLATES) as ProtectionTemplate[]).map((t) => (
                    <option key={t} value={t}>
                      {PROTECTION_TEMPLATES[t].label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          );
        })}
      </div>
      <p className="fine">Coverage per coat from the maker, or volume solids and dry film thickness (1,604 sf/gal at 1 mil, 100% solids). Templates choose products and coats only.</p>
    </>
  );
}

function SystemEditor({ surface, sys, onSave, onRemove }: { surface: ProtectedSurface; sys: ProtectionSystem; onSave: (s: ProtectionSystem) => void; onRemove: () => void }) {
  const set = (more: Partial<ProtectionSystem>) => onSave(patch(sys, more));
  const setLayer = (i: number, more: Partial<CoatLayer>) => set({ layers: sys.layers.map((l, k) => (k === i ? patch(l, more) : l)) });
  return (
    <div data-system={surface}>
      <div className="row">
        <select aria-label="Scope" value={sys.scope} onChange={(e) => set({ scope: e.target.value as never })}>
          <option value="full">Complete recoat</option>
          <option value="localized">Localized repair</option>
        </select>{' '}
        {sys.scope === 'localized' && <Num label="Share" unit="%" value={sys.localizedPct} onSave={(v) => set({ localizedPct: v })} max={100} width={48} />}{' '}
        {surface === 'cut-edges' && <Num label="Band each side" unit="in" value={sys.edgeBandIn} onSave={(v) => set({ edgeBandIn: v })} max={24} width={48} />}
        {surface === 'underbody' && <Num label="Surface factor" value={sys.areaFactor} onSave={(v) => set({ areaFactor: v })} max={10} width={52} />}{' '}
        <button className="btn small" data-role="remove-protection" onClick={onRemove}>
          Remove
        </button>
      </div>
      <div className="row">
        {PREP_STEPS.map((p) => (
          <Check key={p} label={PREP_LABELS[p]} value={sys.prep.includes(p)} onSave={(v) => set({ prep: v ? PREP_STEPS.filter((x) => x === p || sys.prep.includes(x)) : sys.prep.filter((x) => x !== p) })} />
        ))}
      </div>
      {sys.prep.includes('abrasive-blast') && (
        <div className="row">
          <Num label="Blast media" unit="lb/sf" value={sys.blastMediaLbSf} onSave={(v) => set({ blastMediaLbSf: v })} max={100} width={52} />
        </div>
      )}
      {sys.layers.map((l, i) => {
        const cov = coatCoverage(l);
        return (
          <div key={i} className="row" data-coat={l.product}>
            <select aria-label="Coating" value={l.product} onChange={(e) => setLayer(i, { product: e.target.value as never })}>
              {COAT_PRODUCTS.map((c) => (
                <option key={c} value={c}>
                  {COAT_LABELS[c]}
                </option>
              ))}
            </select>{' '}
            <Num label="Coats" value={l.coats} onSave={(v) => v && setLayer(i, { coats: v })} step={1} max={6} width={40} />{' '}
            <Num label="Coverage" unit="sf/gal" value={l.coverageSfGal} onSave={(v) => setLayer(i, { coverageSfGal: v })} max={5000} width={56} />{' '}
            <Num label="Solids" unit="%" value={l.volumeSolidsPct} onSave={(v) => setLayer(i, { volumeSolidsPct: v })} max={100} width={44} />{' '}
            <Num label="DFT" unit="mils" value={l.dftMils} onSave={(v) => setLayer(i, { dftMils: v })} max={200} width={44} />{' '}
            <span className="fine" data-role="coverage">
              {cov ? `${cov.sfGal.toFixed(0)} sf/gal` : 'coverage ?'}
            </span>{' '}
            <button className="btn small" aria-label="Remove coat" onClick={() => set({ layers: sys.layers.filter((_, k) => k !== i) })}>
              ×
            </button>
          </div>
        );
      })}
      <button className="btn small" data-role="add-coat" disabled={sys.layers.length >= 8} onClick={() => set({ layers: [...sys.layers, { product: 'polyurethane-topcoat', coats: 1 }] })}>
        + Coat
      </button>
    </div>
  );
}
