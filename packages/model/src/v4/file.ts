/** Reading and writing design files of any supported format. */
import { importDesign } from '../legacy/import.js';
import { legacyToV4 } from './legacy.js';
import { V4_LIMITS, validateDesign, type Issue } from './schema.js';
import { SCHEMA_ID, type Design } from './types.js';

export type FileFormat = 'contain3r-v4' | 'legacy-v2' | 'legacy-v3';
export type ParseResult =
  | { ok: true; design: Design; issues: Issue[]; format: FileFormat }
  | { ok: false; issues: Issue[] };

export function parseDesignFile(text: string, opts: { fileName?: string } = {}): ParseResult {
  const fail = (message: string): ParseResult => ({ ok: false, issues: [{ level: 'error', path: '', message }] });
  if (text.length > V4_LIMITS.maxBytes) return fail(`file is larger than ${V4_LIMITS.maxBytes / 1048576} MB`);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('not valid JSON');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('not a design file (expected a JSON object)');
  const root = raw as Record<string, unknown>;
  if (root.schema === SCHEMA_ID) {
    const r = validateDesign(root);
    return r.ok ? { ...r, format: 'contain3r-v4' } : r;
  }
  if ('floors' in root) {
    const r = importDesign(root);
    if (!r.ok) return { ok: false, issues: r.issues };
    const version = root.version === 3 ? 3 : 2;
    const baseName = opts.fileName?.replace(/\.[^.]+$/, '').slice(0, 120);
    const design = legacyToV4(r.design, { sourceVersion: version, ...(baseName ? { name: baseName } : {}) });
    return { ok: true, design, issues: r.issues, format: version === 3 ? 'legacy-v3' : 'legacy-v2' };
  }
  return fail('not a Contain3r or Oasis Container Home Studio design');
}

export function serializeDesignV4(d: Design): string {
  return JSON.stringify(d);
}
