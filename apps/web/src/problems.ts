/**
 * Problems seen in this browser: errors of the page, a panel that failed to draw, a lost graphics
 * context, a blank 3D frame. Kept in this browser only and never sent anywhere; the owner can copy
 * them from About → Known limitations (reports of a white screen could not be explained without).
 */
const KEY = 'contain3r.problems';
const KEEP = 20;

export interface Problem {
  at: string;
  what: string;
  where?: string;
}
let context: () => string = () => '';
/** what is on screen (view, mode, graphics card), added to every entry */
export function setProblemContext(f: () => string) {
  context = f;
}
export function problems(): Problem[] {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Problem[]) : [];
  } catch {
    return [];
  }
}
export function noteProblem(what: string) {
  let where = '';
  try {
    where = context();
  } catch {
    /* the editor may be what failed */
  }
  const all = problems();
  // the same thing over and over (a frame loop) is one entry
  if (all.at(-1)?.what === what.slice(0, 1200)) return;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify([...all, { at: new Date().toISOString(), what: what.slice(0, 1200), where }].slice(-KEEP)));
  } catch {
    /* storage is optional */
  }
}
export function watchProblems() {
  window.addEventListener('error', (e) => noteProblem(`Error: ${(e.error as Error | undefined)?.stack ?? e.message}`));
  window.addEventListener('unhandledrejection', (e) => noteProblem(`Error: ${(e.reason as Error | undefined)?.stack ?? String(e.reason)}`));
}
