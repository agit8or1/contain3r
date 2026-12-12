/** Sortable, collision-resistant ids (ULID-style: 10 chars time + 16 chars randomness, Crockford base32). */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
  return b;
}

let lastTime = 0;
let lastRand: number[] = [];

export function newId(now: number = Date.now()): string {
  let t = now;
  let time = '';
  for (let i = 0; i < 10; i++) {
    time = ALPHABET[t % 32]! + time;
    t = Math.floor(t / 32);
  }
  let rand: number[];
  if (now === lastTime && lastRand.length) {
    // monotonic within the same millisecond
    rand = [...lastRand];
    for (let i = rand.length - 1; i >= 0; i--) {
      if (rand[i]! < 31) {
        rand[i]!++;
        break;
      }
      rand[i] = 0;
    }
  } else {
    rand = Array.from(randomBytes(16), (b) => b % 32);
  }
  lastTime = now;
  lastRand = rand;
  return time + rand.map((r) => ALPHABET[r]).join('');
}

export const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
