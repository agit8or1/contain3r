import type { Design } from '@contain3r/model/v4';
import { containerRect, containsPt } from '@contain3r/geometry';
import { homeCounts, type HomeCounts } from './counts.js';
import { designFacts } from './facts.js';
import { hasCourtyard } from './intent.js';
import { outdoorsOnly } from './plan.js';
import { steelImpact, type SteelImpact } from './steel.js';
import { planCost } from '../costs.js';

/** What one layout gives up for another (section 16): shown side by side, never as a score. */
export interface HomeTraits {
  counts: HomeCounts;
  /** the containers with a bathroom in them, by name */
  bathroomsIn: string[];
  /** rooms used as a bathroom that have no toilet, by name */
  noToilet: string[];
  /** narrowest hall, mm; null without one */
  hallMm: number | null;
  /** what it takes out of the containers' steel */
  steel: SteelImpact;
  floorMm2: number;
  /** the estimate of the build plans: published averages where there is no rate of the owner's */
  cost: { cents: number; lowCents: number; highCents: number; /** kinds of work without a price: the cost is that much too low */ unpriced: string[] };
  /** rooms reached only by going outdoors */
  outdoors: string[];
  /** open ground with containers all or nearly all round it */
  courtyard: boolean;
}
export function homeTraits(d: Design): HomeTraits {
  const f = designFacts(d);
  const c = planCost(d);
  const halls = f.rooms.flatMap((r) => r.halls.map((h) => h.widthMm));
  const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
  const bath = f.rooms.filter((r) => r.kind === 'bathroom').flatMap((r) => r.furniture.filter((e) => e.type.startsWith('toilet')));
  const { main, apart } = outdoorsOnly(f);
  return {
    counts: homeCounts(f),
    bathroomsIn: [...new Set(bath.flatMap((e) => boxes.filter((c) => c.levelId === e.levelId && containsPt(containerRect(c), { x: e.cx, y: e.cy })).map((c) => c.label || c.spec)))],
    noToilet: f.rooms.filter((r) => r.kind === 'bathroom' && !r.furniture.some((e) => e.type.startsWith('toilet'))).map((r) => r.name),
    hallMm: halls.length ? Math.min(...halls) : null,
    steel: steelImpact(d),
    floorMm2: f.rooms.reduce((n, r) => n + r.areaMm2, 0),
    cost: { cents: c.totalCents, lowCents: c.lowCents, highCents: c.highCents, unpriced: c.excluded.map((x) => x.label) },
    outdoors: main.length ? apart.flat().map((r) => r.name) : [],
    courtyard: hasCourtyard(d),
  };
}
