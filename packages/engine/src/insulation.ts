/**
 * Insulation design → takeoff (construction estimating directive §8, milestone 5).
 *
 * compileInsulation turns the layered systems chosen for a container's surface classes into one
 * assembly for the `container.interior` slot: every enabled layer becomes lines over the surface
 * facts the takeoff measures (containerSurfaces in @contain3r/geometry). Layers outside the steel
 * use the outside face (external size) and only on exposed surfaces; layers inside use the inside
 * face (interior size). A shared conditioned wall gets whatever its own system holds (by default
 * a finish only), so it is never insulated twice.
 *
 * Formulas (directive §8): spray foam board feet = net area × (thickness + corrugation fill, in);
 * kits, boards and batts are bought from the takeoff area at purchase (the product's yield or
 * coverage: kits = ⌈bf × (1 + waste) ÷ usable yield⌉, sheets = ⌈sf × layers × (1 + waste) ÷
 * sheet coverage⌉, see directive-19.test.ts). Each board layer is its own line, so layers add up.
 *
 * Also here: the nominal R-value of a system (sum of the rated values entered; never the
 * effective whole-assembly value), the warnings, and the finished interior dimensions.
 */
import {
  CONTAINER_SPECS,
  EXPOSED_SURFACES,
  FOAM_KINDS,
  HOLD_LABELS,
  INSULATING_KINDS,
  LAYER_LABELS,
  SURFACE_CLASSES,
  SURFACE_LABELS,
  WALL_SURFACES,
  insideThicknessMm,
  splitAtSteel,
  systemFor,
  type Assembly,
  type AssemblyLine,
  type ContainerEntity,
  type Design,
  FACE_SIDES,
  systemForSide,
  withLining,
  type FaceLining,
  type FaceSide,
  type InsulationDesign,
  type InsulationLayer,
  type InsulationSystem,
  type OpeningEntity,
  type ParamDef,
  type SurfaceClass,
} from '@contain3r/model/v4';
import { containerRect, containerSurfaces, envelope, interiorRect, intersectionArea, removedFromContainer, joinCut, sharedFace, sideNames, type ContainerSurfaces, type JoinCut } from '@contain3r/geometry';
import { DRYWALL_RATIOS, FASTENER_GAP, PAINT, TRIM, assemblyBuilders, trimLines } from './takeoff2/assemblies.js';

const { param: p, waste, line: L, gapLine: G } = assemblyBuilders;

export const INSULATION_ASSEMBLY = 'insulation.design';
const SOURCE = 'insulation design (Quantities → Insulation design)';

/** the container facts each surface class is measured by */
export const SURFACE_FACTS: Readonly<Record<SurfaceClass, { out?: string; in: string; len?: string }>> = {
  'exterior-wall': { out: 'extOut', in: 'extIn', len: 'extLen' },
  'courtyard-wall': { out: 'yardOut', in: 'yardIn', len: 'yardLen' },
  'shared-wall': { in: 'sharedIn' },
  'unconditioned-wall': { in: 'unconIn' },
  roof: { out: 'roofOut', in: 'roofIn' },
  'ceiling-shared': { in: 'ceilShIn' },
  floor: { out: 'floorOut', in: 'floorIn' },
  'floor-shared': { in: 'floorShIn' },
};
const SHORT: Readonly<Record<SurfaceClass, string>> = {
  'exterior-wall': 'exterior walls',
  'courtyard-wall': 'courtyard walls',
  'shared-wall': 'shared walls',
  'unconditioned-wall': 'walls to unconditioned',
  roof: 'roof',
  'ceiling-shared': 'ceiling under a container',
  floor: 'exposed floor',
  'floor-shared': 'floor on a container',
};

const inch = (mm: number) => Math.round((mm / 25.4) * 1000) / 1000;
const isFoamPlastic = (l: InsulationLayer) => FOAM_KINDS.has(l.kind) || (l.kind === 'rigid-board' && l.board !== 'mineral-wool');
export const isAirPermeable = (l: InsulationLayer) => l.kind === 'batt' || l.kind === 'spray-foam-open' || (l.kind === 'rigid-board' && l.board === 'mineral-wool');
/** an approved thermal barrier: ½ in (12.7 mm) gypsum board (IRC R316.4), or a layer listed as one */
const isBarrier = (l: InsulationLayer) =>
  l.approvedBarrier === true || ((l.kind === 'drywall' || (l.kind === 'thermal-barrier' && l.barrier === 'gypsum')) && (l.thicknessMm ?? 0) >= 12.7);
export const layerName = (l: InsulationLayer) => l.label ?? LAYER_LABELS[l.kind];

/** the layers that apply to a surface: outside the steel only where the outside face is exposed */
export function applicableLayers(s: InsulationSystem, surface: SurfaceClass): { outside: InsulationLayer[]; inside: InsulationLayer[]; steel: InsulationLayer | null } {
  const sp = splitAtSteel(s.layers);
  return { outside: EXPOSED_SURFACES.has(surface) ? sp.outside : [], inside: sp.inside, steel: sp.steel };
}

/* ------------------------------------------------------------------ compile */

