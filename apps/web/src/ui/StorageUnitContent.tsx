/**
 * A storage container or a secure room for the open home (owner request 2026-12-29). The places are worked out in the
 * background; the design stays as it is until one is tried and the trial applied.
 */
import { useState } from 'react';
import type { Design } from '@contain3r/model/v4';
import { STORAGE_NOTICE, STORAGE_USES, changedIds, type StoragePlaces, type StorageUse, type StorageWish } from '@contain3r/reports';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';
import { tryDesign } from './tryDesign';
import { FloorSketch } from './WizardSketch';

export function StorageUnitContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [wish, setWish] = useState<StorageWish>({ use: 'storage', lengthFt: 20, place: 'joined' });
  const [got, setGot] = useState<{ of: Design; wish: StorageWish; r: StoragePlaces } | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const set = (p: Partial<StorageWish>) => setWish((w) => ({ ...w, ...p }));
  const find = () => {
    setBad(null);
    setStep('Starting…');
    inBackground('storageUnit', doc, [wish], (t) => setStep(`Looking at ${t}…`)).then(
      (r) => {
        setStep(null);
        setGot({ of: doc, wish, r });
      },
      (e: Error) => {
        setStep(null);
        setBad(e.message);
      },
    );
  };
  const r = got?.of === doc && got.wish === wish ? got.r : null;
  return (
    <div id="storage-unit">
      <p className="note">{STORAGE_NOTICE}</p>
      <div className="row wrap">
        <label>
          What it is for{' '}
          <select id="storage-use" value={wish.use} disabled={!!step} onChange={(e) => set({ use: e.target.value as StorageUse })}>
            {(Object.keys(STORAGE_USES) as StorageUse[]).map((k) => (
              <option key={k} value={k}>
                {STORAGE_USES[k].label}: {STORAGE_USES[k].about}
              </option>
            ))}
          </select>
        </label>{' '}
        <label>
          Container{' '}
          <select id="storage-length" value={wish.lengthFt} disabled={!!step} onChange={(e) => set({ lengthFt: Number(e.target.value) as 20 | 40 })}>
            <option value={20}>20 ft</option>
            <option value={40}>40 ft</option>
          </select>
        </label>{' '}
        <label>
          Where{' '}
          <select id="storage-place" value={wish.place} disabled={!!step} onChange={(e) => set({ place: e.target.value as StorageWish['place'] })}>
            <option value="joined">Joined to the home, with a door indoors</option>
            <option value="separate">Set apart, with its own door outdoors</option>
          </select>
        </label>{' '}
        <button className="btn small" id="btn-storage-find" disabled={!!step} onClick={find}>
          Find places
        </button>
      </div>
      {bad && (
        <div className="note bad" role="alert">
          {bad}
        </div>
      )}
      {step && (
        <p className="fine" role="status">
          {step}
        </p>
      )}
      {r?.why && <p id="storage-none">{r.why}</p>}
      {r?.places.map((p) => (
        <section key={p.id} data-place={p.id} aria-label={p.label}>
          <h3>{p.label}</h3>
          <FloorSketch design={p.next} furnished marks={changedIds(doc, p.next)} id={`storage-${p.id}`} />
          <button className="btn small primary" data-do="try-storage" onClick={() => setBad(tryDesign(ed, doc, p.next, p.label, 'Before the storage container'))}>
            Try it
          </button>
        </section>
      ))}
    </div>
  );
}
