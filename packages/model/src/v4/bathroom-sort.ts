/**
 * What a bathroom is, by what stands in it. Full: a toilet and a bathtub or a shower. Half: a toilet and nowhere to
 * wash oneself. A place to wash without a toilet is a bath of its own. In listings a room with a shower and no bathtub
 * is often called three-quarter: it is named so beside the count, and counts as full.
 */
export type BathroomSort = 'full' | 'shower' | 'half' | 'bath' | 'unknown';
export function bathroomSort(types: readonly string[]): BathroomSort {
  const has = (r: RegExp) => types.some((t) => r.test(t));
  const [toilet, tub, shower] = [has(/^toilet/i), has(/^(bathtub|tub)/i), has(/^shower/i)];
  if (!toilet) return tub || shower ? 'bath' : 'unknown';
  return tub ? 'full' : shower ? 'shower' : 'half';
}
/** “2 full (1 with a shower only), 1 half” */
export function bathroomCount(sorts: readonly BathroomSort[]): string {
  const n = (...k: BathroomSort[]) => sorts.filter((s) => k.includes(s)).length;
  const [full, shower] = [n('full', 'shower'), n('shower')];
  return [
    full ? `${full} full${shower && shower < full ? ` (${shower} with a shower only)` : shower ? ` (${shower === 1 ? '' : 'each '}with a shower, no bathtub)` : ''}` : '',
    n('half') ? `${n('half')} half` : '',
    n('bath') ? `${n('bath')} without a toilet` : '',
    n('unknown') ? `${n('unknown')} without fixtures` : '',
  ].filter(Boolean).join(', ');
}
