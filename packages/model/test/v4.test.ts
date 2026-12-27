import * as fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  SCHEMA_ID,
  emptyDesign,
  formatArea,
  formatFtIn,
  formatLength,
  formatMetric,
  levelElevationsMm,
  newId,
  parseDesignFile,
  parseLength,
  serializeDesignV4,
  validateDesign,
  type ContainerEntity,
  type Design,
} from '../src/v4/index.js';

const FIX = resolve(process.cwd(), 'tests/fixtures/legacy');

describe('units: feet-inches formatting', () => {
  it.each([
    [0, `0'-0"`],
    [304.8, `1'-0"`],
    [25.4, `0'-1"`],
    [6058, `19'-10 1/2"`],
    [12192, `40'-0"`],
    [60579, `198'-9"`],
    [17.4625, `0'-0 11/16"`],
    [2438, `8'-0"`],
    [2387.6, `7'-10"`],
    [2896, `9'-6"`],
    [2591, `8'-6"`],
    [-457.2, `-1'-6"`],
    [304.8 - 0.1, `1'-0"`], // 11.996" rounds up and carries into feet
    [12.7, `0'-0 1/2"`],
  ])('%f mm → %s', (mm, s) => expect(formatFtIn(mm)).toBe(s));
  it('metric and area formats', () => {
    expect(formatMetric(2438)).toBe('2.438 m');
    expect(formatMetric(150)).toBe('150 mm');
    expect(formatLength(1000, 'metric')).toBe('1.000 m');
    expect(formatArea(92_903.04 * 100)).toBe('100 sq ft');
    expect(formatArea(2e6, 'metric')).toBe('2.00 m²');
    expect(formatFtIn(Number.NaN)).toBe('—');
  });
});

describe('units: parsing typed lengths', () => {
  it.each([
    [`12'6"`, 3810],
    [`12' 6"`, 3810],
    [`12'-6"`, 3810],
    [`12ft 6in`, 3810],
    [`6"`, 152.4],
    [`6 1/2"`, 165.1],
    [`3/4"`, 19.05],
    [`11/16"`, 17.4625],
    [`-0'-11/16"`, -17.4625],
    [`12.5'`, 3810],
    [`12.5`, 3810],
    [`3810mm`, 3810],
    [`381 cm`, 3810],
    [`3.81m`, 3810],
    [`-2'`, -609.6],
    [`19' 10 1/2"`, 6057.9],
    [`7′11″`, 2413],
  ])('%s → %f mm', (s, mm) => expect(parseLength(s)).toBeCloseTo(mm, 6));
  it('bare numbers follow the requested unit', () => {
    expect(parseLength('100', 'mm')).toBe(100);
    expect(parseLength('2', 'in')).toBeCloseTo(50.8);
    expect(parseLength('1.5', 'm')).toBe(1500);
  });
  it.each(['', 'abc', `12'x`, '1/0"', '--3', `5'6`])('rejects %j', (s) => expect(parseLength(s)).toBeNull());
  it('parse(format(x)) is within 1/32" of x', async () => {
    await fc.assert(
      fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), (mm) => Math.abs(parseLength(formatFtIn(mm))! - mm) <= 25.4 / 32 + 1e-6),
      { numRuns: 5000 },
    );
  });
});

describe('container specs (ISO 668 external dimensions)', () => {
  it('has the eight standard sizes with sourced dimensions', () => {
    expect(Object.keys(CONTAINER_SPECS).sort()).toEqual(['10hc', '10std', '20hc', '20std', '40hc', '40std', '45hc', '45std']);
    expect(CONTAINER_SPECS['20std'].external).toMatchObject({ lengthMm: 6058, widthMm: 2438, heightMm: 2591, status: 'standard' });
    expect(CONTAINER_SPECS['40hc'].external).toMatchObject({ lengthMm: 12192, heightMm: 2896 });
    expect(CONTAINER_SPECS['45hc'].external.lengthMm).toBe(13716);
    expect(CONTAINER_SPECS['10std'].external.lengthMm).toBe(2991);
    for (const s of Object.values(CONTAINER_SPECS)) {
      expect(s.interior.status).toBe('typical-unverified');
      expect(s.external.source).toMatch(/ISO 668/);
    }
  });
  it("ten 20' boxes end to end measure 198'-9\" to within 1/16\" (ROADMAP Phase 2 accuracy criterion)", () => {
    // ISO 668 gives 6058 mm (19'-10½" = 6057.9 mm, rounded), so the row is 60,580 mm = 198'-9.04".
    const row = 10 * CONTAINER_SPECS['20std'].external.lengthMm;
    expect(Math.abs(row - parseLength(`198'-9"`)!)).toBeLessThanOrEqual(25.4 / 16);
    expect(formatFtIn(row)).toBe(`198'-9 1/16"`);
  });
});

