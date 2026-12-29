/**
 * Heat through the outside of the home in a year, and what less of it would save (directive R1 2026-12-27, phase
 * 31). Areas come from the drawing, insulation from the rated values entered for its layers, climate, windows,
 * leaks, equipment and price from what a person entered. Nothing is filled in: without a figure there is no result
 * that needs it. Steady heat by degree days; no people, humidity or hours, and the sun only as one figure a person enters, so it compares plans and sizes nothing.
 */
import { ENERGY_FIGURES, clearOf, unitGlassMm2, SURFACE_LABELS, systemFor, type Design, type EnergyFigure, type InsulationDesign, type InsulationLayer, type SurfaceClass } from '@contain3r/model/v4';
import { openingNeighbour } from '@contain3r/geometry';
import { insulationSurvey, layerR, systemPerformance } from './insulation.js';

/** still air inside and wind outside, h·ft²·°F/Btu: the usual planning value for a wall */
export const AIR_FILMS_R = 0.85;
/** heat held by a cubic foot of air, Btu/ft³·°F */
const AIR_HEAT = 0.018;
const BTU_PER_KWH = 3412.14;
/** inside, °F: what load calculations usually take */
export const INSIDE_F = { heat: 70, cool: 75 } as const;
const FT2 = 92903.04;
const FT3 = 28316846.592;

export interface EnergyPart {
  key: SurfaceClass | 'openings' | 'leaks';
  label: string;
  areaSf: number;
  /** Btu/h for each °F between inside and outside */
  ua: number;
}
export interface EnergyUse {
  /** what is not entered, in words; heat is only worked out when nothing for the surfaces is missing */
  missing: { id: EnergyFigure | 'insulation' | 'r-values'; text: string }[];
  parts: EnergyPart[];
  /** Btu/h·°F; null while a surface, the windows or the leaks are not known */
  ua: number | null;
  heat: YearOf | null;
  /** through surfaces and leaks, and the sun when its figures are entered: people, cooking and damp air come on top */
  cool: YearOf | null;
  /** the sun through the glass over the cooling season, kWh of heat, within `cool`; null without its two figures */
  sunKwh: number | null;
  glassSf: number;
  /** Btu/h at the design temperatures entered; null without them. A size to talk about, never one to buy by. */
  peak: { heatBtuh: number | null; coolBtuh: number | null };
  /** the rated insulation is taken as working in full */
  atBest: boolean;
  /** what makes this design's figures too high or too low */
  notes: string[];
}
export interface YearOf {
  /** heat moved in a year, kWh */
  kwh: number;
  /** electricity for it; null without the figure of the equipment */
  electricKwh: number | null;
  dollars: number | null;
}
export const ENERGY_NOTICE =
  'A comparison, not a bill and not a load calculation. Heat through surfaces and leaks by degree days, and the sun through the glass when its figures are entered: without people, cooking, damp air, thermostat settings or the ground under the floor. An energy rater or HVAC designer works out the rest.';

