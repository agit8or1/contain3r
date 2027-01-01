/**
 * Whether what goes into a wall fits in it (owner's brief 2026-12-30, section 4): the box of an outlet or switch, and the
 * drain behind a basin or washer, against the clear depth of the wall they are drawn at.
 *
 * Nothing passes on a guess. A pipe whose outside is thicker than the clear depth fails. One that is thinner is still
 * unverified: its fittings, slope, insulation and fixings take room that is not drawn. A box is unverified until its
 * real depth is entered. No wall is taken to be deep enough because walls usually are.
 */
import { FURNITURE_DEFS, deviceDef, formatLength, frontSize, furnitureFront, type ContainerEntity, type Design, type DeviceEntity, type FurnitureEntity, type InsulationSystem, type WallEntity, systemForSide, type FaceSide } from '@contain3r/model/v4';
import { containerRect, containsPt, sideNames, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import { atSteel, DRAIN_OD_MM, circuits, applicableLayers, insulationSurvey, plumbingPlan, shellOthers, shellSurvey, soundSurvey } from '@contain3r/engine';
import type { Remark } from './surroundings.js';

/** the four answers of the brief; "verified" only from entered data */
export type FitStatus = 'verified' | 'failed' | 'unverified' | 'not-applicable';
export interface ServiceFit {
  id: string;
  what: 'box' | 'drain';
  /** the container or inner wall it is at; null: at none */
  hostId: string | null;
  /** clear depth behind the lining, mm; null when no build-up says it */
  clearMm: number | null;
  /** what is known to be needed at least, mm; null when not known */
  needMm: number | null;
  status: FitStatus;
  text: string;
  /** what has to be known before it can be verified */
  missing: string[];
}
export interface ServiceFacts {
  /** depth of the boxes used, from their data sheet, with the room the cable needs behind them */
  boxDepthMm?: number;
  /** room inside a box, cubic inches */
  boxCuIn?: number;
}

/** ½ in gypsum board on both faces of an inner wall: how the inner walls of this program are drawn and taken off */
const BOARD_MM = 12.7;
/** a thing this near to a wall stands or hangs at it */
const AT_MM = 260;
/** drains that leave through a wall; those of toilets, showers and tubs leave through the floor */
const WALL_DRAIN = /^(sink|vanity|washer)/;

interface Place {
  id: string;
  clearMm: number | null;
  steel: boolean;
  /** the side of a container, by its own name */
  side?: FaceSide;
  /** why the clear depth is not known, or that there is none */
  note: string | null;
}

/** Room for services in one build-up: its enabled service cavities, inside the steel. */
export function clearOf(s: InsulationSystem | null, surface: Parameters<typeof applicableLayers>[1]): { mm: number | null; note: string | null } {
  if (!s) return { mm: null, note: 'No build-up is chosen for this wall.' };
  const cavities = applicableLayers(s, surface).inside.filter((l) => l.kind === 'service-cavity');
  if (!cavities.length) return { mm: 0, note: 'Its build-up has no service cavity.' };
  if (cavities.some((l) => !l.thicknessMm)) return { mm: null, note: 'The depth of its service cavity is not entered.' };
  return { mm: Math.max(...cavities.map((l) => l.thicknessMm!)), note: null };
}

/** The wall at a point: an inner wall before the steel behind it. */
function placeAt(d: Design, levelId: string, p: Pt): Place | null {
  const es = Object.values(d.entities);
  const grown = (r: Rect, mm: number): Rect => ({ minX: r.minX - mm, maxX: r.maxX + mm, minY: r.minY - mm, maxY: r.maxY + mm });
  const wall = es.find((e): e is WallEntity => e.kind === 'wall' && e.levelId === levelId && containsPt(grown(wallObstacle(e, 0), 40), p));
  if (wall) return { id: wall.id, clearMm: Math.max(0, wall.thicknessMm - 2 * BOARD_MM), steel: false, note: null };
  for (const c of es) {
    if (c.kind !== 'container' || c.levelId !== levelId) continue;
    const r = containerRect(c as ContainerEntity);
    if (!containsPt(grown(r, 20), p)) continue;
    const far = { minX: p.x - r.minX, maxX: r.maxX - p.x, minY: p.y - r.minY, maxY: r.maxY - p.y };
    const side = (Object.keys(far) as (keyof typeof far)[]).sort((a, b) => far[a] - far[b])[0]!;
    if (far[side] > AT_MM) continue;
    if (!d.insulation) return { id: c.id, clearMm: null, steel: true, note: 'No build-up is chosen for this wall.' };
    const own = insulationSurvey(d).containers.find((x) => x.id === c.id);
    const v = own?.surfaces.sides[side];
    if (!own?.conditioned || !v) return { id: c.id, clearMm: null, steel: true, note: 'This container is not heated or cooled: no build-up applies.' };
    const kinds = ([['exterior-wall', v.exterior], ['courtyard-wall', v.courtyard], ['shared-wall', v.shared], ['unconditioned-wall', v.unconditioned]] as const).filter(([, len]) => len > 0);
    if (!kinds.length) continue;
    // where one side is part outside and part shared, the shallower one counts: which of them is behind it is not told here
    const all = kinds.map(([k]) => clearOf(systemForSide(d.insulation!, c.id, sideNames(c as ContainerEntity)[side], k), k));
    const open = all.find((x) => x.mm === null);
    const least = open ?? all.sort((a, b) => a.mm! - b.mm!)[0]!;
    return { id: c.id, clearMm: least.mm, steel: true, side: sideNames(c as ContainerEntity)[side], note: least.note };
  }
  return null;
}

const OTHER_WAY = 'Use a surface raceway or a baseboard chase that can be opened, or a deeper lining that stands by itself.';
const OTHER_PIPE = 'Bring it up through the floor where the frame and the building department allow it, stand the fixture at a framed inner wall, or build a chase inside the insulation.';

const entered = (d: Design): ServiceFacts => ({ ...(d.insulation?.boxDepthMm ? { boxDepthMm: d.insulation.boxDepthMm } : {}), ...(d.insulation?.boxCuIn ? { boxCuIn: d.insulation.boxCuIn } : {}) });

/**
 * Cubic inches one conductor takes in a box by its size, as the US electrical code (NEC 314.16) counts it. The edition
 * adopted where the home stands decides, and the electrician counts what is really pulled in.
 */
const WIRE_CUIN: Readonly<Record<string, number>> = { 14: 2, 12: 2.25, 10: 2.5, 8: 3, 6: 5 };
/** What the wires in each box take: the cable that comes in and the one that goes on, one for the grounds, two for the device, one for clamps. */
export function boxFills(d: Design): Map<string, { cuIn: number; how: string }> {
  const out = new Map<string, { cuIn: number; how: string }>();
  for (const c of circuits(d)) {
    const each = WIRE_CUIN[c.wire];
    const wires = Number(c.cable.split('/')[1]);
    if (!each || !wires) continue;
    for (const [i, e] of c.route.entries()) {
      const cables = i < c.route.length - 1 || deviceDef(e.type).group === 'switch' ? 2 : 1;
      const n = cables * wires + 1 + 2 + 1;
      out.set(e.id, { cuIn: Math.round(n * each * 100) / 100, how: `${cables} ${cables === 1 ? 'cable' : 'cables'} of ${c.cable}, grounds, device and clamps` });
    }
  }
  return out;
}

/** Every wall box and every drain that leaves through a wall, with what is known about the room for it. */
export function serviceFits(d: Design, facts: ServiceFacts = entered(d)): ServiceFit[] {
  const len = (mm: number) => formatLength(mm, d.units);
  const out: ServiceFit[] = [];
  const fills = boxFills(d);
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'device') continue;
    const def = deviceDef((e as DeviceEntity).type);
    if (def.mount !== 'wall' || !['outlet', 'switch'].includes(def.group)) continue;
    const at = placeAt(d, e.levelId, { x: e.cx, y: e.cy });
    const need = facts.boxDepthMm ?? null;
    const name = def.label.toLowerCase();
    const base = { id: e.id, what: 'box' as const, hostId: at?.id ?? null, clearMm: at?.clearMm ?? null, needMm: need };
    if (!at) out.push({ ...base, status: 'unverified', text: `The ${name} is at no wall whose depth is known.`, missing: ['the wall it is in'] });
    else if (at.side && d.insulation?.raceways?.[at.id]?.includes(at.side)) out.push({ ...base, status: 'unverified', text: `The ${name} sits on the lining and is fed by a raceway. It stands out into the room, and no product, route or fixing is entered.`, missing: ['the raceway with its boxes, its route, and what it is fixed to'] });
    else if (at.clearMm === 0) out.push({ ...base, status: 'failed', text: `The ${name} has no room behind the lining. ${at.note ?? ''} ${OTHER_WAY}`.replace(/ {2,}/g, ' '), missing: [] });
    else if (at.clearMm !== null && need !== null && need > at.clearMm) out.push({ ...base, status: 'failed', text: `The box of the ${name} needs ${len(need)}, and the wall has ${len(at.clearMm)} clear. ${OTHER_WAY}`, missing: [] });
    else if (at.clearMm !== null && need !== null) {
      const fill = fills.get(e.id);
      const deep = `The box of the ${name} needs ${len(need)} by the depth entered, and the wall has ${len(at.clearMm)} clear.`;
      if (!fill) out.push({ ...base, status: 'verified', text: deep, missing: [] });
      else if (facts.boxCuIn === undefined) out.push({ ...base, status: 'unverified', text: `${deep} Its wires take about ${fill.cuIn} cu in (${fill.how}); the room inside the box is not entered.`, missing: ['the room inside the box'] });
      else if (facts.boxCuIn < fill.cuIn) out.push({ ...base, status: 'failed', text: `The box of the ${name} has ${facts.boxCuIn} cu in inside, and its wires take about ${fill.cuIn} (${fill.how}). Use a larger box.`, missing: [] });
      else out.push({ ...base, status: 'verified', text: `${deep} Its wires take about ${fill.cuIn} of ${facts.boxCuIn} cu in (${fill.how}).`, missing: [] });
    }
    else out.push({ ...base, status: 'unverified', text: `Whether the box of the ${name} fits is not known.${at.note ? ` ${at.note}` : ''}`, missing: [...(at.clearMm === null ? ['the depth of the service cavity'] : []), ...(need === null ? ['the depth of the box, with room for its cable'] : [])] });
  }
  for (const w of plumbingPlan(d).fixtures) {
    const e = d.entities[w.id];
    if (e?.kind !== 'furniture' || !w.drainIn || !WALL_DRAIN.test(e.type)) continue;
    const f = e as FurnitureEntity;
    const g = furnitureFront(f.type, f.rot);
    const back = frontSize(f.type).deepMm / 2;
    const behind = [40, 100, 180].flatMap((k) => placeAt(d, f.levelId, { x: f.cx - g.x * (back + k), y: f.cy - g.y * (back + k) }) ?? []);
    // an inner wall in an opening cut between two containers stands before the line of the steel: it is the one the drain is in
    const at = behind.find((x) => !x.steel) ?? behind[0] ?? null;
    const need = DRAIN_OD_MM[String(w.drainIn)] ?? null;
    const name = FURNITURE_DEFS[f.type].label.toLowerCase();
    const base = { id: f.id, what: 'drain' as const, hostId: at?.id ?? null, clearMm: at?.clearMm ?? null, needMm: need };
    // in an island or away from the walls it goes down through the floor
    if (!at) out.push({ ...base, status: 'not-applicable', text: `The ${name} stands at no wall: its drain goes down through the floor.`, missing: [] });
    else if (at.clearMm !== null && need !== null && need > at.clearMm) out.push({ ...base, status: 'failed', text: `The drain of the ${name} is ${len(need)} across its outside, and the wall behind it has ${len(at.clearMm)} clear. ${OTHER_PIPE}`, missing: [] });
    else out.push({ ...base, status: 'unverified', text: `Room for the drain of the ${name} is not confirmed.${at.note ? ` ${at.note}` : ''}`, missing: [...(at.clearMm === null ? ['the depth of the service cavity'] : []), 'its fittings, slope and vent', 'insulation and fixings around it'] });
  }
  return out;
}
/** One answer for all: failed before unverified, and verified only when each one is. */
export function overallFit(fits: readonly ServiceFit[]): FitStatus {
  const own = fits.filter((x) => x.status !== 'not-applicable');
  return !own.length ? 'not-applicable' : own.some((x) => x.status === 'failed') ? 'failed' : own.some((x) => x.status === 'unverified') ? 'unverified' : 'verified';
}

