/**
 * Roof plan: every roof open to the sky, which way it drains, gutters, and the courtyards between
 * them. Without a roofing design it shows the containers' own roofs and says that nothing about
 * their drainage is designed: no slope is assumed.
 */
import { courtyardWater, yardFlow, yardPipeFall, stormRows, roofJoints, steelMoves, ROOF_JOINT_KINDS, downspoutPlaces, drainageArrows, roofingSurvey, yardPlanText, type RoofPlan } from '@contain3r/engine';
import { keepsRoof, FACTORY_CONDITION_LABELS, FACTORY_WATER_LABELS, ROOF_CONFIG_LABELS, ROOF_OPENING_LABELS, ROOF_SYSTEM_LABELS, formatArea, type Design } from '@contain3r/model/v4';
import { roofSurvey, unionRect, type Pt, type Rect } from '@contain3r/geometry';
import { atOne, dimensionString, type Part, type Prim } from '@contain3r/render2d';
import type { Column, Section } from './doc.js';
import { INK, STEEL, line, text } from './sheetparts.js';

const WATER = '#1d4ed8';
const OPEN = '#b91c1c';
const DIR = { minX: { x: -1, y: 0 }, maxX: { x: 1, y: 0 }, minY: { x: 0, y: -1 }, maxY: { x: 0, y: 1 } } as const;
const COMPASS = { minX: 'west', maxX: 'east', minY: 'north', maxY: 'south' } as const;
export const ROOF_NOTICE = 'Preliminary roof plan. Slopes, structure, fastening against wind, flashing and drain sizes are designed by the roofer and the engineer.';

const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text'): Column => ({ key, label, kind, width });

