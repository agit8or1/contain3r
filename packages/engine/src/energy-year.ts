/**
 * Electricity of the whole home in a year (cost directive, section 49): heating and cooling from `energyOf`, hot water
 * from people and temperatures, light and appliances from their labels. Basic screening by degree days: every figure is
 * entered, a missing one leaves its line open and the sum a least value. No hours, no seasons, no code compliance.
 */
import { ENERGY_FIGURES, type Design, type EnergyFigure } from '@contain3r/model/v4';
import { energyOf } from './energy-use.js';
import { designSnapshot } from './snapshot.js';
import { freshAirNeed } from './moisture.js';

const BTU_PER_KWH = 3412.14;
/** heat that warms a gallon of water by one °F, Btu */
const GALLON_BTU = 8.33;
/** sensible heat of a cubic foot a minute of air, Btu/h·°F */
const AIR_CFM = 1.08;
export interface EnergyLine { id: 'heating' | 'cooling' | 'water' | 'lights' | 'appliances' | 'fans'; label: string; kwh: number | null; how: string; missing: string[] }
export interface EnergyYear {
  lines: EnergyLine[];
  /** of the lines that are known, kWh */
  kwh: number;
  dollars: number | null;
  floorSf: number;
  /** kBtu for each square foot in a year; null while a line is open */
  eui: number | null;
  open: string[];
  /** heat that fresh air takes along in a year at the rate of ASHRAE 62.2, kWh; within no line */
  freshAirKwh: number | null;
}
export function energyYear(d: Design): EnergyYear {
  const f = d.energyFigures ?? {};
  const e = energyOf(d);
  const need = (...ids: EnergyFigure[]) => ids.filter((id) => f[id] === undefined).map((id) => ENERGY_FIGURES[id].label);
  const shell = e.missing.filter((m) => m.id !== 'priceKwh' && m.id !== 'hdd' && m.id !== 'heatCop' && m.id !== 'coolCop').map((m) => m.text);
  const gas = d.energy?.water === 'gas';
  const water = !gas && f.hotGallons !== undefined && f.tankF !== undefined && f.mainsF !== undefined && f.waterEf !== undefined
    ? (f.hotGallons * 365 * GALLON_BTU * Math.max(0, f.tankF - f.mainsF)) / BTU_PER_KWH / f.waterEf : gas ? 0 : null;
  const lines: EnergyLine[] = [
    { id: 'heating', label: 'Heating', kwh: e.heat?.electricKwh ?? (f.hdd === 0 ? 0 : null), how: 'heat through the shell and leaks by degree days', missing: [...shell, ...need('hdd', 'heatCop')] },
    { id: 'cooling', label: 'Cooling', kwh: e.cool?.electricKwh ?? (f.cdd === 0 ? 0 : null), how: e.sunKwh === null ? 'shell and leaks by degree days, without sun and damp air' : 'shell, leaks and sun, without damp air', missing: [...shell, ...need('cdd', 'coolCop')] },
    { id: 'water', label: 'Hot water', kwh: water, how: gas ? 'gas is chosen: not electricity' : 'gallons a day warmed from the main to the heater', missing: gas ? [] : need('hotGallons', 'tankF', 'mainsF', 'waterEf') },
    { id: 'lights', label: 'Light', kwh: f.lightKwh ?? null, how: 'as entered', missing: need('lightKwh') },
    { id: 'appliances', label: 'Appliances and plugs', kwh: f.applianceKwh ?? null, how: 'as entered from the labels', missing: need('applianceKwh') },
    { id: 'fans', label: 'Fans and dehumidifier', kwh: f.fanKwh ?? null, how: 'as entered', missing: need('fanKwh') },
  ].map((l) => ({ ...l, missing: l.kwh === null ? [...new Set(l.missing)] : [] })) as EnergyLine[];
  const kwh = lines.reduce((t, l) => t + (l.kwh ?? 0), 0);
  const floorSf = designSnapshot(d).rooms.reduce((t, r) => t + r.usableMm2, 0) / 92903.04;
  const open = lines.filter((l) => l.kwh === null).map((l) => l.label);
  const fresh = freshAirNeed(d);
  return {
    lines, kwh, floorSf, open,
    dollars: f.priceKwh === undefined || !kwh ? null : kwh * f.priceKwh,
    eui: open.length || !floorSf || gas ? null : (kwh * 3.41214) / floorSf,
    freshAirKwh: fresh && f.hdd !== undefined ? (AIR_CFM * fresh.wholeCfm * 24 * f.hdd) / BTU_PER_KWH : null,
  };
}
/** a price to try, named as one in the directive of the owner for the reference home; it stands for no place */
export const EXAMPLE_PRICE_KWH = 0.14;
