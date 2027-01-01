/**
 * The corrections asked for on the reference floor plan (cost directive, section 25), measured on home C and on home F,
 * which is drawn to answer them. `UPDATE_PINWHEEL=1` writes docs/PINWHEEL-ROOM-CORRECTIONS.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { FURNITURE_DEFS, formatArea, formatLength, sampleDesign, type Design } from '@contain3r/model/v4';
import { about, planCost } from '../src/costs.js';
import { designFacts, type Facts, type RoomFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { homeCounts } from '../src/checks/counts.js';
import { steelImpact } from '../src/checks/steel.js';
import { spaceReport } from '../src/space/score.js';

const home = (id: string) => {
  const design = withHvac(withElectrical(sampleDesign(id, new Date(0))!));
  const facts = designFacts(design);
  const list = findings(design, { facts, takeoff: computeTakeoffV2(design) });
  return { design, facts, list, space: spaceReport(design, { facts, findings: list }) };
};
const c = home('pinwheel-eight-c');
const f = home('pinwheel-eight-f');
type Home = typeof c;

const room = (x: Facts, name: string): RoomFacts => x.rooms.find((r) => r.name === name)!;
/** the rooms behind the doors of a room */
const beside = (x: Facts, name: string) => {
  const mine = room(x, name).openings.filter((o) => o.passage && !o.outside).map((o) => o.o.id);
  return x.rooms.filter((r) => r.name !== name && r.openings.some((o) => mine.includes(o.o.id))).map((r) => r.name).sort();
};
/** the rooms one has to walk through from the great room */
const through = (x: Facts, name: string): string[] => {
  const seen = new Map<string, string[]>([['Great room', []]]);
  const queue = ['Great room'];
  for (let at = queue.shift(); at !== undefined; at = queue.shift())
    for (const n of beside(x, at)) if (!seen.has(n)) { seen.set(n, at === 'Great room' ? [] : [...seen.get(at)!, at]); queue.push(n); }
  return seen.get(name)!;
};
const pieces = (d: Design, re: RegExp) => Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' && re.test(e.type) ? [e] : []));
const shelf = (d: Design) => pieces(d, /^(closet|pantry|storageShelves)/).reduce((n, e) => n + FURNITURE_DEFS[e.type].widthMm, 0);
const closets = (x: Home) => room(x.facts, 'Primary bedroom').furniture.filter((e) => /^closet/.test(e.type)).length;
const yard = (x: Home) => x.facts.rooms.filter((r) => r.openings.some((o) => o.outside && o.o.type === 'slidingDoor')).map((r) => r.name).join(', ');
const said = (x: Home, re: RegExp) => x.list.filter((y) => y.severity !== 'professional' && re.test(y.rule)).length;
const walls = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'wall').length;

