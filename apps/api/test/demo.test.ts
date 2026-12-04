import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { fixedClock, today } from '../src/clock.ts';
import { nextResetAt, resetDemoData } from '../src/demo.ts';
import { openDb } from '../src/db.ts';
import { DEFAULT_USER_ID, seed } from '../src/seed/seed.ts';

const clock = fixedClock('2026-12-02T15:20:00Z');
const counts = (db: ReturnType<typeof openDb>) =>
  db
    .prepare(
      `SELECT (SELECT count(*) FROM cases) cases, (SELECT count(*) FROM tasks) tasks,
              (SELECT count(*) FROM activity_events) events, (SELECT count(*) FROM users) users`,
    )
    .get();

describe('shared demo reset', () => {
  it('puts the data back exactly as seeded, including ids', async () => {
    const db = openDb(':memory:');
    seed(db, { now: clock.now(), today: today(clock) });
    const fresh = counts(db);
    const app = await buildApp({ db, clock });
    const caseId = (
      db.prepare(`SELECT id FROM cases WHERE assigned_user_id = ? LIMIT 1`).get(DEFAULT_USER_ID) as {
        id: string;
      }
    ).id;
    const created = await app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers: { 'x-demo-user': DEFAULT_USER_ID },
      payload: { caseId, title: 'Visitor task', priority: 'normal', dueDate: today(clock) },
    });
    expect(created.statusCode).toBe(201);
    expect(counts(db)).not.toEqual(fresh);

    resetDemoData(db, clock);
    expect(counts(db)).toEqual(fresh);
    expect(db.prepare(`SELECT count(*) n FROM tasks WHERE title = 'Visitor task'`).get()).toEqual({ n: 0 });

    // New ids start where a fresh seed starts, so a second visitor task gets the same id again.
    const again = await app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers: { 'x-demo-user': DEFAULT_USER_ID },
      payload: { caseId, title: 'Visitor task', priority: 'normal', dueDate: today(clock) },
    });
    expect((again.json() as { id: string }).id).toBe((created.json() as { id: string }).id);
  });

  it('schedules resets on the clock boundary', () => {
    expect(nextResetAt(new Date('2026-12-02T15:20:00Z'), 60).toISOString()).toBe('2026-12-02T16:00:00.000Z');
    expect(nextResetAt(new Date('2026-12-02T16:00:00Z'), 60).toISOString()).toBe('2026-12-02T17:00:00.000Z');
  });

  it('tells the UI when the next reset is, only when the demo is shared', async () => {
    const db = openDb(':memory:');
    seed(db, { now: clock.now(), today: today(clock) });
    const plain = await (await buildApp({ db, clock })).inject({ method: 'GET', url: '/api/context' });
    expect((plain.json() as { demo?: unknown }).demo).toBeUndefined();

    const shared = await (
      await buildApp({ db, clock, demoResetMinutes: 60 })
    ).inject({
      method: 'GET',
      url: '/api/context',
    });
    expect((shared.json() as { demo: unknown }).demo).toEqual({
      resetEveryMinutes: 60,
      nextResetAt: '2026-12-02T16:00:00.000Z',
    });
  });

  it('asks search engines not to index anything', async () => {
    const db = openDb(':memory:');
    seed(db, { now: clock.now(), today: today(clock) });
    const res = await (await buildApp({ db, clock })).inject({ method: 'GET', url: '/api/health' });
    expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');
  });
});

describe('serving the built web app', () => {
  it('serves index.html for app routes, files as files, and keeps API misses as JSON', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const dir = mkdtempSync(join(tmpdir(), 'cmp-web-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>app</title>');
    writeFileSync(join(dir, 'main-ABC123.js'), 'console.log(1)');
    writeFileSync(join(dir, 'favicon.svg'), '<svg/>');
    const db = openDb(':memory:');
    seed(db, { now: clock.now(), today: today(clock) });
    const app = await buildApp({ db, clock, staticDir: dir });

    const route = await app.inject({ method: 'GET', url: '/cases/CASE-0001' });
    expect(route.statusCode).toBe(200);
    expect(route.body).toContain('<title>app</title>');
    expect(route.headers['cache-control']).toBe('no-cache');

    const file = await app.inject({ method: 'GET', url: '/main-ABC123.js' });
    expect(file.statusCode).toBe(200);
    expect(file.headers['cache-control']).toContain('immutable');

    // Unhashed files such as favicons are revalidated, so a new icon shows up after a deploy.
    const icon = await app.inject({ method: 'GET', url: '/favicon.svg' });
    expect(icon.statusCode).toBe(200);
    expect(icon.headers['cache-control']).toBe('no-cache');

    const miss = await app.inject({ method: 'GET', url: '/api/nope', headers: { 'x-demo-user': DEFAULT_USER_ID } });
    expect(miss.statusCode).toBe(404);
    expect((miss.json() as { code: string }).code).toBe('not_found');
  });
});