interface Acc {
  label: string;
  unit: AssemblyLine['unit'];
  terms: string[];
  when: Set<string>;
  surfaces: Set<SurfaceClass>;
  trade: string;
  csi: string;
  waste?: string;
  gap?: string;
  confidence?: AssemblyLine['confidence'];
  assumptions: Set<string>;
}

/**
 * The assembly for one container's choices (`pick` gives the system per surface class).
 * Deterministic: the same choices give an equal assembly.
 */
export function compileInsulation(d: InsulationDesign, pick: (s: SurfaceClass) => InsulationSystem | null, id = INSULATION_ASSEMBLY, faces: Partial<Record<FaceSide, FaceLining>> = {}): Assembly {
  const params: Record<string, ParamDef> = {
    corrugationFill_in:
      d.corrugationFillIn !== undefined
        ? { value: d.corrugationFillIn, unit: 'in', label: 'Average extra depth spray foam fills in the corrugation', source: SOURCE }
        : { value: 0, unit: 'in', label: 'Average extra depth spray foam fills in the corrugation (not known: the foam is counted too low)', source: 'not known: flat area × thickness (enter the average fill depth from the container profile drawing in the insulation design)' },
    furringFastenerSpacing_in: p(16, 'in', 'Fastener spacing along each furring strip or member'),
    seamTapePerSf: p(0.375, 'lf/sf', 'Board seam tape per square foot (4 × 8 ft sheets: 12 lf of seams per 32 sf, each seam shared by two sheets)'),
    waste_siding: waste(0.1, 'siding'),
    waste_furring: waste(0.1, 'furring and framing'),
    waste_membrane: waste(0.1, 'membranes (laps)'),
    waste_board: waste(0.1, 'insulation board'),
    waste_foam: waste(0.1, 'spray foam'),
    waste_batts: waste(0.05, 'batts'),
    waste_drywall: waste(0.1, 'drywall'),
    ...DRYWALL_RATIOS,
    ...PAINT,
    ...TRIM,
  };
  const acc = new Map<string, Acc>();
  const add = (item: string, label: string, unit: AssemblyLine['unit'], term: string, when: string, surface: SurfaceClass, trade: string, csi: string, more: Partial<Pick<Acc, 'waste' | 'gap' | 'confidence'>> & { assumption?: string } = {}) => {
    let a = acc.get(item);
    if (!a) acc.set(item, (a = { label, unit, terms: [], when: new Set(), surfaces: new Set(), trade, csi, assumptions: new Set(), ...more }));
    // a second layer of the same item on the same surface counts again (two layers of board)
    if (term) a.terms.push(term);
    a.when.add(when);
    a.surfaces.add(surface);
    if (more.assumption) a.assumptions.add(more.assumption);
  };
  const sysIndex = new Map<string, number>();
  const notes = new Set<string>();
  const paramFor = (s: InsulationSystem, l: InsulationLayer, what: 't' | 's', value: number | undefined, unit: string, label: string) => {
    if (!sysIndex.has(s.id)) sysIndex.set(s.id, sysIndex.size + 1);
    const name = `${what}${sysIndex.get(s.id)}_${s.layers.indexOf(l) + 1}`;
    params[name] = value === undefined || value <= 0 ? { value: null, unit, label: `${label} (${s.name})`, source: 'missing specification — enter it in the insulation design' } : { value, unit, label: `${label} (${s.name})`, source: SOURCE };
    return name;
  };
  /** the layer is held without touching the steel: what holds it is a quantity still to be designed, never nothing */
  const spares = (l: InsulationLayer) => l.held === 'framing' || l.held === 'self-supporting' || l.held === 'clamped';
  const unsupported = (l: InsulationLayer, what: string, words: string, A: string, surface: SurfaceClass) =>
    add(`support.${what}`, `Support of ${words}, free of the container steel`, 'ea', '', A, surface, 'framing', '05 40 00', {
      gap: `Unresolved: members, base, top and connections of the support of ${words} come from a design for this home (${HOLD_LABELS[l.held!].toLowerCase()}). The screws into the steel are left out for that reason only, not because nothing is needed.`,
    });
  const boardArea: string[] = [];
  const boardWhen = new Set<string>();
  let finished = false;

  /** the framing of a service cavity over the area `A`; `named` is the layer its spacing is entered on */
  const cavity = (l: InsulationLayer, A: string, surface: SurfaceClass, s: InsulationSystem, named = l) => {
    const wall = WALL_SURFACES.has(surface);
    const fr = l.framing ?? 'wood-furring';
    if (fr === 'none') return;
    const s2 = paramFor(s, named, 's', l.spacingIn, 'in', l.spacingIn ? `${layerName(named)} spacing` : 'Framing spacing');
    const run = `${A}/(${s2}/12)`;
    const steelFr = fr === 'steel-furring' || fr === 'steel-stud';
    const member = { 'wood-furring': ['framing.furring-strip', 'Furring strips'], 'steel-furring': ['framing.steel-furring-channel', 'Steel furring channel'], 'steel-stud': ['framing.steel-stud-cavity', 'Steel studs (service cavity)'], 'wood-stud': ['framing.wood-stud-cavity', 'Wood studs (service cavity)'] }[fr];
    add(member[0]!, member[1]!, 'lf', run, A, surface, 'framing', fr.startsWith('wood') ? '06 10 00' : '09 22 16', { waste: 'waste_furring', confidence: 'derived' });
    if (fr === 'steel-stud' || fr === 'wood-stud') {
      if (wall) add(fr === 'steel-stud' ? 'framing.steel-track-cavity' : 'framing.plate-cavity', fr === 'steel-stud' ? 'Steel track, top and bottom (service cavity)' : 'Plates, top and bottom (service cavity)', 'lf', `2*${A}/H`, A, surface, 'framing', fr === 'steel-stud' ? '09 22 16' : '06 10 00', { waste: 'waste_furring', confidence: 'derived' });
    } else if (l.held === undefined || l.held === 'shell-fastened') add('fastener.furring-screw', 'Self-drilling screws, furring to container', 'ea', `${run}*12/furringFastenerSpacing_in`, A, surface, 'framing', '06 05 23', { confidence: 'derived' });
    else if (l.held === 'framing') add('fastener.furring-frame-screw', 'Screws, furring to the independent frame', 'ea', `${run}*12/furringFastenerSpacing_in`, A, surface, 'framing', '06 05 23', { confidence: 'derived', assumption: 'Their tips end inside the frame: length from the drawings.' });
    if (spares(l)) unsupported(l, wall ? 'lining' : surface.startsWith('floor') ? 'floor' : 'ceiling', wall ? 'the inner lining' : surface.startsWith('floor') ? 'the floor build-up' : 'the ceiling', A, surface);
    if (l.held === 'shell-bonded') add('adhesive.structural-bond', 'Adhesive that holds the framing to the container', 'ea', '', A, surface, 'framing', '06 05 23', { gap: 'Missing specification: product, coverage, preparation and cure come from an approval for this coating, load, heat and moisture. A bead of construction adhesive is not that.' });
    if (fr === 'wood-furring' && (l.held === undefined || l.held === 'shell-fastened')) add('adhesive.construction', 'Construction adhesive bead (furring strips)', 'lf', run, A, surface, 'framing', '06 05 23', { confidence: 'derived', assumption: 'One bead under each strip. Tubes come from the adhesive’s bead yield at purchase.' });
    if (l.thermalBreak && steelFr) add('insulation.thermal-break-strip', 'Thermal-break strip under steel framing', 'lf', run, A, surface, 'insulation', '07 21 00', { confidence: 'derived' });
  };
  for (const surface of SURFACE_CLASSES) {
    const s = pick(surface);
    if (!s) continue;
    const f = SURFACE_FACTS[surface];
    const { outside, inside, steel } = applicableLayers(s, surface);
    if (!EXPOSED_SURFACES.has(surface) && splitAtSteel(s.layers).outside.length) notes.add(`Layers outside the steel are left out of ${SHORT[surface]}: their outside face is against another container.`);
    const wall = WALL_SURFACES.has(surface);
    const layers: [InsulationLayer, string, boolean][] = [...outside.map((l) => [l, f.out!, true] as [InsulationLayer, string, boolean]), ...inside.map((l) => [l, f.in, false] as [InsulationLayer, string, boolean])];
    const touching = new Set([outside[outside.length - 1], inside[0]].filter(Boolean));
    if (steel && (steel.prepared || outside.some((l) => l.kind === 'exterior-coating'))) notes.add('Steel preparation and exterior coatings are taken off by the container exterior assembly, not the insulation design.');
    for (const [l, A, outsideOf] of layers) {
      const sp = l.spacingIn ? paramFor(s, l, 's', l.spacingIn, 'in', `${layerName(l)} spacing`) : null;
      switch (l.kind) {
        case 'siding':
          add('siding.exterior', 'Exterior siding', 'sf', A, A, surface, 'exterior', '07 46 00', { waste: 'waste_siding' });
          if (spares(l)) {
            unsupported(l, 'cladding', 'the siding', A, surface);
            break;
          }
          add('fastener.cladding-attachment', 'Cladding attachment through the exterior layers', 'ea', '', A, surface, 'exterior', '06 05 23', {
            gap: 'Missing specification: cladding attachment through exterior insulation (fastener type, size, spacing and embedment) depends on the cladding weight, insulation thickness and wind load; it comes from the manufacturers’ instructions or an engineer.',
          });
          break;
        case 'ventilated-cavity': {
          const s2 = sp ?? paramFor(s, l, 's', undefined, 'in', 'Cavity batten spacing');
          add('framing.cavity-batten', 'Ventilation cavity battens', 'lf', `${A}/(${s2}/12)`, A, surface, 'framing', '06 10 00', { waste: 'waste_furring', confidence: 'derived' });
          if (f.len) add('accessory.cavity-insect-screen', 'Insect screen at the top and bottom of the ventilation cavity', 'lf', `2*${f.len}`, f.len, surface, 'exterior', '07 46 00', { confidence: 'derived' });
          break;
        }
        case 'air-water-barrier':
          add('membrane.air-water-barrier', 'Air and water control layer', 'sf', A, A, surface, 'exterior', '07 27 00', { waste: 'waste_membrane', assumption: 'Seam tape and primers come from the membrane’s instructions at purchase.' });
          break;
        case 'rigid-board': {
          const t = l.thicknessMm ?? 0;
          const mat = l.board ?? 'unspecified';
          add(`insulation.board.${mat}.${Math.round(t)}mm`, `${l.board ? (l.board === 'mineral-wool' ? 'Mineral wool' : l.board === 'polyiso' ? 'Polyiso' : l.board.toUpperCase()) : 'Rigid'} insulation board, ${inch(t)} in`, 'sf', A, A, surface, 'insulation', '07 21 13', {
            waste: 'waste_board',
            assumption: 'Sheets and bundles come from the chosen board’s coverage at purchase; each layer of board is counted.',
          });
          add('tape.insulation-board-seam', 'Insulation board seam tape', 'lf', `${A}*seamTapePerSf`, A, surface, 'insulation', '07 21 13', { confidence: 'derived' });
          if (spares(l)) unsupported(l, 'insulation-board', 'the insulation board', A, surface);
          else add('fastener.insulation-board', 'Insulation board fasteners or adhesive', 'ea', '', A, surface, 'insulation', '07 21 13', { gap: FASTENER_GAP });
          break;
        }
        case 'spray-foam-closed':
        case 'spray-foam-open': {
          const t = paramFor(s, l, 't', l.thicknessMm ? inch(l.thicknessMm) : undefined, 'in', `${layerName(l)} thickness`);
          const fill = touching.has(l) ? '+corrugationFill_in' : '';
          const closed = l.kind === 'spray-foam-closed';
          add(closed ? 'insulation.spray-foam' : 'insulation.spray-foam-open-cell', closed ? 'Closed-cell spray foam' : 'Open-cell spray foam', 'bf', `${A}*(${t}${fill})`, A, surface, 'insulation', '07 21 19', {
            waste: 'waste_foam',
            assumption: 'Board feet = net area × thickness (plus corrugation fill on the steel). Kits = ⌈board feet with waste ÷ the kit’s documented usable yield⌉, at purchase.',
          });
          break;
        }
        case 'batt': {
          const t = l.thicknessMm ?? 0;
          add(`insulation.batt.${l.batt ?? 'unspecified'}.${Math.round(t)}mm`, `${l.batt === 'mineral-wool' ? 'Mineral wool' : l.batt === 'fiberglass' ? 'Fiberglass' : 'Insulation'} batts, ${inch(t)} in`, 'sf', A, A, surface, 'insulation', '07 21 16', { waste: 'waste_batts' });
          break;
        }
        case 'service-cavity': {
          // a side with its own framing is counted by itself; the other sides are added up one by one, so that nothing is left over
          const own = wall && !outsideOf ? FACE_SIDES.filter((x) => faces[x]) : [];
          if (own.length && l.framing !== 'none') {
            const rest = FACE_SIDES.filter((x) => !faces[x]);
            if (rest.length) cavity(l, `(${rest.map((x) => `${A}${x}`).join(' + ')})`, surface, s);
            for (const x of own) cavity(withLining({ ...s, layers: [l] }, faces[x]!).layers[0]!, `${A}${x}`, surface, s, l);
          } else cavity(l, A, surface, s);
          break;
        }
        case 'vapor-retarder':
          add('membrane.vapor-retarder', `Vapor retarder${l.vaporClass ? ` (class ${l.vaporClass})` : ''}`, 'sf', A, A, surface, 'insulation', '07 26 00', { waste: 'waste_membrane' });
          break;
        case 'thermal-barrier':
          if (l.barrier === 'gypsum' || l.barrier === undefined) {
            add('drywall.gypsum-board', 'Gypsum board', 'sf', A, A, surface, 'drywall', '09 29 00', { waste: 'waste_drywall' });
            boardArea.push(A);
            boardWhen.add(A);
          } else add(l.barrier === 'intumescent' ? 'coating.thermal-barrier' : 'insulation.thermal-barrier', l.barrier === 'intumescent' ? 'Thermal-barrier coating (coverage area)' : layerName(l), 'sf', A, A, surface, 'insulation', '07 81 00', { assumption: 'Thickness and coverage come from the product’s listing as a thermal barrier.' });
          break;
        case 'drywall':
          add('drywall.gypsum-board', 'Gypsum board', 'sf', A, A, surface, 'drywall', '09 29 00', { waste: 'waste_drywall' });
          boardArea.push(A);
          boardWhen.add(A);
          break;
        case 'interior-finish':
          add('paint.primer-interior', 'Interior primer (coverage area: sf × coats)', 'sf', `${A}*primerCoats`, A, surface, 'painting', '09 91 23', { assumption: 'Gallons come from the chosen primer’s spread rate at purchase.' });
          add('paint.interior', 'Interior paint (coverage area: sf × coats)', 'sf', `${A}*paintCoats`, A, surface, 'painting', '09 91 23', { assumption: 'Gallons come from the chosen paint’s spread rate at purchase.' });
          if (wall) finished = true;
          break;
        case 'custom':
          if (l.item) add(l.item, layerName(l), 'sf', A, A, surface, 'insulation', '07 20 00');
          break;
        case 'container-steel':
        case 'exterior-coating':
          break;
      }
    }
  }

  const lines: AssemblyLine[] = [];
  const list = (s: Set<SurfaceClass>) => [...s].map((x) => SHORT[x]).join(', ');
  for (const [item, a] of acc) {
    const when = [...a.when].join(' + ');
    const label = `${a.label} (${list(a.surfaces)})`;
    const more = { when, ...(a.waste ? { waste: a.waste } : {}), ...(a.confidence ? { confidence: a.confidence } : {}), ...(a.assumptions.size ? { assumptions: [...a.assumptions] } : {}) };
    lines.push(a.gap ? G(item, label, a.unit, a.gap, a.trade, a.csi, { when }) : L(item, label, a.unit, a.terms.map((t) => `(${t})`).join(' + '), a.trade, a.csi, more));
  }
  if (boardArea.length) {
    const area = `(${boardArea.join(' + ')})`;
    const when = [...boardWhen].join(' + ');
    lines.push(
      L('fastener.drywall-screw', 'Drywall screws', 'ea', `${area}*screwsPerSf`, 'drywall', '09 29 00', { confidence: 'derived', when }),
      L('drywall.joint-tape', 'Drywall joint tape', 'lf', `${area}*tapePerSf`, 'drywall', '09 29 00', { confidence: 'derived', when }),
      L('drywall.joint-compound', 'Drywall joint compound', 'gal', `${area}*compoundPerSf`, 'drywall', '09 29 00', { confidence: 'derived', when }),
    );
  }
  if (finished) lines.push(...trimLines('(perimeterNet - doorWidth)'));
  if (notes.size && lines[0]) lines[0] = { ...lines[0], assumptions: [...(lines[0].assumptions ?? []), ...notes] };
  return { id, version: 1, slot: 'container.interior', subject: 'container', label: 'Container insulation and interior: from the insulation design', params, lines, custom: { createdAt: '2026-12-18T00:00:00.000Z', basedOn: 'insulation design' } };
}

