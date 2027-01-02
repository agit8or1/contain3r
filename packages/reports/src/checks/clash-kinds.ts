/**
 * What kind of conflict each test between trades finds, and what is tested at all (brief of 2026-12-31, section 18).
 * A count of conflicts says nothing without it: a route that is only sketched is no clash of built parts, and a pair
 * of systems nobody can test is not a clear way.
 */
import type { Conflict } from './conflicts.js';

export const CLASH_NATURES = {
  physical: 'Physical intersection',
  clearance: 'Clearance conflict',
  installation: 'Installation conflict',
  maintenance: 'Maintenance conflict',
  missing: 'Missing information',
  route: 'Unverified route',
  penetration: 'Required penetration',
} as const;
export type ClashNature = keyof typeof CLASH_NATURES;
/** kinds of `conflicts()`: both parts have a place in the design for the first ones, the later ones rest on a sketched run */
export const CLASH_KINDS: Readonly<Record<string, ClashNature>> = {
  'Pocket door and steel wall': 'physical',
  'Pocket door and wall end': 'physical',
  'Pocket door and opening': 'physical',
  'Pocket door and device': 'physical',
  'Items through each other': 'physical',
  'Furniture and door': 'physical',
  'Device and opening': 'physical',
  'Device and corner post': 'physical',
  'Device and furniture': 'physical',
  'Two devices in one place': 'physical',
  'Fan blades and a part beside them': 'clearance',
  'Furniture and doorway': 'clearance',
  'Cabinet or furniture and window': 'clearance',
  'Drain and ceiling height': 'clearance',
  'Duct and ceiling height': 'clearance',
  'Beam and ceiling height': 'clearance',
  'Pocket door and plumbing': 'installation',
  'Pocket door and crossing wall': 'installation',
  'Equipment on one circuit': 'installation',
  'Panel and furniture': 'maintenance',
  'Ceiling fixture and beam line': 'missing',
  'Duct and beam line': 'route',
  'Pipes and beam line': 'route',
  'Drain and duct': 'route',
  'Drain and foundation': 'route',
  'Duct and stair opening': 'route',
  'Pipes and stair opening': 'route',
  'Air conditioning and corner post': 'route',
  'Wiring and corner post': 'route',
  'Drain vent and room above': 'route',
  'Drain vent and deck above': 'route',
  'Wiring and steel walls': 'penetration',
  'Drain and floor rails': 'penetration',
};
/** A kind without an entry is not called a clash: it is a route to be confirmed. */
export const natureOf = (c: Pick<Conflict, 'kind'>): ClashNature => CLASH_KINDS[c.kind] ?? 'route';
export const byNature = (cs: readonly Conflict[]): { nature: ClashNature; label: string; count: number }[] =>
  (Object.keys(CLASH_NATURES) as ClashNature[]).flatMap((nature) => {
    const count = cs.filter((c) => natureOf(c) === nature).length;
    return count ? [{ nature, label: CLASH_NATURES[nature], count }] : [];
  });

export const CLASH_TESTED = { yes: 'Tested', part: 'Tested in part', no: 'Not tested' } as const;
export interface ClashTest {
  what: string;
  tested: keyof typeof CLASH_TESTED;
  /** what is compared, or why it cannot be */
  how: string;
}
/** Every system the brief names, and how far it is compared with the others. The last ones need data the design does not hold. */
export const CLASH_TESTS: readonly ClashTest[] = [
  { what: 'Furniture, cabinets, appliances and fixtures', tested: 'yes', how: 'With each other, with open doors, with windows and with doorways.' },
  { what: 'Pocket doors', tested: 'yes', how: 'With the end of their wall, other openings, boxes, plumbing fixtures and walls that meet the pocket. The width of the pocket is the leaf; the frame of the product is not known.' },
  { what: 'Corner posts and removed walls', tested: 'part', how: 'Posts with cables, exhaust ducts and condensate drains; removed walls with ducts, pipes and ceiling fixtures, as sketched. The size of the beam is the engineer’s.' },
  { what: 'Drains', tested: 'part', how: 'With supports, floor rails, beams, ducts, stairs and the height of rooms, at the usual slope. Fittings and the real route are the plumber’s.' },
  { what: 'Ducts and air conditioning lines', tested: 'part', how: 'Ducts with beams, stairs and drains, and with the height of rooms where a duct size is entered. Refrigerant lines are not compared.' },
  { what: 'Electrical wiring', tested: 'part', how: 'With steel walls and corner posts, along the sketched cable. Studs, pipes and other cables in the same wall are not compared.' },
  { what: 'Equipment and devices on walls and ceilings', tested: 'yes', how: 'In all three directions, at their usual size: with doors and windows, corner posts, furniture and each other. The product chosen may be larger.' },
  { what: 'Electrical boxes', tested: 'part', how: 'With pocket doors, and with the depth of the wall where a build-up is chosen. Boxes back to back are listed under sound.' },
  { what: 'Water supply and vents', tested: 'part', how: 'Water pipes with beams and stairs; vents only by whether a wall stands above the fixtures. No height is known for either.' },
  { what: 'Insulation', tested: 'part', how: 'With boxes and drains, by depth, where a build-up is chosen.' },
  { what: 'Studs, plates and blocking', tested: 'no', how: 'The position of each stud is not compared with pipes, boxes and cables.' },
  { what: 'Floor framing of the containers', tested: 'no', how: 'The cross members are not in the design: their spacing follows from the container that is bought.' },
  { what: 'Roof penetrations', tested: 'no', how: 'Vents, exhausts and flues have no place on the roof yet.' },
];