/** least distance from the edge of a wood member to the hole of a cable without a steel plate over it (NEC 300.4), 1 1/4 in */
const HOLE_EDGE_MM = 31.75;
/** a usual hole for one cable, 3/4 in */
const HOLE_MM = 19;
/** What else the walls ask of cables and drains. Nothing here is counted as fitting. */
export function serviceNotes(d: Design): string[] {
  const len = (mm: number) => formatLength(mm, d.units);
  const linings = new Map<string, number>();
  const surface = new Set<string>();
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'device' || deviceDef(e.type).mount !== 'wall' || !['outlet', 'switch'].includes(deviceDef(e.type).group)) continue;
    const at = placeAt(d, e.levelId, { x: e.cx, y: e.cy });
    if (!at?.side) continue;
    if (d.insulation?.raceways?.[at.id]?.includes(at.side)) surface.add(`${at.id}|${at.side}`);
    else if (at.clearMm) linings.set(`${at.id}|${at.side}`, at.clearMm);
  }
  const edge = (mm: number) => (mm - HOLE_MM) / 2;
  const shallow = [...linings.values()].filter((mm) => edge(mm) < HOLE_EDGE_MM);
  const bend = d.insulation?.cableBendMm;
  const tight = bend ? [...linings.values()].filter((mm) => mm < bend) : [];
  const walls = (n: number) => `${n} ${n === 1 ? 'wall' : 'walls'}`;
  const drains = plumbingPlan(d).fixtures.some((f) => f.drainIn > 0);
  return [
    ...(shallow.length ? [`Steel plates over the cables: in ${walls(shallow.length)} a hole in the middle of the framing leaves ${len(Math.max(0, Math.min(...shallow.map(edge))))} to its edge, less than the 1 1/4 in the electrical code usually asks for. Screws of the board can reach the cable there.`] : []),
    ...(tight.length ? [`Bends: the cable entered needs a radius of ${len(bend!)}. In ${walls(tight.length)} it cannot turn from the wall toward the room within the cavity; it can only run along it.`] : linings.size && !bend ? ['Bends: the tightest bend of the cable is not entered, so it is not known where it can turn inside the walls.'] : []),
    ...(surface.size ? [`Raceway on ${walls(surface.size)}: it has to be fixed to the framing of the lining, not to the steel, and it takes room in front of the wall that is not in the room sizes.`] : []),
    ...(drains ? ['Cleanouts: none is drawn. The plumber sets them, usually where a drain turns and where it leaves the home, and each has to stay in reach.'] : []),
    ...(linings.size ? ['Where a cable goes through steel framing or a steel edge it needs a bushing; power and data cables keep apart. Neither is drawn.'] : []),
  ];
}
/** Sides of containers where a box does not fit in the wall as it is: those a raceway would help. */
export function racewaySides(d: Design): { containerId: string; side: FaceSide }[] {
  const out = new Map<string, { containerId: string; side: FaceSide }>();
  for (const f of serviceFits(d)) {
    const e = d.entities[f.id];
    if (f.what !== 'box' || f.status !== 'failed' || e?.kind !== 'device' || (f.clearMm !== null && f.needMm !== null && f.needMm <= f.clearMm && f.clearMm > 0)) continue;
    const at = placeAt(d, e.levelId, { x: e.cx, y: e.cy });
    if (at?.side) out.set(`${at.id}|${at.side}`, { containerId: at.id, side: at.side });
  }
  return [...out.values()];
}