/** Compiled assemblies of a design (memoised on the design object). */
const compiled = new WeakMap<InsulationDesign, { byKey: Map<string, Assembly> }>();
/** the assembly a container uses; null for an unconditioned container */
export function insulationAssemblyFor(d: InsulationDesign, containerId: string): Assembly | null {
  if (d.unconditioned?.includes(containerId)) return null;
  let m = compiled.get(d);
  if (!m) compiled.set(d, (m = { byKey: new Map() }));
  const own = d.containers?.[containerId];
  const faces = d.faces?.[containerId];
  const key = own || faces ? JSON.stringify([SURFACE_CLASSES.map((s) => systemFor(d, containerId, s)?.id ?? ''), ...(faces ? [FACE_SIDES.map((x) => faces[x] ?? null)] : [])]) : '';
  let a = m.byKey.get(key);
  if (!a) {
    a = compileInsulation(d, (s) => systemFor(d, containerId, s), key ? `${INSULATION_ASSEMBLY}.v${m.byKey.size}` : INSULATION_ASSEMBLY, faces);
    m.byKey.set(key, a);
  }
  return a;
}

/* ------------------------------------------------------------------ performance */

export interface LayerR {
  layer: string;
  r: number | null;
  source?: string;
}
export interface SystemPerformance {
  /** sum of the rated R-values of the insulating layers that apply; null when one is unknown */
  nominalR: number | null;
  layers: LayerR[];
  /** never computed: what it would need */
  effective: string;
  bridging: string;
}

