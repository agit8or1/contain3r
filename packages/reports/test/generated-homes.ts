import { expect } from 'vitest';
import { validateDesign, type Design } from '@contain3r/model/v4';
import { finishHome, type HomeSystems } from '../src/index.js';

/** what may be left in a home the program made, and why it cannot be avoided there */
const MAY_STAY: Readonly<Record<string, string>> = {
  'trades.drain-and-foundation': 'no foundation is chosen yet: where the supports go is an assumption, and the drain is routed when they are known',
  'rooms.toilets-for-bedrooms': 'as many bathrooms as were asked for: the owner is told',
};
/** electric or gas is the owner's choice: the water heater alone may wait for it, nothing else may be without a circuit */
const waits = (x: { rule: string; text: string; severity: string }) => x.rule === 'electrical.no-circuit' && x.severity === 'missing' && /water heater/i.test(x.text);
/** single homes with something of their own */
const OWN: Readonly<Record<string, readonly string[]>> = {
  // the kitchen stands under the line of a removed wall, and its island dishwasher is wired through the floor
  'great-room-spa': ['hvac.no-hood', 'electrical.appliance', 'trades.duct-and-beam-line'],
};
export function expectFinished(name: string, d: Design, systems?: HomeSystems) {
  const h = finishHome(d, systems);
  expect(validateDesign(h.design).ok, name).toBe(true);
  expect(h.left.filter((x) => !MAY_STAY[x.rule] && !waits(x) && !OWN[name]?.includes(x.rule)).map((x) => `${name}: ${x.text}`)).toEqual([]);
  return h;
}
