/**
 * Several removals in one shared wall and their conflicts (construction estimating directive
 * 2026-12-18 §2: multiple openings, retained intermediate sections, conflicting openings,
 * overlapping wall removals; §3: no duplicate quantities where openings overlap; §4: removed
 * corner posts, unsupported upper containers). Worked by hand in the comments. 1 ft = 304.8 mm.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type JoinRemoval } from '@contain3r/model/v4';
import { SpatialIndex, detectSpaces, freeSpanForRemoval, removalConflicts } from '@contain3r/geometry';
import { EditorStore, addWallRemoval, setProps } from '@contain3r/editor-core';
import { computeTakeoffV2, designWarnings, type QuantityRecord } from '../src/index.js';

const FT = 304.8;
const NOW = new Date('2026-12-18T12:00:00Z');

/**
 * Two 40′ high cubes side by side, sharing a 40 ft wall at y = 1,219 (x −6,096 … 6,096; each
 * interior 12,032 mm long, so 80 mm of corner post at each end), with one join per removal.
 */
function pair(...removals: (JoinRemoval | null)[]): Design {
  const d = emptyDesign('pair', NOW);
  d.levels = [
    { id: 'ground', name: 'Ground' },
    { id: 'up', name: 'Level 2' },
  ];
  d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  removals.forEach((r, i) => {
    const id = `j${i + 1}`;
    d.entities[id] = { id, kind: 'join', levelId: 'ground', a: 'a', b: 'b', status: 'preliminary-engineering', ...(r ? { removal: r } : {}) };
  });
  return d;
}
const records = (d: Design, key: string): QuantityRecord[] => computeTakeoffV2(d).records.filter((r) => r.itemKey === key);
/** required quantities rounded to 1e-9 (floating point of ft × ft) */
const req = (rs: QuantityRecord[]) => rs.map((r) => (r.required === null ? null : Math.round(r.required * 1e9) / 1e9));
const sum = (d: Design, key: string) => records(d, key).reduce((t, r) => t + (r.required ?? 0), 0);
const warnings = (d: Design) => {
  const i = new SpatialIndex();
  i.rebuild(d);
  return designWarnings(d, i);
};

// a 3 ft and a 4 ft opening, both floor to 7 ft, 1,000 and 6,000 mm along the shared wall
const R1: JoinRemoval = { offsetMm: 1000, widthMm: 3 * FT, sillMm: 0, headMm: 7 * FT };
const R2: JoinRemoval = { offsetMm: 6000, widthMm: 4 * FT, sillMm: 0, headMm: 7 * FT };

describe('two removals in one shared wall', () => {
  const d = pair(R1, R2);

  it('each removal is its own record: 2 walls × 3 × 7 = 42 sf and 2 × 4 × 7 = 56 sf of steel', () => {
    expect(req(records(d, 'container.panel-removed')).sort()).toEqual([42, 56]);
  });

  it('cut perimeter of both walls for each: 2 × 2 × (3 + 7) = 40 and 2 × 2 × (4 + 7) = 44 lf', () => {
    expect(req(records(d, 'steel.cut-perimeter')).sort()).toEqual([40, 44]);
  });

  it('each interior wall loses (3 + 4) × 7 = 49 sf of board and 7 ft of baseboard, in both containers', () => {
    expect(sum(pair(), 'drywall.gypsum-board') - sum(d, 'drywall.gypsum-board')).toBeCloseTo(2 * 49, 6);
    expect(sum(pair(), 'trim.baseboard') - sum(d, 'trim.baseboard')).toBeCloseTo(2 * 7, 6);
  });

  it('keeps the wall between them, a retained intermediate section: 6,000 − (1,000 + 914.4) = 4,085.6 mm = 13.40 ft', () => {
    const t = computeTakeoffV2(d);
    const first = t.records.find((r) => r.itemKey === 'container.panel-removed' && r.subject.id === 'j1')!;
    expect(first.assumptions.join(' ')).toContain('Keeps 13.40 ft of the shared wall between this removal and the next one');
  });

  it('the two containers are one space; nothing conflicts', () => {
    expect(detectSpaces(d).map((s) => s.containerIds)).toEqual([['a', 'b']]);
    expect(removalConflicts(d)).toEqual([]);
  });
});

describe('overlapping removals never count the same steel twice', () => {
  // R3 starts 2 ft into R4: 4 ft each, union 6 ft
  const R4: JoinRemoval = { offsetMm: 1000, widthMm: 4 * FT, sillMm: 0, headMm: 7 * FT };
  const R3: JoinRemoval = { offsetMm: 1000 + 2 * FT, widthMm: 4 * FT, sillMm: 0, headMm: 7 * FT };
  const d = pair(R4, R3);

  it('the later removal (by id) gets a gap, not quantities: only j1 prices steel (2 × 4 × 7 = 56 sf)', () => {
    const rs = records(d, 'container.panel-removed');
    expect(rs.map((r, i) => [r.subject.id, req(rs)[i]])).toEqual([
      ['j1', 56],
      ['j2', null],
    ]);
    const gaps = computeTakeoffV2(d).records.filter((r) => r.subject.id === 'j2');
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.every((r) => r.required === null && r.gap?.includes('overlaps another removal'))).toBe(true);
  });

  it('the interior walls lose the union, 6 × 7 = 42 sf each, not 4 × 7 + 4 × 7 = 56', () => {
    expect(sum(pair(), 'drywall.gypsum-board') - sum(d, 'drywall.gypsum-board')).toBeCloseTo(2 * 42, 6);
    expect(sum(pair(), 'trim.baseboard') - sum(d, 'trim.baseboard')).toBeCloseTo(2 * 6, 6);
  });

  it('is flagged as overlapping removals', () => {
    expect(warnings(d).filter((w) => w.code === 'removal-overlap').map((w) => w.ids.slice(0, 2))).toEqual([['j1', 'j2']]);
  });

  it('removals one above the other do not overlap (a 3 ft pass-through over a 2 ft low opening)', () => {
    const low: JoinRemoval = { offsetMm: 1000, widthMm: 4 * FT, sillMm: 0, headMm: 2 * FT };
    const high: JoinRemoval = { offsetMm: 1000, widthMm: 4 * FT, sillMm: 3 * FT, headMm: 6 * FT };
    expect(removalConflicts(pair(low, high)).filter((k) => k.kind === 'overlap')).toEqual([]);
  });

  it('a whole-wall removal overlaps any other removal in that wall', () => {
    expect(removalConflicts(pair(null, R1)).map((k) => k.kind)).toEqual(['overlap']);
  });
});

