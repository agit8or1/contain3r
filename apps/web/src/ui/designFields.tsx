/**
 * Small field editors for the construction design panels (roofing, foundation): a number saved on
 * blur (empty = not entered), a checkbox, a select, and a row of fields over one sub-object.
 */
import type { ReactNode } from 'react';

const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

/** a copy with the given fields set; undefined removes a field */
export function patch<T extends object>(o: T, more: Partial<T>): T {
  const n = { ...o, ...more } as T;
  for (const k of Object.keys(more) as (keyof T)[]) if (more[k] === undefined) delete n[k];
  return n;
}

export function Num({ label, value, onSave, step = 0.01, max = 10000, unit, width = 60, id }: { label: string; value: number | undefined; onSave: (v: number | undefined) => void; step?: number; max?: number; unit?: string; width?: number; id?: string }) {
  return (
    <label title={label}>
      {label}{' '}
      <input type="number" id={id} aria-label={label} min={0} max={max} step={step} style={{ width }} defaultValue={value ?? ''} key={`${label}:${value}`} onBlur={(e) => num(e.target.value) !== value && onSave(num(e.target.value))} />
      {unit ? ` ${unit}` : ''}
    </label>
  );
}

export function Check({ label, value, onSave, id }: { label: string; value: boolean | undefined; onSave: (v: boolean) => void; id?: string }) {
  return (
    <label>
      <input type="checkbox" id={id} checked={!!value} onChange={(e) => onSave(e.target.checked)} /> {label}
    </label>
  );
}

export function Sel<T extends string>({ label, value, options, labels, onSave, id, blank }: { label: string; value: T | undefined; options: readonly T[]; labels?: Readonly<Partial<Record<T, string>>>; onSave: (v: T | undefined) => void; id?: string; blank?: string }) {
  return (
    <label>
      {label}{' '}
      <select id={id} aria-label={label} value={value ?? ''} onChange={(e) => onSave((e.target.value || undefined) as T | undefined)}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {labels?.[o] ?? o}
          </option>
        ))}
      </select>
    </label>
  );
}

export type Field<T> =
  | { k: keyof T & string; label: string; unit?: string; max?: number; step?: number; width?: number }
  | { k: keyof T & string; label: string; check: true }
  | { k: keyof T & string; label: string; options: readonly string[]; labels?: Readonly<Record<string, string>> };

/** a row of fields editing one sub-object; each change saves the whole sub-object */
export function Fields<T extends object>({ value, fields, onSave, role, children }: { value: T; fields: Field<T>[]; onSave: (v: T) => void; role?: string; children?: ReactNode }) {
  const v = value as Record<string, unknown>;
  return (
    <div className="row" data-role={role}>
      {children}
      {fields.map((f) => (
        <span key={f.k}>
          {'check' in f ? (
            <Check label={f.label} value={v[f.k] as boolean | undefined} onSave={(x) => onSave(patch(value, { [f.k]: x } as Partial<T>))} />
          ) : 'options' in f ? (
            <Sel label={f.label} value={v[f.k] as string | undefined} options={f.options} labels={f.labels} onSave={(x) => x && onSave(patch(value, { [f.k]: x } as Partial<T>))} />
          ) : (
            <Num label={f.label} unit={f.unit} max={f.max} step={f.step} width={f.width ?? 56} value={v[f.k] as number | undefined} onSave={(x) => onSave(patch(value, { [f.k]: x } as Partial<T>))} />
          )}{' '}
        </span>
      ))}
    </div>
  );
}

export function Warnings({ id, items }: { id: string; items: { code: string; severity: 'warning' | 'info'; message: string }[] }) {
  return (
    <ul className="fine" id={id}>
      {items.map((w, i) => (
        <li key={i} data-code={w.code} className={w.severity === 'warning' ? 'warn' : ''}>
          {w.message}
        </li>
      ))}
      {!items.length && <li>None.</li>}
    </ul>
  );
}