export function roofPart(d: Design, marks: ReadonlyMap<string, string>, found: readonly { rects: readonly Rect[]; mark: string }[]): Part {
  const { parts } = roofSurvey(d);
  // a courtyard two floors high is one hole in the roof
  const yards = found.reduce<{ rects: readonly Rect[]; mark: string }[]>((out, y) => {
    const box = unionRect([...y.rects])!;
    const same = out.find((q) => { const b = unionRect([...q.rects])!; return Math.hypot((b.minX + b.maxX - box.minX - box.maxX) / 2, (b.minY + b.maxY - box.minY - box.maxY) / 2) < 500; });
    if (same) same.mark = `${same.mark}, ${y.mark}`;
    else out.push({ ...y });
    return out;
  }, []);
  const all = unionRect([...parts.map((p) => p.bounds), ...yards.flatMap((y) => y.rects)]) ?? { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  return { id: 'roof', draw: atOne((k) => {
  const [w, h] = [(all.maxX - all.minX) * k, (all.maxY - all.minY) * k];
  const s = { prims: [] as Prim[] };
  const P = (x: number, y: number): Pt => ({ x: (x - all.minX) * k, y: (y - all.minY) * k });
  const [ox, oy] = [0, 0];
  const put = (...p: Prim[]) => s.prims.push(...p);
  const area4 = (r: Rect, fill: string | undefined, dash?: number[]): Prim => {
    const [a, b] = [P(r.minX, r.minY), P(r.maxX, r.maxY)];
    return { t: 'poly', pts: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], closed: true, w: 0.25, stroke: INK, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) };
  };
  const survey = roofingSurvey(d);
  const planOf = new Map<string, RoofPlan>(survey?.plans.map((p) => [p.part.containerId, p]) ?? []);
  for (const y of yards) for (const r of y.rects) put(area4(r, '#ffffff', [1.5, 1]));
  // lower roofs first: a higher one is drawn over their edge
  for (const p of [...parts].sort((a, b) => a.topMm - b.topMm)) {
    put(area4(p.bounds, p.levelIndex ? '#f3f4f6' : STEEL, p.rectangular ? undefined : [2, 1]));
    const m = P((p.bounds.minX + p.bounds.maxX) / 2, (p.bounds.minY + p.bounds.maxY) / 2);
    const pl = planOf.get(p.containerId);
    const factory = !!pl?.factory;
    const small = factory ? (pl && !pl.auto ? 'original roof' : 'original roof, drainage not surveyed') : pl ? (pl.pitchIn12 === undefined ? 'slope missing' : pl.pitchIn12 ? `${pl.pitchIn12} in 12` : 'flat') : 'factory roof';
    const alongX = p.bounds.maxX - p.bounds.minX >= p.bounds.maxY - p.bounds.minY;
    const at = alongX ? { x: m.x - w * 0.08, y: m.y } : { x: m.x, y: m.y - h * 0.08 };
    put(text(at.x, at.y - 0.3, marks.get(p.containerId) ?? '', 2.6, 'middle', true), text(at.x, at.y + 2.5, small, 1.6));
    if (survey && pl)
      for (const e of p.edges) {
        if (factory && pl.auto) break;
        if (!pl.eaveSides.includes(e.side) || (e.against !== 'outside' && e.against !== 'courtyard')) continue;
        const flat = e.side === 'minY' || e.side === 'maxY';
        const [a, b] = flat ? [P(e.from, e.at), P(e.to, e.at)] : [P(e.at, e.from), P(e.at, e.to)];
        put(line(a.x, a.y, b.x, b.y, 0.9, d.roofing?.gutters?.enabled ? WATER : '#93c5fd', d.roofing?.gutters?.enabled ? undefined : [2, 1]));
      }
  }
  for (const a of drainageArrows(d)) {
    const c = P(a.x, a.y);
    const v = DIR[a.side];
    const color = a.bad ? OPEN : WATER;
    const tip = { x: c.x + v.x * 5, y: c.y + v.y * 5 };
    put(line(c.x, c.y, tip.x, tip.y, 0.35, color), { t: 'poly', pts: [tip, { x: tip.x - v.x * 1.6 - v.y * 0.8, y: tip.y - v.y * 1.6 - v.x * 0.8 }, { x: tip.x - v.x * 1.6 + v.y * 0.8, y: tip.y - v.y * 1.6 + v.x * 0.8 }], closed: true, w: 0.1, stroke: color, fill: color });
  }
  // the ground floor's courtyards carry the first marks, in this order
  const waters = courtyardWater(d);
  for (const y of yards) {
    const r = [...y.rects].sort((a, b) => (b.maxX - b.minX) * (b.maxY - b.minY) - (a.maxX - a.minX) * (a.maxY - a.minY))[0]!;
    const m = P((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2);
    const covered = !!d.roofing?.courtyards?.covered;
    put(text(m.x, m.y - 1, y.mark, 2.6, 'middle', true), text(m.x, m.y + 1.8, covered ? 'covered by a roof' : 'open to the sky', 1.7));
    const water = covered ? null : (waters[parseInt(y.mark.slice(2), 10) - 1] ?? null);
    if (covered) continue;
    const yard = water?.plan ?? d.weatherproofing?.drainage?.yard ?? {};
    if (!yard.drains) {
      put(text(m.x, m.y + 4.2, 'needs a drain', 1.7, 'middle', false, OPEN));
      continue;
    }
    // drains in a row along the longer side of the courtyard, for planning: the designer places them
    const [w, h] = [r.maxX - r.minX, r.maxY - r.minY];
    for (let n = 0; n < Math.min(yard.drains, 6); n++) {
      const t = (n + 0.5) / Math.min(yard.drains, 6);
      const c = P(w >= h ? r.minX + w * t : (r.minX + r.maxX) / 2, w >= h ? r.minY + h * 0.72 : r.minY + h * (0.6 + 0.35 * t));
      put({ t: 'poly', pts: Array.from({ length: 16 }, (_, i) => ({ x: c.x + Math.cos((i / 8) * Math.PI) * 1.3, y: c.y + Math.sin((i / 8) * Math.PI) * 1.3 })), closed: true, w: 0.35, stroke: WATER, fill: '#ffffff' }, line(c.x - 0.9, c.y, c.x + 0.9, c.y, 0.25, WATER), line(c.x, c.y - 0.9, c.x, c.y + 0.9, 0.25, WATER));
    }
    yardPlanText(yard).forEach((t, n) => put(text(m.x, m.y + 4.2 + n * 2.4, t, 1.6)));
    if (water?.faults.length || water?.missing.length) put(text(m.x, m.y + 4.2 + yardPlanText(yard).length * 2.4, 'not fully designed', 1.6, 'middle', false, OPEN));
  }
  const spouts = downspoutPlaces(d);
  for (const q of spouts) {
    const c = P(q.x, q.y);
    const v = DIR[q.side];
    const m = { x: c.x + v.x * 1.4, y: c.y + v.y * 1.4 };
    put({ t: 'poly', pts: [{ x: m.x - 1.1, y: m.y - 1.1 }, { x: m.x + 1.1, y: m.y - 1.1 }, { x: m.x + 1.1, y: m.y + 1.1 }, { x: m.x - 1.1, y: m.y + 1.1 }], closed: true, w: 0.35, stroke: q.over ? OPEN : WATER, fill: '#ffffff' });
  }
  // overall sizes, above and to the left
  const seams = (vs: number[]) => new Set(vs.map(Math.round)).size - 1;
  dimensionString(s.prims, [all.minX, all.maxX], (v) => P(v, 0).x, oy - 6, 'x', d.units, { boxes: seams(parts.flatMap((p) => [p.bounds.minX, p.bounds.maxX])) });
  dimensionString(s.prims, [all.minY, all.maxY], (v) => P(0, v).y, ox - 6, 'y', d.units, { boxes: seams(parts.flatMap((p) => [p.bounds.minY, p.bounds.maxY])) });
  const area = { minX: 0 };
  const y = h + (spouts.length ? 12 : 8);
  if (survey) put(line(area.minX, y, area.minX + 10, y, 0.9, WATER), text(area.minX + 12, y + 0.8, 'gutter', 2, 'start'), line(area.minX + 34, y, area.minX + 44, y, 0.9, '#93c5fd', [2, 1]), text(area.minX + 46, y + 0.8, 'eave without a gutter', 2, 'start'), line(area.minX + 88, y, area.minX + 96, y, 0.35, WATER), text(area.minX + 98, y + 0.8, 'drains this way', 2, 'start'), line(area.minX + 128, y, area.minX + 136, y, 0.35, OPEN), text(area.minX + 138, y + 0.8, 'drains to a courtyard, a wall or a valley', 2, 'start'));
  if (spouts.length) put({ t: 'poly', pts: [{ x: area.minX, y: y - 6.1 }, { x: area.minX + 2.2, y: y - 6.1 }, { x: area.minX + 2.2, y: y - 3.9 }, { x: area.minX, y: y - 3.9 }], closed: true, w: 0.35, stroke: WATER, fill: '#ffffff' }, text(area.minX + 12, y - 4.2, 'downspout, place for planning', 2, 'start'));
  if (!survey) put(text(area.minX, y + 0.8, 'No roof is chosen: the original steel roofs can stay. How they drain is not known.', 2.2, 'start', true, OPEN));
  return s.prims;
  }) };
}

