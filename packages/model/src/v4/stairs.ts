/**
 * Stair geometry (drawing and screening only).
 *
 * A stair element rises one floor-to-floor height along its local depth. Its riser count is set
 * by the user (`risers`); without one, the drawing default below is used. The resulting riser
 * height and going are DESIGN VALUES TO CHECK, not code-compliant values: the applicable building
 * code (stair rules are screened in ROADMAP Phase 8) and the stair manufacturer decide.
 */
import type { Entity, OutdoorEntity, Rotation } from './types.js';

/**
 * Drawing default when no riser count is set: the fewest risers whose height does not exceed
 * 190.5 mm (7½ in). A drawing convention chosen to give a plausible flight — not a code value.
 */
export const DEFAULT_RISER_TARGET_MM = 190.5;
export const RISER_LIMITS = [2, 40] as const;
/** heights a guard or a handrail can be entered with, mm (about 1 to 6 ft): not limits of a code */
export const RAIL_LIMITS = [300, 1830] as const;

/**
 * The `rot` of an item after the plan is turned by `turn` degrees clockwise. A flight rises down the plan at 0,
 * to the right at 90, up at 180 and to the left at 270: against the clock, unlike everything else (kept so that
 * saved designs stay as they are), so a turn is taken off instead of added.
 */
export function turnedRot(e: { kind: Entity['kind']; type?: string; rot: Rotation }, turn: Rotation): Rotation {
  const flight = e.kind === 'outdoor' && (e.type === 'stairs' || e.type === 'stairsInterior' || e.type === 'ramp');
  return ((e.rot + (flight ? 360 - turn : turn)) % 360) as Rotation;
}
/** The way a flight or a ramp rises on the plan (y runs down). */
export const stairUp = (rot: Rotation): { x: number; y: number } => ({ 0: { x: 0, y: 1 }, 90: { x: 1, y: 0 }, 180: { x: 0, y: -1 }, 270: { x: -1, y: 0 } })[rot];

export interface StairGeometry {
  risers: number;
  /** floor-to-floor height / risers */
  riserMm: number;
  /** plan run / risers (each drawn step), along the direction of travel */
  goingMm: number;
  /** total plan run along the direction of travel */
  runMm: number;
  /** true when the riser count was set by the user */
  userSet: boolean;
}

export function stairRisers(s: Pick<OutdoorEntity, 'rot' | 'widthMm' | 'depthMm' | 'risers'>, floorToFloorMm: number): StairGeometry {
  const userSet = typeof s.risers === 'number' && Number.isInteger(s.risers) && s.risers >= RISER_LIMITS[0] && s.risers <= RISER_LIMITS[1];
  const risers = userSet ? s.risers! : Math.min(RISER_LIMITS[1], Math.max(3, Math.ceil(floorToFloorMm / DEFAULT_RISER_TARGET_MM)));
  // the flight runs along the item's local depth (widthMm/depthMm are local sizes)
  const runMm = s.depthMm;
  return { risers, riserMm: floorToFloorMm / risers, goingMm: runMm / risers, runMm, userSet };
}
