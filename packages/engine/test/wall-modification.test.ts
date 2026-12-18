/**
 * Wall modification (construction estimating directive 2026-12-18 §2, §3, §19): partial
 * shared-wall removals through both steel walls, openings in shared walls as interior passages,
 * and the full removal kept as before. Worked by hand in the comments. 1 ft = 304.8 mm.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type JoinRemoval } from '@contain3r/model/v4';
import { brokenJoins, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, interiorSize, type QuantityRecord } from '../src/index.js';

const FT = 304.8;
const NOW = new Date('2026-12-18T12:00:00Z');

/** Two 40′ high cubes side by side (sharing a 40 ft long wall at y = 1,219), optionally joined. */
function pair(join: false | true | JoinRemoval): Design {
  const d = emptyDesign('pair', NOW);
  d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  if (join) d.entities.j = { id: 'j', kind: 'join', levelId: 'ground', a: 'a', b: 'b', status: 'preliminary-engineering', ...(join === true ? {} : { removal: join }) };
  return d;
}
const items = (d: Design, key: string): QuantityRecord[] => computeTakeoffV2(d).records.filter((r) => r.itemKey === key);
const sum = (d: Design, key: string) => items(d, key).reduce((t, r) => t + (r.required ?? 0), 0);

// a 12 × 8 ft passage, 3,000 mm along the shared wall, from the floor
const PASSAGE: JoinRemoval = { offsetMm: 3000, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT };

describe('§19: a 12 × 8 ft opening through two facing steel walls', () => {
  const d = pair(PASSAGE);

  it('192 sf of steel removed: 12 × 8 in each of the two walls', () => {
    expect(items(d, 'container.panel-removed').map((r) => r.required)).toEqual([192]);
  });

  it('80 lf of cutting: all four edges of both walls, 2 × 2 × (12 + 8)', () => {
    expect(items(d, 'steel.cut-perimeter').map((r) => r.required)).toEqual([80]);
  });

  it('one logical interior passage: the two containers are one space', () => {
    expect(detectSpaces(d).map((s) => s.containerIds)).toEqual([['a', 'b']]);
  });

  it('no reduction of the exterior walls: the skin (and the exterior insulation it carries) is the same as without the passage', () => {
    expect(sum(d, 'container.skin-walls')).toBeCloseTo(sum(pair(false), 'container.skin-walls'), 9);
  });

  it('no weld length is assumed: no welding line exists (welds come from connection details)', () => {
    expect(computeTakeoffV2(d).records.filter((r) => r.itemKey.startsWith('weld'))).toEqual([]);
  });

  it('the beam spans the opening plus bearings; posts are the opening height (preliminary engineering)', () => {
    // 12 + 2 × 6 in = 13 ft; posts 2 × 8 = 16 ft
    expect(items(d, 'steel.removal-beam').map((r) => [r.required, r.confidence])).toEqual([[13, 'preliminary-engineering']]);
    expect(items(d, 'steel.removal-post').map((r) => r.required)).toEqual([16]);
  });

  it('only the opening comes out of each interior wall: board loses 2 × 96 sf against no removal, and the baseboard 2 × 12 ft', () => {
    // required quantities, before waste
    expect(sum(pair(false), 'drywall.gypsum-board') - sum(d, 'drywall.gypsum-board')).toBeCloseTo(2 * 96, 6);
    expect(sum(pair(false), 'trim.baseboard') - sum(d, 'trim.baseboard')).toBeCloseTo(2 * 12, 6);
  });
});

