/** Trash and recycling bins in the homes of the wizard (directive R2 2026-12-27, section 21). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, WIZARD_LAYOUTS, sampleDesign, furnitureFront, placementProblems, wizardDesign, type FurnitureEntity, type WizardLayout } from '../src/v4/index.js';

const rect = (e: FurnitureEntity) => { const s = SampleBuilder.furnSize(e.type, e.rot); return { a: e.cx - s.x / 2, b: e.cx + s.x / 2, c: e.cy - s.y / 2, d: e.cy + s.y / 2 }; };
describe('bins in the kitchen', () => {
  for (const layout of Object.keys(WIZARD_LAYOUTS) as WizardLayout[])
    it(`${layout}: one place for each kitchen, facing as the stove does, on nothing else and before no door`, () => {
      for (const length of [20, 40] as const)
        for (const kitchen of ['standard', 'large'] as const) {
          const d = wizardDesign({ layout, length, kitchen, bedrooms: 2, bathrooms: 1 }, new Date(0));
          const all = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
          const bins = all.filter((e) => e.type === 'trashBins');
          const stoves = all.filter((e) => e.type === 'stove');
          expect(bins.length, `${length} ${kitchen}`).toBe(stoves.length);
          for (const x of bins) {
            const r = rect(x);
            for (const e of all) if (e !== x && e.levelId === x.levelId) { const q = rect(e); expect(r.a < q.b && r.b > q.a && r.c < q.d && r.d > q.c, `${length} ${kitchen} ${e.id}`).toBe(false); }
            expect(stoves.some((s) => JSON.stringify(furnitureFront(s.type, s.rot)) === JSON.stringify(furnitureFront(x.type, x.rot)) && Math.hypot(s.cx - x.cx, s.cy - x.cy) < 6000)).toBe(true);
          }
          expect(placementProblems(d).filter((p) => bins.some((x) => x.id === p.furnitureId))).toEqual([]);
        }
    });
});

it('samples have a place for their bins where the counter leaves one, and never two', () => {
  const count = (id: string) => Object.values(sampleDesign(id, new Date(0))!.entities).filter((e) => e.kind === 'furniture' && e.type === 'trashBins').length;
  for (const id of ['kitchen-theater-six', 'spa-retreat', 'four-bedroom-ranch', 'townhouse', 'three-bedroom']) expect(count(id), id).toBe(1);
  for (const s of SAMPLE_DESIGNS) {
    const d = sampleDesign(s.id, new Date(0))!;
    const n = (t: string) => Object.values(d.entities).filter((e) => e.kind === 'furniture' && e.type === t).length;
    expect(n('trashBins'), s.id).toBeLessThanOrEqual(Math.max(1, n('stove')));
  }
});
