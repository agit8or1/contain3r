/**
 * Construction layers (construction estimating directive §16): where the parts of the construction
 * are, as plain boxes both views draw, each tied to the takeoff records that measure it. Pure.
 *
 * The boxes are drawing symbols at the true positions. Steel members are drawn at one symbolic
 * thickness (their section is text from the engineer's drawing, never a size computed here), and
 * nothing is placed that the design does not say where: such parts are listed without boxes.
 */
import { CASTING_TOL, containerCorners, containerRect, containersOnLevel, interiorRect, openingPlacement, sharedFace, wallLength, type CutPiece } from '@contain3r/geometry';
import {
  CONNECTION_METHOD_LABELS,
  INSULATING_KINDS,
  MEMBER_ROLE_LABELS,
  OPENING_DEFS,
  containerDims,
  containerLabel,
  documentStatus,
  engineeredElements,
  insideThicknessMm,
  systemFor,
  type ContainerEntity,
  type Design,
  type MemberRole,
} from '@contain3r/model/v4';
import type { ProjectEstimate } from './estimate.js';
import { layerName } from './insulation.js';
import { drainageArrows } from './roofing.js';
import { serviceLayers } from './service-layers.js';
import { designSteelCuts, structureReport } from './structure-plan.js';
import { interiorSize, type QuantityRecord, type TakeoffV2 } from './takeoff2/engine.js';

export const CONSTRUCTION_LAYERS = {
  original: { label: 'Original containers', color: '#64748b' },
  removed: { label: 'Removed steel', color: '#ef4444' },
  reinforcement: { label: 'Reinforcement framing', color: '#f97316' },
  beams: { label: 'Structural beams', color: '#ea580c' },
  columns: { label: 'Support columns', color: '#c2410c' },
  welds: { label: 'Weld locations', color: '#facc15' },
  bolts: { label: 'Bolted connections', color: '#a3a3a3' },
  foundation: { label: 'Foundation connections', color: '#78716c' },
  flashing: { label: 'Flashing', color: '#06b6d4' },
  waterproofing: { label: 'Waterproofing', color: '#3b82f6' },
  insulation: { label: 'Insulation', color: '#ec4899' },
  framing: { label: 'Interior framing', color: '#d97706' },
  finishes: { label: 'Finished surfaces', color: '#84cc16' },
  drainage: { label: 'Roof drainage', color: '#2563eb' },
  water: { label: 'Water pipes', color: '#0ea5e9' },
  drains: { label: 'Drain pipes', color: '#15803d' },
  air: { label: 'Ducts, line sets and exhaust', color: '#8b5cf6' },
  cables: { label: 'Cables', color: '#eab308' },
  bridges: { label: 'Thermal bridges', color: '#e11d48' },
  warnings: { label: 'Engineering warnings', color: '#dc2626' },
} as const;
export type ConstructionLayer = keyof typeof CONSTRUCTION_LAYERS;
export const CONSTRUCTION_LAYER_IDS = Object.keys(CONSTRUCTION_LAYERS) as ConstructionLayer[];

/** Basic choices of the inspector; every layer can still be shown or hidden by itself. */
export const LAYER_PRESETS: Readonly<Record<string, { label: string; layers: readonly ConstructionLayer[] }>> = {
  structure: { label: 'Structure', layers: ['removed', 'reinforcement', 'beams', 'columns', 'welds', 'bolts', 'foundation', 'warnings'] },
  envelope: { label: 'Weather envelope', layers: ['flashing', 'waterproofing', 'drainage'] },
  thermal: { label: 'Insulation', layers: ['insulation', 'bridges'] },
  interior: { label: 'Interior', layers: ['framing', 'finishes'] },
  services: { label: 'Water, air and power', layers: ['water', 'drains', 'air', 'cables'] },
  compare: { label: 'Original and removed', layers: ['original', 'removed'] },
};

/** plan centre, half sizes along its own axes, rotation (radians, plan), heights above the lowest floor; mm */
export interface LayerBox {
  cx: number;
  cy: number;
  hx: number;
  hy: number;
  rot: number;
  z0: number;
  z1: number;
}
export interface LayerPart {
  id: string;
  layer: ConstructionLayer;
  label: string;
  /** construction details */
  details: string[];
  levelId: string;
  /** the items in the design it belongs to */
  entityIds: string[];
  boxes: LayerBox[];
  /** the takeoff records that measure it */
  recordIds: string[];
}

