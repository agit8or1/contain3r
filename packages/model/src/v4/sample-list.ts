/**
 * The sample designs: those drawn by hand (samples.ts) and homes built with the design wizard
 * (owner request 2026-12-22: "6 containers, large open 2 container kitchen and large open home
 * theater room … add to designs").
 */
import { clearDoorways, clearPockets, clearWindows } from './clearances.js';
import { DRAWN_SAMPLES, type SampleDesign } from './samples.js';
import type { FurnitureType } from './catalog.js';
import type { Design, Rotation } from './types.js';
import { wizardDesign, type WizardOptions } from './wizard.js';

const home = (id: string, name: string, description: string, o: Partial<WizardOptions>, more?: (d: Design) => void): SampleDesign => ({
  id,
  name,
  description,
  build: () => {
    const d = wizardDesign({ rearDeck: true, porch: true, ...o, name });
    more?.(d);
    return d;
  },
});

/** a sitting corner on an upper landing: [type, container, x, y from its centre] */
const landing = (items: readonly (readonly [FurnitureType, string, number, number, Rotation])[]) => (d: Design) => {
  for (const [type, box, x, y, rot] of items) {
    const c = d.entities[box];
    if (c?.kind === 'container') d.entities[`landing-${type}`] = { id: `landing-${type}`, levelId: c.levelId, kind: 'furniture', type, cx: Math.round(c.cx + x), cy: Math.round(c.cy + y), rot };
  }
};

