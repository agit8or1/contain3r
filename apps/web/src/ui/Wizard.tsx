/**
 * Design wizard (owner requests 2026-12-21 and 22): choose a layout, storeys, container size and number,
 * bedrooms and bathrooms and the kind of each, other rooms, decks, landscaping and a style; the wizard builds a furnished design
 * (packages/model/src/v4/wizard.ts) and opens it as a new project. In the on-demand wizard script (scripts/build-web.mjs).
 */
import { useMemo, useState } from 'react';
import {
  BATHROOM_TYPES,
  BEDROOM_TYPES,
  DESIGN_TYPES,
  WIZARD_DEFAULTS,
  WIZARD_LAYOUTS,
  WIZARD_LENGTHS,
  WIZARD_LIMITS,
  WIZARD_STYLES,
  wizardContainerCounts,
  wizardDesign,
  wizardPlan,
  wizardRoomTypes,
  type BathroomType,
  type BedroomType,
  type DesignType,
  type WizardLayout,
  type WizardLength,
  type WizardOptions,
  type WizardStyle,
} from '@contain3r/model/v4';
import { useEditor, useStore } from './hooks';
import { FloorSketch, LayoutDiagram } from './WizardSketch';

const range = ([lo, hi]: readonly [number, number]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

export function WizardContent() {
  const ed = useEditor();
  const metric = useStore().doc.units === 'metric';
  const [o, setO] = useState<WizardOptions>({ ...WIZARD_DEFAULTS, name: '' });
  const set = (p: Partial<WizardOptions>) => setO((x) => ({ ...x, ...p }));
  const plan = wizardPlan(o);
  const auto = wizardPlan({ ...o, containers: null }).containers;
  const counts = useMemo(() => wizardContainerCounts(o), [o]);
  const kinds = wizardRoomTypes(o);
  // no number of containers holds these rooms in this layout
  const none = counts.length === 0;
  // a chosen number stays as it is; when it cannot hold the rooms, say so instead of changing it
  const chosen = o.containers;
  const fits = !none && (chosen === null || counts.includes(chosen));
  const instead = counts.find((n) => chosen !== null && n >= chosen) ?? counts.at(-1)!;
  const design = useMemo(() => (fits ? wizardDesign(o) : null), [o, fits]);
  const setKind = (k: 'bedroomTypes' | 'bathroomTypes', i: number, v: string) => {
    const next = [...(o[k] as string[])];
    while (next.length <= i) next.push('auto');
    next[i] = v;
    set({ [k]: next } as Partial<WizardOptions>);
  };
  const tiny = o.type === 'tiny';
  const side = o.layout === 'side';
  /** containers side by side, by their whole length or up to the hall */
  const bigSize = (n: number, whole: boolean) => {
    const [w, l] = [8 * n, whole ? o.length : Math.round(o.length === 20 ? 14 : (o.length - 12) / 2)];
    return metric ? `${n} containers wide, ${(w * 0.3048).toFixed(1)} × ${(l * 0.3048).toFixed(1)} m` : `${n} containers wide, ${w}′ × ${l}′`;
  };
  const check = (k: 'study' | 'laundry' | 'roofTerrace' | 'porch' | 'rearDeck' | 'landscaping' | 'highCube', text: string) => (
    <label>
      <input type="checkbox" id={`wizard-${k}`} checked={o[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {text}
    </label>
  );
  return (
    <>
      <p className="fine">
        A furnished home from the choices below, opened as a new project to edit like any other; your current project stays saved. Joins, stacking, stairs and decks are
        drawings, not engineered designs.
      </p>
      <div className="row wrap">
        <label>
          Name{' '}
          <input id="wizard-name" value={o.name} placeholder={`${o.bedrooms}-bedroom home`} onChange={(e) => set({ name: e.target.value })} />
        </label>
      </div>
      <div className="row wrap">
        <label>
          Design type{' '}
          <select id="wizard-type" value={o.type} onChange={(e) => set({ type: e.target.value as DesignType, containers: null })}>
            {(Object.keys(DESIGN_TYPES) as DesignType[]).map((t) => (
              <option key={t} value={t}>
                {DESIGN_TYPES[t].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="fine">{DESIGN_TYPES[o.type].about}</p>
      <fieldset className="wizard-layouts" id="wizard-layouts" hidden={tiny}>
        <legend>Layout</legend>
        {(Object.keys(WIZARD_LAYOUTS) as WizardLayout[]).map((k) => (
          <label key={k} title={WIZARD_LAYOUTS[k].about} className={o.layout === k ? 'on' : ''}>
            <input type="radio" name="wizard-layout" value={k} checked={o.layout === k} onChange={() => set({ layout: k })} />
            <LayoutDiagram layout={k} />
            {WIZARD_LAYOUTS[k].label}
          </label>
        ))}
      </fieldset>
      {!tiny && <p className="fine">{WIZARD_LAYOUTS[o.layout].about}</p>}
      <div className="row wrap">
        <label hidden={tiny}>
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
        <label hidden={tiny} title="All floors and buildings together. With more than the rooms need, spare space becomes a sitting room and open areas">
          How many containers{' '}
          <select id="wizard-containers" value={chosen ?? ''} onChange={(e) => set({ containers: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Automatic{none ? '' : ` (${auto})`}</option>
            {chosen !== null && !fits && <option value={chosen}>{chosen} (does not fit)</option>}
            {counts.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>{' '}
        {check('highCube', 'High cube (9′6″)')}
      </div>
      <div className="row wrap" hidden={tiny}>
        <label>
          Bedrooms{' '}
          <select id="wizard-bedrooms" value={o.bedrooms} onChange={(e) => set({ bedrooms: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.bedrooms).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>{' '}
        <label>
          Bathrooms{' '}
          <select id="wizard-bathrooms" value={o.bathrooms} onChange={(e) => set({ bathrooms: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.bathrooms).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="wizard-kinds">
        {kinds.bedrooms.slice(0, tiny ? 1 : undefined).map((now, i) => (
          <label key={`bed${i}`}>
            {tiny ? 'Bed' : i === 0 ? 'Main bedroom' : `Bedroom ${i + 1}`}{' '}
            <select id={`wizard-bedroom-${i + 1}`} value={o.bedroomTypes[i] ?? 'auto'} onChange={(e) => setKind('bedroomTypes', i, e.target.value)}>
              <option value="auto">Automatic{(o.bedroomTypes[i] ?? 'auto') === 'auto' ? `: ${BEDROOM_TYPES[now].label.toLowerCase()}` : ''}</option>
              {(Object.keys(BEDROOM_TYPES) as BedroomType[]).map((t) => (
                <option key={t} value={t}>
                  {BEDROOM_TYPES[t].label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {kinds.bathrooms.slice(0, tiny ? 1 : undefined).map((now, i) => (
          <label key={`bath${i}`}>
            Bathroom {i + 1}{' '}
            <select id={`wizard-bathroom-${i + 1}`} value={o.bathroomTypes[i] ?? 'auto'} onChange={(e) => setKind('bathroomTypes', i, e.target.value)}>
              <option value="auto">Automatic{(o.bathroomTypes[i] ?? 'auto') === 'auto' ? `: ${BATHROOM_TYPES[now].label.toLowerCase()}` : ''}</option>
              {(Object.keys(BATHROOM_TYPES) as BathroomType[]).map((t) => (
                <option key={t} value={t}>
                  {BATHROOM_TYPES[t].label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {tiny && o.length === 20 && (
        <p className="fine">A 20′ container has room for a shower room or half bath, and no desk.</p>
      )}
      {kinds.bathrooms.slice(0, tiny ? 1 : undefined).every((t) => t === 'half') && (
        <p className="fine" id="wizard-no-shower">
          No bathtub or shower: every bathroom is a half bath.
        </p>
      )}
      {!tiny && (
        <fieldset id="wizard-open-spaces">
          <legend>Large open spaces</legend>
          <label className="line">
            Living room{' '}
            <select id="wizard-living" value={o.living} onChange={(e) => set({ living: Number(e.target.value) })}>
              <option value={1}>Standard</option>
              {side ? (
                range([2, WIZARD_LIMITS.living[1]]).map((n) => (
                  <option key={n} value={n}>
                    Large, open to the kitchen: {bigSize(n, true)}
                  </option>
                ))
              ) : (
                <option value={2}>Standard, and a large open family room</option>
              )}
            </select>
          </label>
          {(['theater', 'openRoom'] as const).map((k) => (
            <label key={k} className="line">
              {k === 'theater' ? 'Home theater' : 'Empty open room (gym, games, studio)'}{' '}
              <select id={`wizard-${k}`} value={o[k]} onChange={(e) => set({ [k]: Number(e.target.value) })}>
                <option value={0}>None</option>
                {side ? (
                  range(WIZARD_LIMITS[k]).map((n) => (
                    <option key={n} value={n}>
                      {bigSize(n, false)}
                    </option>
                  ))
                ) : (
                  <option value={2}>One, in its own part of a container</option>
                )}
              </select>
            </label>
          ))}
          {side && <p className="fine">Sizes are the outside of the containers. Removing the walls between them needs beams designed by an engineer; the estimate lists them.</p>}
        </fieldset>
      )}
      <div className="row wrap">
        {!tiny && check('study', 'Study')} {!tiny && check('laundry', 'Laundry room')} {check('porch', 'Front porch deck')} {check('rearDeck', o.layout === 'side' || o.layout === 'line' ? 'Rear deck' : 'Courtyard deck')} {!tiny && o.layout === 'side' && o.storeys > 1 && check('roofTerrace', 'Roof terrace')} {check('landscaping', 'Landscaping')}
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
      {none && (
        <p id="wizard-layout-misfit" role="alert">
          These rooms do not fit this layout. Choose fewer rooms, {o.storeys < 3 ? 'another storey, ' : ''}
          {o.length === 45 ? '' : 'longer containers, '}another layout, or{' '}
          <button className="btn" id="btn-wizard-side" onClick={() => set({ layout: 'side', containers: null })}>
            Build it side by side
          </button>
        </p>
      )}
      {!none && !fits && (
        <p id="wizard-containers-misfit" role="alert">
          {chosen} containers cannot be used with these choices: they need {counts.length === 1 ? counts[0] : `${counts[0]} to ${counts.at(-1)}`}
          {o.length === 20 && o.layout === 'side' && o.type === 'home' ? ', in pairs' : ''}. Change the rooms or storeys, or{' '}
          <button className="btn" id="btn-wizard-use-count" onClick={() => set({ containers: instead })}>
            Use {instead} containers
          </button>
        </p>
      )}
      <p id="wizard-plan" hidden={!fits}>
        <strong>
          {plan.containers} container{plan.containers === 1 ? '' : 's'} ({o.storeys === 1 || tiny ? 'one storey' : `${o.storeys} storeys`}), about {metric ? `${plan.areaM2} m²` : `${plan.areaSf.toLocaleString('en-US')} sf`}
        </strong>{' '}
        <span className="fine">(outside dimensions): {plan.rooms.join(', ')}.</span>
      </p>
      {design && <FloorSketch design={design} />}
      <div className="actions">
        <button className="btn" onClick={() => ed.setUi({ modal: null })}>
          Cancel
        </button>
        <button className="btn primary" id="btn-wizard-create" disabled={!design} onClick={() => design && void ed.openNewDesign(wizardDesign(o), `Created: ${plan.containers} container${plan.containers === 1 ? '' : 's'}`)}>
          Create design
        </button>
      </div>
    </>
  );
}
