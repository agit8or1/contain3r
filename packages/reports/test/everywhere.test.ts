/**
 * The same home everywhere (owner's directive 2026-12-29, section 36): what the plan, the 3D view, the walkthrough,
 * the schedules, the quantities and a saved file make of a design, each measured where it comes out and compared
 * with the design itself. What a finished PDF says is read back by src/pdf-inspect.ts in the template gate.
 */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, formatArea, levelHeightsMm, sampleDesign, validateDesign, type Design, type Entity, type OpeningEntity } from '@contain3r/model/v4';
import { entityRect, openingHost, openingPlacement, type Rect } from '@contain3r/geometry';
import { PLUMBING_NEEDS, computeTakeoffV2, designSnapshot, openingSchedule, planLabels } from '@contain3r/engine';
import { planSheet, primBox, type Sheet } from '@contain3r/render2d';
import { entityParts, partPlanRect, partsContext, roomViews, walkSpots } from '@contain3r/render3d';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import { templates } from './templates.js';

const all = (d: Design) => Object.values(d.entities);
const plans = (d: Design): Sheet[] => d.levels.map((l) => planSheet(d, l.id, { labels: planLabels(d), site: false }));
const union = (rs: readonly Rect[]): Rect => ({ minX: Math.min(...rs.map((r) => r.minX)), minY: Math.min(...rs.map((r) => r.minY)), maxX: Math.max(...rs.map((r) => r.maxX)), maxY: Math.max(...rs.map((r) => r.maxY)) });
/** the largest difference between two rectangles at any edge */
const off = (a: Rect, b: Rect) => Math.max(Math.abs(a.minX - b.minX), Math.abs(a.maxX - b.maxX), Math.abs(a.minY - b.minY), Math.abs(a.maxY - b.maxY));
const same = (d: Design) => ({
  snapshot: JSON.stringify([designSnapshot(d).levels, designSnapshot(d).openings, designSnapshot(d).rooms.map((r) => [r.key, r.name, r.usableMm2])]),
  takeoff: JSON.stringify(computeTakeoffV2(d).items),
  plans: JSON.stringify(plans(d).map((s) => s.prims)),
  parts: JSON.stringify(all(d).map((e) => solids(d, e))),
});
const ctxOf = new WeakMap<Design, ReturnType<typeof partsContext>>();
const solids = (d: Design, e: Entity | undefined) => {
  if (!e) return [];
  const ctx = ctxOf.get(d) ?? partsContext(d);
  ctxOf.set(d, ctx);
  const i = d.levels.findIndex((l) => l.id === e.levelId);
  return entityParts(d, e, levelHeightsMm(d)[i] ?? 2896, ctx);
};

