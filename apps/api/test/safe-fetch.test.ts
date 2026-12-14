/**
 * SSRF protection for user-supplied URLs: address classification (IPv4, IPv6, mapped forms,
 * metadata), scheme/port/credential rules, redirect checks, size and time caps, content types,
 * robots.txt. Network tests use a local server with a TEST-ONLY address check that allows only
 * 127.0.0.1; the default check refuses it, which is tested first.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FetchRefused, blockedReason, robotsAllows, safeFetch } from '../src/safe-fetch.js';

describe('address classification', () => {
  it.each([
    ['127.0.0.1', 'loopback'],
    ['10.1.2.3', 'private'],
    ['172.16.0.1', 'private'],
    ['172.31.255.255', 'private'],
    ['192.168.1.10', 'private'],
    ['169.254.169.254', 'link-local (cloud metadata)'],
    ['100.64.0.1', 'carrier-grade NAT'],
    ['0.0.0.0', 'this network'],
    ['224.0.0.1', 'multicast'],
    ['255.255.255.255', 'reserved'],
    ['::1', 'loopback'],
    ['::', 'unspecified'],
    ['fd00::1', 'unique local'],
    ['fe80::1', 'link-local'],
    ['ff02::1', 'multicast'],
    ['::ffff:127.0.0.1', 'loopback'],
    ['::ffff:169.254.169.254', 'link-local (cloud metadata)'],
    ['::ffff:7f00:1', 'loopback'],
    ['64:ff9b::a9fe:a9fe', 'NAT64'],
    ['2001:db8::1', 'documentation'],
  ])('%s is refused (%s)', (ip, why) => expect(blockedReason(ip)).toBe(why));

  it.each(['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8'])('%s is public', (ip) => expect(blockedReason(ip)).toBeNull());
});

describe('URL rules (no network)', () => {
  const refused = async (url: string, code: string) => {
    const e = await safeFetch(url).catch((x) => x);
    expect(e).toBeInstanceOf(FetchRefused);
    expect((e as FetchRefused).code).toBe(code);
  };
  it('only http and https, ports 80 and 443, no credentials', async () => {
    await refused('file:///etc/passwd', 'scheme');
    await refused('ftp://example.com/x', 'scheme');
    await refused('gopher://example.com/', 'scheme');
    await refused('not a url', 'scheme');
    await refused('http://example.com:8080/', 'port');
    await refused('http://user:pass@example.com/', 'credentials');
  });
  it('literal private, loopback and metadata addresses are refused before connecting', async () => {
    await refused('http://127.0.0.1/', 'address');
    await refused('http://[::1]/', 'address');
    await refused('http://169.254.169.254/latest/meta-data/', 'address');
    await refused('http://[::ffff:169.254.169.254]/', 'address');
    await refused('http://10.0.0.1/', 'address');
  });
  it('names resolving to loopback are refused (localhost)', async () => {
    await refused('http://localhost/', 'address');
  });
});

describe('fetching (local test server, test-only address check)', () => {
  let server: Server;
  let port = 0;
  let base = '';
  beforeAll(async () => {
    server = createServer((req, res) => {
      const u = new URL(req.url!, 'http://x');
      if (u.pathname === '/ok') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<html><title>ok</title></html>');
      } else if (u.pathname === '/big') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('x'.repeat(5000));
      } else if (u.pathname === '/declared-big') {
        res.writeHead(200, { 'content-type': 'text/html', 'content-length': '999999999' });
        res.end('x');
      } else if (u.pathname === '/slow') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.write('a');
        setTimeout(() => res.end('b'), 2000);
      } else if (u.pathname === '/to-metadata') {
        res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' });
        res.end();
      } else if (u.pathname === '/to-ok') {
        res.writeHead(301, { location: '/ok' });
        res.end();
      } else if (u.pathname === '/loop') {
        res.writeHead(302, { location: '/loop' });
        res.end();
      } else if (u.pathname === '/binary') {
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        res.end('MZ');
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    port = (server.address() as AddressInfo).port;
    base = `http://127.0.0.1:${port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));
  const opts = () => ({ allowPorts: [port], checkAddress: (ip: string) => (ip === '127.0.0.1' ? null : blockedReason(ip)), accept: ['text/html'] });

  it('the default check refuses the local server even with the port allowed', async () => {
    const e = await safeFetch(`${base}/ok`, { allowPorts: [port] }).catch((x) => x);
    expect((e as FetchRefused).code).toBe('address');
  });
  it('fetches a page and reports what it fetched', async () => {
    const r = await safeFetch(`${base}/ok`, opts());
    expect(r.status).toBe(200);
    expect(r.contentType).toBe('text/html');
    expect(r.body.toString()).toContain('<title>ok</title>');
    expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.address).toBe('127.0.0.1');
  });
  it('follows a redirect only to an allowed address, and only a few times', async () => {
    expect((await safeFetch(`${base}/to-ok`, opts())).finalUrl).toBe(`${base}/ok`);
    expect(((await safeFetch(`${base}/to-metadata`, opts()).catch((x) => x)) as FetchRefused).code).toBe('address');
    expect(((await safeFetch(`${base}/loop`, opts()).catch((x) => x)) as FetchRefused).code).toBe('redirect');
  });
  it('caps size (declared and streamed), time and content type', async () => {
    expect(((await safeFetch(`${base}/big`, { ...opts(), maxBytes: 1000 }).catch((x) => x)) as FetchRefused).code).toBe('size');
    expect(((await safeFetch(`${base}/declared-big`, { ...opts(), maxBytes: 1000 }).catch((x) => x)) as FetchRefused).code).toBe('size');
    expect(((await safeFetch(`${base}/slow`, { ...opts(), timeoutMs: 500 }).catch((x) => x)) as FetchRefused).code).toBe('timeout');
    expect(((await safeFetch(`${base}/binary`, opts()).catch((x) => x)) as FetchRefused).code).toBe('type');
    expect(((await safeFetch(`${base}/missing`, opts()).catch((x) => x)) as FetchRefused).code).toBe('status');
  });
});

describe('robots.txt', () => {
  const robots = ['User-agent: *', 'Disallow: /checkout', 'Disallow: /search*', 'Allow: /search/help', '', 'User-agent: BadBot', 'Disallow: /'].join('\n');
  it('applies the most specific rule for our agent or *', () => {
    expect(robotsAllows(robots, '/p/product-123')).toBe(true);
    expect(robotsAllows(robots, '/checkout/cart')).toBe(false);
    expect(robotsAllows(robots, '/search?q=door')).toBe(false);
    expect(robotsAllows(robots, '/search/help')).toBe(true);
    expect(robotsAllows('User-agent: *\nDisallow: /', '/anything')).toBe(false);
    expect(robotsAllows('User-agent: contain3r\nDisallow: /\n\nUser-agent: *\nAllow: /', '/x')).toBe(false);
    expect(robotsAllows('', '/x')).toBe(true);
  });
});
