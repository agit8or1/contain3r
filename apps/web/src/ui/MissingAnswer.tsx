/**
 * An answer to one point of missing information, where the plans are made (owner request 2026-12-31). What a
 * choice settles and what it brings is worked out on a copy and said before the choice is used. The
 * program proposes none of them. Every answer is one undo step.
 */
import { useRef, useState } from 'react';
import { CLIMATES, CLIMATE_LABELS, ENERGIES, WATER_HEATERS, type WaterHeaterKind, FIRST_CONDITIONS, FOUNDATION_LABELS, FOUNDATION_SYSTEMS, PRESET_LABELS, ROOF_SYSTEMS, ROOF_SYSTEM_LABELS, conditionFiles, type Condition, type ConditionId, type Energy } from '@contain3r/model/v4';
import { chooseFoundation, setCondition, setEnergy, setWaterHeater, setInsulationOptions, setWeatherproofingOptions, startInsulation, startRoofing, startWeatherproofing, type Mutation } from '@contain3r/editor-core';
import type { AnswerEffect, Finding } from '@contain3r/reports';
import { SECTIONS } from './DesignCheckContent';
import { goToSection } from './goto';
import { useEditor, useStore } from './hooks';
import { Row } from './Site';

interface Option {
  id: string;
  label: string;
  m: Mutation;
}
/** several changes as one undo step */
const both = (label: string, ...ms: Mutation[]): Mutation => ({ label, recipe: (d) => ms.forEach((m) => m.recipe(d)) });

/** the choices for a finding, or the entries of the building site it waits for */
function ways(x: Finding, started: boolean): { ask: string; options: Option[] } | { site: readonly ConditionId[] } | null {
  switch (x.rule) {
    case 'electrical.no-circuit':
      return {
        ask: 'Water heater',
        options: [
          ...(Object.keys(ENERGIES) as Energy[]).map((id) => ({ id: id as string, label: `${ENERGIES[id]}, kind not chosen`, m: setEnergy('water', id) })),
          ...(Object.keys(WATER_HEATERS) as WaterHeaterKind[]).filter((id) => WATER_HEATERS[id].energy).map((id) => ({ id: id as string, label: WATER_HEATERS[id].label as string, m: setWaterHeater(id) })),
        ],
      };
    case 'envelope.insulation-none':
      return { ask: 'Insulation', options: (['A', 'B'] as const).map((id) => ({ id, label: PRESET_LABELS[id], m: startInsulation(id) })) };
    case 'envelope.climate':
      return { ask: 'Climate', options: CLIMATES.map((id) => ({ id, label: CLIMATE_LABELS[id], m: setInsulationOptions({ climate: id }) })) };
    case 'roof.none':
      return { ask: 'Roof', options: ROOF_SYSTEMS.map((id) => ({ id, label: ROOF_SYSTEM_LABELS[id], m: startRoofing(id) })) };
    case 'structure.foundation.none':
      return { ask: 'Foundation', options: FOUNDATION_SYSTEMS.map((id) => ({ id, label: FOUNDATION_LABELS[id], m: chooseFoundation(id) })) };
    case 'weather.none':
      return { ask: 'Weatherproofing', options: [{ id: 'start', label: 'Start with a way to seal every joint, for you to review', m: startWeatherproofing() }] };
    case 'weather.courtyard-drainage':
      return { ask: 'Courtyard', options: [{ id: 'drains', label: 'Plan drains in the courtyard', m: both('Weatherproofing: courtyard drains', ...(started ? [] : [startWeatherproofing()]), setWeatherproofingOptions({ courtyardDrainage: true })) }] };
    case 'light.facing':
      return { site: ['facingDeg'] };
    case 'weather.outfall':
      return { site: ['drainage'] };
    case 'site.open':
      return { site: FIRST_CONDITIONS.filter((id) => id !== 'facingDeg') };
    default:
      return null;
  }
}

