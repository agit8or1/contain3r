/** The mark for build plans that no longer show the design (directive 2026-12-27, phase 2). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { designPrint, keepLastPlans, lastPlansOf } from '../../apps/web/src/lastPlans';

let kept: Record<string, string> = {};
beforeEach(() => {
  kept = {};
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) });
});
afterEach(() => vi.unstubAllGlobals());
const d = sampleDesign('two-bedroom')!;
const made = { file: 'a.pdf', at: '2026-12-28T10:00:00.000Z', version: '1.0.0' };
const moved = (by: number): Design => {
  const e = Object.values(d.entities).find((q) => q.kind === 'furniture')!;
  return { ...d, entities: { ...d.entities, [e.id]: { ...e, cx: (e as { cx: number }).cx + by } as typeof e } };
};

it('says nothing before any were made, then whether they are current', () => {
  expect(lastPlansOf(d)).toBeNull();
  keepLastPlans(d, made);
  expect(lastPlansOf(d)).toMatchObject({ file: 'a.pdf', current: true });
  expect(lastPlansOf(moved(10))!.current).toBe(false);
  expect(lastPlansOf(moved(0))!.current).toBe(true);
  expect(lastPlansOf({ ...d, name: 'Another name' })!.current).toBe(false);
});
it('is not misled by the order of items, a stored copy or what the plans never show', () => {
  const turned = { ...d, entities: Object.fromEntries(Object.entries(d.entities).reverse()) };
  expect(designPrint(turned)).toBe(designPrint(d));
  expect(designPrint(JSON.parse(JSON.stringify(d)))).toBe(designPrint(d));
  expect(designPrint({ ...d, updatedAt: '2030-01-01T00:00:00.000Z', alternatives: {} })).toBe(designPrint(d));
});
it('survives damaged storage and keeps projects apart', () => {
  kept['contain3r.lastPlans'] = '{"x":null,"y":{"file":3},"z"';
  expect(lastPlansOf(d)).toBeNull();
  keepLastPlans(d, made);
  expect(lastPlansOf({ ...d, id: 'other' })).toBeNull();
  expect(lastPlansOf({ ...d, id: 'constructor' })).toBeNull();
  for (let i = 0; i < 60; i++) keepLastPlans({ ...d, id: `p${i}` }, { ...made, at: new Date(Date.UTC(2027, 0, 1, 0, i)).toISOString() });
  expect(Object.keys(JSON.parse(kept['contain3r.lastPlans']!))).toHaveLength(50);
});
