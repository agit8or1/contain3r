/** Plans and model as files for other programs, each with what it does not carry (cost directive, section 74). */
import { useState } from 'react';
import { strToU8, zipSync } from 'fflate';
import { planLabels } from '@contain3r/engine';
import { makerLabel, plansDxf } from '@contain3r/render2d';
import { download, safeFileName } from '../format';
import { madeBy } from '../version';
import { loadView3D } from '../view3dLoader';
import { useEditor, useStore } from './hooks';

type Kind = 'dxf' | 'glb' | 'obj';
const FILES: { kind: Kind; label: string; use: string; has: string; not: string }[] = [
  { kind: 'dxf', label: 'Plans for CAD (DXF)', use: 'For an architect, engineer or maker who draws on in a CAD program.', has: 'Every storey at true size in millimetres, on layers of its own: steel, steel taken away, lining, walls, doors and windows, furniture, electrical, outdoors, rooms. Every line keeps the id of its part.', not: 'heights, dimension strings, pipes, ducts, foundations, sheets and title blocks' },
  { kind: 'glb', label: '3D model (GLB)', use: 'For 3D viewers and drawing programs that read glTF 2.0.', has: 'Everything the 3D view shows, in metres, one object for each part under its storey, named by its id, with plain colors.', not: 'textures, lights, studs, pipes and ducts, and what anything is made of' },
  { kind: 'obj', label: '3D model (OBJ, in a ZIP)', use: 'For older 3D programs.', has: 'The same shapes and colors as the GLB. Set the unit to metres when it is opened.', not: 'storeys, textures, lights, studs, pipes and ducts, and what anything is made of' },
];
export function ExportContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [busy, setBusy] = useState<Kind | null>(null);
  const [said, setSaid] = useState('');
  const empty = !Object.keys(doc.entities).length;
  const make = async (kind: Kind) => {
    setBusy(kind);
    setSaid('');
    try {
      const [name, maker] = [safeFileName(doc.name), makerLabel(madeBy(ed.ui.deployment))];
      if (kind === 'dxf') download(`${name}.dxf`, new Blob([plansDxf(doc, planLabels(doc), maker)], { type: 'image/vnd.dxf' }));
      else {
        const m = await loadView3D();
        if (kind === 'glb') download(`${name}.glb`, new Blob([m.modelGlb(doc, maker) as Uint8Array<ArrayBuffer>], { type: 'model/gltf-binary' }));
        else {
          const f = m.modelObj(doc, maker, 'model.mtl');
          download(`${name}-obj.zip`, new Blob([zipSync({ 'model.obj': strToU8(f.obj), 'model.mtl': strToU8(f.mtl) }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
        }
      }
      setSaid('The file was downloaded.');
    } catch (e) {
      setSaid(`The file could not be made: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div id="export-files">
      {empty && <p>There is nothing in this design yet.</p>}
      {FILES.map((f) => (
        <section key={f.kind} data-export={f.kind} style={{ marginBottom: 16 }}>
          <button className="btn" id={`export-${f.kind}`} disabled={empty || busy !== null} onClick={() => void make(f.kind)}>{busy === f.kind ? 'Making the file…' : f.label}</button>
          <p className="fine">{f.use} {f.has}<br /><b>Not in it:</b> {f.not}.</p>
        </section>
      ))}
      <p role="status" id="export-said">{said}</p>
      <p className="fine">These files show the design as planned. They are not construction documents. They cannot be opened in Contain3r again: for that, use “Save to file”. Other programs may show them differently, so check a known length after opening one.</p>
    </div>
  );
}