/** What differs from the design `d` in what is made of `shown`: nothing, when both are the same. */
function differences(d: Design, shown: Design = d): string[] {
  const wrong: string[] = [];
  const sheets = plans(shown);

  // on the plan: every piece of furniture in its place and size, at the scale of the sheet
  for (const [i, l] of d.levels.entries()) {
    const s = sheets[i]!;
    const boxes = s.prims.filter((p) => p.t !== 'text').map((p) => primBox(p, 1));
    const texts = s.prims.filter((p) => p.t === 'text').map((p) => primBox(p, 1));
    const words = s.prims.flatMap((p) => (p.t === 'text' ? [p.text] : []));
    for (const e of all(d)) {
      if (e.kind !== 'furniture' || e.levelId !== l.id) continue;
      const r = entityRect(d, e)!;
      const on: Rect = { minX: s.origin.x + r.minX / s.scale.ratio, maxX: s.origin.x + r.maxX / s.scale.ratio, minY: s.origin.y + r.minY / s.scale.ratio, maxY: s.origin.y + r.maxY / s.scale.ratio };
      // an outline is broken where lettering crosses it: its pieces together
      const mine = boxes.filter((b) => b.minX > on.minX - 0.2 && b.maxX < on.maxX + 0.2 && b.minY > on.minY - 0.2 && b.maxY < on.maxY + 0.2);
      const got = mine.length ? union(mine) : null;
      // lettering may hide one edge whole
      const under = got ? (['minX', 'maxX', 'minY', 'maxY'] as const).filter((k) => Math.abs(got[k] - on[k]) > 0.2).length : 4;
      const best = got ? off(got, on) : Infinity;
      if (under > (texts.some((t) => t.minX < on.maxX && t.maxX > on.minX && t.minY < on.maxY && t.maxY > on.minY) ? 1 : 0)) wrong.push(`plan ${l.name}: ${e.type} ${e.id} is ${(best * s.scale.ratio).toFixed(0)} mm off`);
    }
    // a room has its area as measured, or where there is no place for it its number, for the list of rooms
    for (const r of designSnapshot(d).rooms) if (r.levelId === l.id && r.finished && !words.some((w) => w === formatArea(r.usableMm2, d.units) || w === r.mark || w.startsWith(`${r.mark} `))) wrong.push(`plan ${l.name}: ${r.name} has neither its area nor its number`);
  }

  // in 3D: the same place and size
  for (const e of all(d)) {
    const r = e.kind === 'join' || e.kind === 'device' ? null : entityRect(d, e);
    if (!r) continue;
    if (e.kind === 'container' || e.kind === 'furniture') {
      const got = off(union(solids(shown, shown.entities[e.id]).map(partPlanRect)), r);
      if (got > 5) wrong.push(`3D: ${e.kind} ${'type' in e ? e.type : ''} ${e.id} is ${got.toFixed(0)} mm off`);
    }
  }
  for (const e of all(d)) {
    if (e.kind !== 'opening' || e.hostId === null || e.type === 'cutout') continue;
    const p = openingPlacement(e, openingHost(d, e))!;
    const along = Math.abs(p.dir.x) > 0.5 ? 'X' : 'Y';
    const parts = solids(shown, shown.entities[e.id]);
    if (!parts.length) { wrong.push(`3D: ${e.type} ${e.id} is not there`); continue; }
    const u = union(parts.map(partPlanRect));
    const [lo, hi] = [Math.min(p.a[along === 'X' ? 'x' : 'y'], p.b[along === 'X' ? 'x' : 'y']), Math.max(p.a[along === 'X' ? 'x' : 'y'], p.b[along === 'X' ? 'x' : 'y'])];
    // trim and the rail of a sliding door reach past the opening, never short of it
    if (u[`min${along}`] > lo + 5 || u[`max${along}`] < hi - 5) wrong.push(`3D: ${e.type} ${e.id} does not fill its opening`);
  }

  // walking: a room with a door is walked in, and only where there is floor
  const snap = designSnapshot(shown);
  for (const p of walkSpots(shown)) if (!snap.containers.some((c) => c.levelId === p.levelId && p.x >= c.rect.minX && p.x <= c.rect.maxX && p.z >= c.rect.minY && p.z <= c.rect.maxY) && snap.rooms.some((r) => r.levelId === p.levelId && r.room.rects.some((q) => p.x > q.minX && p.x < q.maxX && p.z > q.minY && p.z < q.maxY))) wrong.push(`walk: a place indoors outside every container`);
  const views = new Set(roomViews(shown).map((v) => v.room.key));
  for (const r of snap.rooms) if (r.rawMm2 >= 2e6 && !views.has(r.key)) wrong.push(`views: none of ${r.name}`);

  // the schedules: every door and window with the size it is drawn in
  const openings = all(d).filter((e): e is OpeningEntity => e.kind === 'opening' && e.type !== 'cutout');
  const rows = new Map(openingSchedule(shown).map((r) => [r.entityId, r]));
  const measured = new Map(snap.openings.map((o) => [o.id, o]));
  if (rows.size !== openings.length) wrong.push(`schedule: ${rows.size} rows for ${openings.length} openings`);
  for (const o of openings) for (const x of [rows.get(o.id), measured.get(o.id)]) if (!x || x.widthMm !== o.widthMm || x.heightMm !== o.heightMm || x.sillMm !== o.sillMm) wrong.push(`schedule: ${o.type} ${o.id}`);
  for (const c of snap.containers) if (off(c.rect, entityRect(d, d.entities[c.id]!)!) > 0) wrong.push(`measured: container ${c.id}`);

  // the quantities count what is there, and nothing that is not; loose furniture is the owner's and is in no list of material
  const used = new Set(computeTakeoffV2(shown).records.flatMap((r) => r.sources.map((s) => s.entityId)));
  for (const x of used) if (x && !d.entities[x]) wrong.push(`quantities: ${x} is not in the design`);
  for (const e of all(d)) if ((e.kind === 'container' || e.kind === 'opening' || (e.kind === 'furniture' && e.type in PLUMBING_NEEDS)) && !used.has(e.id)) wrong.push(`quantities: ${e.kind} ${'type' in e ? e.type : ''} ${e.id} is in none`);
  return [...new Set(wrong)];
}

