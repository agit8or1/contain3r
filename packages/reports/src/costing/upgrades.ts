/**
 * Optional upgrades (cost directive, sections 41 to 43 and 52): priced apart from the home and never in its total. What is
 * drawn or entered is counted from the design; the rest by the number the owner wants. Without a published price or one
 * of the owner there is none: it is named, not counted as nothing. Sources: docs/PRICE-RESEARCH-2027-01-01.md.
 */
import { UPGRADES, UPGRADE_IDS, type Design, type DeviceType, type MarketSource, type UpgradeId } from '@contain3r/model/v4';
import { networkSurvey } from '@contain3r/engine';

interface Price { low: number; mid: number; high: number; includes: string; sources: MarketSource[]; weak?: string }
const s = (title: string, url: string, date: string): MarketSource => ({ title, url: `https://${url}`, date });
/** dollars for one unit, installed, before incentives */
export const UPGRADE_PRICES: Readonly<Partial<Record<UpgradeId, Price>>> = {
  hoseBib: { low: 150, mid: 280, high: 500, includes: 'Faucet with its shut-off, fitted outdoors.', sources: [s('LawnStarter', 'www.lawnstarter.com/blog/cost/outdoor-spigot-price', '2026-12-28'), s('Fixr', 'www.fixr.com/costs/outdoor-spigot-install', '2025-01-31')] },
  waterFilter: { low: 850, mid: 2270, high: 5400, includes: 'Filter for the whole home and its fitting. What the water needs is known from a test.', sources: [s('Modernize', 'modernize.com/water-treatment/water-filtration-system-cost', '2026-11-03')], weak: 'One source only.' },
  rainTank: { low: 1000, mid: 2500, high: 5000, includes: 'Plastic tank above ground of 5,000 gallons with its pipes. Not for drinking; ask whether it is allowed.', sources: [s('Fixr', 'www.fixr.com/costs/rainwater-collection-system', '2025-01-31')], weak: 'One source only.' },
  carCharger: { low: 749, mid: 1700, high: 2500, includes: 'Charger, its circuit, work and permit. A larger panel or service is not in it.', sources: [s('Qmerit', 'qmerit.com/blog/understanding-your-ev-home-charging-station-costs-for-installation/', '2026-10')], weak: 'One source; another has $800 to $3,000 without the charger.' },
  generator: { low: 4000, mid: 9200, high: 15050, includes: 'Standby generator, installed. Not every source says that the transfer switch is in it, and the fuel pipe may not be.', sources: [s('Inch Calculator', 'www.inchcalculator.com/backup-generator-cost-guide/', '2023-08-07'), s('homeyou', 'www.homeyou.com/generator-installation-cost', '2026-09-24')], weak: 'The sources are far apart.' },
  solar: { low: 2.12, mid: 2.8, high: 3.73, includes: 'Panels, inverter, work and permit on an ordinary roof, before incentives. Fixing to a container roof may cost more.', sources: [s('EnergySage', 'www.energysage.com/local-data/solar-panel-cost/', '2026-06-30'), s('SolarReviews', 'www.solarreviews.com/blog/solar-panel-cost', '2026-12')] },
  battery: { low: 950, mid: 1330, high: 2050, includes: 'Battery installed together with new panels, before incentives. Alone, or added later, it costs more.', sources: [s('EnergySage', 'www.energysage.com/local-data/energy-storage-cost/', '2026-07-13'), s('Solar.com', 'solar.com/learn/solar-battery-price/', '2027-01-01')] },
  dataOutlet: { low: 100, mid: 170, high: 250, includes: 'Cat6 cable, outlet and work while the walls are open.', sources: [s('LatestCost', 'latestcost.com/how-much-does-it-cost-run-cat6-cable-house/', '2026-10-09'), s('Fixr', 'www.fixr.com/costs/upgrading-to-cat6-cabling', '2025-01-31')] },
  camera: { low: 150, mid: 325, high: 500, includes: 'One of four wired cameras with their cables and work: a quarter of a price for four.', sources: [s('Fixr', 'www.fixr.com/costs/install-video-surveillance-cameras', '2025-01-31')], weak: 'One source only.' },
  dehumidifier: { low: 1000, mid: 2325, high: 3285, includes: 'Unit and fitting to ducts that are there, or beside the air handler.', sources: [s('Carrier', 'www.carrier.com/us/en/residential/hvac-resources/dehumidifiers/cost-whole-house-dehumidifier/', '2026-10-27'), s('ThePricer', 'www.thepricer.org/whole-house-dehumidifier-cost/', '2026-07-30'), s('Homewyse', 'www.homewyse.com/services/cost_to_install_whole_house_dehumidifier.html', '2026-05')] },
  doorbell: { low: 210, mid: 370, high: 530, includes: 'Wired video doorbell, its wire and work.', sources: [s('eufy', 'www.eufy.com/blogs/video-doorbell/how-much-does-it-cost-to-install-a-doorbell', '2026-12-01')], weak: 'One source only, from a maker of doorbells.' },
};