export function energyOf(d: Design): EnergyUse {
  const f = d.energyFigures ?? {};
  const survey = insulationSurvey(d);
  const missing: EnergyUse['missing'] = [];
  const need = (id: EnergyFigure) => { if (f[id] === undefined) missing.push({ id, text: ENERGY_FIGURES[id].label }); };
  const sums = new Map<EnergyPart['key'], EnergyPart>();
  const put = (key: EnergyPart['key'], label: string, areaMm2: number, u: number) => {
    const p = sums.get(key) ?? { key, label, areaSf: 0, ua: 0 };
    p.areaSf += areaMm2 / FT2;
    p.ua += (areaMm2 / FT2) * u;
    sums.set(key, p);
  };
  const works = (f.worksPct ?? 100) / 100;
  const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
  const unknown = new Set<string>();
  let holes = 0;
  let glass = 0;
  let volume = 0;
  for (const c of survey.containers) {
    if (!c.conditioned) continue;
    const s = c.surfaces;
    const areas: Partial<Record<SurfaceClass, number>> = { 'exterior-wall': s.exteriorIn, 'courtyard-wall': s.courtyardIn, 'unconditioned-wall': s.unconditionedIn, roof: s.roofIn, floor: s.floorIn };
    for (const [k, area] of Object.entries(areas) as [SurfaceClass, number][]) {
      if (!(area > 0)) continue;
      const sys = d.insulation ? systemFor(d.insulation, c.id, k) : null;
      const r = sys ? systemPerformance(sys, k).nominalR : 0;
      if (r === null) unknown.add(SURFACE_LABELS[k].toLowerCase());
      put(k, SURFACE_LABELS[k], area, 1 / (AIR_FILMS_R + (r ?? 0) * works));
    }
    const box = d.entities[c.id];
    if (box?.kind !== 'container') continue;
    const others = boxes.flatMap((b) => (b.kind === 'container' && b.id !== c.id && b.levelId === box.levelId ? [b] : []));
    for (const o of Object.values(d.entities)) if (o.kind === 'opening' && o.hostId === c.id && !openingNeighbour(o, box, others)) {
      holes += o.widthMm * o.heightMm;
      glass += clearOf(o)?.glassMm2 ?? unitGlassMm2(o);
    }
    volume += c.finished.finished.L * c.finished.finished.W * c.finished.finished.H;
  }
  if (!survey.containers.some((c) => c.conditioned)) return { missing: [], parts: [], ua: null, heat: null, cool: null, sunKwh: null, glassSf: 0, peak: { heatBtuh: null, coolBtuh: null }, atBest: false, notes: [] };
  if (!d.insulation) missing.push({ id: 'insulation', text: 'An insulation design' });
  if (unknown.size) missing.push({ id: 'r-values', text: `Rated R-values of the layers in: ${[...unknown].sort().join(', ')}` });
  if (holes) need('windowU');
  need('airChanges');
  const known = !missing.length;
  if (holes && f.windowU !== undefined) put('openings', 'Windows and outside doors', holes, f.windowU);
  if (f.airChanges !== undefined) sums.set('leaks', { key: 'leaks', label: 'Air leaks', areaSf: 0, ua: AIR_HEAT * f.airChanges * (volume / FT3) });
  const parts = [...sums.values()];
  const ua = known ? parts.reduce((n, p) => n + p.ua, 0) : null;
  need('hdd');
  if (f.hdd) need('heatCop');
  if (f.cdd) need('coolCop');
  need('priceKwh');
  const sunKwh = f.windowShgc === undefined || f.sunKbtu === undefined ? null : ((glass / FT2) * f.windowShgc * f.sunKbtu * 1000) / BTU_PER_KWH;
  const year = (days: number | undefined, cop: number | undefined, more = 0): YearOf | null => {
    if (ua === null || days === undefined) return null;
    const kwh = (ua * 24 * days) / BTU_PER_KWH + more;
    const electricKwh = cop ? kwh / cop : null;
    return { kwh, electricKwh, dollars: electricKwh !== null && f.priceKwh !== undefined ? electricKwh * f.priceKwh : null };
  };
  const peak = {
    heatBtuh: ua === null || f.coldF === undefined ? null : ua * Math.max(0, INSIDE_F.heat - f.coldF),
    coolBtuh: ua === null || f.hotF === undefined ? null : ua * Math.max(0, f.hotF - INSIDE_F.cool),
  };
  const notes: string[] = [];
  if (parts.some((p) => p.key === 'floor')) {
    if (d.foundation?.system === 'slab') notes.push('The floor stands on a slab: it loses far less than open air under it would take, so its share here is too high.');
    else if (survey.containers.some((c) => c.conditioned && c.surfaces.floorIn > 0 && !(d.insulation && systemFor(d.insulation, c.id, 'floor')))) notes.push('No insulation is chosen for the floor. It is counted with open air under it and without its plywood, which holds a little: its share is somewhat too high.');
  }
  if (f.worksPct === undefined) notes.push('The rated insulation is taken as working in full. Steel ribs, rails and posts carry heat past it, so what passes the insulated surfaces is really more.');
  if (sunKwh !== null) notes.push('The sun is one figure for all glass: which side each window faces, decks, roofs and trees that shade it, blinds and frames are not in it. The sun that helps to heat in winter is not counted.');
  else if (glass) notes.push('The sun through the glass is not counted: in a warm place it is often the larger part of cooling.');
  return { missing, parts, ua, heat: year(f.hdd, f.heatCop), cool: year(f.cdd, f.coolCop, sunKwh ?? 0), sunKwh, glassSf: glass / FT2, peak, atBest: f.worksPct === undefined, notes };
}