export function MissingAnswer({ x, effect, questions }: { x: Finding; effect(m: Mutation): Promise<AnswerEffect>; questions(): void }) {
  const ed = useEditor();
  const doc = useStore().doc;
  const [pick, setPick] = useState('');
  const [would, setWould] = useState<{ of: string; doc: unknown; e: AnswerEffect } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const asked = useRef(0);
  const use = (m: Mutation) => {
    const r = ed.run(m);
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const w = ways(x, !!doc.weatherproofing);
  const error = err && (
    <div className="note bad" role="alert">
      {err}
    </div>
  );
  if (x.rule === 'structure.loads')
    return (
      <div className="answer" data-answer={x.rule}>
        <span className="fine">An engineer works these out from the place, the soil and the wind entered here. This program does not, so this point stays open.</span>{' '}
        <button className="btn small" onClick={questions}>
          Save the questions
        </button>
      </div>
    );
  if (w && 'site' in w) {
    const files = conditionFiles(doc.conditions ?? {});
    const save = (id: ConditionId, v: Condition | null) => use(setCondition(id, v));
    return (
      <div className="answer" data-answer={x.rule}>
        {w.site.map((id) => (
          <Row key={id} id={id} c={doc.conditions?.[id]} files={files} save={save} />
        ))}
        {error}
      </div>
    );
  }
  if (w) {
    const chosen = x.rule === 'electrical.no-circuit' ? (doc.waterHeater ?? doc.energy?.water) : undefined;
    const of = w.options.find((o) => o.id === pick);
    const look = async (id: string) => {
      setPick(id);
      setErr(null);
      const o = w.options.find((q) => q.id === id);
      const turn = ++asked.current;
      if (!o) return;
      try {
        const e = await effect(o.m);
        if (turn === asked.current) setWould({ of: id, doc, e });
      } catch (q) {
        if (turn === asked.current) setErr((q as Error).message);
      }
    };
    const known = would && would.of === pick && would.doc === doc ? would.e : null;
    return (
      <div className="answer" data-answer={x.rule}>
        <label>
          {w.ask}{' '}
          <select value={pick || (chosen ?? '')} onChange={(e) => void look(e.target.value)}>
            <option value="">Not chosen</option>
            {w.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {of && pick !== chosen && (
          <>
            {known ? <Effect e={known} /> : !err && <p className="fine">Working out what this changes…</p>}
            <button className="btn small primary" disabled={!known} onClick={() => use(of.m)}>
              Use this
            </button>
          </>
        )}
        {error}
      </div>
    );
  }
  const open = x.action && x.action.open in SECTIONS ? SECTIONS[x.action.open as keyof typeof SECTIONS] : null;
  return open ? (
    <div className="answer" data-answer={x.rule}>
      <button className="btn small" onClick={() => goToSection(ed, 'qty', open)}>
        {x.action!.label}
      </button>
    </div>
  ) : null;
}

const KINDS = { critical: 'will not work as drawn', warning: 'to look at', missing: 'missing information', professional: 'for a professional' } as const;
/** what a choice brings, in numbers, with the words of the checks behind them */
function Effect({ e }: { e: AnswerEffect }) {
  const rows = (Object.keys(KINDS) as (keyof typeof KINDS)[]).filter((k) => e.brings[k].length);
  return (
    <div className={`note${e.brings.critical.length ? ' bad' : ''}`} role="status" data-critical={e.brings.critical.length}>
      This settles {e.settles || 'none'} of the open points{rows.length ? ` and brings new ones: ${rows.map((k) => `${e.brings[k].length} ${KINDS[k]}`).join(', ')}.` : ' and brings no new ones.'}
      {rows.length > 0 && (
        <details>
          <summary>Which</summary>
          <ul>
            {rows.flatMap((k) => e.brings[k].map((t, i) => <li key={`${k}${i}`}>{t}</li>))}
          </ul>
        </details>
      )}
    </div>
  );
}
