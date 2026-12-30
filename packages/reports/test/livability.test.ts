/** Advice on living in the home (directive R2 2026-12-27, section 21). */
import old from './fixtures/homes-build-100.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { EditorStore, setAdviceQuiet } from '@contain3r/editor-core';
import { FURNITURE_DEFS, SAMPLE_DESIGNS, SampleBuilder, frontSize, furnitureFront, sampleDesign, validateDesign, wizardDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { deadEnds } from '../src/checks/dead-ends.js';
import { findings } from '../src/checks/findings.js';
import { acrossRoom, indoorWay } from '../src/checks/indoor-way.js';
import { livabilityRemarks } from '../src/checks/livability.js';
import { nearness } from '../src/space/near.js';

const advice = (d: Design) => livabilityRemarks(d, designFacts(d));
const rules = (d: Design) => advice(d).map((x) => x.rule.replace('livable.', ''));
const without = (d: Design, t: RegExp): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'furniture' && t.test(e.type)))) });
/** with a place for everything but the bins */
const planned = without(sampleDesign('courtyard-six-three')!, /^trashBins/);
const item = (d: Design, t: string) => Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === t)!;
const move = (d: Design, id: string, by: Partial<FurnitureEntity>): Design => ({ ...d, entities: { ...d.entities, [id]: { ...d.entities[id]!, ...by } as FurnitureEntity } });

const withBins = (d: Design): Design => ({ ...d, entities: { ...d.entities, bins: { id: 'bins', levelId: 'ground', kind: 'furniture', type: 'trashBins', cx: 0, cy: -8000, rot: 0 } as FurnitureEntity } });

describe('advice', () => {
  it('is always a note: each kind once for the whole home or once for a room, never a warning', () => {
    for (const s of SAMPLE_DESIGNS) for (const x of advice(sampleDesign(s.id)!)) expect(x.severity, x.text).toBe('info');
  });
  it('misses a place for food and for linen, and says nothing where both are drawn', () => {
    expect(rules(withBins(planned))).not.toContain('storage');
    expect(advice(without(planned, /^pantry/)).find((x) => x.rule === 'livable.storage')!.text).toMatch(/food \(a pantry cabinet\)\. Plan one for the trash/);
    expect(advice(without(planned, /^(pantry|closet)/)).find((x) => x.rule === 'livable.storage')!.text).toMatch(/food .*nor for linen/);
  });
  it('counts the counter, and the way round a kitchen', () => {
    expect(rules(planned)).not.toContain('worktop');
    expect(advice(without(planned, /^counter/)).find((x) => x.rule === 'livable.worktop')!.text).toMatch(/no counter/);
    const fridge = item(planned, 'fridge');
    expect(rules(planned)).not.toContain('kitchen-way');
    expect(rules(move(planned, fridge.id, { cx: fridge.cx - 5000 }))).toContain('kitchen-way');
  });
  it('hears a washer beside a bed', () => {
    const bed = item(planned, 'bedQueen');
    expect(rules(move(planned, item(planned, 'washer').id, { cx: bed.cx, cy: bed.cy + 1800 }))).toContain('noise');
  });
  it('a dining chair against the wall cannot be used', () => {
    expect(rules(planned)).not.toContain('chairs');
    const table = item(planned, 'diningTable4');
    const d = Object.values(planned.entities).filter((e) => e.kind === 'furniture' && /^dining/.test(e.type)).reduce((x, e) => move(x, e.id, { cx: (e as FurnitureEntity).cx + 2200 }), planned);
    expect(rules(d), `table at ${table.cx}`).toContain('chairs');
  });
  it('a home of halls, and a bedroom without a toilet on its floor', () => {
    // the plan of build 100: the wizard no longer makes a home of halls out of the same wishes
    expect(rules(old['line-four-bedrooms'] as unknown as Design)).toContain('halls');
    expect(rules(wizardDesign({ layout: 'line', bedrooms: 4, bathrooms: 2 }))).not.toContain('halls');
    expect(advice(sampleDesign('townhouse')!).find((x) => x.rule === 'livable.toilet-far')!.text).toMatch(/^No toilet on the floor of Bedroom/);
  });
});

