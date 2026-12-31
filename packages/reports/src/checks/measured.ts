/**
 * What the measuring finds, as findings with a name and a place of their own (brief of 2026-12-31, section 1):
 * the faults of the geometry itself, rooms that are too low or too narrow, and what is tight on the ways
 * people walk. Until then the health of a design only counted them, and the plans did not list them.
 */
import { FURNITURE_DEFS, OPENING_DEFS, formatLength, type Design } from '@contain3r/model/v4';
import { containsPt, type Pt } from '@contain3r/geometry';
import { type GeometryIssue, type Snapshot } from '@contain3r/engine';
import { walkingRoutes } from '@contain3r/render3d';
import type { Facts } from './facts.js';
import type { FindingSeverity, Measurement } from './findings.js';
import { NARROW_WAY_MM, narrowPlaces, swingClashes } from './ways.js';

export interface MeasuredRemark {
  rule: string;
  severity: FindingSeverity;
  area: string;
  text: string;
  ids: string[];
  rooms: string[];
  levelId?: string;
  at?: Pt;
  measured?: Measurement;
  key: string;
}

/** the check that already names the same fault of the same part */
const SAID: Partial<Record<GeometryIssue['code'], string>> = {
  overlap: 'layout.overlap',
  'broken-join': 'layout.join-broken',
  'corner-post': 'openings.wall-end',
  'opening-head': 'openings.too-high',
};
/** Faults of the measured geometry that no other check has named: nothing is listed twice, nothing is left out. */
export function geometryRemarks(s: Snapshot, said: Iterable<{ rule: string; ids: readonly string[] }>): MeasuredRemark[] {
  const list = [...said];
  return s.issues
    .filter((x) => !list.some((y) => y.rule === SAID[x.code] && y.ids.some((id) => x.ids.includes(id))))
    .map((x) => ({
      rule: `measured.${x.code}`,
      severity: x.severity === 'error' ? 'critical' : 'warning',
      area: 'Measured sizes',
      text: x.text,
      ids: x.ids,
      rooms: x.roomKey ? [x.roomKey] : [],
      ...(x.levelId ? { levelId: x.levelId } : {}),
      ...(x.at ? { at: x.at } : {}),
      ...(x.measured ? { measured: { ...x.measured, shortMm: Math.max(0, x.measured.requiredMm - x.measured.mm), method: 'Between the finished surfaces' } } : {}),
      key: [x.levelId ?? '', x.roomKey ?? [...x.ids].sort().join(','), x.about ?? ''].join('|'),
    }));
}

/** What is tight on the ways from beds to a toilet, the kitchen, the laundry and out. Advice of this program. */
export function wayRemarks(d: Design, f: Facts): MeasuredRemark[] {
  const quiet = new Set(d.quietAdvice ?? []);
  const out: MeasuredRemark[] = [];
  const len = (mm: number) => formatLength(mm, d.units);
  const roomAt = (levelId: string, p: Pt) => f.rooms.find((r) => r.room.levelId === levelId && r.room.rects.some((q) => containsPt(q, p)));
  const word = (id: string): string => {
    const e = d.entities[id];
    if (e?.kind === 'furniture') return `the ${FURNITURE_DEFS[e.type].label.toLowerCase()}`;
    return e?.kind === 'opening' ? `the ${OPENING_DEFS[e.type].label.toLowerCase()}` : 'something';
  };
  const beside = (id: string) => f.openings.find((o) => o.o.id === id);
  if (!quiet.has('livable.narrow-way')) {
    const seen = new Map<string, number>();
    for (const n of narrowPlaces(f, walkingRoutes(d))) {
      const o = n.ids.length === 1 ? beside(n.ids[0]!) : undefined;
      const room = o ? undefined : roomAt(n.levelId, n.at);
      const rooms = o ? [o.a, o.b].flatMap((r) => (r ? [r.key] : [])) : room ? [room.room.key] : [];
      const names = rooms.map((k) => f.rooms.find((r) => r.room.key === k)?.name).filter(Boolean);
      const what = o
        ? `The ${OPENING_DEFS[o.o.type].label.toLowerCase()}${names.length ? ` of ${names.join(' and ')}` : ''} is ${len(n.widthMm)} wide`
        : `${room ? `${room.name}: ` : ''}${len(n.widthMm)} to walk through ${n.ids.length > 1 ? `between ${n.ids.map(word).join(' and ')}` : n.ids.length ? `between ${word(n.ids[0]!)} and the wall` : 'between the walls'}`;
      // the same two things with two narrow places between them are two findings
      const base = [n.levelId, ...rooms, ...[...n.ids].sort()].join('|');
      const nth = (seen.get(base) ?? 0) + 1;
      seen.set(base, nth);
      out.push({ rule: 'livable.narrow-way', severity: 'info', area: 'Living in it', text: `${what}. ${len(NARROW_WAY_MM)} or more lets people pass with something in their hands.`, ids: n.ids, rooms, levelId: n.levelId, at: n.at, measured: { what: 'Free width on the way', mm: n.widthMm, requiredMm: NARROW_WAY_MM, shortMm: NARROW_WAY_MM - n.widthMm, method: 'Straight across, between finished walls and things; a doorway by the width of its opening' }, key: `${base}|${nth}` });
    }
  }
  if (!quiet.has('livable.door-swing'))
    for (const s of swingClashes(f)) {
      const o = beside(s.ids[0])!;
      const rooms = [o.a, o.b].flatMap((r) => (r ? [r.key] : []));
      const names = rooms.map((k) => f.rooms.find((r) => r.room.key === k)?.name).filter(Boolean);
      out.push({ rule: 'livable.door-swing', severity: 'info', area: 'Living in it', text: `The ${OPENING_DEFS[o.o.type].label.toLowerCase()}${names.length ? ` of ${names.join(' and ')}` : ''} swings into ${word(s.ids[1])}.`, ids: [...s.ids], rooms, levelId: s.levelId, ...(s.at[0] ? { at: s.at[0] } : {}), key: [...s.ids].sort().join('|') });
    }
  return out;
}
