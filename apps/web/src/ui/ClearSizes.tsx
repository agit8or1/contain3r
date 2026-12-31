import { Fragment, useEffect, useState } from 'react';
import { UNIT_PAPERS, UNIT_WORKS, clearOf, formatArea, formatLength, parseLength, type Design, type OpeningEntity, type UnitPaper, type UnitWorks } from '@contain3r/model/v4';
import { setOpeningClear } from '@contain3r/editor-core';
import { useEditor } from './hooks';

const SF = 92903.04;
const EMPTY = { width: '', height: '', from: '', glass: '', air: '', works: '', safety: '', screen: '', pressure: '', impact: '', approval: '', install: '', source: '' };
const PAPERS = Object.keys(UNIT_PAPERS) as UnitPaper[];
const YES = { yes: 'Yes', no: 'No' };

/** What is clear when a window or door stands open, and its glass, typed from the maker's data sheet. */
export function ClearSizes({ e, doc }: { e: OpeningEntity; doc: Design }) {
  const ed = useEditor();
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState('');
  useEffect(() => {
    setF(EMPTY);
    setErr('');
  }, [e.id]);
  if (e.type === 'cutout') return null;
  const u = doc.units;
  const metric = u === 'metric';
  const has = clearOf(e);
  const len = (mm: number) => formatLength(mm, u);
  const field = (k: keyof typeof f, label: string) => (
    <div className="field">
      <label htmlFor={`clear-${k}`}>{label}</label>
      <input id={`clear-${k}`} value={f[k]} onChange={(ev) => setF({ ...f, [k]: ev.target.value })} onKeyDown={(ev) => ev.stopPropagation()} />
    </div>
  );
  const choice = (k: 'works' | 'safety' | 'screen', label: string, options: Record<string, string>) => (
    <div className="field">
      <label htmlFor={`clear-${k}`}>{label}</label>
      <select id={`clear-${k}`} value={f[k]} onChange={(ev) => setF({ ...f, [k]: ev.target.value })}>
        <option value="">Not entered</option>
        {Object.entries(options).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
  const save = () => {
    const mm = (s: string) => (s.trim() ? parseLength(s, metric ? 'mm' : 'in') : undefined);
    const [w, h, from] = [mm(f.width), mm(f.height), mm(f.from)];
    const glass = f.glass.trim() ? Number(f.glass) * (metric ? 1e6 : SF) : undefined;
    const air = f.air.trim() ? Number(f.air) * (metric ? 1e6 : SF) : undefined;
    const papers = Object.fromEntries(PAPERS.flatMap((k) => (f[k].trim() ? [[k, f[k].trim()]] : [])));
    const facts = { ...(f.works ? { works: f.works as UnitWorks } : {}), ...(f.safety ? { safetyGlass: f.safety === 'yes' } : {}), ...(f.screen ? { screen: f.screen === 'yes' } : {}), ...(Object.keys(papers).length ? { papers } : {}) };
    if (w === null || h === null || from === null || (glass !== undefined && !(glass > 0)) || (air !== undefined && !(air > 0))) return setErr('Enter the numbers as printed.');
    if (w === undefined && glass === undefined && from === undefined && air === undefined && !Object.keys(facts).length) return setErr('Enter at least one thing the data sheet says.');
    const r = ed.run(setOpeningClear(e.id, { ...(w !== undefined ? { widthMm: w } : {}), ...(h !== undefined ? { heightMm: h } : {}), ...(from !== undefined ? { fromMm: from } : {}), ...(glass !== undefined ? { glassMm2: glass } : {}), ...(air !== undefined ? { airMm2: air } : {}), ...facts, source: f.source }));
    if (!r.ok) return setErr(`Not saved: ${r.error ?? 'check the sizes'}.`);
    setErr('');
    setF(EMPTY);
  };
  return (
    <details className="section" id="clear-sizes" open={!!has}>
      <summary>What its data sheet says</summary>
      {has ? (
        <>
          <p className="fine" id="clear-now">
            {[has.widthMm !== undefined && has.heightMm !== undefined ? `Opens ${len(has.widthMm)} × ${len(has.heightMm)} clear` : '', has.fromMm !== undefined ? `opening part starts ${len(has.fromMm)} above the bottom` : '', has.glassMm2 !== undefined ? `${formatArea(has.glassMm2, u)} of glass` : '', has.airMm2 !== undefined ? `${formatArea(has.airMm2, u)} opens for air` : '', has.works ? UNIT_WORKS[has.works].toLowerCase() : '', has.safetyGlass === undefined ? '' : has.safetyGlass ? 'safety glass' : 'no safety glass', has.screen === undefined ? '' : has.screen ? 'insect screen' : 'no insect screen', ...PAPERS.map((k) => (has.papers?.[k] ? `${UNIT_PAPERS[k].toLowerCase()} ${has.papers[k]}` : ''))].filter(Boolean).join(', ')}. From: {has.source}. The checks use these in place of the size of the unit.
          </p>
          <button type="button" className="btn small" id="clear-remove" onClick={() => ed.run(setOpeningClear(e.id, null))}>
            Remove
          </button>
        </>
      ) : (
        <>
          <p className="fine">{e.clear ? 'The sizes entered were for another unit and no longer count. ' : ''}As printed in the data sheet. Without them the checks know only the size of the whole unit.</p>
          {field('width', `Clear width (${metric ? 'mm' : 'in'})`)}
          {field('height', `Clear height (${metric ? 'mm' : 'in'})`)}
          {field('from', `Opening part starts above the bottom (${metric ? 'mm' : 'in'})`)}
          {field('glass', `Glass (${metric ? 'm²' : 'sq ft'})`)}
          {field('air', `Opening for air (${metric ? 'm²' : 'sq ft'})`)}
          {choice('works', 'How it opens', UNIT_WORKS)}
          {choice('safety', 'Safety glass', YES)}
          {choice('screen', 'Insect screen', YES)}
          {PAPERS.map((k) => (
            <Fragment key={k}>{field(k, `${UNIT_PAPERS[k]}, as printed`)}</Fragment>
          ))}
          {field('source', 'Source document')}
          {err && <div className="note bad" id="clear-error">{err}</div>}
          <button type="button" className="btn small" id="clear-save" onClick={save}>
            Save
          </button>
        </>
      )}
    </details>
  );
}
