import { expect, it } from 'vitest';
import { WIZARD_DEFAULTS, sampleDesign, wizardDesign } from '@contain3r/model/v4';
import { designSnapshot } from '@contain3r/engine';
import { buildingsOf } from '../src/index.js';

const groups = (d: Parameters<typeof buildingsOf>[0]) => new Set(buildingsOf(d).values()).size;
it('a home and its guest house are two buildings, a home on two floors is one', () => {
  const guest = wizardDesign({ ...WIZARD_DEFAULTS, type: 'guest', length: 20 }, new Date(0));
  expect(groups(guest)).toBe(2);
  expect(groups(wizardDesign({ ...WIZARD_DEFAULTS, storeys: 2 }, new Date(0)))).toBe(1);
  expect(groups(sampleDesign('two-bedroom', new Date(0))!)).toBe(1);
  expect(designSnapshot(guest).rooms.map((r) => r.name)).toContain('Studio');
});
