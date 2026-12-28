/**
 * Designs made at random from a seed (directive R2 2026-12-27, section 29): homes of the wizard, samples and
 * loose heaps of containers, then whole or damaged on purpose. The same seed always gives the same design.
 */
import { SpatialIndex, adjacencies } from '@contain3r/geometry';
import { CONTAINER_SPECS, containerDims, doorOperation, furnitureFront, presetDesign, SAMPLE_DESIGNS, SampleBuilder, WIZARD_LAYOUTS, sampleDesign, wizardContainerCounts, wizardDesign, type Design, type Entity, type FurnitureType, type OpeningType, type Rotation, type Side, type SpecId, type WizardLayout } from '@contain3r/model/v4';

export interface RandomDesign {
  seed: number;
  design: Design;
  /** how it was made, for the message of a failing test */
  how: string[];
}
export function dice(seed: number) {
  let a = (seed * 0x9e3779b1) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!;
  return { next, int, pick, chance: (p: number) => next() < p };
}
type Dice = ReturnType<typeof dice>;
const NOW = new Date(0);

function wizardHome(r: Dice, how: string[]): Design {
  for (let n = 0; n < 40; n++) {
    const layout = r.pick(Object.keys(WIZARD_LAYOUTS) as WizardLayout[]);
    const o = { layout, type: r.pick(['home', 'home', 'home', 'tiny', 'guest', 'duplex', 'office'] as const), length: r.pick([20, 40, 40, 45] as const), highCube: r.chance(0.7), storeys: r.pick([1, 1, 2, 3]), bedrooms: r.int(1, 5), bathrooms: r.int(1, 3), study: r.chance(0.3), laundry: r.chance(0.7), living: r.pick([1, 1, 2]), kitchen: r.pick(['standard', 'large'] as const), porch: r.chance(0.3) };
    const counts = wizardContainerCounts(o);
    if (!counts.length || counts[0]! > 10) continue;
    how.push(`wizard ${JSON.stringify(o)}`);
    return wizardDesign(o, NOW);
  }
  how.push('wizard, defaults');
  return wizardDesign({}, NOW);
}
const THINGS: readonly FurnitureType[] = ['bedQueen', 'bedTwin', 'closet', 'dresser', 'sofa', 'armchair', 'tvStand', 'diningTable4', 'fridge', 'stove', 'sink', 'counter', 'dishwasher', 'toilet', 'vanity', 'vanitySmall', 'shower', 'bathtub', 'washer', 'dryer', 'waterHeater', 'desk', 'bookshelf'];
/** containers beside, behind, on top of and across one another, with whatever fell into them */
function heap(r: Dice, how: string[]): Design {
  const floors = r.pick([1, 1, 2]);
  const b = new SampleBuilder('Heap', floors === 2 ? ['Ground', 'Upper'] : ['Ground'], NOW);
  const spec = r.pick(['20std', '20hc', '40std', '40hc', '45hc'] as SpecId[]);
  const { lengthMm: L, widthMm: W } = CONTAINER_SPECS[spec].external;
  const n = r.int(1, 5);
  how.push(`heap of ${n} × ${spec}, ${floors} floor(s)`);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = `c${i}`;
    if (r.chance(0.2)) b.boxNS(id, 0, spec, L / 2 + W / 2, i * W + L / 2, `Box ${i}`);
    else b.box(id, 0, spec, r.chance(0.15) ? r.int(-900, 900) : 0, i * W, `Box ${i}`);
    ids.push(id);
  }
  if (floors === 2) { b.box('up', 1, spec, 0, 0, 'Upper'); ids.push('up'); }
  for (let i = 1; i < n; i++) if (r.chance(0.6)) b.join(`c${i - 1}`, `c${i}`);
  for (const id of ids) {
    const box = b.ext(id);
    for (let k = r.int(0, 3); k > 0; k--) {
      const side = r.pick(['N', 'S', 'E', 'W'] as Side[]);
      const [lo, hi] = side === 'N' || side === 'S' ? [box.minX, box.maxX] : [box.minY, box.maxY];
      b.opening(id, side, r.int(lo + 700, hi - 700), r.pick(['door', 'window', 'slidingDoor', 'cutout', 'pocketDoor'] as OpeningType[]));
    }
    const room = b.room(id);
    if (r.chance(0.5)) {
      const x = r.int(room.minX + 1500, room.maxX - 1500);
      if (b.d.entities[id]!.kind === 'container' && (b.d.entities[id] as { rot: number }).rot === 0) {
        const w = b.wall((b.d.entities[id] as Entity).levelId, x, box.minY, x, box.maxY);
        if (r.chance(0.7)) b.wallDoor(w, r.int(700, Math.round(box.maxY - box.minY) - 700), r.pick(['N', 'S'] as const));
      }
    }
    for (let k = r.int(0, 7); k > 0; k--) b.furn(id, r.pick(THINGS), r.pick([0, 90, 180, 270] as Rotation[]), r.int(0, Math.round(room.maxX - room.minX)), r.int(0, Math.round(room.maxY - room.minY)), true);
  }
  return b.d;
}

