/** What a home can have besides what it needs (cost directive, sections 41 to 43 and 52). Prices are in the reports package. */
export const UPGRADES = {
  hoseBib: { group: 'Water', label: 'Outdoor faucet', unit: 'each', needs: 'A cold pipe through the steel, with a shut-off and a way to empty it where it freezes.' },
  waterFilter: { group: 'Water', label: 'Water filter for the whole home', unit: 'each', needs: 'A place beside the main shut-off, a way around it, and room to change the filter.' },
  recirculation: { group: 'Water', label: 'Pump that brings hot water sooner', unit: 'each', needs: 'An outlet at the heater and a return pipe, or a valve under the farthest basin.' },
  leakStop: { group: 'Water', label: 'Automatic shut-off on a leak', unit: 'each', needs: 'A place on the main pipe, power, and the network for warnings.' },
  rainTank: { group: 'Water', label: 'Rainwater tank', unit: 'each', needs: 'Firm ground, a gutter that reaches it and an overflow.' },
  carCharger: { group: 'Power', label: 'Car charger', unit: 'each', needs: 'A circuit of its own; whether the service is large enough, the load calculation says.' },
  generator: { group: 'Power', label: 'Standby generator', unit: 'each', needs: 'A pad outdoors away from windows and doors, fuel, and a transfer switch.' },
  solar: { group: 'Power', label: 'Solar panels', unit: 'watts', needs: 'An engineer for what fixes them to a container roof, and consent of the utility.' },
  battery: { group: 'Power', label: 'Home battery', unit: 'kWh', needs: 'A wall and clearances by its manual; some places do not allow it inside.' },
  dataOutlet: { group: 'Network and security', label: 'Network cable with its outlet', unit: 'each', needs: 'Its way through steel protected, apart from power cables.' },
  networkCabinet: { group: 'Network and security', label: 'Network cabinet', unit: 'each', needs: 'An outlet, air to cool it and room to open it: not in a closed wardrobe.' },
  accessPoint: { group: 'Network and security', label: 'Wi-Fi access point', unit: 'each', needs: 'A network cable with power in it. Steel walls stop most of the signal: often one for each row of rooms.' },
  camera: { group: 'Network and security', label: 'Security camera, wired', unit: 'each', needs: 'A network cable with power in it, and protection against lightning.' },
  doorbell: { group: 'Network and security', label: 'Video doorbell', unit: 'each', needs: 'Its wire or a network cable at the entrance.' },
  alarmPanel: { group: 'Network and security', label: 'Alarm panel with sensors', unit: 'each', needs: 'Power with a battery, and wires to doors and windows, or radio that gets through the steel.' },
  doorReader: { group: 'Network and security', label: 'Door reader or keypad', unit: 'each', needs: 'A lock that always opens from inside without power.' },
  dehumidifier: { group: 'Comfort and control', label: 'Dehumidifier for the whole home', unit: 'each', needs: 'A drain, an outlet, and ducts or an open plan. Cooling alone does not keep a humid home dry on mild days.' },
  speaker: { group: 'Comfort and control', label: 'Ceiling speaker', unit: 'each', needs: 'Speaker wire to the amplifier before the ceiling is closed.' },
  theater: { group: 'Comfort and control', label: 'Wiring for a theater or a television wall', unit: 'each', needs: 'An empty tube between screen and equipment, and outlets at both.' },
  smartLights: { group: 'Comfort and control', label: 'Smart light switch', unit: 'each', needs: 'A neutral wire in the switch box; a wired one where radio does not reach.' },
  airMonitor: { group: 'Comfort and control', label: 'Sensor for humidity and air', unit: 'each', needs: 'A place away from supply air; of use behind steel, where moisture gathers.' },
  energyMonitor: { group: 'Comfort and control', label: 'Meter for each circuit', unit: 'each', needs: 'Room in the electrical panel, and the network.' },
  ups: { group: 'Comfort and control', label: 'Battery for the network cabinet', unit: 'each', needs: 'Room and air in the cabinet.' },
} as const satisfies Record<string, { group: string; label: string; unit: string; needs: string }>;
export type UpgradeId = keyof typeof UPGRADES;
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];
/** `count` wins over what is drawn, 0: not wanted; `cents`: a price of the owner for one */
export interface UpgradeChoice { count?: number; cents?: number }
