/**
 * The last build plans made of each project on this device, to say when the file no longer shows the design
 * (directive 2026-12-27, phase 2). Kept in this browser only; nothing of the design itself is kept.
 */
import type { Design } from '@contain3r/model/v4';

export interface LastPlans {
  file: string;
  /** when it was made, ISO */
  at: string;
  /** the program that made it */
  version: string;
  print: string;
  /** points of the finished file that did not agree with the design; missing when it was not looked at */
  wrong?: number;
}
const KEY = 'contain3r.lastPlans';
const MOST = 50;
const UNSEEN: ReadonlySet<string> = new Set(['updatedAt', 'alternatives', 'estimateHistory']);

/** The same for the same design, whatever was changed and changed back; what the plans never show is left out. */
export function designPrint(d: Design): string {
  const { entities, ...rest } = d;
  const s = JSON.stringify([Object.entries(rest).filter(([k, v]) => v !== undefined && !UNSEEN.has(k)).sort(([a], [b]) => (a < b ? -1 : 1)), Object.keys(entities).sort().map((k) => entities[k])]);
  let [a, b] = [0x811c9dc5, 0x1000193];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}-${s.length}`;
}

function all(): Record<string, LastPlans> {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw as Record<string, Partial<LastPlans> | null>).filter(([, v]) => v && [v.file, v.at, v.version, v.print].every((x) => typeof x === 'string') && (v.wrong === undefined || typeof v.wrong === 'number') && !Number.isNaN(Date.parse(v.at!)))) as Record<string, LastPlans>;
  } catch {
    return {};
  }
}
export function keepLastPlans(d: Design, made: Omit<LastPlans, 'print'>): void {
  const rows = Object.entries({ ...all(), [d.id]: { ...made, print: designPrint(d) } }).sort(([, a], [, b]) => b.at.localeCompare(a.at));
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(Object.fromEntries(rows.slice(0, MOST))));
  } catch {
    /* private window or full storage: the plans are made all the same */
  }
}
/** the last plans of this project made here, and whether they still show the design */
export function lastPlansOf(d: Design): (LastPlans & { current: boolean }) | null {
  const p = Object.hasOwn(all(), d.id) ? all()[d.id]! : null;
  return p && { ...p, current: p.print === designPrint(d) };
}
