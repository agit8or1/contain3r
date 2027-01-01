/**
 * What each rule of the checks is about (directive 2026-12-27, section 28): when it applies, what it needs to
 * know, what kind of statement it makes, and which problem it only follows from. docs/CHECK-RULES.md is
 * written from this (rule-facts.test.ts keeps it current).
 */
import type { Finding, FindingCategory } from './findings.js';

export const STATEMENTS = {
  confirmed: 'Confirmed problem',
  possible: 'Possible problem',
  missing: 'Missing information',
  professional: 'For a professional to review',
  preference: 'Your own wish or choice',
  advice: 'Recommendation',
} as const;
export type Statement = keyof typeof STATEMENTS;

export function statementOf(x: Pick<Finding, 'severity' | 'rule'>): Statement {
  if (x.rule === 'intent' || x.rule.startsWith('intent.') || x.rule.startsWith('relations.') || x.rule === 'access.outdoors-meant') return 'preference';
  return ({ critical: 'confirmed', warning: 'possible', missing: 'missing', professional: 'professional', info: 'advice' } as const)[x.severity];
}

export interface RuleFacts {
  applies: string;
  needs: string;
}
const OF_CATEGORY: Readonly<Record<FindingCategory, RuleFacts>> = {
  layout: { applies: 'Containers, removed walls and interior walls.', needs: 'Their places and sizes in the drawing.' },
  openings: { applies: 'Doors, windows and cut-outs in container and interior walls.', needs: 'The opening, its wall and what stands on both sides.' },
  access: { applies: 'Homes with rooms; a room counts once it has furniture or a use.', needs: 'Rooms, doors, stairs and the ways between them.' },
  furniture: { applies: 'Furniture inside a room.', needs: 'The places and sizes of the items, walls and openings.' },
  fixtures: { applies: 'Toilets.', needs: 'The finished faces of the walls beside the toilet.' },
  rooms: { applies: 'Rooms by what they are used for, from their furniture or your entry.', needs: 'The furniture and the use of each room.' },
  electrical: { applies: 'Rooms with outlets, lights or appliances, or that need them.', needs: 'The electrical layout, the appliances, and electric or gas.' },
  plumbing: { applies: 'Homes with a fixture that needs water or a drain.', needs: 'The fixtures, and the routes worked out from them.' },
  hvac: { applies: 'Rooms people live or bathe in.', needs: 'Indoor and outdoor units, fans and hoods in the drawing.' },
  service: { applies: 'Water heaters, air handlers and outdoor units.', needs: 'Their places and what stands in front of them.' },
  envelope: { applies: 'Every design with a container.', needs: 'The insulation, roof and weatherproofing chosen under Quantities.' },
  light: { applies: 'Rooms people live or sleep in.', needs: 'Windows and glass doors, the direction the home faces, and the location.' },
  living: { applies: 'Furnished rooms. Advice only; each piece can be put aside.', needs: 'The furniture and the ways through the home.' },
  trades: { applies: 'Places where two trades use the same space.', needs: 'The routes of pipes and ducts, supports, and the panel.' },
  structure: { applies: 'Every container with steel cut away, or that carries another.', needs: 'The cuts in the drawing, and the engineer’s design where it was entered.' },
  foundation: { applies: 'Every design with a container.', needs: 'The foundation and the conditions at the site, as entered.' },
};
/** where a rule is narrower than its kind */
const OF_RULE: Readonly<Record<string, Partial<RuleFacts>>> = {
  'rooms.toilet-without-a-basin': { applies: 'Rooms with a toilet. A kitchen, laundry, utility or bar sink is no basin.' },
  'sound.defeated': { applies: 'Bedrooms beside a louder room, where something was chosen against noise.', needs: 'The doors, outlets, ducts and linings drawn, and what was chosen against noise.' },
  'sound.bridge': { applies: 'Bedrooms beside a louder room.', needs: 'The doors, outlets, ducts and linings drawn.' },
  'structure.solar-roof': { applies: 'Homes with solar panels planned on the container roofs.', needs: 'Where the panels go, as entered.' },
  'structure.limits': { applies: 'Homes for which limits for the steel are entered.', needs: 'The cuts in the drawing, and the limits with their source.' },
  'relations.required': { applies: 'Homes with a requirement entered for two rooms.', needs: 'The rooms, their doors and the ways between them.' },
  'relations.preferred': { applies: 'Homes with a preference entered for two rooms.', needs: 'The rooms, their doors and the ways between them.' },
  'rooms.no-window': { applies: 'Bedrooms.' },
  'rooms.large-landing': { applies: 'Landings and halls.' },
  'rooms.no-storage': { applies: 'Bedrooms.' },
  'electrical.no-smoke-alarm': { applies: 'Rooms someone sleeps in, and each floor.' },
  'electrical.no-circuit': { applies: 'Appliances and units on the plans.', needs: 'Electric or gas, and the product chosen.' },
  'hvac.no-fan': { applies: 'Bathrooms.' },
  'hvac.no-hood': { applies: 'Rooms with a range.' },
  'openings.covered': { applies: 'Windows in the outer walls.' },
  'openings.divided': { applies: 'Doors and windows in the outer walls.' },
  'access.stair-wall': { applies: 'Stairs inside the home.' },
  'access.no-floor': { applies: 'Things above the ground floor.' },
  'access.drop': { applies: 'Outside doors above the ground floor.' },
  'roof.factory-unknown': { applies: 'Designs that keep the original steel roofs.', needs: 'What was seen or measured on each roof, entered under Roofing.' },
  'roof.factory-water': { applies: 'Original roofs on which standing water, a low spot or a blocked way off was entered.', needs: 'The survey of each roof, entered under Roofing.' },
  'roof.factory-condition': { applies: 'Original roofs entered as damaged.', needs: 'The survey of each roof, entered under Roofing.' },
  'weather.deck-on-roof': { applies: 'Open decks that lie on a container below.', needs: 'The decks, the roofs over them and the containers below.' },
  'weather.deck-at-wall': { applies: 'Open decks beside a container on the same floor.', needs: 'The decks, the roofs over them and the containers.' },
  'weather.courtyard-drainage': { applies: 'Designs that enclose a courtyard.' },
  'weather.courtyard-details': { applies: 'Designs that enclose a courtyard whose drainage is planned.', needs: 'The surface, step, fall, drains, overflow and cleaning opening entered under Weatherproofing, and where the water goes.' },
  'electrical.service': { applies: 'Designs with circuits and a service size entered.', needs: 'The service size, and ratings from the data plates.' },
  'plumbing.hot-wait': { applies: 'Designs with a water heater.', needs: 'The heater and the fixtures as placed.' },
  'site.lot': { applies: 'Designs with a lot entered.', needs: 'The corners of the lot and its limits, as entered.' },
  'site.open': { needs: 'Nothing: it lists what was not entered.' },
};
export const ruleFacts = (rule: string, category: FindingCategory): RuleFacts => ({
  ...OF_CATEGORY[category],
  ...(rule.startsWith('accessible.') ? { applies: 'Homes for which a walker, a wheelchair, aging in place or own limits were chosen.', needs: 'The choice under Checks, and the drawing.' } : {}),
  ...(rule.startsWith('body.') ? { applies: 'Homes for which the size of the people was entered.', needs: 'The size entered under Checks, and the drawing.' } : {}),
  ...OF_RULE[rule],
});

