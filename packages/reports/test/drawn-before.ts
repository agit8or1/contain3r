/**
 * Samples as they were before they were drawn again. Tests about a fault need a home that has it, and tests
 * with figures worked by hand need the home they were worked for; neither is a statement about the samples of today.
 */
import type { Design } from '@contain3r/model/v4';
import old from './fixtures/homes-build-100.json' with { type: 'json' };
import ten from './fixtures/courtyard-ten-original.json' with { type: 'json' };
import more from './fixtures/homes-redrawn.json' with { type: 'json' };

const HOMES = { ...more, ...old, 'courtyard-ten': ten };
/** a copy of its own, which a test may change */
export const drawnBefore = (id: keyof typeof HOMES): Design => structuredClone(HOMES[id]) as unknown as Design;
