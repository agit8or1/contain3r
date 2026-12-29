/**
 * Faces of two parts in one plane that would flicker (z-fighting): they look the same way, overlap, have
 * different colours, and nothing covers them. Furniture is left out: its box is not its shape.
 */
import { levelElevationsMm, levelHeightsMm, type Design } from '@contain3r/model/v4';
import { containerVisualParts, entityParts, partsContext, type Part } from '../src/index.js';

interface Solid { lo: [number, number, number]; hi: [number, number, number]; color: number; what: string; /** only hides what is behind it: a corrugated sheet has no flat face */ cover?: true }
const TOL = 0.4;
const AREA = 10_000;

/** the shapes as drawn, near (full) or in large homes (simple); corrugated sheets are left out, they are no boxes */
export function solids(d: Design, detail: 'full' | 'simple' = 'full'): Solid[] {
  const ctx = partsContext(d, { detail });
  const z = levelElevationsMm(d);
  const h = levelHeightsMm(d);
  return Object.values(d.entities).flatMap((e) => {
    if (e.kind === 'furniture' || e.kind === 'device') return [];
    const l = d.levels.findIndex((q) => q.id === e.levelId);
    const parts = entityParts(d, e, h[l] ?? 2896, ctx);
    return (e.kind === 'container' ? containerVisualParts(e, parts as Part[], detail) : parts).flatMap((p): Solid[] => {
      if (p.bucket === 'gable') return [];
      const cover = 'shape' in p && /^(corrugated|bar)/.test(String(p.shape));
      const q = p as Part;
      const turns = q.rotY / (Math.PI / 2);
      if (Math.abs(turns - Math.round(turns)) > 1e-3) return [];
      const [sx, sz] = Math.round(turns) % 2 ? [q.sz, q.sx] : [q.sx, q.sz];
      const y = (z[l] ?? 0) + q.y0;
      return [{ lo: [q.cx - sx / 2, y, q.cz - sz / 2], hi: [q.cx + sx / 2, y + q.sy, q.cz + sz / 2], color: q.color, what: `${e.id} (${q.bucket})`, ...(cover ? { cover } : {}) }];
    });
  });
}
/** `strip`: narrower than this is not looked at, mm (seen only from far off) */
export function flickering(all: readonly Solid[], strip = 0): string[] {
  const out = new Set<string>();
  for (const axis of [0, 1, 2] as const) {
    const [u, v] = [0, 1, 2].filter((a) => a !== axis) as [0 | 1 | 2, 0 | 1 | 2];
    for (const side of ['lo', 'hi'] as const) {
      const sorted = all.filter((q) => !q.cover).sort((a, b) => a[side][axis] - b[side][axis]);
      for (let i = 0; i < sorted.length; i++)
        for (let j = i + 1; j < sorted.length && sorted[j]![side][axis] - sorted[i]![side][axis] <= TOL; j++) {
          const [a, b] = [sorted[i]!, sorted[j]!];
          if (a.color === b.color) continue;
          const [u0, u1] = [Math.max(a.lo[u], b.lo[u]), Math.min(a.hi[u], b.hi[u])];
          const [v0, v1] = [Math.max(a.lo[v], b.lo[v]), Math.min(a.hi[v], b.hi[v])];
          if (u1 - u0 <= strip || v1 - v0 <= strip || (u1 - u0) * (v1 - v0) < AREA) continue;
          // seen from outside at any of nine places
          const at = a[side][axis] + (side === 'lo' ? -2 : 2);
          const open = [0.1, 0.5, 0.9].some((s) => [0.1, 0.5, 0.9].some((t) => {
            const p: [number, number, number] = [0, 0, 0];
            p[axis] = at; p[u] = u0 + (u1 - u0) * s; p[v] = v0 + (v1 - v0) * t;
            return !all.some((q) => [0, 1, 2].every((k) => p[k]! > q.lo[k]! && p[k]! < q.hi[k]!));
          }));
          if (open) out.add(`${[a.what, b.what].sort().join(' and ')}, ${'xyz'[axis]} ${side} at ${Math.round(a[side][axis])}, ${Math.round(u1 - u0)} by ${Math.round(v1 - v0)}`);
        }
    }
  }
  return [...out];
}
