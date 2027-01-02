/** Parts in each other, in all three directions (cost directive, section 59). */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, SAMPLE_DESIGNS, emptyDesign, sampleDesign, type Design, type Entity } from '@contain3r/model/v4';
import { conflicts } from '../src/index.js';
import { volumeClashes } from '../src/checks/volumes.js';

const L = emptyDesign('x', new Date(0)).levels[0]!.id;
const make = (...es: Record<string, unknown>[]): Design => {
  const d = emptyDesign('x', new Date(0));
  d.entities.a = { id: 'a', kind: 'container', levelId: d.levels[0]!.id, spec: '40hc', cx: 0, cy: 0, rot: 0 };
  for (const e of es) d.entities[e.id as string] = { levelId: d.levels[0]!.id, rot: 0, ...e } as unknown as Entity;
  return d;
};
void L;
const device = (type: string, cx: number, cy: number, more = {}) => ({ id: `d-${type}`, kind: 'device', type, cx, cy, ...more });
const window = { id: 'w', kind: 'opening', type: 'window', hostId: 'a', side: 'S', offsetMm: 6096, widthMm: 1200, heightMm: 1200, sillMm: 900 };
const kinds = (d: Design) => volumeClashes(d).map((c) => `${c.a.kind}|${c.b.kind}`);
describe('parts in each other', () => {
  it('no sample has any', () => {
    for (const s of SAMPLE_DESIGNS) expect(volumeClashes(sampleDesign(s.id, new Date(0))!).map((c) => `${c.a.id} ${c.b.id}`), s.id).toEqual([]);
  });
  it('a unit in the window is found; above it, it is not', () => {
    expect(kinds(make(window, device('miniSplit', 0, 1100, { heightMm: 1900 })))).toEqual(['device|opening']);
    expect(kinds(make(window, device('miniSplit', 0, 1100, { heightMm: 2280 })))).toEqual([]);
    expect(conflicts(make(window, device('miniSplit', 0, 1100, { heightMm: 1900 }))).find((c) => c.kind === 'Device and opening')).toMatchObject({ severity: 'error', ids: ['d-miniSplit', 'w'] });
  });
  it('a low and a high part over each other are no clash; a tall one is', () => {
    const tall = Object.keys(FURNITURE_DEFS).find((k) => FURNITURE_DEFS[k as keyof typeof FURNITURE_DEFS].heightMm > 2050)!;
    const unit = device('miniSplit', 0, 1100);
    const at = (type: string) => kinds(make(unit, { id: 'f', kind: 'furniture', type, cx: 0, cy: 900 }));
    expect(at('sofa')).toEqual([]);
    expect(at(tall)).toEqual(['device|furniture']);
  });
  it('a unit in the corner meets the post, two units in one place meet, a plate behind a cabinet does not', () => {
    expect(kinds(make(device('miniSplit', 5900, 1200)))).toEqual(['device|post']);
    expect(kinds(make(device('miniSplit', 0, 1100), { ...device('miniSplit', 300, 1100), id: 'two' }))).toEqual(['device|device']);
    expect(kinds(make(device('connection240', 0, 1100), { id: 'f', kind: 'furniture', type: 'waterHeater', cx: 0, cy: 800 }))).toEqual([]);
    expect(kinds(make(device('outlet', 0, 1100), { id: 'f', kind: 'furniture', type: 'sofa', cx: 0, cy: 800 }))).toEqual([]);
  });
  it('the blades of a fan turn in a circle: beside them counts, the corner of their square does not', () => {
    const fan = device('ceilingFan', 0, 0);
    expect(kinds(make(fan, device('smokeAlarm', 500, 0)))).toEqual(['blades|device']);
    expect(kinds(make(fan, device('smokeAlarm', 560, 560)))).toEqual([]);
  });
});
