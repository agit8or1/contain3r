/**
 * The checks of every design wizard combination, in parts: wizard-part*.test.ts each run one, so
 * the test runner works on them side by side.
 */
import { describe, expect, it } from 'vitest';
import {
  BATHROOM_TYPES,
  WIZARD_LAYOUTS,
  validateDesign,
  wizardCombinations,
  wizardDesign,
  wizardPlan,
  wizardRoomTypes,
} from '@contain3r/model/v4';
import { bedsWithoutWindow, facingWalls, furnitureClashes, inTheWay, modelSizes, unreachable } from './design-checks.js';

export const WIZARD_PARTS = 6;
const NOW = new Date('2026-12-21T00:00:00Z');
const label = (o: ReturnType<typeof wizardCombinations>[number]) =>
  `${o.type === 'home' ? '' : `${o.type}, `}${o.balcony === 'none' ? '' : `balcony ${o.balcony} ${o.balconyWidth}×${o.balconyDepth}, `}${o.roofTerrace ? 'roof terrace, ' : ''}${o.layout === 'side' ? '' : `${WIZARD_LAYOUTS[o.layout].label}, `}${o.storeys} storey ${o.length}${o.highCube ? 'hc' : 'std'}: ${o.bedrooms} bed, ${o.bathrooms} bath${o.study ? ', study' : ''}${o.laundry ? ', laundry' : ''}${o.bedroomTypes.length ? ', every kind of room' : ''}${o.living > 1 ? `, living room ${o.living} wide` : ''}${o.theater ? `, theater ${o.theater} wide` : ''}${o.openRoom ? `, open room ${o.openRoom} wide` : ''}${o.kitchen === 'large' ? ', large kitchen' : ''}${o.bathroomSizes.length ? `, baths ${o.bathroomTypes.join('+')} ${o.bathroomSizes.join('+')}` : ''}, front ${o.porchKind} ${o.porchWidth}×${o.porchDepth}, side ${o.sideDeck}${o.containers === null ? '' : `, ${o.containers} containers`}`;

