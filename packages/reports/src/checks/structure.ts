/**
 * Structural check (types.ts): geometry only. What stands on what, how much of each steel wall is
 * cut away and where, and what the engineer still has to design. It never says a part is strong
 * enough: a container's walls brace it, and every cut changes that (CLAUDE.md: preliminary engineering).
 */
import { inFlorida } from './place-profile.js';
import { OUTDOOR_DEFS, containerDims, containerLabel, formatLength, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { SpatialIndex, containerRect, interiorRect, intersectionArea, supportCheck, type WallRect } from '@contain3r/geometry';
import { designSnapshot, designSteelCuts, foundationWarnings, interiorSize, structureReport, type TakeoffV2 } from '@contain3r/engine';
import { sortItems, type CheckItem, type CheckStatus } from './types.js';
import { list } from './plan.js';

/** one steel wall of one container, and what is cut out of it */
export interface WallCutSummary {
  containerId: string;
  /** which side of the container in the plan */
  side: 'north' | 'south' | 'east' | 'west';
  long: boolean;
  lengthMm: number;
  /** length of wall with any opening in it, and with the full height gone */
  cutMm: number;
  goneMm: number;
  /** the longest single opening */
  widestMm: number;
  /** the longest stretch left whole, floor to ceiling */
  wholeMm: number;
  /** steel wall left between the nearest opening and a corner post, and over the highest one; 0 when it goes all the way */
  postMm: number;
  headMm: number;
  /** the owners of the cuts */
  ids: string[];
}

/** lengths covered by a set of stretches; those no further apart than `gap` are one */
export function cover(xs: readonly { from: number; to: number }[], gap = 1): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (const x of [...xs].sort((a, b) => a.from - b.from)) {
    const last = out.at(-1);
    if (last && x.from <= last.to + gap) last.to = Math.max(last.to, x.to);
    else out.push({ from: x.from, to: x.to });
  }
  return out;
}
const total = (xs: readonly { from: number; to: number }[]) => xs.reduce((s, x) => s + x.to - x.from, 0);

/** Every container wall with steel cut out of it, measured. */
export function wallCuts(d: Design): WallCutSummary[] {
  const by = new Map<string, { id: string; rect: WallRect }[]>();
  for (const c of designSteelCuts(d)) for (const p of c.pieces) if (p.rect.to - p.rect.from > 1 && p.rect.h1 - p.rect.h0 > 1) by.set(p.wall, [...(by.get(p.wall) ?? []), { id: c.ownerId, rect: p.rect }]);
  const out: WallCutSummary[] = [];
  for (const [wall, cuts] of by) {
    const [id, face] = wall.split('|') as [string, string];
    const c = d.entities[id];
    if (c?.kind !== 'container') continue;
    const r = containerRect(c);
    const inner = interiorRect(c);
    const alongX = face[0] === 'y';
    const [lo, hi] = alongX ? [r.minX, r.maxX] : [r.minY, r.maxY];
    // between the corner posts
    const [a, b] = alongX ? [inner.minX, inner.maxX] : [inner.minY, inner.maxY];
    const H = interiorSize(c).H;
    const stretches = cover(cuts.map((x) => x.rect));
    let whole = 0;
    let at = a;
    for (const s of [...stretches, { from: b, to: b }]) {
      whole = Math.max(whole, s.from - at);
      at = Math.max(at, s.to);
    }
    const s = containerDims(c);
    out.push({
      containerId: id,
      side: alongX ? (face[1] === '-' ? 'north' : 'south') : face[1] === '-' ? 'west' : 'east',
      long: Math.abs(hi - lo - Math.max(s.lengthMm, s.widthMm)) < 2,
      lengthMm: hi - lo,
      cutMm: total(stretches),
      goneMm: total(cover(cuts.filter((x) => x.rect.h0 < 5 && x.rect.h1 > H - 5).map((x) => x.rect))),
      widestMm: Math.max(...stretches.map((x) => x.to - x.from)),
      wholeMm: whole,
      postMm: Math.max(0, Math.min(stretches[0]!.from - a, b - stretches.at(-1)!.to)),
      headMm: Math.max(0, H - Math.max(...cuts.map((x) => x.rect.h1))),
      ids: [...new Set(cuts.map((x) => x.id))],
    });
  }
  return out;
}

