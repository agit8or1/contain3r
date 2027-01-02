/**
 * The envelope, asked three things (cost directive, sections 46 to 48): why a layer is not settled, cause by cause, with what
 * is wrong as entered apart from what is only presumed and from what nobody has entered; whether the insulation goes round the
 * whole warm shell; and the places where water and rust start, each with what is entered for it. Nothing is approved here.
 */
import {
  EXPOSED_SURFACES, INSULATING_KINDS, COAT_LABELS, FLASHING_METAL_LABELS, MEMBRANE_LABELS, PREP_LABELS, SEALANT_LABELS, SUPPORT_LABELS, SURFACE_LABELS, attachmentRule,
  type Design, type JointKind, type ProtectedSurface, type SupportItem, type SurfaceClass,
} from '@contain3r/model/v4';
import { insulationSurvey, systemPerformance } from './insulation.js';
import { assemblySchedule, layerTrade, supportItems, tipClearanceMm, type BuildUp } from './shell.js';
import { weatherproofingSurvey } from './weatherproofing.js';

export const CAUSES = {
  policy: 'Policy of the project',
  water: 'Water through the hole',
  air: 'Air through the hole',
  corrosion: 'Corrosion at the hole',
  bridge: 'Thermal bridge',
  screws: 'Length of the screws',
  hold: 'How it is held',
  backing: 'What carries it',
  movement: 'Room for movement',
  maker: 'Document of the maker',
  materials: 'Materials against each other',
  review: 'Review',
} as const;
export type CauseId = keyof typeof CAUSES;
/** confirmed: wrong as entered; presumed: wrong if it is built the usual way, which nobody has entered; missing: not known */
export type CauseStatus = 'confirmed' | 'presumed' | 'missing';
export const CAUSE_WORDS: Readonly<Record<CauseStatus, string>> = { confirmed: 'Wrong as entered', presumed: 'Presumed, not entered', missing: 'Missing' };
export interface Cause { mark: string; surface: SurfaceClass; layer: string; layerId: string; cause: CauseId; status: CauseStatus; text: string; next: string }

const BACKING: ReadonlySet<SupportItem> = new Set(['base', 'head', 'corners', 'lateral', 'span']);
/** Every cause behind a layer that is failed or not verified, and the thermal bridges. Empty without an insulation design. */
export function envelopeCauses(doc: Design): Cause[] {
  const d = doc.insulation;
  if (!d) return [];
  const out: Cause[] = [];
  for (const b of assemblySchedule(doc))
    for (const [n, x] of b.layers.entries()) {
      const l = x.layer;
      const say = (cause: CauseId, status: CauseStatus, text: string, next: string) => out.push({ mark: b.mark, surface: b.surface, layer: x.name, layerId: l.id, cause, status, text, next });
      if (x.where !== 'steel' && l.kind === 'service-cavity' && (l.framing === 'steel-furring' || l.framing === 'steel-stud') && !l.thermalBreak) say('bridge', 'confirmed', 'Steel framing without a thermal break leads heat past the insulation.', 'Enter a thermal break, or wood framing.');
      if (x.state !== 'failed' && x.state !== 'unverified') continue;
      const outside = x.where === 'outside';
      if (x.how === 'screwed to the framing behind it') {
        if (l.screwMm === undefined) say('screws', 'missing', 'The length of the screws is not entered.', 'Enter it: their tips have to end before the steel.');
        else {
          const cav = b.layers.slice(0, n).filter((y) => y.where === 'inside' && y.layer.kind === 'service-cavity' && y.layer.framing !== 'none').at(-1)?.layer;
          const from = cav ? b.layers.findIndex((y) => y.layer === cav) + 1 : n;
          const over = b.layers.slice(from, n).reduce((t, y) => t + (y.layer.thicknessMm ?? 0), 0);
          const most = l.screwMm + tipClearanceMm(l.screwMm, (l.thicknessMm ?? 0) + over, cav?.thicknessMm ?? 0);
          say('screws', 'confirmed', `The screws are ${Math.round(l.screwMm)} mm long and reach the steel.`, most > 0 ? `Take screws of at most ${Math.floor(most)} mm, or make the cavity deeper.` : 'Make the cavity deeper.');
        }
        continue;
      }
      const furring = l.kind === 'service-cavity' && (l.framing ?? 'wood-furring').endsWith('furring');
      const held = l.held ?? (furring ? 'shell-fastened' : null);
      if (!held) { say('hold', 'missing', 'Nobody has entered what holds it.', 'Choose how it is held.'); continue; }
      if (held === 'shell-fastened') {
        const rule = attachmentRule(doc.attachmentPolicy, layerTrade(l, b.surface, outside));
        const ex = Object.values(d.shellExceptions ?? {}).find((e) => e.systemId === b.s.id && e.layerId === l.id);
        const presumed = l.held === undefined;
        if (presumed) say('hold', 'missing', 'Nobody has entered how the furring is held. Furring is usually screwed to what is behind it, here the container steel, and the quantities count it so.', 'Enter how it is held: framing of its own or a clamped one leaves the steel whole.');
        if (rule !== 'allowed' && !(rule === 'reviewed' && ex?.sealing && ex.corrosion && ex.reviewedBy))
          say('policy', presumed ? 'presumed' : 'confirmed', rule === 'never' ? 'The policy of this project allows no screw in the steel, reviewed or not.' : `The policy of this project${doc.attachmentPolicy ? '' : ', the one that holds where none is chosen,'} allows screws in the steel only with a complete and reviewed exception. That is a choice of the project: screws in the steel are not wrong in themselves.`, rule === 'never' ? 'Hold it another way, or choose another policy.' : 'Hold it another way, enter the exception, or choose another policy.');
        if (!ex?.sealing) {
          say('water', 'missing', 'How the holes are sealed against water is not entered.', 'Name the sealed screw or the sealant.');
          if (EXPOSED_SURFACES.has(b.surface)) say('air', 'missing', 'The steel is an air barrier here: each screw goes through it.', 'The same seal has to be tight to air.');
        }
        if (!ex?.corrosion) say('corrosion', 'missing', 'How the bare steel at the holes is kept from rusting is not entered.', 'Name the coating of the screws and the touch-up of the holes.');
        if (!ex?.reviewedBy) say('review', 'missing', 'Nobody has reviewed these screws.', 'Ask the structural engineer: screws in posts, rails or roof are not the same as in a side panel.');
        continue;
      }
      const missing = supportItems(held, b.surface !== 'roof' && b.surface !== 'ceiling-shared' && b.surface !== 'floor' && b.surface !== 'floor-shared', outside).filter((i) => !l.support?.[i]?.trim());
      const backing = missing.filter((i) => BACKING.has(i));
      if (backing.length) say('backing', 'missing', `Not documented: ${backing.map((i) => SUPPORT_LABELS[i]).join('; ')}.`, 'Enter where each is shown.');
      if (missing.includes('movement')) say('movement', 'missing', `Not documented: ${SUPPORT_LABELS.movement}.`, 'Enter where it is shown.');
      if (missing.includes('bond')) say('maker', 'confirmed', 'It hangs on glue alone, with no approval entered for this coating and load.', 'Enter the approval of the maker, or hold it mechanically.');
    }
  return out;
}

