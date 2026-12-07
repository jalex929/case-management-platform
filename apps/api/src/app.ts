/**
 * Fastify app factory. server.ts runs it; tests build it with an in-memory database and a fixed clock.
 */
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import swagger from '@fastify/swagger';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import ajvFormatsModule from 'ajv-formats';
import {
  ActivityPage,
  ApiError,
  CaseDetail,
  CasePatch,
  CaseQueuePage,
  CaseQueueQuery,
  CaseSummary,
  DashboardSummary,
  MemberHome,
  Note,
  NoteAmendmentCreate,
  NoteCreate,
  NotePage,
  NotePatch,
  NoteQuery,
  Organization,
  StaffMember,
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
import type { Summarizer } from './ai/summary.ts';
import { nowIso, today, type Clock } from './clock.ts';
import { nextResetAt } from './demo.ts';
import type { Db } from './db.ts';
import { HttpError } from './errors.ts';
import { MEMBER_ALLOWED } from './member-home.ts';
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
  /** Shared public demo: the data resets every N minutes (see demo.ts). The UI shows when. */
  demoResetMinutes?: number;
  /** Serve the built Angular app from this folder, with the SPA fallback (production, one service). */
  staticDir?: string;
  /** AI summary of a case's notes. Unset (no API key) = the endpoint answers 503. */
  summarizer?: Summarizer;
  /** Behind a proxy (DigitalOcean): read the visitor's IP from X-Forwarded-For for rate limits. */
  trustProxy?: boolean;
}

const errors = (...codes: number[]) => Object.fromEntries(codes.map((c) => [c, ApiError]));
const CaseParams = Type.Object({ caseId: Type.String({ maxLength: 40 }) });
const TaskParams = Type.Object({ taskId: Type.String({ maxLength: 40 }) });
const NoteParams = Type.Object({ noteId: Type.String({ maxLength: 40 }) });
const Paging = Type.Object({
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 25 })),
});