export function structureCheck(d: Design, takeoff: Pick<TakeoffV2, 'records'>): CheckItem[] {
  const out: CheckItem[] = [];
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  if (!boxes.length) return [{ status: 'unknown', area: 'Structure', text: 'There are no containers yet: nothing to check.' }];
  const say = (status: CheckStatus, rule: string, area: string, text: string, ids?: string[], levelId?: string) => out.push({ status, area, rule, text, ...(ids?.length ? { ids } : {}), ...(levelId ? { levelId } : {}) });
  const marks = designSnapshot(d).marks.containers;
  const name = (id: string) => {
    const c = d.entities[id];
    const level = d.levels.length > 1 && c ? d.levels.find((l) => l.id === c.levelId)?.name : undefined;
    return c?.kind === 'container' ? `${marks.get(id) ?? ''} ${containerLabel(c)}${level ? ` on ${level}` : ''}`.trim() : id;
  };
  const len = (mm: number) => formatLength(mm, d.units);
  const index = new SpatialIndex();
  index.rebuild(d);
  const order = new Map(d.levels.map((l, i) => [l.id, i]));
  const over = (c: ContainerEntity) => boxes.filter((o) => order.get(o.levelId) === order.get(c.levelId)! + 1 && intersectionArea(containerRect(o), containerRect(c)) > 1e4);

  /* what stands on what */
  const upper = supportCheck(d, index).filter((s) => s.status !== 'ground');
  let sound = 0;
  for (const s of upper) {
    const none = s.corners.filter((c) => c === 'none').length;
    const roof = s.corners.filter((c) => c === 'roof').length;
    const lvl = d.entities[s.id]!.levelId;
    if (none) say('fix', 'structure.support.none', 'What stands on what', `${name(s.id)}: ${none} of its 4 corners have nothing below. Move it onto the containers below, or have a frame designed to carry it.`, [s.id], lvl);
    if (roof) say('professional', 'structure.support.roof', 'What stands on what', `${name(s.id)}: ${roof} of its 4 corners stand on a container roof, not on a corner casting. A container carries weight at its corners, so this needs a designed frame.`, [s.id], lvl);
    if (!none && !roof) sound++;
  }
  if (sound) say('clear', 'structure.support.sound', 'What stands on what', `${sound} of ${upper.length} upper container${upper.length === 1 ? '' : 's'} stand${sound === 1 ? 's' : ''} with all four corners on corner castings below. Loads and connections were not calculated.`);

  /* steel cut away */
  const walls = wallCuts(d);
  const AREA = 'Steel cut away';
  const seen = new Set<string>();
  for (const w of [...walls].sort((a, b) => b.cutMm / b.lengthMm - a.cutMm / a.lengthMm)) {
    const c = d.entities[w.containerId] as ContainerEntity;
    const above = over(c).length;
    // all that comes down through this one, floor by floor
    const column = new Set<string>();
    for (const next = [...over(c)]; next.length; ) { const e = next.pop()!; if (!column.has(e.id)) { column.add(e.id); next.push(...over(e)); } }
    const carried = column.size;
    const pct = Math.round((w.cutMm / w.lengthMm) * 100);
    seen.add(w.containerId);
    say(
      'professional',
      'structure.cuts.wall', AREA,
      `${name(w.containerId)}, ${w.side} ${w.long ? 'long' : 'end'} wall: openings over ${len(w.cutMm)} of its ${len(w.lengthMm)} (${pct}%)${w.goneMm > 1 ? `, ${len(w.goneMm)} of it floor to ceiling` : ''}. Widest: ${len(w.widestMm)}. Longest whole stretch left: ${len(w.wholeMm)}. ${w.postMm > 1 ? `Nearest to a corner post: ${len(w.postMm)}` : 'An opening reaches a corner post'}; ${w.headMm > 1 ? `wall left over the highest opening: ${len(w.headMm)}` : 'no wall is left up to the top rail'}.${above ? ` ${above} container${above === 1 ? ' stands' : 's stand'} on this one${carried > above ? `, and ${carried} in all bear down through it` : ''}.` : ''}`,
      [w.containerId, ...w.ids],
      c.levelId,
    );
  }
  const both = boxes.filter((c) => walls.filter((w) => w.containerId === c.id && w.long && w.cutMm / w.lengthMm > 0.5).length === 2);
  if (both.length) say('professional', 'structure.cuts.both-sides', AREA, `More than half of both long walls is open in ${list(both.map((c) => name(c.id)))}. Little of the box’s own bracing is left, so the engineer will have to replace it: expect a steel frame.`, both.map((c) => c.id));
  if (!walls.length) say('clear', 'structure.cuts.none', AREA, 'No steel is cut.');
  else say('professional', 'structure.cuts.any', AREA, `${seen.size} of ${boxes.length} containers have steel cut away. Nothing may be cut until an engineer has designed the framing around each opening.`);

  /* floors and roofs */
  const stairs = Object.values(d.entities).filter((e) => e.kind === 'outdoor' && e.type === 'stairsInterior');
  if (stairs.length) say('professional', 'structure.cuts.stairs', 'Floors and roofs', `${stairs.length} inside stair${stairs.length === 1 ? ' needs' : 's need'} a hole through a container roof and the floor above it. The cut roof and floor beams need designed framing.`, stairs.map((e) => e.id));
  const decks = Object.values(d.entities).filter((e) => e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' && order.get(e.levelId)! > 0);
  if (decks.length) say('professional', 'structure.deck.design', 'Floors and roofs', `${decks.length} upper deck${decks.length === 1 ? '' : 's'} or balcon${decks.length === 1 ? 'y' : 'ies'}: the posts, the fixing to the containers and the guards need design.`, decks.map((e) => e.id));
  const tops = Object.values(d.entities).filter((e) => e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'roof');
  if (tops.length) say('professional', 'structure.roof.design', 'Floors and roofs', `${tops.length} roof${tops.length === 1 ? '' : 's'} over the containers catch wind: the framing and the tie-downs need design.`, tops.map((e) => e.id));

  /* foundation */
  if (!d.foundation) say('unknown', 'structure.foundation.none', 'Foundation', 'No foundation is chosen. It depends on the soil and the loads: choose a type under Construction, then have it designed.');
  else for (const w of foundationWarnings(d)) say(w.severity === 'warning' ? 'professional' : 'look', 'structure.foundation.warning', 'Foundation', w.message, w.containerId ? [w.containerId] : undefined);
  say('unknown', 'structure.loads', 'Loads', `Wind, flood, seismic and soil loads were not checked.${inFlorida(d) ? ' In Florida, wind usually decides the tie-downs and the framing.' : ''}`);

  /* what has been entered of the engineer's design */
  const flags = structureReport(d, takeoff).flags;
  const count = (code: string) => new Set(flags.filter((f) => f.code === code).map((f) => f.elementId)).size;
  const missing = count('missing-reinforcement');
  if (missing) say('professional', 'structure.engineer.no-reinforcement', 'Engineer’s design', `${missing} opening${missing === 1 ? ' has' : 's have'} no reinforcement entered. Enter the members from the engineer’s drawings under Construction → Structure.`);
  for (const f of flags) if (['corner-casting', 'rail-modified', 'approval-invalidated'].includes(f.code)) say('professional', 'structure.engineer.flag', 'Engineer’s design', f.message, f.elementId ? [f.elementId] : undefined);
  const undocumented = count('no-document');
  if (undocumented) say('professional', 'structure.engineer.no-document', 'Engineer’s design', `${undocumented} opening${undocumented === 1 ? ' has' : 's have'} reinforcement but no engineering document recorded.`);
  return sortItems(out);
}
