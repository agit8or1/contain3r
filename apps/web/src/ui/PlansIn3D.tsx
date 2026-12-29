/** Plans side by side in 3D: small still pictures, drawn when asked for. */
import { useEffect, useRef, useState } from 'react';
import { entityRect, unionRect } from '@contain3r/geometry';
import type { Design } from '@contain3r/model/v4';
import type { PlanPart } from '../view3d/pictures';
import { loadView3D } from '../view3dLoader';

/** the pictures of these designs, one after the other, so the page stays alive between them */
function usePictures(designs: readonly Design[], w: number, h: number, part?: PlanPart) {
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState<{ of: readonly Design[]; urls: (string | null)[] }>({ of: [], urls: [] });
  const [state, setState] = useState<'idle' | 'busy' | 'none'>('idle');
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const same = got.of.length === designs.length && designs.every((d, i) => d === got.of[i]);
  const draw = async (roofless: boolean) => {
    setState('busy');
    setOpen(roofless);
    const urls: (string | null)[] = [];
    try {
      const { render3DImage } = await loadView3D();
      for (const d of designs) {
        if (!here.current) return;
        urls.push(render3DImage(d, w, h, roofless, part));
        setGot({ of: designs, urls: [...urls] });
        await new Promise((r) => setTimeout(r, 20));
      }
      setState(urls.some(Boolean) ? 'idle' : 'none');
    } catch {
      if (here.current) setState('none');
    }
  };
  return { open, same, state, draw, url: (i: number) => (same ? got.urls[i] : null) };
}
const NONE = <span className="fine" role="alert">This browser cannot draw in 3D.</span>;

/** as a row of a comparison table: the whole homes */
export function PlansIn3D({ designs, id }: { designs: readonly Design[]; id: string }) {
  const { open, same, state, draw, url } = usePictures(designs, 480, 340);
  return (
    <tr id={id}>
      <th scope="row">
        In 3D
        <div>
          <button className="btn small" id={`${id}-inside`} disabled={state === 'busy'} aria-pressed={same && open} onClick={() => void draw(true)}>
            {state === 'busy' ? 'Drawing…' : 'Inside'}
          </button>{' '}
          <button className="btn small" id={`${id}-outside`} disabled={state === 'busy'} aria-pressed={same && !open} onClick={() => void draw(false)}>
            Outside
          </button>
        </div>
        {state === 'none' && NONE}
      </th>
      {designs.map((_, i) => (
        <td key={i}>{url(i) ? <img src={url(i)!} alt={`Plan ${i + 1} in 3D${open ? ', without its roof' : ''}`} width={480} height={340} style={{ width: '100%', height: 'auto' }} /> : <span className="fine">not drawn</span>}</td>
      ))}
    </tr>
  );
}

/** where two designs differ: the floor with most of the changes, and the place on it with some room around */
export function changedPart(base: Design, next: Design, ids: Iterable<string>): PlanPart | null {
  const byFloor = new Map<string, NonNullable<ReturnType<typeof entityRect>>[]>();
  for (const id of ids)
    for (const d of [base, next]) {
      const e = d.entities[id];
      const r = e && entityRect(d, e);
      if (r) byFloor.set(e.levelId, [...(byFloor.get(e.levelId) ?? []), r]);
    }
  const most = [...byFloor].sort((a, b) => b[1].length - a[1].length)[0];
  const r = most && unionRect(most[1]);
  return r ? { levelId: most[0], rect: { minX: r.minX - 1100, minY: r.minY - 1100, maxX: r.maxX + 1100, maxY: r.maxY + 1100 } } : null;
}

/** the changed part of a home as it is and as it would be, from above, both from the same place */
export function ChangeIn3D({ base, next, part, id }: { base: Design; next: Design; part: PlanPart; id: string }) {
  const { state, same, draw, url } = usePictures([base, next], 640, 460, part);
  return (
    <div id={id}>
      <p>
        <button className="btn small" id={`btn-${id}`} disabled={state === 'busy'} aria-pressed={same} onClick={() => void draw(true)}>
          {state === 'busy' ? 'Drawing…' : 'Show the changed part in 3D'}
        </button>{' '}
        {state === 'none' && NONE}
      </p>
      {same && (
        <div className="sketch-pair">
          {['Original', 'Proposed'].map((name, i) => (
            <div key={name}>
              <b>{name}</b>
              {url(i) && <img src={url(i)!} alt={`${name}: the changed part in 3D, from above without its roof`} width={640} height={460} style={{ width: '100%', height: 'auto' }} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
