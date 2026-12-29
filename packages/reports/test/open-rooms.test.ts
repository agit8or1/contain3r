/** Halls and places inside open rooms, in the plans and the code check (directive 2026-12-27, phase 5). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { USE_LABELS, computeTakeoffV2, designSnapshot } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { validateDesign, wizardDesign, type Design, type SpaceUse } from '@contain3r/model/v4';
import { buildPlans, codeCheck, editionFor } from '../src/index.js';

const v = validateDesign(JSON.parse(readFileSync(new URL('./fixtures/reference-pinwheel.json', import.meta.url), 'utf8')));
const d = (v as { design: Design }).design;

describe('open rooms', () => {
  it('the halls round the courtyard are found and measured past the furniture', () => {
    const great = designSnapshot(d).rooms.find((r) => r.name === 'Great room')!;
    const halls = great.floor!.halls;
    expect(halls.length).toBeGreaterThanOrEqual(3);
    expect(new Set(halls.map((h) => h.name)).size).toBe(halls.length);
    expect(Math.min(...halls.map((h) => h.widthMm))).toBeLessThan(1400);
    expect(new Set(great.floor!.zones.map((z) => z.use))).toEqual(new Set(['kitchen', 'dining', 'living']));
    const f = great.floor!;
    expect([...f.zones, ...f.halls].reduce((t, p) => t + p.areaMm2, 0) + f.openMm2 + f.cornersMm2 + f.otherMm2).toBeCloseTo(great.finished!.areaMm2, -2);
  });
  it('the code check no longer says there is no hallway', () => {
    const row = codeCheck(d, editionFor('2027-01-05')).find((x) => x.rule.id === 'hall')!;
    expect(row.measured.length).toBeGreaterThanOrEqual(3);
    expect(row.measured[0]!.text).toMatch(/^(Entry hall|Hall \d) in Great room, past the furniture: /);
    // a draft rule still gives no result
    expect(row.result).not.toBe('meets');
  });
  it('bedrooms and bathrooms have no halls; the room the stairs arrive in is a landing', () => {
    const s = designSnapshot(wizardDesign({ bedrooms: 4, bathrooms: 3, storeys: 2 }, new Date(0)));
    for (const r of s.rooms) if (r.use === 'bedroom' || r.use === 'bathroom') expect(r.floor!.halls, r.name).toEqual([]);
    expect(s.rooms.filter((r) => r.use === 'circulation').map((r) => [r.name.replace(/ \(.*/, ''), r.basis])).toEqual([['Landing', 'inferred']]);
    expect(s.rooms.some((r) => r.name === 'Room')).toBe(false);
  });
  it('a toilet room without a bath or shower is a half bathroom', () => {
    const bath = designSnapshot(d).rooms.find((r) => r.name === 'Bathroom 1')!;
    const entities = Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'furniture' && bath.furniture.some((f) => f.id === e.id) && /^(bathtub|shower)/i.test(e.type))));
    const names = designSnapshot({ ...d, entities }).rooms.map((r) => r.name);
    expect(names).toContain('Half bathroom');
    expect(names).toContain('Bathroom');
  });
  it('every use a person can choose names the room, in the drawing data and in the plans', () => {
    const bed = designSnapshot(d).rooms.find((r) => r.use === 'bedroom')!;
    for (const [use, label] of Object.entries(USE_LABELS) as [SpaceUse, string][]) {
      if (use === 'unassigned') continue;
      const next: Design = { ...d, spaces: { ...d.spaces, [bed.key]: { use } } };
      const r = designSnapshot(next).rooms.find((x) => x.key === bed.key)!;
      expect(r.use, use).toBe(use);
      // the second of a kind has a number, and the largest bedroom a name of its own
      expect(r.name, use).toMatch(use === 'bedroom' ? /bedroom/i : new RegExp(`^${label}( \\d+)?$`));
      const sheet = buildPlans({ project: { name: 'x', revision: 1, appVersion: 'test' }, at: new Date(0), doc: next, takeoff: computeTakeoffV2(next), rooms: detectRooms(next, detectSpaces(next)).rooms, parts: ['plans'] });
      // a long name may stand in two lines
      expect([...sheet.sheets.values()].flatMap((q) => q.prims.flatMap((t) => (t.t === 'text' ? [t.text] : []))).join(' ').toLowerCase(), use).toContain(r.name.toLowerCase());
    }
  });
});
