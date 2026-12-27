import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { escapeHtml, html, SafeHtml, setHtml } from '../src/index.js';

describe('html`` escaping', () => {
  it('escapes interpolated values', () => {
    expect(String(html`<input value="${'"><img src=x onerror=alert(1)>'}">`)).toBe(
      '<input value="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;">',
    );
  });
  it('composes nested templates and arrays without double escaping', () => {
    const rows = ['<a>', 'b&c'].map((s) => html`<li>${s}</li>`);
    expect(String(html`<ul>${rows}</ul>`)).toBe('<ul><li>&lt;a&gt;</li><li>b&amp;c</li></ul>');
  });
  it('renders null/undefined/false as empty, numbers as text', () => {
    expect(String(html`${null}${undefined}${false}${0}${1.5}`)).toBe('01.5');
  });
  it('escaped output never contains a raw markup character from the input', async () => {
    await fc.assert(
      fc.property(
        fc.string(),
        (s) => !/[<>"'`]/.test(escapeHtml(s)) && !/&(?!amp;|lt;|gt;|quot;|#39;|#96;)/.test(escapeHtml(s)),
      ),
      { numRuns: 2000 },
    );
  });
});

describe('setHtml', () => {
  it('only accepts SafeHtml', () => {
    const el = { innerHTML: '' } as unknown as Element;
    setHtml(el, html`<b>${'<i>'}</b>`);
    expect((el as unknown as { innerHTML: string }).innerHTML).toBe('<b>&lt;i&gt;</b>');
    expect(() => setHtml(el, '<b>' as unknown as SafeHtml)).toThrow(TypeError);
  });
});
