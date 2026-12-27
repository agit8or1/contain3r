import { describe, expect, it } from 'vitest';
import { presetDesign, wizardDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { correctAll, corrections, findings, finishHome } from '../src/index.js';
import { offTheWalls } from '../src/checks/off-walls.js';

const home = finishHome(wizardDesign({ bedrooms: 3, bathrooms: 2 }, new Date(0))).design;
/** foam chosen for a home that is furnished already: the finished walls come 38 mm further into the rooms */
const foam: Design = { ...home, insulation: presetDesign('B') };
const inWall = (d: Design) => findings(d).filter((x) => x.rule === 'items.through');

describe('items in the finished wall', () => {
  it('nothing stands in the walls before; deeper insulation makes it a finding, and changes nothing by itself', () => {
    expect(inWall(home)).toEqual([]);
    const before = JSON.stringify(foam.entities);
    const found = inWall(foam);
    expect(found.length).toBeGreaterThan(5);
    expect(found[0]!.text).toMatch(/stands in the finished wall of/);
    expect(JSON.stringify(foam.entities)).toBe(before);
  });
  it('they move out to the face, a few centimetres, and keep their kind, turn and size', () => {
    const o = offTheWalls(foam)!;
    expect(o.mostMm).toBeLessThan(80);
    for (const e of o.moved) expect({ ...e, cx: 0, cy: 0 }).toEqual({ ...foam.entities[e.id], cx: 0, cy: 0 });
    expect(offTheWalls(o.next)).toBeNull();
    expect(inWall(o.next)).toEqual([]);
  });
  it('a locked item stays, and what is offered never moves it', () => {
    const id = offTheWalls(foam)!.moved[0]!.id;
    const d: Design = { ...foam, entities: { ...foam.entities, [id]: { ...(foam.entities[id] as FurnitureEntity), locked: true } } };
    expect(offTheWalls(d)!.moved.some((e) => e.id === id)).toBe(false);
  });
  it('one correction covers a room, and all together leave none in a wall', () => {
    const r = corrections(foam, inWall(foam).find((x) => /Great room/.test(x.text))!);
    expect(r.proposals[0]!.label).toMatch(/out to the finished walls/);
    expect(r.proposals[0]!.resolves.length).toBeGreaterThan(2);
    expect(inWall(correctAll(foam).next)).toEqual([]);
  }, 60_000);
});
