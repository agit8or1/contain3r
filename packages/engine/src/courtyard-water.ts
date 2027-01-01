/**
 * Rain in a courtyard that containers enclose (owner's brief of 2026-12-31, section 11): what falls and runs into it,
 * the doors it could reach, and what of its drainage is not entered. Only arithmetic on the drawing: no drain or pipe is
 * sized, because that takes the rainfall of the place and the height of the outlet.
 */
import { OPENING_DEFS, YARD_OVERFLOW_LABELS, YARD_SURFACE_LABELS, yardPlanOf, type Design, type OpeningEntity, type YardDrainage, type YardSurface } from '@contain3r/model/v4';
import { containsPt, envelope, openingHost, openingPlacement, type Courtyard } from '@contain3r/geometry';
import { roofingSurvey } from './roofing.js';

const SF = 92903.04;
/** US gallons of one inch of water on one square foot: 144 in³ ÷ 231 in³ per gallon */
export const GAL_PER_SF_INCH = 144 / 231;

export interface CourtyardWater {
  yard: Courtyard;
  areaSf: number;
  /** roof that drains into it, in plan; null while that is not known */
  roofSf: number | null;
  /** original roofs beside it that nobody has looked at: their water may come too */
  unseenRoofs: string[];
  /** its drainage as entered */
  plan: YardDrainage;
  /** water to lead away for every inch of rain, courtyard and known roofs */
  galPerInch: number;
  /** doors that open onto it */
  doors: string[];
  /** what nobody has entered yet, in words */
  missing: string[];
  /** entered, and wrong whatever the rainfall is */
  faults: string[];
  /** what follows from a pump */
  notes: string[];
  /** every surface with its area; empty until one is chosen */
  surfaces: { surface: YardSurface; sf: number }[];
}

/** The surfaces of a courtyard: those entered with an area, and the main one on what is left. */
export function yardSurfaces(areaSf: number, p: YardDrainage): { surface: YardSurface; sf: number }[] {
  const out = new Map<YardSurface, number>();
  for (const m of p.mixed ?? []) out.set(m.surface, (out.get(m.surface) ?? 0) + m.sf);
  const left = areaSf - [...out.values()].reduce((t, x) => t + x, 0);
  if (p.surface && left > 0) out.set(p.surface, (out.get(p.surface) ?? 0) + left);
  return [...out].map(([surface, sf]) => ({ surface, sf }));
}

export interface YardFlow {
  inPerHour: number;
  /** US gallons a minute while it falls, everything running off; with unknown roofs, at least this */
  gpm: number;
  gallons: number;
}
/** How fast water comes at the rainfall entered: the rate says what a pipe has to take, the sum does not. */
export function yardFlow(y: Pick<CourtyardWater, 'galPerInch' | 'plan'>): YardFlow | null {
  const r = y.plan.rain;
  return r ? { inPerHour: (r.inches * 60) / r.minutes, gpm: (y.galPerInch * r.inches) / r.minutes, gallons: y.galPerInch * r.inches } : null;
}
/** Steepest even fall the pipe can have to its outlet, in percent; null while not entered. It says nothing of its size. */
export const yardPipeFall = (p: YardDrainage): number | null => (p.dropMm === undefined || !p.runMm ? null : (p.dropMm / p.runMm) * 100);

