import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { sampleDesign } from '@contain3r/model/v4';
import { SCENERY, SURROUNDINGS, Surroundings, builtGround, normaliseRenderSettings, plantSpots, tuftSpots } from '../src/index.js';

const site = { minX: -15, maxX: 15, minY: -10, maxY: 10 };
const d = sampleDesign('demonstration-home', new Date(0))!;

describe('surroundings (scenery only)', () => {
  it('plants stand outside the site and in the same places every time', () => {
    for (const id of SURROUNDINGS) {
      const a = plantSpots(id, site);
      expect(plantSpots(id, site)).toEqual(a);
      for (const s of Object.values(a).flat()) expect(s.x > site.minX && s.x < site.maxX && s.z > site.minY && s.z < site.maxY, id).toBe(false);
      expect(Object.values(a).flat().length > 0, id).toBe(Object.keys(SCENERY[id].plants).length > 0);
    }
  });
  it('no grass grows through floors, decks or paving', () => {
    const built = builtGround(d);
    expect(built.length).toBeGreaterThan(2);
    const t = tuftSpots(built, site, 1);
    expect(t.length).toBeGreaterThan(500);
    for (const s of t) for (const r of built) expect(s.x > r.minX && s.x < r.maxX && s.z > r.minY && s.z < r.maxY).toBe(false);
  });
  it('building it never touches the design; the same input is not built twice; null clears it', () => {
    const before = JSON.stringify(d);
    const s = new Surroundings();
    const haze = new THREE.Color(0xaabbcc);
    s.set('wooded', d, site, 1, haze);
    const n = s.group.children.length;
    expect(n).toBeGreaterThan(3);
    const first = s.group.children[0];
    s.set('wooded', d, site, 1, haze);
    expect(s.group.children[0]).toBe(first);
    s.set('mountain', d, site, 0.5, haze);
    expect(s.group.children[0]).not.toBe(first);
    s.set(null, d, site, 1, haze);
    expect(s.group.children.length).toBe(0);
    expect(JSON.stringify(d)).toBe(before);
  });
  it('an unknown setting falls back to the default', () => {
    expect(normaliseRenderSettings({ sun: 'manual', surroundings: 'moon' }).surroundings).toBe('residential');
    expect(normaliseRenderSettings({ sun: 'manual', surroundings: 'desert' }).surroundings).toBe('desert');
  });
});
