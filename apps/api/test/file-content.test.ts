/** A stored file is what it says it is (cost directive, section 78). */
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { contentProblem } from '../src/file-content.js';
import { FILE_TYPES } from '../src/routes/projects.js';

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const zip = (...names: string[]) => Buffer.from(zipSync(Object.fromEntries(names.map((n) => [n, strToU8('<x/>')]))));
const good: Record<string, Buffer> = {
  'application/pdf': Buffer.from('%PDF-1.7\n'),
  'image/png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]),
  'image/jpeg': Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  'image/webp': Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'),
  'text/plain': Buffer.from('Load calculation, 3 rooms'),
  'text/csv': Buffer.from('a,b\n1,2\n'),
  [WORD]: zip('[Content_Types].xml', 'word/document.xml'),
  [EXCEL]: zip('[Content_Types].xml', 'xl/workbook.xml'),
};
describe('the content of a file', () => {
  it.each(FILE_TYPES.filter((t) => t !== 'application/octet-stream'))('%s: its own content passes, every other kind of it does not', (type) => {
    expect(contentProblem(type, good[type]!)).toBeNull();
    for (const [other, b] of Object.entries(good)) {
      // a text says nothing of itself: any file without zeros could be one
      if (other === type || type.startsWith('text/')) continue;
      expect(contentProblem(type, b), `${other} as ${type}`).not.toBeNull();
    }
  });
  it('every type that can be sent is known here', () => { for (const t of FILE_TYPES) expect(contentProblem(t, good[t] ?? Buffer.from('x')), t).toBeNull(); expect(contentProblem('text/html', Buffer.from('<p>'))).not.toBeNull(); });
  it('a program is no text, and a spreadsheet’s wide text is one', () => {
    expect(contentProblem('text/plain', Buffer.from([0x4d, 0x5a, 0x90, 0x00]))).not.toBeNull();
    expect(contentProblem('text/csv', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('a,b', 'utf16le')]))).toBeNull();
  });
  it('macros are not taken', () => expect(contentProblem(EXCEL, zip('[Content_Types].xml', 'xl/workbook.xml', 'xl/vbaProject.bin'))).toMatch(/macros/));
  it('an empty or cut file passes as nothing but text', () => { for (const t of FILE_TYPES) if (!/^text|octet/.test(t)) expect(contentProblem(t, Buffer.alloc(3))).not.toBeNull(); });
});