describe('ids', () => {
  it('are unique, valid and sortable by time', () => {
    const ids = Array.from({ length: 2000 }, () => newId());
    expect(new Set(ids).size).toBe(2000);
    for (const id of ids) expect(id).toMatch(/^[0-9A-Z]{26}$/);
    expect(newId(1000) < newId(2000)).toBe(true);
    const same = [newId(5000), newId(5000), newId(5000)];
    expect([...same].sort()).toEqual(same);
  });
});

function sample(): Design {
  const d = emptyDesign('Sample', new Date('2026-12-12T00:00:00Z'));
  const L = d.levels[0]!.id;
  d.entities = {
    c1: { id: 'c1', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 },
    o1: { id: 'o1', levelId: L, kind: 'opening', type: 'door', hostId: 'c1', side: 'S', offsetMm: 2000, widthMm: 914.4, heightMm: 2032, sillMm: 0 },
  };
  return d;
}

describe('validateDesign', () => {
  it('accepts a valid design unchanged', () => {
    const d = sample();
    const r = validateDesign(JSON.parse(serializeDesignV4(d)));
    expect(r.ok && r.issues).toEqual([]);
    expect(r.ok && r.design).toEqual(d);
  });
  it.each([
    [null, 'not a design'],
    [[], 'not a design'],
    [{ schema: 'x' }, 'not a Contain3r design'],
    [{ schema: SCHEMA_ID, schemaVersion: 99 }, 'newer version'],
    [{ schema: SCHEMA_ID, schemaVersion: 1 }, 'unsupported'],
  ])('rejects %j', (input, msg) => {
    const r = validateDesign(input);
    expect(r.ok).toBe(false);
    expect(r.issues.at(-1)!.message).toContain(msg);
  });
  it('drops bad entities individually and reports them', () => {
    const d = sample() as unknown as Record<string, unknown> & Design;
    const L = d.levels[0]!.id;
    const ents = d.entities as Record<string, unknown>;
    ents.bad1 = { id: 'bad1', levelId: L, kind: 'container', spec: '53hc', cx: 0, cy: 0, rot: 0 };
    ents.bad2 = { id: 'bad2', levelId: 'nolevel', kind: 'furniture', type: 'sofa', cx: 0, cy: 0, rot: 0 };
    ents.bad3 = { id: 'other', levelId: L, kind: 'furniture', type: 'sofa', cx: 0, cy: 0, rot: 0 };
    ents.bad4 = { id: 'bad4', levelId: L, kind: 'opening', type: 'door', hostId: 'nope', side: 'N', offsetMm: 0, widthMm: 900, heightMm: 2000, sillMm: 0 };
    ents.bad5 = { id: 'bad5', levelId: L, kind: 'wall', type: 'interior', x1: 0, y1: 0, x2: 1e12, y2: 0, thicknessMm: 100 };
    ents.bad6 = { id: 'bad6', levelId: L, kind: 'join', a: 'c1', b: 'c1', status: 'preliminary-engineering' };
    ents.bad7 = { id: 'bad7', levelId: L, kind: '<script>' };
    ents.bad8 = 'x';
    ents.bad9 = { id: 'bad9', levelId: L, kind: 'container', spec: 'custom', cx: 0, cy: 0, rot: 0 };
    ents['bad<10>'] = { id: 'bad<10>', levelId: L, kind: 'furniture', type: 'sofa', cx: 0, cy: 0, rot: 0 };
    const r = validateDesign(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.design.entities).sort()).toEqual(['c1', 'o1']);
    expect(r.issues).toHaveLength(10);
    expect(r.issues.every((i) => i.message.startsWith('removed'))).toBe(true);
  });
  it('snaps rotations, clamps openings and fills missing levels', () => {
    const d = sample();
    (d.entities.c1 as ContainerEntity).rot = 93 as never;
    (d.entities.o1 as { offsetMm: number }).offsetMm = 50_000;
    const r = validateDesign(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((r.design.entities.c1 as ContainerEntity).rot).toBe(90);
    expect((r.design.entities.o1 as { offsetMm: number }).offsetMm).toBeCloseTo(12192 - 914.4 / 2);
    const r2 = validateDesign({ ...d, levels: [], entities: {} });
    expect(r2.ok && r2.design.levels.map((l) => l.name)).toEqual(['Ground']);
  });
  it('keeps valid space tags and allowances, ignores invalid ones', () => {
    const d = { ...sample(), spaces: { c1: { use: 'kitchen', name: ' Kitchen ' }, x: { use: 'garage' } }, allowances: { 'container.40hc': { rateCents: 1, source: 'user' }, 'container.40std': { rateCents: -5, source: 'user' }, bogus: { rateCents: 1, source: 'user' } } };
    const r = validateDesign(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.design.spaces).toEqual({ c1: { use: 'kitchen', name: 'Kitchen' } });
    expect(r.design.allowances['container.40hc']).toMatchObject({ rateCents: 1, source: 'user' });
    expect(r.design.allowances['container.40std']!.source).toBe('market-average');
  });
  it('a file from before 2026-12-18: unsourced placeholder rates give way to the published averages, edited rates are kept', () => {
    const d = { ...sample(), allowances: { 'container.40hc': { rateCents: 650_000, source: 'legacy-placeholder' }, 'opening.door': { rateCents: 80_000, source: 'legacy-placeholder' }, 'container.20std': { rateCents: 300_000, source: 'user', updatedAt: '2026-12-01T00:00:00Z' } } };
    const r = validateDesign(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.design.allowances['container.40hc']).toMatchObject({ rateCents: 500_000, source: 'market-average' });
    expect(r.design.allowances['opening.door']).toMatchObject({ rateCents: 135_000, source: 'market-average' });
    expect(r.design.allowances['container.20std']).toMatchObject({ rateCents: 300_000, source: 'user' });
    expect(r.issues.find((i) => i.path === 'allowances')?.message).toMatch(/^2 unsourced placeholder rates .* replaced by published average prices/);
  });
  it('level elevations stack the tallest container of each level', () => {
    const d = sample();
    d.levels.push({ id: 'L2', name: 'Upper' }, { id: 'L3', name: 'Roof' });
    d.entities.u = { id: 'u', levelId: 'L2', kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0 };
    expect(levelElevationsMm(d)).toEqual([0, 2896, 2896 + 2591]);
  });
});