export async function buildApp(opts: AppOptions) {
  const app = Fastify({
    logger: opts.logger ? { level: 'info', redact: ['req.headers.cookie'] } : false,
    trustProxy: opts.trustProxy ?? false,
    ajv: { plugins: [ajvFormats as never] },
  }).withTypeProvider<TypeBoxTypeProvider>();
  const repo = createRepo(opts.db);
  const ctx = () => ({ now: nowIso(opts.clock), today: today(opts.clock) });

  // The demo is full of synthetic member names: keep every page and response out of search results.
  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Robots-Tag', 'noindex, nofollow');
  });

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
      req.url.startsWith('/api/organization') ||
      req.url.startsWith('/api/health') ||
      req.url.startsWith('/api/context')
    )
      return;
    const id = req.headers['x-demo-user'];
    const user = typeof id === 'string' ? (repo.getUser(id) ?? repo.getMemberUser(id)) : undefined;
    if (!user) throw new HttpError(401, 'unauthorized', 'Choose a demo user to continue.');
    // A member reads only their own summary. Allow-list, so a new staff endpoint is closed to members by default.
    if (user.role === 'member' && !MEMBER_ALLOWED.has(`${req.method} ${req.url.split('?')[0]}`))
      throw new HttpError(403, 'forbidden', 'This page is for staff. Members can see their own case summary.');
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
  if (opts.staticDir) {
    // Production: this one service also serves the built Angular app (same origin, so no CORS).
    // Hashed bundles (main-AB12CD34.js) cache for a year. Everything else, such as index.html and the
    // favicons, is revalidated so a deploy shows up at once.
    await app.register(fastifyStatic, {
      root: opts.staticDir,
      wildcard: false,
      setHeaders: (res, path) =>
        res.header(
          'Cache-Control',
          /-[A-Za-z0-9_]{6,}\.(js|css)$/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache',
        ),
    });
  }
  app.setNotFoundHandler((req, reply) => {
    // App routes such as /cases/CASE-0001 are Angular's: hand them index.html. API misses stay JSON 404s.
    if (opts.staticDir && req.method === 'GET' && !req.url.startsWith('/api/')) {
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply
      .status(404)
      .send({ code: 'not_found', message: `No route for ${req.method} ${req.url.split('?')[0]}.` });
  });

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
            demo: Type.Optional(
              Type.Object({
                resetEveryMinutes: Type.Integer(),
                nextResetAt: Type.String({ format: 'date-time' }),
              }),
            ),
          }),
        },
      },
    },
    async () => ({
      now: nowIso(opts.clock),
      today: today(opts.clock),
      timeZone: opts.clock.timeZone,
      ...(opts.demoResetMinutes
        ? {
            demo: {
              resetEveryMinutes: opts.demoResetMinutes,
              nextResetAt: nextResetAt(opts.clock.now(), opts.demoResetMinutes).toISOString(),
            },
          }
        : {}),
    }),
  );

  app.get('/api/users', { schema: { response: { 200: Type.Array(StaffMember) } } }, async () => repo.listUsers());
  app.get('/api/organization', { schema: { response: { 200: Organization } } }, async () => repo.getOrganization());
  app.get('/api/me', { schema: { response: { 200: User, ...errors(401) } } }, async (req) => req.user);

  /** The member view: a signed-in member's own case in plain words. Staff get 403. */
  app.get('/api/member/home', { schema: { response: { 200: MemberHome, ...errors(401, 403, 404) } } }, async (req) => {
    if (req.user.role !== 'member') throw new HttpError(403, 'forbidden', 'Only a signed-in member has a member view.');
    return repo.memberHome(req.user.id, ctx().today);
  });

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

  app.patch(
    '/api/cases/:caseId',
    {
      schema: {
        params: CaseParams,
        body: CasePatch,
        response: { 200: CaseDetail, ...errors(400, 401, 403, 404, 409) },
      },
    },
    async (req) => {
      const { now, today: t } = ctx();
      return repo.assignCase(req.params.caseId, req.body, req.user, now, t);
    },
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

  app.get(
    '/api/cases/:caseId/notes',
    { schema: { params: CaseParams, querystring: NoteQuery, response: { 200: NotePage, ...errors(400, 401, 404) } } },
    async (req) => {
      repo.getCase(req.params.caseId, ctx().today);
      return repo.listNotes(req.params.caseId, req.query, req.user);
    },
  );

  app.post(
    '/api/notes',
    { schema: { body: NoteCreate, response: { 201: Note, ...errors(400, 401, 403, 404) } } },
    async (req, reply) => {
      const { now, today: t } = ctx();
      return reply.status(201).send(repo.createNote(req.body, req.user, now, t));
    },
  );

  app.patch(
    '/api/notes/:noteId',
    { schema: { params: NoteParams, body: NotePatch, response: { 200: Note, ...errors(400, 401, 403, 404, 409) } } },
    async (req) => {
      const { now, today: t } = ctx();
      return repo.updateNote(req.params.noteId, req.body, req.user, now, t);
    },
  );

  app.post(
    '/api/notes/:noteId/amendments',
    {
      schema: {
        params: NoteParams,
        body: NoteAmendmentCreate,
        response: { 201: Note, ...errors(400, 401, 403, 404) },
      },
    },
    async (req, reply) => {
      const { now, today: t } = ctx();
      return reply.status(201).send(repo.amendNote(req.params.noteId, req.body, req.user, now, t));
    },
  );

  app.post(
    '/api/cases/:caseId/summary',
    { schema: { params: CaseParams, response: { 200: CaseSummary, ...errors(400, 401, 404, 429, 502, 503) } } },
    async (req) => {
      const c = repo.getCase(req.params.caseId, ctx().today);
      if (!opts.summarizer) throw new HttpError(503, 'unavailable', 'AI summaries are not set up on this server.');
      const notes = repo.listNotes(c.id, { pageSize: 100 }, req.user).items;
      const out = await opts.summarizer.summarize(c, notes, req.ip, new Date());
      return { caseId: c.id, ...out };
    },
  );

  return app;
}
