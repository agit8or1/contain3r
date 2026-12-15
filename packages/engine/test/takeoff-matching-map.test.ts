/** Every built-in assembly line has a product category or a stated reason (material matching). */
import { describe, expect, it } from 'vitest';
import { categoriesFor } from '@contain3r/catalog';
import { ASSEMBLY_LIST } from '../src/takeoff2/assemblies.js';

describe('takeoff items → catalog categories', () => {
  it('covers every built-in assembly item', () => {
    const items = new Set(ASSEMBLY_LIST.flatMap((a) => a.lines.map((l) => l.item)));
    expect(items.size).toBeGreaterThan(80);
    const missing = [...items].filter((i) => {
      const c = categoriesFor(i.replace(/\{\w+\}/, 'x'));
      return 'none' in c && /No product category/.test(c.none);
    });
    expect(missing).toEqual([]);
  });
});
