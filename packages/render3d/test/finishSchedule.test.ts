/** Finish schedule (realistic-renderer directive §13): what the 3D view draws, per level and surface. */
import { describe, expect, it } from 'vitest';
import { CONTAINER_SPECS, WALL_DEFS, emptyDesign, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { finishForBucket, finishSchedule, surfaceFinish } from '../src/index.js';

function design(): Design {
  const d = emptyDesign('schedule');
  const g = d.levels[0]!.id;
  d.levels.push({ id: 'up', name: 'Upper' });
  const c = (id: string, levelId: string, extra: Partial<ContainerEntity> = {}): ContainerEntity => ({ id, levelId, kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0, ...extra });
  d.entities.c1 = c('c1', g, { finishes: { exterior: { id: 'painted-steel', color: '#AA3311' }, floor: { id: 'hardwood' } } });
  d.entities.c2 = c('c2', g, { finishes: { exterior: { id: 'painted-steel', color: '#aa3311' } } });
  d.entities.c3 = c('c3', 'up', { label: 'Studio' });
  d.entities.w1 = { id: 'w1', levelId: g, kind: 'wall', type: Object.keys(WALL_DEFS)[0] as never, x1: 0, y1: 0, x2: 1000, y2: 0, thicknessMm: 100 } as never;
  d.entities.f1 = { id: 'f1', levelId: g, kind: 'furniture', type: 'sofa', cx: 0, cy: 0, rot: 0 } as never;
  d.entities.d1 = { id: 'd1', levelId: g, kind: 'outdoor', type: 'porch', cx: 0, cy: 0, rot: 0, widthMm: 2000, depthMm: 3000 } as never;
  d.entities.r1 = { id: 'r1', levelId: 'up', kind: 'outdoor', type: 'roofFlat', cx: 0, cy: 0, rot: 0, widthMm: 2000, depthMm: 3000, finishes: { roof: { id: 'membrane' } } } as never;
  return d;
}

describe('finishSchedule', () => {
  const rows = finishSchedule(design());
  const find = (level: string, surface: string, finish: string) => rows.filter((r) => r.level === level && r.surface === surface && r.finish === finish);
  const std = CONTAINER_SPECS['20std'].label;

  it('groups items that share level, surface, finish, colour and source; colours compare case-insensitively', () => {
    const ext = find('Ground', 'Exterior walls', 'Painted container steel');
    expect(ext).toEqual([{ level: 'Ground', surface: 'Exterior walls', finish: 'Painted container steel', colour: '#aa3311', paintable: true, items: [{ name: std, count: 2 }], chosen: true }]);
    expect(find('Ground', 'Floor', 'Hardwood')[0]!.items).toEqual([{ name: std, count: 1 }]);
    expect(find('Ground', 'Floor', 'Plywood')[0]).toMatchObject({ chosen: false, items: [{ name: std, count: 1 }] });
  });

  it('lists defaults as the 3D view draws them, items without finishes not at all, and the site ground last', () => {
    expect(find('Ground', 'Interior walls', 'Painted drywall')[0]!.items).toEqual([
      { name: std, count: 2 },
      { name: WALL_DEFS[Object.keys(WALL_DEFS)[0] as keyof typeof WALL_DEFS].label, count: 1 },
    ]);
    expect(rows.some((r) => r.items.some((i) => /sofa/i.test(i.name)))).toBe(false);
    expect(find('Ground', 'Floor', 'Timber cladding')[0]).toMatchObject({ chosen: false, items: [{ name: 'Covered Porch', count: 1 }] });
    expect(find('Upper', 'Roof', 'Membrane roofing')[0]).toMatchObject({ chosen: true });
    expect(find('Upper', 'Exterior walls', 'Painted container steel')[0]).toMatchObject({ colour: '', chosen: false, items: [{ name: 'Studio', count: 1 }] });
    expect(rows.at(-1)).toEqual({ level: 'Site', surface: 'Ground', finish: 'Grass', colour: '', paintable: false, items: [{ name: 'Site ground', count: 1 }], chosen: false });
    const d = design();
    d.site = { ground: 'gravel' };
    expect(finishSchedule(d).at(-1)).toMatchObject({ finish: 'Gravel', chosen: true });
  });

  it('orders by level, then surface, chosen before default', () => {
    const order = rows.filter((r) => r.level !== 'Site').map((r) => r.level);
    expect(order.indexOf('Upper')).toBeGreaterThan(order.lastIndexOf('Ground'));
    const groundFloor = rows.filter((r) => r.level === 'Ground' && r.surface === 'Floor').map((r) => r.chosen);
    expect(groundFloor).toEqual([...groundFloor].sort((a, b) => Number(b) - Number(a)));
  });

  it('agrees with the renderer for every default surface', () => {
    const d = design();
    expect(surfaceFinish(d.entities.c3!, 'exterior').choice).toEqual(finishForBucket('container', undefined, 'container'));
    expect(surfaceFinish(d.entities.c3!, 'interiorWalls').choice).toEqual(finishForBucket('lining', undefined, 'container'));
    expect(surfaceFinish(d.entities.w1!, 'interiorWalls').choice).toEqual(finishForBucket('wall', undefined, 'wall'));
    expect(surfaceFinish(d.entities.d1!, 'floor').choice).toEqual(finishForBucket('deck', undefined, 'outdoor'));
  });
});
