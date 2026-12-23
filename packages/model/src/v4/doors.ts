/**
 * Door options (owner request 2026-12-18: "door colors, types, etc"): how each door type
 * operates, and the style, finish, colour and hinge side a door opening can carry
 * (`OpeningEntity.door`). Options are SELECTIONS: no product, price or performance is implied.
 * The plan and 3D views draw them; the takeoff picks hardware and finishing lines from them.
 */
import { OPENING_DEFS, type OpeningType } from './catalog.js';

/** How a door type opens. */
export type DoorOperation = 'swing' | 'double-swing' | 'bypass' | 'pocket' | 'barn' | 'bifold';
export const DOOR_OPERATION: Readonly<Partial<Record<OpeningType, DoorOperation>>> = {
  door: 'swing',
  doubleDoor: 'double-swing',
  frenchDoor: 'double-swing',
  slidingDoor: 'bypass',
  pocketDoor: 'pocket',
  barnDoor: 'barn',
  bifoldDoor: 'bifold',
};
export const DOOR_OPERATION_LABELS: Readonly<Record<DoorOperation, string>> = {
  swing: 'Hinged, one leaf',
  'double-swing': 'Hinged, two leaves',
  bypass: 'Sliding (bypass)',
  pocket: 'Slides into the wall',
  barn: 'Slides on a track on the wall face',
  bifold: 'Folding panels',
};

/** Leaf style. `glass`: none, the upper half, or the whole leaf inside its stiles and rails. */
export interface DoorStyleDef {
  label: string;
  glass: 'none' | 'half' | 'full';
}
export const DOOR_STYLES = {
  flush: { label: 'Flush', glass: 'none' },
  'two-panel': { label: 'Two-panel', glass: 'none' },
  shaker: { label: 'Shaker (one recessed panel)', glass: 'none' },
  'six-panel': { label: 'Six-panel', glass: 'none' },
  louvered: { label: 'Louvered', glass: 'none' },
  plank: { label: 'Plank (vertical boards)', glass: 'none' },
  'half-glass': { label: 'Half glass', glass: 'half' },
  'full-glass': { label: 'Full glass', glass: 'full' },
} as const satisfies Record<string, DoorStyleDef>;
export type DoorStyle = keyof typeof DOOR_STYLES;
export const DOOR_STYLE_IDS = Object.keys(DOOR_STYLES) as DoorStyle[];

/** How the leaf is finished; painted and stained leaves are finished on site (a takeoff line). */
export const DOOR_FINISHES = {
  painted: { label: 'Painted on site', onSite: true },
  stained: { label: 'Stained and clear-coated on site', onSite: true },
  prefinished: { label: 'Factory finished', onSite: false },
} as const satisfies Record<string, { label: string; onSite: boolean }>;
export type DoorFinish = keyof typeof DOOR_FINISHES;
export const DOOR_FINISH_IDS = Object.keys(DOOR_FINISHES) as DoorFinish[];

/**
 * Hinge side, or for sliding, pocket, barn and bifold doors the side the leaf opens towards:
 * 'start' is the opening's first end (a wall's x1, y1 end; a container side's lower offset).
 */
export type DoorHinge = 'start' | 'end';

/** Options stored on a door opening; every field is optional (type defaults apply). */
export interface DoorOptions {
  style?: DoorStyle;
  finish?: DoorFinish;
  /** leaf colour, #rrggbb */
  color?: string;
  hinge?: DoorHinge;
}

/** Leaf colours offered in the editor (any #rrggbb is accepted). */
export const DOOR_COLORS: readonly [string, string][] = [
  ['#92400e', 'Oak brown'],
  ['#5b3a1e', 'Walnut'],
  ['#c8a27a', 'Natural pine'],
  ['#f5f5f0', 'White'],
  ['#1f2937', 'Black'],
  ['#475569', 'Slate grey'],
  ['#1e3a5f', 'Navy'],
  ['#7f1d1d', 'Barn red'],
  ['#3f6212', 'Sage green'],
];

const DEFAULTS: Readonly<Record<DoorOperation, Required<DoorOptions>>> = {
  // hinged doors keep the timber look they had before door options existed
  swing: { style: 'two-panel', finish: 'stained', color: '#92400e', hinge: 'start' },
  'double-swing': { style: 'two-panel', finish: 'stained', color: '#92400e', hinge: 'start' },
  bypass: { style: 'full-glass', finish: 'prefinished', color: '#f5f5f0', hinge: 'start' },
  pocket: { style: 'shaker', finish: 'painted', color: '#f5f5f0', hinge: 'start' },
  barn: { style: 'plank', finish: 'stained', color: '#5b3a1e', hinge: 'start' },
  bifold: { style: 'louvered', finish: 'painted', color: '#f5f5f0', hinge: 'start' },
};

/** null for windows and for a cut-out, which is a way through without a door. */
export const doorOperation = (type: OpeningType): DoorOperation | null =>
  OPENING_DEFS[type]?.kind === 'door' && type !== 'cutout' ? (DOOR_OPERATION[type] ?? 'swing') : null;

/** A door's options with the type's defaults filled in; null for windows and cut-outs. */
export interface ResolvedDoor extends Required<DoorOptions> {
  operation: DoorOperation;
  /** which fields came from the type's defaults (not chosen in the design) */
  defaulted: (keyof DoorOptions)[];
}
export function resolveDoor(o: { type: OpeningType; door?: DoorOptions }): ResolvedDoor | null {
  const op = doorOperation(o.type);
  if (!op) return null;
  const d = DEFAULTS[op];
  const c = o.door ?? {};
  // the classic French door is a painted, fully glazed pair
  const def: Required<DoorOptions> =
    o.type === 'frenchDoor' ? { ...d, style: 'full-glass', finish: 'painted', color: '#f5f5f0' } : d;
  const defaulted = (['style', 'finish', 'color', 'hinge'] as const).filter((k) => c[k] === undefined);
  return {
    operation: op,
    style: c.style ?? def.style,
    finish: c.finish ?? def.finish,
    color: c.color ?? def.color,
    hinge: c.hinge ?? def.hinge,
    defaulted,
  };
}

/** Bifold panels for an opening width: 2 up to 36 in (914 mm, with 6 mm tolerance), else 4 (two pairs). */
export const bifoldPanelCount = (widthMm: number): 2 | 4 => (widthMm <= 920 ? 2 : 4);

/** Hinged leaves of a door type (0 for sliding, pocket and barn doors; bifold panels hinge to each other, not counted here). */
export function hingedLeaves(type: OpeningType): number {
  const op = doorOperation(type);
  return op === 'swing' ? 1 : op === 'double-swing' ? 2 : 0;
}
