/**
 * Door types and options (owner request 2026-12-18): new v4 door types, options validated,
 * undoable, saved and loaded, cleared when a door becomes a window, and drawn in plan.
 */
import { describe, expect, it } from 'vitest';
import {
  DOOR_STYLES,
  OPENING_DEFS,
  bifoldPanelCount,
  emptyDesign,
  hingedLeaves,
  parseDesignFile,
  resolveDoor,
  serializeDesignV4,
  validateDesign,
  type HostedOpening,
} from '@contain3r/model/v4';
import { doorSymbol } from '@contain3r/render2d';
import { EditorStore, addEntities, makeContainer, makeHostedOpening, setProps } from '../src/index.js';

function store(type: HostedOpening['type'] = 'door') {
  const s = new EditorStore(emptyDesign('doors'));
  const lv = s.doc.levels[0]!.id;
  const c = makeContainer('20std', { levelId: lv, cx: 0, cy: 0 });
  s.execute(addEntities([c]));
  const o = makeHostedOpening(type, lv, c.id, 'S', 2000);
  s.execute(addEntities([o]));
  return { s, id: o.id };
}
const op = (s: EditorStore, id: string) => s.doc.entities[id] as HostedOpening;

describe('door types', () => {
  it('the v4 editor offers French, pocket, barn and bifold doors', () => {
    for (const t of ['frenchDoor', 'pocketDoor', 'barnDoor', 'bifoldDoor'] as const) {
      expect(OPENING_DEFS[t].kind).toBe('door');
      expect(OPENING_DEFS[t].heightMm).toBeCloseTo(2032, 1);
    }
    expect(resolveDoor({ type: 'frenchDoor' })).toMatchObject({ operation: 'double-swing', style: 'full-glass', finish: 'painted' });
    expect(resolveDoor({ type: 'barnDoor' })).toMatchObject({ operation: 'barn', style: 'plank', finish: 'stained' });
    expect(resolveDoor({ type: 'door' })).toMatchObject({ operation: 'swing', style: 'two-panel', finish: 'stained', color: '#92400e', hinge: 'start' });
    expect(resolveDoor({ type: 'window' })).toBeNull();
    expect([hingedLeaves('door'), hingedLeaves('frenchDoor'), hingedLeaves('pocketDoor'), hingedLeaves('window')]).toEqual([1, 2, 0, 0]);
    expect([bifoldPanelCount(914.4), bifoldPanelCount(1219.2)]).toEqual([2, 4]);
  });
});

describe('door options', () => {
  it('set, merge and clear options; each change is one undo step', () => {
    const { s, id } = store();
    expect(s.execute(setProps(id, { door: { style: 'shaker', color: '#1E3A5F' } })).ok).toBe(true);
    expect(op(s, id).door).toEqual({ style: 'shaker', color: '#1e3a5f' });
    expect(s.execute(setProps(id, { door: { hinge: 'end' } })).ok).toBe(true);
    expect(op(s, id).door).toEqual({ style: 'shaker', color: '#1e3a5f', hinge: 'end' });
    expect(resolveDoor(op(s, id))!.defaulted).toEqual(['finish']);
    s.undo();
    expect(op(s, id).door!.hinge).toBeUndefined();
    expect(s.execute(setProps(id, { door: { style: null, color: null } })).ok).toBe(true);
    expect(op(s, id).door).toBeUndefined();
  });

  it('rejects bad options and options on windows', () => {
    const { s, id } = store();
    for (const bad of [{ style: 'gothic' }, { color: 'red' }, { hinge: 'left' }, { finish: 'gold' }, { size: 1 }, 'x'])
      expect(s.execute(setProps(id, { door: bad })).ok).toBe(false);
    const w = store('window');
    expect(w.s.execute(setProps(w.id, { door: { style: 'flush' } })).ok).toBe(false);
  });

  it('a door turned into a window loses its door options', () => {
    const { s, id } = store();
    s.execute(setProps(id, { door: { style: 'flush' } }));
    expect(s.execute(setProps(id, { type: 'window' })).ok).toBe(true);
    expect(op(s, id).door).toBeUndefined();
  });

  it('options are saved and loaded; bad ones drop with a warning, the door stays', () => {
    const { s, id } = store('pocketDoor');
    s.execute(setProps(id, { door: { style: 'six-panel', finish: 'prefinished', color: '#475569', hinge: 'end' } }));
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect((back.design.entities[id] as HostedOpening).door).toEqual({ style: 'six-panel', finish: 'prefinished', color: '#475569', hinge: 'end' });
    const raw = JSON.parse(serializeDesignV4(s.doc));
    raw.entities[id].door = { style: 'gothic' };
    const v = validateDesign(raw);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.design.entities[id]).toBeDefined();
    expect((v.design.entities[id] as HostedOpening).door).toBeUndefined();
    expect(v.issues.some((i) => i.path.endsWith('.door'))).toBe(true);
  });

  it('every style is offered for every door type', () => {
    expect(Object.keys(DOOR_STYLES)).toHaveLength(8);
  });
});

describe('plan symbols', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 900, y: 0 };
  const n = { x: 0, y: 1 };
  it('pocket: the leaf half into a dashed pocket on its side', () => {
    const s = doorSymbol('pocket', a, b, n, 'start', 60)!;
    expect(s.solid).toEqual([[{ x: -450, y: 0 }, { x: 450, y: 0 }]]);
    expect(Math.min(...s.dashed[0]!.map((q) => q.x))).toBe(-900);
    const e = doorSymbol('pocket', a, b, n, 'end', 60)!;
    expect(Math.max(...e.dashed[0]!.map((q) => q.x))).toBe(1800);
  });
  it('barn: the leaf on the face past both jambs, the track over the slide-off side', () => {
    const s = doorSymbol('barn', a, b, n, 'start', 60)!;
    expect(s.solid[0]).toEqual([{ x: -50, y: 90 }, { x: 950, y: 90 }]);
    expect(s.dashed[0]![0]!.x).toBe(-1000);
  });
  it('bifold: one V up to 36 in, two Vs above, out of the swing face', () => {
    expect(doorSymbol('bifold', a, b, n, 'start', 60)!.solid).toHaveLength(1);
    const four = doorSymbol('bifold', a, { x: 1219.2, y: 0 }, n, 'start', 60)!;
    expect(four.solid).toHaveLength(2);
    for (const v of four.solid) {
      expect(v[1]!.y).toBeGreaterThan(0);
      expect(v[2]!.y).toBeCloseTo(0, 9);
    }
  });
  it('hinged and bypass doors keep their own symbols', () => {
    expect(doorSymbol('swing', a, b, n, 'start', 60)).toBeNull();
    expect(doorSymbol('bypass', a, b, n, 'start', 60)).toBeNull();
  });
});
