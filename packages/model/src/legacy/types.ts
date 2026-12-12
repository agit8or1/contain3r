import type { AllowanceTable } from './allowances.js';
import type { ContainerType, FurnType, OpeningType, OutdoorType, WallType } from './catalog.js';

export type Side = 'N' | 'E' | 'S' | 'W';
export type Rotation = 0 | 90 | 180 | 270;

export interface ContainerItem {
  id: string;
  kind: 'container';
  type: ContainerType;
  x: number;
  y: number;
  rotation: Rotation;
}
export interface WallItem {
  id: string;
  kind: 'wall';
  type: WallType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface AttachedOpeningItem {
  id: string;
  kind: 'opening';
  type: OpeningType;
  parentId: string;
  side: Side;
  positionFt: number;
}
export interface FreeOpeningItem {
  id: string;
  kind: 'opening';
  type: OpeningType;
  x: number;
  y: number;
  rotation: Rotation;
  free: true;
}
export type OpeningItem = AttachedOpeningItem | FreeOpeningItem;
export interface FurnItem {
  id: string;
  kind: 'furn';
  type: FurnType;
  x: number;
  y: number;
  rotation: Rotation;
}
export interface OutdoorItem {
  id: string;
  kind: 'outdoor';
  type: OutdoorType;
  x: number;
  y: number;
  rotation: Rotation;
  widthFt: number;
  lengthFt: number;
}
export type Item = ContainerItem | WallItem | OpeningItem | FurnItem | OutdoorItem;

export interface Floor {
  name: string;
  elevation: number;
  items: Item[];
}

/** Current file format. v2 = original Oasis format (no allowances). */
export const CURRENT_VERSION = 3 as const;

export interface Design {
  version: typeof CURRENT_VERSION;
  floors: Floor[];
  nextId: number;
  allowances: AllowanceTable;
}

export function isAttached(o: OpeningItem): o is AttachedOpeningItem {
  return !('free' in o && o.free);
}
