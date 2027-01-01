/**
 * How a room without a unit or a grille of its own is meant to get its heating and cooling (directive of 2027-01-01,
 * section 54). It is what the owner or the HVAC contractor has decided, never what the program concludes: an open door
 * is no strategy, and a room with none entered stays "not served".
 */
export const ROOM_AIR = {
  transfer: { label: 'Air from the next room', text: 'Through a grille or a duct that stays open when the door is closed; its size is for the HVAC contractor' },
  exhaust: { label: 'Exhaust only', text: 'A fan draws air out, and air from the home follows it under the door or through a grille' },
  none: { label: 'Left unheated on purpose', text: 'The owner wants no heating or cooling in this room; damp and frost in it are for the HVAC contractor to look at' },
} as const;
export type RoomAir = keyof typeof ROOM_AIR;
export const isRoomAir = (v: unknown): v is RoomAir => typeof v === 'string' && Object.hasOwn(ROOM_AIR, v);
