import type { CaseSummary } from 'contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSummarizer, type Complete } from '../src/ai/summary.ts';
import { buildApp } from '../src/app.ts';
import { fixedClock, today } from '../src/clock.ts';
import { openDb, type Db } from '../src/db.ts';
import { DEFAULT_USER_ID, seed } from '../src/seed/seed.ts';

const clock = fixedClock('2026-12-02T15:00:00Z');
const ME = DEFAULT_USER_ID;
const CASE = 'CASE-00037'; // on hold

let db: Db;
let calls: { system: string; prompt: string }[];
/** Stands in for the model: never calls the network, reports a typical token count. */
const fake: Complete = async (input) => {
  calls.push(input);
  return { text: 'Summary text.\nNext step: wait.', model: 'claude-opus-5-5', inputTokens: 1500, outputTokens: 400 };
};

const submitted = () =>
  (db.prepare(`SELECT count(*) n FROM notes WHERE case_id = ? AND status = 'submitted'`).get(CASE) as { n: number }).n;

beforeEach(() => {
  db = openDb(':memory:');
  seed(db, { now: clock.now(), today: today(clock) });
  calls = [];
});

const build = (limits?: Parameters<typeof createSummarizer>[1]) =>
  buildApp({ db, clock, summarizer: createSummarizer(fake, limits) });
const ask = (app: Awaited<ReturnType<typeof buildApp>>, caseId = CASE, ip = '203.0.113.5') =>
  app.inject({
    method: 'POST',
    url: `/api/cases/${caseId}/summary`,
    headers: { 'x-demo-user': ME },
    remoteAddress: ip,
  });

describe('POST /api/cases/:caseId/summary', () => {
  it('answers 503 when no API key is configured', async () => {
    const app = await buildApp({ db, clock });
    const res = await ask(app);
    expect(res.statusCode).toBe(503);
    expect(res.json().code).toBe('unavailable');
  });

  it('summarizes the submitted notes, with the hold reason, and labels the model', async () => {
    const res = await ask(await build());
    expect(res.statusCode).toBe(200);
    const body = res.json<CaseSummary>();
    expect(body).toMatchObject({
      caseId: CASE,
      summary: 'Summary text.\nNext step: wait.',
      noteCount: submitted(),
      model: 'claude-opus-5-5',
    });
    const { hold_reason } = db.prepare(`SELECT hold_reason FROM cases WHERE id = ?`).get(CASE) as {
      hold_reason: string;
    };
    expect(calls[0]!.prompt).toContain(`on hold: ${hold_reason}`);
    expect(calls[0]!.prompt).toContain('Case placed on hold');
    expect(calls[0]!.system).toContain('No clinical judgments');
  });

  it('never sends another user’s draft to the model', async () => {
    const app = await build();
    await app.inject({
      method: 'POST',
      url: '/api/notes',
      headers: { 'x-demo-user': ME },
      payload: {
        caseId: CASE,
        type: 'general_update',
        subject: 'Private draft',
        body: 'DRAFT-ONLY TEXT',
        submit: false,
      },
    });
    await ask(app);
    expect(calls[0]!.prompt).not.toContain('DRAFT-ONLY TEXT');
  });

  it('serves a repeat request from the cache without calling the model', async () => {
    const app = await build();
    await ask(app);
    const again = await ask(app, CASE, '198.51.100.9');
    expect(again.statusCode).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it('limits new summaries per visitor per hour', async () => {
    const app = await build({ perVisitorPerHour: 2, dailyBudgetUsd: 10, maxNotes: 25 });
    const cases = ['CASE-00001', 'CASE-00002', 'CASE-00003'];
    const codes = [];
    for (const c of cases) codes.push((await ask(app, c)).statusCode);
    expect(codes).toEqual([200, 200, 429]);
    expect((await ask(app, 'CASE-00004', '198.51.100.9')).statusCode).toBe(200); // another visitor
  });

  it('stops for everyone once the daily budget is spent', async () => {
    // Each fake call costs 1500 * $4/M + 400 * $20/M = $0.014.
    const app = await build({ perVisitorPerHour: 100, dailyBudgetUsd: 0.02, maxNotes: 25 });
    expect((await ask(app, 'CASE-00001', '10.0.0.1')).statusCode).toBe(200);
    expect((await ask(app, 'CASE-00002', '10.0.0.2')).statusCode).toBe(200);
    const res = await ask(app, 'CASE-00003', '10.0.0.3');
    expect(res.statusCode).toBe(429);
    expect(res.json().message).toMatch(/budget for today/);
    expect(calls).toHaveLength(2);
  });

  it('caps how many notes go in', async () => {
    await ask(await build({ perVisitorPerHour: 5, dailyBudgetUsd: 1, maxNotes: 2 }));
    expect(calls[0]!.prompt.match(/^\[\d{4}-\d\d-\d\d\]/gm)).toHaveLength(2);
    expect(calls[0]!.prompt).toContain('Case placed on hold'); // the most recent ones
  });

  it('answers 404 for a case that does not exist, before any spend', async () => {
    const res = await ask(await build(), 'CASE-99999');
    expect(res.statusCode).toBe(404);
    expect(calls).toHaveLength(0);
  });
});