describe('floor of no use', () => {
  const find = (d: Design, rule: string) => advice(d).find((x) => x.rule === `livable.${rule}`);
  it('a hall that goes on past its last door, until something stands there', () => {
    const [e] = deadEnds(designFacts(planned));
    expect(find(planned, 'dead-end')!.text).toMatch(/^Past its last door a hall goes on to nothing: 7'-4 9\/16" long .* in Great room\. A closet/);
    expect(e!.lengthMm).toBe(2250);
    // a closet at the west end of the south hall
    const add = { id: 'linen', levelId: 'ground', kind: 'furniture', type: 'closet', cx: -5600, cy: 6550, rot: 0 } as FurnitureEntity;
    expect(find({ ...planned, entities: { ...planned.entities, linen: add } }, 'dead-end')).toBeUndefined();
  });
  it('is not seen where a kitchen, a chair or the stairs are', () => {
    expect(find(sampleDesign('courtyard')!, 'dead-end')).toBeUndefined();
    expect(find(sampleDesign('demonstration-home')!, 'dead-end')).toBeUndefined();
  });
  it('in corners too narrow to stand in, from half a square metre in one room', () => {
    const f = designFacts(planned);
    const room = f.rooms.find((r) => r.kind === 'bedroom')!;
    const text = (mm2: number) => livabilityRemarks(planned, { ...f, rooms: f.rooms.map((r) => (r === room ? { ...r, cornersMm2: mm2 } : r)) }).find((x) => x.rule === 'livable.corners')?.text;
    expect(text(0)).toBeUndefined();
    expect(text(499_000)).toBeUndefined();
    expect(text(1_000_000)).toMatch(new RegExp(`^Floor too narrow .*: .* in ${room.name}\\.`));
  });
});

describe('bins for trash and recycling', () => {
  it('missing alone, they are asked for too; where nobody cooks they are not', () => {
    expect(advice(planned).find((x) => x.rule === 'livable.storage')!.text).toMatch(/^No place is drawn for the trash and recycling bins/);
    expect(advice(withBins(planned)).some((x) => x.rule === 'livable.storage')).toBe(false);
    expect(advice(without(planned, /^(stove|sink|fridge)$/)).find((x) => x.rule === 'livable.storage')?.text ?? '').not.toContain('bins');
  });
  it('are asked for with the other places to keep things, until they are drawn', () => {
    const d = without(planned, /^pantry/);
    expect(advice(d).find((x) => x.rule === 'livable.storage')!.text).toContain('trash and recycling bins');
    const add = { id: 'bins', levelId: 'ground', kind: 'furniture', type: 'trashBins', cx: 0, cy: -8000, rot: 0 } as FurnitureEntity;
    const e = { ...d, entities: { ...d.entities, bins: add } };
    expect(advice(e).find((x) => x.rule === 'livable.storage')!.text).not.toContain('bins');
    const v = validateDesign(JSON.parse(JSON.stringify(e)));
    expect(v.ok && v.design.entities.bins).toEqual(add);
  });
});

describe('the way to a toilet at night', () => {
  const text = (d: Design) => advice(d).find((x) => x.rule === 'livable.toilet-far')?.text;
  const second = Object.values(planned.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'toilet').find((e) => e.cy > 7000)!;
  it('is not through another bedroom, however near the toilet is in a straight line', () => {
    expect(text(planned)).toBeUndefined();
    const entities = Object.fromEntries(Object.entries(planned.entities).filter(([id]) => id !== second.id));
    expect(text({ ...planned, entities })).toMatch(/^From (Bedroom 3, Bedroom 2|Bedroom 2, Bedroom 3) no toilet is reached without going outside or through another bedroom/);
  });
  it('is measured from doorway to doorway, round the courtyard and not over it', () => {
    const d = move(planned, second.id, { cx: 5500, cy: -9500 });
    expect(text(d)).toMatch(/^The nearest toilet is a walk of about \d+'-0" from Bedroom/);
    const f = designFacts(d);
    const bed = f.rooms.find((r) => r.name === 'Bedroom 3')!;
    const great = f.rooms.find((r) => r.kind === 'kitchen')!;
    const door = bed.openings.find((o) => o.passage && !o.outside)!.at;
    const end = { x: 5500, y: -9500 };
    const by = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
    const way = indoorWay(f, bed, bed.room.labelAt, great, end)!;
    expect(way).toBeCloseTo(by(bed.room.labelAt, door) + acrossRoom(great.room, door, end), 3);
    // the straight line from that door lies over the courtyard
    expect(way).toBeGreaterThan(by(bed.room.labelAt, door) + by(door, end) + 3000);
  });
});

describe('advice about a small home made to earn it', () => {
  /** bedroom, kitchen with a sofa, bathroom, one behind the other in one container */
  const row = (more?: (b: SampleBuilder) => void) => {
    const b = new SampleBuilder('Row', ['Ground'], new Date(0));
    b.box('a', 0, '40hc', 0, 0, 'A');
    const { minY, maxY } = b.ext('a');
    for (const x of [-2500, 2500]) b.wallDoor(b.wall(b.d.levels[0]!.id, x, minY, x, maxY), 1200, 'N', 762);
    b.furn('a', 'bedTwin', 0, 100, 100, true);
    b.furn('a', 'toilet', 0, 9500, 100, true);
    more?.(b);
    return b.d;
  };
  const at = (b: SampleBuilder, t: Parameters<SampleBuilder['furn']>[1], cx: number, cy: number, rot: 0 | 90 | 180 | 270 = 0) => {
    const id = b.furn('a', t, rot, 5000, 500, true) as unknown as string;
    Object.assign(b.d.entities[id]!, { cx, cy });
  };
  it('doors beside the stove and the sofa, and a home entered through the bedroom', () => {
    const d = row((b) => { at(b, 'stove', 1900, -700); at(b, 'sofa', -1200, 600, 180); b.opening('a', 'S', -4000, 'door'); });
    expect(rules(d)).toEqual(expect.arrayContaining(['bath-door', 'bedroom-door', 'entry']));
    const better = row((b) => { at(b, 'stove', 0, -700); b.opening('a', 'S', 0, 'door'); });
    for (const x of ['bath-door', 'bedroom-door', 'entry']) expect(rules(better)).not.toContain(x);
  });
  it('a bedroom reached only through the room with the machines; not where that room is lived in', () => {
    const middle = (sofa: boolean) => row((b) => { at(b, 'washer', 0, -700); at(b, 'dryer', 800, -700); if (sofa) at(b, 'sofa', 0, 700); b.opening('a', 'S', -1500, 'door'); });
    expect(rules(middle(false))).toContain('through-laundry');
    expect(rules(middle(true))).not.toContain('through-laundry');
    const met = (d: Design) => nearness(designFacts(d)).filter((x) => x.met === 0 && /reached only through/.test(x.text)).length;
    expect(met(middle(false))).toBe(met(middle(true)) + 1);
  });
  it('an open dishwasher and an open refrigerator that meet', () => {
    const kitchen = (cx: number) => row((b) => { at(b, 'stove', 1000, -700); at(b, 'sink', 0, -700); at(b, 'dishwasher', -800, -700, 180); at(b, 'fridge', cx, 700, 0); });
    const both = [kitchen(-800), kitchen(1500)].map((d) => rules(d).includes('appliance-doors'));
    expect(both).toEqual([true, false]);
  });
  it('a room door that swings to where the open oven or washer is', () => {
    // the outside door of the south wall swings in beside x = 0
    const home = (cx: number) => row((b) => { at(b, 'stove', cx, 600, 90); b.opening('a', 'S', 0, 'door'); });
    expect([home(-900), home(900)].map((d) => rules(d).includes('door-appliance'))).toEqual([true, false]);
  });
  it('a cabinet whose doors meet a table is named with it; with room before it nothing is said', () => {
    const at = (gapMm: number) => {
      const b = new SampleBuilder('Cabinet');
      b.box('a', 0, '40hc', 0, 0);
      b.opening('a', 'S', -4000, 'door');
      b.furn('a', 'closet', 0, 6000, 100);
      b.furn('a', 'bedQueen', 90, 1000, 200);
      const d = b.d;
      const c = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'closet')!;
      if (c.kind !== 'furniture') return d;
      const f = furnitureFront(c.type, c.rot);
      const far = (frontSize('closet').deepMm + FURNITURE_DEFS.bookshelf.depthMm) / 2 + gapMm;
      d.entities.x = { id: 'x', levelId: c.levelId, kind: 'furniture', type: 'bookshelf', cx: c.cx + f.x * far, cy: c.cy + f.y * far, rot: 0 };
      return d;
    };
    expect([at(250), at(900)].map((d) => rules(d).includes('cabinet-doors'))).toEqual([true, false]);
  });
  it('a table far from the stove', () => {
    const b = new SampleBuilder('Long', ['Ground'], new Date(0));
    b.box('a', 0, '40hc', 0, 0, 'A');
    at(b, 'stove', -5400, -700);
    at(b, 'diningTable4', 4800, 0);
    expect(rules(b.d)).toContain('dining-far');
    at(b, 'diningTable4', 0, 0);
    expect(rules(b.d)).not.toContain('dining-far');
  });
});

it('a kind of advice is put aside for the project, saved with it, and heard again', () => {
  const store = new EditorStore(without(planned, /^pantry/));
  expect(store.execute(setAdviceQuiet('livable.storage', true)).ok).toBe(true);
  expect(rules(store.doc)).not.toContain('storage');
  const v = validateDesign(JSON.parse(JSON.stringify(store.doc)));
  expect(v.ok && v.design.quietAdvice).toEqual(['livable.storage']);
  // a problem cannot be put aside
  expect(store.execute(setAdviceQuiet('items.through', true)).ok).toBe(false);
  store.execute(setAdviceQuiet(null, false));
  expect(rules(store.doc)).toContain('storage');
  expect(store.doc.quietAdvice).toBeUndefined();
});
it('is in the whole check, apart from the problems', () => {
  const d = without(planned, /^pantry/);
  expect(findings(d, { takeoff: { records: [] } }).filter((x) => x.rule.startsWith('livable.')).every((x) => x.category === 'living' && x.source.verified === false)).toBe(true);
});
