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
  dehumidifiers: { id: 'mgiu-hu4z', name: 'ENERGY STAR Certified Dehumidifiers' },
  ventilatingFans: { id: '8dv7-nngq', name: 'ENERGY STAR Certified Ventilating Fans' },
  ceilingFans: { id: '2te3-nmxp', name: 'ENERGY STAR Certified Ceiling Fans' },
  stormWindows: { id: 'qaxz-ikcb', name: 'ENERGY STAR Certified Storm Windows' },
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
    } else out.push({ key, value: publishedText(raw), note, verification: v });
  }
  return out;
}

/** ENERGY STAR publishes ISO timestamps in most datasets and M/D/YYYY in some (storm windows). */
export function isoDate(raw: string | undefined): string | null {
  const t = raw?.trim();
  if (!t) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
  return null;
}

function energyStarCert(row: Record<string, string>, v: Verification) {
  return {
    scheme: 'energy-star' as const,
    // identifiers over 100 characters are left out (never cut): the record stays cited by its pd_id
    ...(row.energy_star_model_identifier && row.energy_star_model_identifier.trim().length <= 100 ? { identifier: row.energy_star_model_identifier.trim() } : {}),
    ...(isoDate(row.date_certified ?? row.date_qualified) ? { validFrom: isoDate(row.date_certified ?? row.date_qualified)! } : {}),
    attributes: [],
    verification: v,
  };
}

/** Published text longer than a claim can hold is shortened visibly; the full text stays in the cited record. */
export function publishedText(raw: string, max = 500): string {
  const t = raw.trim();
  if (t.length <= max) return t;
  const tail = ` … (${t.length - (max - 60)} more characters: see the source record)`;
  return t.slice(0, max - tail.length).trimEnd() + tail;
}

const idFor = (snap: DatasetSnapshot, row: Record<string, string>) => `es-${snap.dataset.id}-${row.pd_id}`;

