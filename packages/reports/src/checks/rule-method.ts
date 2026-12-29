/**
 * How each code rule is looked at (directive 2026-12-27 part 2, section 14.5): what it applies to, how the drawing
 * is measured for it, and what the design has to have. Text of this program about its own work, not of a code; the
 * limits, sources and dates are in data/rules.
 */
import type { CodeRule } from './code.js';

export interface RuleMethod {
  applies: string;
  measured: string;
  /** parts of the design it reads */
  inputs: string;
}
const m = (applies: string, measured: string, inputs: string): RuleMethod => ({ applies, measured, inputs });
const ROOMS = 'Rooms people live in: living rooms, bedrooms and other rooms without a service use';
const SLEEP = 'Every room with a bed';
const STAIRS = 'Every flight between two floors';
export const RULE_METHOD: Readonly<Record<string, RuleMethod>> = {
  'room-area': m(`${ROOMS}, without the kitchen`, 'Floor between the finished walls', 'Walls, wall finishes, room uses'),
  'room-width': m(`${ROOMS}, without the kitchen`, 'Narrowest way through between the finished walls, furniture left out', 'Walls, wall finishes, room uses'),
  ceiling: m('Rooms people live in, and halls', 'Finished floor to finished ceiling, the lowest where containers differ; beams and ducts are not in it', 'Container heights, floor and ceiling finishes'),
  'ceiling-bath': m('Bathrooms and laundry rooms', 'Finished floor to finished ceiling, the lowest where containers differ', 'Container heights, floor and ceiling finishes'),
  'escape-count': m(SLEEP, 'Doors to the outside and windows of a kind that can open are counted', 'Beds, doors and windows'),
  'escape-area': m(SLEEP, 'Clear opening from the data sheet when entered; else the whole unit, where less than the limit is a certain shortfall and enough proves nothing', 'Beds, windows, the product'),
  'escape-size': m(SLEEP, 'Clear opening from the data sheet when entered, else the whole unit', 'Beds, windows, the product'),
  'escape-sill': m(SLEEP, 'Bottom of the unit above the floor; its opening part starts higher', 'Beds, windows, the product'),
  'exit-door': m('Side-hinged doors to the outside on the ground floor', 'Clear opening from the data sheet when entered, else the whole unit; the best door counts', 'Doors, the product'),
  hall: m('Hall rooms, and parts of open rooms used as a hall', 'Narrowest clear width past walls and furniture', 'Walls, finishes, furniture'),
  'stair-width': m(STAIRS, 'Width of the flight as drawn, handrails not taken off', 'Stairs'),
  'stair-riser': m(STAIRS, 'Floor to floor divided by the number of risers', 'Stairs, floor heights'),
  'stair-tread': m(STAIRS, 'Run of the flight divided by its risers, no nosing', 'Stairs'),
  'stair-head': m(STAIRS, 'Straight up from the edge of each step to what is drawn above it', 'Stairs, floors, decks and beams above'),
  'stair-landing': m(STAIRS, 'Free floor straight ahead at both ends over the width of the flight', 'Stairs, walls, furniture, decks'),
  handrail: m(STAIRS, 'Whether a handrail is entered for the flight; its height is shown, not compared', 'Stairs, the handrail entered'),
  guards: m('Decks above the ground floor', 'The height of the guard, when entered; the gaps in it and its strength are not looked at', 'Decks, the guard entered'),
  smoke: m('Every room with a bed, and every floor', 'Alarms in the room, and alarms outside bedrooms on the floor, are counted', 'Beds, alarms'),
  co: m(SLEEP, 'Straight distance from the room to the nearest alarm of its floor; asked for only when something burns fuel', 'Beds, alarms, the choice of electric or gas'),
  'toilet-side': m('Every toilet', 'From the middle of the toilet to the nearest wall or fixture at its side', 'Toilets, finished walls, fixtures'),
  'toilet-front': m('Every toilet', 'From the front edge to the nearest wall, fixture or closed door before it', 'Toilets, finished walls, fixtures'),
  shower: m('Every shower', 'Outside size of the shower in the library; the inside is smaller', 'Showers, the product'),
  fixtures: m('The home, and every room with a toilet', 'Toilets, bathroom basins and tubs or showers are counted; a kitchen sink never stands in for a basin', 'Fixtures'),
  'kitchen-sink': m('Kitchens', 'A sink in the room is looked for', 'Fixtures, room uses'),
  light: m('Rooms people live in', 'Glass from the data sheets when entered, else whole windows and glass doors, divided by the floor area', 'Windows, doors, the product'),
  air: m('Rooms people live in', 'Clear openings from the data sheets when entered, else whole doors and windows of a kind that can open, divided by the floor area', 'Windows, doors, the product'),
  'bath-air': m('Bathrooms', 'A fan in the room, or the area of windows that can open', 'Exhaust fans, windows'),
  exhaust: m('Bathroom fans and range hoods', 'Not measured: the rate comes from the product', 'The product'),
  heat: m('The home', 'Not measured: heating is sized by the trades', 'A load calculation'),
  'ibc-single': m('Homes of one container', 'Containers are counted', 'Containers'),
  'ibc-frame': m('Homes of one container', 'Walls with steel cut away are counted; whether a rail or post is touched is for the shop drawings', 'Openings, removed walls'),
  'ibc-half': m('Homes of one container', 'Width of all openings in one wall divided by its length, overlapping ones once', 'Openings, removed walls'),
  'ibc-four': m('Homes of one container', 'Longest stretch of one wall without an opening', 'Openings, removed walls'),
};

/** a limit in words, by the end of its name: “at least 7'-0"” is for the check, here only the number and its unit */
const UNITS: readonly (readonly [RegExp, string])[] = [[/Sqft$/, 'square feet'], [/Sqin$/, 'square inches'], [/In$/, 'inches'], [/Ft$/, 'feet'], [/Pct$/, 'percent'], [/Cfm$/, 'cubic feet per minute'], [/^degF$/, '°F'], [/^min$|^risers$/, '']];
export const unitOf = (param: string): string | null => UNITS.find(([re]) => re.test(param))?.[1] ?? null;
const NAMES: Readonly<Record<string, string>> = { gradeSqft: 'at ground level', withinFt: 'within', dropIn: 'from a drop of', risers: 'from risers:', bathCfm: 'bathroom', kitchenCfm: 'kitchen', degF: 'at' };
export const limitsOf = (r: Pick<CodeRule, 'params'>): string =>
  Object.entries(r.params).map(([k, v]) => `${NAMES[k] ?? (/^max/.test(k) ? 'at most' : 'at least')} ${v}${unitOf(k) ? ` ${unitOf(k)}` : ''}`).join(', ');
