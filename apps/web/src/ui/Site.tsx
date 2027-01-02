/**
 * Building site (blueprint directive §6): what is known about the place, and who said it. The
 * program looks nothing up and derives no size from it. Every edit is one undo step.
 */
import { useMemo, useState } from 'react';
import { CONDITIONS, CONDITION_GROUPS, CONDITION_IDS, CONDITION_SOURCES, CONDITION_SOURCE_LABELS, conditionDef, conditionFiles, conditionProblems, ENERGIES, ENERGY_USES, WATER_HEATERS, type WaterHeaterKind, type Energy, type EnergyUse, type Condition, type DocumentFile, type ConditionGroup, type ConditionId } from '@contain3r/model/v4';
import { setCondition, setEnergy, setWaterHeater } from '@contain3r/editor-core';
import { PROFILE_WORDS, placeProfile } from '@contain3r/reports';
import { ATTACH_TYPES, attachFile, openStored } from '../attach';
import { useApi } from './api';
import { useEditor, useStore } from './hooks';

export function SiteSection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const c = doc.conditions ?? {};
  const [err, setErr] = useState<string | null>(null);
  const save = (id: ConditionId, v: Condition | null) => {
    const r = ed.run(setCondition(id, v));
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const entered = CONDITION_IDS.filter((id) => c[id]).length;
  const problems = conditionProblems(c);
  const files = conditionFiles(c);
  const today = new Date().toISOString().slice(0, 10);
  const profile = useMemo(() => placeProfile(doc, today), [doc, today]);
  return (
    <div className="section" id="site-conditions">
      <h2>Electric or gas</h2>
      <p className="fine">Plans, schedules, checks and costs all follow this choice. After a change, lay out electrical again.</p>
      {(Object.keys(ENERGY_USES) as EnergyUse[]).map((u) => (
        <div className="site-row" key={u} data-energy={u}>
          <label>
            <span>{ENERGY_USES[u]}</span>
            <select
              value={doc.energy?.[u] ?? ''}
              onChange={(e) => {
                const r = ed.run(setEnergy(u, (e.target.value || null) as Energy | null));
                setErr(r.ok ? null : `Not changed: ${r.error}`);
              }}
            >
              <option value="">Not chosen</option>
              {(Object.keys(ENERGIES) as Energy[]).map((k) => (
                <option key={k} value={k}>
                  {ENERGIES[k]}
                </option>
              ))}
            </select>
          </label>
          {u === 'water' && (
            <label>
              <span>Kind of water heater</span>
              <select
                id="water-heater-kind"
                value={doc.waterHeater ?? ''}
                onChange={(e) => {
                  const r = ed.run(setWaterHeater((e.target.value || null) as WaterHeaterKind | null));
                  setErr(r.ok ? null : `Not changed: ${r.error}`);
                }}
              >
                <option value="">Not chosen</option>
                {(Object.keys(WATER_HEATERS) as WaterHeaterKind[]).map((k) => (
                  <option key={k} value={k}>
                    {WATER_HEATERS[k].label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ))}
      {doc.waterHeater && WATER_HEATERS[doc.waterHeater].open.length > 0 && (
        <p className="fine" id="water-heater-open">
          Still to settle for this kind: {WATER_HEATERS[doc.waterHeater].open.join('; ')}.
        </p>
      )}
      <h2>Building site</h2>
      <p className="fine">
        What the survey, the building department and the engineer say about the place. Contain3r looks none of it up and works out
        no size from it; it is printed with the foundation plan. {entered} of {CONDITION_IDS.length} entered.
      </p>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      <button className="btn small" id="btn-property" onClick={() => ed.setUi({ modal: 'property' })}>{doc.property ? 'Lot and site plan' : 'Draw the lot'}</button>
      {problems.map((p) => (
        <div className="note warn" key={p}>
          {p}
        </div>
      ))}
      <details id="place-profile" data-place={profile.place}>
        <summary>Who decides here, and what has to be known</summary>
        <p>{profile.text}</p>
        <ul>
          {profile.rows.map((r) => (
            <li key={r.id} data-row={r.id} data-state={r.state}>
              <b>{r.topic}:</b> {r.value || PROFILE_WORDS[r.state].toLowerCase()}. <span className="fine">It matters: {r.why}. From: {r.ask}.{r.link && <> <a href={r.link.url} target="_blank" rel="noreferrer">{r.link.title}</a></>}</span>
            </li>
          ))}
        </ul>
      </details>
      {(Object.keys(CONDITION_GROUPS) as ConditionGroup[]).map((g) => (
        <details key={g} data-group={g} open={g === 'place'}>
          <summary>{CONDITION_GROUPS[g]}</summary>
          {CONDITION_IDS.filter((id) => CONDITIONS[id].group === g).map((id) => (
            <Row key={id} id={id} c={c[id]} files={files} save={save} />
          ))}
        </details>
      ))}
    </div>
  );
}

export function Row({ id, c, files, save }: { id: ConditionId; c: Condition | undefined; files: readonly DocumentFile[]; save(id: ConditionId, v: Condition | null): void }) {
  const d = conditionDef(id);
  const ed = useEditor();
  const api = useApi();
  const [busy, setBusy] = useState<string | null>(null);
  const attach = async (file: File) => {
    try {
      const r = await attachFile(ed, api, file, setBusy);
      // the entry as it is now: it may have been changed while the file was read
      const now = ed.store.doc.conditions?.[id];
      if (now) save(id, { ...now, file: r.file });
      setBusy(r.note);
    } catch {
      setBusy('The file could not be read here.');
    }
  };
  const put = (value: string | number | null) => {
    if (value === (c?.value ?? null)) return;
    // a new value is not what the old source said
    save(id, value === null ? null : { value, source: 'own', ...(c?.file ? { file: c.file } : {}) });
  };
  return (
    <div className="site-row" data-condition={id}>
      <label>
        <span>{d.label}</span>
        {d.type === 'choice' ? (
          <select value={c?.value ?? ''} onChange={(e) => put(e.target.value || null)}>
            <option value="">Not entered</option>
            {d.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input
            type={d.type}
            {...(d.type === 'number' ? { min: d.min, max: d.max, step: d.step } : { maxLength: 300, placeholder: d.hint })}
            defaultValue={c?.value ?? ''}
            key={String(c?.value)}
            onBlur={(e) => {
              const v = e.target.value.trim();
              put(!v ? null : d.type === 'number' ? Number(v) : v);
            }}
          />
        )}
        {d.type === 'number' && <i>{d.unit}</i>}
      </label>
      {c && (
        <div className="site-source">
          <select aria-label={`${d.label}: source`} value={c.source} onChange={(e) => save(id, { ...c, source: e.target.value as Condition['source'] })}>
            {CONDITION_SOURCES.map((s) => (
              <option key={s} value={s}>
                {CONDITION_SOURCE_LABELS[s]}
              </option>
            ))}
          </select>
          <input
            aria-label={`${d.label}: document or person`}
            placeholder="Document or person"
            maxLength={300}
            defaultValue={c.reference ?? ''}
            key={`r${c.reference}`}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v !== (c.reference ?? '')) save(id, { value: c.value, source: c.source, ...(v ? { reference: v } : {}), ...(c.file ? { file: c.file } : {}) });
            }}
          />
          <select
            aria-label={`${d.label}: file`}
            value={c.file?.sha256 ?? ''}
            onChange={(e) => {
              const f = files.find((x) => x.sha256 === e.target.value);
              const next = { ...c, file: f };
              if (!f) delete next.file;
              save(id, next as Condition);
            }}
          >
            <option value="">No file attached</option>
            {files.map((f) => (
              <option key={f.sha256} value={f.sha256}>
                {f.name} ({Math.max(1, Math.round(f.bytes / 1024))} KB{f.storedId ? ', stored with the project' : ''})
              </option>
            ))}
          </select>
          <input type="file" aria-label={`${d.label}: attach a file`} accept={ATTACH_TYPES} onChange={(e) => e.target.files?.[0] && void attach(e.target.files[0])} />
          {api && c.file?.storedId && (
            <button className="btn small" onClick={() => void openStored(ed, api, c.file!)}>
              Download {c.file.name}
            </button>
          )}
          {busy && <div className="fine">{busy}</div>}
        </div>
      )}
    </div>
  );
}
