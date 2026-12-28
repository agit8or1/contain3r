/** Any item can be locked, not only containers (directive 2026-12-27, phase 3.11). */
import { expect, it } from 'vitest';
import { sampleDesign, validateDesign } from '@contain3r/model/v4';
import { EditorStore, deleteEntities, lockEntities, moveEntities } from '../src/index.js';

it('locks walls, doors, furniture and devices alike, and lets go of them again', () => {
  const store = new EditorStore(sampleDesign('courtyard-ten')!);
  const es = Object.values(store.doc.entities);
  const ids = (['wall', 'opening', 'furniture', 'container'] as const).map((k) => es.find((e) => e.kind === k)!.id);
  expect(store.execute(lockEntities(ids, true)).ok).toBe(true);
  expect(ids.every((id) => store.doc.entities[id]!.locked)).toBe(true);
  expect(validateDesign(JSON.parse(JSON.stringify(store.doc))).ok).toBe(true);
  const chair = ids[2]!;
  const before = store.doc.entities[chair];
  store.execute(moveEntities([chair], 500, 0));
  store.execute(deleteEntities([chair]));
  expect(store.doc.entities[chair]).toEqual(before);
  expect(store.execute(lockEntities(ids, false)).ok).toBe(true);
  expect(ids.some((id) => 'locked' in store.doc.entities[id]!)).toBe(false);
  expect(store.execute(deleteEntities([chair])).ok).toBe(true);
  expect(store.doc.entities[chair]).toBeUndefined();
});
