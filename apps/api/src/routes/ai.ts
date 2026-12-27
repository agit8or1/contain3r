/**
 * AI assistance routes (ADR 0024). Off unless an administrator (1) turns on AI assistance
 * (`aiConsent` in Data Sources settings), (2) connects an AI provider with the owner's own key,
 * model, limits and, for paid providers, a budget with free-data-only mode off, and (3) lets the
 * user use it (`use-ai`; administrators may). Each review also needs the user's consent to send
 * the listed lines. Every request is metered (suppliers/metering.ts) and audited without content.
 */
import { z } from 'zod';
import { audit } from '../audit.js';
import type { Db } from '../db.js';
import { HttpError, USER, type RouteDef } from '../http.js';
import { callAi, AiError, DEFAULT_BASE_URL, DEFAULT_MODEL, type AiAdapter, type AiConfig } from '../ai/client.js';
import { buildPrompt, MAX_LINES, MAX_PAGES, modelAnswerSchema, reviewLineSchema, sanitizeFindings } from '../ai/pricing.js';
import { can, type Actor } from '../suppliers/access.js';
import { getDsSettings, LimitReached, metered } from '../suppliers/metering.js';
import { PROVIDERS, type Provider } from '../suppliers/providers.js';
import { loadCredentials } from '../suppliers/sync.js';
import { FetchRefused } from '../safe-fetch.js';
import type { CredentialVault } from '../secrets.js';
import { integrationFor, meterTarget, readProductPage, type IntegrationRow } from './datasources.js';

export const AI_PROVIDERS = (): Provider[] => PROVIDERS.filter((p) => p.group === 'ai' && !!p.adapter);

/** The model and address an AI integration uses (its settings, else the provider's defaults). */
export function aiConfig(p: Provider, i: IntegrationRow, creds: Record<string, string>): AiConfig {
  const s = i.settings ?? {};
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return {
    adapter: p.adapter as AiAdapter,
    model: str(s.model) || DEFAULT_MODEL[p.key] || '',
    ...(creds.apiKey ? { apiKey: creds.apiKey } : {}),
    ...(p.adapter === 'ai-openai-compatible' ? { baseUrl: str(s.baseUrl) || DEFAULT_BASE_URL[p.key] || '' } : {}),
  };
}

/** One small request proving the key, model and address work (counted like any request). */
export async function testAi(db: Db, vault: CredentialVault, p: Provider, i: IntegrationRow, userId: string): Promise<{ ok: boolean; message: string }> {
  const s = await getDsSettings(db);
  const creds = await loadCredentials(db, vault, i.id);
  const cfg = aiConfig(p, i, creds);
  const r = await metered(db, { ...meterTarget(p, i), enabled: true }, s, { purpose: 'test', userId }, async () => {
    const a = await callAi(cfg, z.object({ ok: z.boolean() }), { system: 'Answer with JSON only.', user: 'Reply with {"ok": true}.', maxTokens: 1000 });
    return { data: { ok: a.data.ok, model: a.model } };
  });
  const d = r.data as { ok: boolean; model: string };
  return { ok: d.ok, message: `Connected: ${d.model} answered.` };
}

interface Usable {
  p: Provider;
  i: IntegrationRow;
}

async function usableProviders(db: Db, actor: Actor): Promise<{ usable: Usable[]; reasons: string[] }> {
  const usable: Usable[] = [];
  const reasons: string[] = [];
  for (const p of AI_PROVIDERS()) {
    const i = await integrationFor(db, p);
    if (!i) continue;
    if (!i.enabled) {
      reasons.push(`${p.name} is connected but disabled.`);
      continue;
    }
    if (!(await can(db, actor, i, 'use-ai'))) continue;
    usable.push({ p, i });
  }
  return { usable, reasons };
}

