/**
 * Saved walkthrough viewpoints and tours (3D directive §8). Kept in the design file so they travel
 * with the project. A viewpoint is a standing place on a level (plan millimetres) and a view
 * direction; the walk view finds the floor under it again when it is used, so a viewpoint stays
 * valid when finishes or furniture change. Viewpoints and tours never change quantities.
 */

/** A named standing place and view direction for the first-person walk. */
export interface Viewpoint {
  id: string;
  name: string;
  levelId: string;
  /** plan position of the walker's feet, mm */
  x: number;
  y: number;
  /**
   * Heading in degrees, the walk camera's convention: 0 looks towards plan −y (north), 90 towards
   * plan −x (west). Normalised to [0, 360).
   */
  yawDeg: number;
  /** −80 (down) … 80 (up) */
  pitchDeg: number;
}

/** One stop of a tour: walk to the viewpoint, turn to its view, wait. */
export interface TourStop {
  viewpointId: string;
  /** seconds to stay at the stop */
  dwellS: number;
}

/** An ordered list of viewpoints, walked one after another along clearance-aware paths. */
export interface Tour {
  id: string;
  name: string;
  stops: TourStop[];
}

export interface WalkthroughData {
  viewpoints: Viewpoint[];
  tours: Tour[];
}

export const WALKTHROUGH_LIMITS = Object.freeze({
  maxViewpoints: 200,
  maxTours: 50,
  maxStops: 100,
  maxNameLength: 80,
  maxDwellS: 60,
  maxPitchDeg: 80,
});

/** Yaw in degrees normalised to [0, 360). */
export function normaliseYawDeg(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r === 360 ? 0 : r;
}
