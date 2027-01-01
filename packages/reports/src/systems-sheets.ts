/** Network and security, and solar, battery and backup power, in the plans (directive of 2027-01-01, sections 49 and 59). */
import { NETWORK_MAX_MM, networkSurvey, powerSurvey, type CoverState } from '@contain3r/engine';
import { inText, SOLAR_MOUNTS, deviceDef, formatArea, formatLength, type Design } from '@contain3r/model/v4';
import type { Column, Section } from './doc.js';

const col = (key: string, label: string, width: number): Column => ({ key, label, kind: 'text', width });
const COVER: Readonly<Record<CoverState, string>> = {
  reading: 'Measured',
  expected: 'Expected by the reach entered',
  doubtful: 'Doubtful: too far, or behind too much steel',
  'not-said': 'Not known',
  'other-floor': 'No access point on this floor',
};
export const COVER_WORDS = COVER;
export const NETWORK_NOTE = 'This is no radio survey. Steel walls stop most of a wireless signal, and how much comes round them through doors and windows is only known by measuring in the finished home.';

export function networkSections(d: Design): Section[] {
  const s = networkSurvey(d);
  if (!s) return [];
  const len = (mm: number) => formatLength(mm, d.units);
  const floors = new Map(d.levels.map((l) => [l.id, l.name]));
  const far = s.runs.filter((r) => (r.lengthMm ?? 0) > NETWORK_MAX_MM);
  return [
    {
      heading: 'Network and security cables',
      level: 2,
      paragraphs: [
        s.rack
          ? `A cable of its own from the network cabinet to each device, along the walls and over the ceiling, with slack: ${len(s.cableMm)} in all, ${s.terminations} ends to fit. The kind of cable, power over it (PoE) and its ways through the steel follow from the products chosen; no hole is made in steel without the engineer.`
          : 'No network cabinet is drawn: lengths are not known until one is placed.',
        ...(far.length ? [`Longer than ${len(NETWORK_MAX_MM)}, the usual limit of copper network cable: ${far.map((r) => r.mark).join(', ')}. A second cabinet or fiber is needed there.`] : []),
        'Keep these cables apart from the power cables. A cable to a camera or another building needs protection against lightning where it enters.',
      ],
      table: {
        columns: [col('m', 'Cable', 9), col('d', 'To', 34), col('r', 'Where', 30), col('l', 'Length', 18), col('s', 'Steel walls on a straight line', 28)],
        rows: s.runs.map((r) => [r.mark, deviceDef(r.device.type).label, `${r.place}${d.levels.length > 1 ? `, ${floors.get(r.device.levelId) ?? ''}` : ''}`, r.lengthMm === null ? 'not known' : len(r.lengthMm), r.steel === null ? '—' : String(r.steel)]),
      },
    },
    ...(s.points.length || d.network?.readings
      ? [{
          heading: 'Wi-Fi, room by room',
          level: 2 as const,
          paragraphs: [
            NETWORK_NOTE,
            d.network?.openMm === undefined ? 'No reach is entered for the access points, so no room is said to have a signal.' : `Reach as entered: ${len(d.network.openMm)} in the open${d.network.behindSteelMm === undefined ? '; behind a steel wall not entered' : `, ${len(d.network.behindSteelMm)} behind one steel wall`}. From: ${d.network.source ?? 'source not entered'}.`,
          ],
          table: {
            columns: [col('r', 'Room', 30), col('a', 'Nearest access point', 20), col('f', 'Distance', 16), col('s', 'Steel walls between', 20), col('w', 'Signal', 44)],
            rows: s.cover.map((c) => [`${c.name}`, c.from ?? '—', c.distanceMm === null ? '—' : len(c.distanceMm), c.steel === null ? '—' : String(c.steel), c.state === 'reading' ? `${COVER.reading}: ${c.dbm} dBm` : COVER[c.state]]),
          },
        }]
      : []),
  ];
}

export const watts = (w: number) => (w >= 1000 ? `${(w / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} kW` : `${Math.round(w)} W`);
export function powerSections(d: Design): Section[] {
  const s = powerSurvey(d);
  if (!s) return [];
  const p = d.power ?? {};
  const rows: string[][] = [];
  const solar = p.mount || p.panels;
  if (solar) {
    rows.push(['Solar panels', `${p.panels ?? 'number not entered'}${p.mount ? `, ${inText(SOLAR_MOUNTS[p.mount].label)}` : ''}`]);
    rows.push(['All panels in full sun, by the data sheet', s.solarWatts === null ? 'not known' : watts(s.solarWatts)]);
    rows.push(['Area of the panels', s.solarMm2 === null ? 'not known' : `${formatArea(s.solarMm2, d.units)}${p.mount === 'roof' ? `; the open container roofs have ${formatArea(s.roofMm2, d.units)}, before ways, edges and vents are kept free` : ''}`]);
    rows.push(['Electricity in a year', 'not known: it depends on sun, shade and slope at the place']);
  }
  if (p.batteryWh !== undefined) rows.push(['Battery', `${(p.batteryWh / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} kWh`]);
  if (p.generatorWatts !== undefined) rows.push(['Generator', `${watts(p.generatorWatts)}${s.generatorShort ? ': less than what stays on' : ''}`]);
  for (const c of s.critical) rows.push([`Stays on: ${c.circuit}`, c.gone ? 'this circuit is no longer on the plans' : c.watts === null ? 'what runs on it is not known' : watts(c.watts)]);
  if (s.critical.length) rows.push(['All that stays on', s.criticalWatts === null ? 'not known' : watts(s.criticalWatts)]);
  if (s.hours !== null) rows.push(['The battery alone lasts', `${s.hours.toFixed(1)} hours at most: losses, cold and motors that start make it less`]);
  for (const e of s.devices) rows.push([deviceDef(e.type).label, 'drawn on the plan']);
  return [
    {
      heading: 'Solar, battery and backup power',
      level: 2,
      paragraphs: [
        `Figures as entered${p.source ? ` from: ${p.source}` : ', without a source'}. This is a list to ask for offers with and no design: an electrician and the utility decide connection, protection and switching.`,
        ...(s.open.length ? [`Still open: ${s.open.join('; ')}.`] : []),
        ...s.reviews,
      ],
      table: { columns: [col('w', 'What', 46), col('v', 'As entered or worked out', 74)], rows: rows.length ? rows : [['Nothing entered', '—']] },
    },
  ];
}
