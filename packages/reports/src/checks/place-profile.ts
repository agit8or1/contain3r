/**
 * Who decides at this place, and what has to be known for it (cost directive, sections 56 and 57). A state is taken only from
 * the location entered; no value for the site is taken from the state, and what is asked in one county is not asked in
 * another. Links are to official pages that were read on 2027-01-02; a page that could not be read is not linked.
 */
import { conditionText, type ConditionId, type Design } from '@contain3r/model/v4';
import { editionFor, otherState } from './code.js';

export const PROFILE_READ = '2027-01-02';
export interface ProfileLink { title: string; url: string }
export const PROFILE_LINKS = {
  code: { title: 'Florida Building Code Online', url: 'https://www.floridabuilding.org/c/default.aspx' },
  product: { title: 'Florida product approval', url: 'https://www.floridabuilding.org/pr/pr_default.aspx' },
  flood: { title: 'FEMA Flood Map Service Center', url: 'https://msc.fema.gov/portal/home' },
  jacksonville: { title: 'City of Jacksonville, Building Inspection Division', url: 'https://www.jacksonville.gov/departments/public-works/building-inspection-division/home' },
  water: { title: 'St. Johns River Water Management District, permits', url: 'https://www.sjrwmd.com/permitting/' },
} as const satisfies Record<string, ProfileLink>;

export type ProfileState = 'official' | 'own' | 'missing' | 'person';
export const PROFILE_WORDS: Readonly<Record<ProfileState, string>> = { official: 'Entered, with an official source', own: 'Entered, not verified', missing: 'Not entered', person: 'Ask' };
export interface ProfileRow { id: string; topic: string; state: ProfileState; value: string; /** what it decides here */ why: string; ask: string; condition?: ConditionId; link?: ProfileLink }
export interface PlaceProfile {
  place: 'florida' | 'other' | 'unknown';
  /** Jacksonville or Duval County: what its own office says */
  duval: boolean;
  text: string;
  rows: ProfileRow[];
}
const plain = (d: Design) => String(d.conditions?.location?.value ?? '').replace(/\([^)]*\)/g, '').trim().replace(/,?\s*(USA?|United States)\.?\s*$/i, '').replace(/\s+\d{5}(-\d{4})?\s*$/, '').trim();
/** Florida only when it is entered: “…, FL” or “…, Florida” */
export const inFlorida = (d: Design): boolean => /(^|[\s,])(FL|Florida)$/i.test(plain(d));

export function placeProfile(d: Design, permitDate: string): PlaceProfile {
  const other = otherState(d);
  const place = inFlorida(d) ? 'florida' : other ? 'other' : 'unknown';
  const duval = place === 'florida' && /\b(Jacksonville|Duval)\b/i.test(plain(d)) && !/\bJacksonville Beach\b/i.test(plain(d));
  const fl = place === 'florida';
  const rows: ProfileRow[] = [];
  const row = (condition: ConditionId, topic: string, why: string, ask: string, link?: ProfileLink) => {
    const c = d.conditions?.[condition];
    rows.push({ id: condition, condition, topic, why, ask, ...(link ? { link } : {}), state: !c ? 'missing' : c.source === 'own' ? 'own' : 'official', value: c ? conditionText(condition, c) : '' });
  };
  const ask = (id: string, topic: string, why: string, whom: string, link?: ProfileLink) => rows.push({ id, topic, why, ask: whom, state: 'person', value: '', ...(link ? { link } : {}) });

  row('location', 'Place', 'it decides whose code and whose office', 'you');
  row('jurisdiction', 'Building department', 'it gives the permit and has the last word on the code', 'the city or county', duval ? PROFILE_LINKS.jacksonville : undefined);
  const pack = editionFor(permitDate);
  rows.push({
    id: 'edition', topic: 'Edition of the code', state: 'person', value: fl ? `${pack.code}, ${pack.edition}, for an application of ${permitDate}` : '',
    why: 'the edition on the day of the application counts, not that on the day of drawing',
    ask: duval ? 'the city says that permits submitted from January 1, 2027 have to follow the 9th Edition (2026)' : fl ? 'the building department, for the day of your application' : 'the building department: no rules of this state are in the program',
    ...(duval ? { link: PROFILE_LINKS.jacksonville } : fl ? { link: PROFILE_LINKS.code } : {}),
  });
  row('localCode', 'Local changes to the code', 'they can ask for more than the code of the state', 'the building department', fl ? PROFILE_LINKS.code : undefined);
  row('windMph', 'Design wind speed', 'it decides tie-downs, roof, windows and doors', 'the engineer, for the address and the risk category');
  row('exposure', 'Wind exposure', 'open ground and water nearby make the wind stronger at the home', 'the engineer');
  row('debrisRegion', 'Region of flying debris in storms', 'there, glass has to stand impact or have shutters', 'the building department');
  row('floodZone', 'Flood zone', 'it decides floor height, foundation and insurance', 'the flood map, then the building department', PROFILE_LINKS.flood);
  row('floodFt', 'Design flood elevation', 'the floor and machines have to stand above it', 'the building department or the surveyor');
  row('freeboardFt', 'Height asked above the flood elevation', 'many places ask for more than the map', 'the building department');
  row('coastMi', 'Distance to salt water', 'salt decides coats, fasteners and how often to look at them', 'a map');
  row('soil', 'Ground', 'it decides the foundation, and damp under the floor', 'a soil report');
  row('drainage', 'Rain water of the lot', 'water from roofs and courtyard has to leave without harm to neighbors', duval ? 'the building department and the water management district' : 'the building department', duval ? PROFILE_LINKS.water : undefined);
  row('termites', 'Protection against termites', 'wood inside a steel shell is still food for them', fl ? 'the building department: what has to be shown for a new building' : 'the building department');
  if (fl) {
    row('hurricaneZone', 'High-velocity hurricane zone', 'it has rules of its own for roof, windows and doors', 'the building department: it is asked by county, not by distance to the coast');
    ask('products', 'Approval of products', 'windows, outside doors, roofing, skylights, shutters and wall panels are looked up by their approval number', 'the seller, for the number of each product', PROFILE_LINKS.product);
  }
  ask('energy', 'Energy rules', 'they decide insulation, windows and tightness', 'the building department: which form or calculation goes with the application');
  ask('utilities', 'Water, sewer and power', 'connection, meter and fees are theirs', 'each utility');
  const open = rows.filter((r) => r.state === 'missing').length;
  return {
    place, duval, rows,
    text: place === 'unknown' ? 'No state can be read from the location, so nothing here is taken for Florida or for another state. Enter town and state.' : place === 'other' ? `The home is to stand in ${other}. The rules in the program are those of Florida: they are a hint there and never a result.` : `Florida${duval ? ', city of Jacksonville or Duval County' : ''}. ${open} of these are not entered. None is filled in from the state: each belongs to the lot.`,
  };
}