describe('conflicts with openings and the structure', () => {
  it('a door in a removal is flagged: the same steel cannot be both', () => {
    const d = pair({ offsetMm: 200, widthMm: 11000, sillMm: 0, headMm: 7 * FT });
    // a's shared wall at y = 1,219 is its S side
    d.entities.o = { id: 'o', kind: 'opening', levelId: 'ground', type: 'door', hostId: 'a', side: 'S', offsetMm: 3000, widthMm: 914, heightMm: 2032, sillMm: 0 };
    const w = warnings(d).filter((x) => x.code === 'opening-in-removal');
    expect(w.map((x) => x.ids.slice(0, 2))).toEqual([['o', 'j1']]);
  });

  it('a door beside the removal is not in it, and is reported as an interior passage (info), not as blocked', () => {
    const d = pair({ offsetMm: 500, widthMm: 1000, sillMm: 0, headMm: 7 * FT }); // x −5,596 … −4,596
    d.entities.o = { id: 'o', kind: 'opening', levelId: 'ground', type: 'door', hostId: 'a', side: 'S', offsetMm: 3000, widthMm: 914, heightMm: 2032, sillMm: 0 };
    const w = warnings(d);
    expect(w.filter((x) => x.code === 'opening-in-removal')).toEqual([]);
    expect(w.filter((x) => x.code === 'opening-blocked')).toEqual([]);
    expect(w.filter((x) => x.code === 'opening-shared-wall').map((x) => [x.ids[0], x.severity])).toEqual([['o', 'info']]);
  });

  it('a removal from the very start of the wall reaches into both corner posts (80 mm each side of the interior); 100 mm in does not', () => {
    const at0 = warnings(pair({ offsetMm: 0, widthMm: 1000, sillMm: 0, headMm: 7 * FT })).filter((x) => x.code === 'removal-corner-post');
    expect(at0.map((x) => x.ids[1]).sort()).toEqual(['a', 'b']);
    expect(at0.every((x) => x.engineering)).toBe(true);
    expect(warnings(pair({ offsetMm: 100, widthMm: 1000, sillMm: 0, headMm: 7 * FT })).filter((x) => x.code === 'removal-corner-post')).toEqual([]);
  });

  it('the whole-wall removal is taken as between the corner posts: no corner-post flag', () => {
    expect(warnings(pair(null)).filter((x) => x.code === 'removal-corner-post')).toEqual([]);
  });

  it('a container on the level above, standing over the removed span, is flagged for engineering; one beside it is not', () => {
    const d = pair(R1); // x −5,096 … −4,181.6
    d.entities.u = { id: 'u', kind: 'container', levelId: 'up', spec: '20std', cx: -4000, cy: 1219, rot: 0 };
    const w = warnings(d).filter((x) => x.code === 'removal-load-above');
    expect(w.map((x) => x.ids)).toEqual([['j1', 'u']]);
    expect(w[0]!.engineering).toBe(true);
    d.entities.u = { ...d.entities.u, cx: 3500 } as Design['entities'][string]; // x 452 … 6,548
    expect(warnings(d).filter((x) => x.code === 'removal-load-above')).toEqual([]);
  });
});

describe('adding a removal beside another', () => {
  it('takes the largest free span clear of the corner posts, centred, with the same sill and head', () => {
    // free: −6,016 … −5,096 (920), −4,181.6 … 6,016 (10,197.6): new 914 mm centred in the second
    const d = pair(R1);
    expect(freeSpanForRemoval(d, d.entities.a as never, d.entities.b as never)).toEqual({ offsetMm: 6096 - 4181.6, widthMm: 10197.6 });
    const s = new EditorStore(d);
    const out: { id?: string } = {};
    expect(s.execute(addWallRemoval('j1', 914, out)).ok).toBe(true);
    const j = s.doc.entities[out.id!]!;
    expect(j.kind === 'join' && j.removal).toEqual({ offsetMm: 6096 - 4181.6 + (10197.6 - 914) / 2, widthMm: 914, sillMm: 0, headMm: 7 * FT });
    expect(removalConflicts(s.doc)).toEqual([]);
  });

  it('is refused on a whole-wall removal; making a removal the whole wall is refused while others share it', () => {
    expect(new EditorStore(pair(null)).execute(addWallRemoval('j1')).ok).toBe(false);
    const s = new EditorStore(pair(R1, R2));
    expect(s.execute(setProps('j1', { removal: null })).ok).toBe(false);
  });
});