export interface BoundaryPart { surface: SurfaceClass; areaMm2: number; insulatedMm2: number; /** nominal, of the build-ups in use */ r: string; state: 'closed' | 'part' | 'open'; text: string }
export interface ThermalBoundary { closed: boolean; parts: BoundaryPart[] }
/** Is every outside surface of the heated containers insulated? Null without such a surface. */
export function thermalBoundary(doc: Design): ThermalBoundary | null {
  const survey = insulationSurvey(doc);
  const builds = assemblySchedule(doc);
  const has = (b: BuildUp) => b.layers.some((x) => x.where !== 'steel' && INSULATING_KINDS.has(x.layer.kind));
  const parts: BoundaryPart[] = [];
  for (const surface of survey.present) {
    if (!EXPOSED_SURFACES.has(surface)) continue;
    const mine = builds.filter((b) => b.surface === surface);
    const areaMm2 = Math.max(survey.areaIn[surface], mine.reduce((t, b) => t + b.areaMm2, 0));
    if (!(areaMm2 > 0)) continue;
    const insulatedMm2 = mine.filter(has).reduce((t, b) => t + b.areaMm2, 0);
    const state = insulatedMm2 >= areaMm2 * 0.995 ? 'closed' : insulatedMm2 > 0 ? 'part' : 'open';
    const rs = [...new Set(mine.filter(has).map((b) => { const r = systemPerformance(b.s, surface).nominalR; return r === null ? 'not known' : `R-${r}`; }))];
    parts.push({
      surface, areaMm2, insulatedMm2, r: rs.join(', ') || 'none', state,
      text: state === 'closed' ? '' : surface === 'floor' && doc.foundation?.system === 'slab' ? 'No insulation is entered. On a slab it can lie at the edge of the slab instead: that has to be entered as the other way.' : state === 'part' ? 'Only part of it is insulated.' : mine.length ? 'The build-up chosen has no insulating layer.' : 'No build-up is chosen.',
    });
  }
  return parts.length ? { closed: parts.every((p) => p.state === 'closed'), parts } : null;
}
export const boundaryText = (t: ThermalBoundary): string =>
  t.closed ? 'Every outside surface of the heated containers has insulation entered. Posts, rails and ribs still bridge it, and no effective value is calculated.' : `The insulation does not go round the whole home: ${t.parts.filter((p) => p.state !== 'closed').map((p) => SURFACE_LABELS[p.surface].toLowerCase()).join(', ')}. Until it does, this home cannot be called energy optimized.`;

