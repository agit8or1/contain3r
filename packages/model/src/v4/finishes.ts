/**
 * Finish catalog (realistic-renderer directive §4, §9): the surface materials a design can name.
 * The design stores a choice per surface (`Finishes`); the renderer draws it (render3d
 * materials.ts) and reports list it. A finish is a SELECTION, not a product: no price, brand or
 * performance data is implied, and finishes do not change any takeoff quantity by themselves.
 */

import { OUTDOOR_DEFS } from './catalog.js';
import type { Entity } from './types.js';

export type FinishCategory = 'exterior' | 'interior' | 'flooring' | 'ceiling' | 'roofing' | 'other' | 'site';
export const FINISH_CATEGORY_LABELS: Readonly<Record<FinishCategory, string>> = {
  exterior: 'Exterior',
  interior: 'Interior walls',
  flooring: 'Flooring',
  ceiling: 'Ceilings',
  roofing: 'Roofing',
  other: 'Other',
  site: 'Site',
};

/** Surfaces a finish can be chosen for. */
export type FinishSurface = 'exterior' | 'interiorWalls' | 'floor' | 'ceiling' | 'roof' | 'trim';
export const FINISH_SURFACES: readonly FinishSurface[] = ['exterior', 'interiorWalls', 'floor', 'ceiling', 'roof', 'trim'];
export const FINISH_SURFACE_LABELS: Readonly<Record<FinishSurface, string>> = {
  exterior: 'Exterior walls',
  interiorWalls: 'Interior walls',
  floor: 'Floor',
  ceiling: 'Ceiling',
  roof: 'Roof',
  trim: 'Trim',
};

export interface FinishDef {
  label: string;
  category: FinishCategory;
  /** surfaces it is offered for */
  surfaces: readonly FinishSurface[];
  /** can be painted: the chosen colour tints it */
  paintable: boolean;
  /** default colour (#rrggbb) for paintable finishes */
  color?: string;
}

const f = (label: string, category: FinishCategory, surfaces: FinishSurface[], paintable = false, color?: string): FinishDef => ({ label, category, surfaces, paintable, ...(color ? { color } : {}) });

export const FINISHES = {
  // exterior
  'painted-steel': f('Painted container steel', 'exterior', ['exterior', 'roof', 'trim'], true, '#8fa8c8'),
  galvanized: f('Galvanized steel', 'exterior', ['exterior', 'roof', 'trim']),
  'weathered-steel': f('Weathered steel', 'exterior', ['exterior', 'roof']),
  'rusted-steel': f('Rusted steel', 'exterior', ['exterior', 'roof']),
  corten: f('Corten (weathering) steel', 'exterior', ['exterior', 'roof']),
  aluminium: f('Aluminium', 'exterior', ['exterior', 'roof', 'trim']),
  'fibre-cement': f('Fibre cement lap siding', 'exterior', ['exterior'], true, '#b9bcb6'),
  'vinyl-siding': f('Vinyl lap siding', 'exterior', ['exterior'], true, '#e7e5df'),
  'timber-cladding': f('Timber cladding', 'exterior', ['exterior', 'interiorWalls']),
  brick: f('Brick', 'exterior', ['exterior']),
  stone: f('Stone', 'exterior', ['exterior']),
  stucco: f('Stucco', 'exterior', ['exterior'], true, '#e8e2d6'),
  'concrete-exterior': f('Exterior concrete', 'exterior', ['exterior']),
  // interior walls
  'drywall-painted': f('Painted drywall', 'interior', ['interiorWalls', 'ceiling'], true, '#f1efe9'),
  plywood: f('Plywood', 'interior', ['interiorWalls', 'floor', 'ceiling']),
  osb: f('OSB', 'interior', ['interiorWalls', 'floor', 'ceiling']),
  'timber-interior': f('Interior timber', 'interior', ['interiorWalls', 'ceiling', 'trim']),
  shiplap: f('Shiplap boards (painted)', 'interior', ['interiorWalls', 'ceiling'], true, '#f4f2ec'),
  beadboard: f('Beadboard panelling (painted)', 'interior', ['interiorWalls', 'ceiling'], true, '#f4f2ec'),
  'board-and-batten': f('Board and batten (painted)', 'interior', ['interiorWalls', 'exterior'], true, '#e9e6df'),
  'tile-subway': f('Subway tile, 3 × 6 in (ceramic)', 'interior', ['interiorWalls'], true, '#f7f7f4'),
  // flooring
  hardwood: f('Hardwood', 'flooring', ['floor']),
  laminate: f('Laminate', 'flooring', ['floor']),
  'vinyl-plank': f('Vinyl plank', 'flooring', ['floor']),
  'tile-ceramic': f('Ceramic tile', 'flooring', ['floor', 'interiorWalls']),
  'tile-porcelain': f('Porcelain tile', 'flooring', ['floor', 'interiorWalls']),
  'tile-square': f('Square tile, 12 × 12 in (ceramic)', 'flooring', ['floor', 'interiorWalls'], true, '#d9d6cf'),
  carpet: f('Carpet', 'flooring', ['floor']),
  'concrete-floor': f('Concrete floor', 'flooring', ['floor']),
  // ceilings
  'ceiling-acoustic': f('Acoustic ceiling tiles', 'ceiling', ['ceiling']),
  // roofing
  'roof-corrugated': f('Corrugated metal roofing', 'roofing', ['roof'], true, '#9aa3ad'),
  'standing-seam': f('Standing seam metal', 'roofing', ['roof'], true, '#4b5563'),
  'asphalt-shingles': f('Asphalt shingles', 'roofing', ['roof']),
  membrane: f('Membrane roofing', 'roofing', ['roof']),
  'clay-tiles': f('Clay roof tiles', 'roofing', ['roof']),
  flashing: f('Metal flashing', 'roofing', ['trim']),
  // other
  glass: f('Glass', 'other', []),
  stainless: f('Stainless steel', 'other', ['trim']),
  'brushed-aluminium': f('Brushed aluminium', 'other', ['trim']),
  plastic: f('Plastic', 'other', ['trim'], true, '#f8fafc'),
  rubber: f('Rubber', 'other', ['floor']),
  insulation: f('Insulation', 'other', ['interiorWalls'], true, '#f4c2c2'),
  concrete: f('Concrete', 'other', ['floor', 'interiorWalls']),
  'paint-white': f('White paint', 'other', ['trim', 'interiorWalls', 'ceiling'], true, '#f8fafc'),
  // site
  grass: f('Grass', 'site', []),
  gravel: f('Gravel', 'site', ['floor']),
  soil: f('Soil', 'site', []),
  asphalt: f('Asphalt', 'site', ['floor']),
  paving: f('Paving stones', 'site', ['floor']),
} as const satisfies Record<string, FinishDef>;

