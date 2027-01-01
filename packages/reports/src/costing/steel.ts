/**
 * The steel work counted from cuts, hours and pounds at the rates a shop or the owner enters (cost directive,
 * section 6). Lengths come from the material list. Sizes of beams, posts and frames are never chosen here: their
 * weight is what the engineer's members in the design weigh, or what the owner enters from the engineer's drawing.
 * Until the figures it cannot do without are there, the published prices for each opening stay in the total.
 */
import { computeTakeoffV2 } from '@contain3r/engine';
import { SHOP_FIELDS, type Design, type ShopField } from '@contain3r/model/v4';

export interface SteelLine { key: string; label: string; quantity: number; unit: string; rateCents: number; cents: number; hours?: number }
export interface SteelWork {
  /** lengths and counts of the design */
  cutFt: number;
  panels: number;
  supports: number;
  frameFt: number;
  beamFt: number;
  postFt: number;
  /** of the members entered from the engineer's design; null when none is */
  memberLb: number | null;
  jointFt: number;
  /** figures without which nothing can be said */
  wants: string[];
  /** figures left out: that work is named as not in the total */
  open: string[];
  lines: SteelLine[];
  hours: number;
}
/** published figures to start from, with their source; the other fields have none that could be read */
export const SHOP_PUBLISHED: Readonly<Partial<Record<ShopField, { value: number; from: string }>>> = {
  laborCents: { value: 9500, from: 'IBISWorld, welding services, 2026: $95 an hour (other guides: $58 to $150, more on site)' },
  steelCents: { value: 136, from: 'Gordian, October 2026: $2,721 a ton of structural steel, without work' },
  cutFeetPerHour: { value: 5.3, from: 'NAVFAC P-405, 1996: 0.19 hours a foot for 1/8 in plate; container walls are thinner, and it names none' },
  inspectionCents: { value: 68000, from: 'Utah DFCM, 2026: a certified welding inspector at $85 an hour, here 8 hours' },
  scrapCents: { value: 6.6, from: 'MeltValue, 2027-01-01: light iron at $103 to $162 a ton' },
};

export function steelWork(d: Design): SteelWork {
  const items = new Map<string, number>();
  for (const r of computeTakeoffV2(d).records) if (r.required) items.set(r.itemKey, (items.get(r.itemKey) ?? 0) + r.required);
  const of = (k: string) => items.get(k) ?? 0;
  const s = d.costing?.shop ?? {};
  const [cutFt, panels, supports, frameFt, beamFt, postFt] = [of('steel.cut-perimeter'), of('fabrication.panel-handling'), of('fabrication.temporary-support'), of('steel.opening-frame'), of('steel.removal-beam'), of('steel.removal-post')];
  const memberLb = of('steel.structural-weight') || null;
  const jointFt = of('seal.container-roof-seam');
  const wants: string[] = [];
  const need = (k: ShopField) => { if (!s[k]) wants.push(SHOP_FIELDS[k].label); };
  if (cutFt > 0) {
    need('laborCents'); need('cutFeetPerHour'); need('steelCents'); need('fitHours');
    if (memberLb === null) {
      if (frameFt) need('framePounds');
      if (beamFt) need('beamPounds');
      if (postFt) need('postPounds');
    }
  }
  const open: string[] = [];
  const lines: SteelLine[] = [];
  const rate = s.laborCents ?? 0;
  const push = (key: string, label: string, quantity: number, unit: string, cents: number, hours?: number) => {
    if (quantity > 0) lines.push({ key, label, quantity, unit, cents: Math.round(cents), rateCents: Math.round(cents / quantity), ...(hours ? { hours } : {}) });
  };
  if (cutFt > 0 && !wants.length) {
    const byTime = (key: string, label: string, feet: ShopField, extra = 0) => {
      if (!s[feet]) return void open.push(SHOP_FIELDS[feet].label.toLowerCase());
      const h = cutFt / s[feet];
      push(key, label, cutFt, 'lf', h * rate + extra, h);
    };
    byTime('steel.cut', 'Cutting the container walls', 'cutFeetPerHour', cutFt * (s.consumableCents ?? 0));
    if (s.consumableCents === undefined) open.push('gas, discs and wire');
    byTime('steel.edge', 'Grinding and preparing edges', 'edgeFeetPerHour');
    if (s.panelHours === undefined) open.push('taking out and moving the panels');
    else push('steel.panels', 'Taking out and moving the panels', panels, 'ea', panels * s.panelHours * rate, panels * s.panelHours);
    if (s.supportCents === undefined) open.push('temporary support');
    else push('steel.support', 'Temporary support while it is cut', supports, 'ea', supports * s.supportCents);
    const lb = memberLb ?? frameFt * (s.framePounds ?? 0) + beamFt * (s.beamPounds ?? 0) + postFt * (s.postPounds ?? 0);
    push('steel.members', memberLb === null ? 'Steel of frames, beams and posts, at the weights entered' : 'Steel of the members in the design', lb, 'lb', lb * s.steelCents!);
    const fit = (lb / 100) * s.fitHours!;
    push('steel.fit', 'Fitting and welding frames, beams and posts', lb, 'lb', fit * rate, fit);
    if (s.coatCents === undefined) open.push('primer and paint on cut edges and new steel');
    else push('steel.coat', 'Primer and paint on cut edges and new steel', cutFt + frameFt + beamFt + postFt, 'lf', (cutFt + frameFt + beamFt + postFt) * s.coatCents);
    for (const [k, f, label] of [['mobilize', 'mobilizationCents', 'Coming to the lot with the equipment'], ['inspect', 'inspectionCents', 'Inspection of the welds'], ['dispose', 'disposalCents', 'Taking the cut steel away']] as const)
      if (s[f] === undefined) open.push(label.toLowerCase());
      else if (s[f] > 0) push(`steel.${k}`, label, 1, 'sum', s[f]);
    const scrap = of('disposal.steel-scrap');
    if (s.scrapCents && scrap) push('steel.scrap', 'Paid to you for the scrap', scrap, 'lb', -scrap * s.scrapCents);
    const sum = lines.reduce((t, x) => t + x.cents, 0);
    if (s.minimumCents && sum < s.minimumCents) push('steel.minimum', 'Up to the least charge of the shop', 1, 'sum', s.minimumCents - sum);
  }
  // joining the containers is work of its own, whichever way the openings are counted
  if (jointFt && s.joinFeetCents) push('steel.join', 'Joining the containers to each other', jointFt, 'lf', jointFt * s.joinFeetCents);
  return { cutFt, panels, supports, frameFt, beamFt, postFt, memberLb, jointFt, wants, open, lines, hours: lines.reduce((t, x) => t + (x.hours ?? 0), 0) };
}
