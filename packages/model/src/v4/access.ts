/**
 * How easy the home has to be to get about in (directive R2 2026-12-27, section 26): chosen in the wizard or
 * later, kept with the project. The numbers are limits of the 2010 ADA Standards for Accessible Design, which
 * a private house does not have to follow; they are a planning measure here, and meeting them in a drawing is
 * never proof of compliance. 0: not looked at.
 */
const IN = 25.4;
export const ACCESS_NUMBERS = {
  doorMm: { label: 'Clear width of doors', section: '404.2.3', least: true },
  hallMm: { label: 'Clear width of halls', section: '403.5.1', least: true },
  turnMm: { label: 'Turning circle', section: '304.3.1', least: true },
  toiletWideMm: { label: 'Free width at the toilet, from the side wall', section: '604.3.1', least: true },
  toiletDeepMm: { label: 'Free depth at the toilet, from the wall behind', section: '604.3.1', least: true },
  aisleMm: { label: 'Between kitchen counters', section: '804.2.1', least: true },
  aisleUMm: { label: 'Between counters on three sides', section: '804.2.2', least: true },
  bedSideMm: { label: 'Free beside the bed', section: '305.3, 806.2.3', least: true },
  lowMm: { label: 'Lowest switch or outlet', section: '308.2.1', least: true },
  highMm: { label: 'Highest switch or outlet', section: '308.2.1', least: false },
} as const;
export type AccessNumber = keyof typeof ACCESS_NUMBERS;
export type AccessLimits = Readonly<Record<AccessNumber, number>>;
export type AccessLevel = 'walker' | 'wheelchair' | 'aging' | 'custom';
export const ACCESS_LEVELS: Readonly<Record<AccessLevel, string>> = { walker: 'Walker-friendly', wheelchair: 'Wheelchair-friendly', aging: 'Aging in place', custom: 'My own limits' };
export const isAccessLevel = (v: unknown): v is AccessLevel => typeof v === 'string' && Object.hasOwn(ACCESS_LEVELS, v);

export interface AccessGoal {
  level: AccessLevel;
  /** for the owner's own limits; what is missing is taken from wheelchair-friendly */
  limits?: Partial<Record<AccessNumber, number>>;
}

const CHAIR: AccessLimits = { doorMm: 32 * IN, hallMm: 36 * IN, turnMm: 60 * IN, toiletWideMm: 60 * IN, toiletDeepMm: 56 * IN, aisleMm: 40 * IN, aisleUMm: 60 * IN, bedSideMm: 30 * IN, lowMm: 15 * IN, highMm: 48 * IN };
/** with a walker one turns on the spot: doors, halls and reach count, not the turning circle */
const WALKER: AccessLimits = { ...CHAIR, turnMm: 0, toiletWideMm: 0, toiletDeepMm: 0, aisleUMm: 40 * IN };
export const accessLimits = (g: AccessGoal): AccessLimits => (g.level === 'walker' ? WALKER : g.level === 'custom' ? { ...CHAIR, ...g.limits } : CHAIR);
export const MAX_ACCESS_MM = 5000;

/** what is used by hand every day; an outlet behind an appliance or outdoors is not */
const BY_HAND = /^outlet(?!Range|Dryer|Appliance|Outdoor)|^switch|^thermostat/;
export const usedByHand = (type: string): boolean => BY_HAND.test(type);
/** The device at a height within reach, when the design asks for that; its usual height otherwise. */
export function withinReach<T extends { type: string; heightMm: number }>(access: AccessGoal | undefined, e: T): T {
  if (!access || !usedByHand(e.type)) return e;
  const lim = accessLimits(access);
  const heightMm = Math.floor(Math.min(lim.highMm || Infinity, Math.max(Math.ceil(lim.lowMm), e.heightMm)));
  return heightMm === e.heightMm ? e : { ...e, heightMm };
}

/** Read it from a file; null when it cannot be understood. */
export function parseAccess(raw: unknown): { access: AccessGoal | null; bad: string[] } {
  const r = raw as { level?: unknown; limits?: unknown } | null;
  if (!r || typeof r !== 'object' || !isAccessLevel(r.level)) return { access: null, bad: ['access'] };
  const bad: string[] = [];
  const limits: Partial<Record<AccessNumber, number>> = {};
  for (const [k, v] of Object.entries(r.limits && typeof r.limits === 'object' ? r.limits : {}))
    if (Object.hasOwn(ACCESS_NUMBERS, k) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_ACCESS_MM) limits[k as AccessNumber] = v;
    else bad.push(`access.limits.${k.slice(0, 40)}`);
  return { access: { level: r.level, ...(r.level === 'custom' && Object.keys(limits).length ? { limits } : {}) }, bad };
}
