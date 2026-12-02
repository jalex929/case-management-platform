/**
 * Fastify app factory. server.ts runs it; tests build it with an in-memory database and a fixed clock.
 */
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import ajvFormatsModule from 'ajv-formats';
import {
  ActivityPage,
  ApiError,
  CaseDetail,
  CaseQueuePage,
  CaseQueueQuery,
  DashboardSummary,
  TaskCreate,
  TaskPage,
  TaskPatch,
  TaskQuery,
  TaskWithMember,
  User,
  type User as UserT,
} from 'contracts';
import Fastify, { type FastifyError } from 'fastify';
import { Type } from 'typebox';
import { nowIso, today, type Clock } from './clock.ts';
import type { Db } from './db.ts';
import { HttpError } from './errors.ts';
import { createRepo } from './repo.ts';

const ajvFormats = (ajvFormatsModule as unknown as { default?: typeof ajvFormatsModule }).default ?? ajvFormatsModule;

declare module 'fastify' {
  interface FastifyRequest {
    user: UserT;
  }
}

export interface AppOptions {
  db: Db;
  clock: Clock;
  logger?: boolean;
  corsOrigin?: string;
}

const errors = (...codes: number[]) => Object.fromEntries(codes.map((c) => [c, ApiError]));
const CaseParams = Type.Object({ caseId: Type.String({ maxLength: 40 }) });
const TaskParams = Type.Object({ taskId: Type.String({ maxLength: 40 }) });
const Paging = Type.Object({
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 25 })),
});

export async function buildApp(opts: AppOptions) {
  const app = Fastify({
    logger: opts.logger ? { level: 'info', redact: ['req.headers.cookie'] } : false,
    ajv: { plugins: [ajvFormats as never] },
  }).withTypeProvider<TypeBoxTypeProvider>();
  const repo = createRepo(opts.db);
  const ctx = () => ({ now: nowIso(opts.clock), today: today(opts.clock) });

  await app.register(cors, { origin: opts.corsOrigin ?? false, allowedHeaders: ['content-type', 'x-demo-user'] });
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Case Management Platform API (demo)',
        version: '0.1.0',
        description: 'All data is synthetic. Demo sign-in: X-Demo-User header with a seeded user id.',
      },
      components: { securitySchemes: { demoUser: { type: 'apiKey', in: 'header', name: 'X-Demo-User' } } },
      security: [{ demoUser: [] }],
    },
  });

  // Simulated sign-in. Not real authentication, but every request is attributed and permissions
  // are checked server-side, the same way a real backend would have to.
  app.addHook('onRequest', async (req) => {
    if (
      !req.url.startsWith('/api/') ||
      req.url.startsWith('/api/users') ||
      req.url.startsWith('/api/health') ||
      req.url.startsWith('/api/context')
    )
      return;
    const id = req.headers['x-demo-user'];
    const user = typeof id === 'string' ? repo.getUser(id) : undefined;
    if (!user) throw new HttpError(401, 'unauthorized', 'Choose a demo user to continue.');
    req.user = user;
  });

  app.setErrorHandler((err: FastifyError | HttpError, req, reply) => {
    if (err instanceof HttpError) {
      return reply.status(err.statusCode).send({ code: err.code, message: err.message, ...err.extra });
    }
    if ((err as FastifyError).validation) {
      const fieldErrors: Record<string, string> = {};
      for (const v of (err as FastifyError).validation ?? []) {
        const field =
          (v.instancePath || `/${(v.params as { missingProperty?: string }).missingProperty ?? ''}`).slice(1) ||
          'request';
        fieldErrors[field] = v.message ?? 'Invalid value';
      }
      return reply.status(400).send({ code: 'validation_failed', message: 'Some fields need attention.', fieldErrors });
    }
    // Unexpected: log it (no request bodies), return a safe message.
    req.log.error({ err: { message: err.message, stack: err.stack } }, 'unhandled error');
    return reply.status(500).send({ code: 'internal', message: 'Something went wrong on our side. Try again.' });
  });
  app.setNotFoundHandler((req, reply) =>
    reply.status(404).send({ code: 'not_found', message: `No route for ${req.method} ${req.url.split('?')[0]}.` }),
  );

  app.get('/api/health', async () => ({ ok: true }));

  /** The server's clock, so the UI's "today" matches the API's (also when the clock is frozen). */
  app.get(
    '/api/context',
    {
      schema: {
        response: {
          200: Type.Object({
            now: Type.String({ format: 'date-time' }),
            today: Type.String({ format: 'date' }),
            timeZone: Type.String(),
          }),
        },
      },
    },
    async () => ({ now: nowIso(opts.clock), today: today(opts.clock), timeZone: opts.clock.timeZone }),
  );

  app.get('/api/users', { schema: { response: { 200: Type.Array(User) } } }, async () => repo.listUsers());
  app.get('/api/me', { schema: { response: { 200: User, ...errors(401) } } }, async (req) => req.user);

  app.get(
    '/api/dashboard/summary',
    { schema: { response: { 200: DashboardSummary, ...errors(401) } } },
    async (req) => {
      const { now, today: t } = ctx();
      return repo.dashboard(req.user, now, t);
    },
  );

  app.get(
    '/api/cases',
    { schema: { querystring: CaseQueueQuery, response: { 200: CaseQueuePage, ...errors(400, 401) } } },
    async (req) => repo.listCases(req.query, req.user, ctx().today),
  );

  app.get(
    '/api/cases/:caseId',
    { schema: { params: CaseParams, response: { 200: CaseDetail, ...errors(401, 404) } } },
    async (req) => repo.getCase(req.params.caseId, ctx().today),
  );

  app.get(
    '/api/cases/:caseId/tasks',
    { schema: { params: CaseParams, querystring: TaskQuery, response: { 200: TaskPage, ...errors(400, 401, 404) } } },
    async (req) => {
      repo.getCase(req.params.caseId, ctx().today); // 404 if the case does not exist
      return repo.listTasks({ pageSize: 100, ...req.query, caseId: req.params.caseId }, req.user, ctx().today);
    },
  );

  app.get(
    '/api/cases/:caseId/activity',
    { schema: { params: CaseParams, querystring: Paging, response: { 200: ActivityPage, ...errors(401, 404) } } },
    async (req) => {
      repo.getCase(req.params.caseId, ctx().today);
      return repo.listActivity({
        caseId: req.params.caseId,
        page: req.query.page ?? 1,
        pageSize: req.query.pageSize ?? 25,
      });
    },
  );

  app.get(
    '/api/tasks',
    { schema: { querystring: TaskQuery, response: { 200: TaskPage, ...errors(400, 401) } } },
    async (req) => repo.listTasks(req.query, req.user, ctx().today),
  );

  app.post(
    '/api/tasks',
    { schema: { body: TaskCreate, response: { 201: TaskWithMember, ...errors(400, 401, 403, 404) } } },
    async (req, reply) => {
      const { now, today: t } = ctx();
      return reply.status(201).send(repo.createTask(req.body, req.user, now, t));
    },
  );

  app.patch(
    '/api/tasks/:taskId',
    {
      schema: {
        params: TaskParams,
        body: TaskPatch,
        response: { 200: TaskWithMember, ...errors(400, 401, 403, 404, 409) },
      },
    },
    async (req) => {
      const { now, today: t } = ctx();
      return repo.updateTask(req.params.taskId, req.body, req.user, now, t);
    },
  );

  return app;
}
