/** What may be left in a finished home the program made, each with the reason: nothing else may. */
/** what may be left in a home the program made, and why it cannot be avoided there */
export const MAY_STAY: Readonly<Record<string, string>> = {
  'trades.drain-and-foundation': 'no foundation is chosen yet: where the supports go is an assumption, and the drain is routed when they are known',
  'rooms.toilets-for-bedrooms': 'as many bathrooms as were asked for: the owner is told',
};
/** electric or gas is the owner's choice: the water heater alone may wait for it, nothing else may be without a circuit */
export const waits = (x: { rule: string; text: string; severity: string }) => x.rule === 'electrical.no-circuit' && x.severity === 'missing' && /water heater/i.test(x.text);
/** single homes with something of their own */
export const OWN: Readonly<Record<string, readonly string[]>> = {
  // drawn to show an upper box that reaches out over nothing: an engineer has to design the frame, and the check keeps saying so
  cantilever: ['structure.support.none'],
  'cantilever-studio': ['structure.support.none'],
  // whether its door is level with the ground depends on the heights of the owner's site
  'wheelchair-home': ['accessible.entry'],
  // more floors or living rooms than the rooms asked for can fill: nothing is put there to hide it, the owner is told
  'mixed 11': ['rooms.large-and-nearly-empty'],
  '{"storeys":3,"bedrooms":2}': ['rooms.large-and-nearly-empty'],
  // the kitchen stands under the line of a removed wall, and its island dishwasher is wired through the floor
  'great-room-spa': ['hvac.no-hood', 'electrical.appliance', 'trades.duct-and-beam-line'],
};

export const mayStay = (name: string, x: { rule: string; text: string; severity: string }): boolean => !!MAY_STAY[x.rule] || waits(x) || !!OWN[name]?.includes(x.rule);
