/**
 * Who may use which provider (directive 2026-12-14 §17–18). Enforced on the server for every
 * request; the interface only mirrors it.
 *
 *  public-free     anyone, including anonymous visitors, for discovery, search and specifications
 *                  (rate limited); the provider's terms must allow it
 *  free-account    any signed-in user
 *  private-admin   administrator-funded or private (supplier accounts, contractor pricing, paid
 *                  APIs): DENIED unless granted to the user, their role, or all signed-in users
 *  personal        only the user who configured it; never shared, never a fallback for others
 *  organization    reserved for organisation accounts (not yet in the user model): administrators only
 *
 * System administrators may do everything. A personal credential never silently falls back to
 * an administrator-funded one: callers ask for one integration and get yes or no.
 */
import { all, type Queryable } from '../db.js';

export const PERMISSIONS = [
  'discover',
  'search',
  'view-specs',
  'view-standard-price',
  'view-negotiated-price',
  'live-lookup',
  'refresh-prices',
  'run-sync',
  'import',
  'export',
  'use-ai',
  'manage-credentials',
  'manage-access',
  'view-usage',
  'configure-limits',
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export const ACCESS_CLASSES = ['public-free', 'free-account', 'private-admin', 'personal', 'organization'] as const;
export type AccessClass = (typeof ACCESS_CLASSES)[number];

/** what anyone may do with a public free source */
export const PUBLIC_PERMISSIONS: Permission[] = ['discover', 'search', 'view-specs', 'view-standard-price'];
/** plus, for signed-in users of free-account sources */
export const ACCOUNT_PERMISSIONS: Permission[] = [...PUBLIC_PERMISSIONS, 'live-lookup', 'import'];
/** what the owner of a personal integration may do with it */
export const OWNER_PERMISSIONS: Permission[] = PERMISSIONS.filter((p) => p !== 'manage-access');

export interface Actor {
  id: string;
  role: string;
}

export interface IntegrationAccess {
  id: string;
  access_class: AccessClass;
  owner_user_id: string | null;
}

export async function permissionsFor(q: Queryable, actor: Actor | null, i: IntegrationAccess): Promise<Set<Permission>> {
  if (actor?.role === 'admin' && i.access_class !== 'personal') return new Set(PERMISSIONS);
  switch (i.access_class) {
    case 'public-free':
      return new Set(actor ? ACCOUNT_PERMISSIONS : PUBLIC_PERMISSIONS);
    case 'free-account':
      return new Set(actor ? ACCOUNT_PERMISSIONS : []);
    case 'personal':
      return new Set(actor && actor.id === i.owner_user_id ? OWNER_PERMISSIONS : []);
    case 'organization':
      return new Set();
    case 'private-admin': {
      if (!actor) return new Set();
      const grants = await all<{ permissions: string[] }>(
        q,
        `SELECT permissions FROM integration_grant WHERE integration_id = $1 AND
           ((subject_kind = 'user' AND subject = $2) OR (subject_kind = 'role' AND subject = $3) OR subject_kind = 'signed-in')`,
        [i.id, actor.id, actor.role],
      );
      return new Set(grants.flatMap((g) => g.permissions).filter((p): p is Permission => (PERMISSIONS as readonly string[]).includes(p)));
    }
  }
  return new Set();
}

export async function can(q: Queryable, actor: Actor | null, i: IntegrationAccess, p: Permission): Promise<boolean> {
  return (await permissionsFor(q, actor, i)).has(p);
}

/** Default class for a provider when its integration is created by an administrator. */
export function defaultAccessClass(p: { paid: boolean; account: string; cost: string; group?: string }): AccessClass {
  // AI providers, even free local ones, are only for administrators until they grant them (ADR 0024)
  if (p.group === 'ai') return 'private-admin';
  if (p.paid || p.cost === 'paid' || p.cost === 'contract') return 'private-admin';
  return 'public-free';
}

/* ------------------------------------------------------------------ anonymous rate limiting */

const buckets = new Map<string, { tokens: number; at: number }>();
/** Simple token bucket per key (IP for anonymous visitors). */
export function takeToken(key: string, perMinute: number, now = Date.now()): boolean {
  const b = buckets.get(key) ?? { tokens: perMinute, at: now };
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60_000) * perMinute);
  b.at = now;
  if (b.tokens < 1) {
    buckets.set(key, b);
    return false;
  }
  b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 10_000) for (const [k, v] of buckets) if (now - v.at > 600_000) buckets.delete(k);
  return true;
}
