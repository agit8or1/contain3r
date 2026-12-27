/**
 * The finished faces of a container's interior: how far the finishes stand inside the steel, face by face.
 * One definition for the plans, the 3D model, the checks and the schedules (directive 2026-12-26 §1, §4).
 *
 * With an insulation design the build-up is the thickness of its layers (engine: `faceBuilds`). Without
 * one, a typical furred and boarded lining is ASSUMED, and everything that prints it says so.
 */
import type { ContainerEntity } from '@contain3r/model/v4';
import { interiorRect, interiorHeightMm } from './rooms.js';
import type { Rect } from './footprint.js';

/** Build-up inside the steel on each face of the plan, on the floor and under the roof, mm. */
export interface FaceBuild {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  floor: number;
  ceiling: number;
}
/** Assumed wall lining when no insulation design is entered: furring, insulation and gypsum board. */
export const ASSUMED_LINING_MM = 64;
/** Assumed ceiling lining. */
export const ASSUMED_CEILING_MM = 40;
export const ASSUMED_BUILD: Readonly<FaceBuild> = Object.freeze({ minX: ASSUMED_LINING_MM, maxX: ASSUMED_LINING_MM, minY: ASSUMED_LINING_MM, maxY: ASSUMED_LINING_MM, floor: 0, ceiling: ASSUMED_CEILING_MM });

/** The interior between the finished faces. */
export function finishedRect(c: ContainerEntity, b: FaceBuild = ASSUMED_BUILD): Rect {
  const r = interiorRect(c);
  const cx = (r.minX + r.maxX) / 2;
  const cy = (r.minY + r.maxY) / 2;
  return { minX: Math.min(cx, r.minX + b.minX), maxX: Math.max(cx, r.maxX - b.maxX), minY: Math.min(cy, r.minY + b.minY), maxY: Math.max(cy, r.maxY - b.maxY) };
}
/** Finished floor to finished ceiling, before beams, ducts and dropped ceilings. */
export const finishedHeightMm = (c: ContainerEntity, b: FaceBuild = ASSUMED_BUILD): number => Math.max(0, interiorHeightMm(c) - b.floor - b.ceiling);
