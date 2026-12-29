/**
 * Electric or gas, for the appliances that come as both (owner's directive of 2026-12-27, section 9). One choice in
 * the design, read by the plans, the schedules, the checks and the costs, so they cannot disagree. What is not here
 * is undecided: the program never fills it in.
 */
export const ENERGY_USES = { water: 'Water heater', range: 'Range', dryer: 'Dryer' } as const;
export type EnergyUse = keyof typeof ENERGY_USES;
export const ENERGIES = { electric: 'Electric', gas: 'Gas' } as const;
export type Energy = keyof typeof ENERGIES;
export type EnergyChoices = Partial<Record<EnergyUse, Energy>>;

/** the choice an appliance follows, by its type in the library; null for one that comes in one kind only */
export const energyUse = (type: string): EnergyUse | null => (type === 'waterHeater' || type === 'tanklessHeater' ? 'water' : type === 'stove' ? 'range' : type === 'dryer' ? 'dryer' : null);
export const isEnergy = (v: unknown): v is Energy => typeof v === 'string' && Object.hasOwn(ENERGIES, v);
export const isEnergyUse = (v: string): v is EnergyUse => Object.hasOwn(ENERGY_USES, v);

/**
 * What a person enters to have heating compared (directive R1 2026-12-27, phase 31). None of it is looked up or
 * filled in: the program names what is missing.
 */
export const ENERGY_FIGURES = {
  hdd: { label: 'Heating degree days a year (base 65 °F)', unit: '°F·days', min: 0, max: 20000, step: 1, from: 'The weather service’s normals for the nearest station' },
  cdd: { label: 'Cooling degree days a year (base 65 °F)', unit: '°F·days', min: 0, max: 10000, step: 1, from: 'The weather service’s normals for the nearest station' },
  windowU: { label: 'U-factor of windows and outside doors', unit: 'Btu/h·ft²·°F', min: 0.05, max: 1.5, step: 0.01, from: 'The label on the window or its data sheet' },
  airChanges: { label: 'Air changes an hour through leaks', unit: 'per hour', min: 0.02, max: 5, step: 0.01, from: 'A blower door test, or what your energy rater plans with' },
  worksPct: { label: 'Share of the rated insulation that works', unit: '%', min: 10, max: 100, step: 1, from: 'A thermal analysis: steel ribs and rails carry heat past the insulation. Not entered, 100 % is taken, which is too good' },
  windowShgc: { label: 'Share of the sun’s heat the glass lets in (SHGC)', unit: '0 to 1', min: 0.05, max: 0.9, step: 0.01, from: 'The label on the window, beside its U-factor. Optional: with the next figure, the sun is counted in cooling' },
  sunKbtu: { label: 'Sun on upright glass over the cooling season', unit: 'kBtu/ft²', min: 5, max: 500, step: 1, from: 'Solar radiation data for the nearest station, averaged over the sides your windows face. Optional' },
  heatCop: { label: 'Heat for each unit of electricity', unit: 'times', min: 0.5, max: 6, step: 0.1, from: 'The seasonal COP on the data sheet of the heat pump, or its HSPF2 ÷ 3.412; 1 for electric heaters' },
  coolCop: { label: 'Cooling for each unit of electricity', unit: 'times', min: 0.5, max: 12, step: 0.1, from: 'The seasonal COP, or SEER2 ÷ 3.412' },
  coldF: { label: 'Winter design temperature outside', unit: '°F', min: -60, max: 65, step: 1, from: 'The building department, or the 99 % heating temperature of the nearest station (ASHRAE, ACCA Manual J)' },
  hotF: { label: 'Summer design temperature outside', unit: '°F', min: 75, max: 130, step: 1, from: 'The 1 % cooling temperature of the nearest station (ASHRAE, ACCA Manual J)' },
  priceKwh: { label: 'Price of electricity', unit: '$ per kWh', min: 0.01, max: 2, step: 0.001, from: 'Your utility’s bill or rate sheet' },
} as const;
export type EnergyFigure = keyof typeof ENERGY_FIGURES;
export type EnergyFigures = Partial<Record<EnergyFigure, number>>;
export const ENERGY_FIGURE_IDS = Object.keys(ENERGY_FIGURES) as EnergyFigure[];
export const energyFigureOk = (id: string, v: unknown): v is number =>
  Object.hasOwn(ENERGY_FIGURES, id) && typeof v === 'number' && Number.isFinite(v) && v >= ENERGY_FIGURES[id as EnergyFigure].min && v <= ENERGY_FIGURES[id as EnergyFigure].max;
