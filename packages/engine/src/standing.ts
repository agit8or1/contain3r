/**
 * The floor people and doors need at furniture and fixtures: one definition for the checks, the corrections
 * and the live check while something is placed.
 */
import { FURNITURE_DEFS, doorOperation, frontSize, furnitureFront, resolveDoor, type Design, type FurnitureEntity, type HostedOpening } from '@contain3r/model/v4';
import { openingHost, openingPlacement, type Rect } from '@contain3r/geometry';

/** a person standing at a fixture, mm: a planning value of this program */
export const STAND_MM = 533;
/**
 * What people stand at, by where: at the middle of its front (a basin, an oven), anywhere along the front
 * (a tub, a closet), or along either side and at the foot (a bed). How far a product's own door opens is
 * not known here: it is in its data sheet.
 */
export const STAND_AT: Readonly<Partial<Record<FurnitureEntity['type'], 'middle' | 'along' | 'round'>>> = {
  fridge: 'middle', stove: 'middle', dishwasher: 'middle', sink: 'middle', washer: 'middle', dryer: 'middle', pantry: 'middle', gunSafe: 'middle', storageShelves: 'along', closet: 'along',
  bedKing: 'round', bedQueen: 'round', bedTwin: 'round', bedFull: 'round', bedBunk: 'round',
  vanity: 'middle', vanitySmall: 'middle', vanityDouble: 'middle', vanityWall: 'middle', sinkLaundry: 'middle', sinkUtility: 'middle', sinkBar: 'middle', bathtubShower: 'along', shower: 'middle', showerMedium: 'middle', showerWalkIn: 'middle', showerLarge: 'middle', showerExtraLarge: 'middle', bathtub: 'along' };
/** The floor in front of a fixture where someone stands to use it, for each place along its front that will do. */
export function standingPlaces(e: Pick<FurnitureEntity, 'type' | 'cx' | 'cy' | 'rot'>, deepMm = STAND_MM): Rect[] {
  const at = STAND_AT[e.type];
  if (!at) return [];
  const { acrossMm: w, deepMm: dp } = frontSize(e.type);
  const f = furnitureFront(e.type, e.rot);
  const half = STAND_MM / 2;
  if (at === 'round') {
    // beside it on either side, from the head to the foot, then at the foot
    const s = { x: Math.abs(f.y), y: Math.abs(f.x) };
    const spot = (along: number, side: number, deepAlong: number, deepSide: number): Rect => {
      const c = { x: e.cx + f.x * along + s.x * side, y: e.cy + f.y * along + s.y * side };
      const [hx, hy] = f.x ? [deepAlong / 2, deepSide / 2] : [deepSide / 2, deepAlong / 2];
      return { minX: c.x - hx, maxX: c.x + hx, minY: c.y - hy, maxY: c.y + hy };
    };
    const run = Math.max(0, dp / 2 - half);
    return [...[1, -1].flatMap((k) => [0, run / 2, run, -run / 2, -run].map((a) => spot(a, (k * (w + deepMm)) / 2, STAND_MM, deepMm))), spot((dp + deepMm) / 2, 0, deepMm, STAND_MM)];
  }
  const across = { x: Math.abs(f.y), y: Math.abs(f.x) };
  const free = Math.max(0, w / 2 - half);
  const steps = at === 'middle' || !free ? [0] : [0, -free, free, -free / 2, free / 2];
  return steps.map((s) => {
    const c = { x: e.cx + (f.x * (dp + deepMm)) / 2 + across.x * s, y: e.cy + (f.y * (dp + deepMm)) / 2 + across.y * s };
    const [hx, hy] = f.x ? [deepMm / 2, half] : [half, deepMm / 2];
    return { minX: c.x - hx, maxX: c.x + hx, minY: c.y - hy, maxY: c.y + hy };
  });
}
/** pulled away with one hand: never in the way of standing somewhere */
export const LIGHT: ReadonlySet<string> = new Set(['officeChair', 'diningChair', 'barStool']);

/** Beside and in front of a toilet, as deep as asked. */
export function zonesOf(e: Pick<FurnitureEntity, 'type' | 'cx' | 'cy' | 'rot'>, sideMm: number, frontMm: number): Rect[] {
  if (e.type !== 'toilet') return [];
  const { widthMm: w, depthMm: dp } = FURNITURE_DEFS[e.type];
  const f = furnitureFront(e.type, e.rot);
  const across = { x: Math.abs(f.y), y: Math.abs(f.x) };
  const box = (along0: number, along1: number, half: number): Rect => {
    const ps = [along0, along1].flatMap((a) => [-half, half].map((s) => ({ x: e.cx + f.x * a + across.x * s, y: e.cy + f.y * a + across.y * s })));
    return { minX: Math.min(...ps.map((p) => p.x)), maxX: Math.max(...ps.map((p) => p.x)), minY: Math.min(...ps.map((p) => p.y)), maxY: Math.max(...ps.map((p) => p.y)) };
  };
  return [box(-dp / 2, dp / 2, sideMm), box(dp / 2, dp / 2 + frontMm, w / 2)];
}

/** the floor a hinged door swings over, on the side it opens to; null when it slides */
export function swingRect(d: Design, o: HostedOpening): Rect | null {
  const op = resolveDoor(o)?.operation ?? doorOperation(o.type);
  if (op !== 'swing' && op !== 'double-swing') return null;
  const host = openingHost(d, o);
  const p = openingPlacement(o, host);
  if (!p) return null;
  // containers: doors open inwards; walls: towards the side they are on. The full check decides; this only saves tries
  const s = host?.kind === 'container' ? -1 : 1;
  const leaf = op === 'swing' ? o.widthMm : o.widthMm / 2;
  const far = { x: p.normal.x * s * leaf, y: p.normal.y * s * leaf };
  const xs = [p.a.x, p.b.x, p.a.x + far.x, p.b.x + far.x];
  const ys = [p.a.y, p.b.y, p.a.y + far.y, p.b.y + far.y];
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
