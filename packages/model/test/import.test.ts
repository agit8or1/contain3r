import { describe, expect, it } from 'vitest';
import { importDesign, LIMITS, serializeDesign, type Design } from '../src/index.js';

const v2 = (items: unknown[], extra: Record<string, unknown> = {}) => ({
  version: 2,
  nextId: 50,
  floors: [{ name: 'Ground', elevation: 0, items }],
  ...extra,
});
const ok = (input: unknown) => {
  const r = importDesign(input);
  if (!r.ok) throw new Error('expected ok: ' + JSON.stringify(r.issues));
  return r;
};
const box = {
  id: 'i1',
  kind: 'container',
  type: '40hc',
  x: 0,
  y: 0,
  rotation: 0,
};

describe('importDesign — accepts valid files', () => {
  it('imports an original v2 Oasis file without issues and upgrades it to v3', () => {
    const r = ok(
      JSON.stringify(
        v2([
          box,
          {
            id: 'i2',
            kind: 'opening',
            type: 'door',
            parentId: 'i1',
            side: 'S',
            positionFt: 10,
          },
        ]),
      ),
    );
    expect(r.issues).toEqual([]);
    expect(r.design.version).toBe(3);
    expect(r.design.floors[0]!.items).toHaveLength(2);
    expect(r.design.allowances['container.40hc']).toMatchObject({
      rateCents: 650_000,
      source: 'legacy-placeholder',
    });
  });
  it('treats a missing version as v2', () => expect(ok({ floors: [{ name: 'G', items: [] }] }).design.version).toBe(3));
  it('fills default deck size when absent', () => {
    const r = ok(v2([{ id: 'd', kind: 'outdoor', type: 'deck', x: 0, y: 0 }]));
    expect(r.design.floors[0]!.items[0]).toMatchObject({
      widthFt: 12,
      lengthFt: 16,
      rotation: 0,
    });
  });
  it('strips unknown properties', () => {
    const r = ok(v2([{ ...box, onclick: 'alert(1)' }]));
    expect(r.design.floors[0]!.items[0]).not.toHaveProperty('onclick');
  });
  it('recomputes elevations instead of trusting the file', () => {
    const r = ok({
      version: 2,
      floors: [
        { name: 'G', elevation: 999, items: [{ ...box, type: '20std' }] },
        { name: 'U', elevation: -4, items: [] },
      ],
    });
    expect(r.design.floors.map((f) => f.elevation)).toEqual([0, 8.5]);
  });
});

