import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { wizardDesign, type FurnitureEntity } from '../src/v4/index.js';

const SRC = join(import.meta.dirname, '../src/v4');

describe('wizard: homes that once stopped it', () => {
  it('bedrooms above the wing that is the living room keep their containers', () => {
    const d = wizardDesign({ layout: 'e', storeys: 3, containers: 24, bedrooms: 3, bathrooms: 2, study: true, laundry: true });
    const es = Object.values(d.entities);
    expect(es.filter((e) => e.kind === 'container')).toHaveLength(24);
    expect(es.filter((e) => e.kind === 'furniture' && e.type.startsWith('bed')).length).toBeGreaterThanOrEqual(3);
  });

  for (const length of [20, 40] as const)
    for (const storeys of [2, 3] as const)
      it(`${length} ft, ${storeys} storeys side by side: small bathrooms have every fixture at a place`, () => {
        const d = wizardDesign({ layout: 'side', storeys, length, bedrooms: 2, bathrooms: 2, bathroomTypes: ['shower', 'full'], bathroomSizes: ['small', 'small'], laundry: true });
        const items = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
        expect(items.filter((e) => e.type === 'toilet')).toHaveLength(2);
        expect(items.filter((e) => !Number.isFinite(e.cx) || !Number.isFinite(e.cy)).map((e) => e.type)).toEqual([]);
      });

  it('a window slid clear of a bed stays in its bedroom, also beside a wall across two containers', () => {
    const d = wizardDesign({ layout: 'u', storeys: 2, bedrooms: 2, bathrooms: 1, living: 2, laundry: true });
    const bed = Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'bedQueen')!;
    const walls = Object.values(d.entities).flatMap((e) => (e.kind === 'wall' && e.levelId === bed.levelId && e.x1 === e.x2 ? [e.x1] : []));
    const [from, to] = [Math.max(...walls.filter((x) => x < bed.cx)), Math.min(...walls.filter((x) => x > bed.cx))];
    const at = Object.values(d.entities).flatMap((e) => {
      if (e.kind !== 'opening' || e.type !== 'window' || e.hostId === null || e.side !== 'N' || e.levelId !== bed.levelId) return [];
      const c = d.entities[e.hostId];
      return c?.kind === 'container' ? [c.cx - 6096 + e.offsetMm] : [];
    });
    expect(at.some((x) => x - 457 > from && x + 457 < to)).toBe(true);
  });

  it('no file of the model imports itself through others: its tables would be read before they are filled', () => {
    const files = readdirSync(SRC).filter((f) => f.endsWith('.ts') && f !== 'index.ts');
    const direct = new Map(files.map((f) => [f, [...readFileSync(join(SRC, f), 'utf8').matchAll(/^(?:import|export)(?! type)[^;]*?from '\.\/([\w-]+)\.js'/gm)].map((m) => `${m[1]}.ts`)]));
    const loops = files.filter((f) => {
      const seen = new Set<string>();
      const next = [...direct.get(f)!];
      for (let x = next.pop(); x; x = next.pop()) if (!seen.has(x)) { seen.add(x); next.push(...(direct.get(x) ?? [])); }
      return seen.has(f);
    });
    expect(loops).toEqual([]);
  });
});
