/**
 * Roofing and drainage (construction estimating directive §10; milestone 8). The roof system, the
 * configuration of every exposed container roof and the side it drains to, the layers' product
 * data, gutters, drains and overflow, roof openings, covered courtyards and the wind-uplift
 * engineering. The takeoff measures each roof from the design (packages/engine/src/roofing.ts);
 * anything not entered here is a gap there, never zero. Every edit is one undo step.
 */
import { useEffect, useMemo, useState } from 'react';
import { counted,
  FACTORY_CONDITIONS,
  FACTORY_CONDITION_LABELS,
  FACTORY_WATERS,
  FACTORY_WATER_LABELS,
  type FactoryRoofSurvey,
  MEMBRANE_ATTACHMENTS,
  MEMBRANE_SYSTEMS,
  OVERFLOWS,
  ROOF_CONFIGS,
  ROOF_CONFIG_LABELS,
  ROOF_LOW_SIDES,
  ROOF_OPENING_KINDS,
  ROOF_OPENING_LABELS,
  ROOF_SIDE_LABELS,
  ROOF_SYSTEMS,
  ROOF_SYSTEM_LABELS,
  formatArea,
  formatLength,
  type RoofingDesign,
  type RoofOpening,
  RECORD_NOTES,
  upliftRecord,
} from '@contain3r/model/v4';
import { setRoofSurvey, addRoofOpening, clearRoofing, removeRoofOpening, setRoofOpening, setRoofOverride, setRoofing, startRoofing } from '@contain3r/editor-core';
import { roofingSurvey, roofingWarnings } from '@contain3r/engine';
import { useEditor, useStore } from './hooks';
import { Check, Fields, Num, Sel, Warnings, patch } from './designFields';

const SF = 92903.04;
const FT = 304.8;

/** What was found on one original roof. It is kept once who looked is entered. */
function FactoryRow({ id, name, area, value, onSave }: { id: string; name: string; area: string; value: FactoryRoofSurvey | undefined; onSave: (v: FactoryRoofSurvey | null) => void }) {
  const [v, setV] = useState<Partial<FactoryRoofSurvey>>(value ?? {});
  // undo and redo change the saved entry; what is typed but has no source yet stays
  useEffect(() => setV((old) => value ?? (old.source ? {} : old)), [value]);
  const change = (more: Partial<FactoryRoofSurvey>) => {
    const n = patch(v, more);
    setV(n);
    if (n.source) onSave(n as FactoryRoofSurvey);
    else if (value) onSave(null);
  };
  const found = Object.keys(v).some((k) => k !== 'source');
  return (
    <div className="row" data-container={id} data-role="factory-roof">
      <span>
        <b>{name}</b> {area}
      </span>{' '}
      <Sel label="Rain" value={v.water} options={FACTORY_WATERS} labels={FACTORY_WATER_LABELS} blank="not known" onSave={(water) => change({ water })} />{' '}
      <Num label="Measured fall" unit="in / 12" value={v.slopeIn12} max={3} width={48} onSave={(slopeIn12) => change({ slopeIn12 })} />{' '}
      <Num label="Deepest low spot" unit="in" value={v.lowSpotIn} max={12} width={48} onSave={(lowSpotIn) => change({ lowSpotIn })} />{' '}
      <Sel label="Steel" value={v.condition} options={FACTORY_CONDITIONS} labels={FACTORY_CONDITION_LABELS} blank="not known" onSave={(condition) => change({ condition })} />{' '}
      <label>
        Seen by, on <input aria-label="Seen by, on" key={v.source ?? ''} defaultValue={v.source ?? ''} maxLength={300} style={{ width: 160 }} onBlur={(e) => e.target.value.trim() !== (v.source ?? '') && change({ source: e.target.value.trim() || undefined })} />
      </label>
      {found && !v.source && <span className="fine"> Not saved yet: enter who looked and when.</span>}
    </div>
  );
}