/** the whole plan as in a mirror: x the other way round */
export function mirrored(d: Design): Design {
  const turn = (rot: number) => ((360 - rot) % 360) as Rotation;
  const entities: Record<string, Entity> = {};
  const index = new SpatialIndex();
  index.rebuild(d);
  const shared = new Map(d.levels.flatMap((l) => adjacencies(d, index, l.id).map((x) => [[x.a, x.b].sort().join('|'), x] as const)));
  for (const e of Object.values(d.entities)) {
    const m = { ...e } as Entity;
    if (m.kind === 'wall') Object.assign(m, { x1: -m.x1, x2: -m.x2 });
    else if (m.kind === 'furniture') {
      // not every item faces the same way at 0: turned so that its front is where the mirror shows it
      const f = furnitureFront(m.type, m.rot);
      const rot = ([0, 90, 180, 270] as const).find((r) => { const g = furnitureFront(m.type, r); return Math.abs(g.x + f.x) < 0.01 && Math.abs(g.y - f.y) < 0.01; });
      Object.assign(m, { cx: -m.cx, rot: rot ?? turn(m.rot) });
    } else if (m.kind === 'device' || m.kind === 'outdoor') Object.assign(m, { cx: -m.cx, rot: turn(m.rot) });
    else if (m.kind === 'container') Object.assign(m, { cx: -m.cx });
    else if (m.kind === 'opening' && m.hostId === null) Object.assign(m, { cx: -m.cx, rot: turn(m.rot) });
    else if (m.kind === 'opening' && m.hostId) {
      const host = d.entities[m.hostId];
      if (host?.kind === 'wall') m.side = m.side === 'N' ? 'S' : 'N';
      else if (host?.kind === 'container') {
        // sides keep their names on a box lying along x; one standing along y has N and S to the east and west
        const across = host.rot === 0 || host.rot === 180;
        const swap: Partial<Record<Side, Side>> = across ? { E: 'W', W: 'E' } : { N: 'S', S: 'N' };
        m.side = swap[m.side] ?? m.side;
        const spec = containerDims(host);
        m.offsetMm = (m.side === 'N' || m.side === 'S' ? spec.lengthMm : spec.widthMm) - m.offsetMm;
        // along a container's side it is measured the other way now, so the hinge is at the other end
        if (doorOperation(m.type)) m.door = { ...m.door, hinge: m.door?.hinge === 'end' ? 'start' : 'end' };
      }
    }
    else if (m.kind === 'join' && m.removal) {
      const face = shared.get([m.a, m.b].sort().join('|'));
      // axis: where the two boxes lie from each other. One above the other, their wall runs across and is measured the other way now
      if (face?.axis === 'y') m.removal = { ...m.removal, offsetMm: face.length - m.removal.offsetMm - m.removal.widthMm };
    }
    entities[m.id] = m;
  }
  return { ...d, entities };
}

