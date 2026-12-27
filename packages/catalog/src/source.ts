/**
 * Evidence: where a value came from, and how far it has been verified (ADR 0019).
 * No product claim, price or coverage value exists without a SourceRef.
 */
import { z } from 'zod/mini';

export const SOURCE_KINDS = [
  'manufacturer-document', // data sheet, installation guide, spec sheet
  'manufacturer-feed', // authorised manufacturer data feed
  'approval-document', // product approval, NOA, listing, test report
  'certification-directory', // public listing by a certification body (ENERGY STAR, AHRI, NFRC, FL product approval)
  'supplier-listing', // a supplier's product page or listing, seen by a person
  'supplier-feed', // authorised supplier API / data feed
  'supplier-quote', // a written quote
  'catalog-import', // a catalog or price file imported in a batch
  'invoice', // invoice or receipt
  'licensed-dataset', // licensed reference cost data
  'user', // typed in by a user
  'ai', // proposed by the AI assistant
  'legacy', // inherited from the original tool (unsourced)
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const sourceRefSchema = z.object({
  kind: z.enum(SOURCE_KINDS),
  /** human-readable reference: document title, quote number, batch id, adapter key … */
  ref: z.string().check(z.minLength(1), z.maxLength(500)),
  url: z.optional(z.url({ protocol: /^https?$/ })),
  documentId: z.optional(z.string().check(z.minLength(1))),
  retrievedAt: z.optional(z.iso.datetime({ offset: true })),
});
export type SourceRef = z.infer<typeof sourceRefSchema>;

export const VERIFICATION_LEVELS = ['verified-manufacturer', 'verified-supplier', 'imported', 'user', 'ai-suggested', 'unverified'] as const;
export type VerificationLevel = (typeof VERIFICATION_LEVELS)[number];

/** Lower rank = stronger. */
export const LEVEL_RANK: Record<VerificationLevel, number> = {
  'verified-manufacturer': 0,
  'verified-supplier': 1,
  imported: 2,
  user: 3,
  'ai-suggested': 4,
  unverified: 5,
};

export const LEVEL_LABEL: Record<VerificationLevel, string> = {
  'verified-manufacturer': 'Verified manufacturer data',
  'verified-supplier': 'Verified supplier data',
  imported: 'Imported catalog data',
  user: 'User-entered',
  'ai-suggested': 'AI-suggested — not verified',
  unverified: 'Unverified',
};

/** Which source kinds can support each verified level. */
const VERIFIED_SOURCES: Record<'verified-manufacturer' | 'verified-supplier', readonly SourceKind[]> = {
  'verified-manufacturer': ['manufacturer-document', 'manufacturer-feed', 'approval-document'],
  'verified-supplier': ['supplier-listing', 'supplier-feed', 'supplier-quote', 'invoice'],
};

export const verificationSchema = z
  .object({
    level: z.enum(VERIFICATION_LEVELS),
    source: sourceRefSchema,
    verifiedBy: z.optional(z.string().check(z.minLength(1))),
    lastVerifiedAt: z.optional(z.iso.datetime({ offset: true })),
  })
  .check(
    z.superRefine((v, ctx) => {
    if (v.level === 'verified-manufacturer' || v.level === 'verified-supplier') {
      if (!VERIFIED_SOURCES[v.level].includes(v.source.kind))
        ctx.addIssue({ code: 'custom', message: `${v.level} needs a ${VERIFIED_SOURCES[v.level].join(' / ')} source, not '${v.source.kind}'` });
      if (!v.verifiedBy) ctx.addIssue({ code: 'custom', message: 'a verified level needs verifiedBy (a person or an authorised feed)' });
      if (!v.lastVerifiedAt) ctx.addIssue({ code: 'custom', message: 'a verified level needs lastVerifiedAt' });
    }
    if (v.source.kind === 'ai' && v.level !== 'ai-suggested')
      ctx.addIssue({ code: 'custom', message: 'AI-sourced data can only be ai-suggested (ADR 0019)' });
    if (v.level === 'imported' && !['catalog-import', 'supplier-feed', 'manufacturer-feed', 'certification-directory'].includes(v.source.kind))
      ctx.addIssue({ code: 'custom', message: 'imported data needs an import or feed source' });
  }),
  );
export type Verification = z.infer<typeof verificationSchema>;

/** The weakest of several levels (a record is only as verified as its weakest required claim). */
export function weakestLevel(levels: Iterable<VerificationLevel>): VerificationLevel | null {
  let worst: VerificationLevel | null = null;
  for (const l of levels) if (worst === null || LEVEL_RANK[l] > LEVEL_RANK[worst]) worst = l;
  return worst;
}

/** Default re-verification periods (days) after which data is flagged stale. Editable policy, not a fact. */
export const STALE_AFTER_DAYS: Record<VerificationLevel, number | null> = {
  'verified-manufacturer': 365,
  'verified-supplier': 90,
  imported: 90,
  user: 180,
  'ai-suggested': 0,
  unverified: 0,
};

export function isStale(v: Verification, now: Date, policy = STALE_AFTER_DAYS): boolean {
  const days = policy[v.level];
  if (days === null) return false;
  const at = v.lastVerifiedAt ?? v.source.retrievedAt;
  if (!at) return true;
  return now.getTime() - Date.parse(at) > days * 86_400_000;
}
