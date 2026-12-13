import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

declare const __C3_VERSION__: string | undefined;

/** Backend version: set at build time; read from release.json when running from source. */
export function apiVersion(): string {
  if (typeof __C3_VERSION__ === 'string') return __C3_VERSION__;
  try {
    return (JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../release.json'), 'utf8')) as { version: string }).version;
  } catch {
    return '0.0.0-unknown';
  }
}
