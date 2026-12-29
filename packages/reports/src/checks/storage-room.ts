/** Rooms that are only for keeping things: a storage container or a secure room. */
import type { RoomFacts } from './facts.js';

/** a room that is only for keeping things: reached outdoors on purpose, not lived in */
const KEEPS = /^(gunSafe|storageShelves)$/;
export const isStorageRoom = (r: Pick<RoomFacts, 'room' | 'furniture'>) => (r.room.tag.use === 'storage' || r.furniture.some((e) => KEEPS.test(e.type))) && !r.furniture.some((e) => /^(bed|stove|toilet|sofa|loveseat|shower|bathtub|desk)/.test(e.type));
