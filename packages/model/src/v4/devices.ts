/**
 * Electrical devices (owner request 2026-12-22: "there still isnt electrical outlets, switches,
 * etc"): outlets, switches, lights, alarms and the panel, placed on the plan like furniture. A
 * device's `rot` turns its front as furniture does (0 faces plan north); its `heightMm` is the
 * height of its middle above the floor (ceiling devices: at the ceiling, no height). A device
 * belongs to a circuit by name (`circuit`); engine/src/electrical.ts lays devices out, names the
 * circuits and measures the cable. Planning only: an electrician designs and checks the work.
 */
export type DeviceGroup = 'outlet' | 'switch' | 'light' | 'alarm' | 'equipment' | 'hvac' | 'data' | 'power';
export interface DeviceDef {
  label: string;
  group: DeviceGroup;
  mount: 'wall' | 'ceiling';
  /** height of its middle above the floor (wall devices), mm */
  heightMm: number;
  /** size of the plate or body: across, up, and out from the wall, mm */
  size: readonly [number, number, number];
  /** usual breaker: amperes and poles (2: a 240 V circuit) */
  amps: number;
  poles: 1 | 2;
  /** letters beside its symbol on the drawings */
  tag?: string;
  color: string;
}
const IN = 25.4;
const d = (label: string, group: DeviceGroup, heightIn: number, size: [number, number, number], amps: number, poles: 1 | 2, tag = '', color = '#f8fafc'): DeviceDef => ({
  label,
  group,
  mount: heightIn < 0 ? 'ceiling' : 'wall',
  heightMm: heightIn < 0 ? 0 : Math.round(heightIn * IN),
  size,
  amps,
  poles,
  ...(tag ? { tag } : {}),
  color,
});
const PLATE: [number, number, number] = [70, 115, 12];
export const DEVICE_DEFS = {
  outlet: d('Outlet', 'outlet', 16, PLATE, 20, 1),
  outletGfci: d('GFCI outlet', 'outlet', 44, PLATE, 20, 1, 'GFCI'),
  outletOutdoor: d('Outdoor outlet (weatherproof GFCI)', 'outlet', 20, [90, 140, 60], 20, 1, 'WP', '#94a3b8'),
  outletFloor: d('Island or pop-up outlet', 'outlet', 30, PLATE, 20, 1, 'GFCI'),
  outletAppliance: d('Appliance outlet (own circuit)', 'outlet', 24, PLATE, 20, 1, 'A'),
  outletRange: d('Range outlet, 240 V', 'outlet', 8, [115, 115, 30], 50, 2, 'R', '#334155'),
  outletDryer: d('Dryer outlet, 240 V', 'outlet', 36, [115, 115, 30], 30, 2, 'D', '#334155'),
  connection240: d('Wired connection, 240 V (water heater, HVAC, sauna)', 'equipment', 48, [115, 180, 60], 30, 2, 'J', '#94a3b8'),
  switch: d('Switch', 'switch', 46, PLATE, 15, 1, 'S'),
  switch3: d('Three-way switch', 'switch', 46, PLATE, 15, 1, 'S3'),
  dimmer: d('Dimmer', 'switch', 46, PLATE, 15, 1, 'DIM'),
  light: d('Ceiling light', 'light', -1, [330, 90, 330], 15, 1),
  recessed: d('Recessed light', 'light', -1, [150, 15, 150], 15, 1, 'R'),
  pendant: d('Pendant light', 'light', -1, [260, 700, 260], 15, 1, 'P', '#fde68a'),
  ceilingFan: d('Ceiling fan with light', 'light', -1, [1200, 300, 1200], 15, 1, 'F', '#a8a29e'),
  wallLight: d('Wall or vanity light', 'light', 78, [450, 130, 110], 15, 1, 'W', '#fde68a'),
  lightOutdoor: d('Outdoor light', 'light', 76, [130, 260, 130], 15, 1, 'WP', '#fde68a'),
  exhaustFan: d('Bathroom exhaust fan', 'equipment', -1, [280, 20, 280], 15, 1, 'EF'),
  smokeAlarm: d('Smoke and CO alarm', 'alarm', -1, [140, 45, 140], 15, 1, 'SD'),
  network: d('Network or TV outlet', 'outlet', 16, PLATE, 0, 1, 'TV'),
  thermostat: d('Thermostat', 'equipment', 60, [110, 110, 25], 0, 1, 'T'),
  panel: d('Electrical panel', 'equipment', 60, [370, 760, 100], 0, 2, 'PANEL', '#64748b'),
  // heating, cooling and ventilation (hvac.ts): drawn sizes are typical; the unit chosen decides
  miniSplit: d('Ductless indoor unit (mini-split)', 'hvac', 84, [850, 300, 220], 0, 1, 'AH'),
  heatPump: d('Outdoor unit (heat pump)', 'hvac', 16, [900, 800, 340], 30, 2, 'HP', '#cbd5e1'),
  rangeHood: d('Range hood, vented outside', 'hvac', 66, [760, 160, 500], 15, 1, 'RH', '#cbd5e1'),
  supplyGrille: d('Supply grille', 'hvac', -1, [300, 15, 150], 0, 1, 'SA'),
  /** electric or gas: its circuit, gas and vent depend on the unit chosen, so none is given */
  tanklessHeater: d('Tankless water heater (wall-hung)', 'hvac', 56, [380, 620, 220], 0, 1, 'WH', '#e2e8f0'),
  returnGrille: d('Return grille', 'hvac', -1, [500, 15, 500], 0, 1, 'RA'),
  freshAir: d('Fresh air unit with heat recovery (ERV or HRV)', 'hvac', -1, [600, 280, 600], 15, 1, 'FA', '#cbd5e1'),
  // network and security (systems.ts): low voltage, fed by their own cables and not by the circuits of the panel
  networkRack: d('Network cabinet', 'data', 48, [600, 500, 300], 0, 1, 'NET', '#64748b'),
  accessPoint: d('Wi-Fi access point', 'data', -1, [200, 40, 200], 0, 1, 'AP'),
  camera: d('Security camera', 'data', 92, [90, 90, 140], 0, 1, 'CAM'),
  doorbell: d('Doorbell', 'data', 48, [60, 130, 30], 0, 1, 'DB'),
  accessReader: d('Door reader or keypad', 'data', 48, [80, 120, 30], 0, 1, 'KEY'),
  securityPanel: d('Alarm panel', 'data', 56, [200, 150, 30], 0, 1, 'SEC'),
  speaker: d('Ceiling speaker', 'data', -1, [230, 15, 230], 0, 1, 'SP'),
  // solar, battery and backup (systems.ts): circuit and wire follow from the product, so none is given
  inverter: d('Solar inverter', 'power', 54, [500, 700, 200], 0, 2, 'INV', '#cbd5e1'),
  battery: d('Home battery', 'power', 40, [700, 1100, 250], 0, 2, 'BAT', '#cbd5e1'),
  transferSwitch: d('Transfer switch', 'power', 56, [300, 500, 150], 0, 2, 'ATS', '#64748b'),
  criticalPanel: d('Panel for circuits that stay on', 'power', 60, [370, 600, 100], 0, 2, 'CRIT', '#64748b'),
  generator: d('Backup generator (outdoors)', 'power', 14, [1200, 700, 700], 0, 2, 'GEN', '#cbd5e1'),
  evCharger: d('Car charger', 'power', 48, [200, 350, 130], 0, 2, 'EV', '#cbd5e1'),
} as const satisfies Record<string, DeviceDef>;
export type DeviceType = keyof typeof DEVICE_DEFS;
export const DEVICE_TYPES = Object.keys(DEVICE_DEFS) as DeviceType[];
export const DEVICE_GROUPS: Readonly<Record<DeviceGroup, string>> = {
  outlet: 'Outlets',
  switch: 'Switches',
  light: 'Lights',
  alarm: 'Alarms',
  equipment: 'Panel and equipment',
  hvac: 'Heating, cooling and hot water',
  data: 'Network and security',
  power: 'Solar, battery and backup',
};
export const deviceDef = (t: DeviceType): DeviceDef => DEVICE_DEFS[t];
export const isLowVoltage = (t: DeviceType) => deviceDef(t).group === 'data';
export const isPowerDevice = (t: DeviceType) => deviceDef(t).group === 'power';
/** part of the electrical layout of a home: outlets, switches, lights, alarms and their equipment */
export const isHouseWiring = (t: DeviceType) => !['hvac', 'data', 'power'].includes(deviceDef(t).group);
