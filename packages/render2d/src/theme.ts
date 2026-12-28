/** Colours for the plan. The light theme is also used for exports (PNG/PDF). */
export interface PlanTheme {
  background: string;
  gridMinor: string;
  gridMajor: string;
  axis: string;
  containerFill: string;
  containerFillHc: string;
  containerStroke: string;
  containerRib: string;
  containerText: string;
  selection: string;
  hover: string;
  overlap: string;
  engineering: string;
  underlay: string;
  wall: string;
  door: string;
  window: string;
  furnitureStroke: string;
  /** electrical symbols */
  device: string;
  deck: string;
  stairs: string;
  roof: string;
  guide: string;
  dimension: string;
  text: string;
  textMuted: string;
  marquee: string;
  ghost: string;
  join: string;
  spaceLabel: string;
  /** the place of what is being placed: right, to look at, in conflict, recommended */
  placeValid: string;
  placeConcern: string;
  placeConflict: string;
  placeRecommended: string;
}

export const DARK: PlanTheme = {
  background: '#0b1220',
  gridMinor: 'rgba(148,163,184,0.07)',
  gridMajor: 'rgba(148,163,184,0.16)',
  axis: 'rgba(148,163,184,0.35)',
  containerFill: 'rgba(37,99,235,0.20)',
  containerFillHc: 'rgba(14,116,144,0.24)',
  containerStroke: '#3b82f6',
  containerRib: 'rgba(59,130,246,0.22)',
  containerText: '#bfdbfe',
  selection: '#f97316',
  hover: '#fbbf24',
  overlap: '#ef4444',
  engineering: '#eab308',
  underlay: 'rgba(148,163,184,0.35)',
  wall: '#cbd5e1',
  door: '#f59e0b',
  window: '#22d3ee',
  furnitureStroke: 'rgba(15,23,42,0.8)',
  device: '#fde047',
  deck: 'rgba(146,64,14,0.45)',
  stairs: 'rgba(120,113,108,0.75)',
  roof: 'rgba(100,116,139,0.18)',
  guide: '#e879f9',
  dimension: '#e2e8f0',
  text: '#e2e8f0',
  textMuted: '#94a3b8',
  marquee: 'rgba(59,130,246,0.15)',
  ghost: 'rgba(250,204,21,0.35)',
  join: '#facc15',
  spaceLabel: '#a5f3fc',
  placeValid: '#22c55e',
  placeConcern: '#facc15',
  placeConflict: '#ef4444',
  placeRecommended: '#38bdf8',
};

export const LIGHT: PlanTheme = {
  background: '#ffffff',
  gridMinor: 'rgba(15,23,42,0.05)',
  gridMajor: 'rgba(15,23,42,0.12)',
  axis: 'rgba(15,23,42,0.25)',
  containerFill: 'rgba(37,99,235,0.10)',
  containerFillHc: 'rgba(14,116,144,0.13)',
  containerStroke: '#1d4ed8',
  containerRib: 'rgba(29,78,216,0.18)',
  containerText: '#1e3a8a',
  selection: '#ea580c',
  hover: '#d97706',
  overlap: '#dc2626',
  engineering: '#a16207',
  underlay: 'rgba(71,85,105,0.35)',
  wall: '#334155',
  door: '#d97706',
  window: '#0891b2',
  furnitureStroke: 'rgba(15,23,42,0.6)',
  device: '#b91c1c',
  deck: 'rgba(180,83,9,0.25)',
  stairs: 'rgba(87,83,78,0.45)',
  roof: 'rgba(71,85,105,0.10)',
  guide: '#c026d3',
  dimension: '#0f172a',
  text: '#0f172a',
  textMuted: '#475569',
  marquee: 'rgba(37,99,235,0.12)',
  ghost: 'rgba(202,138,4,0.30)',
  join: '#ca8a04',
  spaceLabel: '#0e7490',
  placeValid: '#15803d',
  placeConcern: '#a16207',
  placeConflict: '#dc2626',
  placeRecommended: '#0369a1',
};
