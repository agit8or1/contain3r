/** The space-planning engine: one set of measures for the wizard, the design check, the drawings and every plan the program makes. */
export * from './targets.js';
export * from './fit.js';
export { AREA_KINDS, areaText, spaceFloor, type AreaKind, type FloorArea, type RoomSpace, type SpaceFloor } from './floor.js';
export * from './account.js';
export { OPERATIONS, operatingAreas, operatingFloor, windowReach, type OperatingArea, type Operation, type WindowReach } from './operate.js';
export * from './near.js';
export * from './efficiency.js';
export * from './score.js';
export * from './arrange.js';
export * from './recover.js';
