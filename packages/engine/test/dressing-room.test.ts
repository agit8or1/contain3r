import { describe, expect, it } from 'vitest';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { wizardDesign, type FurnitureEntity, type WizardOptions } from '@contain3r/model/v4';
import { needsConditioning } from '../src/hvac.js';

describe('a room that only keeps things', () => {
  const d = wizardDesign({ layout: 'side', storeys: 1, bedrooms: 3, bathrooms: 2, laundry: true, steel: 'keep' } as WizardOptions, new Date(0));
  const room = detectRooms(d, detectSpaces(d)).rooms.find((r) => r.areaMm2 > 5e6 && r.areaMm2 < 10e6)!;
  const thing = (type: string) => ({ id: type, kind: 'furniture', levelId: room.levelId, type, cx: 0, cy: 0, rot: 0 }) as unknown as FurnitureEntity;
  const plain = { ...room, tag: { ...room.tag, use: 'other' } } as unknown as typeof room;
  it('needs no unit of its own', () => expect(needsConditioning(plain, [thing('closet'), thing('dresser')])).toBe(false));
  it('needs one as soon as someone sleeps or works there', () => {
    expect(needsConditioning(plain, [thing('closet'), thing('bedTwin')])).toBe(true);
    expect(needsConditioning(plain, [thing('closet'), thing('desk')])).toBe(true);
  });
  it('needs one when it is large or empty', () => {
    expect(needsConditioning({ ...plain, areaMm2: 12e6 }, [thing('closet')])).toBe(true);
    expect(needsConditioning(plain, [])).toBe(true);
  });
});
