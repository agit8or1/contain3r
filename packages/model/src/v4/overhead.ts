/**
 * What hangs under the ceiling, as a person entered it from the drawings of its designer: the program sizes neither
 * ducts nor beams. Ducts count from the finished ceiling up into a service cavity, beams from the steel of the roof.
 */
export const OVERHEAD = {
  ductMm: { label: 'Largest duct, its insulation included', min: 50, max: 900 },
  beamMm: { label: 'Beams where container walls were removed, below the steel roof', min: 50, max: 900 },
} as const;
export type OverheadId = keyof typeof OVERHEAD;
export type Overhead = Partial<Record<OverheadId, number>>;
export const OVERHEAD_IDS = Object.keys(OVERHEAD) as OverheadId[];
export const overheadOk = (id: OverheadId, v: unknown): v is number => typeof v === 'number' && v >= OVERHEAD[id].min && v <= OVERHEAD[id].max;
/** Read it from a file: what is not understood is left out and named. */
export function parseOverhead(raw: unknown): { overhead: Overhead | null; bad: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { overhead: null, bad: ['overhead'] };
  const overhead: Overhead = {};
  const bad: string[] = [];
  for (const [k, v] of Object.entries(raw)) {
    if (Object.hasOwn(OVERHEAD, k) && overheadOk(k as OverheadId, v)) overhead[k as OverheadId] = v;
    else bad.push(`overhead.${k.slice(0, 40)}`);
  }
  return { overhead: Object.keys(overhead).length ? overhead : null, bad };
}
