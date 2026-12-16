/**
 * Guided tours and click-to-walk (3D directive §8), pure: no three.js, millimetres, radians and
 * seconds. A tour is planned leg by leg before it plays (planTour); an unreachable stop rejects
 * the whole tour with the stop named, so a tour never plays half a route. The player walks each
 * leg with the walker physics (walkStep), turns to the stop's view, waits, and goes on. Any user
 * movement pauses it (the view calls pause); resume carries on from where the walker is.
 */
import type { Viewpoint } from '@contain3r/model/v4';
import { NavPlanner, followInput, headingTo, startFollow, turnTowards, type FollowState, type NavOptions, type NavPoint, type PathFailure } from './nav.js';
import { DEFAULT_WALK, standAt, walkStep, type CollisionWorld, type WalkParams, type WalkState } from './walk.js';

export interface TourStopPlan {
  point: NavPoint;
  /** view at the stop (radians), or null to keep looking where the walk went */
  yaw: number | null;
  pitch: number | null;
  dwellS: number;
  label: string;
}

export interface TourLeg extends TourStopPlan {
  route: NavPoint[];
}

export type TourPlan =
  | { ok: true; legs: TourLeg[]; lengthMm: number }
  | { ok: false; stopIndex: number; label: string; reason: PathFailure };

const DEG = Math.PI / 180;

/** Where a viewpoint stands (the floor under it on its level), or null when the body does not fit. */
export function viewpointStand(w: CollisionWorld, v: Viewpoint, levelElevationMm: number, p: WalkParams = DEFAULT_WALK): NavPoint | null {
  return standAt(w, v.x, v.y, levelElevationMm, p);
}

/** A viewpoint's view direction in radians. */
export function viewpointLook(v: Viewpoint): { yaw: number; pitch: number } {
  return { yaw: v.yawDeg * DEG, pitch: v.pitchDeg * DEG };
}

/** Plan every leg of a tour from `start` (with a kept planner, or a fresh one for a world). */
export function planTour(nav: NavPlanner | CollisionWorld, start: NavPoint, stops: readonly TourStopPlan[], p: WalkParams = DEFAULT_WALK, opts: NavOptions = {}): TourPlan {
  const planner = nav instanceof NavPlanner ? nav : new NavPlanner(nav, p, opts);
  const legs: TourLeg[] = [];
  let from = start;
  let length = 0;
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i]!;
    let route: NavPoint[];
    if (Math.hypot(s.point.x - from.x, s.point.z - from.z) < 1 && Math.abs(s.point.feet - from.feet) < 1) route = [from, s.point];
    else {
      const r = planner.find(from, s.point);
      if (!r.ok) return { ok: false, stopIndex: i, label: s.label, reason: r.reason };
      route = r.points;
      length += r.lengthMm;
    }
    legs.push({ ...s, route });
    from = s.point;
  }
  return { ok: true, legs, lengthMm: length };
}

export type TourPhase = 'walk' | 'turn' | 'dwell';
export type TourStatus = 'playing' | 'paused' | 'done' | 'stuck';

export interface TourView {
  walker: WalkState;
  yaw: number;
  pitch: number;
}

/** Plays planned legs one after another. */
export class TourPlayer {
  leg = 0;
  phase: TourPhase = 'walk';
  status: TourStatus = 'playing';
  dwellLeft = 0;
  private follow: FollowState = startFollow();

  /**
   * @param speed 0…1 of the walking speed
   * @param turnRate how fast the view turns (rad/s); lower with reduced motion
   */
  constructor(
    readonly legs: readonly TourLeg[],
    public speed = 1,
    public turnRate = 2.5,
  ) {
    if (!legs.length) this.status = 'done';
  }

  get current(): TourLeg | null {
    return this.legs[this.leg] ?? null;
  }
  get active() {
    return this.status === 'playing' || this.status === 'paused';
  }
  pause() {
    if (this.status === 'playing') this.status = 'paused';
  }
  /**
   * Carry on. A paused walk re-plans the rest of the current leg from where the walker now is
   * (the user may have walked away), using `replan`; false when that is no longer possible.
   */
  resume(replan?: (from: NavPoint, to: NavPoint) => NavPoint[] | null, at?: NavPoint): boolean {
    if (this.status !== 'paused') return this.status === 'playing';
    const leg = this.current;
    if (leg && this.phase === 'walk' && replan && at) {
      const r = replan(at, leg.point);
      if (!r) {
        this.status = 'stuck';
        return false;
      }
      (this.legs as TourLeg[])[this.leg] = { ...leg, route: r };
      this.follow = startFollow();
    }
    this.status = 'playing';
    return true;
  }
  stop() {
    this.status = 'done';
  }
  /** Skip to the next stop (its leg is walked from the current stop). */
  private next() {
    this.leg++;
    this.phase = 'walk';
    this.follow = startFollow();
    if (this.leg >= this.legs.length) this.status = 'done';
  }

  /** Advance by dt seconds. While paused or finished the walker still settles (gravity, slowing). */
  step(w: CollisionWorld, view: TourView, dt: number, p: WalkParams = DEFAULT_WALK): TourView {
    const idle = (v: TourView) => ({ ...v, walker: walkStep(w, v.walker, { forward: 0, strafe: 0, run: false, yaw: v.yaw }, dt, p) });
    const leg = this.current;
    if (this.status !== 'playing' || !leg) return idle(view);
    let { yaw, pitch } = view;
    const turn = this.turnRate * dt;
    if (this.phase === 'walk') {
      const r = followInput(view.walker, leg.route, this.follow, dt, this.speed, p);
      this.follow = r.state;
      if (r.status === 'stuck') {
        this.status = 'stuck';
        return idle(view);
      }
      if (r.status === 'arrived') {
        this.phase = leg.yaw === null ? 'dwell' : 'turn';
        this.dwellLeft = leg.dwellS;
        return idle(view);
      }
      const input = r.input!;
      yaw = turnTowards(yaw, input.yaw, turn);
      pitch = turnTowards(pitch, 0, turn * 0.5);
      return { walker: walkStep(w, view.walker, input, dt, p), yaw, pitch };
    }
    if (this.phase === 'turn') {
      yaw = turnTowards(yaw, leg.yaw ?? yaw, turn);
      pitch = turnTowards(pitch, leg.pitch ?? pitch, turn * 0.5);
      if (yaw === (leg.yaw ?? yaw) && pitch === (leg.pitch ?? pitch)) this.phase = 'dwell';
      return idle({ ...view, yaw, pitch });
    }
    // dwell
    this.dwellLeft -= dt;
    if (this.dwellLeft <= 0) this.next();
    return idle(view);
  }
}

/** Heading the walk camera should have to look from a stand point at a plan point. */
export function lookFrom(a: NavPoint, x: number, z: number): number {
  return headingTo(a.x, a.z, x, z);
}
