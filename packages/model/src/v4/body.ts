/**
 * The size of the people who live here (directive 2026-12-27 part 2, section 29): the tallest, the widest, and
 * whether a bed for two is reached from both sides. Entered by the owner, kept with the project; it never changes
 * the drawing. Without it nothing is compared with a person.
 */
export const BODY_LIMITS = { tallMm: [1000, 2500], shoulderMm: [300, 900] } as const;
export type BodyNumber = keyof typeof BODY_LIMITS;
export interface Body {
  /** the tallest person, with shoes, mm */
  tallMm?: number;
  /** the widest person across the shoulders, mm */
  shoulderMm?: number;
  bothSides?: true;
}
/** Read it from a file: what is not understood is left out and named; null when nothing is left. */
export function parseBody(raw: unknown): { body: Body | null; bad: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { body: null, bad: ['body'] };
  const body: Body = {};
  const bad: string[] = [];
  for (const [k, v] of Object.entries(raw)) {
    const range = Object.hasOwn(BODY_LIMITS, k) ? BODY_LIMITS[k as BodyNumber] : null;
    if (range && typeof v === 'number' && v >= range[0] && v <= range[1]) body[k as BodyNumber] = v;
    else if (k === 'bothSides' && v === true) body.bothSides = true;
    else bad.push(`body.${k.slice(0, 40)}`);
  }
  return { body: Object.keys(body).length ? body : null, bad };
}
