/** Clear sizes and glass from a data sheet (directive 2026-12-27 part 2, section 14.20): used in place of the unit, for that unit only. */
import { describe, expect, it } from 'vitest';
import { clearOf, sampleDesign, validateDesign, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { EditorStore, setOpeningClear, setProps } from '@contain3r/editor-core';
import { FLORIDA_PACKS, codeCheck, ruleKey, ruleStamp } from '../src/checks/code.js';
import { clearDoor } from '../src/checks/accessible.js';
import { designFacts } from '../src/checks/facts.js';

const P = FLORIDA_PACKS[0]!;
const reviews = Object.fromEntries(P.rules.map((r) => [ruleKey(P, r), { by: 'Synthetic Reviewer', at: '2026-12-28', stamp: ruleStamp(r) }]));
const row = (d: Design, id: string) => codeCheck(d, P, reviews).find((r) => r.rule.id === id)!;
/** a home whose bedrooms have windows only, and those windows */
const home = () => {
  const d = structuredClone(sampleDesign('two-bedroom', new Date(0))!);
  const f = designFacts(d);
  const beds = f.rooms.filter((r) => r.sleeps);
  const windows = [...new Map(beds.flatMap((r) => r.openings.filter((o) => o.outside && o.o.type === 'window')).map((o) => [o.o.id, o.o])).values()];
  return { d, beds, windows };
};

describe('clear sizes', () => {
  it('settle the escape opening of a bedroom, either way', () => {
    const { d, windows } = home();
    expect(windows.length).toBeGreaterThan(0);
    const set = (w: number, h: number, from: number): Design => {
      const s = new EditorStore(structuredClone(d));
      for (const o of windows) {
        const r = s.execute(setOpeningClear(o.id, { widthMm: w, heightMm: h, fromMm: from, source: 'Data sheet 7' }));
        expect(r.ok, r.ok ? '' : r.error).toBe(true);
      }
      return s.doc;
    };
    const o = windows[0]!;
    const small = set(300, 300, 0);
    expect(row(small, 'escape-size').result).toBe('below');
    expect(row(small, 'escape-area').measured.some((m) => /clear, by its data sheet/.test(m.text))).toBe(true);
    // as large as the unit is: no longer left to the product
    const full = set(o.widthMm, o.heightMm, 0);
    expect(row(full, 'escape-size').measured.every((m) => !/not in the design/.test(m.text))).toBe(true);
    expect(['meets', 'confirm', 'below']).toContain(row(full, 'escape-size').result);
  });
  it('glass on record counts as glass', () => {
    const { d, beds } = home();
    const r = beds[0]!;
    const all = r.openings.filter((x) => x.outside && x.o.type !== 'cutout').map((x) => x.o);
    const s = new EditorStore(structuredClone(d));
    for (const o of all) expect(s.execute(setOpeningClear(o.id, { glassMm2: 1000, source: 'Sheet' })).ok).toBe(true);
    const m = row(s.doc, 'light').measured.find((x) => x.text.startsWith(`${r.name}:`))!;
    expect(m.text).toMatch(/by the data sheets/);
    expect(m.below).toBe(true);
  });
  it('a door’s clear width is used in place of the estimate, and only for the unit it was entered for', () => {
    const { d } = home();
    const door = Object.values(d.entities).find((e): e is OpeningEntity => e.kind === 'opening' && e.type === 'door')!;
    const s = new EditorStore(d);
    const guess = clearDoor(door);
    expect(s.execute(setOpeningClear(door.id, { widthMm: guess - 40, heightMm: 1900, source: 'Sheet' })).ok).toBe(true);
    const now = () => s.doc.entities[door.id] as OpeningEntity;
    expect(clearDoor(now())).toBe(guess - 40);
    const v = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(v.ok && (v.design.entities[door.id] as OpeningEntity).clear).toEqual(now().clear);
    expect(s.execute(setProps(door.id, { widthMm: door.widthMm - 50 }, 'x')).ok).toBe(true);
    expect(clearOf(now())).toBeNull();
    expect(s.execute(setOpeningClear(door.id, null)).ok).toBe(true);
    expect(now().clear).toBeUndefined();
  });
  it('sizes that cannot be are refused, and so are sizes from nowhere', () => {
    const { d, windows } = home();
    const s = new EditorStore(d);
    const o = windows[0]!;
    const no = (c: Parameters<typeof setOpeningClear>[1]) => expect(s.execute(setOpeningClear(o.id, c)).ok).toBe(false);
    no({ widthMm: o.widthMm + 1, heightMm: 100, source: 'x' });
    no({ widthMm: 300, heightMm: o.heightMm, fromMm: 100, source: 'x' });
    no({ widthMm: 300, source: 'x' });
    no({ widthMm: 300, heightMm: 300, source: ' ' });
    no({ glassMm2: o.widthMm * o.heightMm * 2, source: 'x' });
  });
});
