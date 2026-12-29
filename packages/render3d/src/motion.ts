/**
 * Lighter drawing while the camera moves (graphics overhaul, phase 3): only where frames come too slowly, and
 * only until the view rests. Pure; the viewport measures and draws.
 */
/** 0: everything. 1: no ambient occlusion, the shadows of the last full frame. 2: fewer pixels as well. */
export type MotionLevel = 0 | 1 | 2;
export interface MotionState {
  level: MotionLevel;
  /** slow frames one after another */
  slow: number;
}
export const MOTION_START: Readonly<MotionState> = Object.freeze({ level: 0, slow: 0 });
/** a frame that keeps the picture waiting longer than this is slow: under about 35 a second */
export const SLOW_FRAME_MS = 28;
/** so many in a row, so that one hiccup changes nothing */
const IN_A_ROW = 3;
/** share of the pixels along each edge at level 2 */
export const MOTION_PIXELS = 0.7;
/** this long without a movement and the view is at rest, ms */
export const MOTION_REST_MS = 160;

/**
 * After a frame drawn while the camera moved, that took `ms`. The level is only ever raised: going back up
 * between two movements would make the picture flicker. It starts again when the settings change.
 */
export function motionAfter(s: MotionState, ms: number): MotionState {
  if (!(ms > SLOW_FRAME_MS)) return s.slow ? { ...s, slow: 0 } : s;
  if (s.level === 2) return s;
  return s.slow + 1 >= IN_A_ROW ? { level: (s.level + 1) as MotionLevel, slow: 0 } : { ...s, slow: s.slow + 1 };
}