export interface EnergyIdea {
  id: 'thicker' | 'floor' | 'windows' | 'sun' | 'leaks';
  text: string;
  /** heat not lost or gained, kWh a year, heating and cooling together */
  savedKwh: number;
  /** a year; null while equipment or price is not entered */
  savedDollars: number | null;
}
const INCH = 25.4;
/** each layer with a rated value per inch, one inch thicker */
const thicker = (i: InsulationDesign): InsulationDesign | null => {
  let any = false;
  const more = (l: InsulationLayer): InsulationLayer => {
    if (l.rPerInch === undefined || l.rValue !== undefined || !l.thicknessMm || !l.enabled || layerR(l) === null) return l;
    any = true;
    return { ...l, thicknessMm: l.thicknessMm + INCH };
  };
  const systems = Object.fromEntries(Object.entries(i.systems).map(([k, s]) => [k, { ...s, layers: s.layers.map(more) }]));
  return any ? { ...i, systems } : null;
};

/** What would lower it, each on its own against the design as it is, largest first. Empty until heat can be worked out. */
export function energyIdeas(d: Design): EnergyIdea[] {
  const now = energyOf(d);
  const f = d.energyFigures ?? {};
  const kwh = (e: EnergyUse) => (e.heat?.kwh ?? 0) + (e.cool?.kwh ?? 0);
  const usd = (e: EnergyUse) => {
    const all = [e.heat, e.cool].filter((y): y is YearOf => !!y && y.kwh > 0);
    return all.some((y) => y.dollars === null) ? null : all.reduce((n, y) => n + y.dollars!, 0);
  };
  if (!kwh(now) || !d.insulation) return [];
  const out: EnergyIdea[] = [];
  const say = (id: EnergyIdea['id'], text: string, next: Design) => {
    const e = energyOf(next);
    const saved = kwh(now) - kwh(e);
    const [a, b] = [usd(now), usd(e)];
    if (e.ua !== null && saved > 1) out.push({ id, text, savedKwh: saved, savedDollars: a === null || b === null ? null : a - b });
  };
  const more = thicker(d.insulation);
  if (more) say('thicker', 'Every insulating layer 1 in thicker, of the same product. Inside the steel it takes that much from the rooms.', { ...d, insulation: more });
  const wall = d.insulation.surfaces['exterior-wall'];
  if (!d.insulation.surfaces.floor && wall && d.foundation?.system !== 'slab') say('floor', 'The floor insulated as well as the outside walls.', { ...d, insulation: { ...d.insulation, surfaces: { ...d.insulation.surfaces, floor: wall } } });
  if (f.windowU !== undefined && f.windowU - 0.1 >= ENERGY_FIGURES.windowU.min) say('windows', 'Windows and doors with a U-factor 0.10 lower.', { ...d, energyFigures: { ...f, windowU: f.windowU - 0.1 } });
  if (f.windowShgc !== undefined && f.sunKbtu !== undefined && f.windowShgc - 0.1 >= ENERGY_FIGURES.windowShgc.min) say('sun', 'Glass that lets in a tenth less of the sun’s heat (SHGC 0.10 lower), or shade that does the same.', { ...d, energyFigures: { ...f, windowShgc: f.windowShgc - 0.1 } });
  if (f.airChanges !== undefined && f.airChanges * 0.75 >= ENERGY_FIGURES.airChanges.min) say('leaks', 'A quarter less air through leaks: careful sealing, shown by a blower door test.', { ...d, energyFigures: { ...f, airChanges: f.airChanges * 0.75 } });
  return out.sort((a, b) => b.savedKwh - a.savedKwh);
}