type Damage = (d: Design, r: Dice) => string | null;
const all = <K extends Entity['kind']>(d: Design, kind: K) => Object.values(d.entities).filter((e): e is Extract<Entity, { kind: K }> => e.kind === kind);
const DAMAGE: readonly Damage[] = [
  (d, r) => { const e = all(d, 'furniture'); if (!e.length) return null; const x = r.pick(e); x.cx += r.int(-1500, 1500); x.cy += r.int(-1500, 1500); return `moved ${x.id}`; },
  (d, r) => { const e = all(d, 'furniture'); if (!e.length) return null; const x = r.pick(e); x.rot = r.pick([0, 90, 180, 270] as Rotation[]); return `turned ${x.id}`; },
  (d, r) => { const e = all(d, 'furniture'); if (!e.length) return null; const x = r.pick(e); delete d.entities[x.id]; return `without ${x.id}`; },
  (d, r) => { const e = all(d, 'furniture'); if (!e.length) return null; const x = r.pick(e); d.entities[`${x.id}-again`] = { ...x, id: `${x.id}-again`, cx: x.cx + r.int(-200, 200) }; return `${x.id} twice`; },
  (d, r) => { const e = all(d, 'opening').flatMap((o) => (o.hostId !== null ? [o] : [])); if (!e.length) return null; const x = r.pick(e); x.offsetMm = Math.max(100, x.offsetMm + r.int(-2500, 2500)); return `slid ${x.id}`; },
  (d, r) => { const e = all(d, 'opening').filter((o) => o.hostId); if (!e.length) return null; const x = r.pick(e); x.widthMm = r.int(400, 3000); return `${x.id} ${x.widthMm} wide`; },
  (d, r) => { const e = all(d, 'opening'); if (!e.length) return null; const x = r.pick(e); delete d.entities[x.id]; return `without ${x.id}`; },
  (d, r) => { const e = all(d, 'wall'); if (!e.length) return null; for (const w of e) w.thicknessMm = r.pick([60, 90, 140, 200]); return 'other walls'; },
  (d, r) => { const e = all(d, 'wall'); if (!e.length) return null; const x = r.pick(e); for (const o of all(d, 'opening')) if (o.hostId === x.id) delete d.entities[o.id]; delete d.entities[x.id]; return `without ${x.id}`; },
  (d) => { for (const e of all(d, 'furniture')) if (e.type === 'toilet') delete d.entities[e.id]; return 'without toilets'; },
  (d, r) => { const e = all(d, 'furniture'); for (const x of e) if (r.chance(0.3)) x.locked = true; return 'some locked'; },
  // utilities in each other's way: an outlet or light where another is, or somewhere it does not belong
  (d, r) => { const e = all(d, 'device'); if (e.length < 2) return null; const [x, y] = [r.pick(e), r.pick(e)]; x.cx = y.cx; x.cy = y.cy; delete x.auto; return `${x.id} on ${y.id}`; },
  (d, r) => { const e = all(d, 'device'); if (!e.length) return null; const x = r.pick(e); x.cx += r.int(-1200, 1200); delete x.auto; return `moved ${x.id}`; },
  (d, r) => { const e = all(d, 'container'); if (e.length < 2) return null; const x = r.pick(e); x.cx += r.int(-600, 600); return `pushed ${x.id}`; },
];

export function randomDesign(seed: number): RandomDesign {
  const r = dice(seed);
  const how: string[] = [];
  const kind = r.next();
  let d: Design;
  if (kind < 0.55) d = wizardHome(r, how);
  else if (kind < 0.7) {
    const s = r.pick(SAMPLE_DESIGNS.filter((x) => !/ten|sixteen|eight|twelve/.test(x.id)));
    how.push(`sample ${s.id}`);
    d = sampleDesign(s.id, NOW)!;
  } else d = heap(r, how);
  d = structuredClone(d);
  if (r.chance(0.25)) {
    d = mirrored(d);
    how.push('mirrored');
  }
  if (r.chance(0.3)) {
    const p = r.pick(['A', 'B'] as const);
    d.insulation = presetDesign(p);
    how.push(`insulation ${p}`);
  }
  if (r.chance(0.1)) {
    // containers of the owner's own size, a little off the standard one
    const less = r.int(0, 60);
    for (const c of all(d, 'container')) {
      c.custom = { ...containerDims(c), heightMm: containerDims(c).heightMm - less };
      c.spec = 'custom';
    }
    how.push(`own size, ${less} lower`);
  }
  // a third are left whole
  for (let n = r.chance(0.33) ? 0 : r.int(1, 5); n > 0; n--) {
    const did = r.pick(DAMAGE)(d, r);
    if (did) how.push(did);
  }
  return { seed, design: d, how };
}
