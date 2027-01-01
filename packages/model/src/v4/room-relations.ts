/**
 * Which rooms the owner wants near each other, joined by a door, or kept apart (directive of 2026-12-31, section 5),
 * each as a preference or a requirement. They are checked and never change the drawing by themselves.
 */
export const RELATION_ROOMS = {
  primary: 'the primary bedroom',
  bedrooms: 'every other bedroom',
  guest: 'the guest bedroom',
  bathroom: 'a bathroom',
  kitchen: 'the kitchen',
  dining: 'the place to eat',
  living: 'the living room',
  theater: 'the theater',
  study: 'the study',
  laundry: 'the laundry',
  pantry: 'the pantry',
  mudroom: 'the mudroom',
  mechanical: 'the mechanical room',
  outside: 'a door to the outside',
} as const;
export type RelationRoom = keyof typeof RELATION_ROOMS;
export const RELATION_ROOM_IDS = Object.keys(RELATION_ROOMS) as RelationRoom[];

export const RELATION_WANTS = { near: 'near', door: 'with a door between it and', apart: 'not wall to wall with' } as const;
export type RelationWant = keyof typeof RELATION_WANTS;

export interface RoomRelation {
  a: RelationRoom;
  b: RelationRoom;
  want: RelationWant;
  /** a requirement; otherwise a preference */
  must: boolean;
}
export const MAX_RELATIONS = 30;
/** what many homes want, to start from; each only as a preference */
export const USUAL_RELATIONS: readonly RoomRelation[] = [
  { a: 'kitchen', b: 'dining', want: 'near', must: false },
  { a: 'kitchen', b: 'outside', want: 'near', must: false },
  { a: 'pantry', b: 'kitchen', want: 'near', must: false },
  { a: 'laundry', b: 'bedrooms', want: 'near', must: false },
  { a: 'primary', b: 'theater', want: 'apart', must: false },
  { a: 'bedrooms', b: 'theater', want: 'apart', must: false },
  { a: 'bedrooms', b: 'mechanical', want: 'apart', must: false },
  { a: 'study', b: 'theater', want: 'apart', must: false },
];
export const relationKey = (r: Pick<RoomRelation, 'a' | 'b'>): string => [r.a, r.b].sort().join('|');
export const relationText = (r: RoomRelation): string => `${RELATION_ROOMS[r.a].charAt(0).toUpperCase()}${RELATION_ROOMS[r.a].slice(1)} ${RELATION_WANTS[r.want]} ${RELATION_ROOMS[r.b]}`;
/** nothing is kept apart from the outdoors, and no room from itself */
export const relationProblem = (r: RoomRelation): string | null => (r.a === r.b ? 'choose two different rooms' : r.want === 'apart' && (r.a === 'outside' || r.b === 'outside') ? 'every room has the outdoors beside it' : null);

/** From a file: what cannot be read is named and left out; of two about the same rooms the first stays. */
export function parseRoomRelations(v: unknown): { relations: RoomRelation[] | null; bad: string[] } {
  if (!Array.isArray(v)) return { relations: null, bad: ['roomRelations'] };
  const bad: string[] = [];
  const out = new Map<string, RoomRelation>();
  for (const [i, x] of v.entries()) {
    const r = x as Partial<RoomRelation> | null;
    const ok = r && typeof r === 'object' && Object.hasOwn(RELATION_ROOMS, r.a ?? '') && Object.hasOwn(RELATION_ROOMS, r.b ?? '') && Object.hasOwn(RELATION_WANTS, r.want ?? '') && typeof r.must === 'boolean';
    const clean = ok ? { a: r.a!, b: r.b!, want: r.want!, must: r.must! } : null;
    if (!clean || relationProblem(clean) || out.has(relationKey(clean)) || out.size >= MAX_RELATIONS) bad.push(`roomRelations.${i}`);
    else out.set(relationKey(clean), clean);
  }
  return { relations: out.size ? [...out.values()] : null, bad };
}
