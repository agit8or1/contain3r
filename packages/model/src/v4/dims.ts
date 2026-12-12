/** Basic dimensional helpers for v4 entities (millimetres). */
import { DEFAULT_LEVEL_HEIGHT_MM, FURNITURE_DEFS } from './catalog.js';
import { CONTAINER_SPECS } from './specs.js';
import type { ContainerEntity, Design, Entity, FurnitureEntity, Rotation, Side, WallEntity } from './types.js';

export interface Dims {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

export function containerDims(c: Pick<ContainerEntity, 'spec' | 'custom'>): Dims {
  if (c.spec === 'custom') return c.custom ?? { lengthMm: 6058, widthMm: 2438, heightMm: 2591 };
  const e = CONTAINER_SPECS[c.spec].external;
  return { lengthMm: e.lengthMm, widthMm: e.widthMm, heightMm: e.heightMm };
}

export function containerLabel(c: Pick<ContainerEntity, 'spec' | 'custom' | 'label'>): string {
  if (c.label) return c.label;
  if (c.spec === 'custom') return 'Custom container';
  return CONTAINER_SPECS[c.spec].label;
}

/** Side lengths: N and S run along the container length, E and W along its width. */
export function sideLengthMm(c: Pick<ContainerEntity, 'spec' | 'custom'>, side: Side): number {
  const d = containerDims(c);
  return side === 'N' || side === 'S' ? d.lengthMm : d.widthMm;
}

/**
 * Length of the face an opening sits on: a container side, or the length of an interior wall
 * (an opening on a wall uses side 'N' or 'S' only to say which face its door swings towards).
 */
export function hostSideLengthMm(host: ContainerEntity | WallEntity, side: Side): number {
  return host.kind === 'wall' ? Math.hypot(host.x2 - host.x1, host.y2 - host.y1) : sideLengthMm(host, side);
}

/** Clamp an opening's centre offset so the opening lies on its side (centred if it is too wide). */
export function clampOffset(offsetMm: number, sideLen: number, widthMm: number): number {
  if (!Number.isFinite(offsetMm) || widthMm >= sideLen) return sideLen / 2;
  const h = widthMm / 2;
  return Math.min(sideLen - h, Math.max(h, offsetMm));
}

export function furnitureDims(f: Pick<FurnitureEntity, 'type'>): Dims {
  const d = FURNITURE_DEFS[f.type];
  return { lengthMm: d.widthMm, widthMm: d.depthMm, heightMm: d.heightMm };
}

export const isQuarterTurn = (r: Rotation) => r === 90 || r === 270;

export function normaliseRotation(deg: number): Rotation {
  return ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as Rotation;
}

/** Entities on a level, in record order. */
export function entitiesOnLevel(d: Design, levelId: string): Entity[] {
  const out: Entity[] = [];
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.levelId === levelId) out.push(e);
  }
  return out;
}

/** Height of each level = tallest container on it (or the default when it has none). */
export function levelHeightsMm(d: Design): number[] {
  const h = new Map<string, number>();
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind !== 'container') continue;
    h.set(e.levelId, Math.max(h.get(e.levelId) ?? 0, containerDims(e).heightMm));
  }
  return d.levels.map((l) => h.get(l.id) || DEFAULT_LEVEL_HEIGHT_MM);
}

/** Floor elevation of each level above level 0 (sum of the heights of the levels below). */
export function levelElevationsMm(d: Design): number[] {
  const hs = levelHeightsMm(d);
  const out: number[] = [];
  let z = 0;
  for (let i = 0; i < hs.length; i++) {
    out.push(z);
    z += hs[i]!;
  }
  return out;
}
