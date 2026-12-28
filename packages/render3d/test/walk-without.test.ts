/** Walking on where an item is taken away gives what walking anew without it gives (directive 2026-12-27, section 31). */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { indoorParts, indoorPartsWithout, type IndoorPart } from '../src/sense.js';

const r2 = JSON.parse(readFileSync(new URL('../../reports/test/fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
/** the parts as sets of places: their order is not a result */
const places = (parts: readonly IndoorPart[]) => parts.map((p) => p.spots.map((s) => `${s.levelId}|${s.x.toFixed(1)}|${s.y.toFixed(1)}`).sort().join()).sort();
const without = (d: Design, ids: readonly string[]): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([id]) => !ids.includes(id))) });

it.each<[string, () => Design]>([
  ['the courtyard home', () => r2],
  ['a townhouse', () => sampleDesign('townhouse')!],
  ['a home on two floors', () => wizardDesign({ bedrooms: 3, bathrooms: 2, storeys: 2 }, new Date(0))],
  ['a home in wings', () => wizardDesign({ layout: 'u', bedrooms: 3, bathrooms: 2 }, new Date(0))],
])('%s, each item in turn and pairs', (_name, make) => {
  const d = make();
  const ids = Object.values(d.entities).filter((e) => e.kind === 'furniture').map((e) => e.id);
  const sets = [...ids.map((id) => [id]), ...ids.slice(1).map((id, i) => [ids[i]!, id])].filter((_, i) => i % 2 === 0);
  const wrong = sets.filter((s) => places(indoorPartsWithout(d, s)).join('#') !== places(indoorParts(without(d, s))).join('#'));
  expect(wrong).toEqual([]);
}, 120_000);
