/**
 * Code check (docs/BUILDING-CODES.md): the cited rule beside what the design measures.
 *
 * A rule gives a result only when a person has compared its transcription with the source and is on
 * record for it (`verified`). Until then it is a draft: the check shows the rule and the
 * measurements, and says beside them how they look against the unverified limit: a provisional screening that
 * shows where to look, never a result. Missing data is never a pass.
 */
import { inText, clearOf, isFixedUnit, ENERGY_USES, energyUse, OPENING_DEFS, OUTDOOR_DEFS, formatArea, formatLength, FURNITURE_DEFS, levelHeightsMm, stairRisers, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { HABITABLE, designSnapshot } from '@contain3r/engine';
import { containsPt } from '@contain3r/geometry';
import fl8 from '../../../../data/rules/us-fl/fbc-residential/8th-2023.json';
import fl9 from '../../../../data/rules/us-fl/fbc-residential/9th-2026.json';
import ibc from '../../../../data/rules/us/ibc/2024-containers.json';
import { clearAround, designFacts, glassMm2, isSideHinged, type Facts, type RoomFacts } from './facts.js';
import { LOOK_MM, stairSpace } from './stair-space.js';
import { wallCuts } from './structure.js';

export interface CodeRule {
  id: string;
  section: string;
  topic: string;
  /** what the section asks, in short: not a quotation */
  text: string;
  sourceUrl: string;
  /** how the text was read: on the page, in a search excerpt, in a county’s handout about it, in the edition's supplement, or carried over from the edition before */
  read: 'direct' | 'excerpt' | 'handout' | 'supplement' | 'previous-edition';
  params: Record<string, number>;
  automation: 'automated' | 'assisted' | 'manual';
  exceptions?: string;
}
export interface RulePack {
  jurisdiction: string;
  code: string;
  edition: string;
  effective: { from: string | null; to: string | null };
  transcribedBy: string;
  transcribedAt: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  status: 'draft' | 'active';
  note?: string;
  rules: CodeRule[];
}
export const FLORIDA_PACKS = [fl8, fl9] as unknown as readonly RulePack[];
export const CONTAINER_PACK = ibc as unknown as RulePack;
export const READ_LABELS: Readonly<Record<CodeRule['read'], string>> = {
  direct: 'Read on the source page',
  excerpt: 'Read in a search excerpt only',
  handout: 'Read in a county’s handout about the code, not in the code itself',
  supplement: 'Read in the state’s supplement to this edition',
  'previous-edition': 'Text of the 8th Edition; not compared with this edition',
};

/** The edition for a permit application made on a date (YYYY-MM-DD). */
export const editionFor = (date: string): RulePack => [...FLORIDA_PACKS].reverse().find((p) => !p.effective.from || date >= p.effective.from)!;

/** Someone's record of having compared one rule with its source. */
export interface RuleReview {
  by: string;
  at: string;
  /** ruleStamp of what they compared: a changed rule has to be compared again */
  stamp: string;
}
export const ruleKey = (p: RulePack, r: CodeRule) => `${p.jurisdiction}|${p.edition}|${r.id}`;
export const ruleStamp = (r: CodeRule) => JSON.stringify([r.section, r.text, r.params, r.sourceUrl]);
export type RuleReviews = Readonly<Record<string, RuleReview>>;
export function reviewOf(p: RulePack, r: CodeRule, reviews: RuleReviews): { by: string; at: string } | null {
  if (p.status === 'active' && p.verifiedBy && p.verifiedAt) return { by: p.verifiedBy, at: p.verifiedAt };
  const v = reviews[ruleKey(p, r)];
  return v && v.by.trim() && v.stamp === ruleStamp(r) ? { by: v.by, at: v.at } : null;
}

export const CODE_RESULTS = {
  below: 'Fail: does not meet the rule',
  unknown: 'Missing information',
  product: 'Missing product data: the drawn size of a unit does not say it',
  confirm: 'Professional review required',
  compare: 'Not verified: nobody has compared the rule with its source',
  meets: 'Pass: the drawn sizes meet the rule',
  none: 'Not applicable: nothing like it in the design',
  outside: 'Not applicable: the design is outside this method',
} as const;
export type CodeResult = keyof typeof CODE_RESULTS;
/** How a design looks against a rule nobody has compared with its source. */
export const SCREENING = {
  short: 'Provisional: looks short of it',
  product: 'Provisional: product data decides',
  open: 'Provisional: the design does not say',
  enough: 'Provisional: nothing short found',
} as const;
export type Screening = keyof typeof SCREENING;
/** what a window, door, shower or fan has to say itself */
const BY_PRODUCT: ReadonlySet<string> = new Set(['escape-count', 'escape-area', 'escape-size', 'escape-sill', 'exit-door', 'light', 'air', 'bath-air', 'exhaust']);

interface Measure {
  /** “Bedroom 2: 6 ft 10 in” */
  text: string;
  ids?: string[];
  /** against a verified rule; null when the design does not say */
  ok: (p: Record<string, number>) => boolean | null;
}
export interface CodeRow {
  rule: CodeRule;
  review: { by: string; at: string } | null;
  result: CodeResult;
  /** only without a review: what the measurements look like against the limits as copied */
  screening: Screening | null;
  measured: { text: string; ids?: string[]; below?: boolean; short?: boolean }[];
}

const IN = 25.4;
const SF = 92903.04;
/**
 * A size of the whole unit against a limit for what is clear when it stands open, or for its glass.
 * Less is a certain fail; enough proves nothing, because frames and sashes take some of it.
 */
const unitAtLeast = (size: number, limit: number): false | null => (size + TOL < limit ? false : null);
/** glass that does not open: never a way out, never fresh air */
const isFixed = isFixedUnit;
const isDoor = (o: OpeningEntity) => OPENING_DEFS[o.type].kind === 'door';
/** what is clear when it stands open: from the data sheet when entered, else the whole unit, which proves only a shortfall */
const opens = (o: OpeningEntity) => { const c = clearOf(o); return c?.widthMm && c.heightMm ? { w: c.widthMm, h: c.heightMm, known: true } : { w: o.widthMm, h: o.heightMm, known: false }; };
const atLeast = (known: boolean, size: number, limit: number): boolean | null => (known ? size + TOL >= limit : unitAtLeast(size, limit));
const both = (a: boolean | null, b: boolean | null): boolean | null => (a === false || b === false ? false : a === null || b === null ? null : true);
/** drawn sizes are rounded to the millimetre */
/** sizes are stored in whole millimetres: half of one is rounding, more is a real shortfall */
const TOL = 0.5;

/** by the use in the room schedule, so that the plans and the checks mean the same rooms; a room nobody named may be lived in */
const habitable = (r: RoomFacts) => HABITABLE.has(r.use) || r.use === 'unassigned';

/** the room beside a way through it, from wall to wall across its length, whatever stands there */
function between(r: RoomFacts, h: RoomFacts['halls'][number]): number {
  const floor = r.finished?.rects ?? [];
  const along = h.bounds.maxX - h.bounds.minX >= h.bounds.maxY - h.bounds.minY ? 'x' : 'y';
  const [lo, hi, a, b] = along === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const);
  const at = [...new Set(floor.flatMap((q) => [q[lo], q[hi]]))].filter((v) => v > h.bounds[lo] && v < h.bounds[hi]);
  const cuts = [h.bounds[lo], ...at.sort((p, q) => p - q), h.bounds[hi]];
  const m = (h.bounds[a] + h.bounds[b]) / 2;
  let least = Infinity;
  for (let i = 1; i < cuts.length; i++) {
    const x = (cuts[i - 1]! + cuts[i]!) / 2;
    // the pieces of floor across this place, joined where they touch, and the one the way is in
    const strips = floor.filter((q) => q[lo] <= x && q[hi] >= x).map((q) => [q[a], q[b]] as const).sort((p, q) => p[0] - q[0]);
    let [s, e] = [NaN, NaN];
    for (const [p, q] of strips) {
      if (Number.isNaN(s) || p > e + 1) { if (s <= m && e >= m) break; [s, e] = [p, q]; } else e = Math.max(e, q);
    }
    if (s <= m && e >= m) least = Math.min(least, e - s);
  }
  return Number.isFinite(least) ? least : h.widthMm;
}

