/** Rooms wanted near, joined or apart (directive of 2026-12-31, section 5). */
import { describe, expect, it } from 'vitest';
import { USUAL_RELATIONS, parseDesignFile, sampleDesign, serializeDesignV4, type Design, type RoomRelation } from '@contain3r/model/v4';
import { findings, relationResults } from '@contain3r/reports';
import { designFacts } from '../../reports/src/checks/facts.js';
import { relationGivenUp } from '../../reports/src/checks/relations.js';
import { EditorStore, setRoomRelations } from '../src/index.js';

const home = (id = 'two-bedroom') => sampleDesign(id)!;
const rel = (a: RoomRelation['a'], want: RoomRelation['want'], b: RoomRelation['b'], must = false): RoomRelation => ({ a, b, want, must });
const look = (d: Design, r: RoomRelation) => relationResults(designFacts({ ...d, roomRelations: [r] }))[0]!;
const mine = (d: Design) => findings(d).filter((x) => x.rule.startsWith('relations.'));

/** two rooms in one 40 ft box, with a wall between them, and a third box far away */
function row(): Design {
  const d = structuredClone(home());
  const L = d.levels[0]!.id;
  const at = { levelId: L };
  d.entities = {
    a: { id: 'a', kind: 'container', ...at, spec: '40hc', cx: 0, cy: 0, rot: 0 },
    b: { id: 'b', kind: 'container', ...at, spec: '40hc', cx: 0, cy: 9000, rot: 0 },
    w: { id: 'w', kind: 'wall', ...at, type: 'interior', x1: 0, y1: -1219, x2: 0, y2: 1219, thicknessMm: 114 },
    bed: { id: 'bed', kind: 'furniture', type: 'bedQueen', ...at, cx: -4000, cy: 0, rot: 0 },
    st: { id: 'st', kind: 'furniture', type: 'stove', ...at, cx: 4000, cy: 0, rot: 0 },
    tv: { id: 'tv', kind: 'furniture', type: 'washer', ...at, cx: 4000, cy: 9000, rot: 0 },
  } as never;
  return d;
}

describe('rooms beside each other', () => {
  it('nothing is checked until something is asked for', () => {
    expect(relationResults(designFacts(home()))).toEqual([]);
    expect(mine(home())).toEqual([]);
  });
  it('wall to wall is not apart; another building is', () => {
    const d = row();
    expect(designFacts(d).rooms).toHaveLength(3);
    expect(look(d, rel('primary', 'apart', 'kitchen'))).toMatchObject({ state: 'not-met', text: expect.stringContaining('wall to wall') });
    expect(look(d, rel('primary', 'apart', 'laundry')).state).toBe('met');
    expect(look(d, rel('primary', 'near', 'kitchen'))).toMatchObject({ state: 'not-met', text: expect.stringContaining('no way indoors') });
    expect(look(d, rel('kitchen', 'door', 'primary')).state).toBe('not-met');
  });
  it('a room this home does not have is said, and is no fault', () => {
    const r = look(row(), rel('kitchen', 'near', 'pantry', true));
    expect(r).toMatchObject({ state: 'no-room', text: expect.stringContaining('the pantry') });
    expect(mine({ ...row(), roomRelations: [rel('kitchen', 'near', 'pantry', true)] })).toEqual([]);
  });
  it('the same answer whichever room is named first', () => {
    for (const id of ['two-bedroom', 'courtyard', 'pinwheel-eight', 'townhouse']) for (const u of USUAL_RELATIONS)
      expect(look(home(id), u).state, `${id} ${u.a} ${u.b}`).toBe(look(home(id), { ...u, a: u.b, b: u.a }).state);
  });
  it('a bathroom of its own beside the bedroom is never a fault', () => {
    let seen = 0;
    for (const id of ['two-bedroom', 'courtyard', 'pinwheel-eight']) {
      const d = home(id);
      const f = designFacts(d);
      const r = look(d, rel('primary', 'apart', 'bathroom'));
      const own = f.rooms.filter((x) => x.kind === 'bathroom' && x.openings.filter((o) => o.passage && !o.outside).every((o) => [o.a, o.b].some((y) => f.rooms.find((q) => q.room === y)?.kind === 'bedroom')));
      if (own.length) seen++;
      for (const x of own) if (r.state === 'not-met') expect(r.rooms.map((q) => q.room.key)).not.toContain(x.room.key);
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('a requirement is a warning, a preference a note', () => {
    const of = (must: boolean) => mine({ ...row(), roomRelations: [rel('primary', 'apart', 'kitchen', must)] });
    expect(of(true)).toEqual([expect.objectContaining({ rule: 'relations.required', severity: 'warning', text: expect.stringMatching(/^You require: the primary bedroom not wall to wall with the kitchen\./) })]);
    expect(of(false)).toEqual([expect.objectContaining({ rule: 'relations.preferred', severity: 'info' })]);
  });
  it('another plan may not give up a requirement that is met now', () => {
    const now = { ...row(), roomRelations: [rel('primary', 'apart', 'laundry', true), rel('primary', 'apart', 'kitchen', true)] };
    const next = structuredClone(row());
    Object.assign(next.entities.tv!, { cy: 0, cx: 2500 });
    expect(relationGivenUp(designFacts(now), designFacts(next), now)).toContain('the laundry');
    expect(relationGivenUp(designFacts(now), designFacts(row()), now)).toBeNull();
  });
  it('is kept in the file and undone; what makes no sense is refused or left out by name', () => {
    const s = new EditorStore(home());
    expect(s.execute(setRoomRelations(USUAL_RELATIONS)).ok).toBe(true);
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.roomRelations).toEqual(USUAL_RELATIONS);
    for (const bad of [[rel('study', 'near', 'study')], [rel('study', 'apart', 'outside')], [rel('study', 'near', 'kitchen'), rel('kitchen', 'apart', 'study')]]) expect(s.execute(setRoomRelations(bad)).ok).toBe(false);
    const file = JSON.parse(serializeDesignV4(s.doc));
    (file.design ?? file).roomRelations = [rel('study', 'near', 'kitchen'), { a: 'constructor', b: 'kitchen', want: 'near', must: true }];
    const r = parseDesignFile(JSON.stringify(file));
    expect(r.ok && r.design.roomRelations).toEqual([rel('study', 'near', 'kitchen')]);
    expect(JSON.stringify(r)).toContain('roomRelations.1');
    s.execute(setRoomRelations([]));
    expect(s.doc.roomRelations).toBeUndefined();
  });
});