const SYMBOL = 150;
const FACE = 40;
const box = (minX: number, maxX: number, minY: number, maxY: number, z0: number, z1: number): LayerBox => ({ cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, hx: (maxX - minX) / 2, hy: (maxY - minY) / 2, rot: 0, z0, z1 });
/** a box on a wall face: `axis` 'x' = the face of constant x at `at`, running from–to along y */
const onFace = (axis: 'x' | 'y', at: number, from: number, to: number, z0: number, z1: number, t: number): LayerBox => (axis === 'x' ? box(at - t / 2, at + t / 2, from, to, z0, z1) : box(from, to, at - t / 2, at + t / 2, z0, z1));

const layerOfRole = (r: MemberRole): ConstructionLayer => (r === 'header' || r === 'beam' ? 'beams' : r === 'column' || r === 'intermediate-support' ? 'columns' : 'reinforcement');

export function constructionLayers(doc: Design, takeoff: Pick<TakeoffV2, 'records'>, elevationsMm: readonly number[]): LayerPart[] {
  const out: LayerPart[] = [];
  const elev = new Map(doc.levels.map((l, i) => [l.id, elevationsMm[i] ?? 0]));
  const containers = Object.values(doc.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const byId = new Map(containers.map((c) => [c.id, c]));
  const base = (levelId: string) => elev.get(levelId) ?? 0;
  /** interior floor and ceiling of a container above the lowest floor */
  const inner = (c: ContainerEntity): [number, number] => {
    const H = interiorSize(c).H;
    const top = base(c.levelId) + containerDims(c).heightMm - 50;
    return [top - H, top];
  };
  const add = (p: Omit<LayerPart, 'recordIds'>, own: (r: QuantityRecord) => boolean) => out.push({ ...p, recordIds: takeoff.records.filter(own).map((r) => r.id) });
  const of = (r: QuantityRecord, id: string) => r.subject.id === id || r.sources.some((s) => s.entityId === id);

  for (const c of containers) {
    const r = containerRect(c);
    const z = base(c.levelId);
    add({ id: `original:${c.id}`, layer: 'original', label: containerLabel(c), details: ['As delivered, before any steel is cut.'], levelId: c.levelId, entityIds: [c.id], boxes: [box(r.minX, r.maxX, r.minY, r.maxY, z, z + containerDims(c).heightMm)] }, (x) => x.itemKey.startsWith('container.') && x.itemKey !== 'container.panel-removed' && of(x, c.id));
  }

  /* ---------------------------------------------------------------- steel */
  const rep = structureReport(doc, takeoff);
  const element = new Map(rep.elements.map((e) => [e.id, e]));
  const engineered = engineeredElements(doc);
  const status = (id: string) => (engineered.has(id) ? `Approved: ${engineered.get(id)!.title}.` : 'Unresolved: needs a licensed engineer.');
  const st = doc.structure;
  /** where a cut piece is: its wall's axis, its face, and heights */
  const place = (p: CutPiece) => {
    const c = byId.get(p.containerId)!;
    const [axis, side] = [p.wall.at(-2) as 'x' | 'y', p.wall.at(-1)];
    const r = containerRect(c);
    const at = axis === 'x' ? (side === '-' ? r.minX + FACE / 2 : r.maxX - FACE / 2) : side === '-' ? r.minY + FACE / 2 : r.maxY - FACE / 2;
    const [floor] = inner(c);
    return { axis, at, from: p.rect.from, to: p.rect.to, z0: floor + p.rect.h0, z1: floor + p.rect.h1 };
  };
  const CUT = /^(container\.panel-removed|steel\.cut-perimeter|disposal\.|fabrication\.|labor\.(steel|edge|panel)|equipment\.(plasma|cut|grind))/;
  for (const cut of designSteelCuts(doc)) {
    const el = element.get(cut.ownerId);
    if (!el || !cut.pieces.length) continue;
    const at = cut.pieces.map(place);
    const levelId = el.levelId ?? doc.levels[0]!.id;
    const g = { levelId, entityIds: [cut.ownerId] };
    add({ ...g, id: `removed:${cut.ownerId}`, layer: 'removed', label: el.label, details: [`Cut through ${cut.pieces.length} steel wall${cut.pieces.length === 1 ? '' : 's'}.`, status(cut.ownerId)], boxes: at.map((p) => onFace(p.axis, p.at, p.from, p.to, p.z0, p.z1, FACE)) }, (r) => CUT.test(r.itemKey) && of(r, cut.ownerId));

    for (const m of Object.values(st?.members ?? {}).filter((x) => x.elementId === cut.ownerId)) {
      const walls = m.perWall ? at : at.slice(0, 1);
      const boxes = walls.flatMap((p): LayerBox[] => {
        const post = (x: number) => onFace(p.axis, p.at, x - SYMBOL / 2, x + SYMBOL / 2, p.z0, p.z1, SYMBOL);
        const bar = (z: number) => onFace(p.axis, p.at, p.from - SYMBOL, p.to + SYMBOL, z, z + SYMBOL, SYMBOL);
        const plate = (x: number, z: number) => onFace(p.axis, p.at, x - SYMBOL, x + SYMBOL, z - SYMBOL, z + SYMBOL, FACE);
        switch (m.role) {
          case 'header':
          case 'beam':
          case 'frame':
            return [bar(p.z1)];
          case 'sill':
          case 'floor-reinforcement':
          case 'floor-transition-plate':
            return [bar(p.z0 - SYMBOL)];
          case 'jamb':
          case 'column':
            return [post(p.from - SYMBOL / 2), post(p.to + SYMBOL / 2)].slice(0, Math.max(1, m.count));
          case 'intermediate-support':
            return Array.from({ length: Math.min(20, m.count) }, (_, i) => post(p.from + ((p.to - p.from) * (i + 1)) / (m.count + 1)));
          case 'reinforcement-plate':
          case 'gusset':
            return [plate(p.from, p.z1), plate(p.to, p.z1), plate(p.from, p.z0), plate(p.to, p.z0)].slice(0, Math.max(1, m.count));
          default:
            return [];
        }
      });
      const s = m.sectionId ? st!.sections[m.sectionId] : undefined;
      add({ ...g, id: `member:${m.id}`, layer: layerOfRole(m.role), label: `${MEMBER_ROLE_LABELS[m.role]}: ${el.label}`, details: [s ? `Section ${s.designation}.` : 'No section entered.', `${m.count} ${m.perWall ? 'for each steel wall' : 'in all'}, made ${m.location === 'shop' ? 'in the shop' : 'on site'}.`, status(cut.ownerId), ...(m.note ? [m.note] : [])], boxes }, (r) => r.subject.kind === 'member' && r.subject.id === m.id);
    }
    for (const c of Object.values(st?.connections ?? {}).filter((x) => x.elementId === cut.ownerId)) {
      const welded = c.method !== 'bolted' && c.method !== 'mechanical';
      const d = SYMBOL * 0.6;
      add(
        {
          ...g, id: `connection:${c.id}`, layer: welded ? 'welds' : 'bolts', label: `${CONNECTION_METHOD_LABELS[c.method]}: ${el.label}`,
          details: [c.basis === 'allowance' ? `Allowance of ${c.allowanceLf ?? 0} ft of weld.` : `${c.joints ?? 0} joints${c.weldSize ? `, ${c.weldSize}` : ''}${c.boltSpec ? `, ${c.boltSpec}` : ''}.`, 'Marked at the corners of the opening; the engineer’s detail gives the exact places.', status(cut.ownerId)],
          boxes: at.flatMap((p) => [p.from, p.to].flatMap((x) => [p.z0, p.z1].map((z) => onFace(p.axis, p.at, x - d, x + d, z - d, z + d, SYMBOL * 1.3)))),
        },
        (r) => r.subject.kind === 'connection' && r.subject.id === c.id,
      );
    }
    // the takeoff's own preliminary steel, until members are entered for this opening
    if (!Object.values(st?.members ?? {}).some((m) => m.elementId === cut.ownerId)) {
      const steel = (key: string) => (x: QuantityRecord) => x.itemKey === key && of(x, cut.ownerId);
      const has = (key: string) => takeoff.records.some(steel(key));
      const beam = at.map((p) => onFace(p.axis, p.at, p.from - SYMBOL, p.to + SYMBOL, p.z1, p.z1 + SYMBOL, SYMBOL));
      const posts = at.flatMap((p) => [p.from - SYMBOL / 2, p.to + SYMBOL / 2].map((x) => onFace(p.axis, p.at, x - SYMBOL / 2, x + SYMBOL / 2, p.z0, p.z1, SYMBOL)));
      const why = ['Preliminary: no member is entered for this opening.', status(cut.ownerId)];
      if (has('steel.removal-beam')) add({ ...g, id: `beam:${cut.ownerId}`, layer: 'beams', label: `Beam: ${el.label}`, details: why, boxes: beam }, steel('steel.removal-beam'));
      if (has('steel.removal-post')) add({ ...g, id: `post:${cut.ownerId}`, layer: 'columns', label: `Posts: ${el.label}`, details: why, boxes: posts }, steel('steel.removal-post'));
      if (has('steel.opening-frame')) add({ ...g, id: `frame:${cut.ownerId}`, layer: 'reinforcement', label: `Frame: ${el.label}`, details: why, boxes: [...beam, ...posts] }, steel('steel.opening-frame'));
    }
    const flags = rep.flags.filter((f) => f.elementId === cut.ownerId);
    if (flags.length) {
      const p = at[0]!;
      const mid = (p.from + p.to) / 2;
      add({ ...g, id: `warning:${cut.ownerId}`, layer: 'warnings', label: el.label, details: [...new Set(flags.map((f) => f.message))], boxes: [onFace(p.axis, p.at, mid - SYMBOL, mid + SYMBOL, p.z1 + SYMBOL, p.z1 + 3 * SYMBOL, 2 * SYMBOL)] }, () => false);
    }
  }
  // members and connections of the whole project have no place in the design
  for (const m of Object.values(st?.members ?? {}).filter((x) => x.elementId === null))
    add({ id: `member:${m.id}`, layer: layerOfRole(m.role), label: `${MEMBER_ROLE_LABELS[m.role]}: whole project`, details: ['Entered for the whole project, so it has no place on the drawing.'], levelId: doc.levels[0]!.id, entityIds: [], boxes: [] }, (r) => r.subject.kind === 'member' && r.subject.id === m.id);

  /* ---------------------------------------------------------------- foundation */
  const fd = doc.foundation;
  const ground = doc.levels[0] ? containersOnLevel(doc, doc.levels[0].id) : [];
  if (fd && ground.length) {
    const pts: { x: number; y: number; id: string }[] = [];
    for (const c of ground) {
      const cs = containerCorners(c);
      const n = fd.containers[c.id]?.intermediatePerSide ?? fd.intermediatePerSide ?? 0;
      const extra: { x: number; y: number }[] = [];
      // along the two long sides
      const sides = [0, 1, 2, 3].map((i) => [cs[i]!, cs[(i + 1) % 4]!] as const).sort((p, q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) - Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y));
      for (const [a, b] of sides.slice(0, 2)) for (let i = 1; i <= n; i++) extra.push({ x: a.x + ((b.x - a.x) * i) / (n + 1), y: a.y + ((b.y - a.y) * i) / (n + 1) });
      for (const p of cs) if (!fd.shareCorners || !pts.some((q) => Math.abs(q.x - p.x) <= CASTING_TOL && Math.abs(q.y - p.y) <= CASTING_TOL)) pts.push({ ...p, id: c.id });
      for (const p of extra) pts.push({ ...p, id: c.id });
    }
    const z = base(doc.levels[0]!.id);
    add({ id: 'foundation', layer: 'foundation', label: 'Foundation supports', details: [`${pts.length} support points placed${fd.extraSupports ? `, and ${fd.extraSupports} more without a place` : ''}. Symbols, not footing sizes.`, fd.engineered?.documented ? 'Engineered design recorded.' : 'Preliminary: needs a licensed engineer.'], levelId: doc.levels[0]!.id, entityIds: ground.map((c) => c.id), boxes: pts.map((p) => box(p.x - 200, p.x + 200, p.y - 200, p.y + 200, z - 300, z)) }, (r) => r.itemKey.startsWith('foundation.'));
  }

  if (!fd)
    for (const c of ground) {
      const z = base(c.levelId);
      add({ id: `anchors:${c.id}`, layer: 'foundation', label: `Anchors of ${containerLabel(c)}`, details: ['At the corner castings. No foundation design yet: needs a licensed engineer.'], levelId: c.levelId, entityIds: [c.id], boxes: containerCorners(c).map((p) => box(p.x - 100, p.x + 100, p.y - 100, p.y + 100, z - 200, z)) }, (x) => x.itemKey === 'structure.container-anchor' && of(x, c.id));
    }

  /* ---------------------------------------------------------------- weather envelope */
  const wp = doc.weatherproofing;
  const sealed = (k: 'container-roof-seam' | 'container-vertical' | 'container-stack' | 'roof-intersection') => (!wp ? 'No weatherproofing design yet.' : wp.joints[k]?.enabled ? 'Sealed in the weatherproofing design.' : 'Not sealed in the weatherproofing design.');
  for (const l of doc.levels) {
    const cs = containersOnLevel(doc, l.id);
    for (let a = 0; a < cs.length; a++)
      for (let b = a + 1; b < cs.length; b++) {
        const [A, B] = [cs[a]!, cs[b]!];
        const f = sharedFace(containerRect(A), containerRect(B));
        if (!f) continue;
        const h = Math.min(containerDims(A).heightMm, containerDims(B).heightMm);
        const z = base(l.id);
        const len = Math.round((f.length / 304.8) * 10) / 10;
        add(
          {
            id: `seam:${A.id}:${B.id}`, layer: 'waterproofing', label: `Joint ${containerLabel(A)} / ${containerLabel(B)}`, details: [`Along the roof, ${len} ft: ${sealed('container-roof-seam')}`, `Down each end: ${sealed('container-vertical')}`], levelId: l.id, entityIds: [A.id, B.id],
            boxes: [onFace(f.axis, f.at, f.from, f.to, z + h, z + h + FACE, SYMBOL), onFace(f.axis, f.at, f.from - FACE, f.from, z, z + h, SYMBOL), onFace(f.axis, f.at, f.to, f.to + FACE, z, z + h, SYMBOL)],
          },
          (r) => /^(roof\.seam|seal\.container-(roof-seam|vertical))/.test(r.itemKey) && (of(r, A.id) || of(r, B.id)),
        );
      }
  }
  for (const o of Object.values(doc.entities)) {
    if (o.kind !== 'opening' || !o.hostId) continue;
    const host = byId.get(o.hostId);
    const p = host && openingPlacement(o, host);
    if (!host || !p) continue;
    const axis: 'x' | 'y' = Math.abs(p.dir.x) > Math.abs(p.dir.y) ? 'y' : 'x';
    const at = axis === 'x' ? p.center.x : p.center.y;
    const mid = axis === 'x' ? p.center.y : p.center.x;
    const [from, to] = [mid - o.widthMm / 2, mid + o.widthMm / 2];
    const z0 = inner(host)[0] + o.sillMm;
    const z1 = z0 + o.heightMm;
    const t = 60;
    add({ id: `flashing:${o.id}`, layer: 'flashing', label: `${OPENING_DEFS[o.type].label} in ${containerLabel(host)}`, details: ['Head, jambs and sill. The sill stays drained.'], levelId: o.levelId, entityIds: [o.id], boxes: [onFace(axis, at, from - t, to + t, z1, z1 + t, SYMBOL), onFace(axis, at, from - t, to + t, z0 - t, z0, SYMBOL), onFace(axis, at, from - t, from, z0, z1, SYMBOL), onFace(axis, at, to, to + t, z0, z1, SYMBOL)] }, (r) => /flashing|sill-pan|sealant|weatherstrip|^opening\.|window-install|door-install/.test(r.itemKey) && of(r, o.id));
  }
  const arrows = new Map<string, LayerBox[]>();
  for (const a of drainageArrows(doc)) {
    const s = a.side === 'minX' || a.side === 'minY' ? -1 : 1;
    const z = a.topMm + 100;
    const b = a.side.endsWith('X') ? box(Math.min(a.x, a.x + s * 900), Math.max(a.x, a.x + s * 900), a.y - 50, a.y + 50, z, z + FACE) : box(a.x - 50, a.x + 50, Math.min(a.y, a.y + s * 900), Math.max(a.y, a.y + s * 900), z, z + FACE);
    arrows.set(a.containerId, [...(arrows.get(a.containerId) ?? []), b]);
  }
  for (const [id, boxes] of arrows) add({ id: `drainage:${id}`, layer: 'drainage', label: `Roof of ${containerLabel(byId.get(id)!)}`, details: ['From the middle of the roof toward the sides it drains to.'], levelId: byId.get(id)!.levelId, entityIds: [id], boxes }, (r) => /^roof\./.test(r.itemKey) && of(r, id));

  /* ---------------------------------------------------------------- insulation, framing, finishes */
  const ins = doc.insulation;
  for (const c of containers) {
    const r = interiorRect(c);
    const e = containerRect(c);
    const [z0, z1] = inner(c);
    const g = { levelId: c.levelId, entityIds: [c.id] };
    const heated = !ins?.unconditioned?.includes(c.id);
    const sys = ins && heated ? systemFor(ins, c.id, 'exterior-wall') : null;
    if (!ins) {
      const t = 50;
      add({ ...g, id: `insulation:${c.id}`, layer: 'insulation', label: `Insulation of ${containerLabel(c)}`, details: ['The takeoff’s default interior assembly: no insulation design yet.'], boxes: [box(r.minX, r.maxX, r.minY, r.minY + t, z0, z1), box(r.minX, r.maxX, r.maxY - t, r.maxY, z0, z1), box(r.minX, r.minX + t, r.minY + t, r.maxY - t, z0, z1), box(r.maxX - t, r.maxX, r.minY + t, r.maxY - t, z0, z1)] }, (x) => /^(insulation\.|framing\.furring|fastener\.furring|adhesive\.construction)/.test(x.itemKey) && of(x, c.id));
    }
    if (ins && sys) {
      const t = Math.max(12, insideThicknessMm(sys));
      add({ ...g, id: `insulation:${c.id}`, layer: 'insulation', label: `${sys.name}: ${containerLabel(c)}`, details: [`Exterior walls, outside in: ${sys.layers.filter((l) => l.enabled).map(layerName).join(', ')}.`, 'Drawn on all four walls at the exterior walls’ inside thickness.'], boxes: [box(r.minX, r.maxX, r.minY, r.minY + t, z0, z1), box(r.minX, r.maxX, r.maxY - t, r.maxY, z0, z1), box(r.minX, r.minX + t, r.minY + t, r.maxY - t, z0, z1), box(r.maxX - t, r.maxX, r.minY + t, r.maxY - t, z0, z1)] }, (x) => x.itemKey.startsWith('insulation.') && of(x, c.id));
      const steel = sys.layers.findIndex((l) => l.kind === 'container-steel');
      if (sys.layers.some((l, i) => l.enabled && i > steel && INSULATING_KINDS.has(l.kind))) {
        const h = base(c.levelId) + containerDims(c).heightMm;
        const post = (x: number, y: number) => box(x - 75, x + 75, y - 75, y + 75, base(c.levelId), h);
        add({ ...g, id: `bridges:${c.id}`, layer: 'bridges', label: `Corner posts and rails of ${containerLabel(c)}`, details: ['Insulation inside the steel: the posts, rails and corrugation ribs carry heat past it.'], boxes: [post(e.minX + 75, e.minY + 75), post(e.maxX - 75, e.minY + 75), post(e.minX + 75, e.maxY - 75), post(e.maxX - 75, e.maxY - 75), box(e.minX, e.maxX, e.minY, e.minY + 60, h - 100, h), box(e.minX, e.maxX, e.maxY - 60, e.maxY, h - 100, h)] }, () => false);
      }
    }
    add({ ...g, id: `finishes:${c.id}`, layer: 'finishes', label: `Finishes of ${containerLabel(c)}`, details: ['Floor, wall and ceiling finishes of this container.'], boxes: [box(r.minX, r.maxX, r.minY, r.maxY, z0, z0 + 20)] }, (x) => /^(drywall|paint|floor|flooring|tile|trim|baseboard)\b/.test(x.itemKey) && of(x, c.id));
  }
  for (const w of Object.values(doc.entities)) {
    if (w.kind !== 'wall') continue;
    const mid = { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 };
    const host = containersOnLevel(doc, w.levelId).find((c) => {
      const r = containerRect(c);
      return mid.x >= r.minX && mid.x <= r.maxX && mid.y >= r.minY && mid.y <= r.maxY;
    });
    const [z0, z1] = host ? inner(host) : [base(w.levelId), base(w.levelId) + 2400];
    add({ id: `framing:${w.id}`, layer: 'framing', label: `Interior wall, ${Math.round((wallLength(w) / 304.8) * 10) / 10} ft`, details: [`${Math.round(w.thicknessMm)} mm thick.`], levelId: w.levelId, entityIds: [w.id], boxes: [{ cx: mid.x, cy: mid.y, hx: wallLength(w) / 2, hy: w.thicknessMm / 2, rot: Math.atan2(w.y2 - w.y1, w.x2 - w.x1), z0, z1 }] }, (r) => of(r, w.id));
  }
  /* ---------------------------------------------------------------- water, drains, air, cables */
  const heights = new Map(doc.levels.map((l) => {
    const c = containersOnLevel(doc, l.id)[0];
    const [floor, ceiling] = c ? inner(c) : [base(l.id), base(l.id) + 2400];
    return [l.id, { frame: base(l.id), floor, ceiling }] as const;
  }));
  if (containers.length) for (const p of serviceLayers(doc, (id) => heights.get(id)!)) out.push({ ...p, recordIds: [] });
  const stale = Object.values(st?.documents ?? {}).filter((d) => documentStatus(doc, d).state === 'invalidated');
  if (stale.length) add({ id: 'warning:documents', layer: 'warnings', label: 'Engineering documents', details: stale.map((d) => `“${d.title}” was approved for an earlier design.`), levelId: doc.levels[0]!.id, entityIds: [], boxes: [] }, () => false);
  return out;
}

