/** The gate itself: a home that is wrong does not get through it. */
import { expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { gate } from './template-gate.js';

const spoiled = (f: (d: Design) => void) => ({ id: 'sample:spoiled', label: 'Spoiled', systems: { electrical: true, hvac: true }, make: () => { const d = structuredClone(sampleDesign('garden-studio', new Date(0))!); f(d); return d; } });

it('a home without a door outside, and one that cannot be made', async () => {
  const shut = await gate(spoiled((d) => { for (const e of Object.values(d.entities)) if (e.kind === 'opening' && /door/i.test(e.type)) delete d.entities[e.id]; }));
  expect(shut.failed['Ways through']?.join(' ')).toMatch(/no door to the outside/);
  expect(shut.failed['Whole check']).toBeDefined();
  const none = await gate(spoiled(() => { throw new Error('no plan'); }));
  expect(none.failed).toEqual({ Made: ['stopped: no plan'] });
}, 120_000);
