/**
 * Convert a legacy design (v2 Oasis / v3 Contain3r, feet, already validated by importDesign)
 * into a v4 document (millimetres).
 *
 * Positions are preserved by CENTRE. Container sizes change from the legacy nominal lengths
 * (20.0 ft, 40.0 ft) to ISO 668 external lengths (19'-10½", 40'-0"), so 20' boxes that were placed
 * end to end at nominal spacing will show a 1½" gap per box. Openings keep their position
 * proportionally along their wall and are clamped onto it.
 */
import { CONTAINERS, FURN, OUTDOOR } from '../legacy/catalog.js';
import { sideLength as legacySideLength } from '../legacy/geometry.js';
import type { Design as LegacyDesign } from '../legacy/types.js';
import { OPENING_DEFS, WALL_DEFS } from './catalog.js';
import { clampOffset, sideLengthMm } from './dims.js';
import { newId } from './ids.js';
import { SCHEMA_ID, SCHEMA_VERSION, type ContainerEntity, type Design, type Entity } from './types.js';
import { ftToMm } from './units.js';

const mm = (ft: number) => Math.round(ftToMm(ft) * 1000) / 1000;

export function legacyToV4(legacy: LegacyDesign, opts: { name?: string; sourceVersion?: number; now?: Date } = {}): Design {
  const now = (opts.now ?? new Date()).toISOString();
  const levels = legacy.floors.map((f) => ({ id: newId(), name: f.name }));
  const entities: Record<string, Entity> = {};
  let nominal20 = 0;

  legacy.floors.forEach((f, fi) => {
    const levelId = levels[fi]!.id;
    for (const it of f.items) {
      switch (it.kind) {
        case 'container': {
          const c = CONTAINERS[it.type];
          if (it.type.startsWith('20')) nominal20++;
          entities[it.id] = {
            id: it.id,
            levelId,
            kind: 'container',
            spec: it.type,
            cx: mm(it.x + c.lengthFt / 2),
            cy: mm(it.y + c.widthFt / 2),
            rot: it.rotation,
          };
          break;
        }
        case 'wall':
          entities[it.id] = {
            id: it.id,
            levelId,
            kind: 'wall',
            type: it.type,
            x1: mm(it.x1),
            y1: mm(it.y1),
            x2: mm(it.x2),
            y2: mm(it.y2),
            thicknessMm: WALL_DEFS[it.type].thicknessMm,
          };
          break;
        case 'furn': {
          const d = FURN[it.type];
          entities[it.id] = {
            id: it.id,
            levelId,
            kind: 'furniture',
            type: it.type,
            cx: mm(it.x + d.widthFt / 2),
            cy: mm(it.y + d.lengthFt / 2),
            rot: it.rotation,
          };
          break;
        }
        case 'outdoor': {
          const w = it.widthFt || OUTDOOR[it.type].widthFt;
          const l = it.lengthFt || OUTDOOR[it.type].lengthFt;
          entities[it.id] = {
            id: it.id,
            levelId,
            kind: 'outdoor',
            type: it.type,
            cx: mm(it.x + w / 2),
            cy: mm(it.y + l / 2),
            rot: it.rotation,
            widthMm: mm(w),
            depthMm: mm(l),
          };
          break;
        }
        case 'opening':
          break; // second pass: hosts must exist first
      }
    }
    for (const it of f.items) {
      if (it.kind !== 'opening') continue;
      const def = OPENING_DEFS[it.type];
      const dims = { widthMm: def.widthMm, heightMm: def.heightMm, sillMm: def.sillMm };
      if ('free' in it) {
        entities[it.id] = { id: it.id, levelId, kind: 'opening', type: it.type, hostId: null, cx: mm(it.x), cy: mm(it.y), rot: it.rotation, ...dims };
        continue;
      }
      const host = entities[it.parentId] as ContainerEntity | undefined;
      if (!host || host.kind !== 'container') continue;
      const oldLen = legacySideLength(host.spec as keyof typeof CONTAINERS, it.side);
      const newLen = sideLengthMm(host, it.side);
      const offsetMm = clampOffset((it.positionFt / oldLen) * newLen, newLen, def.widthMm);
      entities[it.id] = { id: it.id, levelId, kind: 'opening', type: it.type, hostId: host.id, side: it.side, offsetMm, ...dims };
    }
  });

  const notes = ['Converted from the legacy feet-based format; positions kept by item centre.'];
  if (nominal20)
    notes.push(
      `Container lengths now use ISO 668 external dimensions. ${nominal20 === 1 ? 'One 20-ft container is' : `${nominal20} 20-ft containers are`} 1½" shorter than the legacy nominal 20'-0", so boxes placed end to end may show small gaps.`,
    );
  return {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: opts.name ?? 'Imported design',
    units: 'imperial',
    createdAt: now,
    updatedAt: now,
    levels,
    entities,
    spaces: {},
    allowances: JSON.parse(JSON.stringify(legacy.allowances)) as Design['allowances'],
    provenance: { importedFrom: `legacy v${opts.sourceVersion ?? 3}`, importedAt: now, notes },
  };
}
