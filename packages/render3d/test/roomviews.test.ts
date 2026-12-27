import { describe, expect, it } from 'vitest';
import { wizardDesign } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { roomViews } from '../src/index.js';

describe('automatic room views', () => {
  const d = wizardDesign({ layout: 'e', containers: 8, bedrooms: 3, bathrooms: 1, study: true, laundry: true });
  const views = roomViews(d);
  it('one per room of 2 m² or more, largest first', () => {
    const rooms = detectRooms(d, detectSpaces(d)).rooms.filter((r) => r.areaMm2 >= 2e6);
    expect(views.map((v) => v.room.key).sort()).toEqual(rooms.map((r) => r.key).sort());
    expect(views.length).toBeGreaterThan(5);
    for (let i = 1; i < views.length; i++) expect(views[i]!.areaMm2).toBeLessThanOrEqual(views[i - 1]!.areaMm2);
  });
  it('each stands on its own floor and looks somewhere else', () => {
    for (const v of views) {
      expect(v.room.rects.some((r) => v.from.x >= r.minX && v.from.x <= r.maxX && v.from.y >= r.minY && v.from.y <= r.maxY), v.id).toBe(true);
      expect(Math.hypot(v.to.x - v.from.x, v.to.y - v.from.y), v.id).toBeGreaterThan(299);
    }
  });
  it('looks into the room, not at a wall: 1.2 m or more of clear floor ahead', () => {
    for (const v of views)
      for (let s = 0; s <= 1200; s += 100) {
        const [x, y] = [v.from.x + ((v.to.x - v.from.x) * s) / 2000, v.from.y + ((v.to.y - v.from.y) * s) / 2000];
        expect(v.room.rects.some((r) => x >= r.minX - 1 && x <= r.maxX + 1 && y >= r.minY - 1 && y <= r.maxY + 1), `${v.id} at ${s}`).toBe(true);
      }
  });
  it('leaves the design alone', () => {
    const before = JSON.stringify(d);
    roomViews(d);
    expect(JSON.stringify(d)).toBe(before);
  });
});