export interface PartCost {
  items: { itemKey: string; label: string; quantity: number | null; unit: string; cents: number | null }[];
  /** what is priced of it */
  cents: number;
  unpriced: number;
}
/** Quantities of a part and its share, by quantity, of what each item costs. An item without a price has none. */
export function partCost(p: Pick<LayerPart, 'recordIds'>, takeoff: Pick<TakeoffV2, 'records' | 'items'>, est: Pick<ProjectEstimate, 'lines'>): PartCost {
  const ids = new Set(p.recordIds);
  const mine = new Map<string, { q: number; gaps: number; r: QuantityRecord }>();
  for (const r of takeoff.records) {
    if (!ids.has(r.id)) continue;
    const m = mine.get(r.itemKey) ?? { q: 0, gaps: 0, r };
    if (r.required === null) m.gaps++;
    else m.q += r.required;
    mine.set(r.itemKey, m);
  }
  const items = [...mine].map(([itemKey, m]) => {
    const line = est.lines.find((l) => l.itemKey === itemKey);
    const total = takeoff.items.find((i) => i.itemKey === itemKey)?.required ?? 0;
    const quantity = m.gaps && !m.q ? null : m.q;
    const priced = line && line.status !== 'info' && line.totalCents !== 0 && total > 0 && quantity !== null;
    return { itemKey, label: m.r.label, quantity, unit: m.r.unit as string, cents: priced ? Math.round((line.totalCents * m.q) / total) : null, needs: line?.status === 'unpriced' };
  });
  return { items: items.map(({ itemKey, label, quantity, unit, cents }) => ({ itemKey, label, quantity, unit, cents })), cents: items.reduce((s, i) => s + (i.cents ?? 0), 0), unpriced: items.filter((i) => i.needs).length };
}