export type FinishId = keyof typeof FINISHES;
export const FINISH_IDS = Object.keys(FINISHES) as FinishId[];
export const isFinishId = (s: unknown): s is FinishId => typeof s === 'string' && s in FINISHES;

/** Ground finishes for the site around the design (drawn in 3D; never a quantity). */
export const SITE_GROUND_FINISHES = ['grass', 'gravel', 'soil', 'paving', 'asphalt', 'concrete'] as const satisfies readonly FinishId[];
export type SiteGroundFinish = (typeof SITE_GROUND_FINISHES)[number];
export const isSiteGround = (s: unknown): s is SiteGroundFinish => (SITE_GROUND_FINISHES as readonly unknown[]).includes(s);
/** The site around the design (realistic-renderer directive §8). */
export interface SiteSettings {
  /** ground surface; grass when not set */
  ground?: SiteGroundFinish;
}

/**
 * Quick paint colours for paintable finishes (plain descriptive names: not a manufacturer's
 * colours). Any other colour can still be picked.
 */
export const PAINT_COLORS: readonly (readonly [string, string])[] = [
  ['#f8fafc', 'White'],
  ['#f1efe9', 'Warm white'],
  ['#e7e1d6', 'Cream'],
  ['#d6d0c4', 'Greige'],
  ['#c9ccce', 'Light grey'],
  ['#8d9296', 'Mid grey'],
  ['#3f4448', 'Charcoal'],
  ['#1f2124', 'Black'],
  ['#b7c4ae', 'Sage'],
  ['#5f7a61', 'Forest green'],
  ['#b9cbd8', 'Soft blue'],
  ['#2f4a66', 'Navy'],
  ['#c58b6b', 'Terracotta'],
  ['#e2c27a', 'Ochre'],
];
/** Named exterior looks: a finish of the catalog in one step (a drawing choice, not a paint product). */
export const EXTERIOR_LOOKS: readonly (readonly [string, FinishChoice])[] = [
  ['Architectural Graphite', { id: 'painted-steel', color: '#3b3f44' }],
  ['Charcoal', { id: 'painted-steel', color: '#2c2f33' }],
  ['Satin black', { id: 'painted-steel', color: '#17191b' }],
  ['White', { id: 'painted-steel', color: '#eef0f0' }],
  ['Navy', { id: 'painted-steel', color: '#1f3550' }],
  ['Forest green', { id: 'painted-steel', color: '#2f4a38' }],
  ['Beige', { id: 'painted-steel', color: '#cdbfa5' }],
  ['Weathered steel', { id: 'weathered-steel' }],
  ['Corten', { id: 'corten' }],
  ['Wood cladding', { id: 'timber-cladding' }],
  ['Fibre cement siding', { id: 'fibre-cement', color: '#b9bcb6' }],
  ['Stucco', { id: 'stucco', color: '#e8e2d6' }],
  ['Stone', { id: 'stone' }],
  ['Brick', { id: 'brick' }],
];

/** The finish chosen for a surface: a catalog id and, for paintable finishes, a colour. */
export interface FinishChoice {
  id: FinishId;
  /** #rrggbb, paintable finishes only */
  color?: string;
}
export type Finishes = Partial<Record<FinishSurface, FinishChoice>>;

/** Finishes offered for a surface, in catalog order. */
export function finishesFor(surface: FinishSurface): FinishId[] {
  return FINISH_IDS.filter((id) => (FINISHES[id].surfaces as readonly FinishSurface[]).includes(surface));
}

/** The colour a choice is drawn in: its own, else the finish default (paintable only). */
export function finishColor(c: FinishChoice | undefined): string | undefined {
  if (!c) return undefined;
  const d = FINISHES[c.id];
  return d.paintable ? (c.color ?? d.color) : undefined;
}

/** Surfaces each kind of item has a finish for (containers, interior walls, decks, stairs, roofs). */
export function finishSurfacesOf(e: Entity): FinishSurface[] {
  switch (e.kind) {
    case 'container':
      return ['exterior', 'interiorWalls', 'floor', 'ceiling', 'roof'];
    case 'wall':
      return ['interiorWalls'];
    case 'outdoor': {
      const d = OUTDOOR_DEFS[e.type];
      const k = d.kind;
      if (k === 'site') return d.site === 'paving' ? ['floor'] : d.site === 'fence' ? ['exterior'] : [];
      return k === 'roof' ? ['roof'] : k === 'deck' || k === 'stairs' ? ['floor'] : [];
    }
    default:
      return [];
  }
}
