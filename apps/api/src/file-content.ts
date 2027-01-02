/**
 * Whether a file is what it says it is (cost directive, section 78). The declared type decides how a browser treats a
 * download, so it has to agree with the first bytes. This is no search for viruses: files are kept as they come, sent
 * only as attachments, and never opened here.
 */
const starts = (b: Buffer, ...bytes: number[]) => bytes.every((x, i) => b[i] === x);
const has = (b: Buffer, s: string) => b.includes(s, 0, 'latin1');
/** names of the parts of an Office file stand uncompressed in the archive */
const office = (b: Buffer, folder: string) => starts(b, 0x50, 0x4b, 0x03, 0x04) && has(b, '[Content_Types].xml') && has(b, folder);

/** null when it agrees; else what is wrong, for the person who sends it */
export function contentProblem(mediaType: string, b: Buffer): string | null {
  const no = (what: string) => `The file is not ${what}: its content does not fit its type.`;
  switch (mediaType) {
    case 'application/pdf': return b.subarray(0, 1024).includes('%PDF-', 0, 'latin1') ? null : no('a PDF');
    case 'image/png': return starts(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? null : no('a PNG picture');
    case 'image/jpeg': return starts(b, 0xff, 0xd8, 0xff) ? null : no('a JPEG picture');
    case 'image/webp': return starts(b, 0x52, 0x49, 0x46, 0x46) && b.subarray(8, 12).toString('latin1') === 'WEBP' ? null : no('a WebP picture');
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
      const word = mediaType.includes('wordprocessing');
      if (!office(b, word ? 'word/' : 'xl/')) return no(word ? 'a Word document' : 'an Excel workbook');
      return has(b, 'vbaProject.bin') ? 'The file has macros in it. Save it without macros, or as a PDF.' : null;
    }
    case 'text/plain':
    case 'text/csv': {
      // a spreadsheet may write UTF-16, which begins with a mark and is full of zeros
      const wide = starts(b, 0xff, 0xfe) || starts(b, 0xfe, 0xff);
      return wide || !b.includes(0) ? null : no('a text');
    }
    // says nothing of its content, and a browser only keeps it: drawings of CAD programs come so
    case 'application/octet-stream': return null;
    // a type that is allowed elsewhere and unknown here is not let through by that
    default: return no('of a type that can be checked');
  }
}
