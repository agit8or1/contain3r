/**
 * Each machine that is serviced and replaced within the life of the home, in one line (directive of 2027-01-01,
 * section 41): the free floor in front of it, its water, air and supply, the bedrooms it stands against, and what is
 * left to settle. Put together from the same lists as the other sheets, so none of them can say otherwise.
 */
import { SERVICED_TOO, SERVICE_MM, energyLabel, equipment, serviceZones } from '@contain3r/engine';
import { FURNITURE_DEFS, OUTDOOR_DEFS, WALL_DEFS, deviceDef, formatLength, type Design } from '@contain3r/model/v4';
import { expand, entityRect, intersectionArea } from '@contain3r/geometry';
import { designFacts, type Facts } from './checks/facts.js';
import type { Column, Section } from './doc.js';

export interface ServicePlace {
  id: string;
  label: string;
  place: string;
  levelId: string;
  /** what stands in the floor planned in front of it; empty: free */
  blockedBy: string[];
  /** rooms people sleep in, with a wall to it or the same room */
  bedrooms: string[];
  /** its supply, water and air, as drawn or needed */
  lines: string[];
  settle: string[];
}
/** a bedroom begins within a wall's thickness of it */
const WALL_MM = 260;

export function servicePlaces(d: Design, f: Facts = designFacts(d)): ServicePlace[] {
  const gear = new Map(equipment(d).map((q) => [q.id, q]));
  const name = (id: string) => {
    const e = d.entities[id];
    return e?.kind === 'furniture' ? FURNITURE_DEFS[e.type].label : e?.kind === 'device' ? deviceDef(e.type).label : e?.kind === 'wall' ? WALL_DEFS[e.type].label : e?.kind === 'outdoor' ? OUTDOOR_DEFS[e.type].label : 'a container';
  };
  const first = d.levels[0]?.id;
  return serviceZones(d, SERVICED_TOO).map((z): ServicePlace => {
    const e = d.entities[z.id]!;
    const q = gear.get(z.id);
    const type = e.kind === 'furniture' || e.kind === 'device' ? e.type : '';
    const r = expand(entityRect(d, e)!, WALL_MM);
    const tank = type === 'waterHeater' || type === 'hvac';
    const wet = tank || type === 'washer';
    return {
      id: z.id,
      label: q?.label ?? z.label,
      place: q?.place ?? f.rooms.find((x) => x.furniture.some((y) => y.id === z.id))?.name ?? 'Outdoors',
      levelId: z.levelId,
      blockedBy: [...new Set(z.by.map(name))],
      bedrooms: f.rooms.filter((x) => x.sleeps && x.room.levelId === z.levelId && x.room.rects.some((b) => intersectionArea(b, r) > 0)).map((x) => x.name),
      lines: [
        ...(q ? [q.supply ? `${q.supply.amps} A, ${q.supply.volts} V` : energyLabel(q.energy) === 'Gas' ? 'gas' : 'no circuit drawn'] : []),
        ...(q?.water.length ? [`water: ${q.water.join(', ')}`] : []),
        ...(q?.air ? [`air: ${q.air[0]!.toLowerCase()}${q.air.slice(1)}`] : []),
      ],
      settle: [
        ...(wet ? [`${z.levelId === first ? 'a pan or a floor drain' : 'a pan with a drain: there are rooms below'}, if the building department or the maker asks for it`, 'a shut-off for its water within reach'] : []),
        ...(type === 'tanklessHeater' ? ['a shut-off for its water within reach'] : []),
        ...(type === 'dryer' ? ['length and bends of the vent, against its manual; a way to clean it'] : []),
        ...(type === 'washer' || type === 'dryer' || type === 'hvac' ? ['feet or mats against shaking the steel floor'] : []),
      ],
    };
  });
}

const col = (key: string, label: string, width: number): Column => ({ key, label, kind: 'text', width });
export function serviceSection(d: Design): Section | null {
  const list = servicePlaces(d);
  if (!list.length) return null;
  const shut = list.filter((x) => x.blockedBy.length).length;
  return {
    heading: 'Machines to service and replace',
    level: 2,
    paragraphs: [
      `Each needs free floor in front of it to be mended and taken out: ${formatLength(SERVICE_MM, d.units)} is planned here, a value of this program. The manual of the product may ask for more, and decides. ${shut ? `${shut === 1 ? 'One has' : `${shut} have`} something standing there.` : 'Nothing stands in front of any of them.'} Whether each can be carried out again through the doors is worked out under Checks with “Check deliveries”.`,
    ],
    table: {
      columns: [col('m', 'Machine', 26), col('p', 'Where', 18), col('f', 'Floor in front', 24), col('l', 'Supply, water, air', 34), col('b', 'Against a bedroom', 20), col('s', 'To settle', 48)],
      rows: list.map((x) => [x.label, x.place, x.blockedBy.length ? `In it: ${x.blockedBy.join(', ')}` : 'Free', x.lines.join('; ') || '—', x.bedrooms.join(', ') || (x.place === 'Outdoors' ? '—' : 'No'), x.settle.join('; ') || 'The product']),
    },
  };
}