/** Both questions of the brief as lines of the check: for information until every home can be drawn without them. */
export function wallRemarks(d: Design): Remark[] {
  const out: Remark[] = [];
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const shell = shellSurvey(d);
  if (shell && (shell.state === 'failed' || shell.state === 'unverified')) {
    const { failed, unverified } = shell.counts;
    const allowed = shell.attachments.filter((a) => a.state === 'unverified' && atSteel(a)).length;
    out.push({
      rule: `shell.${shell.state}`,
      severity: 'info',
      area: 'Container shell',
      text: d.insulation
        ? `${[...(failed ? [`${count(failed, 'layer is', 'layers are')} fastened into the container steel`] : []), ...(unverified ? [`${failed ? 'for' : 'For'} ${count(unverified, 'layer')} nobody has documented how they are held${allowed ? ` (${allowed} of them in the steel, which the policy of this project allows)` : ''}`] : [])].join(', and ')}. The insulation panel lists them and shows a build-up that fastens nothing to the steel; what carries it stays open until someone documents it.`
        : 'No insulation is designed, so it is not known whether the lining is fastened into the container steel.',
    });
  }
  const wrong = shellOthers(d).filter((x) => x.state === 'failed');
  if (wrong.length)
    out.push({
      rule: 'shell.other',
      severity: 'info',
      area: 'Container shell',
      text: `Besides the lining, ${count(wrong.length, 'thing goes', 'things go')} into the container steel or ${wrong.length === 1 ? 'has' : 'have'} no complete record: ${wrong.slice(0, 3).map((x) => x.what).join('; ')}${wrong.length > 3 ? '; and more' : ''}. ${wrong[0]!.text}`,
      ids: [...new Set(wrong.flatMap((x) => x.ids))].filter((id) => d.entities[id]),
    });
  const fits = serviceFits(d);
  for (const what of ['drain', 'box'] as const) {
    const own = fits.filter((x) => x.what === what);
    const no = own.filter((x) => x.status === 'failed');
    const open = own.filter((x) => x.status === 'unverified');
    const name = what === 'drain' ? ['drain does', 'drains do'] : ['outlet or switch box does', 'outlet and switch boxes do'];
    if (no.length) out.push({ rule: `services.${what}-too-deep`, severity: 'info', area: 'Pipes and boxes in walls', text: `${count(no.length, name[0]!, name[1]!)} not fit in the wall behind. ${no[0]!.text}`, ids: no.map((x) => x.id), key: what });
    if (open.length) out.push({ rule: `services.${what}-open`, severity: 'info', area: 'Pipes and boxes in walls', text: `Not confirmed for ${count(open.length, what === 'drain' ? 'drain' : 'outlet or switch box', what === 'drain' ? 'drains' : 'outlet and switch boxes')}: room in the wall. To be known: ${[...new Set(open.flatMap((x) => x.missing))].join('; ')}.`, ids: open.map((x) => x.id), key: what });
  }
  // only what is drawn and can be changed: a boundary without such a place is listed under Quantities, not here
  for (const p of soundSurvey(d).paths)
    for (const [i, b] of p.bridges.entries())
      out.push({
        rule: p.state === 'failed' ? 'sound.defeated' : 'sound.bridge',
        severity: 'info',
        area: 'Sound between rooms',
        text: `${p.quiet.name} and ${p.loud.name}: ${b.text}${p.state === 'failed' ? ' It defeats what was chosen against noise there.' : ''}`,
        ids: b.ids.length ? b.ids : p.hosts.filter((h) => d.entities[h]),
        rooms: [p.quiet.key, p.loud.key],
        key: `${p.id}|${i}`,
      });
  return out;
}
