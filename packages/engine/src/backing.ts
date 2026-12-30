/**
 * What hangs on a wall or under a ceiling and needs something solid behind it (owner's brief 2026-12-30, section 3).
 * Board alone carries none of it. Which backing is right depends on the weight and on the framing, so it is never sized
 * here: a place is open until somebody writes down where its backing is designed.
 */
import { FURNITURE_DEFS, deviceDef, frontSize, furnitureFront, type Design, type DeviceEntity, type FurnitureEntity } from '@contain3r/model/v4';
import { nearestRun, wallRuns } from '@contain3r/geometry';
import { shellSurvey } from './shell.js';

export interface BackingPlace {
  id: string;
  levelId: string;
  label: string;
  /** hangs: its weight is on the wall or ceiling. steady: it stands, and is tied back so that it cannot tip. grab: people hold on to it, if it is wanted */
  why: 'hangs' | 'steady' | 'grab';
  under: 'wall' | 'ceiling';
  /** the container or inner wall behind it; null: none near */
  hostId: string | null;
  steel: boolean;
  /** where its backing is designed, as entered */
  document: string | null;
  text: string;
}
const HUNG: Readonly<Partial<Record<string, BackingPlace['why']>>> = {
  vanityWall: 'hangs', theaterScreen: 'hangs', tvStand: 'hangs',
  bookshelf: 'steady', storageShelves: 'steady', pantry: 'steady', closet: 'steady', dresser: 'steady', filingCab: 'steady', waterHeater: 'steady',
  toilet: 'grab', shower: 'grab', showerMedium: 'grab', showerWalkIn: 'grab', showerLarge: 'grab', showerExtraLarge: 'grab', bathtub: 'grab', bathtubShower: 'grab', tubFreestanding: 'grab',
};
const HUNG_DEVICES: ReadonlySet<string> = new Set(['miniSplit', 'tanklessHeater', 'rangeHood', 'panel', 'ceilingFan', 'exhaustFan', 'freshAir', 'pendant']);
const NEAR_MM = 320;

export function backingPlaces(d: Design): BackingPlace[] {
  const screwed = new Set((shellSurvey(d)?.attachments ?? []).filter((a) => a.state === 'failed').flatMap((a) => a.surfaces));
  const runs = new Map(d.levels.map((l) => [l.id, wallRuns(d, l.id)]));
  const out: BackingPlace[] = [];
  const put = (e: FurnitureEntity | DeviceEntity, label: string, why: BackingPlace['why'], under: BackingPlace['under'], p: { x: number; y: number }) => {
    const hit = under === 'wall' ? nearestRun(runs.get(e.levelId) ?? [], p, NEAR_MM) : null;
    const hostId = hit?.run.hostId ?? null;
    if (under === 'wall' && !hostId && why !== 'hangs') return;
    const steel = under === 'ceiling' || d.entities[hostId ?? '']?.kind === 'container';
    const document = d.backing?.[e.id] ?? null;
    const holds = under === 'ceiling' ? 'framing under the ceiling that carries itself, not the board and not the steel roof' : steel ? 'the framing of the lining, not the steel behind it' : 'studs of the inner wall, with solid wood or plywood between them';
    const lost = steel && (under === 'ceiling' ? ['roof', 'ceiling-shared'] : ['exterior-wall', 'courtyard-wall', 'shared-wall', 'unconditioned-wall']).some((s) => screwed.has(s as never));
    out.push({
      id: e.id, levelId: e.levelId, label, why, under, hostId, steel, document,
      text: document ? `Backing: ${document}.` : under === 'wall' && !hostId ? 'It is drawn at no wall it could hang on.' : `${why === 'grab' ? 'If grab bars are wanted, they go into' : why === 'steady' ? 'Tie it back to' : 'It has to hang on'} ${holds}. No backing is documented.${lost ? ' That framing is itself fastened into the steel now.' : ''}`,
    });
  };
  for (const e of Object.values(d.entities)) {
    if (e.kind === 'furniture' && HUNG[e.type]) {
      const g = furnitureFront(e.type, e.rot);
      const back = frontSize(e.type).deepMm / 2;
      put(e, e.type === 'tvStand' ? 'TV on the wall over the stand' : FURNITURE_DEFS[e.type].label, HUNG[e.type]!, 'wall', { x: e.cx - g.x * back, y: e.cy - g.y * back });
    } else if (e.kind === 'device' && HUNG_DEVICES.has(e.type)) {
      const def = deviceDef(e.type);
      put(e, def.label, 'hangs', def.mount, { x: e.cx, y: e.cy });
    }
  }
  const rank = { hangs: 0, steady: 1, grab: 2 };
  return out.sort((a, b) => rank[a.why] - rank[b.why] || a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}
