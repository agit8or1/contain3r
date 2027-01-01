/**
 * Foundation and floors (construction estimating directive §11; milestone 8). The foundation
 * system, its support points, the engineer's sizes and anchorage, each container's factory floor,
 * floor bridges across wall removals, moisture and pest protection. Without the engineer's sizes
 * the lines are gaps and the support points stand as an engineering allowance
 * (packages/engine/src/foundation.ts). Every edit is one undo step.
 */
import { useMemo, useState } from 'react';
import { counted,
  BRIDGE_LABELS,
  BRIDGE_MATERIALS,
  FLOOR_TREATMENTS,
  FLOOR_TREATMENT_LABELS,
  FOUNDATION_LABELS,
  FOUNDATION_SYSTEMS,
  PEST_LABELS,
  PEST_TREATMENTS,
  PILE_KINDS,
  RUNS,
  RUN_LABELS,
  formatArea,
  formatLength,
  type ConcreteRuns,
  type FoundationDesign,
  RECORD_NOTES,
  foundationRecord,
} from '@contain3r/model/v4';
import { clearFoundation, setFoundation, setFoundationContainer, startFoundation } from '@contain3r/editor-core';
import { foundationSurvey, foundationWarnings } from '@contain3r/engine';
import { useEditor, useStore } from './hooks';
import { Check, Fields, Num, Sel, Warnings, patch, type Field } from './designFields';

const SF = 92903.04;
const FT = 304.8;

const runFields = (name: string): Field<ConcreteRuns>[] => [
  { k: 'runs', label: name, options: RUNS, labels: RUN_LABELS },
  { k: 'widthIn', label: 'Width', unit: 'in', max: 240, width: 44 },
  { k: 'depthIn', label: 'Depth', unit: 'in', max: 240, width: 44 },
  { k: 'bars', label: 'Bars', step: 1, max: 20, width: 40 },
  { k: 'stockFt', label: 'Stock', unit: 'ft', max: 100, width: 40 },
  { k: 'lapIn', label: 'Lap', unit: 'in', max: 120, width: 40 },
];