/** Rain in the closed courtyards: what comes, and how deep it stands with no way out. */
export function courtyardSection(d: Design, len: (mm: number) => string): Section | null {
  const list = courtyardWater(d);
  if (!list.length) return null;
  const gal = (n: number) => `${Math.round(n).toLocaleString('en-US')} gal`;
  const unknown = list.some((y) => y.roofSf === null);
  return {
    heading: list.length === 1 ? 'Rain in the courtyard' : 'Rain in the courtyards',
    level: 2,
    paragraphs: [
      'Inches of rain that fall in all, not in an hour. The depth is with every drain and overflow blocked and nothing soaking into the ground. It is arithmetic on the drawing, not a flood study: how fast water has to leave depends on the rainfall of the place and the height of the outlet, which a civil engineer works out.',
      ...list.flatMap((y, n) => {
        const name = list.length === 1 ? '' : `CY${n + 1}: `;
        const f = yardFlow(y);
        const fall = yardPipeFall(y.plan);
        return [
          ...(f ? [`${name}${y.plan.rain!.inches} in in ${y.plan.rain!.minutes} minutes is ${Math.round(f.inPerHour * 10) / 10} in an hour: ${y.roofSf === null ? 'at least ' : ''}about ${Math.round(f.gpm)} gallons a minute, with all of it running off (source entered: ${y.plan.rain!.source}). The designer sizes drains and pipes from a rate like this, not from the gallons in all; that they can take it is not shown here.`] : []),
          ...(fall !== null ? [`${name}${fall > 0 ? `The outlet lies ${len(y.plan.dropMm!)} below the drain at the end of ${len(y.plan.runMm!)} of pipe: an even fall of at most ${Math.round(fall * 10) / 10}%. Whether that is enough depends on the pipe and its depth at the start.` : 'The outlet is not lower than the drain: nothing runs there by itself.'}`] : []),
          ...y.notes.map((t) => name + t),
        ];
      }),
      ...(unknown ? ['Which way some roofs beside it drain is not known: their water comes on top, and the depths are the least there would be.'] : []),
    ],
    table: {
      columns: [col('y', 'Courtyard', 12), col('r', 'Rain in all', 12), col('s', 'From the sky', 16), col('f', 'From roofs', 16), col('d', 'Depth with no way out', 22), col('k', 'Door sills', 32)],
      rows: list.flatMap((y, n) => stormRows(y).map((r) => [
        `CY${n + 1}`, `${r.rainIn} in`, gal(r.skyGal), r.roofGal === null ? 'Not known' : r.roofGal ? gal(r.roofGal) : 'None as drawn', `${r.roofGal === null ? 'at least ' : ''}${len(r.depthIn * 25.4)}`,
        !y.doors.length ? 'No door opens onto it' : r.overSills === null ? 'Height of the sills not entered' : r.overSills ? 'Above the sills' : r.roofGal === null ? 'Below the sills without roof water' : 'Below the sills',
      ])),
    },
  };
}

