/**
 * Product requirements for one takeoff item (material matching): numeric specification ranges
 * from the item's catalog categories, certifications, and the weakest verification level
 * accepted. Saved in the design as an undoable edit; products whose data is missing or weakly
 * sourced never meet a requirement.
 */
import { useState } from 'react';
import { CATEGORIES, CERT_SCHEMES, SPEC_KEYS, UNITS, UNIT_KEYS, isSpecKey } from '@contain3r/catalog';
import type { MaterialRequirement } from '@contain3r/model/v4';

type Range = MaterialRequirement['ranges'][number];
const LEVELS: [NonNullable<MaterialRequirement['minLevel']>, string][] = [
  ['user', 'user-entered data sheets or better'],
  ['imported', 'imported catalog data or better'],
  ['verified-supplier', 'verified supplier data or better'],
  ['verified-manufacturer', 'verified manufacturer data only'],
];

const specDef = (k: string) =>
  isSpecKey(k) ? (SPEC_KEYS[k] as { type: string; dimension?: string; label: string }) : null;
const unitsFor = (k: string) => {
  const d = specDef(k)?.dimension;
  return d ? UNIT_KEYS.filter((u) => UNITS[u].dimension === d) : [];
};
const defaultUnit = (k: string) => {
  const us = unitsFor(k);
  return us.includes('in' as never) ? 'in' : us[0];
};

/** Numeric specification keys of the given categories, in category order. */
export function numericKeysFor(categories: readonly string[]): string[] {
  const out: string[] = [];
  for (const c of categories) {
    const [t, l] = c.split('/');
    for (const k of CATEGORIES[t!]?.leaves[l!]?.keys ?? [])
      if (specDef(k)?.type === 'number' && !out.includes(k)) out.push(k);
  }
  return out;
}

/** Text specification keys of the given categories (for exact-value requirements). */
export function textKeysFor(categories: readonly string[]): string[] {
  const out: string[] = [];
  for (const c of categories) {
    const [t, l] = c.split('/');
    for (const k of CATEGORIES[t!]?.leaves[l!]?.keys ?? [])
      if (specDef(k)?.type === 'string' && !out.includes(k)) out.push(k);
  }
  return out;
}

/** "thickness ≥ 0.625 in, fire-rating-minutes ≥ 60, ul-listing; user data or better — why" */
export function requirementText(r: MaterialRequirement): string {
  const rg = r.ranges.map((x) => {
    const u = x.unit ? ` ${x.unit}` : '';
    const name = specDef(x.key)?.label ?? x.key;
    return x.min !== undefined && x.max !== undefined
      ? `${name} ${x.min}–${x.max}${u}`
      : x.min !== undefined
        ? `${name} ≥ ${x.min}${u}`
        : `${name} ≤ ${x.max}${u}`;
  });
  const eq = r.equals.map((e) => `${specDef(e.key)?.label ?? e.key} = ${String(e.value)}`);
  const parts = [...rg, ...eq, ...r.certifications.map((c) => c.scheme)];
  return `${parts.join(', ')}${r.minLevel && r.minLevel !== 'user' ? `; ${LEVELS.find(([k]) => k === r.minLevel)?.[1]}` : ''}${r.why ? ` — ${r.why}` : ''}`;
}

