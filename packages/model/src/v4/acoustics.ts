/**
 * Sound (owner's brief 2026-12-30, section 5). What was chosen against noise, and which test report stands behind it.
 *
 * Five things that are easily mixed up are kept apart: a steel panel that rings, noise through the air, footsteps and
 * rain, echo in a room, and warmth. Echo is only explained in the app; warmth belongs to the insulation design. No rating is ever worked out here:
 * a rating belongs to one tested wall or floor and parts have none that could be added up.
 */
import * as z from 'zod/mini';
import { FACE_SIDES, type FaceSide } from './insulation.js';

export const SOUND_TOPICS = ['vibration', 'airborne', 'impact'] as const;
export type SoundTopic = (typeof SOUND_TOPICS)[number];
export const SOUND_TOPIC_LABELS: Readonly<Record<SoundTopic, string>> = {
  vibration: 'Machines that shake the floor and the steel',
  airborne: 'Voices, music and machines through a wall',
  impact: 'Footsteps, and rain on the roof',
};
export const SOUND_MEASURES = ['mineral-wool', 'decoupled-framing', 'isolation-clips', 'gypsum-mass', 'seals', 'sealed-door', 'flanking-review', 'equipment-isolation'] as const;
export type SoundMeasure = (typeof SOUND_MEASURES)[number];
export const SOUND_MEASURE_DEFS: Readonly<Record<SoundMeasure, { label: string; topics: readonly SoundTopic[]; needs: string }>> = {
  'mineral-wool': { label: 'Mineral wool in the cavity', topics: ['airborne'], needs: 'a cavity as deep as in the test report' },
  'decoupled-framing': { label: 'Framing that touches the other side nowhere', topics: ['airborne', 'impact'], needs: 'supports of its own, and nothing that bridges the gap' },
  'isolation-clips': { label: 'Isolation clips', topics: ['airborne', 'impact'], needs: 'framing that stands without the container steel, and the spacing of the test report' },
  'gypsum-mass': { label: 'More layers of gypsum board', topics: ['airborne'], needs: 'supports that carry the weight, and the board of the test report' },
  seals: { label: 'Acoustic sealant at edges and boxes', topics: ['airborne'], needs: 'access to every edge before the board is closed' },
  'sealed-door': { label: 'Door with seals all round', topics: ['airborne'], needs: 'a door tested with its frame and seals, and another way for air to return' },
  'flanking-review': { label: 'Review of the ways round the wall', topics: ['airborne', 'impact'], needs: 'someone who looks at steel, ceiling, floor and ducts together' },
  'equipment-isolation': { label: 'Pads or springs under machines', topics: ['vibration'], needs: 'the weight and speed of the machine' },
};

export interface SoundEvidence {
  /** number and laboratory of the test report, or where it is filed */
  report: string;
  /** the result as printed there */
  rating?: string;
  /** a person compared it: the same layers, framing, fixings and spacing as here */
  matches?: boolean;
}
export interface SoundChoice {
  measures: SoundMeasure[];
  evidence?: SoundEvidence;
}

/** what has to be on paper before a vibration mat may be used in a home */
export const PANEL_REVIEWS = ['location', 'fire', 'emissions', 'temperature', 'overhead', 'coating', 'moisture', 'warranty'] as const;
export type PanelReview = (typeof PANEL_REVIEWS)[number];
export const PANEL_REVIEW_LABELS: Readonly<Record<PanelReview, string>> = {
  location: 'Allowed inside the walls of a home',
  fire: 'Fire and smoke',
  emissions: 'What it gives off into the air',
  temperature: 'Holds at the hottest and coldest the steel gets',
  overhead: 'Holds overhead',
  coating: 'Holds on this paint and does not harm it',
  moisture: 'Damp behind it',
  warranty: 'Warranty for this use',
};
export interface PanelSpot {
  containerId: string;
  at: FaceSide | 'roof';
  /** part of that surface that is covered, percent */
  sharePct: number;
}
/** A mat stuck to steel panels against ringing. Never part of the construction quantities or the estimate. */
export interface PanelTreatment {
  label: string;
  packCents: number;
  packSf: number;
  /** day the price was seen, YYYY-MM-DD, and where */
  priceDate: string;
  priceNote?: string;
  wastePct?: number;
  lbPerSf?: number;
  hoursPer100Sf?: number;
  /** hourly rate, cents */
  hourCents?: number;
  documents?: Partial<Record<PanelReview, string>>;
  /** what a trial on one panel showed, with its date */
  trial?: string;
  spots: PanelSpot[];
}
export interface AcousticsDesign {
  /** by boundary (engine/acoustics.ts): an inner wall's id, two containers' ids, a floor or the roof */
  choices?: Record<string, SoundChoice>;
  panel?: PanelTreatment;
}

/** The example of the owner's brief: a price to compare with, no recommendation. */
export const examplePanel = (): PanelTreatment => ({
  label: 'Automotive mat, 80 mil foil and butyl (comparison only)',
  packCents: 6995,
  packSf: 36,
  priceDate: '2026-12-30',
  priceNote: 'From a screenshot, entered by the user',
  spots: [],
});

const text = (n: number) => z.string().check(z.trim(), z.minLength(1), z.maxLength(n));
const num = (max: number) => z.number().check(z.gte(0), z.lte(max));
export const acousticsDesignSchema = z.object({
  choices: z.optional(z.record(z.string().check(z.maxLength(200)), z.object({
    measures: z.array(z.enum(SOUND_MEASURES)).check(z.maxLength(SOUND_MEASURES.length)),
    evidence: z.optional(z.object({ report: text(200), rating: z.optional(text(80)), matches: z.optional(z.boolean()) })),
  }))),
  panel: z.optional(z.object({
    label: text(120),
    packCents: num(100_000_000),
    packSf: z.number().check(z.gt(0), z.lte(100_000)),
    priceDate: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),
    priceNote: z.optional(text(200)),
    wastePct: z.optional(num(100)),
    lbPerSf: z.optional(num(100)),
    hoursPer100Sf: z.optional(num(1000)),
    hourCents: z.optional(num(1_000_000)),
    documents: z.optional(z.partialRecord(z.enum(PANEL_REVIEWS), text(200))),
    trial: z.optional(text(200)),
    spots: z.array(z.object({ containerId: z.string().check(z.maxLength(80)), at: z.enum([...FACE_SIDES, 'roof']), sharePct: num(100) })).check(z.maxLength(400)),
  })),
});
