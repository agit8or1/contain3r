import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { UNITS, UNIT_KEYS, clean, convert, dimensionOf, isStale, toBase, verificationSchema, weakestLevel, LEVEL_LABEL } from '../src/index.js';
import { NOW, ver } from './fixtures.js';

describe('units', () => {
  it('uses exact definitional factors', () => {
    expect(convert(1, 'in', 'mm')).toBe(25.4);
    expect(convert(1, 'sq', 'sf')).toBeCloseTo(100, 12);
    expect(convert(1, 'cy', 'cf')).toBeCloseTo(27, 12);
    expect(convert(1, 'gal', 'in3')).toBeCloseTo(231, 9);
    expect(convert(1, 'bf', 'in3')).toBeCloseTo(144, 9);
    expect(convert(1, 'lb', 'g')).toBe(453.59237);
    expect(convert(1, 'ton', 'lb')).toBeCloseTo(2000, 9);
    expect(convert(3, 'dz', 'ea')).toBe(36);
    expect(convert(5, 'ft', 'ft')).toBe(5);
  });
  it('never converts across dimensions', () => {
    expect(convert(1, 'sf', 'ft')).toBeNull();
    expect(convert(1, 'ea', 'lb')).toBeNull();
  });
  it('round-trips every same-dimension pair', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...UNIT_KEYS), fc.constantFrom(...UNIT_KEYS), fc.double({ min: -1e6, max: 1e6, noNaN: true }), (a, b, v) => {
        const there = convert(v, a, b);
        if (dimensionOf(a) !== dimensionOf(b)) return there === null;
        return Math.abs(convert(there!, b, a)! - v) <= 1e-9 * Math.max(1, Math.abs(v));
      }),
    );
  });
  it('base values and cleaning', () => {
    expect(toBase({ value: 2, unit: 'ft' })).toBeCloseTo(609.6, 9);
    expect(clean(14.9999999999)).toBe(15);
    expect(Object.is(clean(-0), 0)).toBe(true);
    expect(UNITS.sq.label).toMatch(/100/);
  });
});

describe('verification levels (ADR 0019)', () => {
  it('accepts properly evidenced verified data', () => {
    expect(verificationSchema.safeParse(ver()).success).toBe(true);
    expect(verificationSchema.safeParse(ver('verified-supplier', 'supplier-listing')).success).toBe(true);
    expect(verificationSchema.safeParse(ver('imported', 'catalog-import')).success).toBe(true);
    expect(verificationSchema.safeParse(ver('user', 'user')).success).toBe(true);
    expect(verificationSchema.safeParse(ver('ai-suggested', 'ai')).success).toBe(true);
  });
  it('AI-sourced data can never be verified or imported', () => {
    for (const level of ['verified-manufacturer', 'verified-supplier', 'imported', 'user', 'unverified'] as const) {
      const r = verificationSchema.safeParse({ ...ver(level, 'ai'), verifiedBy: 'x', lastVerifiedAt: '2026-12-01T00:00:00Z' });
      expect(r.success, level).toBe(false);
    }
  });
  it('verified levels need matching sources, a verifier and a date', () => {
    expect(verificationSchema.safeParse(ver('verified-manufacturer', 'supplier-listing')).success).toBe(false);
    expect(verificationSchema.safeParse({ level: 'verified-supplier', source: { kind: 'supplier-feed', ref: 'x' } }).success).toBe(false);
    expect(verificationSchema.safeParse({ level: 'imported', source: { kind: 'user', ref: 'x' } }).success).toBe(false);
  });
  it('weakest level and staleness', () => {
    expect(weakestLevel(['verified-manufacturer', 'user', 'imported'])).toBe('user');
    expect(weakestLevel([])).toBeNull();
    expect(isStale(ver(), NOW)).toBe(false);
    expect(isStale(ver(), new Date('2028-01-01'))).toBe(true);
    expect(isStale(ver('ai-suggested', 'ai'), NOW)).toBe(true);
    expect(isStale(ver('user', 'user'), NOW)).toBe(true); // no date at all → stale
    expect(isStale({ level: 'user', source: { kind: 'user', ref: 'x', retrievedAt: '2026-12-10T00:00:00Z' } }, NOW)).toBe(false);
    expect(isStale(ver(), NOW, { ...{ 'verified-manufacturer': null } } as never)).toBe(false);
    expect(LEVEL_LABEL['ai-suggested']).toMatch(/not verified/);
  });
});
