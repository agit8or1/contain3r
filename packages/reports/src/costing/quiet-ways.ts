/**
 * What two common ways against noise cost along one boundary, and the room they take (cost directive, section 54). These are
 * ideas with a price, not tested assemblies: only a test report of the same build-up gives a rating.
 */
import type { Design } from '@contain3r/model/v4';
import { designSnapshot, soundSurvey } from '@contain3r/engine';
import { FINISH_AVERAGES } from './finish-averages.js';

export interface QuietWay { id: 'wool' | 'board'; label: string; lowCents: number; midCents: number; highCents: number; /** floor lost, mm² */ lostMm2: number }
export interface QuietBoundary { id: string; loud: string; quiet: string; lengthMm: number; areaSf: number; ways: QuietWay[]; /** ways with no price on record */ open: string[] }
const BOARD_MM = 16;
export const QUIET_OPEN = ['isolation clips and channels', 'a second row of framing', 'a door with seals all round', 'pads under machines'] as const;
export function quietWays(d: Design): QuietBoundary[] {
  const rooms = new Map(designSnapshot(d).rooms.map((r) => [r.key, r]));
  const out: QuietBoundary[] = [];
  for (const p of soundSurvey(d).paths) {
    if (p.topic !== 'airborne' || !p.lengthMm) continue;
    const high = rooms.get(p.quiet.key)?.ceilingMm;
    if (!high) continue;
    const areaSf = (p.lengthMm * high) / 92_903.04;
    const way = (id: QuietWay['id'], label: string, key: 'plan.finBattWool' | 'plan.finBoardWall', lostMm2: number): QuietWay => {
      const m = FINISH_AVERAGES[key];
      const at = (v: number) => Math.round(v * areaSf * 100);
      return { id, label, lowCents: at(m.low), midCents: at(m.mid), highCents: at(m.high), lostMm2 };
    };
    out.push({
      id: p.id, loud: p.loud.name, quiet: p.quiet.name, lengthMm: p.lengthMm, areaSf,
      ways: [way('wool', 'Mineral wool in the wall', 'plan.finBattWool', 0), way('board', 'One more layer of board on one side', 'plan.finBoardWall', p.lengthMm * BOARD_MM)],
      open: [...QUIET_OPEN],
    });
  }
  return out;
}
