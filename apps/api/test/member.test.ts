import type { MemberHome } from 'contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { fixedClock, today } from '../src/clock.ts';
import { openDb, type Db } from '../src/db.ts';
import { DEFAULT_USER_ID, DEMO_MEMBER_ID, seed } from '../src/seed/seed.ts';

const clock = fixedClock('2026-12-02T15:00:00Z');
const TODAY = today(clock);
const STAFF = DEFAULT_USER_ID;

let db: Db;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeEach(async () => {
  db = openDb(':memory:');
  seed(db, { now: clock.now(), today: TODAY });
  app = await buildApp({ db, clock });
});

const get = (url: string, user: string) => app.inject({ method: 'GET', url, headers: { 'x-demo-user': user } });

const staffCase = () =>
  (
    db
      .prepare(`SELECT id FROM cases WHERE assigned_user_id = ? AND status <> 'closed' ORDER BY id LIMIT 1`)
      .get(STAFF) as { id: string }
  ).id;

describe('member view', () => {
  it('shows the demo member their own case in plain words, with no internal fields', async () => {
    const res = await get('/api/member/home', DEMO_MEMBER_ID);
    expect(res.statusCode).toBe(200);
    const home = res.json() as MemberHome;
    const c = db.prepare('SELECT id FROM cases WHERE member_id = ?').get(DEMO_MEMBER_ID) as { id: string };
    expect(home.caseId).toBe(c.id);
    expect(home.status).toBe('in_progress');
    expect(home.statusText).toMatch(/^Your case is active/);
    expect(home.holdText).toBeNull();
    expect(home.caseManager?.displayName).toBe('Dana Alvarez');
    expect(home.team.phone).toMatch(/555/);
    expect(home.nextContact).not.toBeNull();
    expect(home.nextContact!.date >= TODAY).toBe(true);
    // Only the fields in the contract: no notes, task titles, priority or case summary.
    expect(Object.keys(home).sort()).toEqual(
      [
        'caseId',
        'caseManager',
        'firstName',
        'holdText',
        'nextContact',
        'preferredContactMethod',
        'status',
        'statusText',
        'team',
      ].sort(),
    );
    const titles = db.prepare('SELECT title FROM tasks WHERE case_id = ?').all(c.id) as { title: string }[];
    expect(titles.length).toBeGreaterThan(0);
    for (const t of titles) expect(res.body).not.toContain(t.title);
  });

  it('signs the member in with the member role', async () => {
    const res = await get('/api/me', DEMO_MEMBER_ID);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: DEMO_MEMBER_ID, role: 'member', displayName: 'Owen Copperdale' });
  });

  it('answers 403 to a member on staff endpoints, reads and writes', async () => {
    const caseId = staffCase();
    for (const url of [
      '/api/cases',
      `/api/cases/${caseId}`,
      `/api/cases/${caseId}/notes`,
      '/api/dashboard/summary',
      '/api/tasks',
    ]) {
      const res = await get(url, DEMO_MEMBER_ID);
      expect(res.statusCode, url).toBe(403);
      expect(res.json()).toMatchObject({ code: 'forbidden' });
    }
    const write = await app.inject({
      method: 'POST',
      url: '/api/tasks',
      payload: { caseId, title: 'Should not be created' },
      headers: { 'x-demo-user': DEMO_MEMBER_ID },
    });
    expect(write.statusCode).toBe(403);
  });

  it('answers 403 to staff on the member endpoint', async () => {
    expect((await get('/api/member/home', STAFF)).statusCode).toBe(403);
  });

  it('words a hold for the member instead of passing on the staff hold text', async () => {
    const held = db
      .prepare(`SELECT member_id, hold_reason FROM cases WHERE status = 'on_hold' AND hold_reason IS NOT NULL LIMIT 1`)
      .get() as { member_id: string; hold_reason: string };
    const home = (await get('/api/member/home', held.member_id)).json() as MemberHome;
    expect(home.status).toBe('on_hold');
    expect(home.holdText).toBeTruthy();
    expect(home.holdText).not.toBe(held.hold_reason);
    expect(home.holdText).not.toMatch(/^Member /);
  });
});
