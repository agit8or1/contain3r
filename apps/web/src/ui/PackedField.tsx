import { useState } from 'react';
import { formatLength, packedOf, parseLength, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { setPackedSize } from '@contain3r/editor-core';
import { useEditor } from './hooks';

const SIDES = { widthMm: 'Width', depthMm: 'Depth', heightMm: 'Height' } as const;
type Side = keyof typeof SIDES;
const EMPTY: Record<Side, string> = { widthMm: '', depthMm: '', heightMm: '' };

/** The size a thing comes in, box included: the delivery check carries this in place of the size of the library. */
export function PackedField({ e, doc }: { e: FurnitureEntity; doc: Design }) {
  const ed = useEditor();
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState('');
  const unit = doc.units === 'metric' ? 'mm' : 'in';
  const has = packedOf(e);
  const save = () => {
    const [w, d, h] = (Object.keys(SIDES) as Side[]).map((k) => parseLength(f[k], unit));
    if (!w || !d || !h) return setErr('Enter all three sizes.');
    const r = ed.run(setPackedSize(e.id, { widthMm: w, depthMm: d, heightMm: h }));
    setErr(r.ok ? '' : `Not saved: ${r.error ?? 'check the sizes'}.`);
    if (r.ok) setF(EMPTY);
  };
  return (
    <details className="section" id="packed" open={!!has}>
      <summary>Size as delivered</summary>
      {has ? (
        <>
          <p className="fine" id="packed-now">
            {(Object.keys(SIDES) as Side[]).map((k) => formatLength(has[k], doc.units)).join(' × ')}. Check deliveries uses it.
          </p>
          <button type="button" className="btn small" id="packed-remove" onClick={() => ed.run(setPackedSize(e.id, null))}>
            Remove
          </button>
        </>
      ) : (
        <>
          <p className="fine">The product in its box, from its data sheet. Without it, deliveries are checked with the size of the library.</p>
          {(Object.keys(SIDES) as Side[]).map((k) => (
            <div className="field" key={k}>
              <label htmlFor={`packed-${k}`}>{`${SIDES[k]} (${unit})`}</label>
              <input id={`packed-${k}`} value={f[k]} onChange={(ev) => setF({ ...f, [k]: ev.target.value })} onKeyDown={(ev) => ev.stopPropagation()} />
            </div>
          ))}
          {err && <div className="note bad" id="packed-error">{err}</div>}
          <button type="button" className="btn small" id="packed-save" onClick={save}>
            Save
          </button>
        </>
      )}
    </details>
  );
}
