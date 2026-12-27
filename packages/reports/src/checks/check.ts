/** One look at a design for the Checks panel: what was found, what was looked at and in order, and what to draw for it. */
import { FURNITURE_DEFS, frontSize, furnitureFront, levelElevationsMm, levelHeightsMm, type Design, type Entity } from '@contain3r/model/v4';
import { entityRect, expand, openingHost, openingPlacement, type Rect } from '@contain3r/geometry';
import type { ConstructionOverlay, OverlayPart } from '@contain3r/render3d';
import { planCost } from '../costs.js';
import { codeCheck, editionFor } from './code.js';
import { designFacts } from './facts.js';
import { findings, type Finding, type FindingOptions } from './findings.js';
import { planCheck } from './plan.js';
import type { CheckItem } from './types.js';

export interface DesignCheck {
  doc: Design;
  findings: Finding[];
  /** areas looked at where nothing was found */
  passed: CheckItem[];
  /** code rules by what they gave; draft rules give no result */
  rules: { unverified: number; meets: number; none: number };
}
export function designCheck(d: Design, o: FindingOptions = {}): DesignCheck {
  const facts = designFacts(d);
  const rows = codeCheck(d, editionFor(o.permitDate ?? '9999-12-31'), o.reviews, facts);
  const n = (r: string) => rows.filter((x) => x.result === r).length;
  return { doc: d, findings: findings(d, { ...o, facts }), passed: planCheck(d, facts).filter((i) => i.status === 'clear'), rules: { unverified: n('compare'), meets: n('meets'), none: n('none') } };
}

export interface CostDifference {
  cents: number;
  lowCents: number;
  highCents: number;
  /** what one of the two has and the figures do not cover */
  without: string[];
}
/** What a corrected design adds to the estimate of the build plans: the same quantities at the same rates. */
export function costDifference(base: Design, next: Design): CostDifference {
  const [a, b] = [planCost(base), planCost(next)];
  const had = new Set(a.excluded.map((x) => `${x.label}|${x.what}`));
  return { cents: b.totalCents - a.totalCents, lowCents: b.lowCents - a.lowCents, highCents: b.highCents - a.highCents, without: b.excluded.filter((x) => !had.has(`${x.label}|${x.what}`)).map((x) => x.label) };
}

/* ------------------------------------------------------------------ what to draw */

const RED = '#dc2626';
const GREEN = '#16a34a';
const AMBER = '#d97706';

function part(d: Design, e: Entity, id: string, color: string): OverlayPart | null {
  const i = d.levels.findIndex((l) => l.id === e.levelId);
  const z = levelElevationsMm(d)[i] ?? 0;
  const H = levelHeightsMm(d)[i] ?? 2896;
  if (e.kind === 'opening' && e.hostId !== null) {
    const p = openingPlacement(e, openingHost(d, e));
    return p && { id, levelId: e.levelId, color, boxes: [{ cx: p.center.x, cy: p.center.y, hx: Math.abs(p.dir.x) > 0.5 ? e.widthMm / 2 : 110, hy: Math.abs(p.dir.x) > 0.5 ? 110 : e.widthMm / 2, rot: 0, z0: z + e.sillMm, z1: z + e.sillMm + e.heightMm }] };
  }
  const r = entityRect(d, e);
  if (!r) return null;
  const [z0, z1] = e.kind === 'device' ? [z + Math.max(0, e.heightMm - 80), z + e.heightMm + 80] : e.kind === 'furniture' ? [z, z + FURNITURE_DEFS[e.type].heightMm] : [z, z + H];
  const q = e.kind === 'device' ? expand({ minX: e.cx, maxX: e.cx, minY: e.cy, maxY: e.cy }, 90) : r;
  return { id, levelId: e.levelId, color, boxes: [box(q, z0, z1)] };
}
const box = (r: Rect, z0: number, z1: number) => ({ cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, hx: (r.maxX - r.minX) / 2, hy: (r.maxY - r.minY) / 2, rot: 0, z0, z1 });

/** What a finding is about in red, and the floor it needs in amber. */
export function findingOverlay(d: Design, x: Finding): ConstructionOverlay {
  const parts = x.ids.flatMap((id) => {
    const e = d.entities[id];
    return (e && part(d, e, `now-${id}`, RED)) ?? [];
  });
  const e = d.entities[x.ids[0] ?? ''];
  if (x.category === 'fixtures' && x.measured && e?.kind === 'furniture') {
    const f = furnitureFront(e.type, e.rot);
    const { acrossMm: w, deepMm: dp } = frontSize(e.type);
    const need = x.measured.requiredMm;
    const z = levelElevationsMm(d)[d.levels.findIndex((l) => l.id === e.levelId)] ?? 0;
    const front = x.rule === 'fixture.toilet-front';
    const [along, half, across] = front ? [dp / 2 + need / 2, need / 2, w / 2] : [0, dp / 2, need];
    parts.push({ id: `needs-${e.id}`, levelId: e.levelId, color: AMBER, boxes: [{ cx: e.cx + f.x * along, cy: e.cy + f.y * along, hx: f.x ? half : across, hy: f.x ? across : half, rot: 0, z0: z, z1: z + 20 }] });
  }
  return { parts, selected: [], opacity: 0.45 };
}

/** Where parts were in red, where they are in the corrected design in green. */
export function changeOverlay(base: Design, next: Design): ConstructionOverlay {
  const parts: OverlayPart[] = [];
  for (const id of new Set([...Object.keys(base.entities), ...Object.keys(next.entities)])) {
    const [a, b] = [base.entities[id], next.entities[id]];
    if (a === b || JSON.stringify(a) === JSON.stringify(b)) continue;
    const was = a && part(base, a, `was-${id}`, RED);
    const now = b && part(next, b, `new-${id}`, GREEN);
    if (was) parts.push(was);
    if (now) parts.push(now);
  }
  return { parts, selected: [], opacity: 0.45 };
}
