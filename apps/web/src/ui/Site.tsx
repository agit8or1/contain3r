/**
 * Building site (blueprint directive §6): what is known about the place, and who said it. The
 * program looks nothing up and derives no size from it. Every edit is one undo step.
 */
import { useState } from 'react';
import { CONDITIONS, CONDITION_GROUPS, CONDITION_IDS, CONDITION_SOURCES, CONDITION_SOURCE_LABELS, conditionDef, conditionProblems, type Condition, type ConditionGroup, type ConditionId } from '@contain3r/model/v4';
import { setCondition } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

export function SiteSection() {
  const ed = useEditor();
  const c = useStore().doc.conditions ?? {};
  const [err, setErr] = useState<string | null>(null);
  const save = (id: ConditionId, v: Condition | null) => {
    const r = ed.run(setCondition(id, v));
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const entered = CONDITION_IDS.filter((id) => c[id]).length;
  const problems = conditionProblems(c);
  return (
    <div className="section" id="site-conditions">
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
      {problems.map((p) => (
        <div className="note warn" key={p}>
          {p}
        </div>
      ))}
      {(Object.keys(CONDITION_GROUPS) as ConditionGroup[]).map((g) => (
        <details key={g} data-group={g} open={g === 'place'}>
          <summary>{CONDITION_GROUPS[g]}</summary>
          {CONDITION_IDS.filter((id) => CONDITIONS[id].group === g).map((id) => (
            <Row key={id} id={id} c={c[id]} save={save} />
          ))}
        </details>
      ))}
    </div>
  );
}

function Row({ id, c, save }: { id: ConditionId; c: Condition | undefined; save(id: ConditionId, v: Condition | null): void }) {
  const d = conditionDef(id);
  const put = (value: string | number | null) => {
    if (value === (c?.value ?? null)) return;
    // a new value is not what the old source said
    save(id, value === null ? null : { value, source: 'own' });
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
              if (v !== (c.reference ?? '')) save(id, { value: c.value, source: c.source, ...(v ? { reference: v } : {}) });
            }}
          />
        </div>
      )}
    </div>
  );
}