describe('the corrections of the reference floor plan', () => {
  it('keeps three bedrooms, two bathrooms and a half, the theater, the study and the containers', () => {
    expect(homeCounts(f.facts)).toEqual(homeCounts(c.facts));
    for (const n of ['Theater', 'Study', 'Half bathroom', 'Laundry']) expect(room(f.facts, n), n).toBeDefined();
    expect(steelImpact(f.design).share).toBeCloseTo(steelImpact(c.design).share, 2);
  });
  it('leads to the theater by the gallery, not through the study, and no room through a bedroom but its bathroom', () => {
    expect(through(c.facts, 'Theater')).toEqual(['Study']);
    expect(through(f.facts, 'Theater')).toEqual(['Hallway']);
    expect(through(f.facts, 'Laundry')).toEqual([]);
    expect(f.facts.rooms.filter((r) => through(f.facts, r.name).some((n) => /bedroom/i.test(n))).map((r) => r.name)).toEqual(['Bathroom 2']);
  });
  it('has more to put things in and brings no new problem', () => {
    expect(shelf(f.design)).toBeGreaterThan(shelf(c.design));
    expect(closets(f)).toBe(closets(c) + 1);
    const bad = (x: Home) => x.list.filter((y) => y.severity === 'critical' || y.severity === 'missing').map((y) => y.rule).sort();
    expect(bad(f)).toEqual(bad(c));
  });
  it('the document is what is measured here', () => {
    const u = 'imperial' as const;
    const both = (t: (x: Home) => string): [string, string] => [t(c), t(f)];
    const size = (x: Home, n: string) => formatArea(room(x.facts, n).areaMm2, u);
    const rows: [string, string, string, string][] = [
      ['Theater through the study', ...both((x) => `through: ${through(x.facts, 'Theater').join(', ')}`), 'put right: a gallery along the courtyard'],
      ['Front door beside the kitchen', 'the door opens into the kitchen', 'a wall hides the counters from the door', 'put right'],
      ['No foyer', 'none', 'an entry with its closet, open to the dining room', 'put right; it is a part of the great room, not a closed room'],
      ['Closets of the main suite', ...both((x) => String(closets(x))), 'put right; the armchair gives way'],
      ['Clearances of the main bathroom', ...both((x) => `${said(x, /bath|toilet|shower|clear/)} remarks`), 'the checks find nothing too narrow'],
      ['Sound from the theater', ...both((x) => `beside it: ${beside(x.facts, 'Theater').join(', ')}`), 'better: the study can be closed. How much sound the walls stop is not known: no tested wall is chosen'],
      ['Storage in the bedrooms', ...both((x) => x.facts.rooms.filter((r) => /^(Bedroom|Primary)/.test(r.name)).map((r) => `${r.name}: ${r.furniture.filter((e) => /^(closet|dresser)/.test(e.type)).length}`).join(', ')), 'closets and dressers in each'],
      ['Closets, pantry and shelves, length', ...both((x) => formatLength(shelf(x.design), u)), 'put right: shelves in the laundry and a closet'],
      ['Ways through rooms and halls', ...both((x) => formatArea(x.space.floor.hallMm2, u)), 'the gallery is a hall now and was a way through the study before. Floor saved here is not money saved: the home keeps its size'],
      ['Way to the laundry', ...both((x) => (through(x.facts, 'Laundry').length ? through(x.facts, 'Laundry').join(', ') : 'from the hall, through no other room')), 'was right'],
      ['Floor with no use', ...both((x) => formatArea(x.space.floor.spareMm2, u)), 'see “Optimize Design” for what can use it'],
      ['Doors and furniture', ...both((x) => `${said(x, /door|swing|blocked/)} remarks`), 'nothing in the way of a door'],
      ['Work in the kitchen', ...both((x) => `${said(x, /kitchen/)} remarks`), 'was right'],
      ['Reaching the equipment', ...both((x) => `${said(x, /service|reach|equipment/)} remarks`), 'the water heater stays free in front; the shelves stand across from it'],
      ['Privacy of the bedrooms', ...both((x) => (x.facts.rooms.some((r) => !/Bathroom/.test(r.name) && through(x.facts, r.name).some((n) => /bedroom/i.test(n))) ? 'a room behind a bedroom' : 'no room behind a bedroom')), 'was right'],
      ['From the courtyard into the home', ...both(yard), 'three doors; the one of the study opens into the gallery now'],
      ['The study', ...both((x) => size(x, 'Study')), 'smaller: this is what the gallery costs'],
      ['Steel walls cut away', ...both((x) => `${Math.round(steelImpact(x.design).share * 100)}%`), 'the same cuts between the containers'],
      ['Inside walls', ...both((x) => String(walls(x.design))), 'one for the entry, one for the gallery'],
      ['All that has a price', ...both((x) => about(planCost(x.design).totalCents)), 'more walls and doors cost more'],
    ];
    const text = [
      '# The floor plan of the pinwheel home put right', '',
      'Written by `packages/reports/test/pinwheel-rooms.test.ts` from the drawings. Home C is the plan that was reviewed. Home F keeps its containers, courtyard and rooms. Both are in the list of samples.', '',
      '| Point | Home C | Home F | Result |', '|---|---|---|---|', ...rows.map((r) => `| ${r.join(' | ')} |`), '',
      'A remark is one that the checks of the program make. None made is not an approval by anyone.', '',
    ].join('\n');
    const file = new URL('../../../docs/PINWHEEL-ROOM-CORRECTIONS.md', import.meta.url);
    if (process.env.UPDATE_PINWHEEL) writeFileSync(file, text);
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});