export function courtyardWater(d: Design): CourtyardWater[] {
  const ground = d.levels[0];
  if (!ground || d.roofing?.courtyards?.covered) return [];
  const yards = envelope(d, ground.id).courtyards;
  if (!yards.length) return [];
  const roofs = roofingSurvey(d);
  const doors = Object.values(d.entities).filter((e): e is OpeningEntity => e.kind === 'opening' && e.levelId === ground.id && OPENING_DEFS[e.type].kind === 'door');
  return yards.map((yard): CourtyardWater => {
    const plan = yardPlanOf(d.weatherproofing, yard.containerIds);
    const here = (e: { against: string; courtyardId?: string }) => e.against === 'courtyard' && (e.courtyardId === yard.id || yards.length === 1);
    const unseenRoofs = (roofs?.plans ?? []).filter((p) => p.factory && p.auto && p.part.edges.some(here)).map((p) => p.part.containerId);
    const inside = (x: number, y: number) => yard.rects.some((r) => containsPt(r, { x, y }));
    const onto = doors.filter((o) => {
      const host = openingHost(d, o);
      const p = host?.kind === 'container' ? openingPlacement(o, host) : null;
      return !!p && [300, -300].some((k) => inside(p.center.x + p.normal.x * k, p.center.y + p.normal.y * k));
    });
    // a roof with several low sides gives each its share by the length of its eaves
    const roofSf = roofs && !unseenRoofs.length
      ? roofs.plans.reduce((n, p) => {
          const eaves = p.part.edges.filter((e) => p.eaveSides.includes(e.side));
          const all = eaves.reduce((s, e) => s + e.lengthMm, 0);
          const into = eaves.filter(here).reduce((s, e) => s + e.lengthMm, 0);
          return n + (all ? (p.part.planMm2 / SF) * (into / all) : 0);
        }, 0)
      : null;
    const areaSf = yard.areaMm2 / SF;
    const missing = [
      ...(plan.surface ? [] : ['its surface']),
      ...(plan.stepMm === undefined ? ['how far it lies below the door sills'] : []),
      ...(plan.fallPct === undefined ? ['its fall to the drain'] : []),
      ...(plan.drains === undefined ? ['the number of drains'] : []),
      ...(plan.overflow ? [] : ['the way out when a drain is blocked']),
      ...(yardPipeFall(plan) === null && !plan.designedBy ? ['how deep the outlet lies and how long the pipe to it is'] : []),
      ...(plan.rain || plan.designedBy ? [] : ['the rainfall to plan for, with its source']),
      ...(plan.cleanout ? [] : ['a place to clean the pipe from']),
      ...(d.conditions?.drainage ? [] : ['where the water goes (Building site)']),
      ...(roofSf === null ? [unseenRoofs.length ? `how much roof water runs into it: nobody has seen which way ${unseenRoofs.length === 1 ? 'the original roof beside it drains' : `the ${unseenRoofs.length} original roofs beside it drain`}` : 'how much roof water runs into it: no roof is designed'] : []),
      ...(plan.designedBy ? [] : ['who sized the drains and pipes, for which rainfall']),
    ];
    const entered = (plan.mixed ?? []).reduce((t, m) => t + m.sf, 0);
    const faults = [
      ...(entered > areaSf + 1 ? [`Its parts come to ${Math.round(entered)} sq ft, more than its ${Math.round(areaSf)}.`] : []),
      ...(plan.dropMm !== undefined && plan.dropMm <= 0 && !plan.pump ? ['The outlet is not lower than the drain: water does not run there by itself. It needs a lower outlet or a pump.'] : []),
      ...(plan.stepMm !== undefined && plan.stepMm <= 0 && onto.length ? ['Its surface is as high as the door sills: water runs in at the doors before it runs off.'] : []),
      ...(plan.fallPct === 0 ? ['It has no fall: water stands on it.'] : []),
      ...(plan.drains === 0 ? ['It has no drain, and the containers close it on every side.'] : []),
      ...(plan.overflow === 'none' ? ['Nothing leads the water out when a drain is blocked.'] : []),
    ];
    const notes = plan.pump
      ? [
          `A pump needs power${plan.pump === 'mains' ? ' from the house: a storm that cuts the power stops it' : ', here with a backup that has to be tested'}. When it stops, the water has only the overflow. It needs to be reached, cleaned and tried out, and replaced in time.`,
          ...(plan.dropMm !== undefined && plan.dropMm > 0 ? ['By the heights entered water could run out without a pump: ask for that first.'] : []),
        ]
      : [];
    return { notes, surfaces: yardSurfaces(areaSf, plan), yard, areaSf, roofSf, unseenRoofs, plan, galPerInch: (areaSf + (roofSf ?? 0)) * GAL_PER_SF_INCH, doors: onto.map((o) => o.id), missing, faults };
  });
}

/** inches of rain in all, not in an hour: how much falls says how much has to go, not how fast */
export const STORM_IN = [1, 3, 6, 10] as const;
export interface StormRow {
  rainIn: number;
  /** straight from the sky, US gallons */
  skyGal: number;
  /** from the roofs that drain into it; null while not known */
  roofGal: number | null;
  /** how deep it stands with every way out blocked and nothing soaking in; with unknown roofs, at least this */
  depthIn: number;
  /** that is above the sills of its doors; null without the height of the sills */
  overSills: boolean | null;
}
/** What a courtyard has to take when it rains this much, and how deep the water stands with its drains blocked. Arithmetic only. */
export const stormRows = (y: Pick<CourtyardWater, 'areaSf' | 'roofSf' | 'plan'>): StormRow[] =>
  STORM_IN.map((rainIn) => {
    const depthIn = (rainIn * (y.areaSf + (y.roofSf ?? 0))) / y.areaSf;
    return {
      rainIn,
      skyGal: y.areaSf * GAL_PER_SF_INCH * rainIn,
      roofGal: y.roofSf === null ? null : y.roofSf * GAL_PER_SF_INCH * rainIn,
      depthIn,
      overSills: y.plan.stepMm === undefined ? null : depthIn * 25.4 > y.plan.stepMm,
    };
  });

/** The drainage of a courtyard as entered, for the drawing. */
export function yardPlanText(p: YardDrainage): string[] {
  return [
    ...(p.surface ? [YARD_SURFACE_LABELS[p.surface]] : []),
    ...(p.mixed ?? []).map((m) => `${YARD_SURFACE_LABELS[m.surface]} ${Math.round(m.sf)} sq ft`),
    ...(p.pump ? ['pumped'] : []),
    ...(p.drains ? [`${p.drains} drain${p.drains === 1 ? '' : 's'}, places for planning`] : []),
    ...(p.fallPct ? [`falls ${p.fallPct}% to the drain`] : []),
    ...(p.overflow && p.overflow !== 'none' ? [`overflow: ${YARD_OVERFLOW_LABELS[p.overflow].toLowerCase()}`] : []),
  ];
}
