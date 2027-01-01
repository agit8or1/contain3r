/**
 * Places to keep food, and linen, coats and cleaning things, in the sample homes: against a free wall, with room to
 * stand before them. A sample that is not named here has no such place without giving up something else; Checks say so.
 */
import type { Design, FurnitureEntity, Rotation } from './types.js';

type Place = readonly [levelId: string, type: 'pantry' | 'closet', cx: number, cy: number, rot: Rotation];

const PLACES: Readonly<Record<string, readonly Place[]>> = {
  'demonstration-home': [['ground', 'pantry', -5606, 1091, 90]],
  'two-bedroom': [['ground', 'pantry', -2999, 853, 0], ['ground', 'closet', -4344, 853, 270]],
  townhouse: [['ground', 'pantry', -2099, 766, 0], ['level-2', 'closet', -3744, 766, 270]],
  courtyard: [['ground', 'pantry', -2999, -2234, 0], ['ground', 'closet', -4344, -2234, 270]],
  'guest-house': [['ground', 'pantry', 1343, 766, 0]],
  'live-work': [['level-2', 'pantry', 1113, 766, 0]],
  'roof-terrace': [['ground', 'pantry', 2918, 853, 0]],
  'cantilever-studio': [['level-2', 'pantry', -3582, 766, 0]],
  'long-house-45': [['ground', 'pantry', 589, -766, 180], ['ground', 'closet', -1881, 766, 270]],
  'studio-roof-deck': [['ground', 'pantry', -1874, 766, 0], ['ground', 'closet', -4794, 766, 270]],
  'three-storey-terrace': [['ground', 'closet', 1056, 3204, 270]],
  'three-storey': [['ground', 'pantry', 2848, 853, 0]],
  'courtyard-six': [['ground', 'closet', -5606, -7007, 0]],
  'courtyard-ten': [['ground', 'pantry', -5606, -7312, 90], ['ground', 'closet', -314, 8261, 0]],
  'short-container-home': [['ground', 'pantry', -3520, 853, 0], ['ground', 'closet', -4756, 853, 270]],
  'pinwheel-eight': [['ground', 'pantry', -8044, -6224, 90], ['ground', 'closet', -8044, -4569, 0]],
  'pinwheel-eight-corrected': [['ground', 'pantry', -8044, -6224, 90], ['ground', 'closet', -8044, -4569, 0]],
  'pinwheel-eight-a': [['ground', 'pantry', -8044, -6224, 90]],
  'pinwheel-eight-b': [['ground', 'pantry', -8044, -6224, 90]],
  'pinwheel-eight-c': [['ground', 'pantry', -8044, -6224, 90]],
  'pinwheel-eight-f': [['ground', 'pantry', -8044, -6224, 90]],
  'pinwheel-sixteen': [['ground', 'pantry', -8044, -6224, 90]],
  'great-room-spa': [['ground', 'closet', 1653, 5729, 270]],
  'three-bedroom': [['ground', 'closet', 1653, 3204, 270]],
  'gym-studio-four': [['ground', 'closet', 1503, 3204, 270]],
  'large-residence': [['level-2', 'closet', -314, 2360, 0]],
  'l-shaped': [['ground', 'pantry', -5606, 1091, 90], ['ground', 'closet', 1653, 766, 270]],
  'courtyard-main-suite': [['ground', 'pantry', -5606, -1347, 90]],
  'l-shaped-long-wings': [['ground', 'closet', 1806, 766, 270]],
  'e-shaped-three-bedroom': [['ground', 'pantry', -5606, -1347, 90], ['ground', 'closet', -5827, 6887, 0]],
  'z-shaped-garden-home': [['ground', 'closet', 1806, 766, 270]],
  'long-line-house': [['ground', 'closet', 1806, 766, 270]],
  'tiny-home-45': [['ground', 'pantry', 730, 766, 0]],
};

export function addSampleStorage(id: string, d: Design): void {
  for (const [levelId, type, cx, cy, rot] of PLACES[id] ?? []) {
    const e: FurnitureEntity = { id: `kept-${type}`, levelId, kind: 'furniture', type, cx, cy, rot };
    d.entities[e.id] = e;
  }
}