export function wizardPart(part: number) {
  describe(`design wizard, part ${part + 1}`, () => {
    const sizes = modelSizes();

    describe.each(
      wizardCombinations()
        .filter((_, i) => i % WIZARD_PARTS === part)
        .map((o) => [label(o), o] as const),
    )('%s', (_l, o) => {
      const d = wizardDesign(o, NOW);
      const es = Object.values(d.entities);

      it('validates without repairs and has the rooms asked for', () => {
        const r = validateDesign(JSON.parse(JSON.stringify(d)));
        expect(r.issues).toEqual([]);
        expect(r.ok).toBe(true);
        const furn = es.flatMap((e) => (e.kind === 'furniture' ? [e.type] : []));
        const beds = furn.filter((t) => t === 'bedKing' || t === 'bedQueen' || t === 'bedTwin' || t === 'bedFull').length;
        const kinds = wizardRoomTypes(o);
        const n = (t: string) => furn.filter((x) => x === t).length;
        // a second home doubles the rooms; a guest house adds a queen bed and a shower room, an office a half bath
        const homes = o.type === 'duplex' ? 2 : 1;
        const tiny = o.type === 'tiny';
        const guest = o.type === 'guest' ? 1 : 0;
        // one room in a 20′ container: a single bed, a full one or a twin, whatever was wished for (and with a fridge)
        const one = tiny && o.length === 20;
        const small = one ? kinds.bedrooms[0]! : null;
        expect(beds).toBe(one ? 1 : homes * (o.bedrooms + kinds.bedrooms.filter((t) => t === 'twoTwins').length) + guest);
        expect(n('bedKing')).toBe(one ? 0 : homes * kinds.bedrooms.filter((t) => t === 'king').length);
        expect(n('bedFull')).toBe(small ? Number(small !== 'twin' && small !== 'twoTwins') : guest && o.length === 20 ? 1 : 0);
        if (one) expect(n('fridge')).toBe(1);
        expect(n('toilet')).toBe(homes * o.bathrooms + guest + (o.type === 'office' ? 1 : 0));
        // the plan with its water in the middle has a walk-in shower in the main bathroom, and a tub that was asked for in the next one
        const drawn = (x: typeof d) => Object.values(x.entities).map((e) => (e.kind === 'furniture' ? `${e.type}${e.cx},${e.cy}` : '')).join();
        const middle = o.layout === 'side' && o.bathrooms > 1 && drawn(wizardDesign({ ...o, steel: 'keep' }, new Date(0))) !== drawn(d);
        if (!tiny) {
          // the main fixtures of every bathroom, by its kind and size
          const FIX: Record<string, string[]> = { full: ['bathtub'], shower: ['shower'], spa: ['bathtub', 'shower'], half: [], walkIn: ['showerLarge'], wet: ['tubFreestanding', 'showerWalkIn'], family: ['bathtub', 'shower'], sauna: ['sauna', 'showerWalkIn or showerMedium'], openFloor: ['showerLarge'] };
          const LARGE: Record<string, string[]> = { ...FIX, full: ['tubFreestanding'], shower: ['showerLarge'], spa: ['tubFreestanding', 'showerLarge'], wet: ['tubFreestanding', 'showerLarge'], family: ['bathtub', 'showerLarge'], sauna: ['sauna', 'showerLarge'] };
          const want = kinds.bathrooms.flatMap((t, i) => (kinds.sizes[i] === 'large' ? LARGE : t === 'walkIn' && kinds.sizes[i] === 'small' && o.layout === 'side' ? { walkIn: ['showerWalkIn'] } : FIX)[t]!);
          // a sauna bathroom has the 5 ft shower where it is deeper than one container, else the 4 ft one
          const saunas = want.filter((x) => x === 'sauna').length * homes;
          if (middle) {
            const showers = (xs: readonly string[]) => xs.filter((x) => x.startsWith('shower')).length;
            expect(showers(furn), 'showers').toBe(showers(want));
            expect(n('bathtub'), 'tubs').toBe(want.filter((x) => x === 'bathtub').length);
            expect(n('showerWalkIn') + n('showerLarge'), 'walk-in shower').toBeGreaterThanOrEqual(1);
          } else expect(n('showerMedium') + n('showerWalkIn'), 'showers of 4 and 5 ft').toBe(homes * want.filter((x) => x.startsWith('showerWalkIn')).length);
          expect(n('showerMedium')).toBeLessThanOrEqual(saunas);
          if (!middle) for (const t of ['bathtub', 'shower', 'showerLarge', 'tubFreestanding', 'sauna']) expect(n(t), t).toBe(homes * want.filter((x) => x === t).length + (t === 'shower' ? guest : 0));
        }
        // a large kitchen has its island; others have one where the table leaves room for it
        if (o.kitchen === 'large') expect(n('island')).toBe(homes);
        else expect(n('island')).toBeLessThanOrEqual(homes);
        expect(Object.keys(BATHROOM_TYPES)).toEqual(expect.arrayContaining(kinds.bathrooms));
        const desks = homes * ((o.study && !tiny ? 1 : 0) + kinds.bedrooms.filter((t) => t === 'queenDesk').length);
        // the wider rooms for one in the plan with its water in the middle have a desk nobody has to ask for
        const spare = middle ? kinds.bedrooms.filter((t) => t === 'twin').length : 0;
        if (o.type === 'home' || o.type === 'duplex' || guest) {
          expect(n('desk')).toBeGreaterThanOrEqual(desks);
          expect(n('desk')).toBeLessThanOrEqual(desks + spare);
        }
        expect(furn.includes('washer')).toBe(o.laundry && !tiny);
        for (const t of tiny ? (['stove', 'sink'] as const) : (['fridge', 'stove', 'sink', 'tvStand'] as const))
          expect(furn).toContain(t);
        if (!tiny) {
          expect(furn.some((t) => t === 'diningTable4' || t === 'diningTable6')).toBe(true);
          expect(furn.some((t) => t === 'loveseat' || t === 'sofa')).toBe(true);
        }
        expect(es.filter((e) => e.kind === 'container').length).toBe(o.containers ?? wizardPlan(o).containers);
        expect(es.filter((e) => e.kind === 'outdoor' && ['deck', 'patio', 'porch'].includes(e.type) && !e.id.startsWith('balcony-')).length).toBe(2 * homes + (o.roofTerrace ? 1 : 0) + (o.sideDeck === 'none' ? 0 : o.sideDeck === 'both' ? 2 : 1));
        expect(d.levels.length).toBe(o.storeys);
        expect(es.filter((e) => e.kind === 'outdoor' && e.type === 'stairsInterior').length).toBe(homes * (o.storeys - 1));
        const spec = `${o.length}${o.highCube ? 'hc' : 'std'}`;
        expect(es.every((e) => e.kind !== 'container' || e.spec === spec)).toBe(true);
        // every floor has containers, and the upper floors hold the bedrooms first
        for (const l of d.levels) expect(es.some((e) => e.kind === 'container' && e.levelId === l.id)).toBe(true);
        // and no floor above is only a hall (side by side, a small number chosen may leave one container there)
        if (o.layout !== 'side' || o.containers === null)
          for (const l of d.levels.slice(1)) expect(es.filter((e) => e.kind === 'container' && e.levelId === l.id).length).toBeGreaterThan(1);
        if (o.storeys > 1)
          expect(
            es.some((e) => e.kind === 'furniture' && e.type.startsWith('bed') && e.levelId !== d.levels[0]!.id),
          ).toBe(true);
      });

      it('furniture stays clear of walls, stairs, open door leaves and other furniture', () => {
        expect(furnitureClashes(d).join('; ')).toBe('');
      });

      it('nothing stands in front of a window or in a doorway, and every bedroom has a window', () => {
        expect(inTheWay(d).join('; ')).toBe('');
        expect(bedsWithoutWindow(d).join('; ')).toBe('');
      });

      it('every container and every furniture item is reachable on foot from the front door', () => {
        expect(unreachable(d).join('; ')).toBe('');
      });

      it('no item stands against a wall facing into it', () => {
        expect(facingWalls(d, sizes).join('; ')).toBe('');
      });
    });
  });
}