describe('the same home everywhere', () => {
  it.each(templates())('$id', ({ id, make }) => {
    const d = make();
    expect(differences(d).slice(0, 12), id).toEqual([]);

    // saved and opened again: the same measurements, quantities, plans and solids
    const back = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(back.ok, id).toBe(true);
    if (back.ok) {
      const [a, b] = [same(d), same(back.design)];
      for (const k of Object.keys(a) as (keyof typeof a)[]) expect(b[k] === a[k], `${id}: ${k} of the file opened again`).toBe(true);
    }
  });
  it('a view that is not up to date is noticed, each kind of it', () => {
    const d = sampleDesign('family-four-bedroom', new Date(0))!;
    const other = (kind: Entity['kind'], change: (e: Entity) => Partial<Entity>, type?: string): Design => {
      const c = structuredClone(d);
      const e = all(c).find((x) => x.kind === kind && (!type || ('type' in x && x.type === type)))!;
      c.entities[e.id] = { ...e, ...change(e) } as Entity;
      return c;
    };
    const says = (shown: Design) => differences(d, shown).map((x) => x.split(/[ :]/)[0]);
    expect(says(other('furniture', (e) => ({ cx: (e as { cx: number }).cx + 100 }), 'bedQueen'))).toEqual(expect.arrayContaining(['plan', '3D']));
    expect(says(other('opening', () => ({ heightMm: 1900 }), 'door'))).toContain('schedule');
    expect(says(other('container', (e) => ({ cx: (e as { cx: number }).cx - 100 })))).toEqual(expect.arrayContaining(['3D', 'measured']));
    const without = structuredClone(d);
    delete without.entities[all(d).find((e) => e.kind === 'furniture' && e.type === 'toilet')!.id];
    expect(says(without)).toEqual(expect.arrayContaining(['plan', 'quantities']));
  });
  it('the words of a sample agree with its home: containers, their size, bedrooms and floors', () => {
    const N = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
    const n = (w: string) => N.indexOf(w.toLowerCase());
    let said = 0;
    for (const { id, name, description } of SAMPLE_DESIGNS) {
      const d = sampleDesign(id, new Date(0))!;
      const c = homeCounts(designFacts(d));
      const say = (what: string, words: number, is: number) => { said++; expect(is, `${id}: ${what}`).toBe(words); };
      const boxes = /^(\w+) (?:joined |stacked |separate )?(\d+)′ (high cubes?\b|standard)(?! below)/.exec(description);
      // the first words are about all of its containers of that size, unless they are about one floor
      if (boxes && n(boxes[1]!) > 0) say('containers', n(boxes[1]!), all(d).filter((e) => e.kind === 'container' && e.spec === `${boxes[2]}${/high/.test(boxes[3]!) ? 'hc' : 'std'}`).length);
      const inName = /\((\d+) containers\)/.exec(name);
      if (inName) say('containers in the name', Number(inName[1]), c.containers);
      const beds = /\b(one|two|three|four|five)[- ]bedroom/i.exec(name);
      if (beds) say('bedrooms', n(beds[1]!), c.bedrooms);
      if (/two[- ]storey|on two floors|^Two storeys/i.test(`${name} ${description}`)) say('floors', 2, c.floors);
      if (/single[- ]storey|on one (floor|level)/i.test(`${name} ${description}`)) say('floors', 1, c.floors);
    }
    expect(said).toBeGreaterThan(40);
  });
});
