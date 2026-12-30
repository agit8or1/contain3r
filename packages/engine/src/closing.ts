/**
 * What has to be right before a wall or ceiling is closed (owner's brief 2026-12-30, section 3): edges of boards with
 * nothing behind them, and pipe joints nobody could reach afterwards. Read from the build-ups and fixtures of the design.
 */
import { SURFACE_LABELS, systemFor, systemForSide, type Design, type InsulationSystem, type SurfaceClass } from '@contain3r/model/v4';
import { sideNames } from '@contain3r/geometry';
import { applicableLayers, insulationSurvey } from './insulation.js';
import { plumbingPlan } from './plumbing.js';

/** boards are 4 ft wide */
const BOARD_IN = 48;
const WALLS = [['exterior-wall', 'exterior'], ['courtyard-wall', 'courtyard'], ['shared-wall', 'shared'], ['unconditioned-wall', 'unconditioned']] as const;
const CEILINGS = [['roof', 'roofIn'], ['ceiling-shared', 'ceilingSharedIn']] as const;

export interface BoardSeam {
  surface: SurfaceClass;
  system: string;
  /** spacing of the framing behind the board as entered, in */
  spacingIn: number | null;
  /** lands: every 4 ft edge can fall on framing. bare: it cannot, or there is no framing. open: not entered */
  state: 'lands' | 'bare' | 'open';
  text: string;
}
/** Whether the long edges of boards set across the framing can fall on it; one line for each build-up in use. */
export function boardSeams(d: Design): BoardSeam[] {
  const ins = d.insulation;
  if (!ins) return [];
  const uses = new Map<string, { surface: SurfaceClass; s: InsulationSystem }>();
  const use = (surface: SurfaceClass, s: InsulationSystem | null, own: unknown = null) => { if (s) uses.set(`${surface}|${s.id}|${JSON.stringify(own)}`, { surface, s }); };
  for (const c of insulationSurvey(d).containers) {
    const e = d.entities[c.id];
    if (!c.conditioned || e?.kind !== 'container') continue;
    const names = sideNames(e);
    for (const at of Object.keys(names) as (keyof typeof names)[]) for (const [surface, kind] of WALLS) if (c.surfaces.sides[at][kind] > 0) use(surface, systemForSide(ins, c.id, names[at], surface), ins.faces?.[c.id]?.[names[at]]);
    for (const [surface, area] of CEILINGS) if (c.surfaces[area] > 0) use(surface, systemFor(ins, c.id, surface));
  }
  const out = [...uses.values()].flatMap(({ surface, s }): BoardSeam[] => {
    const { inside } = applicableLayers(s, surface);
    const board = inside.findIndex((l) => l.kind === 'drywall' || (l.kind === 'thermal-barrier' && l.barrier === 'gypsum'));
    if (board < 0) return [];
    const frame = inside.slice(0, board).reverse().find((l) => l.kind === 'service-cavity' && l.framing !== 'none');
    const base = { surface, system: s.name, spacingIn: frame?.spacingIn ?? null };
    const where = `${SURFACE_LABELS[surface]} (${s.name})`;
    if (!frame) return [{ ...base, state: 'bare', text: `${where}: there is no framing behind the board, so nothing holds its edges.` }];
    if (!frame.spacingIn) return [{ ...base, state: 'open', text: `${where}: the spacing of the framing is not entered, so it is not known whether the edges of the boards fall on it.` }];
    const bays = BOARD_IN / frame.spacingIn;
    return Math.abs(bays - Math.round(bays)) * frame.spacingIn <= 0.25
      ? [{ ...base, state: 'lands', text: `${where}: framing at ${frame.spacingIn} in can carry each edge of a 4 ft board, if the first board starts in the middle of a member.` }]
      : [{ ...base, state: 'bare', text: `${where}: framing at ${frame.spacingIn} in misses the edges of 4 ft boards. Change the spacing, or add blocking at the edges.` }];
  });
  // the same words for several sides are one line
  return [...new Map(out.map((x) => [x.text, x])).values()];
}

export interface ReachPlace {
  id: string;
  mark: string;
  levelId: string;
  label: string;
  what: string;
}
/** Fixtures whose valve, trap or drain joint is behind a finished surface: each needs a panel that opens, or another way in. */
export function reachPlaces(d: Design): ReachPlace[] {
  return plumbingPlan(d).fixtures.flatMap((f): ReachPlace[] => {
    const what = /^shower/.test(f.type)
      ? 'the mixing valve in the wall'
      : f.type === 'bathtubShower' || f.type === 'bathtub'
        ? 'the mixing valve in the wall, and the trap and overflow under the tub'
        : f.type === 'tubFreestanding'
          ? 'the trap under the floor'
          : f.type === 'washer'
            ? 'the valves and drain box in the wall'
            : null;
    return what ? [{ id: f.id, mark: f.mark, levelId: f.levelId, label: f.label, what }] : [];
  });
}