describe('design files: legacy import', () => {
  it('imports an Oasis v2 file with identical counts and preserved centres', () => {
    const r = parseDesignFile(readFileSync(resolve(FIX, 'demo-v2.json'), 'utf8'), { fileName: 'demo-v2.json' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.format).toBe('legacy-v2');
    const d = r.design;
    expect(d.name).toBe('demo-v2');
    expect(d.levels.map((l) => l.name)).toEqual(['Ground', '2nd Floor']);
    const kinds = Object.values(d.entities).map((e) => e.kind);
    expect(kinds.filter((k) => k === 'container')).toHaveLength(3);
    expect(kinds.filter((k) => k === 'opening')).toHaveLength(5);
    expect(kinds.filter((k) => k === 'wall')).toHaveLength(1);
    // legacy 40' HC at top-left (-20,-4) ft → centre (0,0)
    expect(d.entities.i1).toMatchObject({ kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 });
    // legacy 20' HC at (-20, 4) ft → centre (-10, 8) ft
    expect(d.entities.i2).toMatchObject({ cx: -3048, cy: 2438.4 });
    // sliding door at 20 ft along a 40 ft wall → middle of the ISO 40' wall
    expect(d.entities.i3).toMatchObject({ hostId: 'i1', side: 'S', offsetMm: 6096 });
    // door 10 ft along the 20 ft wall → middle of the 19'-10½" wall
    expect((d.entities.i6 as { offsetMm: number }).offsetMm).toBeCloseTo(3029);
    expect(d.entities.i7).toMatchObject({ kind: 'furniture', type: 'sofa' });
    expect((d.entities.i7 as { cx: number }).cx).toBeCloseTo((-18 + 3.5) * 304.8, 3);
    expect((d.entities.i7 as { cy: number }).cy).toBeCloseTo((-3 + 1.5) * 304.8, 3);
    expect(d.entities.i9).toMatchObject({ kind: 'outdoor', type: 'deck', widthMm: 38 * 304.8, depthMm: 8 * 304.8 });
    expect(d.provenance?.notes?.join(' ')).toMatch(/1½"/);
  });
  it('rejects a malicious file safely, keeping only valid items', () => {
    const r = parseDesignFile(readFileSync(resolve(FIX, 'evil.json'), 'utf8'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.design.entities)).toEqual(['i4']);
    expect(r.design.levels[0]!.name).toContain('<img'); // kept as text; the UI escapes it
  });
  it('round-trips v4 files and rejects non-designs', () => {
    const d = sample();
    const r = parseDesignFile(serializeDesignV4(d));
    expect(r.ok && r.format).toBe('contain3r-v4');
    expect(r.ok && r.design).toEqual(d);
    expect(parseDesignFile('nope').ok).toBe(false);
    expect(parseDesignFile('[]').ok).toBe(false);
    expect(parseDesignFile('{"a":1}').ok).toBe(false);
    expect(parseDesignFile(JSON.stringify({ floors: [] })).ok).toBe(false);
  });
  it('catalog sizes are the legacy sizes in millimetres', () => {
    expect(OPENING_DEFS.door.widthMm).toBe(914.4);
    expect(OPENING_DEFS.door.heightMm).toBe(2032);
    expect(FURNITURE_DEFS.bedQueen).toMatchObject({ widthMm: 1524, depthMm: 2042.2 });
  });
});
