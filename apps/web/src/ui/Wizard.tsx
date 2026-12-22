/**
 * Design wizard (owner requests 2026-12-21): choose storeys, container size, bedrooms, bathrooms,
 * rooms, decks, landscaping and a style; the wizard builds a furnished design
 * (packages/model/src/v4/wizard.ts) and opens it as a new project. In the on-demand wizard script (scripts/build-web.mjs).
 */
import { useState } from 'react';
import { WIZARD_DEFAULTS, WIZARD_LENGTHS, WIZARD_LIMITS, WIZARD_STYLES, wizardContainerCounts, wizardDesign, wizardPlan, type WizardLength, type WizardOptions, type WizardStyle } from '@contain3r/model/v4';
import { useEditor, useStore } from './hooks';

const range = ([lo, hi]: readonly [number, number]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

export function WizardContent() {
  const ed = useEditor();
  const metric = useStore().doc.units === 'metric';
  const [o, setO] = useState<WizardOptions>({ ...WIZARD_DEFAULTS, name: '' });
  const set = (p: Partial<WizardOptions>) => setO((x) => ({ ...x, ...p }));
  const plan = wizardPlan(o);
  const auto = wizardPlan({ ...o, containers: null }).containers;
  const counts = wizardContainerCounts(o);
  // a chosen number stays as it is; when it cannot hold the rooms, say so instead of changing it
  const chosen = o.containers;
  const fits = chosen === null || counts.includes(chosen);
  const instead = counts.find((n) => chosen !== null && n >= chosen) ?? counts.at(-1)!;
  const check = (k: 'study' | 'laundry' | 'porch' | 'rearDeck' | 'landscaping' | 'highCube', text: string) => (
    <label>
      <input type="checkbox" id={`wizard-${k}`} checked={o[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {text}
    </label>
  );
  return (
    <>
      <p className="fine">
        A furnished home of containers joined side by side (20′ containers in pairs end to end): kitchen and living room at the front door, then a room at each end of
        every further row off a hall through their middles; with more containers than the rooms need, a sitting room and open space; on two or three storeys, interior stairs, with the bedrooms and bathrooms upstairs. It opens as a new project
        to edit like any other; your current project stays saved. Joins, stacking, stairs and decks are drawings, not engineered designs.
      </p>
      <div className="row wrap">
        <label>
          Name{' '}
          <input id="wizard-name" value={o.name} placeholder={`${o.bedrooms}-bedroom home`} onChange={(e) => set({ name: e.target.value })} />
        </label>
      </div>
      <div className="row wrap">
        <label>
          Storeys{' '}
          <select id="wizard-storeys" value={o.storeys} onChange={(e) => set({ storeys: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.storeys).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>{' '}
        <label>
          Container length{' '}
          <select id="wizard-length" value={o.length} onChange={(e) => set({ length: Number(e.target.value) as WizardLength })}>
            {WIZARD_LENGTHS.map((n) => (
              <option key={n} value={n}>
                {n}′{n === 20 ? ' (in pairs)' : ''}
              </option>
            ))}
          </select>
        </label>{' '}
        <label title="All floors together. With more than the rooms need, spare space becomes a sitting room and open space">
          How many containers{' '}
          <select id="wizard-containers" value={chosen ?? ''} onChange={(e) => set({ containers: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Automatic ({auto})</option>
            {!fits && <option value={chosen}>{chosen} (does not fit)</option>}
            {counts.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>{' '}
        {check('highCube', 'High cube (9′6″)')}
      </div>
      <div className="row wrap">
        <label>
          Bedrooms{' '}
          <select id="wizard-bedrooms" value={o.bedrooms} onChange={(e) => set({ bedrooms: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.bedrooms).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>{' '}
        <label title="The first is a full bathroom with a bathtub; the others are shower rooms">
          Bathrooms{' '}
          <select id="wizard-bathrooms" value={o.bathrooms} onChange={(e) => set({ bathrooms: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.bathrooms).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row wrap">
        {check('study', 'Study')} {check('laundry', 'Laundry room')} {check('porch', 'Front porch deck')} {check('rearDeck', 'Rear deck')} {check('landscaping', 'Landscaping')}
      </div>
      <div className="row wrap">
        <label>
          Style{' '}
          <select id="wizard-style" value={o.style} onChange={(e) => set({ style: e.target.value as WizardStyle })}>
            {(Object.keys(WIZARD_STYLES) as WizardStyle[]).map((s) => (
              <option key={s} value={s}>
                {WIZARD_STYLES[s].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!fits && (
        <p id="wizard-containers-misfit" role="alert">
          {chosen} containers cannot be used with these choices: they need {counts[0]} to {counts.at(-1)}
          {o.length === 20 ? ', in pairs' : ''}. Change the rooms or storeys, or{' '}
          <button className="btn" id="btn-wizard-use-count" onClick={() => set({ containers: instead })}>
            Use {instead} containers
          </button>
        </p>
      )}
      <p id="wizard-plan" hidden={!fits}>
        <strong>
          {plan.containers} containers ({o.storeys === 1 ? 'one storey' : `${o.storeys} storeys`}), about {metric ? `${plan.areaM2} m²` : `${plan.areaSf.toLocaleString('en-US')} sf`}
        </strong>{' '}
        <span className="fine">(outside dimensions): {plan.rooms.join(', ')}.</span>
      </p>
      <div className="actions">
        <button className="btn" onClick={() => ed.setUi({ modal: null })}>
          Cancel
        </button>
        <button className="btn primary" id="btn-wizard-create" disabled={!fits} onClick={() => void ed.openNewDesign(wizardDesign(o), `Created: ${plan.containers} containers`)}>
          Create design
        </button>
      </div>
    </>
  );
}