const WIZARD_SAMPLES: readonly SampleDesign[] = [
  /* @__PURE__ */ home('kitchen-theater-six', 'Chef’s kitchen and home theater (6 containers)', 'Six joined 40′ high cubes: an open kitchen two containers wide with an island, stools and pantries; a home theater; a main suite with a king bedroom two containers wide and a bathroom of its own; two more bedrooms, a second bathroom and laundry.', {
    containers: 6,
    kitchen: 'large',
    theater: 2,
    suite: true,
    bedrooms: 3,
    bathrooms: 2,
    laundry: true,
    style: 'modern',
  }),
  /* @__PURE__ */ home('kitchen-theater-seven', 'Chef’s kitchen, large home theater and four bedrooms (7 containers)', 'Seven joined 40′ high cubes: an open kitchen two containers wide with an island, stools and pantries; a home theater three containers wide; a main suite with a king bedroom two containers wide and a bathroom of its own; three more bedrooms, a second bathroom and laundry.', {
    containers: 7,
    kitchen: 'large',
    theater: 3,
    suite: true,
    bedrooms: 4,
    bathrooms: 2,
    laundry: true,
    style: 'modern',
  }),
  /* @__PURE__ */ home('spa-retreat', 'Spa retreat', 'Six joined 40′ high cubes: a main suite with a king bedroom two containers wide and a bathroom of its own with a 6 × 4 ft shower; a wet room with a freestanding tub beside an open shower, a sauna bathroom, a great room two containers wide, two more bedrooms and laundry.', {
    containers: 6,
    living: 2,
    suite: true,
    bedrooms: 3,
    bathrooms: 3,
    bathroomTypes: ['auto', 'wet', 'sauna'],
    laundry: true,
    style: 'natural',
  }),
  /* @__PURE__ */ home('entertainer-two-storey', 'Entertainer’s two-storey home', 'A large open kitchen and living room, a home theater and a guest bath below; above, a main suite with a king bedroom two containers wide and a bathroom of its own with a 6 × 4 ft shower, three more bedrooms and a family bathroom, opening onto a roof terrace. Roof decks need an engineer.', {
    storeys: 2,
    kitchen: 'large',
    living: 2,
    theater: 2,
    suite: true,
    bedrooms: 4,
    bathrooms: 3,
    bathroomTypes: ['auto', 'family', 'half'],
    laundry: true,
    roofTerrace: true,
    style: 'industrial',
  }, /* @__PURE__ */ landing([['loveseat', 'f2-r3', -750, -640, 180], ['coffeeTable', 'f2-r3', -750, 420, 0], ['bookshelf', 'f2-r5', -400, 940, 0]])),
  /* @__PURE__ */ home('l-shaped-long-wings', 'L-shaped home with long wings', 'Containers in an L round a garden, its wings two containers long: great room, three bedrooms, two bathrooms, study and laundry.', {
    layout: 'l',
    containers: 8,
    bedrooms: 3,
    bathrooms: 2,
    bathroomTypes: ['full', 'openFloor'],
    study: true,
    laundry: true,
    style: 'coastal',
  }),
  /* @__PURE__ */ home('gym-studio-four', 'Two-bedroom home with a gym', 'Joined 40′ high cubes with a large empty room for a gym, music or a workshop, two bedrooms and a walk-in shower.', {
    openRoom: 2,
    bedrooms: 2,
    bathrooms: 1,
    bathroomTypes: ['walkIn'],
    laundry: true,
    style: 'industrial',
  }),
  /* @__PURE__ */ home('e-shaped-three-bedroom', 'E-shaped three-bedroom home', 'Eight 40′ high cubes in an E round two courtyards, on one level: great room, three bedrooms, a bathroom, study and laundry.', {
    layout: 'e',
    containers: 8,
    bedrooms: 3,
    bathrooms: 1,
    study: true,
    laundry: true,
    style: 'modern',
  }),
  /* @__PURE__ */ home('t-shaped-two-bedroom', 'T-shaped two-bedroom home', 'A front wing with another running back from its middle: great room, two bedrooms, a walk-in shower, study and laundry, with a garden on either side of the back wing.', {
    layout: 't',
    bedrooms: 2,
    bathrooms: 1,
    bathroomTypes: ['walkIn'],
    study: true,
    laundry: true,
    style: 'natural',
  }),
  /* @__PURE__ */ home('z-shaped-garden-home', 'Z-shaped garden home', 'Three wings stepping back and across, with a garden on either side: three bedrooms, one of them with two twin beds, two bathrooms and laundry.', {
    layout: 'z',
    bedrooms: 3,
    bedroomTypes: ['queen', 'twoTwins', 'queen'],
    bathrooms: 2,
    laundry: true,
    style: 'coastal',
  }),
  /* @__PURE__ */ home('h-shaped-two-wings', 'H-shaped home with two wings', 'A front and a back wing joined by one between them, with a garden on either side of it: great room, three bedrooms, two bathrooms, study and laundry.', {
    layout: 'h',
    bedrooms: 3,
    bathrooms: 2,
    bathroomTypes: ['full', 'walkIn'],
    study: true,
    laundry: true,
    style: 'modern',
  }),
  /* @__PURE__ */ home('long-line-house', 'Long house in a line', 'Containers end to end with a hall along the back, for a narrow lot or a long view: great room, two bedrooms, a bathroom and laundry.', {
    layout: 'line',
    bedrooms: 2,
    bathrooms: 1,
    laundry: true,
    style: 'industrial',
  }),
  /* @__PURE__ */ home('short-container-home', 'Two-bedroom home of 20′ containers', 'Short high cubes, easier to bring to a tight lot, in pairs end to end: living room and kitchen, two bedrooms, a shower room and laundry.', {
    length: 20,
    bedrooms: 2,
    bathrooms: 1,
    bathroomTypes: ['shower'],
    laundry: true,
    style: 'natural',
  }),
  /* @__PURE__ */ home('wheelchair-home', 'Two-bedroom home planned for a wheelchair', 'On one level, with a large level shower and clear space to turn in the bathroom. Checks measures doors, turning circles and ways against planning values for a wheelchair and names what is still short: not a statement that an accessibility standard is met.', {
    access: 'wheelchair',
    living: 2,
    bedrooms: 2,
    bathrooms: 1,
    bathroomTypes: ['openFloor'],
    laundry: true,
    style: 'coastal',
  }),
  /* @__PURE__ */ home('home-and-workshop', 'Home with a separate workshop', 'A two-bedroom home, and a one-container workshop beside it with double doors and workbenches.', {
    type: 'workshop',
    bedrooms: 2,
    bathrooms: 1,
    laundry: true,
    style: 'industrial',
  }),
  /* @__PURE__ */ home('tiny-home-45', 'Tiny home (45′ high cube)', 'One long container: kitchen, a sitting corner, a separate bedroom and a shower room.', {
    type: 'tiny',
    length: 45,
    bedrooms: 1,
    bedroomTypes: ['queen'],
    bathrooms: 1,
    bathroomTypes: ['shower'],
    style: 'modern',
  }),
];

export const SAMPLE_DESIGNS: readonly SampleDesign[] = /* @__PURE__ */ DRAWN_SAMPLES.concat(WIZARD_SAMPLES);

/** A fresh copy of a sample (new design id and dates). */
/** drawn as separate buildings or units, or with an outdoor stair, as their descriptions say */
const OUTDOOR_ROUTES: ReadonlySet<string> = new Set(['demonstration-home', 'courtyard', 'office-guest', 'cantilever', 'workshop-cabin', 'u-shaped-courtyard', 'guest-house', 'side-by-side-duplex', 'stacked-duplex', 'live-work', 'cabin-loft', 'studio-roof-deck']);

export function sampleDesign(id: string, now = new Date()): Design | null {
  const s = SAMPLE_DESIGNS.find((x) => x.id === id);
  if (!s) return null;
  const d = s.build();
  if (OUTDOOR_ROUTES.has(id)) d.outdoorRoutes = true;
  clearDoorways(d);
  clearWindows(d);
  clearPockets(d);
  d.createdAt = d.updatedAt = now.toISOString();
  return d;
}
