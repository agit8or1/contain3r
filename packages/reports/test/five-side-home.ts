/**
 * The home of the owner's directive of 2026-12-30: five 40 ft high cubes side by side, three bedrooms, two baths,
 * a laundry and a theater. One fixture for all its sections; build-up of walls as the wizard leaves it.
 */
import { wizardDesign, type Design } from '@contain3r/model/v4';

export const FIVE_SIDE = { type: 'home', layout: 'side', storeys: 1, length: 40, bedrooms: 3, bathrooms: 2, theater: 1, laundry: true, containers: 5 } as const;
export const fiveSideHome = (): Design => wizardDesign(FIVE_SIDE, new Date(0));

/** soft targets of the directive, sq ft of finished floor; never a reason to change the number of containers */
export const TARGETS_SQFT = { primary: 165, primaryCloset: 45, secondaryBedroom: 115, ensuite: 75, sharedBath: 55, laundry: 50, theater: 155, kitchen: 155, living: 235, dining: 110, pantry: 25, storage: 30, circulation: 150 } as const;
