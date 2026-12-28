import { expect } from 'vitest';
import { validateDesign, type Design } from '@contain3r/model/v4';
import { finishHome, type HomeSystems } from '../src/index.js';
import { mayStay } from './may-stay.js';

export function expectFinished(name: string, d: Design, systems?: HomeSystems) {
  const h = finishHome(d, systems);
  expect(validateDesign(h.design).ok, name).toBe(true);
  expect(h.left.filter((x) => !mayStay(name, x)).map((x) => `${name}: ${x.text}`)).toEqual([]);
  return h;
}