/** a layer's rated R-value: the layer's own, else per inch × thickness; null when not entered */
export const layerR = (l: InsulationLayer): number | null => (l.rValue !== undefined ? l.rValue : l.rPerInch !== undefined && l.thicknessMm ? Math.round(l.rPerInch * (l.thicknessMm / 25.4) * 100) / 100 : null);

export function systemPerformance(s: InsulationSystem, surface: SurfaceClass): SystemPerformance {
  const { outside, inside } = applicableLayers(s, surface);
  const ins = [...outside, ...inside].filter((l) => INSULATING_KINDS.has(l.kind) || (l.kind === 'custom' && l.rValue !== undefined));
  const layers = ins.map((l) => ({ layer: layerName(l), r: layerR(l), ...(l.rSource ? { source: l.rSource } : {}) }));
  const known = layers.every((x) => x.r !== null);
  const out = outside.some((l) => INSULATING_KINDS.has(l.kind));
  const inn = inside.some((l) => INSULATING_KINDS.has(l.kind));
  const cav = inside.find((l) => l.kind === 'service-cavity');
  const steelFr = cav && (cav.framing === 'steel-furring' || cav.framing === 'steel-stud') && !cav.thermalBreak;
  const bridging = !ins.length
    ? 'No insulation: the steel conducts heat straight through.'
    : out && !inn
      ? 'Continuous insulation outside the steel covers the frame and ribs; cladding fasteners and attachments through it still bridge it.'
      : `Insulation inside the steel: the container’s corner posts, rails and corrugation ribs bridge it${steelFr ? ', and steel framing without a thermal break bridges every cavity' : ''}.`;
  return {
    nominalR: known && layers.length ? Math.round(layers.reduce((t, x) => t + x.r!, 0) * 100) / 100 : layers.length ? null : 0,
    layers,
    effective: 'Not calculated. The nominal R-value is the sum of the rated layer values; the effective whole-assembly value is lower where steel bridges the insulation and needs a thermal analysis.',
    bridging,
  };
}

