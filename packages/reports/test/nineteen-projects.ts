/**
 * The nineteen projects of the cost directive, section 82: a home each, with the lot, place, budget or people that make
 * it what it is. Figures of a site are made up for the test and marked as the owner's own.
 */
import { WIZARD_DEFAULTS, sampleDesign, wizardDesign, type Design, type SiteConditions, type WizardOptions } from '@contain3r/model/v4';
import { designSnapshot } from '@contain3r/engine';
import type { HomeSystems } from '../src/index.js';
import type { Template } from './templates.js';

const SYSTEMS: HomeSystems = { electrical: true, hvac: true, insulation: 'A', weatherproofing: true, roofing: true };
const AT = new Date(0);
const wizard = (o: Partial<WizardOptions>) => () => wizardDesign({ ...WIZARD_DEFAULTS, ...o }, AT);
const sample = (id: string) => () => structuredClone(sampleDesign(id, AT)!);
const own = (v: Record<string, string | number>): SiteConditions => Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value, source: 'own' }]));
const ft = (n: number) => n * 304.8;
const lot = (wide: number, deep: number, home: [number, number]): Design['property'] => ({
  corners: [{ e: 0, n: 0 }, { e: ft(wide), n: 0 }, { e: ft(wide), n: ft(deep) }, { e: 0, n: ft(deep) }],
  edges: ['front', 'side', 'rear', 'side'], source: 'own', home: { e: ft(home[0]), n: ft(home[1]) }, setbacks: { front: 20, rear: 10, side: 5 }, setbackSource: 'own', things: [],
});
const withSite = (make: () => Design, more: Partial<Design>) => () => ({ ...make(), ...more });

const p = (id: string, label: string, make: () => Design, systems: HomeSystems = SYSTEMS): Template => ({ id: `project:${id}`, label, make, systems });
export const PROJECTS: readonly Template[] = [
  p('studio-20', 'Single 20-foot container studio', wizard({ type: 'tiny', length: 20 })),
  p('studio-40', 'Single 40-foot container studio', sample('garden-studio')),
  p('one-bedroom-two', 'Two-container one-bedroom', wizard({ bedrooms: 1, bathrooms: 1, laundry: false, containers: 2 })),
  p('two-bedroom-two', 'Two-container two-bedroom', sample('two-bedroom')),
  p('family-four', 'Four-container family home', wizard({ bedrooms: 3, bathrooms: 2, containers: 4 })),
  p('family-six', 'Six-container family home', sample('family-four-bedroom')),
  p('courtyard-eight', 'Eight-container courtyard home', wizard({ layout: 'square', bedrooms: 4, bathrooms: 2, containers: 8 })),
  p('l-shaped', 'L-shaped home', wizard({ layout: 'l', bedrooms: 2, bathrooms: 1 })),
  p('u-shaped', 'U-shaped home', wizard({ layout: 'u', bedrooms: 3, bathrooms: 2 })),
  p('stacked', 'Stacked two-story home', wizard({ storeys: 2, bedrooms: 3, bathrooms: 2 })),
  p('hybrid', 'Hybrid framed home', sample('pinwheel-eight-c')),
  p('rural', 'Small rural property', withSite(wizard({ bedrooms: 2, bathrooms: 1 }), { conditions: own({ waterSupply: 'Well', sewer: 'Septic system', power: 'To be extended', gas: 'Tank', depotMi: 180 }) })),
  p('narrow', 'Narrow urban lot', withSite(wizard({ storeys: 2, bedrooms: 2, bathrooms: 2 }), { property: lot(25, 100, [12, 50]) })),
  p('sloped', 'Sloped lot', withSite(wizard({ bedrooms: 2, bathrooms: 1 }), { conditions: own({ slopePct: 18, gradeFt: 100, floorFt: 104, frostIn: 30 }) })),
  p('flood', 'Flood-sensitive property', withSite(wizard({ bedrooms: 2, bathrooms: 1 }), { conditions: own({ floodZone: 'AE', floodFt: 12, freeboardFt: 1, gradeFt: 8, floorFt: 10 }) })),
  p('low-budget', 'Low-budget owner-builder', withSite(wizard({ bedrooms: 1, bathrooms: 1, laundry: false, containers: 2 }), { budget: { totalCents: 6_000_000 } })),
  p('florida', 'High-efficiency Florida home', withSite(wizard({ bedrooms: 3, bathrooms: 2 }), { conditions: own({ location: 'Tampa, FL', windMph: 140, exposure: 'C' }) }), { ...SYSTEMS, climate: 'hot-humid' }),
  p('accessible', 'Accessible retirement home', wizard({ layout: 'l', bedrooms: 2, bathrooms: 2, access: 'wheelchair' })),
  p('garage', 'Home with garage and workshop', () => {
    const d = wizard({ type: 'workshop', bedrooms: 2, bathrooms: 1, openRoom: 2 })();
    const room = designSnapshot(d).rooms.filter((r) => !r.furniture.length).sort((a, b) => b.room.areaMm2 - a.room.areaMm2)[0];
    return room ? { ...d, spaces: { ...d.spaces, [room.key]: { ...d.spaces?.[room.key], use: 'storage', sort: 'garage' } } } : d;
  }),
];
