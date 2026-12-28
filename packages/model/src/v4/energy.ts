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
