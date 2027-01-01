/**
 * Published prices of containers by condition, before transport, to start from in the comparison of kinds (cost
 * directive, section 7). They are offered, never filled in by themselves. Reading and arithmetic:
 * docs/PRICE-RESEARCH-2027-01-01.md. A condition or a size that is not here has no price that could be read.
 */
import type { SpecId, SupplyKind } from '@contain3r/model/v4';

export interface ContainerPrice { low: number; mid: number; high: number; from: string; urls: readonly string[] }
const SC = 'https://sc-express-omega.vercel.app/blog/pricing-guide';
const EVEON = 'https://www.eveoncontainers.com/en-US/news/market-insights/how-much-does-a-shipping-container-cost';
const XCHANGE = 'https://www.container-xchange.com/blog/shipping-container-price/';
const all = { from: 'SC Express, February 2026; Eveon, December 2026; Container xChange, 2025', urls: [SC, EVEON, XCHANGE] };
const hc = { from: 'SC Express, February 2026; Container xChange, 2025', urls: [SC, XCHANGE] };
const one = { from: 'SC Express, February 2026, the only source', urls: [SC] };
const two = { from: 'SC Express, February 2026; average of used ones from Eveon, December 2026', urls: [SC, EVEON] };
const p = (low: number, mid: number, high: number, s: { from: string; urls: readonly string[] }): ContainerPrice => ({ low, mid, high, ...s });
/** dollars for one container, without transport; two of the sources do not say so outright */
export const CONTAINER_PRICES: Readonly<Partial<Record<SupplyKind, Partial<Record<SpecId, ContainerPrice>>>>> = {
  'one-trip': { '20std': p(2400, 3683, 6000, all), '40std': p(3000, 4950, 8000, all), '40hc': p(3200, 4750, 7000, hc) },
  'cargo-worthy': { '20std': p(1500, 1950, 2400, one), '40std': p(1800, 2300, 2800, one), '40hc': p(2000, 2600, 3200, one), '45hc': p(2500, 3150, 3800, one) },
  'weather-tight': { '20std': p(1100, 1618, 1800, two), '40std': p(1300, 1969, 2200, two), '40hc': p(1400, 2094, 2400, two), '45hc': p(2000, 2500, 3000, one) },
};
export const CONTAINER_PRICES_READ = '2027-01-01';
