/**
 * Registry of specification keys: each key has a fixed value type and, for numbers, a unit
 * dimension. Filters and requirement checks only use registered keys; anything else is kept
 * as free text from its source and never used to decide fit or eligibility.
 */
import type { Dimension } from './units.js';

export interface SpecKeyDef {
  type: 'number' | 'string' | 'boolean';
  dimension?: Dimension; // numbers with a physical unit
  label: string;
}

export const SPEC_KEYS = {
  width: { type: 'number', dimension: 'length', label: 'Width (unit size)' },
  height: { type: 'number', dimension: 'length', label: 'Height (unit size)' },
  depth: { type: 'number', dimension: 'length', label: 'Depth' },
  thickness: { type: 'number', dimension: 'length', label: 'Thickness' },
  length: { type: 'number', dimension: 'length', label: 'Length' },
  'rough-opening-width': { type: 'number', dimension: 'length', label: 'Rough opening width' },
  'rough-opening-height': { type: 'number', dimension: 'length', label: 'Rough opening height' },
  diameter: { type: 'number', dimension: 'length', label: 'Diameter' },
  'storage-volume': { type: 'number', dimension: 'volume', label: 'Storage volume' },
  'first-hour-rating': { type: 'number', dimension: 'volume', label: 'First-hour rating (per hour)' },
  'uniform-energy-factor': { type: 'number', label: 'Uniform energy factor (UEF)' },
  eer2: { type: 'number', label: 'EER2' },
  'heating-capacity-17f-btuh': { type: 'number', label: 'Heating capacity at 17 °F (Btu/h)' },
  'outdoor-model': { type: 'string', label: 'Outdoor unit model' },
  'indoor-model': { type: 'string', label: 'Indoor unit model' },
  'refrigerant': { type: 'string', label: 'Refrigerant' },
  'fuel': { type: 'string', label: 'Fuel' },
  weight: { type: 'number', dimension: 'mass', label: 'Weight' },
  material: { type: 'string', label: 'Material' },
  'frame-material': { type: 'string', label: 'Frame material' },
  color: { type: 'string', label: 'Colour' },
  finish: { type: 'string', label: 'Finish' },
  operation: { type: 'string', label: 'Operation (e.g. sliding, casement)' },
  handing: { type: 'string', label: 'Handing' },
  glazing: { type: 'string', label: 'Glazing' },
  'u-factor': { type: 'number', label: 'U-factor (Btu/h·ft²·°F)' },
  shgc: { type: 'number', label: 'Solar heat gain coefficient' },
  'design-pressure-pos': { type: 'number', label: 'Design pressure, positive (psf)' },
  'design-pressure-neg': { type: 'number', label: 'Design pressure, negative (psf)' },
  'fire-rating-minutes': { type: 'number', label: 'Fire rating (minutes)' },
  'r-value': { type: 'number', label: 'R-value (h·ft²·°F/Btu)' },
  'egress-clear-area': { type: 'number', dimension: 'area', label: 'Net clear opening area' },
  'cooling-capacity-btuh': { type: 'number', label: 'Cooling capacity (Btu/h)' },
  'heating-capacity-btuh': { type: 'number', label: 'Heating capacity (Btu/h)' },
  seer2: { type: 'number', label: 'SEER2' },
  hspf2: { type: 'number', label: 'HSPF2' },
  voltage: { type: 'number', label: 'Voltage (V)' },
  amperage: { type: 'number', label: 'Current (A)' },
  'flow-gpm': { type: 'number', label: 'Flow (gal/min)' },
  'flush-gpf': { type: 'number', label: 'Flush volume (gal/flush)' },
  gauge: { type: 'string', label: 'Gauge' },
  grade: { type: 'string', label: 'Grade' },
  'warranty-years': { type: 'number', label: 'Warranty (years)' },
  // ventilation, dehumidification and fans (ENERGY STAR datasets)
  'airflow-cfm': { type: 'number', label: 'Airflow (cfm)' },
  'fan-efficacy-cfm-w': { type: 'number', label: 'Efficacy (cfm/W)' },
  'sound-sones': { type: 'number', label: 'Sound level (sones)' },
  'duct-diameter': { type: 'number', dimension: 'length', label: 'Duct diameter' },
  'water-removal-pints-day': { type: 'number', label: 'Water removal (pints/day)' },
  'integrated-energy-factor': { type: 'number', label: 'Integrated energy factor (L/kWh)' },
  'annual-energy-kwh': { type: 'number', label: 'Annual energy use (kWh/yr)' },
  'unit-type': { type: 'string', label: 'Type' },
  'rated-location': { type: 'string', label: 'Rated location (indoor/outdoor)' },
  // storm windows
  emissivity: { type: 'number', label: 'Emissivity' },
  'solar-transmittance': { type: 'number', label: 'Solar transmittance' },
  'air-leakage-rating': { type: 'number', label: 'AERC air leakage rating (cfm/ft²)' },
  'climate-rating': { type: 'string', label: 'ENERGY STAR climate rating' },
  // room air conditioners, lighting, thermostats, appliances (ENERGY STAR, 2026-12-14)
  ceer: { type: 'number', label: 'Combined energy efficiency ratio (CEER)' },
  'light-output-lumens': { type: 'number', label: 'Light output (lumens)' },
  'input-power-w': { type: 'number', label: 'Input power (W)' },
  'luminous-efficacy-lm-w': { type: 'number', label: 'Efficacy (lm/W)' },
  'color-temperature': { type: 'string', label: 'Colour temperature (as published)' },
  cri: { type: 'number', label: 'Colour rendering index (CRI)' },
  'communication-method': { type: 'string', label: 'Communication method' },
  'standby-power-w': { type: 'number', label: 'Network standby power (W)' },
  capacity: { type: 'number', dimension: 'volume', label: 'Capacity (volume)' },
  'place-settings': { type: 'number', label: 'Place settings' },
  'water-use-gal-cycle': { type: 'number', label: 'Water use (gal/cycle)' },
  'annual-water-gal': { type: 'number', label: 'Annual water use (gal/yr)' },
  imef: { type: 'number', label: 'Integrated modified energy factor (IMEF)' },
  iwf: { type: 'number', label: 'Integrated water factor (IWF)' },
  cef: { type: 'number', label: 'Combined energy factor (CEF)' },
} as const satisfies Record<string, SpecKeyDef>;

export type SpecKey = keyof typeof SPEC_KEYS;
export const isSpecKey = (k: string): k is SpecKey => Object.hasOwn(SPEC_KEYS, k);
