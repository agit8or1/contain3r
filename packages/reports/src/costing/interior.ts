/**
 * The interior counted from the material list (cost directive, section 5): each surface at the price of its own work.
 * Quantities are those in place, before waste, because the published prices have waste in them. What is in the list
 * and has no price, or is inside the price of another line, is said: nothing is left out in silence.
 */
import { computeTakeoffV2, type QuantityRecord } from '@contain3r/engine';
import type { Design } from '@contain3r/model/v4';
import type { FinishRateKey } from './finish-averages.js';

export interface InteriorLine {
  key: FinishRateKey;
  label?: string;
  quantity: number;
  /** of it, on the containers themselves; the rest is on interior walls */
  onRooms: number;
  /** design objects it is counted on */
  objects: string[];
  /** why it stands for something nobody has chosen yet */
  provisional?: string;
}
export interface InteriorCount {
  lines: InteriorLine[];
  /** in the material list, without a price */
  open: { label: string; what: string }[];
}

const num = (r: QuantityRecord, k: string): number => {
  const v = r.inputs[k]?.value;
  return typeof v === 'number' ? v : 0;
};
/** the share of a record of walls and ceiling that is ceiling; the rest is wall */
function ceilingShare(r: QuantityRecord): number {
  const ceiling = num(r, 'roofIn') + num(r, 'ceilShIn') + num(r, 'ceiling');
  const walls = ['extIn', 'yardIn', 'sharedIn', 'unconIn', 'wallNet'].reduce((t, k) => t + num(r, k), 0);
  return ceiling + walls > 0 ? ceiling / (ceiling + walls) : r.label.includes('ceiling') && !r.label.includes('wall') ? 1 : 0;
}
const faces = (r: QuantityRecord) => {
  const ceiling = num(r, 'roofIn') + num(r, 'ceilShIn') + num(r, 'ceiling');
  const walls = ['extIn', 'yardIn', 'sharedIn', 'unconIn', 'wallNet'].reduce((t, k) => t + num(r, k), 0);
  return { ceiling, walls };
};
const FLOORS: Readonly<Record<string, FinishRateKey>> = {
  'flooring.laminate': 'plan.finFloorLaminate',
  'flooring.vinyl-plank': 'plan.finFloorVinyl',
  'flooring.hardwood': 'plan.finFloorHardwood',
  'flooring.carpet': 'plan.finFloorCarpet',
  'flooring.sheet-vinyl': 'plan.finFloorSheet',
};
/** siding by the finish chosen for the outside; another one has no price here */
const SIDINGS: Readonly<Record<string, FinishRateKey>> = {
  'fibre-cement': 'plan.outSidingCement', 'vinyl-siding': 'plan.outSidingVinyl', 'timber-cladding': 'plan.outSidingWood', 'board-and-batten': 'plan.outSidingWood',
  aluminium: 'plan.outSidingMetal', galvanized: 'plan.outSidingMetal', corten: 'plan.outSidingMetal', 'painted-steel': 'plan.outSidingMetal',
};
const outside = (r: QuantityRecord) => num(r, 'extOut') + num(r, 'yardOut') + num(r, 'unconOut');
/** parts that are inside the price of the line named */
const INSIDE = /^(drywall\.joint|fastener\.(drywall|furring|insulation|plate|backer)|paint\.(primer-)?interior|flooring\.(underlayment|tack|carpet-pad)|adhesive\.|sealant\.caulk|tape\.|framing\.(stud|plate|track|header|steel-track|furring|plate-cavity)|tile\.(grout|thinset|backer)|subfloor\.retain|insulation\.batt-)/;

