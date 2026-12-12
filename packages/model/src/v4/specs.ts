/**
 * Parametric container specifications (v4 model, millimetres).
 *
 * External dimensions: ISO 668 series 1 freight containers.
 *   Lengths: 10' = 2991 mm (type 1D), 20' = 6058 mm (1C), 40' = 12192 mm (1A), 45' = 13716 mm (1E).
 *   Width: 2438 mm (8').  Heights: 2591 mm (8'-6") standard, 2896 mm (9'-6") high cube.
 * Some size/height combinations are common in the market but are not ISO 668 designations
 * (e.g. 10' at 8'-6", 10' and 20' high cube). Those are marked `designation: 'market'`.
 *
 * Interior dimensions vary by manufacturer and condition. The values here are typical
 * published figures, classed `typical-unverified`: use them for preliminary net areas only,
 * and replace them with the supplier's data sheet for the actual boxes.
 */
export interface SourceNote {
  /** Where the figure comes from. */
  source: string;
  /** standard = published standard; typical-unverified = common published figure, verify with supplier */
  status: 'standard' | 'typical-unverified' | 'user';
}

export interface ContainerSpec {
  id: string;
  label: string;
  shortLabel: string;
  nominalFt: 10 | 20 | 40 | 45;
  highCube: boolean;
  /** ISO 668 type designation, or 'market' if not an ISO designation */
  designation: string;
  external: { lengthMm: number; widthMm: number; heightMm: number } & SourceNote;
  interior: { lengthMm: number; widthMm: number; heightMm: number } & SourceNote;
}

const ISO = 'ISO 668:2020 series 1 external dimensions';
const TYP = 'Typical published interior dimensions (varies by manufacturer) — verify with supplier';
const W = 2438;
const H_STD = 2591;
const H_HC = 2896;
const IW = 2352;
const IH_STD = 2393;
const IH_HC = 2698;

function spec(
  nominalFt: 10 | 20 | 40 | 45,
  highCube: boolean,
  lengthMm: number,
  interiorLengthMm: number,
  designation: string,
): ContainerSpec {
  const id = `${nominalFt}${highCube ? 'hc' : 'std'}`;
  const iso = designation !== 'market';
  return {
    id,
    label: `${nominalFt}' ${highCube ? 'High Cube' : 'Standard'}`,
    shortLabel: `${nominalFt}'${highCube ? ' HC' : ''}`,
    nominalFt,
    highCube,
    designation,
    external: {
      lengthMm,
      widthMm: W,
      heightMm: highCube ? H_HC : H_STD,
      source: iso ? ISO : `${ISO} (length and width); this height is a market size, not an ISO 668 designation`,
      status: 'standard',
    },
    interior: {
      lengthMm: interiorLengthMm,
      widthMm: IW,
      heightMm: highCube ? IH_HC : IH_STD,
      source: TYP,
      status: 'typical-unverified',
    },
  };
}

export const CONTAINER_SPECS = {
  '10std': spec(10, false, 2991, 2831, 'market'),
  '10hc': spec(10, true, 2991, 2831, 'market'),
  '20std': spec(20, false, 6058, 5898, '1CC'),
  '20hc': spec(20, true, 6058, 5898, 'market'),
  '40std': spec(40, false, 12192, 12032, '1AA'),
  '40hc': spec(40, true, 12192, 12032, '1AAA'),
  '45std': spec(45, false, 13716, 13556, '1EE'),
  '45hc': spec(45, true, 13716, 13556, '1EEE'),
} as const satisfies Record<string, ContainerSpec>;

export type SpecId = keyof typeof CONTAINER_SPECS;
export const SPEC_IDS = Object.keys(CONTAINER_SPECS) as SpecId[];
export const isSpecId = (s: unknown): s is SpecId => typeof s === 'string' && s in CONTAINER_SPECS;

/** Limits for user-defined (custom) container dimensions. */
export const CUSTOM_LIMITS = {
  lengthMm: [1000, 20000],
  widthMm: [1000, 4000],
  heightMm: [1500, 4000],
} as const;