describe('importDesign — rejects or repairs hostile and broken input (S-1, S-2)', () => {
  it('drops the XSS payload item from the audit (string widthFt)', () => {
    const evil = v2([
      {
        id: 'i1',
        kind: 'outdoor',
        type: 'deck',
        x: 0,
        y: 0,
        rotation: 0,
        widthFt: '"><img src=x onerror="window.__pwned=1">',
        lengthFt: 10,
      },
    ]);
    const r = ok(evil);
    expect(r.design.floors[0]!.items).toEqual([]);
    expect(r.issues[0]).toMatchObject({
      level: 'warning',
      path: 'floors[0].items[0]',
    });
  });
  it('drops ids that could break out of an attribute', () => {
    expect(ok(v2([{ ...box, id: 'a"] onmouseover="x' }])).design.floors[0]!.items).toEqual([]);
  });
  it('drops unknown item types but keeps the rest (audit: 45hc bricked the app)', () => {
    const r = ok(v2([{ ...box, id: 'bad', type: '45hc' }, box]));
    expect(r.design.floors[0]!.items.map((i) => i.id)).toEqual(['i1']);
    expect(r.issues).toHaveLength(1);
  });
  it('drops unknown kinds, non-objects and non-finite numbers', () => {
    const r = ok(v2([{ id: 'x', kind: 'spaceship' }, 42, null, { ...box, x: 'NaN' }, { ...box, id: 'big', x: 1e9 }]));
    expect(r.design.floors[0]!.items).toEqual([]);
    expect(r.issues).toHaveLength(5);
  });
  it('drops openings whose container is missing', () => {
    const r = ok(
      v2([
        {
          id: 'o',
          kind: 'opening',
          type: 'door',
          parentId: 'nope',
          side: 'N',
          positionFt: 3,
        },
      ]),
    );
    expect(r.design.floors[0]!.items).toEqual([]);
  });
  it('moves an off-wall opening back onto its wall (audit: window at 30 ft on an 8 ft end)', () => {
    const r = ok(
      v2([
        box,
        {
          id: 'o',
          kind: 'opening',
          type: 'window',
          parentId: 'i1',
          side: 'E',
          positionFt: 30,
        },
      ]),
    );
    expect(r.design.floors[0]!.items[1]).toMatchObject({ positionFt: 6.5 });
    expect(r.issues[0]!.message).toMatch(/moved onto its wall/);
  });
  it('an 8 ft picture window fits an 8 ft end wall exactly (centred)', () => {
    const r = ok(
      v2([
        { ...box, type: '20std' },
        {
          id: 'o',
          kind: 'opening',
          type: 'picWindow',
          parentId: 'i1',
          side: 'E',
          positionFt: 1,
        },
      ]),
    );
    expect(r.issues.some((i) => /wider than/.test(i.message))).toBe(false); // 8 ft window on 8 ft wall fits exactly
    const r2 = ok(
      v2([
        box,
        {
          id: 'o',
          kind: 'opening',
          type: 'picWindow',
          parentId: 'i1',
          side: 'W',
          positionFt: 4,
        },
      ]),
    );
    expect(r2.issues).toEqual([]);
  });
  it('snaps odd rotations with a warning; equivalent angles silently', () => {
    const r = ok(
      v2([
        { ...box, rotation: 100 },
        { ...box, id: 'i2', rotation: -90 },
        { ...box, id: 'i3', rotation: 360 },
      ]),
    );
    expect(r.design.floors[0]!.items.map((i) => ('rotation' in i ? i.rotation : null))).toEqual([90, 270, 0]);
    expect(r.issues).toHaveLength(1);
  });
  it('renames duplicate ids and keeps nextId ahead of every id', () => {
    const r = ok({
      version: 2,
      nextId: 2,
      floors: [
        {
          name: 'G',
          items: [box, { ...box, x: 50 }, { ...box, id: 'i77', x: 100 }],
        },
      ],
    });
    const ids = r.design.floors[0]!.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe('i78');
    expect(r.design.nextId).toBe(79);
  });
  it('sanitises floor names', () => {
    const r = ok({
      version: 2,
      floors: [{ name: '   ', items: [] }, { name: 'x'.repeat(500), items: [] }, 'junk'],
    });
    expect(r.design.floors.map((f) => f.name.length)).toEqual([6, LIMITS.maxNameLength, 7]);
  });
  it.each([
    ['not JSON', '{oops'],
    ['an array', '[]'],
    ['no floors', '{"version":2}'],
    ['empty floors', '{"floors":[]}'],
    ['a newer format', '{"version":4,"floors":[{}]}'],
    ['a nonsense version', '{"version":"x","floors":[{}]}'],
  ])('rejects %s', (_n, s) => expect(importDesign(s).ok).toBe(false));
  it('rejects oversized input before parsing', () => {
    expect(importDesign(' '.repeat(LIMITS.maxBytes + 1)).ok).toBe(false);
  });
  it('rejects too many floors', () => {
    expect(
      importDesign({
        floors: Array.from({ length: LIMITS.maxFloors + 1 }, () => ({
          items: [],
        })),
      }).ok,
    ).toBe(false);
  });
});

describe('allowances in files', () => {
  it('keeps valid user rates, ignores invalid and unknown ones', () => {
    const r = ok(
      v2([], {
        version: 3,
        allowances: {
          'container.40hc': {
            rateCents: 712_345,
            source: 'user',
            updatedAt: '2026-12-12T00:00:00Z',
          },
          'opening.door': { rateCents: -5, source: 'user' },
          'made.up': { rateCents: 1, source: 'user' },
        },
      }),
    );
    expect(r.design.allowances['container.40hc']).toMatchObject({
      rateCents: 712_345,
      source: 'user',
    });
    expect(r.design.allowances['opening.door']!.rateCents).toBe(80_000);
    expect(r.issues).toHaveLength(2);
  });
});

describe('serializeDesign round trip', () => {
  it('import(serialize(d)) reproduces d with no issues', () => {
    const d: Design = ok(
      v2([
        box,
        {
          id: 'i2',
          kind: 'wall',
          type: 'interior',
          x1: 0,
          y1: 0,
          x2: 4,
          y2: 0,
        },
      ]),
    ).design;
    d.allowances['outdoor.deck']!.rateCents = 1234;
    d.allowances['outdoor.deck']!.source = 'user';
    const again = ok(serializeDesign(d));
    expect(again.issues).toEqual([]);
    expect(again.design).toEqual(d);
  });
});
