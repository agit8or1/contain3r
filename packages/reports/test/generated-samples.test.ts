/** Every sample, found through the registry, comes out of the shared step complete and without an avoidable problem. */
import { describe, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { expectFinished } from './generated-homes.js';

describe('samples are finished homes', () => {
  for (const s of SAMPLE_DESIGNS) it(s.id, () => void expectFinished(s.id, sampleDesign(s.id, new Date(0))!), 240_000);
});
