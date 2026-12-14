/**
 * Outbound HTTP for user-supplied URLs (product pages, data sheets), safe against SSRF.
 *
 * - Only http and https, only ports 80 and 443 (no credentials in the URL).
 * - Every host name is resolved here and EVERY address is checked: loopback, private, link-local
 *   (including cloud metadata 169.254.169.254), carrier-grade NAT, multicast, reserved, unique-
 *   local and IPv4-mapped IPv6 ranges are refused.
 * - The connection is pinned to the checked address (custom `lookup`), so a second DNS answer
 *   cannot point it somewhere else (DNS rebinding). TLS still verifies the original host name.
 * - Redirects are followed manually (at most `maxRedirects`), each target checked the same way;
 *   https → http downgrades are refused.
 * - Response size and total time are capped; the body is read as a stream and cut at the cap.
 * - Content types are allow-listed by the caller.
 */
import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { createHash } from 'node:crypto';

export class FetchRefused extends Error {
  constructor(
    message: string,
    readonly code: 'scheme' | 'port' | 'credentials' | 'address' | 'dns' | 'redirect' | 'size' | 'timeout' | 'status' | 'type' | 'robots' | 'network',
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------ address classification */

function v4ToInt(ip: string): number {
  return ip.split('.').reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
}
const V4_BLOCKS: [string, number, string][] = [
  ['0.0.0.0', 8, 'this network'],
  ['10.0.0.0', 8, 'private'],
  ['100.64.0.0', 10, 'carrier-grade NAT'],
  ['127.0.0.0', 8, 'loopback'],
  ['169.254.0.0', 16, 'link-local (cloud metadata)'],
  ['172.16.0.0', 12, 'private'],
  ['192.0.0.0', 24, 'IETF protocol assignments'],
  ['192.0.2.0', 24, 'documentation'],
  ['192.88.99.0', 24, '6to4 relay'],
  ['192.168.0.0', 16, 'private'],
  ['198.18.0.0', 15, 'benchmarking'],
  ['198.51.100.0', 24, 'documentation'],
  ['203.0.113.0', 24, 'documentation'],
  ['224.0.0.0', 4, 'multicast'],
  ['240.0.0.0', 4, 'reserved'],
];
const V4_PARSED = V4_BLOCKS.map(([net, bits, why]) => ({ net: v4ToInt(net), mask: bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0, why }));

function expandV6(ip: string): number[] | null {
  let s = ip.toLowerCase().split('%')[0]!;
  // embedded IPv4 (::ffff:1.2.3.4)
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (v4) {
    const n = v4ToInt(v4[1]!);
    s = s.slice(0, -v4[1]!.length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const [head, tail] = s.split('::') as [string, string | undefined];
  const h = head ? head.split(':') : [];
  const t = tail !== undefined ? (tail ? tail.split(':') : []) : [];
  if (tail === undefined && h.length !== 8) return null;
  const fill = 8 - h.length - t.length;
  if (fill < 0) return null;
  const parts = [...h, ...Array(tail === undefined ? 0 : fill).fill('0'), ...t].map((x) => parseInt(x, 16));
  return parts.length === 8 && parts.every((x) => Number.isInteger(x) && x >= 0 && x <= 0xffff) ? parts : null;
}

/** Why an address must not be contacted, or null when it is a public unicast address. */
export function blockedReason(ip: string): string | null {
  const fam = isIP(ip);
  if (fam === 4) {
    const n = v4ToInt(ip);
    for (const b of V4_PARSED) if (((n & b.mask) >>> 0) === b.net) return b.why;
    return null;
  }
  if (fam === 6) {
    const p = expandV6(ip);
    if (!p) return 'unparseable IPv6 address';
    if (p.every((x) => x === 0)) return 'unspecified';
    if (p.slice(0, 7).every((x) => x === 0) && p[7] === 1) return 'loopback';
    // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judge the IPv4 address
    if (p.slice(0, 5).every((x) => x === 0) && (p[5] === 0xffff || p[5] === 0)) {
      const v4 = `${p[6]! >> 8}.${p[6]! & 255}.${p[7]! >> 8}.${p[7]! & 255}`;
      return blockedReason(v4) ?? (p[5] === 0 ? 'IPv4-compatible IPv6' : null);
    }
    if (p[0] === 0x64 && p[1] === 0xff9b) return 'NAT64';
    if ((p[0]! & 0xfe00) === 0xfc00) return 'unique local';
    if ((p[0]! & 0xffc0) === 0xfe80) return 'link-local';
    if ((p[0]! & 0xffc0) === 0xfec0) return 'site-local';
    if ((p[0]! & 0xff00) === 0xff00) return 'multicast';
    if (p[0] === 0x2001 && p[1] === 0x0db8) return 'documentation';
    if (p[0] === 0x2002) return '6to4';
    if (p[0] === 0x2001 && p[1]! < 0x200) return 'IETF special purpose';
    return null;
  }
  return 'not an IP address';
}

/* ------------------------------------------------------------------ fetch */

export interface SafeFetchOptions {
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  /** allowed media types (lower case, without parameters) */
  accept?: string[];
  userAgent?: string;
  /** TEST ONLY: replace the address check (never set in production code) */
  checkAddress?: (ip: string) => string | null;
  /** TEST ONLY: allow other ports (never set in production code) */
  allowPorts?: number[];
}

export interface SafeFetchResult {
  url: string;
  finalUrl: string;
  status: number;
  contentType: string;
  bytes: number;
  sha256: string;
  body: Buffer;
  address: string;
  redirects: string[];
  fetchedAt: string;
}

export const DEFAULT_UA = 'Contain3r-product-import/1.0 (self-hosted; one user-requested page; honours robots.txt)';

async function resolveChecked(host: string, check: (ip: string) => string | null): Promise<{ address: string; family: 4 | 6 }> {
  const literal = host.replace(/^\[|\]$/g, '');
  const answers = isIP(literal) ? [{ address: literal, family: isIP(literal) as 4 | 6 }] : await dnsLookup(literal, { all: true, verbatim: true }).catch(() => []);
  if (!answers.length) throw new FetchRefused(`The name ${host} could not be resolved.`, 'dns');
  for (const a of answers) {
    const why = check(a.address);
    if (why) throw new FetchRefused(`${host} resolves to a ${why} address; only public internet addresses can be fetched.`, 'address');
  }
  return answers[0] as { address: string; family: 4 | 6 };
}

function checkUrl(raw: string, allowPorts: number[]): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new FetchRefused('That is not a valid web address.', 'scheme');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new FetchRefused('Only http and https addresses can be fetched.', 'scheme');
  if (u.username || u.password) throw new FetchRefused('Addresses with a user name or password are not fetched.', 'credentials');
  const port = u.port ? Number(u.port) : u.protocol === 'https:' ? 443 : 80;
  if (![80, 443, ...allowPorts].includes(port)) throw new FetchRefused(`Port ${port} is not allowed (only 80 and 443).`, 'port');
  return u;
}

function once(u: URL, pinned: { address: string; family: 4 | 6 }, opts: Required<Pick<SafeFetchOptions, 'timeoutMs' | 'userAgent'>>, deadline: number) {
  return new Promise<IncomingMessage>((resolve, reject) => {
    const lookup: LookupFunction = (_h, o, cb) => {
      if (typeof o === 'object' && o && (o as { all?: boolean }).all) (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [pinned]);
      else cb(null, pinned.address, pinned.family);
    };
    const req = (u.protocol === 'https:' ? httpsRequest : httpRequest)(
      u,
      {
        method: 'GET',
        lookup,
        headers: { 'user-agent': opts.userAgent, accept: 'text/html,application/xhtml+xml,application/json;q=0.9,text/plain;q=0.5', 'accept-encoding': 'identity' },
        timeout: Math.max(1, deadline - Date.now()),
      },
      resolve,
    );
    req.on('timeout', () => req.destroy(new FetchRefused('The page took too long to respond.', 'timeout')));
    req.on('error', (e) => reject(e instanceof FetchRefused ? e : new FetchRefused(`The page could not be fetched (${(e as NodeJS.ErrnoException).code ?? e.message}).`, 'network')));
    req.end();
  });
}

export async function safeFetch(raw: string, o: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const maxBytes = o.maxBytes ?? 3 * 1024 * 1024;
  const timeoutMs = o.timeoutMs ?? 10_000;
  const maxRedirects = o.maxRedirects ?? 3;
  const check = o.checkAddress ?? blockedReason;
  const allowPorts = o.allowPorts ?? [];
  const userAgent = o.userAgent ?? DEFAULT_UA;
  const deadline = Date.now() + timeoutMs;
  const redirects: string[] = [];
  let u = checkUrl(raw, allowPorts);
  for (let hop = 0; ; hop++) {
    const pinned = await resolveChecked(u.hostname, check);
    if (Date.now() > deadline) throw new FetchRefused('The page took too long to respond.', 'timeout');
    const res = await once(u, pinned, { timeoutMs, userAgent }, deadline);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      if (hop >= maxRedirects) throw new FetchRefused(`Too many redirects (more than ${maxRedirects}).`, 'redirect');
      const next = checkUrl(new URL(res.headers.location, u).toString(), allowPorts);
      if (u.protocol === 'https:' && next.protocol === 'http:') throw new FetchRefused('A redirect from https to http was refused.', 'redirect');
      redirects.push(next.toString());
      u = next;
      continue;
    }
    const contentType = String(res.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
    if (status < 200 || status >= 300) {
      res.resume();
      throw new FetchRefused(`The site answered with status ${status}.`, 'status');
    }
    if (o.accept && !o.accept.includes(contentType)) {
      res.resume();
      throw new FetchRefused(`Unsupported content type “${contentType || 'none'}”.`, 'type');
    }
    const declared = Number(res.headers['content-length'] ?? 0);
    if (declared > maxBytes) {
      res.destroy();
      throw new FetchRefused(`The page is larger than ${Math.round(maxBytes / 1024)} KiB.`, 'size');
    }
    const chunks: Buffer[] = [];
    let bytes = 0;
    const timer = setTimeout(() => res.destroy(new FetchRefused('The page took too long to download.', 'timeout')), Math.max(1, deadline - Date.now()));
    try {
      for await (const c of res) {
        bytes += (c as Buffer).length;
        if (bytes > maxBytes) {
          res.destroy();
          throw new FetchRefused(`The page is larger than ${Math.round(maxBytes / 1024)} KiB.`, 'size');
        }
        chunks.push(c as Buffer);
      }
    } catch (e) {
      throw e instanceof FetchRefused ? e : new FetchRefused('The download was interrupted.', 'network');
    } finally {
      clearTimeout(timer);
    }
    const body = Buffer.concat(chunks);
    return {
      url: raw,
      finalUrl: u.toString(),
      status,
      contentType,
      bytes,
      sha256: createHash('sha256').update(body).digest('hex'),
      body,
      address: pinned.address,
      redirects,
      fetchedAt: new Date().toISOString(),
    };
  }
}

/* ------------------------------------------------------------------ robots.txt */

/** Minimal robots.txt check for one path: the most specific Allow/Disallow for our agent or *. */
export function robotsAllows(robots: string, path: string, agent = 'contain3r'): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*(?:#.*)?$/.exec(line);
    if (!m) continue;
    const k = m[1]!.toLowerCase();
    const v = m[2]!;
    if (k === 'user-agent') {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(v.toLowerCase());
      lastWasAgent = true;
    } else if ((k === 'allow' || k === 'disallow') && cur) {
      lastWasAgent = false;
      if (v || k === 'allow') cur.rules.push({ allow: k === 'allow', path: v });
    } else lastWasAgent = false;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.toLowerCase().includes(a)));
  const use = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  let best: { allow: boolean; len: number } | null = null;
  for (const g of use)
    for (const r of g.rules) {
      const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
      if (r.path && re.test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { allow: r.allow, len: r.path.length };
    }
  return best ? best.allow : true;
}