function measures(f: Facts): Record<string, () => Measure[]> {
  const d = f.d;
  const len = (mm: number) => formatLength(mm, d.units);
  const area = (mm2: number) => formatArea(mm2, d.units);
  const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
  const rooms = f.rooms;
  // wherever people sleep: the way out and the alarm are needed there, bedroom or not
  const bedrooms = rooms.filter((r) => r.sleeps);
  const outside = (r: RoomFacts) => r.openings.filter((o) => o.outside && o.o.type !== 'cutout').map((o) => o.o);
  const all = Object.values(d.entities);
  const name = (o: OpeningEntity) => inText(OPENING_DEFS[o.type].label);
  const windows = (r: RoomFacts) => outside(r).filter((o) => OPENING_DEFS[o.type].kind === 'window' || o.sillMm < 50);
  const furniture = (type: RegExp) => rooms.flatMap((r) => r.furniture.filter((e) => type.test(e.type)).map((e) => ({ r, e })));
  const heights = levelHeightsMm(d);
  const stairs = all.flatMap((e) => {
    const i = e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'stairs' ? d.levels.findIndex((l) => l.id === e.levelId) : -1;
    return e.kind === 'outdoor' && i >= 0 && i < d.levels.length - 1 ? [{ e, label: `${OUTDOOR_DEFS[e.type].label}, ${d.levels[i]!.name}`, g: stairRisers(e, heights[i]!) }] : [];
  });
  const ground = d.levels[0]?.id;
  const exits = f.openings.filter((o) => o.outside && o.o.levelId === ground && isSideHinged(o.o)).map((o) => o.o);
  const ceiling = (rs: RoomFacts[]): Measure[] => rs.map((r) => ({ text: `${r.name}: ${len(r.ceilingMm)}`, ok: (p) => r.ceilingMm + TOL >= p.minIn! * IN }));
  const toilets = furniture(/^toilet$/);
  const around = toilets.map((t) => ({ ...t, ...clearAround(f, t.r, t.e) }));
  /** each bedroom's best opening for a measure */
  const best = (score: (o: OpeningEntity) => number, say: (o: OpeningEntity) => string, ok: (o: OpeningEntity, p: Record<string, number>) => boolean | null): Measure[] =>
    bedrooms.map((r) => {
      const ways = windows(r).filter((x) => !isFixed(x)).sort((a, b) => Number(opens(b).known) - Number(opens(a).known) || score(b) - score(a));
      const o = ways[0];
      // one that is enough is enough, and one nobody knows may be
      return o ? { text: `${r.name}, ${name(o)}: ${say(o)}`, ids: [o.id], ok: (p) => { const all = ways.map((x) => ok(x, p)); return all.includes(true) ? true : all.includes(null) ? null : false; } } : { text: `${r.name}: no door to the outside and no window that could open`, ok: () => false };
    });
  const steel = wallCuts(d);
  const boxName = (id: string) => {
    const c = d.entities[id];
    return c?.kind === 'container' ? c.label || c.spec : id;
  };
  const yards = designSnapshot(d).courtyards;
  const beyond = new Map(f.openings.map((o) => [o.o.id, o]));
  const intoYard = (o: OpeningEntity) => { const p = beyond.get(o.id)?.beyond; return !!p && yards.some((y) => y.levelId === o.levelId && y.rects.some((q) => containsPt(q, p))); };
  return {
    'room-area': () => rooms.filter((r) => habitable(r) && r.kind !== 'kitchen').map((r) => ({ text: `${r.name}: ${area(r.areaMm2)}`, ok: (p) => r.areaMm2 >= p.minSqft! * SF })),
    // a recess narrower than the rest is for a person to judge; a room whose main part is too narrow is too narrow
    'room-width': () => rooms.filter((r) => habitable(r) && r.kind !== 'kitchen').map((r) => ({
      text: `${r.name}: ${r.narrowMm === null || r.mainMm === null ? 'no floor left between the finishes' : r.mainMm - r.narrowMm > 25 ? `${len(r.mainMm)} in its main part, ${len(r.narrowMm)} at its narrowest` : len(r.narrowMm)}`,
      ok: (p) => (r.narrowMm === null || r.mainMm === null ? null : r.narrowMm + TOL >= p.minIn! * IN ? true : r.mainMm + TOL >= p.minIn! * IN ? null : false),
    })),
    ceiling: () => ceiling(rooms.filter((r) => habitable(r) || r.use === 'circulation')),
    'ceiling-bath': () => ceiling(rooms.filter((r) => ['bathroom', 'laundry'].includes(r.kind))),
    'escape-count': () => bedrooms.map((r) => {
      const [ways, fixed] = [windows(r).filter((o) => !isFixed(o)), windows(r).filter(isFixed).length];
      // a courtyard closed by containers is outdoors and still no way out: whoever stands there goes back through the home
      const shut = ways.filter(intoYard).length;
      const doors = ways.filter((o) => isDoor(o) && !intoYard(o)).length;
      return { text: `${r.name}: ${ways.length} window${ways.length === 1 ? '' : 's'} or doors to the outside${shut ? `, ${shut === ways.length ? (shut === 1 ? 'which opens' : 'all') : `${shut} of them`} into a courtyard closed by containers: the way on from there is not shown` : ''}${fixed ? `, and ${fixed} window${fixed === 1 ? '' : 's'} that cannot open` : ''}${doors ? '' : '; whether a window opens is not in the design'}`, ok: (p) => (ways.length < p.min! ? false : doors >= p.min! ? true : null) };
    }),
    'escape-area': () => best((o) => opens(o).w * opens(o).h, (o) => (opens(o).known ? `${area(opens(o).w * opens(o).h)} clear, by its data sheet` : `${area(o.widthMm * o.heightMm)} whole unit; its clear opening is not in the design`), (o, p) => atLeast(opens(o).known, opens(o).w * opens(o).h, (o.levelId === ground ? p.gradeSqft! : p.minSqft!) * SF)),
    'escape-size': () => best((o) => Math.min(opens(o).w / 20, opens(o).h / 24), (o) => `${len(opens(o).w)} wide × ${len(opens(o).h)} high, ${opens(o).known ? 'clear, by its data sheet' : 'whole unit; its clear opening is not in the design'}`, (o, p) => both(atLeast(opens(o).known, opens(o).w, p.minWideIn! * IN), atLeast(opens(o).known, opens(o).h, p.minHighIn! * IN))),
    'escape-sill': () => best((o) => -o.sillMm - (clearOf(o)?.fromMm ?? 0), (o) => (clearOf(o)?.fromMm !== undefined ? `opening part starts ${len(o.sillMm + clearOf(o)!.fromMm!)} above the floor, by its data sheet` : `bottom of the ${isDoor(o) ? 'door' : 'unit; its opening part starts higher,'} ${len(o.sillMm)} above the floor`), (o, p) => (o.sillMm + (clearOf(o)?.fromMm ?? 0) > p.maxIn! * IN + TOL ? false : isDoor(o) || clearOf(o)?.fromMm !== undefined ? true : null)),
    'exit-door': () => (exits.length ? exits.map((o) => ({ text: `${OPENING_DEFS[o.type].label}: ${len(opens(o).w)} × ${len(opens(o).h)}, ${opens(o).known ? 'clear, by its data sheet' : 'whole unit; its clear width is not in the design'}`, ids: [o.id], ok: (p: Record<string, number>) => both(atLeast(opens(o).known, opens(o).w, p.minWideIn! * IN), atLeast(opens(o).known, opens(o).h, p.minHighIn! * IN)) })) : [{ text: 'No side-hinged door to the outside on the ground floor', ok: () => false }]),
    // a way between furniture in a room is an aisle, not a hallway: furniture moves. It is shown, and a person decides
    hall: () => [
      ...rooms.flatMap((r) => r.halls.map((h) => ({ text: `${h.name} in ${r.name}, past the furniture: ${len(h.widthMm)}${between(r, h) - h.widthMm > 25 ? `; between the walls ${len(between(r, h))}` : ''}`, ok: (p: Record<string, number>) => (h.widthMm + TOL >= p.minIn! * IN ? true : r.use !== 'circulation' && between(r, h) + TOL >= p.minIn! * IN ? null : false) }))),
      ...rooms.filter((r) => r.use === 'circulation').map((r) => ({ text: `${r.name}: ${r.narrowMm === null ? 'no floor left between the finishes' : len(r.narrowMm)}`, ok: (p: Record<string, number>) => (r.narrowMm === null ? null : r.narrowMm + TOL >= p.minIn! * IN) })),
    ],
    'stair-width': () => stairs.map((s) => ({ text: `${s.label}: ${len(s.e.widthMm)}`, ids: [s.e.id], ok: (p) => s.e.widthMm + TOL >= p.minIn! * IN })),
    'stair-riser': () => stairs.map((s) => ({ text: `${s.label}: ${s.g.risers} risers of ${len(s.g.riserMm)}`, ids: [s.e.id], ok: (p) => s.g.riserMm <= p.maxIn! * IN + TOL })),
    'stair-tread': () => stairs.map((s) => ({ text: `${s.label}: ${len(s.g.goingMm)}`, ids: [s.e.id], ok: (p) => s.g.goingMm + TOL >= p.minIn! * IN })),
    'stair-head': () => stairs.flatMap((s) => {
      const q = stairSpace(f, s.e);
      if (!q) return [];
      return [{ text: `${s.label}: ${q.headMm === null ? 'nothing drawn above it' : `${len(q.headMm)} over the steps, under ${q.under}`}${s.e.type === 'stairsInterior' ? ', with a floor opening as long and wide as the flight' : ''}`, ids: [s.e.id], ok: (p: Record<string, number>) => q.headMm === null || q.headMm + TOL >= p.minIn! * IN }];
    }),
    'stair-landing': () => stairs.flatMap((s) => {
      const q = stairSpace(f, s.e);
      if (!q) return [];
      const said = (mm: number) => (mm >= LOOK_MM ? `${len(LOOK_MM)} or more` : len(mm));
      return ([['foot', q.footMm], ['head', q.topMm]] as const).map(([end, mm]) => ({ text: `${s.label}: ${said(mm)} of free floor straight ahead at its ${end}, over its width`, ids: [s.e.id], ok: (p: Record<string, number>) => mm + TOL >= p.minIn! * IN }));
    }),
    handrail: () => stairs.map((s) => ({ text: `${s.label}: ${s.g.risers} risers; ${s.e.railMm === undefined ? 'no handrail is entered' : `handrail ${len(s.e.railMm)} above the steps; the height a code asks for is not compared here`}`, ids: [s.e.id], ok: (p) => (s.g.risers < p.risers! || s.e.railMm !== undefined ? true : null) })),
    guards: () => all.flatMap((e) => (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' && e.type !== 'framedFloor' && e.levelId !== ground ? [{ text: `${OUTDOOR_DEFS[e.type].label}, ${f.levelName(e.levelId)}: ${e.guardMm === undefined ? 'no height of its guard is entered' : `guard ${len(e.guardMm)} high`}`, ids: [e.id], ok: (p: Record<string, number>) => (e.guardMm === undefined ? null : e.guardMm + TOL >= p.minIn! * IN) }] : [])),
    smoke: () => {
      const has = (r: RoomFacts) => r.devices.some((e) => e.type === 'smokeAlarm');
      const levels = [...new Set(rooms.map((r) => r.room.levelId))];
      return [
        ...bedrooms.map((r) => ({ text: `${r.name}: ${has(r) ? 'alarm placed' : 'no alarm'}`, ok: () => has(r) })),
        ...levels.map((l) => {
          const n = rooms.filter((r) => r.room.levelId === l && !r.sleeps && has(r)).length;
          return { text: `${f.levelName(l)}: ${n || 'no'} alarm${n === 1 ? '' : 's'} outside the bedrooms`, ok: () => n > 0 };
        }),
      ];
    },
    co: () => {
      // the alarm of the library is for smoke and carbon monoxide
      const uses = [...new Set(all.flatMap((e) => (e.kind === 'furniture' || e.kind === 'device' ? (energyUse(e.type) ?? []) : [])))];
      const gas = uses.filter((u) => d.energy?.[u] === 'gas').map((u) => ENERGY_USES[u].toLowerCase());
      const open = uses.filter((u) => !d.energy?.[u]).map((u) => ENERGY_USES[u].toLowerCase());
      const burns = gas.length ? `gas is chosen for: ${gas.join(', ')}` : open.length ? `electric or gas is not chosen for: ${open.join(', ')}` : 'no appliance in the design burns fuel';
      const garage = Object.values(d.spaces ?? {}).some((t) => t.sort === 'garage');
      return bedrooms.map((r) => {
        const near = Math.min(...all.flatMap((e) => (e.kind === 'device' && e.type === 'smokeAlarm' && e.levelId === r.room.levelId ? r.room.rects.map((q) => Math.hypot(Math.max(q.minX - e.cx, 0, e.cx - q.maxX), Math.max(q.minY - e.cy, 0, e.cy - q.maxY))) : [])));
        const alarm = near === Infinity ? 'no smoke and CO alarm on this floor' : near < 1 ? 'smoke and CO alarm in the room' : `nearest smoke and CO alarm ${len(near)} away`;
        return { text: `${r.name}: ${alarm}; ${burns}. ${garage ? 'A room is named a garage: one attached to the home asks for the alarm' : 'No garage or fireplace is in the design'}`, ok: (p) => (near <= p.withinFt! * 304.8 ? true : gas.length || garage ? false : null) };
      });
    },
    'toilet-side': () => around.map((t) => ({ text: `${t.r.name}: ${len(t.sideMm)} from the middle to the nearest side`, ids: [t.e.id], ok: (p) => t.sideMm + TOL >= p.minIn! * IN })),
    'toilet-front': () => around.map((t) => ({ text: `${t.r.name}: ${len(t.frontMm)} clear in front`, ids: [t.e.id], ok: (p) => t.frontMm + TOL >= p.minIn! * IN })),
    shower: () => furniture(/^shower/).map(({ r, e }) => {
      const q = FURNITURE_DEFS[e.type];
      const b: [number, number] = [q.widthMm, q.depthMm];
      return { text: `${r.name}: ${len(b[0])} × ${len(b[1])} outside`, ids: [e.id], ok: (p) => b[0] * b[1] >= p.minSqin! * IN * IN && Math.min(...b) + TOL >= p.minIn! * IN };
    }),
    fixtures: () => {
      // a basin is a bathroom's own: a kitchen sink never stands in for it
      const count = (rs: readonly RoomFacts[], t: RegExp) => rs.reduce((s, r) => s + r.furniture.filter((e) => t.test(e.type)).length, 0);
      const baths = rooms.filter((r) => r.furniture.some((e) => /^(toilet|vanity|bathtub|tub|shower)/.test(e.type)));
      const said = (a: number, b: number, c: number) => `${a} toilet${a === 1 ? '' : 's'}, ${b} bathroom basin${b === 1 ? '' : 's'}, ${c} tub${c === 1 ? '' : 's'} or shower${c === 1 ? '' : 's'}`;
      const of = (rs: readonly RoomFacts[]) => [count(rs, /^toilet$/), count(rs, /^vanity/), count(rs, /^(tub|bathtub|shower)/)] as const;
      const [a, b, c] = of(baths);
      return [
        { text: `The home: ${said(a, b, c)}`, ok: () => a > 0 && b > 0 && c > 0 },
        // each room with a toilet needs its own basin; a tub or shower is only needed once
        ...baths.filter((r) => count([r], /^toilet$/) > 0).map((r) => {
          const q = of([r]);
          return { text: `${r.name}: ${said(...q)}`, ids: r.furniture.filter((e) => e.type === 'toilet').map((e) => e.id), ok: () => q[1] > 0 };
        }),
      ];
    },
    'kitchen-sink': () => rooms.filter((r) => r.furniture.some((e) => e.type === 'stove') || r.kind === 'kitchen').map((r) => {
      // an island is drawn without a sink
      const has = r.furniture.some((e) => e.type === 'sink');
      return { text: `${r.name}: ${has ? 'sink drawn' : 'no sink drawn'}`, ok: () => has };
    }),
    light: () => rooms.filter(habitable).map((r) => {
      const panes = outside(r).filter((o) => glassMm2(o) > 0 || clearOf(o)?.glassMm2);
      const g = panes.reduce((s, o) => s + (clearOf(o)?.glassMm2 ?? glassMm2(o)), 0) / Math.max(1, r.areaMm2);
      // glass on record counts by itself, whatever the others turn out to have
      const sure = panes.reduce((s, o) => s + (clearOf(o)?.glassMm2 ?? 0), 0) / Math.max(1, r.areaMm2);
      const known = panes.length > 0 && panes.every((o) => clearOf(o)?.glassMm2);
      return { text: known ? `${r.name}: glass is ${pct(g)} of the floor area, by the data sheets` : `${r.name}: windows and glass doors are ${pct(g)} of the floor area, whole units; the glass alone is less`, ok: (p) => (g * 100 < p.minPct! ? false : sure * 100 >= p.minPct! ? true : null) };
    }),
    air: () => rooms.filter(habitable).map((r) => {
      const ways = outside(r).filter((o) => !isFixed(o));
      const share = (of: OpeningEntity[]) => of.reduce((s, o) => s + (clearOf(o)?.airMm2 ?? opens(o).w * opens(o).h), 0) / Math.max(1, r.areaMm2);
      const [g, sure] = [share(ways), share(ways.filter((o) => clearOf(o)?.airMm2 || opens(o).known))];
      return { text: ways.length && ways.every((o) => clearOf(o)?.airMm2 || opens(o).known) ? `${r.name}: windows and doors open ${pct(g)} of the floor area, by the data sheets` : `${r.name}: windows and doors that could open are ${pct(g)} of the floor area, whole units; how far they open is not in the design`, ok: (p) => (g * 100 < p.minPct! ? false : sure * 100 >= p.minPct! ? true : null) };
    }),
    'bath-air': () => rooms.filter((r) => r.kind === 'bathroom').map((r) => {
      const fan = r.devices.some((e) => e.type === 'exhaustFan');
      const g = outside(r).reduce((s, o) => s + (isFixed(o) ? 0 : glassMm2(o)), 0);
      return { text: `${r.name}: ${fan ? 'exhaust fan' : 'no exhaust fan'}, ${area(g)} of window that could open`, ok: (p) => fan || (g >= p.minSqft! * SF ? null : false) };
    }),
    exhaust: () => [{ text: 'Fan and hood ratings are not in the design', ok: () => null }],
    heat: () => [{ text: 'Heating is not sized in the design', ok: () => null }],
    'ibc-single': () => {
      const n = all.filter((e) => e.kind === 'container').length;
      return [{ text: `${n} container${n === 1 ? '' : 's'}${n > 1 ? ': outside this simplified method, so the structure needs a full analysis by an engineer' : ''}`, ok: () => n === 1 }];
    },
    'ibc-frame': () => [{ text: `${steel.length} walls with steel cut away; whether a rail or post is touched depends on the shop drawings`, ok: () => null }],
    'ibc-half': () => steel.map((w) => ({ text: `${boxName(w.containerId)}, ${w.side} wall: ${pct(w.cutMm / w.lengthMm)}`, ids: [w.containerId, ...w.ids], ok: (p) => (w.cutMm / w.lengthMm) * 100 <= p.maxPct! })),
    'ibc-four': () => steel.map((w) => ({ text: `${boxName(w.containerId)}, ${w.side} wall: ${len(w.wholeMm)} whole`, ids: [w.containerId, ...w.ids], ok: (p) => w.wholeMm + TOL >= p.minFt! * 304.8 })),
  };
}

/** The residential code is for homes of one or two families of up to this many stories; taller ones follow the building code. */
export const RESIDENTIAL_STORIES = 3;
export const storiesOf = (d: Design) => d.levels.filter((l) => Object.values(d.entities).some((e) => e.kind === 'container' && e.levelId === l.id)).length;
/** whether this code is for a building like this one, before any of its rules is looked at */
export const packApplies = (d: Design, pack: Pick<RulePack, 'code'>) => !/Residential/.test(pack.code) || storiesOf(d) <= RESIDENTIAL_STORIES;

const STATES = 'Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY'
  .split(',').map((x) => [x.slice(0, -3), x.slice(-2)] as const);
/** The state the entered location ends with, when it is another than Florida; null when it is Florida, not entered or not understood. */
export function otherState(d: Design): string | null {
  const said = String(d.conditions?.location?.value ?? '').replace(/\([^)]*\)/g, '').replace(/,?\s*(USA?|United States)\.?\s*$/i, '').replace(/\s+\d{5}(-\d{4})?\s*$/, '').trim();
  const last = said.split(',').at(-1)!.trim();
  return STATES.find(([name, code]) => last.toLowerCase() === name.toLowerCase() || last === code || (said === last && said.endsWith(` ${code}`)))?.[0] ?? null;
}

export function codeCheck(d: Design, pack: RulePack, reviews: RuleReviews = {}, facts: Facts = designFacts(d)): CodeRow[] {
  const m = measures(facts);
  const containers = Object.values(d.entities).filter((e) => e.kind === 'container').length;
  const applies = packApplies(d, pack);
  // another state's code may be the same or not: a comparison with Florida's is a hint there, and no result
  const elsewhere = pack.jurisdiction === 'US-FL' && otherState(d) !== null;
  return pack.rules.map((rule): CodeRow => {
    const review = reviewOf(pack, rule, reviews);
    const found = m[rule.id]?.() ?? [];
    // the limits of a method for one container say nothing about several
    const outside = !applies || (rule.id.startsWith('ibc-') && rule.id !== 'ibc-single' && containers !== 1);
    const oks = outside ? [] : found.map((x) => x.ok(rule.params));
    const open = BY_PRODUCT.has(rule.id) ? 'product' : 'unknown';
    // a draft rule gives no result: how it looks is said apart, as provisional
    const screening: Screening | null = review || !oks.length ? null : oks.includes(false) ? 'short' : oks.includes(null) ? (open === 'product' ? 'product' : 'open') : 'enough';
    const result: CodeResult = outside && found.length ? 'outside' : !found.length ? 'none' : !review ? 'compare' : oks.includes(false) ? 'below' : oks.includes(null) ? open : rule.automation === 'automated' && !elsewhere ? 'meets' : 'confirm';
    return { rule, review, result, screening, measured: found.map((x, i) => ({ text: x.text, ...(x.ids ? { ids: x.ids } : {}), ...(oks[i] === false ? (review ? { below: true } : { short: true }) : {}) })) };
  });
}
