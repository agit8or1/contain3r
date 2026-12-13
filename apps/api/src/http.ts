/**
 * Route definitions with mandatory access declarations (deny by default, ADR 0021).
 * Every route states who may call it; Fastify refuses to start if any route lacks one.
 * Request bodies and queries are validated with Zod before the handler runs.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z, type ZodType } from 'zod';
import { loadSession, may, projectRole, type ProjectAction, type Session } from './auth.js';
import type { Config } from './config.js';
import type { Db } from './db.js';
import type { CredentialVault } from './secrets.js';

export type Access = { kind: 'public' } | { kind: 'user' } | { kind: 'admin' } | { kind: 'project'; action: ProjectAction };
export const PUBLIC: Access = { kind: 'public' };
export const USER: Access = { kind: 'user' };
export const ADMIN: Access = { kind: 'admin' };
export const project = (action: ProjectAction): Access => ({ kind: 'project', action });

export interface Deps {
  db: Db;
  config: Config;
  vault: CredentialVault;
  version: string;
  startedAt: Date;
}

export interface Ctx<B, Q> {
  req: FastifyRequest;
  reply: FastifyReply;
  deps: Deps;
  session: Session | null;
  /** set for authenticated routes */
  user: Session['user'];
  body: B;
  query: Q;
  params: Record<string, string>;
  ip: string;
}

export interface RouteDef<B = unknown, Q = unknown> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  access: Access;
  summary: string;
  body?: ZodType<B>;
  query?: ZodType<Q>;
  /** for project routes: the URL parameter holding the project id (default "id") */
  projectParam?: string;
  handler: (ctx: Ctx<B, Q>) => Promise<unknown>;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly detail?: unknown,
  ) {
    super(message);
  }
}

export const COOKIE = 'c3_session';

export function readCookie(req: FastifyRequest, name: string): string | undefined {
  const h = req.headers.cookie;
  if (!h) return undefined;
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function register(app: FastifyInstance, deps: Deps, routes: RouteDef<any, any>[]) {
  for (const r of routes) {
    app.route({
      method: r.method,
      url: r.url,
      config: { access: r.access, summary: r.summary },
      handler: async (req, reply) => {
        const session = await loadSession(deps.db, readCookie(req, COOKIE));
        const a = r.access;
        if (a.kind !== 'public') {
          if (!session) throw new HttpError(401, 'Sign in required.');
          if (STATE_CHANGING.has(r.method) && req.headers['x-csrf-token'] !== session.csrf) throw new HttpError(403, 'Missing or wrong CSRF token.');
          if (a.kind === 'admin' && session.user.role !== 'admin') throw new HttpError(403, 'Administrators only.');
          if (a.kind === 'project') {
            const id = (req.params as Record<string, string>)[r.projectParam ?? 'id'];
            if (!id) throw new HttpError(400, 'Project id missing.');
            const role = await projectRole(deps.db, session.user, id);
            // a project the user cannot see is reported as not found
            if (!role) throw new HttpError(404, 'Project not found.');
            if (!may(role, a.action)) throw new HttpError(403, `Your project role (${role}) does not allow this.`);
          }
        }
        const parse = <T>(schema: ZodType<T> | undefined, v: unknown, what: string): T => {
          if (!schema) return v as T;
          const p = schema.safeParse(v ?? {});
          if (!p.success) throw new HttpError(400, `Invalid ${what}.`, z.treeifyError(p.error));
          return p.data;
        };
        const result = await r.handler({
          req,
          reply,
          deps,
          session,
          user: session?.user as Session['user'],
          body: parse(r.body, req.body, 'request body'),
          query: parse(r.query, req.query, 'query'),
          params: req.params as Record<string, string>,
          ip: req.ip,
        });
        if (result === undefined) return reply.code(204).send();
        return result;
      },
    });
  }
}