/** problems that go away with another: listed after it, and named as following from it */
const CAUSES: Readonly<Record<string, readonly string[]>> = {
  'electrical.none': ['electrical.no-panel', 'electrical.no-outlet', 'electrical.no-light', 'electrical.no-switch', 'electrical.no-smoke-alarm', 'electrical.appliance', 'electrical.no-circuit', 'hvac.airless', 'hvac.no-fan'],
  'hvac.none': ['hvac.unserved', 'hvac.no-outdoor'],
  'access.outdoors': ['rooms.no-toilet-without-going-outdoors'],
  'access.no-door': ['rooms.no-toilet-without-going-outdoors', 'access.item'],
  'access.no-exit': ['access.outdoors'],
  'plumbing.outdoors': ['plumbing.fall'],
  'roof.none': ['roof.ponding', 'roof.uplift'],
};
/** these reach beyond their own rooms: the room without a toilet is not the one that is cut off */
const WHOLE_HOME: ReadonlySet<string> = new Set(['access.outdoors', 'access.no-exit']);
/** For each finding that follows from another in the same list, the one it follows from. */
export function rootCauses(list: readonly Pick<Finding, 'id' | 'rule' | 'rooms'>[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const root of list)
    for (const rule of CAUSES[root.rule] ?? [])
      for (const x of list) {
        if (x.rule !== rule || x.id === root.id || out.has(x.id)) continue;
        // about the same rooms, or about the whole home
        if (WHOLE_HOME.has(root.rule) || !root.rooms.length || !x.rooms.length || x.rooms.some((r) => root.rooms.some((q) => q.key === r.key))) out.set(x.id, root.id);
      }
  return out;
}