const reviewBody = z.object({
  /** the user saw what is sent and to whom, and agreed */
  consent: z.literal(true),
  provider: z.string().max(60).optional(),
  zip: z.string().regex(/^\d{5}$/).optional(),
  lines: z.array(reviewLineSchema).min(1).max(MAX_LINES),
  /** read up to MAX_PAGES suggested pages with the product-page reader */
  readPages: z.boolean().default(true),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const aiRoutes: RouteDef<any, any>[] = [
  {
    method: 'GET',
    url: '/api/ai/status',
    access: USER,
    summary: 'Whether AI suggestions are available to the signed-in user, and from which provider and model (never keys)',
    handler: async (ctx) => {
      const s = await getDsSettings(ctx.deps.db);
      const { usable, reasons } = await usableProviders(ctx.deps.db, { id: ctx.user.id, role: ctx.user.role });
      const providers = usable.map(({ p, i }) => ({ key: p.key, name: p.name, paid: i.paid, model: aiConfig(p, i, {}).model || null, local: p.key === 'ollama' }));
      const reason = !s.aiConsent
        ? 'AI assistance is off. An administrator can turn it on under Data Sources → Settings.'
        : !providers.length
          ? ctx.user.role === 'admin'
            ? ['No AI provider is connected and enabled (Data Sources → AI providers).', ...reasons].join(' ')
            : 'No AI provider is available to you; ask an administrator.'
          : null;
      return { available: s.aiConsent && providers.length > 0, reason, providers, freeOnly: s.freeOnly };
    },
  },
  {
    method: 'POST',
    url: '/api/ai/price-review',
    access: USER,
    summary: 'AI price check: send the listed takeoff lines and their chosen prices to the AI provider; returns ai-suggested findings (never prices), with suggested pages read by the product-page reader',
    body: reviewBody,
    handler: async (ctx) => {
      const { db, vault } = ctx.deps;
      const b = ctx.body as z.infer<typeof reviewBody>;
      const s = await getDsSettings(db);
      if (!s.aiConsent) throw new HttpError(409, 'AI assistance is off. An administrator can turn it on under Data Sources → Settings.');
      const { usable } = await usableProviders(db, { id: ctx.user.id, role: ctx.user.role });
      const pick = b.provider ? usable.find((u) => u.p.key === b.provider) : usable[0];
      if (!pick) throw new HttpError(409, b.provider ? 'That AI provider is not available to you.' : 'No AI provider is available to you.');
      const { p, i } = pick;
      const creds = await loadCredentials(db, vault, i.id);
      const cfg = aiConfig(p, i, creds);
      const today = new Date().toISOString().slice(0, 10);
      const prompt = buildPrompt(b.lines, { zip: b.zip ?? null, today, staleAfterDays: s.staleAfterDays });
      let answer;
      try {
        answer = await metered(db, meterTarget(p, i), s, { purpose: 'ai', userId: ctx.user.id }, async () => ({ data: await callAi(cfg, modelAnswerSchema, prompt) }));
      } catch (e) {
        if (e instanceof LimitReached) return { ok: false, reason: e.reason, message: e.message };
        if (e instanceof AiError) return { ok: false, reason: 'provider', message: e.message };
        throw e;
      }
      const a = answer.data;
      const { findings, dropped } = sanitizeFindings(a.data, b.lines);
      const at = new Date().toISOString();
      const source = { kind: 'ai' as const, ref: `${p.name}, model ${a.model}`, retrievedAt: at };
      // suggested pages: read by Contain3r itself (robots.txt, SSRF protection); the model never sees them
      let read = 0;
      const out = [];
      for (const f of findings) {
        let page: Record<string, unknown> | null = null;
        if (f.url && b.readPages && read < MAX_PAGES) {
          read++;
          try {
            const r = await readProductPage(db, s, ctx.user.id, new URL(f.url));
            const d = r.draft;
            page = {
              ok: true,
              finalUrl: r.finalUrl,
              fetchedAt: r.fetchedAt,
              sha256: r.sha256,
              structured: d.structured,
              ...(d.name ? { name: d.name.value } : {}),
              ...(d.brand ? { brand: d.brand.value } : {}),
              ...(d.model ?? d.mpn ? { model: (d.model ?? d.mpn)!.value } : {}),
              ...(d.price ? { price: { ...d.price.value, from: d.price.from } } : {}),
            };
          } catch (e) {
            page = { ok: false, message: e instanceof FetchRefused || e instanceof LimitReached ? e.message : 'The page could not be read.' };
          }
        }
        out.push({ ...f, level: 'ai-suggested' as const, source, ...(page ? { page } : {}) });
      }
      await audit(db, {
        userId: ctx.user.id,
        ip: ctx.ip,
        action: 'ai.price-review',
        subject: `integration:${i.id}`,
        detail: { provider: p.key, model: a.model, lines: b.lines.length, findings: out.length, dropped, pagesRead: read, inputTokens: a.inputTokens, outputTokens: a.outputTokens },
      });
      return {
        ok: true,
        provider: { key: p.key, name: p.name },
        model: a.model,
        at,
        lines: b.lines.length,
        dropped,
        findings: out,
        notice: 'AI-suggested, not verified. Nothing was changed: no price is recorded or approved until you check it and record it yourself.',
      };
    },
  },
];
