/** Names of things inside a sentence, and with their number. */

/** A label as it is written within a sentence: small first letters, and GFCI, TV, CO, 240 V or Wi-Fi as they are. */
export const inText = (label: string): string => label.replace(/(^|[^\p{L}\p{N}-])(\p{Lu}\p{Ll}+)(?![\p{L}\p{N}]|-\p{Lu})/gu, (_, before: string, word: string) => before + word.toLowerCase()).replace(/^(An?)(?= )/, (a) => a.toLowerCase());

const IRREGULAR: Readonly<Record<string, string>> = { dining: 'dining sets', equipment: 'equipment' };
/** “1 GFCI outlet”, “3 three-way switches”, “2 wired connections, 240 V (water heater)”: the first noun is counted, and what follows it stays. */
export function counted(n: number, label: string): string {
  const said = inText(label);
  if (n === 1) return `1 ${said}`;
  // what stands after a comma, in brackets, or after a word such as “with” belongs to the noun before it
  const at = said.search(/,| \(| with | for | to | of | in | on | over /);
  const [head, rest] = at < 0 ? [said, ''] : [said.slice(0, at), said.slice(at)];
  const word = /[\p{L}-]+$/u.exec(head)?.[0];
  // no word to change, or one that says more than one already, such as shelves
  if (!word) return `${n} ${said}`;
  const more = IRREGULAR[word] ?? (/shelf$/.test(word) ? `${word.slice(0, -1)}ves` : /[^s]s$/.test(word) ? word : /(s|x|z|ch|sh)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`);
  return `${n} ${head.slice(0, head.length - word.length)}${more}${rest}`;
}