/** `skip`: kinds of interior wall the owner has a price for with everything in it */
export function interiorCount(d: Design, skip: ReadonlySet<string> = new Set()): InteriorCount {
  const sums = new Map<string, InteriorLine>();
  const open: InteriorCount['open'] = [];
  const add = (key: FinishRateKey, quantity: number, r: QuantityRecord, more: { label?: string; provisional?: string } = {}) => {
    if (!(quantity > 1e-6)) return;
    const id = `${key}|${more.label ?? ''}`;
    const at = sums.get(id) ?? { key, quantity: 0, onRooms: 0, objects: [], ...more };
    at.quantity += quantity;
    if (r.subject.kind !== 'wall') at.onRooms += quantity;
    if (!at.objects.includes(r.subject.id)) at.objects.push(r.subject.id);
    sums.set(id, at);
  };
  const left = new Map<string, { label: string; quantity: number; unit: string }>();
  const records = computeTakeoffV2(d).records.filter((r) => !skip.has(r.slot));
  const painted = new Set(records.filter((r) => r.itemKey === 'paint.interior' && r.required).map((r) => `${r.assembly.id}|${r.subject.id}`));
  const lined = new Set<string>();
  const sided = new Set(records.filter((r) => r.itemKey === 'siding.exterior' && r.required).map((r) => r.subject.id));
  for (const r of records) {
    const q = r.required;
    if (q === null || q <= 0) continue;
    const k = r.itemKey;
    const partition = r.slot === 'wall.interior' || r.slot === 'wall.partition';
    if (k === 'drywall.gypsum-board') {
      const up = partition ? 0 : ceilingShare(r);
      add('plan.finBoardWall', q * (1 - up), r);
      add('plan.finBoardCeiling', q * up, r);
      if (partition) add(r.assembly.id.includes('steel') ? 'plan.finPartitionSteel' : 'plan.finPartition', num(r, 'L') * num(r, 'H'), r);
      if (painted.has(`${r.assembly.id}|${r.subject.id}`)) {
        add('plan.finPaintWall', q * (1 - up), r);
        add('plan.finPaintCeiling', q * up, r);
      }
    } else if (k.startsWith('framing.') && !partition && !lined.has(`${r.assembly.id}|${r.subject.id}`) && /furring|cavity|hat|stud/.test(k) && k !== 'framing.cavity-batten') {
      const f = faces(r);
      if (!f.walls && !f.ceiling) continue;
      lined.add(`${r.assembly.id}|${r.subject.id}`);
      add(/stud|cavity/.test(k) ? 'plan.finLiningSteel' : 'plan.finLining', f.walls, r);
      add('plan.finCeilingFrame', f.ceiling, r);
    } else if (FLOORS[k]) add(FLOORS[k], q, r);
    else if (/^flooring\..*tile|^tile\.floor/.test(k)) add('plan.finFloorTile', q, r);
    else if (k === 'flooring.finish') add('plan.finFloorVinyl', q, r, { label: 'Floor covering (none is chosen: priced as vinyl plank)', provisional: 'no floor is chosen' });
    else if (k === 'coating.floor-sealer' && r.label.startsWith('Concrete')) add('plan.finFloorSeal', num(r, 'floor') || q / 2, r);
    else if (k === 'siding.exterior') {
      const at = d.entities[r.subject.id];
      const id = at?.kind === 'container' ? at.finishes?.exterior?.id : undefined;
      if (!id) add('plan.outSidingMetal', q, r, { label: 'Siding (none is chosen: priced as metal)', provisional: 'no siding is chosen' });
      else if (SIDINGS[id]) add(SIDINGS[id], q, r);
      else left.set(`${k}|${id}`, { label: `Outside walls in ${id}`, quantity: (left.get(`${k}|${id}`)?.quantity ?? 0) + q, unit: 'sf' });
    } else if (k === 'framing.cavity-batten') add('plan.outBattens', outside(r), r);
    else if (k === 'membrane.air-water-barrier') {
      const wall = Math.min(q, outside(r));
      add('plan.outWrap', wall, r);
      if (q - wall > 1) left.set(k, { label: 'Air and water barrier on roofs', quantity: (left.get(k)?.quantity ?? 0) + q - wall, unit: 'sf' });
    } else if (k === 'container.skin-walls' && !sided.has(r.subject.id)) add('plan.outPaint', q, r);
    else if (k === 'tile.shower') add('plan.finShowerTile', q, r);
    else if (k === 'tile.wall') add('plan.finShowerTile', q, r, { label: 'Tile on bathroom walls' });
    else if (k === 'shower.waterproofing') add('plan.finShowerSeal', q, r);
    else if (k === 'tile.backsplash') add('plan.finBacksplash', q, r);
    else if (k === 'trim.baseboard') add('plan.finBase', q, r);
    else if (k === 'trim.casing') add(r.assembly.id.includes('window') ? 'plan.finCasingWindow' : 'plan.finCasingDoor', q, r);
    else if (k.startsWith('insulation.board.')) {
      const inches = Number(/\.(\d+)mm$/.exec(k)?.[1] ?? 0) / 25.4;
      if (!inches) left.set(k, { label: `${r.label} of unknown thickness`, quantity: (left.get(k)?.quantity ?? 0) + q, unit: r.unit });
      else {
        add('plan.finBoardFoam', q, r);
        add('plan.finBoardMore', q * Math.max(0, Math.round(inches * 10) / 10 - 1), r);
      }
    } else if (k === 'insulation.rigid-board') add('plan.finBoardFoam', q, r, { label: 'Insulation board (none is chosen: priced as 1 in)', provisional: 'no insulation is chosen' });
    else if (/^insulation\.batt(\.|$)/.test(k)) add(k.includes('mineral') ? 'plan.finBattWool' : 'plan.finBattGlass', q, r);
    else if (k === 'insulation.spray-foam') add('plan.finFoam', q, r, r.confidence === 'allowance' ? { label: 'Closed-cell spray foam (no insulation is chosen: 2 in assumed)', provisional: 'no insulation is chosen' } : {});
    else if (!INSIDE.test(k) && /^(flooring|insulation|finish|stain|paint|coating\.(floor|thermal)|membrane\.vapor|trim|accessory\.cavity|framing\.cavity|siding|membrane\.air|drywall|ceiling|panel)/.test(k)) {
      const was = left.get(k);
      left.set(k, { label: r.label, unit: r.unit, quantity: (was?.quantity ?? 0) + q });
    }
  }
  const unit: Readonly<Record<string, string>> = { sf: 'sq ft', lf: 'ft', ea: '', bf: 'board feet' };
  for (const x of left.values()) open.push({ label: x.label, what: `${Math.round(x.quantity).toLocaleString('en-US')} ${unit[x.unit] ?? x.unit}`.trim() });
  return { lines: [...sums.values()].sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key)), open };
}
const ORDER: FinishRateKey[] = ['plan.outPaint', 'plan.outWrap', 'plan.outBattens', 'plan.outSidingCement', 'plan.outSidingVinyl', 'plan.outSidingMetal', 'plan.outSidingWood', 'plan.finPartition', 'plan.finPartitionSteel', 'plan.finBoardFoam', 'plan.finBoardMore', 'plan.finBattWool', 'plan.finBattGlass', 'plan.finFoam', 'plan.finLining', 'plan.finLiningSteel', 'plan.finCeilingFrame', 'plan.finBoardWall', 'plan.finBoardCeiling', 'plan.finPaintWall', 'plan.finPaintCeiling', 'plan.finFloorLaminate', 'plan.finFloorVinyl', 'plan.finFloorSheet', 'plan.finFloorHardwood', 'plan.finFloorCarpet', 'plan.finFloorSeal', 'plan.finFloorTile', 'plan.finShowerTile', 'plan.finShowerSeal', 'plan.finBacksplash', 'plan.finBase', 'plan.finCasingDoor', 'plan.finCasingWindow'];
