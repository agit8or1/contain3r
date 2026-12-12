/**
 * Element catalog for the v4 model, in millimetres.
 * Derived from the legacy catalog (packages/model/src/legacy/catalog.ts) so that both editors
 * offer the same elements with the same sizes. Geometry only: no prices.
 */
import { FURN, OPENINGS, OUTDOOR, WALLS } from '../legacy/catalog.js';
import { ftToMm } from './units.js';

export type OpeningType = keyof typeof OPENINGS;
export type WallType = keyof typeof WALLS;
export type FurnitureType = keyof typeof FURN;
export type OutdoorType = keyof typeof OUTDOOR;

export interface OpeningDef {
  label: string;
  kind: 'door' | 'window';
  widthMm: number;
  heightMm: number;
  sillMm: number;
  color: string;
}
export interface WallDef {
  label: string;
  thicknessMm: number;
  color: string;
}
export interface FurnitureDef {
  label: string;
  category: string;
  /** size along the item's local x axis */
  widthMm: number;
  /** size along the item's local y axis */
  depthMm: number;
  heightMm: number;
  color: string;
}
export interface OutdoorDef {
  label: string;
  kind: 'deck' | 'stairs' | 'roof';
  unit: 'sf' | 'ea';
  widthMm: number;
  depthMm: number;
  heightMm: number;
  color: string;
}

const map = <K extends string, A, B>(o: Record<K, A>, f: (a: A) => B): Record<K, B> =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v as A)])) as Record<K, B>;

/** Round to 0.1 mm so derived sizes are stable in files and tests. */
const r = (ft: number) => Math.round(ftToMm(ft) * 10) / 10;

export const OPENING_DEFS: Record<OpeningType, OpeningDef> = map(OPENINGS, (o) => ({
  label: o.label,
  kind: o.kind,
  widthMm: r(o.widthFt),
  heightMm: r(o.heightFt),
  sillMm: r(o.sillFt),
  color: o.color,
}));
export const WALL_DEFS: Record<WallType, WallDef> = map(WALLS, (w) => ({
  label: w.label,
  thicknessMm: r(w.thicknessFt),
  color: w.color,
}));
export const FURNITURE_DEFS: Record<FurnitureType, FurnitureDef> = map(FURN, (f) => ({
  label: f.label,
  category: f.cat,
  widthMm: r(f.widthFt),
  depthMm: r(f.lengthFt),
  heightMm: r(f.heightFt),
  color: f.color,
}));
export const OUTDOOR_DEFS: Record<OutdoorType, OutdoorDef> = map(OUTDOOR, (o) => ({
  label: o.label,
  kind: o.kind,
  unit: o.unit,
  widthMm: r(o.widthFt),
  depthMm: r(o.lengthFt),
  heightMm: r(o.heightFt),
  color: o.color,
}));

export const FURNITURE_CATEGORIES = [...new Set(Object.values(FURNITURE_DEFS).map((f) => f.category))];

/** Default level height when a level has no containers (9'-6", one high cube). */
export const DEFAULT_LEVEL_HEIGHT_MM = 2896;
