/**
 * Auto-escaping HTML templates for the legacy UI (fix for audit finding S-1).
 *
 *   setHtml(el, html`<b>${untrusted}</b>`)
 *
 * Every interpolated value is escaped unless it is itself a SafeHtml produced by
 * `html` (so templates compose). Arrays are joined. null/undefined/false render
 * as empty. ESLint (no-unsanitized) only allows innerHTML via this tag.
 */
export class SafeHtml {
  readonly #s: string;
  constructor(s: string) {
    this.#s = s;
  }
  toString(): string {
    return this.#s;
  }
}

const ESC: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

export function escapeHtml(v: unknown): string {
  return String(v).replace(/[&<>"'`]/g, (c) => ESC[c]!);
}

function render(v: unknown): string {
  if (v instanceof SafeHtml) return v.toString();
  if (Array.isArray(v)) return v.map(render).join('');
  if (v === null || v === undefined || v === false) return '';
  return escapeHtml(v);
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings[0] ?? '';
  values.forEach((v, i) => (out += render(v) + (strings[i + 1] ?? '')));
  return new SafeHtml(out);
}

export function setHtml(el: Element, content: SafeHtml): void {
  if (!(content instanceof SafeHtml)) throw new TypeError('setHtml requires html`` content');
  // eslint-disable-next-line no-unsanitized/property -- the single audited sink; content is escaped by html``
  el.innerHTML = content.toString();
}