describe('partial and full removals', () => {
  it('a removal above the floor (a pass-through at 3 ft, 2 ft high) leaves the baseboard and floor run', () => {
    const d = pair({ offsetMm: 3000, widthMm: 4 * FT, sillMm: 3 * FT, headMm: 5 * FT });
    // 4 × 2 ft in each wall = 16 sf; cut 2 × 2 × (4 + 2) = 24 lf
    expect(sum(d, 'container.panel-removed')).toBeCloseTo(16, 9);
    expect(sum(d, 'steel.cut-perimeter')).toBeCloseTo(24, 9);
    expect(sum(d, 'trim.baseboard')).toBe(sum(pair(false), 'trim.baseboard'));
  });

  it('a join without a removal still removes the whole shared wall (files before 0.10): La + Lb inside each box, floor to ceiling', () => {
    const d = pair(true);
    const r = items(d, 'container.panel-removed')[0]!;
    const c = d.entities.a!;
    if (c.kind !== 'container') throw new Error('container expected');
    expect(r.inputs.Hr!.value * FT).toBeCloseTo(interiorSize(c).H, 6);
    expect(r.inputs.La!.value).toBeCloseTo(12032 / FT, 6); // 40hc interior length
    expect(r.required).toBeCloseTo(2 * (12032 / FT) * r.inputs.Hr!.value, 6);
  });

  it('a removal off the shared wall is a gap, the join is listed as broken, and nothing is quantified for it', () => {
    const d = pair({ offsetMm: 13000, widthMm: 1000, sillMm: 0, headMm: 2000 });
    const recs = computeTakeoffV2(d).records.filter((r) => r.subject.kind === 'join');
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.required === null && /no longer lies on the shared wall/.test(r.gap ?? ''))).toBe(true);
    expect(brokenJoins(d).map((j) => j.id)).toEqual(['j']);
    // and the containers' walls are not reduced
    expect(sum(d, 'drywall.gypsum-board')).toBe(sum(pair(false), 'drywall.gypsum-board'));
  });

  it('a removal wider than the shared wall is clipped to it', () => {
    const d = pair({ offsetMm: 11000, widthMm: 5000, sillMm: 0, headMm: 8 * FT });
    // 12,192 − 11,000 = 1,192 mm of external face; inside each box the interior ends 80 mm short (12,032 interior)
    const r = items(d, 'steel.removal-beam')[0]!;
    expect(r.inputs.Lr!.value * FT).toBeCloseTo(1192, 6);
  });
});

describe('openings in a wall shared with a touching container (no join)', () => {
  const door = (d: Design) => {
    // a 3 ft door in a's north... a's +y side is the shared one: side 'S' in world terms faces +y
    d.entities.o = { id: 'o', kind: 'opening', levelId: 'ground', type: 'door', hostId: 'a', side: 'S', offsetMm: 6000, widthMm: 3 * FT, heightMm: 2032, sillMm: 0 };
    return d;
  };

  it('is an interior passage: both steel walls cut, no exterior trim or flashing, the skin not reduced', () => {
    const d = door(pair(false));
    const removed = items(d, 'container.panel-removed')[0]!;
    expect(removed.inputs.panels!.value).toBe(2);
    expect(removed.required).toBeCloseTo(2 * 3 * (2032 / FT), 6);
    expect(items(d, 'trim.exterior')).toEqual([]);
    expect(items(d, 'flashing.tape')).toEqual([]);
    expect(sum(d, 'container.skin-walls')).toBeCloseTo(sum(pair(false), 'container.skin-walls'), 9);
  });

  it('the same door on an outside wall is exterior: one wall, exterior trim, skin reduced by its area', () => {
    const d = pair(false);
    d.entities.o = { id: 'o', kind: 'opening', levelId: 'ground', type: 'door', hostId: 'a', side: 'N', offsetMm: 6000, widthMm: 3 * FT, heightMm: 2032, sillMm: 0 };
    expect(items(d, 'container.panel-removed')[0]!.inputs.panels!.value).toBe(1);
    expect(items(d, 'trim.exterior')).toHaveLength(1);
    expect(sum(pair(false), 'container.skin-walls') - sum(d, 'container.skin-walls')).toBeCloseTo((3 * 2032) / FT, 6);
  });

  it('moving the neighbour away makes it exterior again (incremental recompute follows the neighbour)', () => {
    const d = door(pair(false));
    const b = d.entities.b!;
    if (b.kind === 'container') b.cy += 3000;
    expect(items(d, 'container.panel-removed')[0]!.inputs.panels!.value).toBe(1);
  });
});
