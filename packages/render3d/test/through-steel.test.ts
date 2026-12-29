import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import { electricalLayout } from '@contain3r/engine';
import { DesignScene, partPlanRect, entityParts, partsContext } from '../src/index.js';

/** Interior walls and indoor devices whose drawn box reaches an outside face of the containers. */
function through(d: Design): string[] {
  const ctx = partsContext(d);
  const out: string[] = [];
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ levelId: e.levelId, r: containerRect(e) }] : []));
  // the line where two containers touch is indoors; the points looked at are 20 mm off any outside face
  const inside = (levelId: string, x: number, y: number) => boxes.some((b) => b.levelId === levelId && x >= b.r.minX && x <= b.r.maxX && y >= b.r.minY && y <= b.r.maxY);
  // what is fixed on an outside face itself is outdoors
  const within = (levelId: string, x: number, y: number) => boxes.some((b) => b.levelId === levelId && x > b.r.minX && x < b.r.maxX && y > b.r.minY && y < b.r.maxY);
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'wall' && !(e.kind === 'device' && !['outletOutdoor', 'lightOutdoor', 'heatPump'].includes(e.type))) continue;
    for (const p of entityParts(d, e, 2896, ctx)) {
      const r = partPlanRect(p);
      const [mx, my] = [(r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2];
      if (!within(e.levelId, mx, my)) continue;
      // 20 mm past each side of the box is still in a container
      for (const [x, y] of [[r.minX - 20, my], [r.maxX + 20, my], [mx, r.minY - 20], [mx, r.maxY + 20]] as const) if (!inside(e.levelId, x, y)) out.push(`${e.kind} ${e.id}`);
    }
  }
  return [...new Set(out)];
}
const wired = (d: Design): Design => {
  const x = structuredClone(d);
  for (const v of electricalLayout(x)) x.entities[v.id] = v;
  return x;
};

describe('nothing indoors is drawn through the outside steel', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s', (id) => expect(through(wired(sampleDesign(id)!))).toEqual([]));
  it('an E-shaped home', () => expect(through(wired(wizardDesign({ layout: 'e', containers: 8, bedrooms: 3 })))).toEqual([]));
  it('the design keeps its numbers: only the drawing is trimmed', () => {
    const d = sampleDesign('garden-studio')!;
    const before = JSON.stringify(d);
    const s = new DesignScene();
    s.sync(d);
    s.dispose();
    expect(JSON.stringify(d)).toBe(before);
  });
});