/** Heat pumps dataset (83eb-xbyy): mini/multi-split, split and single-package systems. */
export function fromEnergyStarHeatPump(row: Record<string, string>, snap: DatasetSnapshot): ProductInput {
  const v = sourceFor(snap, row);
  const outdoor = row.model_number?.trim() ?? '';
  const indoorRaw = row.indoor_unit_model_number?.trim();
  // a list of compatible indoor heads (multi-zone outdoor unit) is not part of the model number
  const indoorList = !!indoorRaw && /[,;]/.test(indoorRaw);
  const indoor = indoorList ? undefined : indoorRaw;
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
    name: [brand, row.series_name, row.product_type, indoorList ? 'outdoor unit; compatible indoor units listed' : undefined].filter(Boolean).join(' · '),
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

/** A published UPC list ("a;b;c") becomes GTINs only for a single specific model, as for water heaters. */
function upcs(row: Record<string, string>, model: string, v: Verification, specs: SpecClaim[]): string[] {
  const list = (row.upc ?? '').split(/[;,\s]+/).map((u) => u.trim()).filter(Boolean);
  if (list.length === 1 && isValidGtin(list[0]!) && !isModelPattern(model)) return [list[0]!];
  for (const u of list) specs.push({ key: 'published-upc', value: u, note: `ENERGY STAR field 'upc' (not used for identity: ${!isValidGtin(u) ? 'invalid check digit' : list.length > 1 ? 'one of several UPCs for a model family' : 'model family listing'})`, verification: v });
  return [];
}
const name = (...parts: (string | undefined)[]) => parts.map((p) => p?.trim()).filter(Boolean).join(' · ');
/** "6.00 inch diameter" -> 6 (inches); anything else is kept as published text. */
function ductClaim(row: Record<string, string>, v: Verification): SpecClaim[] {
  const raw = row.duct_size?.trim();
  if (!raw) return [];
  const m = /^(\d+(?:\.\d+)?)\s*inch(?:es)?\s+diameter$/i.exec(raw);
  return [m ? { key: 'duct-diameter', value: Number(m[1]), unit: 'in', note: "ENERGY STAR field 'duct_size'", verification: v } : { key: 'duct-diameter-as-published', value: raw, note: "ENERGY STAR field 'duct_size'", verification: v }];
}

/** Dehumidifiers (mgiu-hu4z). */
export function fromEnergyStarDehumidifier(row: Record<string, string>, snap: DatasetSnapshot): ProductInput {
  const v = sourceFor(snap, row);
  const brand = row.brand_name?.trim();
  const model = row.model_number?.trim() ?? '';
  const specs = claims(row, v, [
    ['dehumidifier_water_removal_capacity_per_appendix_x1_pints_day', 'water-removal-pints-day'],
    ['dehumidifier_efficiency_integrated_energy_factor_l_kwh_', 'integrated-energy-factor'],
    ['annual_energy_consumption_kwh_yr', 'annual-energy-kwh'],
    ['dehumidifier_type', 'unit-type'],
    ['refrigerant_type', 'refrigerant'],
  ]);
  const gtins = upcs(row, model, v, specs);
  return { id: idFor(snap, row), category: 'appliances/dehumidifiers', gtins, manufacturer: row.energy_star_partner?.trim() || brand || 'unknown', ...(brand ? { brand } : {}), name: name(brand, row.dehumidifier_type, model), model, specs, certifications: [energyStarCert(row, v)], status: 'active', verification: v };
}

/** Ventilating fans (8dv7-nngq): bathroom/utility exhaust, range hoods, in-line fans. */
export function fromEnergyStarVentilatingFan(row: Record<string, string>, snap: DatasetSnapshot): ProductInput {
  const v = sourceFor(snap, row);
  const brand = row.brand_name?.trim();
  const model = row.model_number?.trim() ?? '';
  const specs = [
    ...claims(row, v, [
      ['airflow_1_cfm', 'airflow-cfm'],
      ['efficacy_1_cfm_w', 'fan-efficacy-cfm-w'],
      ['sound_level_sones', 'sound-sones'],
      ['unit_type', 'unit-type'],
    ]),
    ...ductClaim(row, v),
  ];
  const gtins = upcs(row, model, v, specs);
  return { id: idFor(snap, row), category: 'hvac/ventilation', gtins, manufacturer: row.energy_star_partner?.trim() || brand || 'unknown', ...(brand ? { brand } : {}), name: name(brand, row.model_name, row.unit_type), model, specs, certifications: [energyStarCert(row, v)], status: 'active', verification: v };
}

/** Ceiling fans (2te3-nmxp). Model numbers are often families with '*'. */
export function fromEnergyStarCeilingFan(row: Record<string, string>, snap: DatasetSnapshot): ProductInput {
  const v = sourceFor(snap, row);
  const brand = row.brand_name?.trim();
  const model = row.model_number?.trim() ?? '';
  const specs = claims(row, v, [
    ['ceiling_fan_size_diameters_in_inches', 'diameter', 'in'],
    ['ceiling_fan_efficiency_cfm_w', 'fan-efficacy-cfm-w'],
    ['indoor_outdoor', 'rated-location'],
    ['product_type', 'unit-type'],
  ]);
  if (row.additional_model_information?.trim()) specs.push({ key: 'model-note', value: publishedText(row.additional_model_information), note: "ENERGY STAR field 'additional_model_information'", verification: v });
  const gtins = upcs(row, model, v, specs);
  return { id: idFor(snap, row), category: 'electrical/ceiling-fans', gtins, manufacturer: row.energy_star_partner?.trim() || brand || 'unknown', ...(brand ? { brand } : {}), name: name(brand, row.model_name, row.product_type), model, specs, certifications: [energyStarCert(row, v)], status: 'active', verification: v };
}

/** Storm windows (qaxz-ikcb). Sizes are made to order, so no dimensions are published. */
export function fromEnergyStarStormWindow(row: Record<string, string>, snap: DatasetSnapshot): ProductInput {
  const v = sourceFor(snap, row);
  const brand = row.brand_name?.trim();
  const model = row.model_number?.trim() ?? '';
  const specs = claims(row, v, [
    ['product_type', 'unit-type'],
    ['operator_type', 'operation'],
    ['frame_material', 'frame-material'],
    ['glazing_material', 'glazing'],
    ['emissivity', 'emissivity'],
    ['solar_transmittance', 'solar-transmittance'],
    ['aerc_1_2_air_leakage_rating', 'air-leakage-rating'],
    ['energy_star_storm_window', 'climate-rating'],
  ]);
  return { id: idFor(snap, row), category: 'windows/storm', gtins: [], manufacturer: row.energy_star_partner?.trim() || brand || 'unknown', ...(brand ? { brand } : {}), name: name(brand, row.model_name, row.product_type), model, specs, certifications: [energyStarCert(row, v)], status: 'active', verification: v };
}
