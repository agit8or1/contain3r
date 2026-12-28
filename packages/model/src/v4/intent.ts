/**
 * What the owner asked for (directive R2 2026-12-27, section 20), kept with the project: the wizard writes it
 * down, the owner can change it, and no correction or redesign may drop it without a word. It never changes a
 * drawing or a quantity.
 */
export const NUMBER_NEEDS = { bedrooms: 'Bedrooms', bathrooms: 'Bathrooms', floors: 'Floors', containers: 'Containers' } as const;
export const FEATURE_NEEDS = { laundry: 'Laundry', study: 'Study or desk', courtyard: 'Courtyard', theater: 'Home theater', garage: 'Garage' } as const;
export type NumberNeed = keyof typeof NUMBER_NEEDS;
export type FeatureNeed = keyof typeof FEATURE_NEEDS;
export type NeedKey = NumberNeed | FeatureNeed;
export const NEEDS: Readonly<Record<NeedKey, string>> = { ...NUMBER_NEEDS, ...FEATURE_NEEDS };
export const isNeed = (k: string): k is NeedKey => Object.hasOwn(NEEDS, k);
export const isNumberNeed = (k: string): k is NumberNeed => Object.hasOwn(NUMBER_NEEDS, k);
export const MAX_NEED = 99;

export interface Need {
  /** how many; 1 for a feature */
  want: number;
  /** true: it has to be so. false: it would be nice */
  must: boolean;
}
export type WizardAnswer = string | number | boolean | null | (string | number)[];
export interface DesignIntent {
  needs: Partial<Record<NeedKey, Need>>;
  /** the answers given to the wizard, as they were */
  wizard?: Record<string, WizardAnswer>;
}

const plain = (v: unknown): v is string | number => (typeof v === 'string' && v.length <= 200) || (typeof v === 'number' && Number.isFinite(v));
const answer = (v: unknown): v is WizardAnswer => v === null || typeof v === 'boolean' || plain(v) || (Array.isArray(v) && v.length <= 20 && v.every(plain));

/** Read it from a file: what is not understood is left out and named. */
export function parseIntent(raw: unknown): { intent: DesignIntent | null; bad: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { intent: null, bad: ['intent'] };
  const r = raw as { needs?: unknown; wizard?: unknown };
  const bad: string[] = [];
  const intent: DesignIntent = { needs: {} };
  for (const [k, v] of Object.entries(r.needs && typeof r.needs === 'object' ? r.needs : {})) {
    const n = v as Partial<Need> | null;
    if (isNeed(k) && n && typeof n === 'object' && Number.isInteger(n.want) && n.want! >= 1 && n.want! <= MAX_NEED && typeof n.must === 'boolean') intent.needs[k] = { want: isNumberNeed(k) ? n.want! : 1, must: n.must };
    else bad.push(`intent.needs.${k.slice(0, 40)}`);
  }
  if (r.wizard && typeof r.wizard === 'object' && !Array.isArray(r.wizard)) {
    const w: Record<string, WizardAnswer> = {};
    for (const [k, v] of Object.entries(r.wizard).slice(0, 80))
      if (/^[A-Za-z]{1,40}$/.test(k) && answer(v)) w[k] = v;
      else bad.push(`intent.wizard.${k.slice(0, 40)}`);
    if (Object.keys(w).length) intent.wizard = w;
  }
  return { intent: Object.keys(intent.needs).length || intent.wizard ? intent : null, bad };
}
