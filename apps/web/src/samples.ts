/**
 * Sample designs for the editor. The bundle carries only their names, descriptions and facts;
 * the designs themselves are built at build time into a separate script, loaded the first time a
 * sample is opened (scripts/build-web.mjs). A script tag, not fetch, so it works from file://.
 */
import samples from 'contain3r:samples';
import { newId, validateDesign, type Design } from '@contain3r/model/v4';
import { scriptUrl } from './version';

export const SAMPLES = samples.index;
export type SampleInfo = (typeof SAMPLES)[number];

type Designs = Record<string, unknown>;
let loading: Promise<Designs> | null = null;
function designs(): Promise<Designs> {
  const w = window as unknown as { __contain3rSamples?: Designs };
  if (w.__contain3rSamples) return Promise.resolve(w.__contain3rSamples);
  loading ??= new Promise<Designs>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = scriptUrl(samples.file);
    s.onload = () => (w.__contain3rSamples ? resolve(w.__contain3rSamples) : reject(new Error('empty')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('The sample designs of this build are no longer on the server; reload the page.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Start loading the designs (when a list of samples is shown), so opening one is quick. */
export function preloadSamples(): void {
  designs().catch(() => {});
}

/** A fresh copy of a sample (new design id and dates), or null for an unknown id. */
export async function loadSample(id: string, now = new Date()): Promise<Design | null> {
  const raw = (await designs())[id];
  if (!raw) return null;
  const v = validateDesign(JSON.parse(JSON.stringify(raw)));
  if (!v.ok) throw new Error(`Sample ${id} does not open: ${v.issues.map((i) => i.message).join('; ')}`);
  const d = v.design;
  d.id = newId();
  d.createdAt = d.updatedAt = now.toISOString();
  return d;
}