export interface WetPlace { id: string; place: string; amount: { n: number; of: 'mm' | 'mm2' | 'places' }; entered: string[]; missing: string[]; look: string }
/** The places where water and rust start, those that the home has. */
export function wetPlaces(doc: Design): WetPlace[] {
  const s = weatherproofingSurvey(doc);
  const wp = doc.weatherproofing;
  const out: WetPlace[] = [];
  const steel = (id: ProtectedSurface, place: string, n: number, of: 'mm2' | 'places', look: string) => {
    if (!(n > 0)) return;
    const p = wp?.protection[id];
    out.push({ id, place, amount: { n, of }, look, entered: p ? [...(p.prep.length ? [`preparation: ${p.prep.map((x) => PREP_LABELS[x].toLowerCase()).join(', ')}`] : []), ...(p.layers.length ? [`coats: ${p.layers.map((x) => COAT_LABELS[x.product].toLowerCase()).join(', ')}`] : [])] : [], missing: [...(p?.prep.length ? [] : ['preparation of the steel']), ...(p?.layers.length ? [] : ['coating'])] });
  };
  const joint = (id: JointKind, place: string, n: number, of: 'mm' | 'places', look: string, flash = false) => {
    if (!(n > 0)) return;
    const j = wp?.joints[id];
    const on = j?.enabled ? j : undefined;
    const entered = on ? [
      ...(on.sealant ? [`sealant: ${SEALANT_LABELS[on.sealant].toLowerCase()}`] : []), ...(on.backerRod ? ['backer rod'] : []), ...(on.butylTape ? ['butyl tape'] : []), ...(on.gasket ? ['gasket'] : []),
      ...(on.flashing ? [`flashing: ${on.flashing === 'metal' ? (on.flashingMetal ? FLASHING_METAL_LABELS[on.flashingMetal].toLowerCase() : 'metal') : 'flexible'}`] : []),
      ...(on.membrane ? [`membrane: ${MEMBRANE_LABELS[on.membrane].toLowerCase()}`] : []), ...(on.sillPan ? ['sill pan'] : []),
    ] : [];
    out.push({ id, place, amount: { n, of }, look, entered, missing: [...(on?.sealant || on?.butylTape || on?.gasket || on?.membrane ? [] : ['seal']), ...(flash && !on?.flashing && !on?.membrane ? ['flashing'] : []), ...(id === 'door' && !on?.sillPan ? ['sill pan'] : [])] });
  };
  const len = (k: 'container-vertical' | 'container-roof-seam' | 'container-stack' | 'roof-intersection' | 'floor-intersection') => s.joints.total[k].lengthMm;
  steel('exterior-walls', 'Outside steel of the walls', s.wallsMm2, 'mm2', 'chips, scratches and rust runs');
  steel('roof', 'Container roofs', s.roofMm2, 'mm2', 'standing water, dents that hold it, worn paint');
  steel('underbody', 'Underside', s.underbodyMm2, 'mm2', 'rust on cross members, damp ground, blocked air');
  steel('cut-edges', 'Cut edges and welds at openings', s.cuts, 'places', 'rust at edges, welds and corners of openings');
  joint('container-roof-seam', 'Roof seams between containers', len('container-roof-seam'), 'mm', 'open laps, water in the seam', true);
  joint('container-vertical', 'Upright joints between containers', len('container-vertical'), 'mm', 'sealant loose at one side');
  joint('container-stack', 'Joints between stacked containers', len('container-stack'), 'mm', 'sealant loose, stains inside');
  joint('roof-intersection', 'Walls standing on a roof below', len('roof-intersection'), 'mm', 'flashing loose, water behind it', true);
  joint('floor-intersection', 'Foot of the containers at the foundation', len('floor-intersection'), 'mm', 'earth or leaves against the steel');
  joint('window', 'Windows', s.windows.length, 'places', 'sealant at head and sides, open weep holes', true);
  joint('door', 'Outside doors and thresholds', s.doors.length, 'places', 'water at the threshold, worn seals', true);
  const pen = Object.values(wp?.penetrations ?? {});
  const holes = pen.reduce((t, p) => t + p.count, 0);
  if (holes) out.push({ id: 'penetrations', place: 'Pipes, cables and ducts through the steel', amount: { n: holes, of: 'places' }, look: 'cracked boots and sealant', entered: [...new Set(pen.flatMap((p) => [...(p.boot ? ['boot'] : []), ...(p.sealant ? [`sealant: ${SEALANT_LABELS[p.sealant].toLowerCase()}`] : [])]))], missing: [...(pen.some((p) => !p.boot && !p.sealant) ? ['seal'] : []), ...(pen.some((p) => !p.corrosion?.trim()) ? ['protection of the cut edge'] : [])] });
  if (s.courtyards) out.push({ id: 'courtyard', place: 'Courtyard floor and its way out for water', amount: { n: s.courtyards, of: 'places' }, look: 'drain clear, water below the thresholds', entered: wp?.drainage?.courtyards ? ['drainage is marked as planned'] : [], missing: wp?.drainage?.courtyards ? [] : ['drainage'] });
  const cavities = new Set(assemblySchedule(doc).filter((b) => b.layers.some((x) => x.layer.kind === 'ventilated-cavity' || x.layer.kind === 'service-cavity')).map((b) => b.surface)).size;
  if (cavities) out.push({ id: 'cavities', place: 'Hidden cavities at the steel, kinds of surface', amount: { n: cavities, of: 'places' }, look: 'damp or smell where a cover can be opened', entered: [], missing: ['how damp gets out of them, by the maker or the designer of the envelope'] });
  return out;
}
