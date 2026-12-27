/**
 * AI provider clients (HANDOFF item 3, ADR 0024): Anthropic (official SDK, structured output) and
 * any OpenAI-compatible Chat Completions server (OpenAI, Ollama, others). Off by default; called
 * only from routes/ai.ts, inside the request limits of suppliers/metering.ts.
 *
 * Nothing retries (a retry may be billed again). The answer is JSON validated against the
 * caller's schema; anything else is an error, never a guess. Credentials are only sent to the
 * configured provider and never logged.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';

export type AiAdapter = 'ai-anthropic' | 'ai-openai-compatible';

export interface AiConfig {
  adapter: AiAdapter;
  model: string;
  apiKey?: string;
  /** Anthropic: optional override; OpenAI-compatible: required, ending before /chat/completions */
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface AiPrompt {
  system: string;
  user: string;
  maxTokens: number;
}

export interface AiAnswer<T> {
  data: T;
  /** the model that answered (a fallback model can differ from the one asked) */
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

export class AiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Defaults offered in the settings (the owner may enter any model their account offers). */
export const DEFAULT_MODEL: Record<string, string> = {
  'anthropic-api': 'claude-opus-5-5',
  'openai-api': '',
  ollama: '',
};
export const DEFAULT_BASE_URL: Record<string, string> = {
  'openai-api': 'https://api.openai.com/v1',
  ollama: 'http://localhost:11434/v1',
};

/** Claude models that accept server-side fallbacks on a refusal (claude-api reference, 2026-11). */
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);

async function anthropic<T>(cfg: AiConfig, schema: z.ZodType<T>, p: AiPrompt): Promise<AiAnswer<T>> {
  if (!cfg.apiKey) throw new AiError('No API key saved for Anthropic.');
  const client = new Anthropic({
    apiKey: cfg.apiKey,
    ...(cfg.baseUrl ? { baseURL: cfg.baseUrl } : {}),
    ...(cfg.fetch ? { fetch: cfg.fetch } : {}),
    maxRetries: 0,
    timeout: cfg.timeoutMs ?? 120_000,
  });
  const fallback = FALLBACK_MODELS.has(cfg.model);
  try {
    const r = await client.beta.messages.parse({
      model: cfg.model,
      max_tokens: p.maxTokens,
      system: p.system,
      messages: [{ role: 'user', content: p.user }],
      output_config: { format: betaZodOutputFormat(schema), effort: 'medium' },
      ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    });
    if (r.stop_reason === 'refusal') throw new AiError('The model declined this request.');
    if (r.stop_reason === 'max_tokens') throw new AiError('The answer was cut off (too long); check fewer lines at a time.');
    if (r.parsed_output == null) throw new AiError('The model did not return the expected JSON.');
    return { data: r.parsed_output as T, model: r.model, inputTokens: r.usage?.input_tokens ?? null, outputTokens: r.usage?.output_tokens ?? null };
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AiError('The API key was refused (401).', 401);
    if (e instanceof Anthropic.PermissionDeniedError) throw new AiError('The API key may not use this model (403).', 403);
    if (e instanceof Anthropic.NotFoundError) throw new AiError(`Model "${cfg.model}" was not found (404).`, 404);
    if (e instanceof Anthropic.RateLimitError) throw new AiError('Rate limit or quota reached at Anthropic (429); try later.', 429);
    if (e instanceof Anthropic.APIError) throw new AiError(`Anthropic answered ${e.status ?? 'an error'}: ${e.message.slice(0, 200)}`, e.status);
    throw new AiError(`Could not reach Anthropic: ${(e as Error).message.slice(0, 200)}`);
  }
}

async function openAiCompatible<T>(cfg: AiConfig, schema: z.ZodType<T>, p: AiPrompt): Promise<AiAnswer<T>> {
  if (!cfg.baseUrl) throw new AiError('Set the server address (base URL) first.');
  const f = cfg.fetch ?? fetch;
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  let res: Response;
  try {
    res = await f(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}) },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: p.maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: p.system },
          { role: 'user', content: p.user },
        ],
      }),
      signal: AbortSignal.timeout(cfg.timeoutMs ?? 120_000),
    });
  } catch (e) {
    throw new AiError(`Could not reach ${new URL(url).host}: ${(e as Error).message.slice(0, 200)}`);
  }
  if (res.status === 401) throw new AiError('The API key was refused (401).', 401);
  if (res.status === 404) throw new AiError(`The server has no model "${cfg.model}" or no /chat/completions endpoint (404).`, 404);
  if (res.status === 429) throw new AiError('Rate limit or quota reached (429); try later.', 429);
  if (!res.ok) throw new AiError(`The AI server answered ${res.status}.`, res.status);
  const body = (await res.json().catch(() => null)) as { model?: string; choices?: { message?: { content?: unknown; refusal?: unknown }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } } | null;
  const choice = body?.choices?.[0];
  if (choice?.message?.refusal) throw new AiError('The model declined this request.');
  if (choice?.finish_reason === 'length') throw new AiError('The answer was cut off (too long); check fewer lines at a time.');
  const text = typeof choice?.message?.content === 'string' ? choice.message.content : null;
  if (!text) throw new AiError('The AI server returned no answer.');
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    throw new AiError('The model did not return valid JSON.');
  }
  const ok = schema.safeParse(json);
  if (!ok.success) throw new AiError('The model did not return the expected JSON.');
  return { data: ok.data, model: typeof body?.model === 'string' ? body.model.slice(0, 120) : cfg.model, inputTokens: body?.usage?.prompt_tokens ?? null, outputTokens: body?.usage?.completion_tokens ?? null };
}

export function callAi<T>(cfg: AiConfig, schema: z.ZodType<T>, p: AiPrompt): Promise<AiAnswer<T>> {
  if (!cfg.model.trim()) return Promise.reject(new AiError('Choose the model to use first (AI model setting).'));
  return cfg.adapter === 'ai-anthropic' ? anthropic(cfg, schema, p) : openAiCompatible(cfg, schema, p);
}