export function RoofingSection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const rf = doc.roofing;
  const [err, setErr] = useState<string | null>(null);
  const run = (m: Parameters<typeof ed.run>[0]) => {
    const r = ed.run(m);
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const record = upliftRecord(doc);
  const survey = useMemo(() => roofingSurvey(doc), [doc]);
  const warnings = useMemo(() => roofingWarnings(doc), [doc]);
  const u = doc.units;
  const error = err && (
    <div className="note bad" role="alert">
      {err}
    </div>
  );

  if (!rf || !survey)
    return (
      <div className="section" id="roofing">
        <h2>Roofing and drainage</h2>
        <p className="fine">
          The roof over the containers: the original steel kept, or kept and coated, a membrane, standing-seam metal or a separate over-roof; flat,
          shed or gable roofs and the side each drains to; gutters, downspouts, drains and overflow; courtyards left open or
          covered. The design starts from choices to review; pitch, sizes and fastening come from your drawings and the product data.
        </p>
        <button className="btn small" id="btn-roofing-keep" onClick={() => run(startRoofing('factory'))} title="No new roof is added or charged">
          Keep the original steel roofs
        </button>{' '}
        <button className="btn small" id="btn-roofing-start" onClick={() => run(startRoofing())}>
          Plan a new roof
        </button>{' '}
        <button className="btn small" id="btn-roofs-compare" onClick={() => ed.setUi({ modal: 'roofs' })}>
          Compare roofs…
        </button>
        {error}
      </div>
    );

  const set = (p: Parameters<typeof setRoofing>[0]) => run(setRoofing(p));
  const membrane = MEMBRANE_SYSTEMS.has(rf.system) || (rf.system === 'over-roof' && rf.overRoofCovering === 'membrane');
  const factory = rf.system === 'factory';
  const metal = rf.system === 'standing-seam' || (rf.system === 'over-roof' && rf.overRoofCovering !== 'membrane');
  const name = (id: string) => {
    const e = doc.entities[id];
    return e?.kind === 'container' ? (e.label ?? `${e.spec} ${id.slice(0, 4)}`) : id;
  };
  const containers = survey.plans.map((p) => p.part.containerId);

  return (
    <div className="section" id="roofing">
      <h2>Roofing and drainage</h2>
      <div className="row">
        <Sel id="rf-system" label="System" value={rf.system} options={ROOF_SYSTEMS} labels={ROOF_SYSTEM_LABELS} onSave={(v) => v && set({ system: v })} />{' '}
        {rf.system === 'over-roof' && <Sel id="rf-over" label="Covering" value={rf.overRoofCovering ?? 'standing-seam'} options={['standing-seam', 'membrane'] as const} onSave={(v) => v && set({ overRoofCovering: v })} />}
        <button className="btn small" id="btn-roofing-remove" onClick={() => run(clearRoofing())} title="The container assembly’s drainage gap and roof coating return">
          Remove roofing design
        </button>{' '}
        <button className="btn small" id="btn-roofs-compare" onClick={() => ed.setUi({ modal: 'roofs' })}>
          Compare roofs…
        </button>
      </div>
      {!factory && <div className="row">
        <Sel id="rf-config" label="Roofs" value={rf.config} options={ROOF_CONFIGS} labels={ROOF_CONFIG_LABELS} onSave={(v) => v && set({ config: v })} />{' '}
        <Num id="rf-pitch" label="Pitch" unit="in / 12" value={rf.pitchIn12} max={24} onSave={(v) => set({ pitchIn12: v ?? null })} width={48} />{' '}
        <Num id="rf-overhang" label="Overhang" unit="in" value={rf.overhangIn} max={120} onSave={(v) => set({ overhangIn: v ?? null })} width={48} />{' '}
        <Num label="Waste" unit="(0–1)" value={rf.waste} max={1} onSave={(v) => set({ waste: v ?? null })} width={44} />
      </div>}
      <p className="fine" id="rf-summary">
        {counted(survey.plans.length, 'roof')} open to the sky, {formatArea(survey.planSf * SF, u)} in plan
        {survey.courtyards.length ? `; ${counted(survey.courtyards.length, 'courtyard')} ${rf.courtyards?.covered ? `covered (${formatArea(survey.coveredYardSf * SF, u)})` : 'left open (not roof)'}` : ''}.
        {(factory && !rf.gutters?.enabled ? [] : survey.gutters).map((g) => ` Gutters: ${formatLength(g.gutter * FT, u)} in ${counted(g.runs, 'run')}, ${rf.gutters?.maxRunPerDownspoutFt ? `${counted(g.downspouts, 'downspout')}` : 'downspouts need the run per downspout'}.`).join('')}
      </p>
      {error}

      <h3>Warnings</h3>
      <Warnings id="rf-warnings" items={warnings} />

      <h3>Roofs</h3>
      <div id="rf-roofs">
        {factory && (
          <p className="fine">
            The original roofs count as the chosen roof. Enter what was seen or measured on each, and who did it; what is left empty stays unknown.
          </p>
        )}
        {factory && survey.plans.map((pl) => <FactoryRow key={pl.part.containerId} name={name(pl.part.containerId)} area={formatArea(pl.part.planMm2, u)} id={pl.part.containerId} value={rf.surveys?.[pl.part.containerId]} onSave={(v) => run(setRoofSurvey(pl.part.containerId, v))} />)}
        {!factory && survey.plans.map((pl) => {
          const id = pl.part.containerId;
          const o = rf.roofs[id] ?? {};
          const saveO = (more: Partial<typeof o>) => run(setRoofOverride(id, patch(o, more)));
          const keep = (
            <label>
              <input type="checkbox" data-keep={id} checked={!!o.keep} onChange={(e) => saveO({ keep: e.target.checked ? true : undefined })} /> Keep the original steel roof here
            </label>
          );
          if (o.keep)
            return (
              <div key={id} data-kept={id}>
                <FactoryRow name={name(id)} area={formatArea(pl.part.planMm2, u)} id={id} value={rf.surveys?.[id]} onSave={(v) => run(setRoofSurvey(id, v))} />
                {keep}
              </div>
            );
          return (
            <div key={id} className="row" data-container={id}>
              <span>
                <b>{name(id)}</b> {formatArea(pl.part.planMm2, u)}
              </span>{' '}
              <Sel label="Roof" value={o.config} options={ROOF_CONFIGS} labels={ROOF_CONFIG_LABELS} blank={`(${ROOF_CONFIG_LABELS[rf.config].split(' (')[0]})`} onSave={(v) => saveO({ config: v })} />{' '}
              {(pl.config === 'flat' || pl.config === 'shed') && (
                <Sel label="Drains to" value={o.low} options={ROOF_LOW_SIDES} labels={ROOF_SIDE_LABELS} blank={`auto: ${pl.low ? ROOF_SIDE_LABELS[pl.low] : '?'}`} onSave={(v) => saveO({ low: v })} />
              )}{' '}
              <Num label="Pitch" unit="in / 12" value={o.pitchIn12} max={24} width={44} onSave={(v) => saveO({ pitchIn12: v })} /> {keep}
              {pl.config === 'custom' && (
                <>
                  {' '}
                  <Num label="Area" unit="sf" value={o.customAreaSf} max={1e6} width={60} onSave={(v) => saveO({ customAreaSf: v })} /> <Num label="Eaves" unit="ft" value={o.customEaveFt} max={1e5} width={50} onSave={(v) => saveO({ customEaveFt: v })} />{' '}
                  <Num label="Rakes" unit="ft" value={o.customRakeFt} max={1e5} width={50} onSave={(v) => saveO({ customRakeFt: v })} />
                </>
              )}
            </div>
          );
        })}
      </div>

      {!factory && <h3>Layers and product data</h3>}
      <div id="rf-layers" hidden={factory}>
        <Fields
          role="insulation"
          value={rf.insulation ?? ({ enabled: false } as NonNullable<RoofingDesign['insulation']>)}
          onSave={(v) => set({ insulation: v })}
          fields={[
            { k: 'enabled', label: 'Insulation above the deck', check: true },
            { k: 'tapered', label: 'tapered', check: true },
            { k: 'thicknessIn', label: 'Thickness', unit: 'in', max: 24 },
            { k: 'layers', label: 'Layers', step: 1, max: 6, width: 40 },
            { k: 'boardWidthIn', label: 'Board', unit: 'in', max: 240, width: 44 },
            { k: 'boardLengthIn', label: '×', unit: 'in', max: 240, width: 44 },
            { k: 'fastenersPerBoard', label: 'Fasteners/board', step: 1, max: 100, width: 44 },
            { k: 'rValue', label: 'R', max: 200, width: 44 },
          ]}
        />
        <Fields
          role="cover-board"
          value={rf.coverBoard ?? ({ enabled: false } as NonNullable<RoofingDesign['coverBoard']>)}
          onSave={(v) => set({ coverBoard: v })}
          fields={[
            { k: 'enabled', label: 'Cover board', check: true },
            { k: 'sheetWidthIn', label: 'Sheet', unit: 'in', max: 240, width: 44 },
            { k: 'sheetLengthIn', label: '×', unit: 'in', max: 240, width: 44 },
            { k: 'fastenersPerBoard', label: 'Fasteners/board', step: 1, max: 100, width: 44 },
          ]}
        />
        {rf.system === 'over-roof' && (
          <Fields
            role="deck"
            value={rf.deck ?? ({ enabled: true } as NonNullable<RoofingDesign['deck']>)}
            onSave={(v) => set({ deck: v })}
            fields={[
              { k: 'enabled', label: 'Deck sheets', check: true },
              { k: 'sheetWidthIn', label: 'Sheet', unit: 'in', max: 240, width: 44 },
              { k: 'sheetLengthIn', label: '×', unit: 'in', max: 240, width: 44 },
            ]}
          />
        )}
        <Fields role="underlayment" value={rf.underlayment ?? ({ enabled: false } as NonNullable<RoofingDesign['underlayment']>)} onSave={(v) => set({ underlayment: v })} fields={[{ k: 'enabled', label: 'Underlayment', check: true }, { k: 'rollSf', label: 'Roll', unit: 'sf net', max: 10000 }]} />
        {membrane && (
          <Fields
            role="membrane"
            value={rf.membrane ?? ({} as NonNullable<RoofingDesign['membrane']>)}
            onSave={(v) => set({ membrane: v })}
            fields={[
              { k: 'attachment', label: 'Attached', options: MEMBRANE_ATTACHMENTS },
              { k: 'rollWidthFt', label: 'Roll', unit: 'ft', max: 50, width: 44 },
              { k: 'rollLengthFt', label: '×', unit: 'ft', max: 500, width: 48 },
              { k: 'sideLapIn', label: 'Side lap', unit: 'in', max: 24, width: 40 },
              { k: 'endLapIn', label: 'End lap', unit: 'in', max: 24, width: 40 },
              ...((rf.membrane?.attachment ?? 'mechanical') === 'mechanical' ? [{ k: 'fastenersPerSquare' as const, label: 'Fasteners/100 sf', max: 200, width: 44 }] : []),
              ...(rf.membrane?.attachment === 'adhered' ? [{ k: 'adhesiveSfGal' as const, label: 'Adhesive', unit: 'sf/gal', max: 2000 }] : []),
              ...(rf.membrane?.attachment === 'ballasted' ? [{ k: 'ballastPsf' as const, label: 'Ballast', unit: 'lb/sf', max: 100 }] : []),
              { k: 'wallFlashingIn', label: 'Up walls', unit: 'in', max: 120, width: 40 },
            ]}
          />
        )}
        {metal && (
          <Fields
            role="panel"
            value={rf.panel ?? ({} as NonNullable<RoofingDesign['panel']>)}
            onSave={(v) => set({ panel: v })}
            fields={[
              { k: 'coverageWidthIn', label: 'Panel coverage', unit: 'in', max: 48, width: 44 },
              { k: 'clipSpacingIn', label: 'Clips every', unit: 'in', max: 120, width: 44 },
              { k: 'fastenersPerClip', label: 'Fasteners/clip', step: 1, max: 10, width: 40 },
            ]}
          />
        )}
        {rf.system === 'container-upgrade' && (
          <Fields
            role="coating"
            value={rf.coating ?? ({} as NonNullable<RoofingDesign['coating']>)}
            onSave={(v) => set({ coating: v })}
            fields={[
              { k: 'coverageSfGal', label: 'Roof coating coverage', unit: 'sf/gal', max: 2000 },
              { k: 'coats', label: 'Coats', step: 1, max: 6, width: 40 },
            ]}
          />
        )}
        <Fields
          role="edge"
          value={rf.edge ?? ({} as NonNullable<RoofingDesign['edge']>)}
          onSave={(v) => set({ edge: v })}
          fields={[
            { k: 'pieceFt', label: 'Edge metal pieces', unit: 'ft', max: 100, width: 44 },
            { k: 'lapIn', label: 'Lap', unit: 'in', max: 24, width: 40 },
            { k: 'fastenerSpacingIn', label: 'Fasteners every', unit: 'in', max: 120, width: 44 },
          ]}
        />
      </div>

      <h3>Drainage</h3>
      <Fields
        role="gutters"
        value={rf.gutters ?? ({ enabled: false } as NonNullable<RoofingDesign['gutters']>)}
        onSave={(v) => set({ gutters: v })}
        fields={[
          { k: 'enabled', label: 'Gutters', check: true },
          { k: 'pieceFt', label: 'Pieces', unit: 'ft', max: 100, width: 44 },
          { k: 'hangerSpacingIn', label: 'Hangers every', unit: 'in', max: 120, width: 44 },
          { k: 'maxRunPerDownspoutFt', label: 'Run per downspout', unit: 'ft', max: 500, width: 48 },
        ]}
      />
      <Fields role="drains" value={rf.drainage ?? ({ drains: 0, overflow: 'none' } as NonNullable<RoofingDesign['drainage']>)} onSave={(v) => set({ drainage: { ...v, drains: v.drains ?? 0 } })} fields={[{ k: 'drains', label: 'Roof drains', step: 1, max: 200, width: 44 }, { k: 'overflow', label: 'Overflow', options: OVERFLOWS }, { k: 'overflowCount', label: 'Overflows', step: 1, max: 200, width: 44 }]} />
      {survey.courtyards.length > 0 && (
        <div className="row" id="rf-courtyards">
          <Check id="rf-yard-covered" label="Cover the courtyards (roofed, counted as roof)" value={rf.courtyards?.covered} onSave={(v) => set({ courtyards: { ...(rf.courtyards ?? {}), covered: v } })} />{' '}
          {rf.courtyards?.covered && <Check label="Conditioned (counted as conditioned floor)" value={rf.courtyards.conditioned} onSave={(v) => set({ courtyards: { covered: true, conditioned: v } })} />}
        </div>
      )}
      <div className="row" id="rf-uplift">
        <Check label="Wind-uplift attachment engineered" value={rf.uplift?.documented} onSave={(v) => set({ uplift: { ...(rf.uplift ?? {}), documented: v } })} />{' '}
        <label>
          Reference{' '}
          <input aria-label="Uplift engineering reference" maxLength={300} defaultValue={rf.uplift?.reference ?? ''} key={`up${rf.uplift?.reference}`} onBlur={(e) => (e.target.value.trim() || undefined) !== rf.uplift?.reference && set({ uplift: patch(rf.uplift ?? { documented: false }, { reference: e.target.value.trim() || undefined }) })} />
        </label>
      </div>
      {RECORD_NOTES[record] && (
        <p className="note warn" id="rf-record">
          {RECORD_NOTES[record]}{' '}
          <button className="btn small" id="btn-rf-record" onClick={() => set({ uplift: { documented: true, ...(rf.uplift?.reference ? { reference: rf.uplift.reference } : {}) } })}>
            The document applies to the design as it is now
          </button>
        </p>
      )}
      <Fields role="labor" value={rf.labor ?? {}} onSave={(v) => set({ labor: v })} fields={[{ k: 'sfPerCrewHour', label: 'Installation rate', unit: 'sf / crew-hour', max: 100000, width: 56 }, { k: 'crewSize', label: 'Crew', unit: 'people', step: 1, max: 50, width: 40 }]}>
        <span className="fine">Labor (from the roofer or your records): </span>
      </Fields>

      <h3>Roof openings</h3>
      <div id="rf-openings">
        {Object.values(rf.openings).map((o) => (
          <OpeningRow key={o.id} o={o} containers={containers} name={name} onSave={(n) => run(setRoofOpening(n))} onRemove={() => run(removeRoofOpening(o.id))} />
        ))}
      </div>
      {containers.length > 0 && (
        <button className="btn small" id="btn-rf-add-opening" onClick={() => run(addRoofOpening(containers[0]!).mutation)}>
          + Roof opening
        </button>
      )}
      <p className="fine">Labor and installed prices: rates per square foot, linear foot or item in the rate library.</p>
    </div>
  );
}

function OpeningRow({ o, containers, name, onSave, onRemove }: { o: RoofOpening; containers: string[]; name: (id: string) => string; onSave: (o: RoofOpening) => void; onRemove: () => void }) {
  return (
    <Fields<RoofOpening> value={o} onSave={onSave} role="opening" fields={[{ k: 'kind', label: 'Kind', options: ROOF_OPENING_KINDS, labels: ROOF_OPENING_LABELS }, { k: 'count', label: 'Count', step: 1, max: 500, width: 40 }, { k: 'widthIn', label: 'Size', unit: 'in', max: 600, width: 44 }, { k: 'lengthIn', label: '×', unit: 'in', max: 600, width: 44 }]}>
      <Sel label="On" value={o.containerId} options={containers} labels={Object.fromEntries(containers.map((c) => [c, name(c)]))} onSave={(v) => v && onSave({ ...o, containerId: v })} />{' '}
      <button className="btn small" aria-label="Remove roof opening" onClick={onRemove}>
        ×
      </button>{' '}
    </Fields>
  );
}

export type { RoofingDesign };
