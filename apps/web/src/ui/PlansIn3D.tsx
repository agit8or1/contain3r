/** Plans side by side in 3D, as a row of a comparison table: small still pictures, drawn when asked for. */
import { useEffect, useRef, useState } from 'react';
import type { Design } from '@contain3r/model/v4';
import { loadView3D } from '../view3dLoader';

export function PlansIn3D({ designs, id }: { designs: readonly Design[]; id: string }) {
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
        urls.push(render3DImage(d, 480, 340, roofless));
        setGot({ of: designs, urls: [...urls] });
        await new Promise((r) => setTimeout(r, 20)); // the page stays alive between pictures
      }
      setState(urls.some(Boolean) ? 'idle' : 'none');
    } catch {
      if (here.current) setState('none');
    }
  };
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
        {state === 'none' && <span className="fine" role="alert">This browser cannot draw in 3D.</span>}
      </th>
      {designs.map((_, i) => (
        <td key={i}>{same && got.urls[i] ? <img src={got.urls[i]!} alt={`Plan ${i + 1} in 3D${open ? ', without its roof' : ''}`} width={480} height={340} style={{ width: '100%', height: 'auto' }} /> : <span className="fine">not drawn</span>}</td>
      ))}
    </tr>
  );
}
