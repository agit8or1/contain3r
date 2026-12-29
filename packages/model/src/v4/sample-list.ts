/**
 * The sample designs: those drawn by hand (samples.ts) and homes built with the design wizard
 * (owner request 2026-12-22: "6 containers, large open 2 container kitchen and large open home
 * theater room … add to designs").
 */
import { clearDoorways, clearPockets, clearWindows } from './clearances.js';
import { DRAWN_SAMPLES, type SampleDesign } from './samples.js';
import { ROW_SAMPLE_DESIGNS } from './row-samples.js';
import type { Design } from './types.js';
import { wizardDesign, type WizardOptions } from './wizard.js';

const home = (id: string, name: string, description: string, o: Partial<WizardOptions>): SampleDesign => ({
  id,
  name,
  description,
  build: () => wizardDesign({ rearDeck: true, porch: true, ...o, name }),
});

const WIZARD_SAMPLES: readonly SampleDesign[] = [
  /* @__PURE__ */ home('courtyard-main-suite', 'Courtyard home with a main suite', 'Six 40′ high cubes in a U round a courtyard: great room, four bedrooms in two wings, one of them a main suite with its own bathroom, and two more bathrooms, one with the laundry.', {
    layout: 'u',
    suite: true,
    bedrooms: 4,
    bathrooms: 3,
    bathroomTypes: ['auto', 'full', 'shower'],
    laundry: true,
    style: 'natural',
  }),
  /* @__PURE__ */ home('l-shaped-long-wings', 'L-shaped home with a long wing', 'Six 40′ high cubes in an L round a garden: kitchen with an island, dining and living; four bedrooms, the main suite at the end of the wing with a large shower and two basins; a second bathroom with the laundry, and a study.', {
    layout: 'l',
    suite: true,
    bedrooms: 4,
    bathrooms: 2,
    bathroomTypes: ['auto', 'full'],
    study: true,
    laundry: true,
    style: 'coastal',
  }),
  /* @__PURE__ */ home('e-shaped-three-bedroom', 'E-shaped three-bedroom home', 'Eight 40′ high cubes in an E round two courtyards, on one level: kitchen and dining in front, a living room between the courtyards in the middle wing, the main suite and a study in one wing, two bedrooms with a bathroom and laundry in the other.', {
    layout: 'e',
    containers: 8,
    suite: true,
    bedrooms: 3,
    bathrooms: 2,
    study: true,
    laundry: true,
    style: 'modern',
  }),
  /* @__PURE__ */ home('t-shaped-two-bedroom', 'T-shaped two-bedroom home', 'Four 40′ high cubes: a front wing for living, and one running back from its middle with a bedroom, a bathroom with the laundry and the main suite, a garden on either side.', {
    layout: 't',
    suite: true,
    bedrooms: 2,
    bathrooms: 2,
    laundry: true,
    style: 'natural',
  }),
  /* @__PURE__ */ home('z-shaped-garden-home', 'Z-shaped garden home', 'Six 40′ high cubes stepping back and across, with a garden on either side: great room, four bedrooms, one of them a main suite with its own bathroom, two more bathrooms and laundry.', {
    layout: 'z',
    suite: true,
    bedrooms: 4,
    bathrooms: 3,
    laundry: true,
    style: 'coastal',
  }),
  /* @__PURE__ */ home('h-shaped-two-wings', 'H-shaped home with two wings', 'Six 40′ high cubes: a front and a back wing joined by one between them, with a garden on either side of it: great room, four bedrooms, one of them a main suite, a second bathroom, study and laundry.', {
    layout: 'h',
    suite: true,
    bedrooms: 4,
    bathrooms: 2,
    bathroomTypes: ['auto', 'full'],
    study: true,
    laundry: true,
    style: 'modern',
  }),
  /* @__PURE__ */ home('long-line-house', 'Long house in a line', 'Six 40′ high cubes in two lines, for a narrow lot or a long view: great room, three bedrooms, a bathroom, study and laundry, and a main suite at the end.', {
    layout: 'line',
    suite: true,
    bedrooms: 4,
    bathrooms: 2,
    study: true,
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

/**
 * Plans that are no longer offered (owner request 2026-12-29: too much floor in halls and open corners). Links to them
 * and designs compared with them keep working: `sampleDesign` still draws them.
 */
const RETIRED: ReadonlySet<string> = new Set(['courtyard-six-three', 'courtyard-six-four', 'courtyard-ten', 'pinwheel-eight', 'pinwheel-sixteen', 'three-storey', 'three-storey-terrace']);

export const SAMPLE_DESIGNS: readonly SampleDesign[] = /* @__PURE__ */ DRAWN_SAMPLES.filter((x) => !RETIRED.has(x.id)).concat(ROW_SAMPLE_DESIGNS, WIZARD_SAMPLES);

/** A fresh copy of a sample (new design id and dates). */
/** drawn as separate buildings or units, or with an outdoor stair, as their descriptions say */
const OUTDOOR_ROUTES: ReadonlySet<string> = new Set(['demonstration-home', 'courtyard', 'office-guest', 'cantilever', 'workshop-cabin', 'u-shaped-courtyard', 'guest-house', 'side-by-side-duplex', 'stacked-duplex', 'live-work', 'cabin-loft', 'studio-roof-deck']);

export function sampleDesign(id: string, now = new Date()): Design | null {
  const s = SAMPLE_DESIGNS.find((x) => x.id === id) ?? DRAWN_SAMPLES.find((x) => x.id === id);
  if (!s) return null;
  const d = s.build();
  if (OUTDOOR_ROUTES.has(id)) d.outdoorRoutes = true;
  clearDoorways(d);
  clearWindows(d);
  clearPockets(d);
  d.createdAt = d.updatedAt = now.toISOString();
  return d;
}
