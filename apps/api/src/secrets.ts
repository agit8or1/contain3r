/**
 * Secrets: random tokens, hashing, and AES-256-GCM encryption of supplier credentials with a key
 * file kept outside the database and web directory (ADR 0021). The database stores only
 * ciphertext, IV, tag and key id; plaintext is never returned by the API.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
export const token = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const newId = (prefix: string) => `${prefix}_${randomBytes(12).toString('base64url')}`;
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface Sealed {
  ciphertext: Buffer;
  iv: Buffer;
  tag: Buffer;
  keyId: string;
}

export class CredentialVault {
  private key: Buffer;
  readonly keyId: string;
  constructor(secretsDir: string) {
    const file = join(secretsDir, 'credentials.key');
    if (!existsSync(file)) {
      mkdirSync(secretsDir, { recursive: true, mode: 0o700 });
      writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600, flag: 'wx' });
    }
    chmodSync(file, 0o600);
    this.key = Buffer.from(readFileSync(file, 'utf8').trim(), 'base64');
    if (this.key.length !== 32) throw new Error('credentials.key must hold 32 random bytes (base64)');
    this.keyId = sha256(this.key).slice(0, 12);
  }
  seal(plaintext: string, aad: string): Sealed {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.key, iv);
    c.setAAD(Buffer.from(aad));
    const ciphertext = Buffer.concat([c.update(plaintext, 'utf8'), c.final()]);
    return { ciphertext, iv, tag: c.getAuthTag(), keyId: this.keyId };
  }
  /** `aad` binds the ciphertext to its row (integration id + name): a copied value will not decrypt elsewhere */
  open(s: Sealed, aad: string): string {
    if (s.keyId !== this.keyId) throw new Error('credential was sealed with a different key');
    const d = createDecipheriv('aes-256-gcm', this.key, s.iv);
    d.setAAD(Buffer.from(aad));
    d.setAuthTag(s.tag);
    return Buffer.concat([d.update(s.ciphertext), d.final()]).toString('utf8');
  }
}
