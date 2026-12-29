/**
 * Element catalog for the v4 model, in millimetres.
 * Derived from the legacy catalog (packages/model/src/legacy/catalog.ts) so that both editors
 * offer the same elements with the same sizes. Geometry only: no prices.
 */
import { FURN, OPENINGS, OUTDOOR, WALLS } from '../legacy/catalog.js';
import { ftToMm } from './units.js';

/** Door types offered by the v4 editor only (the classic studio does not know them). */
const DOOR_H_FT = 80 / 12;
const V4_OPENINGS = {
  frenchDoor: { label: 'French Door (pair)', widthFt: 5, heightFt: DOOR_H_FT, sillFt: 0, color: '#f59e0b', kind: 'door' },
  pocketDoor: { label: 'Pocket Door', widthFt: 2.5, heightFt: DOOR_H_FT, sillFt: 0, color: '#f59e0b', kind: 'door' },
  barnDoor: { label: 'Barn Door', widthFt: 3, heightFt: DOOR_H_FT, sillFt: 0, color: '#f59e0b', kind: 'door' },
  bifoldDoor: { label: 'Bifold Door', widthFt: 4, heightFt: DOOR_H_FT, sillFt: 0, color: '#f59e0b', kind: 'door' },
  /** A section of wall cut out and left open (owner request 2026-12-23): a way through like a door, with no leaf, unit or hardware. */
  cutout: { label: 'Cut-out (open section of wall)', widthFt: 6, heightFt: DOOR_H_FT, sillFt: 0, color: '#f97316', kind: 'door' },
} as const;
export type OpeningType = keyof typeof OPENINGS | keyof typeof V4_OPENINGS;
export type WallType = keyof typeof WALLS;
/** Furniture and fixtures of the v4 editor only. All have their long side along x, so rotation 0 faces plan north. */
const V4_FURN = {
  bedFull: { label: 'Full Bed', widthFt: 4.5, lengthFt: 6.4, heightFt: 2, color: '#a78bfa', cat: 'bedroom' },
  /** two twin mattresses, one above the other: two people sleep in it */
  bedBunk: { label: 'Bunk Bed', widthFt: 3.4, lengthFt: 6.5, heightFt: 5.4, color: '#8b5cf6', cat: 'bedroom' },
  showerMedium: { label: 'Shower, 4 × 3 ft', widthFt: 4, lengthFt: 3, heightFt: 7, color: '#7dd3fc', cat: 'bath' },
  showerWalkIn: { label: 'Walk-in Shower', widthFt: 5, lengthFt: 3, heightFt: 7, color: '#7dd3fc', cat: 'bath' },
  showerLarge: { label: 'Large Walk-in Shower', widthFt: 6, lengthFt: 4, heightFt: 7, color: '#7dd3fc', cat: 'bath' },
  showerExtraLarge: { label: 'Extra-large Walk-in Shower', widthFt: 8, lengthFt: 4, heightFt: 7, color: '#7dd3fc', cat: 'bath' },
  vanityDouble: { label: 'Double Vanity', widthFt: 5, lengthFt: 1.8, heightFt: 2.8, color: '#e5e7eb', cat: 'bath' },
  vanitySmall: { label: 'Small Vanity', widthFt: 2, lengthFt: 1.5, heightFt: 2.8, color: '#e5e7eb', cat: 'bath' },
  vanityWall: { label: 'Wall-hung Basin', widthFt: 1.6, lengthFt: 1.3, heightFt: 2.8, color: '#e5e7eb', cat: 'bath' },
  bathtubShower: { label: 'Tub with Shower', widthFt: 5, lengthFt: 2.5, heightFt: 7, color: '#bae6fd', cat: 'bath' },
  sinkLaundry: { label: 'Laundry Sink', widthFt: 2, lengthFt: 1.8, heightFt: 2.9, color: '#cbd5e1', cat: 'laundry' },
  sinkUtility: { label: 'Utility Sink', widthFt: 2, lengthFt: 1.8, heightFt: 2.9, color: '#94a3b8', cat: 'laundry' },
  sinkBar: { label: 'Bar Sink', widthFt: 1.5, lengthFt: 2, heightFt: 3, color: '#cbd5e1', cat: 'kitchen' },
  tubFreestanding: { label: 'Freestanding Tub', widthFt: 5.6, lengthFt: 2.6, heightFt: 2, color: '#e5e7eb', cat: 'bath' },
  sauna: { label: 'Sauna', widthFt: 5, lengthFt: 4, heightFt: 7, color: '#b45309', cat: 'bath' },
  /** the counter in shorter runs, for a wall that has no room for 8 ft */
  counterMedium: { label: 'Counter, 4 ft', widthFt: 4, lengthFt: 2, heightFt: 3, color: '#a16207', cat: 'kitchen' },
  counterSmall: { label: 'Counter, 2 ft', widthFt: 2, lengthFt: 2, heightFt: 3, color: '#a16207', cat: 'kitchen' },
  pantry: { label: 'Pantry Cabinet', widthFt: 3, lengthFt: 2, heightFt: 7, color: '#a16207', cat: 'kitchen' },
  storageShelves: { label: 'Storage Shelves', widthFt: 4, lengthFt: 1.5, heightFt: 6, color: '#94a3b8', cat: 'storage' },
  gunSafe: { label: 'Gun Safe', widthFt: 2.5, lengthFt: 2.2, heightFt: 5, color: '#374151', cat: 'storage' },
  trashBins: { label: 'Trash and Recycling Bins', widthFt: 2, lengthFt: 1.25, heightFt: 2.2, color: '#6b7280', cat: 'kitchen' },
  barStool: { label: 'Bar Stool', widthFt: 1.3, lengthFt: 1.3, heightFt: 2.5, color: '#9ca3af', cat: 'dining' },
  theaterSeats: { label: 'Theater Seats (3)', widthFt: 8, lengthFt: 3.2, heightFt: 3.4, color: '#7f1d1d', cat: 'living' },
  theaterScreen: { label: 'Theater Screen', widthFt: 9, lengthFt: 0.5, heightFt: 7, color: '#d1d5db', cat: 'living' },
} as const;
export type FurnitureType = keyof typeof FURN | keyof typeof V4_FURN;
/** Floor areas outside containers, available in the v4 editor only (the classic studio does not know them). */
const V4_OUTDOOR = {
  porch: { label: 'Covered Porch', widthFt: 8, lengthFt: 16, heightFt: 1, color: '#b45309', kind: 'deck', unit: 'sf' },
  framedFloor: { label: 'Framed Room Floor (outside containers)', widthFt: 12, lengthFt: 12, heightFt: 0.5, color: '#64748b', kind: 'deck', unit: 'sf' },
  /** A straight interior flight to the level above: the 3D view cuts the floor above it. */
  stairsInterior: { label: 'Interior Stairs', widthFt: 3, lengthFt: 12, heightFt: 8, color: '#a8a29e', kind: 'stairs', unit: 'ea' },
  // Site and landscaping (realistic-renderer directive §8): drawn in plan and 3D, never a quantity.
  // A tree's or shrub's footprint is its canopy; a fence's width is its length.
  treeShade: { label: 'Shade tree', widthFt: 20, lengthFt: 20, heightFt: 26, color: '#4d7c0f', kind: 'site', unit: 'ea', site: 'tree' },
  treeConifer: { label: 'Conifer', widthFt: 10, lengthFt: 10, heightFt: 22, color: '#166534', kind: 'site', unit: 'ea', site: 'tree' },
  treePalm: { label: 'Palm', widthFt: 12, lengthFt: 12, heightFt: 20, color: '#65a30d', kind: 'site', unit: 'ea', site: 'tree' },
  shrub: { label: 'Shrub', widthFt: 4, lengthFt: 4, heightFt: 3.5, color: '#3f6212', kind: 'site', unit: 'ea', site: 'shrub' },
  hedge: { label: 'Hedge', widthFt: 12, lengthFt: 2.5, heightFt: 4, color: '#365314', kind: 'site', unit: 'ea', site: 'hedge' },
  gardenBed: { label: 'Garden bed', widthFt: 10, lengthFt: 4, heightFt: 1.5, color: '#78350f', kind: 'site', unit: 'ea', site: 'bed' },
  fencePrivacy: { label: 'Privacy fence', widthFt: 16, lengthFt: 0.5, heightFt: 6, color: '#a16207', kind: 'site', unit: 'ea', site: 'fence' },
  fencePicket: { label: 'Picket fence', widthFt: 16, lengthFt: 0.5, heightFt: 3.5, color: '#f5f5f4', kind: 'site', unit: 'ea', site: 'fence' },
  driveway: { label: 'Driveway', widthFt: 12, lengthFt: 30, heightFt: 0.1, color: '#57534e', kind: 'site', unit: 'ea', site: 'paving' },
  walkway: { label: 'Walkway', widthFt: 3.5, lengthFt: 16, heightFt: 0.1, color: '#a8a29e', kind: 'site', unit: 'ea', site: 'paving' },
  /** rises along its depth like a flight of stairs, to the floor of the home; how high that is comes from the elevations entered */
  ramp: { label: 'Ramp', widthFt: 4, lengthFt: 12, heightFt: 0.56, color: '#94a3b8', kind: 'site', unit: 'ea', site: 'ramp' },
  postLight: { label: 'Post light', widthFt: 1, lengthFt: 1, heightFt: 7, color: '#1f2937', kind: 'site', unit: 'ea', site: 'light' },
} as const;
export type OutdoorType = keyof typeof OUTDOOR | keyof typeof V4_OUTDOOR;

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
/** What a site item is drawn as (kind 'site'). */
export type SiteShape = 'tree' | 'shrub' | 'hedge' | 'bed' | 'fence' | 'paving' | 'light' | 'ramp';
export interface OutdoorDef {
  label: string;
  /** 'site': landscaping and site works drawn only, never a takeoff quantity */
  kind: 'deck' | 'stairs' | 'roof' | 'site';
  site?: SiteShape;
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

export const OPENING_DEFS: Record<OpeningType, OpeningDef> = map({ ...OPENINGS, ...V4_OPENINGS } as Record<OpeningType, (typeof OPENINGS)[keyof typeof OPENINGS] | (typeof V4_OPENINGS)[keyof typeof V4_OPENINGS]>, (o) => ({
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
export const FURNITURE_DEFS: Record<FurnitureType, FurnitureDef> = map({ ...FURN, ...V4_FURN } as Record<FurnitureType, (typeof FURN)[keyof typeof FURN] | (typeof V4_FURN)[keyof typeof V4_FURN]>, (f) => ({
  label: f.label,
  category: f.cat,
  widthMm: r(f.widthFt),
  depthMm: r(f.lengthFt),
  heightMm: r(f.heightFt),
  color: f.color,
}));
export const OUTDOOR_DEFS: Record<OutdoorType, OutdoorDef> = map({ ...OUTDOOR, ...V4_OUTDOOR } as Record<OutdoorType, (typeof OUTDOOR)[keyof typeof OUTDOOR] | (typeof V4_OUTDOOR)[keyof typeof V4_OUTDOOR]>, (o) => ({
  label: o.label,
  kind: o.kind,
  unit: o.unit,
  widthMm: r(o.widthFt),
  depthMm: r(o.lengthFt),
  heightMm: r(o.heightFt),
  color: o.color,
  ...('site' in o ? { site: o.site } : {}),
}));

/** Site and landscaping types (drawn only; never a takeoff quantity). */
export const SITE_TYPES = (Object.keys(OUTDOOR_DEFS) as OutdoorType[]).filter((t) => OUTDOOR_DEFS[t].kind === 'site');
export const isSiteItem = (e: { kind: string; type?: string }): boolean => e.kind === 'outdoor' && OUTDOOR_DEFS[e.type as OutdoorType]?.kind === 'site';

/**
 * Drawn height of a site item: trees and shrubs grow with their canopy (the mean of width and
 * depth against the catalog's, within 0.4–3×); fences, hedges, beds, paving and lights keep the
 * catalog height. A drawing value, not a specification.
 */
export function siteItemHeightMm(e: { type: OutdoorType; widthMm: number; depthMm: number }): number {
  const d = OUTDOOR_DEFS[e.type];
  if (d.site !== 'tree' && d.site !== 'shrub') return d.heightMm;
  const k = (e.widthMm + e.depthMm) / Math.max(1, d.widthMm + d.depthMm);
  return Math.round(d.heightMm * Math.min(3, Math.max(0.4, k)));
}

/** How many beds an item is: a bunk bed is two. */
export const bedsIn = (type: string): number => (type === 'bedBunk' ? 2 : /^(bed|crib|bunk)/i.test(type) ? 1 : 0);
export const FURNITURE_CATEGORIES = [...new Set(Object.values(FURNITURE_DEFS).map((f) => f.category))];

/** Default level height when a level has no containers (9'-6", one high cube). */
export const DEFAULT_LEVEL_HEIGHT_MM = 2896;