/** The joints between the steel roofs themselves: they are there whatever lies on top, and most of all when nothing does. */
export function roofJointSection(d: Design, marks: ReadonlyMap<string, string>, len: (mm: number) => string): Section | null {
  const { joints, corners } = roofJoints(d);
  if (!joints.length) return null;
  const c = (id: string) => marks.get(id) ?? '?';
  const bare = joints.filter((j) => !j.closed);
  const total = joints.filter((j) => j.kind !== 'wall').reduce((n, j) => n + j.lengthMm, 0);
  return {
    heading: 'Joints between the container roofs',
    level: 2,
    paragraphs: [
      `${joints.length === 1 ? '1 joint' : `${joints.length} joints`}, ${len(total)} between roofs of one height. Two roofs that touch on the drawing are two roofs: nothing makes them one tight roof until a detail does. ${bare.length ? `For ${bare.length === joints.length ? 'none of them' : `${bare.length} of them no material`} ${bare.length === joints.length ? 'is a material' : 'is'} entered under Weatherproofing.` : 'What closes each is as entered; no joint here is an approved detail.'}`,
      `How wide each joint is, is only known when the containers stand: measure it then. Steel 40 ft long grows or shrinks about ${d.units === 'metric' ? `${Math.round(steelMoves(12192))} mm` : `${(steelMoves(12192) / 25.4).toFixed(1)} in`} when it gets 100 °F warmer or colder, so a joint has to let it move. Joint covers, flashing, membrane strips and drainage channels are kinds to talk over with the roofer; whether they get on with the coating and the steel is for their makers to say.`,
      ...(corners.length ? [`${corners.length === 1 ? 'At 1 point' : `At ${corners.length} points`} three or more containers meet (${corners.map((q) => q.containers.map(c).join(', ')).join('; ')}): strips cross there, and a leak is most likely.`] : []),
    ],
    table: {
      columns: [col('m', 'Mark', 7), col('b', 'Between', 12), col('k', 'How they meet', 26), col('l', 'Length', 12), col('s', 'Step', 10), col('w', 'Rain', 28), col('c', 'What closes it', 34)],
      rows: joints.map((j) => [
        j.mark, `${c(j.between[0])} and ${c(j.between[1])}`, `${ROOF_JOINT_KINDS[j.kind]}${j.offset ? ', ends not in line' : ''}`, len(j.lengthMm), j.stepMm ? `${len(j.stepMm)} up` : 'none',
        `${j.takesWater === null ? 'Not known which way the roofs drain' : j.takesWater ? 'Runs to this joint' : 'Runs away from it'}${j.atCourtyard ? '; ends at the courtyard' : ''}`,
        j.closed ? `${j.closed[0]!.toUpperCase()}${j.closed.slice(1)}` : 'Nothing entered',
      ]),
    },
  };
}