export function FoundationSection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const fd = doc.foundation;
  const [err, setErr] = useState<string | null>(null);
  const run = (m: Parameters<typeof ed.run>[0]) => {
    const r = ed.run(m);
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const record = foundationRecord(doc);
  const survey = useMemo(() => foundationSurvey(doc), [doc]);
  const warnings = useMemo(() => foundationWarnings(doc), [doc]);
  const u = doc.units;
  const error = err && (
    <div className="note bad" role="alert">
      {err}
    </div>
  );
  if (!fd || !survey)
    return (
      <div className="section" id="foundation">
        <h2>Foundation and floors</h2>
        <p className="fine">
          Piers, footings, a slab, grade beams or piles under the containers, their support points and anchorage, floor bridges
          across wall removals, and what happens to the factory floors. Without the engineer’s sizes the support points are an
          engineering allowance; four corner supports are never assumed after structural changes.
        </p>
        <button className="btn small" id="btn-foundation-start" onClick={() => run(startFoundation())}>
          Start foundation design
        </button>{' '}
        <button className="btn small" id="btn-foundation-compare" onClick={() => ed.setUi({ modal: 'foundations' })}>
          Compare foundations…
        </button>
        {error}
      </div>
    );
  const set = (p: Parameters<typeof setFoundation>[0]) => run(setFoundation(p));
  const sys = fd.system;
  const name = (id: string) => {
    const e = doc.entities[id];
    return e?.kind === 'container' ? (e.label ?? `${e.spec} ${id.slice(0, 4)}`) : id;
  };
  const all = Object.values(doc.entities).filter((e) => e.kind === 'container');
  const ground = new Set(survey.ground.map((c) => c.id));

  return (
    <div className="section" id="foundation">
      <h2>Foundation and floors</h2>
      <div className="row">
        <Sel id="fd-system" label="System" value={sys} options={FOUNDATION_SYSTEMS} labels={FOUNDATION_LABELS} onSave={(v) => v && set({ system: v })} />{' '}
        <button className="btn small" id="btn-foundation-compare" onClick={() => ed.setUi({ modal: 'foundations' })}>
          Compare foundations…
        </button>
        <button className="btn small" id="btn-foundation-remove" onClick={() => run(clearFoundation())} title="The container assembly’s four anchor points return">
          Remove foundation design
        </button>
      </div>
      <div className="row" id="fd-engineered">
        <Check label="Engineered for this site" value={fd.engineered?.documented} onSave={(v) => set({ engineered: { ...(fd.engineered ?? {}), documented: v } })} />{' '}
        <label>
          Reference{' '}
          <input aria-label="Foundation engineering reference" maxLength={300} defaultValue={fd.engineered?.reference ?? ''} key={`fr${fd.engineered?.reference}`} onBlur={(e) => (e.target.value.trim() || undefined) !== fd.engineered?.reference && set({ engineered: patch(fd.engineered ?? { documented: false }, { reference: e.target.value.trim() || undefined }) })} />
        </label>
      </div>
      {RECORD_NOTES[record] && (
        <p className="note warn" id="fd-record">
          {RECORD_NOTES[record]}{' '}
          <button className="btn small" id="btn-fd-record" onClick={() => set({ engineered: { documented: true, ...(fd.engineered?.reference ? { reference: fd.engineered.reference } : {}) } })}>
            The document applies to the design as it is now
          </button>
        </p>
      )}
      <p className="fine" id="fd-summary">
        {counted(survey.ground.length, 'container')} on the ground: {counted(survey.supports, 'support point')} ({survey.corners} corner, {survey.intermediate} intermediate, {survey.extra} extra). Outline{' '}
        {formatLength(survey.outlineFt * FT, u)}, footprint {formatArea(survey.footSf * SF, u)}
        {sys === 'slab' ? `, slab ${formatArea(survey.slabSf * SF, u)}` : ''}.
      </p>
      {error}

      <h3>Warnings</h3>
      <Warnings id="fd-warnings" items={warnings} />

      <h3>Supports</h3>
      <div className="row" id="fd-supports">
        <Check label="Castings that meet share a support" value={fd.shareCorners} onSave={(v) => set({ shareCorners: v })} />{' '}
        <Num id="fd-intermediate" label="Intermediate per long side" step={1} max={20} width={40} value={fd.intermediatePerSide} onSave={(v) => set({ intermediatePerSide: v ?? null })} />{' '}
        <Num id="fd-extra" label="Extra supports" step={1} max={1000} width={48} value={fd.extraSupports} onSave={(v) => set({ extraSupports: v ?? null })} />
      </div>
      {(sys === 'piers' || sys === 'grade-beams') && (
        <Fields
          role="pier"
          value={fd.pier ?? ({ shape: 'round' } as NonNullable<FoundationDesign['pier']>)}
          onSave={(v) => set({ pier: v })}
          fields={[
            { k: 'shape', label: 'Piers', options: ['round', 'square'] },
            { k: 'sizeIn', label: 'Size', unit: 'in', max: 240, width: 44 },
            { k: 'depthIn', label: 'Depth', unit: 'in', max: 1200, width: 48 },
            { k: 'formTube', label: 'form tubes', check: true },
            { k: 'barsPerPier', label: 'Bars', step: 1, max: 40, width: 40 },
            { k: 'barLengthFt', label: 'Bar length', unit: 'ft', max: 100, width: 40 },
          ]}
        />
      )}
      {sys === 'continuous-footing' && <Fields role="footing" value={fd.footing ?? ({ runs: 'under-walls' } as ConcreteRuns)} onSave={(v) => set({ footing: v })} fields={runFields('Footings')} />}
      {sys === 'continuous-footing' && (
        <Fields
          role="crawlspace"
          value={fd.crawlspace ?? ({ enclosed: false } as NonNullable<FoundationDesign['crawlspace']>)}
          onSave={(v) => set({ crawlspace: v })}
          fields={[
            { k: 'enclosed', label: 'Walls on the footings close a crawlspace', check: true },
            ...(fd.crawlspace?.enclosed
              ? [
                  { k: 'wallHeightIn' as const, label: 'Walls', unit: 'in high', max: 240, width: 44 },
                  { k: 'wallThicknessIn' as const, label: '', unit: 'in thick', max: 48, width: 40 },
                  { k: 'vents' as const, label: 'Openings for air', step: 1, max: 200, width: 40 },
                  { k: 'accesses' as const, label: 'Ways in', step: 1, max: 20, width: 36 },
                ]
              : []),
          ]}
        />
      )}
      {sys === 'grade-beams' && <Fields role="grade-beam" value={fd.gradeBeam ?? ({ runs: 'outline' } as ConcreteRuns)} onSave={(v) => set({ gradeBeam: v })} fields={runFields('Grade beams')} />}
      {sys === 'slab' && (
        <Fields
          role="slab"
          value={fd.slab ?? ({ vaporRetarder: false, reinforcement: 'none' } as NonNullable<FoundationDesign['slab']>)}
          onSave={(v) => set({ slab: v })}
          fields={[
            { k: 'thicknessIn', label: 'Slab', unit: 'in', max: 48, width: 40 },
            { k: 'baseDepthIn', label: 'Base', unit: 'in', max: 48, width: 40 },
            { k: 'edgeWidthIn', label: 'Thickened edge', unit: 'in wide', max: 120, width: 40 },
            { k: 'edgeDepthIn', label: '', unit: 'in deep', max: 120, width: 40 },
            { k: 'vaporRetarder', label: 'vapor retarder', check: true },
            { k: 'vaporRollSf', label: 'Roll', unit: 'sf', max: 100000 },
            { k: 'reinforcement', label: 'Reinforcing', options: ['none', 'mesh', 'rebar'] },
            ...(fd.slab?.reinforcement === 'mesh' ? [{ k: 'meshSheetSf' as const, label: 'Mesh', unit: 'sf/sheet', max: 10000 }] : []),
            ...(fd.slab?.reinforcement === 'rebar'
              ? [
                  { k: 'rebarSpacingIn' as const, label: 'Bars every', unit: 'in', max: 120, width: 40 },
                  { k: 'stockFt' as const, label: 'Stock', unit: 'ft', max: 100, width: 40 },
                  { k: 'lapIn' as const, label: 'Lap', unit: 'in', max: 120, width: 40 },
                ]
              : []),
            { k: 'includeCourtyards', label: 'include covered, conditioned courtyards', check: true },
          ]}
        />
      )}
      {sys === 'piles' && <Fields role="pile" value={fd.pile ?? ({ kind: 'helical' } as NonNullable<FoundationDesign['pile']>)} onSave={(v) => set({ pile: v })} fields={[{ k: 'kind', label: 'Piles', options: PILE_KINDS }, { k: 'lengthFt', label: 'Length', unit: 'ft', max: 300, width: 44 }]} />}
      <Fields
        role="anchor"
        value={fd.anchor ?? ({} as NonNullable<FoundationDesign['anchor']>)}
        onSave={(v) => set({ anchor: v })}
        fields={[
          { k: 'platesPerSupport', label: 'Anchor plates/support', step: 1, max: 10, width: 36 },
          { k: 'plateWidthIn', label: 'Plate', unit: 'in', max: 120, width: 40 },
          { k: 'plateLengthIn', label: '×', unit: 'in', max: 120, width: 40 },
          { k: 'plateLbSf', label: '', unit: 'lb/sf', max: 1000, width: 44 },
          { k: 'boltsPerPlate', label: 'Bolts/plate', step: 1, max: 32, width: 36 },
          { k: 'boltDiameterIn', label: 'Bolt', unit: 'in ⌀', max: 4, width: 40 },
          { k: 'boltLengthIn', label: '', unit: 'in long', max: 120, width: 40 },
          { k: 'connection', label: 'Castings', options: ['weld', 'clamp', 'bolt-through'] },
        ]}
      />
      <div className="row">
        <Num label="Concrete waste" unit="(0–1)" max={1} width={44} value={fd.concreteWaste} onSave={(v) => set({ concreteWaste: v ?? null })} />
      </div>

      <h3>Floors</h3>
      <Fields
        role="floor"
        value={fd.floor}
        onSave={(v) => set({ floor: v })}
        fields={[
          { k: 'treatment', label: 'Factory floors', options: FLOOR_TREATMENTS, labels: FLOOR_TREATMENT_LABELS },
          ...(all.some((c) => (fd.containers[c.id]?.floor ?? fd.floor.treatment) === 'encapsulate')
            ? [
                { k: 'encapsulantSfGal' as const, label: 'Encapsulant', unit: 'sf/gal', max: 5000 },
                { k: 'encapsulantCoats' as const, label: 'Coats', step: 1, max: 6, width: 36 },
              ]
            : []),
          ...(all.some((c) => (fd.containers[c.id]?.floor ?? fd.floor.treatment) === 'replace')
            ? [
                { k: 'sheetWidthIn' as const, label: 'Sheets', unit: 'in', max: 240, width: 40 },
                { k: 'sheetLengthIn' as const, label: '×', unit: 'in', max: 240, width: 40 },
                { k: 'sheetThicknessIn' as const, label: '', unit: 'in thick', max: 6, width: 40 },
                { k: 'fastenersPerSheet' as const, label: 'Fasteners/sheet', step: 1, max: 200, width: 40 },
              ]
            : []),
        ]}
      />
      <Fields role="leveling" value={fd.floor.leveling ?? ({ enabled: false } as NonNullable<FoundationDesign['floor']['leveling']>)} onSave={(v) => set({ floor: { ...fd.floor, leveling: v } })} fields={[{ k: 'enabled', label: 'Leveling compound', check: true }, { k: 'thicknessIn', label: 'Average', unit: 'in', max: 6, width: 40 }, { k: 'bagYieldCf', label: 'Bag yield', unit: 'cf', max: 10, width: 40 }]} />
      <div id="fd-containers">
        {all.map((c) => {
          const o = fd.containers[c.id] ?? {};
          const save = (more: Partial<typeof o>) => run(setFoundationContainer(c.id, patch(o, more)));
          return (
            <div key={c.id} className="row" data-container={c.id}>
              <b>{name(c.id)}</b>{' '}
              <Sel label="Floor" value={o.floor} options={FLOOR_TREATMENTS} labels={FLOOR_TREATMENT_LABELS} blank="(project)" onSave={(v) => save({ floor: v })} />{' '}
              {ground.has(c.id) && <Num label="Intermediate per side" step={1} max={20} width={36} value={o.intermediatePerSide} onSave={(v) => save({ intermediatePerSide: v })} />}
            </div>
          );
        })}
      </div>
      <Fields role="bridges" value={fd.bridges ?? ({ enabled: false, material: 'steel-plate' } as NonNullable<FoundationDesign['bridges']>)} onSave={(v) => set({ bridges: v })} fields={[{ k: 'enabled', label: 'Floor bridges across wall removals', check: true }, { k: 'material', label: '', options: BRIDGE_MATERIALS, labels: BRIDGE_LABELS }, { k: 'widthIn', label: 'Width', unit: 'in', max: 120, width: 40 }, { k: 'plateLbSf', label: '', unit: 'lb/sf', max: 1000, width: 44 }]} />

      <h3>Moisture and pests</h3>
      <Fields role="moisture" value={fd.moisture ?? ({ groundCover: false } as NonNullable<FoundationDesign['moisture']>)} onSave={(v) => set({ moisture: v })} fields={[{ k: 'groundCover', label: 'Ground vapor cover', check: true }, { k: 'rollSf', label: 'Roll', unit: 'sf', max: 100000 }]} />
      <div className="row">
        <Sel id="fd-pest" label="Pest protection" value={fd.pest?.treatment ?? 'none'} options={PEST_TREATMENTS} labels={PEST_LABELS} onSave={(v) => v && set({ pest: { treatment: v } })} />
      </div>
      <p className="fine">Labour, equipment and installed prices: rates per cubic yard, square foot, linear foot or support in the rate library.</p>
    </div>
  );
}

export type { FoundationDesign };
