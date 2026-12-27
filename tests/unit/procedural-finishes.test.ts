/** Procedural tile and board finishes (owner request 2026-12-18): real sizes, seamless, paintable. */
import { describe, expect, it } from 'vitest';
import { FINISHES, PAINT_COLORS } from '@contain3r/model/v4';
import { MATERIAL_SPECS, PROCEDURAL_COLOR, finishInstanceColor } from '@contain3r/render3d';
import { FLOOR_SYSTEM_OF } from '@contain3r/engine';
import { proceduralField } from '../../apps/web/src/view3d/textures';

const KINDS = ['subway', 'squareTile', 'shiplap', 'beadboard', 'boardBatten'] as const;
const IDS = { subway: 'tile-subway', squareTile: 'tile-square', shiplap: 'shiplap', beadboard: 'beadboard', boardBatten: 'board-and-batten' } as const;

describe('procedural finishes', () => {
  it('each new finish is paintable and drawn from a procedural colour + normal map', () => {
    for (const k of KINDS) {
      const id = IDS[k];
      expect(FINISHES[id].paintable).toBe(true);
      expect(MATERIAL_SPECS[id].procedural).toBe(k);
      expect(PROCEDURAL_COLOR.has(k)).toBe(true);
    }
  });
  it('patterns repeat within the texture, so its edges join seamlessly', () => {
    // [rows, columns] of the inner repeat: the texture size is a whole number of them
    const sub: Record<(typeof KINDS)[number], [number, number]> = { subway: [2, 1], squareTile: [2, 2], shiplap: [4, 1], beadboard: [1, 8], boardBatten: [1, 2] };
    for (const k of KINDS) {
      const { n, a } = proceduralField(k);
      const [r, c] = sub[k];
      const pr = n / r;
      const pc = n / c;
      let off = 0;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const v = a[y * n + x]!;
          if (r > 1 && Math.abs(v - a[((y + pr) % n) * n + x]!) > 0.2) off++;
          if (c > 1 && Math.abs(v - a[y * n + ((x + pc) % n)]!) > 0.2) off++;
        }
      expect(off / (n * n), k).toBeLessThan(0.01);
    }
  });
  it('subway tile: ⅛ in grout on a 12 in period with 3 × 6 in tiles (grout share ≈ 6 %)', () => {
    const { n, a } = proceduralField('subway');
    let grout = 0;
    for (let i = 0; i < n * n; i++) if (a[i]! < 0.8) grout++;
    // grout area of 3 × 6 in tiles with ⅛ in joints: 1 − (2.875 × 5.875) / 18 ≈ 6.2 %
    expect(grout / (n * n)).toBeGreaterThan(0.05);
    expect(grout / (n * n)).toBeLessThan(0.08);
    expect(MATERIAL_SPECS['tile-subway'].repeatM).toBeCloseTo(0.3048, 6);
  });
  it('a patterned finish with no colour chosen is drawn in its own default colour, not the part colour', () => {
    expect(finishInstanceColor({ id: 'tile-square' }, 0xb49d85)).toBe(0xd9d6cf);
    expect(finishInstanceColor({ id: 'tile-square', color: '#336699' }, 0xb49d85)).toBe(0x336699);
    // unchanged for the container's painted steel: no colour = the container's own colour
    expect(finishInstanceColor({ id: 'painted-steel' }, 0x123456)).toBe(0x123456);
  });
  it('square tile on a floor takes off as ceramic tile; quick paint colours are valid', () => {
    expect(FLOOR_SYSTEM_OF['tile-square']).toBe('tile-ceramic');
    for (const [c, name] of PAINT_COLORS) {
      expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(name.length).toBeGreaterThan(2);
    }
  });
});