/** The roof schedule beside the plan, and what about the roof is open. */
export function roofSection(d: Design, marks: ReadonlyMap<string, string>, len: (mm: number) => string, heading: string): Section {
  const { parts, planMm2, courtyards } = roofSurvey(d);
  const survey = roofingSurvey(d);
  const rf = d.roofing;
  const planOf = new Map<string, RoofPlan>(survey?.plans.map((p) => [p.part.containerId, p]) ?? []);
  const open = courtyards.filter((c) => c.areaMm2 - c.coveredAboveMm2 > 1);
  const openings = Object.values(rf?.openings ?? {});
  const spouts = downspoutPlaces(d);
  const longest = Math.max(0, ...spouts.map((q) => q.servesMm));
  const limit = (rf?.gutters?.maxRunPerDownspoutFt ?? 0) * 304.8;
  const over = spouts.filter((q) => q.over).length;
  return {
    heading,
    pageBreak: true,
    paragraphs: [
      ROOF_NOTICE,
      rf?.system === 'factory' ? 'The original factory steel roofs stay and no new roof is planned. Two roofs that touch are not one tight roof: the seams between them are measured and need a detail of their own. What is not surveyed on a roof is said as not known.' : rf ? `System: ${ROOF_SYSTEM_LABELS[rf.system]}.${parts.some((p) => keepsRoof(rf, p.containerId)) ? ` ${parts.filter((p) => keepsRoof(rf, p.containerId)).map((p) => marks.get(p.containerId)).join(', ')} keep their original steel roofs; where the new roof ends at one of them, the edge needs a detail of its own.` : ''}` : 'No roofing design is entered. The drawing shows the containers’ own steel roofs. They are nearly flat, and water that stands on them or in the seams between them rusts them: choose a roof, its slope and where it drains (Quantities → Roofing).',
      `Roof area seen from above: ${formatArea(planMm2, d.units)}.${open.length ? ` ${open.length === 1 ? 'The courtyard is' : `${open.length} courtyards are`} ${rf?.courtyards?.covered ? 'covered by a roof and counted apart' : 'open to the sky and not in it'}.` : ''}`,
      ...(open.length && !rf?.courtyards?.covered ? [`Open: how rain leaves ${open.length === 1 ? 'the courtyard' : 'each courtyard'}. It is enclosed on all sides, so it needs a drain and an overflow with a way out under or between the containers. ${courtyardWater(d).map((y, n) => `CY${n + 1}: every inch of rain on it${y.roofSf ? ` and on about ${Math.round(y.roofSf)} sq ft of roof that drains into it` : ''} is about ${Math.round(y.galPerInch)} gallons${y.roofSf === 0 ? ' (no roof drains into it as drawn)' : ''}; ${y.doors.length ? `${y.doors.length} door${y.doors.length === 1 ? ' opens' : 's open'}` : 'no door opens'} onto it. ${[...y.faults, ...(y.missing.length ? [`Not entered: ${y.missing.join('; ')}.`] : [])].join(' ')}`).join(' ')}${rf?.drainage?.drains ? ` ${rf.drainage.drains} drain${rf.drainage.drains === 1 ? ' is' : 's are'} entered by number; where they stand is not known.` : ''}`] : []),
      ...(spouts.length ? [`${spouts.length} downspout${spouts.length === 1 ? '' : 's'}, by the longest gutter run entered for one; marked at places clear of doors and windows. The roofer sets them, and where the water goes on the ground is part of the site drainage.${longest > limit + 1 ? ` Moved aside, one of them serves ${len(longest)}, more than the ${len(limit)} entered: add one there.` : ''}${over ? ` ${over} of them ${over === 1 ? 'has' : 'have'} no place clear of a door or window.` : ''}`] : rf?.gutters?.enabled && !rf.gutters.maxRunPerDownspoutFt ? ['Downspouts are not placed: the longest gutter run one of them serves is not entered (Quantities → Roofing).'] : []),
      ...(openings.length ? [`Roof openings, entered by number and not placed on the drawing: ${openings.map((o) => `${o.count} × ${o.label ?? ROOF_OPENING_LABELS[o.kind]} in ${marks.get(o.containerId) ?? 'a container'}`).join(', ')}.`] : []),
    ],
    table: {
      columns: [col('c', 'Container', 10), col('a', 'Area from above', 16), col('h', 'Top of steel above the lowest floor', 24), col('t', 'Shape', 24), col('p', 'Slope', 14), col('w', 'Drains to', 20)],
      rows: parts.map((p) => {
        const pl = planOf.get(p.containerId);
        if (rf && keepsRoof(rf, p.containerId)) {
          const v = rf.surveys?.[p.containerId];
          return [marks.get(p.containerId) ?? '', formatArea(p.planMm2, d.units), len(p.topMm), `Original steel${v?.condition ? `, ${FACTORY_CONDITION_LABELS[v.condition]}` : ''}`, v?.slopeIn12 === undefined ? 'Not measured' : `${v.slopeIn12} in 12`, v?.water ? `Water ${FACTORY_WATER_LABELS[v.water]}` : 'Not surveyed'];
        }
        return [marks.get(p.containerId) ?? '', formatArea(p.planMm2, d.units), len(p.topMm), pl ? ROOF_CONFIG_LABELS[pl.config] : 'Factory roof', pl ? (pl.pitchIn12 === undefined ? 'Missing' : `${pl.pitchIn12} in 12`) : 'Not known', pl ? pl.eaveSides.map((x) => COMPASS[x]).join(' and ') || 'As designed' : 'Not designed'];
      }),
    },
  };
}