export function RequirementEditor({
  categories,
  value,
  onSave,
  onRemove,
  onCancel,
}: {
  categories: readonly string[];
  value: MaterialRequirement | null;
  onSave: (r: MaterialRequirement) => string | null;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const keys = numericKeysFor(categories);
  const textKeys = textKeysFor(categories);
  const [equals, setEquals] = useState<{ key: string; value: string }[]>(
    (value?.equals ?? []).map((e) => ({ key: e.key, value: String(e.value) })),
  );
  const [ranges, setRanges] = useState<{ key: string; min: string; max: string; unit?: string }[]>(
    (value?.ranges ?? []).map((r) => ({
      key: r.key,
      min: r.min === undefined ? '' : String(r.min),
      max: r.max === undefined ? '' : String(r.max),
      ...(r.unit ? { unit: r.unit } : {}),
    })),
  );
  const [certs, setCerts] = useState<string[]>((value?.certifications ?? []).map((c) => c.scheme));
  const [minLevel, setMinLevel] = useState<NonNullable<MaterialRequirement['minLevel']>>(value?.minLevel ?? 'user');
  const [why, setWhy] = useState(value?.why ?? '');
  const [err, setErr] = useState<string | null>(null);
  const add = () => {
    const k = keys.find((x) => !ranges.some((r) => r.key === x)) ?? keys[0];
    if (k) setRanges([...ranges, { key: k, min: '', max: '', ...(defaultUnit(k) ? { unit: defaultUnit(k)! } : {}) }]);
  };
  const save = () => {
    const out: Range[] = [];
    for (const r of ranges) {
      const min = r.min.trim() === '' ? undefined : Number(r.min);
      const max = r.max.trim() === '' ? undefined : Number(r.max);
      if ([min, max].some((x) => x !== undefined && !Number.isFinite(x)))
        return setErr(`${specDef(r.key)?.label ?? r.key}: enter numbers.`);
      out.push({
        key: r.key,
        ...(min !== undefined ? { min } : {}),
        ...(max !== undefined ? { max } : {}),
        ...(r.unit ? { unit: r.unit } : {}),
      });
    }
    const e = onSave({
      ranges: out,
      equals: value?.equals ?? [],
      certifications: certs.map((scheme) => ({ scheme })),
      minLevel,
      ...(why.trim() ? { why: why.trim().slice(0, 300) } : {}),
    });
    setErr(e);
  };
  return (
    <div className="price-form" data-role="requirement-editor">
      {ranges.map((r, i) => (
        <div className="row" key={i} data-range={r.key}>
          <select
            className="input"
            aria-label="Specification"
            value={r.key}
            onChange={(e) => {
              const k = e.target.value;
              const u = defaultUnit(k);
              setRanges(
                ranges.map((x, j) => (j === i ? { key: k, min: x.min, max: x.max, ...(u ? { unit: u } : {}) } : x)),
              );
            }}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {specDef(k)?.label ?? k}
              </option>
            ))}
          </select>
          <input
            className="input"
            aria-label="Minimum"
            placeholder="min"
            inputMode="decimal"
            style={{ width: '5em' }}
            value={r.min}
            onChange={(e) => setRanges(ranges.map((x, j) => (j === i ? { ...x, min: e.target.value } : x)))}
          />
          <input
            className="input"
            aria-label="Maximum"
            placeholder="max"
            inputMode="decimal"
            style={{ width: '5em' }}
            value={r.max}
            onChange={(e) => setRanges(ranges.map((x, j) => (j === i ? { ...x, max: e.target.value } : x)))}
          />
          {unitsFor(r.key).length > 0 && (
            <select
              className="input"
              aria-label="Unit"
              value={r.unit}
              onChange={(e) => setRanges(ranges.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}
            >
              {unitsFor(r.key).map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
          <button
            className="btn small ghost"
            aria-label={`Remove ${r.key}`}
            onClick={() => setRanges(ranges.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </div>
      ))}
      {keys.length > 0 ? (
        <button className="btn small ghost" data-action="add-range" onClick={add}>
          + Specification
        </button>
      ) : (
        <p className="fine">
          The catalog category of this item has no numeric specifications; certifications can still be required.
        </p>
      )}
      {equals.map((q, i) => (
        <div className="row" key={`eq${i}`} data-equals={q.key}>
          <select
            className="input"
            aria-label="Exact specification"
            value={q.key}
            onChange={(e) => setEquals(equals.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))}
          >
            {textKeys.map((k) => (
              <option key={k} value={k}>
                {specDef(k)?.label ?? k}
              </option>
            ))}
          </select>
          <span className="fine">is</span>
          <input
            className="input"
            aria-label="Exact value"
            placeholder="e.g. galvanized steel"
            value={q.value}
            maxLength={200}
            onChange={(e) => setEquals(equals.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
          />
          <button
            className="btn small ghost"
            aria-label={`Remove ${q.key}`}
            onClick={() => setEquals(equals.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </div>
      ))}
      {textKeys.length > 0 && (
        <button
          className="btn small ghost"
          data-action="add-equals"
          onClick={() =>
            setEquals([
              ...equals,
              { key: textKeys.find((k) => !equals.some((q) => q.key === k)) ?? textKeys[0]!, value: '' },
            ])
          }
        >
          + Exact value
        </button>
      )}
      <details>
        <summary className="fine">Certifications ({certs.length})</summary>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {CERT_SCHEMES.filter((c) => c !== 'other').map((c) => (
            <label key={c} className="check fine">
              <input
                type="checkbox"
                checked={certs.includes(c)}
                onChange={(e) => setCerts(e.target.checked ? [...certs, c] : certs.filter((x) => x !== c))}
              />{' '}
              {c}
            </label>
          ))}
        </div>
      </details>
      <label className="fine">
        Accept data from{' '}
        <select
          className="input"
          aria-label="Weakest accepted data"
          value={minLevel}
          onChange={(e) => setMinLevel(e.target.value as typeof minLevel)}
        >
          {LEVELS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <input
        className="input"
        aria-label="Reason"
        placeholder="why (optional), e.g. Type X at the unit separation"
        value={why}
        maxLength={300}
        onChange={(e) => setWhy(e.target.value)}
      />
      <div className="row">
        <button className="btn small primary" data-action="save-requirement" onClick={save}>
          Save requirements
        </button>
        {value && (
          <button className="btn small ghost" data-action="remove-requirement" onClick={onRemove}>
            Remove requirements
          </button>
        )}
        <button className="btn small ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
    </div>
  );
}