const DRAWN: Readonly<Partial<Record<UpgradeId, DeviceType>>> = {
  carCharger: 'evCharger', generator: 'generator', camera: 'camera', doorbell: 'doorbell', accessPoint: 'accessPoint',
  networkCabinet: 'networkRack', speaker: 'speaker', alarmPanel: 'securityPanel', doorReader: 'accessReader',
};
/** how many of each the design has: devices drawn, and the figures entered for panels and battery */
function drawn(d: Design): Partial<Record<UpgradeId, number>> {
  const out: Partial<Record<UpgradeId, number>> = {};
  const count = (t: DeviceType) => Object.values(d.entities).filter((e) => e.kind === 'device' && e.type === t).length;
  for (const id of UPGRADE_IDS) { const t = DRAWN[id]; const n = t ? count(t) : 0; if (n) out[id] = n; }
  const p = d.power;
  if (p?.panels && p.panelWatts) out.solar = p.panels * p.panelWatts;
  if (p?.batteryWh) out.battery = p.batteryWh / 1000;
  // the prices of a camera and a doorbell have their cable in them
  const cables = networkSurvey(d)?.runs.filter((r) => r.device.type !== 'camera' && r.device.type !== 'doorbell').length ?? 0;
  if (cables) out.dataOutlet = cables;
  return out;
}

export interface UpgradeLine {
  id: UpgradeId;
  label: string;
  unit: string;
  needs: string;
  /** wanted: as entered, or else as drawn; 0: not wanted */
  quantity: number;
  drawn: number;
  /** cents for one; null without a price */
  eachCents: number | null;
  own: boolean;
  cents: number | null;
  lowCents: number | null;
  highCents: number | null;
  price: Price | null;
}
export interface UpgradePlan {
  lines: UpgradeLine[];
  /** sum of the wanted ones that have a price */
  cents: number;
  lowCents: number;
  highCents: number;
  /** wanted, without a price */
  open: string[];
}
/** `regionPct`: the local cost index the estimate uses; it does not touch prices of the owner. */
export function upgradePlan(d: Design, regionPct = 100): UpgradePlan {
  const has = drawn(d);
  const lines = UPGRADE_IDS.map((id): UpgradeLine => {
    const u = UPGRADES[id];
    const said = d.costing?.upgrades?.[id];
    const price = UPGRADE_PRICES[id] ?? null;
    const quantity = said?.count ?? has[id] ?? 0;
    const at = (dollars: number) => dollars * 100 * (regionPct / 100);
    const own = said?.cents !== undefined;
    const each = own ? said!.cents! : price ? at(price.mid) : null;
    const sum = (x: number | null) => (x === null ? null : Math.round(x * quantity));
    return {
      id, label: u.label, unit: u.unit, needs: u.needs, quantity, drawn: has[id] ?? 0, eachCents: each, own, price,
      cents: sum(each), lowCents: sum(own ? each : price && at(price.low)), highCents: sum(own ? each : price && at(price.high)),
    };
  });
  const on = lines.filter((l) => l.quantity > 0);
  const add = (k: 'cents' | 'lowCents' | 'highCents') => on.reduce((t, l) => t + (l[k] ?? 0), 0);
  return { lines, cents: add('cents'), lowCents: add('lowCents'), highCents: add('highCents'), open: on.filter((l) => l.cents === null).map((l) => l.label) };
}
