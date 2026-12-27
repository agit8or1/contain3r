/**
 * The HTTP application. Every route comes from a RouteDef with an access declaration; any route
 * registered without one makes startup fail (deny by default). Errors never leak internals.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { HttpError, register, type Deps, type RouteDef } from './http.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { datasourceRoutes } from './routes/datasources.js';
import { matchingRoutes } from './routes/matching.js';
import { aiRoutes } from './routes/ai.js';
import { projectRoutes } from './routes/projects.js';
import { supplierRoutes } from './routes/suppliers.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ROUTES: RouteDef<any, any>[] = [...adminRoutes, ...authRoutes, ...projectRoutes, ...supplierRoutes, ...datasourceRoutes, ...matchingRoutes, ...aiRoutes];

export async function buildApp(deps: Deps, opts: { logger?: boolean; routes?: RouteDef<any, any>[]; requestsPerMinute?: number } = {}): Promise<FastifyInstance> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 16 * 1024 * 1024, trustProxy: '127.0.0.1' });
  app.addHook('onRoute', (r) => {
    const access = (r.config as { access?: unknown } | undefined)?.access;
    if (!access && !r.url.startsWith('/api/*') && r.method !== 'HEAD') throw new Error(`route ${r.method} ${r.url} has no access declaration (deny by default)`);
  });
  // simple global rate limit per client address (tests raise it: all their traffic comes from one address)
  const perMinute = opts.requestsPerMinute ?? 600;
  const hits = new Map<string, { n: number; t: number }>();
  app.addHook('onRequest', async (req, reply) => {
    const now = Date.now();
    const h = hits.get(req.ip);
    if (!h || now - h.t > 60_000) hits.set(req.ip, { n: 1, t: now });
    else if (++h.n > perMinute) return reply.code(429).send({ error: 'Too many requests.' });
    reply.header('cache-control', 'no-store').header('x-content-type-options', 'nosniff').header('referrer-policy', 'no-referrer');
  });
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message, ...(err.detail !== undefined ? { detail: err.detail } : {}) });
    const e = err as { statusCode?: number; code?: string; message: string; constraint?: string };
    // database rules (check, foreign key, unique, not null) are the last line of defence: report, don't crash
    const PG: Record<string, [number, string]> = { '23514': [422, 'The data breaks a validation rule'], '23503': [409, 'A referenced record does not exist or is still in use'], '23505': [409, 'This record already exists'], '23502': [422, 'A required value is missing'] };
    if (e.code && PG[e.code]) return reply.code(PG[e.code]![0]).send({ error: `${PG[e.code]![1]}${e.constraint ? ` (${e.constraint})` : ''}.` });
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: e.statusCode === 413 ? 'Request too large.' : 'Bad request.' });
    req.log.error(err);
    console.error(err);
    return reply.code(500).send({ error: 'Internal error. The details are in the server log.' });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'Not found.' }));
  register(app, deps, opts.routes ?? ROUTES);
  await app.ready();
  return app;
}
