/**
 * What a professional has to decide about a design, as text to send or print (directive R1 2026-12-27, phase
 * 2.5). It is the open findings and the site entries in one place, with the marks of the plans; nothing is
 * answered, sized or approved here, and nothing is sent anywhere.
 */
import { CONDITIONS, CONDITION_IDS, CONDITION_SOURCE_LABELS, conditionText, type ConditionId, type Design } from '@contain3r/model/v4';
import { FINDING_CATEGORIES, type Finding, type FindingCategory } from './findings.js';

/** what an engineer needs of the site before anything can be sized */
const SITE: readonly ConditionId[] = ['location', 'jurisdiction', 'soil', 'geotech', 'frostIn', 'slopePct', 'windMph', 'exposure', 'snowPsf', 'seismic', 'floodZone', 'floodFt', 'gradeFt', 'floorFt'];

/** the findings a professional decides, by subject in the order of the checks */
export const forProfessionals = (list: readonly Finding[]): Finding[] => {
  const order = Object.keys(FINDING_CATEGORIES) as FindingCategory[];
  return list.filter((x) => x.professional).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
};

export function engineerQuestions(d: Design, list: readonly Finding[], about: { version: string; date: string }): string {
  const out = [
    `Questions for the engineer and licensed trades`,
    `Design: ${d.name}`,
    `Made with Contain3r ${about.version} on ${about.date}, design last changed ${d.updatedAt}`,
    '',
    'A preliminary design. Nothing below has been designed, calculated or approved. Marks such as C1 or 104 are those of the plans.',
  ];
  let of: FindingCategory | null = null;
  let n = 0;
  for (const x of forProfessionals(list)) {
    if (x.category !== of) out.push('', FINDING_CATEGORIES[(of = x.category)].toUpperCase());
    out.push(`${++n}. ${x.text}`);
    if (x.where) out.push(`   Where: ${x.where}`);
    out.push(`   Why it matters: ${x.why}`, `   Finding ${x.id}`, '   Answer: ');
  }
  if (!n) out.push('', 'The check has found nothing that it leaves to a professional. That is no approval: the structure, the foundation and the connections of a container home are always designed by one.');
  const site = d.conditions ?? {};
  out.push('', 'THE SITE, AS ENTERED');
  for (const id of CONDITION_IDS.filter((q) => SITE.includes(q) || site[q])) {
    const c = site[id];
    out.push(`- ${CONDITIONS[id].label}: ${c ? `${conditionText(id, c)} (${CONDITION_SOURCE_LABELS[c.source]}${c.reference ? `, ${c.reference}` : ''})` : 'not known'}`);
  }
  return `${out.join('\n')}\n`;
}
