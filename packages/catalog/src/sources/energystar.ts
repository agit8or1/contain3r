/**
 * ENERGY STAR certified-product datasets (data.energystar.gov, US EPA, public data via the
 * Socrata SODA API; no key needed for low volumes). These give SPECIFICATIONS and
 * CERTIFICATION status only: no prices, no availability, no images.
 *
 * Mapping rules:
 * - Values are copied as published; empty fields are skipped, never filled.
 * - Level is `imported` from a `certification-directory` source: a certification body's listing,
 *   not the manufacturer's own document. Promote only after checking the data sheet (ADR 0019).
 * - Split systems are certified as outdoor + indoor COMBINATIONS: the product model is the pair,
 *   so two systems sharing an outdoor unit stay separate products (ADR 0017).
 * - The ENERGY STAR mark itself is not used; using the mark with listed products needs EPA
 *   permission.
 */
import { isValidGtin, type ProductInput, type SpecClaim } from '../product.js';
import { isModelPattern } from '../identity.js';
import type { Verification } from '../source.js';
import type { Unit } from '../units.js';
import { SPEC_KEYS, type SpecKey } from '../spec-keys.js';

export interface DatasetSnapshot<Row = Record<string, string>> {
  dataset: { id: string; name: string; publisher: string; url: string; licence: string };
  query: string;
  retrievedAt: string;
  rows: Row[];
}

export const ENERGY_STAR_DATASETS = {
  heatPumps: { id: '83eb-xbyy', name: 'ENERGY STAR Certified Heat Pumps' },
  waterHeaters: { id: 'pbpq-swnu', name: 'ENERGY STAR Certified Water Heaters' },
} as const;

const num = (v: string | undefined): number | null => {
  if (v === undefined || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function sourceFor(snap: DatasetSnapshot, row: Record<string, string>): Verification {
  return {
    level: 'imported',
    source: {
      kind: 'certification-directory',
      ref: `${snap.dataset.name} (${snap.dataset.id}), record pd_id ${row.pd_id ?? '?'}`,
      url: `https://data.energystar.gov/resource/${snap.dataset.id}.json?pd_id=${encodeURIComponent(row.pd_id ?? '')}`,
      retrievedAt: snap.retrievedAt,
    },
  };
}

function claims(row: Record<string, string>, v: Verification, map: [field: string, key: SpecKey, unit?: Unit][]): SpecClaim[] {
  const out: SpecClaim[] = [];
  for (const [field, key, unit] of map) {
    const raw = row[field];
    if (raw === undefined || raw.trim() === '') continue;
    const note = `ENERGY STAR field '${field}'`;
    if (SPEC_KEYS[key].type === 'number') {
      const n = num(raw);
      // a non-numeric value under a numeric key is kept verbatim as free text, never coerced
      out.push(n === null ? { key: `${key}-as-published`, value: raw.trim(), note, verification: v } : { key, value: n, ...(unit ? { unit } : {}), note, verification: v });
    } else out.push({ key, value: raw.trim(), note, verification: v });
  }
  return out;
}

function energyStarCert(row: Record<string, string>, v: Verification) {
  return {
    scheme: 'energy-star' as const,
    ...(row.energy_star_model_identifier ? { identifier: row.energy_star_model_identifier } : {}),
    ...(row.date_certified ? { validFrom: row.date_certified.slice(0, 10) } : {}),
    attributes: [],
    verification: v,
  };
}

const idFor = (snap: DatasetSnapshot, row: Record<string, string>) => `es-${snap.dataset.id}-${row.pd_id}`;

/** Heat pumps dataset (83eb-xbyy): mini/multi-split, split and single-package systems. */
export function fromEnergyStarHeatPump(row: Record<string, string>, snap: DatasetSnapshot): ProductInput {
  const v = sourceFor(snap, row);
  const outdoor = row.model_number?.trim() ?? '';
  const indoor = row.indoor_unit_model_number?.trim();
  const isSplit = /split/i.test(row.product_type ?? '');
  const category = /mini or multi split/i.test(row.product_type ?? '') ? 'hvac/mini-split' : 'hvac/central';
  const brand = row.outdoor_unit_brand_name?.trim();
  const specs = claims(row, v, [
    ['cooling_capacity_btu_h', 'cooling-capacity-btuh'],
    ['heating_capacity_at_47_f_btu_h', 'heating-capacity-btuh'],
    ['heating_capacity_at_17_f_btu_h', 'heating-capacity-17f-btuh'],
    ['seer2_btu_wh', 'seer2'],
    ['eer2_btu_wh', 'eer2'],
    ['hspf2_btu_wh', 'hspf2'],
    ['refrigerant_type', 'refrigerant'],
    ['model_number', 'outdoor-model'],
    ['indoor_unit_model_number', 'indoor-model'],
  ]);
  const certs: ProductInput['certifications'] = [energyStarCert(row, v)];
  if (row.ahri_reference_number) certs.push({ scheme: 'ahri-certified', identifier: row.ahri_reference_number, attributes: [], verification: v });
  return {
    id: idFor(snap, row),
    category,
    manufacturer: row.energy_star_partner?.trim() || brand || 'unknown',
    ...(brand ? { brand } : {}),
    name: [brand, row.series_name, row.product_type].filter(Boolean).join(' · '),
    model: isSplit && indoor ? `${outdoor} + ${indoor}` : outdoor,
    specs,
    certifications: certs,
    status: 'active',
    verification: v,
  };
}

/** Water heaters dataset (pbpq-swnu). Model numbers may be families with '*' wildcards. */
export function fromEnergyStarWaterHeater(row: Record<string, string>, snap: DatasetSnapshot): ProductInput {
  const v = sourceFor(snap, row);
  const brand = row.brand_name?.trim();
  const specs = claims(row, v, [
    ['storage_volume_gallons', 'storage-volume', 'gal'],
    ['first_hour_rating_gallons', 'first-hour-rating', 'gal'],
    ['uniform_energy_factor_uef', 'uniform-energy-factor'],
    ['input_volts_for_hpwh', 'voltage'],
    ['max_amps', 'amperage'],
    ['tank_height_inches', 'height', 'in'],
    ['tank_diameter_inches', 'diameter', 'in'],
    ['fuel', 'fuel'],
    ['refrigerant_type', 'refrigerant'],
  ]);
  // A UPC identifies one trade item: it becomes a GTIN only on a specific model. On a model family
  // ('*') it is kept as a published claim and never used for identity.
  const upc = row.upc?.trim();
  const model = row.model_number?.trim() ?? '';
  const gtins = upc && isValidGtin(upc) && !isModelPattern(model) ? [upc] : [];
  if (upc && !gtins.length) specs.push({ key: 'published-upc', value: upc, note: `ENERGY STAR field 'upc' (not used for identity: ${isValidGtin(upc) ? 'model family listing' : 'invalid check digit'})`, verification: v });
  return {
    id: idFor(snap, row),
    category: 'plumbing/water-heaters',
    gtins,
    manufacturer: row.energy_star_partner?.trim() || brand || 'unknown',
    ...(brand ? { brand } : {}),
    name: [brand, row.model_name, row.type].filter(Boolean).join(' · '),
    model,
    specs,
    certifications: [energyStarCert(row, v)],
    status: 'active',
    verification: v,
  };
}