/* ------------------------------------------------------------------ warnings */

export type InsulationWarningCode =
  | 'missing-thermal-barrier'
  | 'exposed-foam'
  | 'thermal-bridging'
  | 'condensation'
  | 'trapped-moisture'
  | 'corrosion'
  | 'incompatible-vapor'
  | 'uninsulated'
  | 'air-barrier'
  | 'climate'
  | 'energy-targets';
export interface InsulationWarning {
  code: InsulationWarningCode;
  severity: 'warning' | 'info';
  surface?: SurfaceClass;
  system?: string;
  text: string;
}

/**
 * Warnings for the systems in use. `present` lists the surface classes the design has (any area);
 * the checks run on each (surface, system) pair once.
 */
export function insulationWarnings(d: InsulationDesign, present: ReadonlySet<SurfaceClass>, containerIds: readonly string[] = []): InsulationWarning[] {
  const out: InsulationWarning[] = [];
  const seen = new Set<string>();
  const pairs: [SurfaceClass, InsulationSystem | null][] = [];
  for (const s of SURFACE_CLASSES) {
    if (!present.has(s)) continue;
    const ids = new Set<string | null>([d.surfaces[s] ?? null, ...containerIds.filter((c) => d.containers?.[c] && s in d.containers[c]!).map((c) => d.containers![c]![s] ?? null)]);
    for (const id of ids) {
      const k = `${s}|${id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      pairs.push([s, (id && d.systems[id]) || null]);
    }
  }
  const w = (code: InsulationWarningCode, severity: InsulationWarning['severity'], surface: SurfaceClass, sys: InsulationSystem | null, text: string) => out.push({ code, severity, surface, ...(sys ? { system: sys.id } : {}), text: `${SURFACE_LABELS[surface]}${sys ? ` (${sys.name})` : ''}: ${text}` });
  for (const [surface, sys] of pairs) {
    const exposed = EXPOSED_SURFACES.has(surface);
    if (!sys) {
      if (exposed) w('uninsulated', 'warning', surface, null, 'not insulated. The steel is exposed to the outside: expect heat gain or loss and condensation on the inside face.');
      continue;
    }
    const { outside, inside, steel } = applicableLayers(sys, surface);
    const all = [...outside, ...inside];
    const insulating = all.filter((l) => INSULATING_KINDS.has(l.kind));
    if (exposed && !insulating.length) w('uninsulated', 'warning', surface, sys, 'no insulating layer is enabled on an exposed surface.');
    // foam plastics inside need an approved thermal barrier between them and the room
    inside.forEach((l, i) => {
      if (!isFoamPlastic(l)) return;
      const rest = inside.slice(i + 1);
      if (!rest.length) w('exposed-foam', 'warning', surface, sys, `${layerName(l)} is the innermost layer: foam plastic left exposed to the interior.`);
      else if (!rest.some(isBarrier)) w('missing-thermal-barrier', 'warning', surface, sys, `no approved thermal barrier between ${layerName(l)} and the interior (IRC R316.4: ½ in gypsum board or a listed barrier; check the edition the code pack names).`);
    });
    if (outside.length && isFoamPlastic(outside[0]!) && !outside.slice(1).length) w('exposed-foam', 'warning', surface, sys, `${layerName(outside[0]!)} is the outermost layer: foam left exposed to sun and damage.`);
    // thermal bridging
    const cav = inside.find((l) => l.kind === 'service-cavity');
    if (cav && (cav.framing === 'steel-furring' || cav.framing === 'steel-stud') && !cav.thermalBreak) w('thermal-bridging', 'warning', surface, sys, 'steel framing fastened to the steel bridges the insulation; add a thermal break or use wood.');
    if (insulating.length && !outside.some((l) => INSULATING_KINDS.has(l.kind)) && exposed) w('thermal-bridging', 'info', surface, sys, 'insulation inside the steel: corner posts, rails and corrugation ribs remain thermal bridges.');
    // moisture
    const first = inside[0];
    const nextToSteel = inside.filter((l, i) => i === 0 || (i === 1 && first?.kind === 'service-cavity'));
    const perm = nextToSteel.find(isAirPermeable);
    if (exposed && perm) {
      w('condensation', 'warning', surface, sys, `${layerName(perm)} against the steel lets indoor air reach it: condensation potential on the steel (cold nights, night-sky cooling of the roof).`);
      w('corrosion', 'warning', surface, sys, `moisture held against the steel behind ${layerName(perm)}: potential corrosion that cannot be inspected.`);
    }
    const vr = inside.filter((l) => (l.kind === 'vapor-retarder' || l.kind === 'custom') && (l.vaporClass === 'I' || l.vaporClass === 'II'));
    if (vr.length && exposed) {
      w('trapped-moisture', 'warning', surface, sys, `${layerName(vr[0]!)} (class ${vr[0]!.vaporClass}) inside the steel, which is itself a vapor barrier: moisture between them cannot dry.`);
      if (d.climate === 'hot-humid' || d.climate === 'mixed-humid') w('incompatible-vapor', 'warning', surface, sys, 'an interior class I or II vapor retarder in a humid climate traps moisture driven inward; check the code pack and the manufacturers.');
    }
    if (vr.length > 1) w('incompatible-vapor', 'warning', surface, sys, 'more than one class I or II vapor retarder in the build-up.');
    if (steel && (outside.length || first) && steel.prepared !== true && exposed) w('corrosion', 'info', surface, sys, 'the steel is covered without being marked prepared: remove rust and prime it first; corrosion behind insulation cannot be inspected later.');
    // air barrier
    const cladding = outside.some((l) => l.kind === 'siding' || l.kind === 'ventilated-cavity');
    const air = all.some((l) => l.kind === 'air-water-barrier' || l.kind === 'spray-foam-closed' || l.airBarrier);
    if (exposed && cladding && !outside.some((l) => l.kind === 'air-water-barrier' || l.airBarrier)) w('air-barrier', 'warning', surface, sys, 'cladding without an air and water control layer behind it: incomplete air barrier.');
    else if (exposed && !air) w('air-barrier', 'info', surface, sys, 'the container steel is the only air barrier: seal cut edges, container joints and penetrations (sealing assemblies, milestone 7).');
  }
  if (!d.climate) out.push({ code: 'climate', severity: 'info', text: 'Choose the climate for the moisture checks (for Jacksonville, Florida: hot-humid).' });
  out.push({ code: 'energy-targets', severity: 'info', text: 'No energy target is checked here: mandatory targets come only from verified, applicable code sources (the code pack).' });
  return out;
}

/* ------------------------------------------------------------------ survey and finished interior */

export interface FinishedInterior {
  /** interior before construction, mm */
  original: { L: number; W: number; H: number };
  finished: { L: number; W: number; H: number };
  originalMm2: number;
  finishedMm2: number;
  /** build-up thickness per face, mm */
  build: { long1: number; long2: number; end1: number; end2: number; ceiling: number; floor: number };
}
export interface ContainerInsulation {
  id: string;
  label: string;
  conditioned: boolean;
  surfaces: ContainerSurfaces;
  finished: FinishedInterior;
}
export interface InsulationSurvey {
  containers: ContainerInsulation[];
  /** surface classes with area */
  present: Set<SurfaceClass>;
  /** mm² per surface class, inside face */
  areaIn: Record<SurfaceClass, number>;
  originalMm2: number;
  finishedMm2: number;
}

const interiorOf = (c: ContainerEntity) => {
  if (c.spec === 'custom') {
    const d = c.custom ?? { lengthMm: 0, widthMm: 0, heightMm: 0 };
    return { L: Math.max(0, d.lengthMm - 160), W: Math.max(0, d.widthMm - 86), H: Math.max(0, d.heightMm - 198), ext: d };
  }
  const s = CONTAINER_SPECS[c.spec];
  return { L: s.interior.lengthMm, W: s.interior.widthMm, H: s.interior.heightMm, ext: s.external };
};

/** the build-up face by face, and the finished interior of one container */
export function finishedInterior(d: InsulationDesign | undefined, c: ContainerEntity, s: ContainerSurfaces, i: { L: number; W: number; H: number }): FinishedInterior {
  const t = (cls: SurfaceClass) => (d && !d.unconditioned?.includes(c.id) ? insideThicknessMm(systemFor(d, c.id, cls)) : 0);
  const names = sideNames(c);
  const wallT = (side: keyof ContainerSurfaces['sides'], cls: SurfaceClass) => (d && !d.unconditioned?.includes(c.id) ? insideThicknessMm(systemForSide(d, c.id, names[side], cls)) : 0);
  const sideT = (side: keyof ContainerSurfaces['sides']) => {
    const v = s.sides[side];
    const parts: [SurfaceClass, number][] = [
      ['exterior-wall', v.exterior],
      ['courtyard-wall', v.courtyard],
      ['shared-wall', v.shared],
      ['unconditioned-wall', v.unconditioned],
    ];
    // the thickest build-up on any part of the face sets the clear dimension
    return Math.max(0, ...parts.filter(([, len]) => len > 0).map(([k]) => wallT(side, k)));
  };
  const R = containerRect(c);
  const xLong = R.maxX - R.minX >= R.maxY - R.minY;
  // along an x-long container the long faces are minY and maxY
  const long1 = sideT(xLong ? 'minY' : 'minX');
  const long2 = sideT(xLong ? 'maxY' : 'maxX');
  const end1 = sideT(xLong ? 'minX' : 'minY');
  const end2 = sideT(xLong ? 'maxX' : 'maxY');
  const ceiling = Math.max(s.roofIn > 0 ? t('roof') : 0, s.ceilingSharedIn > 0 ? t('ceiling-shared') : 0);
  const floor = Math.max(s.floorIn > 0 ? t('floor') : 0, s.floorSharedIn > 0 ? t('floor-shared') : 0);
  const finished = { L: Math.max(0, i.L - end1 - end2), W: Math.max(0, i.W - long1 - long2), H: Math.max(0, i.H - ceiling - floor) };
  return { original: { ...i }, finished, originalMm2: i.L * i.W, finishedMm2: finished.L * finished.W, build: { long1, long2, end1, end2, ceiling, floor } };
}

const survey = new WeakMap<Design, InsulationSurvey>();
/** Surfaces and finished interior of every container (memoised on the design object). */
export function insulationSurvey(doc: Design): InsulationSurvey {
  const hit = survey.get(doc);
  if (hit) return hit;
  const d = doc.insulation;
  const uncon = new Set(d?.unconditioned ?? []);
  const cs: ContainerEntity[] = [];
  const hosted = new Map<string, OpeningEntity[]>();
  const joins: Extract<Design['entities'][string], { kind: 'join' }>[] = [];
  for (const e of Object.values(doc.entities)) {
    if (e.kind === 'container') cs.push(e);
    else if (e.kind === 'opening' && e.hostId) (hosted.get(e.hostId) ?? hosted.set(e.hostId, []).get(e.hostId)!).push(e);
    else if (e.kind === 'join') joins.push(e);
  }
  const idx = new Map(doc.levels.map((l, k) => [l.id, k]));
  const rect = new Map(cs.map((c) => [c.id, containerRect(c)]));
  const runs = new Map<string, import('@contain3r/geometry').WallRun[]>();
  for (const l of doc.levels) for (const r of envelope(doc, l.id).walls) if (r.faces === 'courtyard') (runs.get(r.containerId) ?? runs.set(r.containerId, []).get(r.containerId)!).push(r);
  const present = new Set<SurfaceClass>();
  const areaIn = Object.fromEntries(SURFACE_CLASSES.map((s) => [s, 0])) as Record<SurfaceClass, number>;
  const out: ContainerInsulation[] = [];
  let o = 0;
  let f = 0;
  for (const c of cs) {
    const r = rect.get(c.id)!;
    const lv = idx.get(c.levelId) ?? 0;
    const same = cs.filter((x) => x !== c && x.levelId === c.levelId && sharedFace(r, rect.get(x.id)!));
    const above = cs.filter((x) => idx.get(x.levelId) === lv + 1);
    const below = cs.filter((x) => idx.get(x.levelId) === lv - 1);
    const i = interiorOf(c);
    const removed = new Map<string, number>();
    const per = new Map<string, JoinCut[]>();
    for (const j of joins) {
      if (j.a !== c.id && j.b !== c.id) continue;
      const pe = doc.entities[j.a === c.id ? j.b : j.a];
      if (pe?.kind !== 'container') continue;
      const cut = joinCut(c, pe, j);
      if (cut) (per.get(pe.id) ?? per.set(pe.id, []).get(pe.id)!).push(cut);
    }
    for (const [k, v] of per) removed.set(k, removedFromContainer(c, v, i.H).areaMm2);
    const sfc = containerSurfaces({
      c,
      interior: i,
      heightMm: i.ext.heightMm,
      neighbours: same.map((x) => ({ c: x, conditioned: !uncon.has(x.id) })),
      removedMm2: removed,
      openings: hosted.get(c.id) ?? [],
      coveredAboveMm2: above.reduce((t, x) => t + intersectionArea(r, rect.get(x.id)!), 0),
      onBelowMm2: below.reduce((t, x) => t + intersectionArea(r, rect.get(x.id)!), 0),
      courtyardRuns: runs.get(c.id),
    });
    const conditioned = !uncon.has(c.id);
    if (conditioned) {
      const add = (k: SurfaceClass, v: number) => {
        if (v > 0) present.add(k);
        areaIn[k] += v;
      };
      add('exterior-wall', sfc.exteriorIn);
      add('courtyard-wall', sfc.courtyardIn);
      add('shared-wall', sfc.sharedIn);
      add('unconditioned-wall', sfc.unconditionedIn);
      add('roof', sfc.roofIn);
      add('ceiling-shared', sfc.ceilingSharedIn);
      add('floor', sfc.floorIn);
      add('floor-shared', sfc.floorSharedIn);
    }
    const fin = finishedInterior(d, c, sfc, { L: i.L, W: i.W, H: i.H });
    if (conditioned) {
      o += fin.originalMm2;
      f += fin.finishedMm2;
    }
    out.push({ id: c.id, label: c.label || (c.spec === 'custom' ? 'custom container' : CONTAINER_SPECS[c.spec].shortLabel), conditioned, surfaces: sfc, finished: fin });
  }
  const res = { containers: out, present, areaIn, originalMm2: o, finishedMm2: f };
  survey.set(doc, res);
  return res;
}

export { interiorRect };
