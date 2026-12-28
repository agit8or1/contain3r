/**
 * The kinds of foundation side by side for this home and this site (directive R1 2026-12-27, phase 13). What
 * each means here is worked out from the drawing and the site entries: supports to count, how far the ground
 * falls over the home, flood water above the ground. No size, no soil value and no choice: that is an engineer's.
 */
import { foundationSurvey } from '@contain3r/engine';
import { containerRect } from '@contain3r/geometry';
import { FOUNDATION_LABELS, FOUNDATION_SYSTEMS, formatLength, starterFoundation, type ConditionId, type ContainerEntity, type Design, type FoundationSystem } from '@contain3r/model/v4';
import { PLAN_AVERAGES } from '../cost-averages.js';

export const FOUNDATION_OPTIONS_NOTICE = 'A comparison to talk over with an engineer, not a design and not a recommendation. Soil, loads, frost, wind and flood decide which kind is possible and how large it is.';
/** what the choice depends on, in the order it is asked for */
const NEEDS: readonly ConditionId[] = ['soil', 'geotech', 'slopePct', 'frostIn', 'floodZone', 'gradeFt', 'floorFt', 'windMph', 'access'];

export interface FoundationPoint {
  tone: 'fits' | 'against' | 'ask';
  text: string;
}
export interface FoundationOption {
  system: FoundationSystem;
  label: string;
  chosen: boolean;
  /** what the drawing gives to count */
  amount: string;
  /** average prices for that amount; null: no rate is on record */
  dollars: { low: number; high: number } | null;
  points: FoundationPoint[];
}
export interface FoundationOptions {
  options: FoundationOption[];
  /** site conditions that are not entered yet */
  missing: ConditionId[];
}

const FT = 304.8;
const SF_M2 = 0.09290304;

export function foundationOptions(d: Design): FoundationOptions | null {
  const ground = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === d.levels[0]?.id);
  if (!ground.length) return null;
  const site = d.conditions ?? {};
  const num = (id: ConditionId) => (typeof site[id]?.value === 'number' ? (site[id]!.value as number) : null);
  const len = (mm: number) => formatLength(mm, d.units);
  const area = (sf: number) => (d.units === 'metric' ? `${Math.round(sf * SF_M2)} m²` : `${Math.round(sf)} sq ft`);
  const rects = ground.map(containerRect);
  const longest = Math.max(Math.max(...rects.map((r) => r.maxX)) - Math.min(...rects.map((r) => r.minX)), Math.max(...rects.map((r) => r.maxY)) - Math.min(...rects.map((r) => r.minY)));
  const [slope, frost, grade, floor, flood] = [num('slopePct'), num('frostIn'), num('gradeFt'), num('floorFt'), num('floodFt')];
  const fall = slope ? (longest * slope) / 100 : 0;
  const wet = grade !== null && flood !== null && flood > grade ? (flood - grade) * FT : 0;
  const under = grade !== null && floor !== null && floor > grade ? (floor - grade) * FT : null;
  // the zones of the flood maps with waves: V, VE, V1 to V30
  const waves = /^\s*(zone\s+)?V(E|\d{1,2})?\b/i.test(String(site.floodZone?.value ?? ''));
  const removed = Object.values(d.entities).filter((e) => e.kind === 'join' && ground.some((c) => c.id === e.a)).length;

  const option = (system: FoundationSystem): FoundationOption => {
    const survey = foundationSurvey({ ...d, foundation: { ...(d.foundation ?? { ...starterFoundation(), shareCorners: true }), system } })!;
    const points: FoundationPoint[] = [];
    const say = (tone: FoundationPoint['tone'], text: string) => void points.push({ tone, text });
    const single = system === 'piers' || system === 'piles';
    if (fall) {
      if (system === 'slab') say('against', `The ground falls about ${len(fall)} over the home (${slope} % over ${len(longest)}): it has to be cut or filled level first.`);
      else if (single) say('fits', `The ground falls about ${len(fall)} over the home (${slope} % over ${len(longest)}): supports of different heights can take that up.`);
      else say('ask', `The ground falls about ${len(fall)} over the home (${slope} % over ${len(longest)}): the concrete has to step down with it.`);
    }
    if (frost) {
      if (system === 'slab') say('ask', `The ground freezes ${len(frost * 25.4)} deep: ask how the edge of the slab is kept from heaving.`);
      else say('ask', `The ground freezes ${len(frost * 25.4)} deep: it is usual to found below that, so every ${single ? 'support' : 'trench'} gets at least that deep.`);
    }
    if (waves) {
      if (single) say('fits', 'The flood zone entered is one with waves. Building codes ask for an open foundation on piles or columns there (IRC R322.3): ask the building department.');
      else say('against', 'The flood zone entered is one with waves. Building codes ask for an open foundation on piles or columns there (IRC R322.3): ask the building department.');
    }
    if (wet) {
      if (system === 'slab') say('against', `Flood water is expected ${len(wet)} above the ground, and a slab leaves the floor close to the ground.`);
      else say('ask', `Flood water is expected ${len(wet)} above the ground: the floor has to be held above it.`);
    }
    if (removed) {
      const cut = `${removed} removed container wall${removed === 1 ? '' : 's'}`;
      if (single) say('ask', `${cut}: the posts at the ends of the new beams need a support of their own, which is not counted yet.`);
      else say('fits', `${cut}: there is concrete along the walls, where posts at the ends of the new beams can stand if the engineer sizes it for them.`);
    }
    if (system === 'slab') say('against', 'Pipes under the floor are cast in: they have to be right before the concrete, and cannot be reached later.');
    else say('fits', `Pipes under the floor can be reached and changed later, if there is room to get under${under === null ? '' : `: by the elevations entered there is ${len(under)} from the ground to the finished floor`}.`);
    if (system === 'continuous-footing') say('ask', 'With walls on the footings the space below can be closed as a crawlspace: enter the walls, openings for air and ways in under Foundation, and they are counted.');
    if (system === 'piles') say('ask', 'Piles are put in by a specialist with a machine that has to reach every support; most kinds need little or no concrete.');
    const amount = single ? `${survey.supports} supports` : system === 'slab' ? `${area(survey.slabSf)} of slab` : `${len(survey.outlineFt * FT)} along the outline, ${len(survey.underWallsFt * FT)} under every wall${system === 'grade-beams' ? `, on ${survey.supports} piers` : ''}`;
    const rate = system === 'piers' ? { of: PLAN_AVERAGES['plan.pier'], n: survey.supports } : system === 'slab' ? { of: PLAN_AVERAGES['plan.slab'], n: survey.slabSf } : null;
    return { system, label: FOUNDATION_LABELS[system], chosen: d.foundation?.system === system, amount, dollars: rate && { low: Math.round(rate.of.low * rate.n), high: Math.round(rate.of.high * rate.n) }, points };
  };
  return { options: FOUNDATION_SYSTEMS.map(option), missing: NEEDS.filter((id) => site[id] === undefined) };
}
