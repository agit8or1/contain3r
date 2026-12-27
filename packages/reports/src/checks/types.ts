/**
 * Checks of a design made with its plans (owner request 2026-12-23: "check to make sure everything
 * actually will work, have an option for code check, structural integrity check"). None of them is
 * an approval: each says what it looked at, and what it cannot know.
 */
export const CHECK_STATUS = {
  fix: 'Will not work as drawn',
  professional: 'Needs a professional',
  look: 'Worth a look',
  unknown: 'Not enough information',
  clear: 'Nothing found',
} as const;
export type CheckStatus = keyof typeof CHECK_STATUS;
export const STATUS_ORDER = Object.keys(CHECK_STATUS) as CheckStatus[];

export interface CheckItem {
  status: CheckStatus;
  /** what was looked at: “Doors and access” */
  area: string;
  text: string;
  /** which test found it: “items.through”; the same text may come from one test only */
  rule?: string;
  /** keys of the rooms it is about */
  rooms?: string[];
  /** the items it is about, to show them in the plan */
  ids?: string[];
  levelId?: string;
}

export const PLAN_CHECK_NOTICE =
  'This check looks for things that would not work as drawn: rooms nobody can reach, items through walls, missing services. It looks at the drawing only. Finding nothing does not mean the design is safe, complete or allowed.';
export const STRUCTURE_CHECK_NOTICE =
  'A look at the geometry: what stands on what, and how much steel is cut away. No load, wind, soil or member was calculated, and nothing here says a part is strong enough. A licensed structural engineer must design and approve every cut, support and connection.';
export const CODE_CHECK_NOTICE =
  'Contain3r code screening is not plan review and not permit approval. It flags likely issues early, using rules transcribed from cited code sections. Only the authority having jurisdiction approves permits, and many requirements need a licensed design professional.';

/** items worst first, as they are listed */
export const sortItems = (items: readonly CheckItem[]): CheckItem[] => [...items].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
