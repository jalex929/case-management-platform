import {
  isOverdue,
  type CaseQueuePage,
  type DashboardSummary,
  type Organization,
  type StaffMember,
  type TaskPage,
  type TaskWithMember,
} from 'contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { fixedClock, today } from '../src/clock.ts';
import { openDb, type Db } from '../src/db.ts';
import { CASE_COUNT, DEFAULT_USER_ID, seed } from '../src/seed/seed.ts';

const NOW = '2026-12-02T15:00:00Z'; // 09:00 in Chicago
const clock = fixedClock(NOW);
const TODAY = today(clock);
const ME = DEFAULT_USER_ID;

let db: Db;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeEach(async () => {
  db = openDb(':memory:');
  seed(db, { now: clock.now(), today: TODAY });
  app = await buildApp({ db, clock });
});

const get = (url: string, user: string | null = ME) =>
  app.inject({ method: 'GET', url, headers: user ? { 'x-demo-user': user } : {} });
const send = (method: 'POST' | 'PATCH', url: string, body: unknown, user = ME) =>
  app.inject({ method, url, payload: body as object, headers: { 'x-demo-user': user } });

/** A case assigned to `user` that is not closed. */
function myOpenCase(user = ME): string {
  return (
    db
      .prepare(`SELECT id FROM cases WHERE assigned_user_id = ? AND status <> 'closed' ORDER BY id LIMIT 1`)
      .get(user) as { id: string }
  ).id;
}

describe('seed', () => {
  it('creates at least 150 cases with varied statuses and tasks', () => {
    const n = db.prepare('SELECT count(*) n FROM cases').get() as { n: number };
    expect(n.n).toBe(CASE_COUNT);
    expect(CASE_COUNT).toBeGreaterThanOrEqual(150);
    const statuses = db.prepare('SELECT DISTINCT status FROM cases').all();
    expect(statuses).toHaveLength(4);
  });
  it('is deterministic for the same seed and day', () => {
    const other = openDb(':memory:');
    seed(other, { now: clock.now(), today: TODAY });
    const dump = (d: Db) => d.prepare('SELECT id, title, due_date, status FROM tasks ORDER BY id').all();
    expect(dump(other)).toEqual(dump(db));
  });
});

describe('demo sign-in', () => {
  it('rejects requests without a demo user', async () => {
    const res = await get('/api/cases', null);
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ code: 'unauthorized' });
  });
  it('exposes the server clock without signing in', async () => {
    expect((await get('/api/context', null)).json()).toEqual({
      now: '2026-12-02T15:00:00.000Z',
      today: '2026-12-02',
      timeZone: 'America/Chicago',
    });
  });
  it('lists users without signing in (for the user switcher)', async () => {
    expect((await get('/api/users', null)).statusCode).toBe(200);
  });
});

describe('GET /api/cases', () => {
  it('paginates', async () => {
    const page2 = (await get('/api/cases?page=2&pageSize=10')).json<CaseQueuePage>();
    expect(page2.items).toHaveLength(10);
    expect(page2.total).toBe(CASE_COUNT);
    const page1 = (await get('/api/cases?page=1&pageSize=10')).json<CaseQueuePage>();
    expect(page1.items[0]?.caseId).not.toBe(page2.items[0]?.caseId);
  });

  it('filters by status, priority and assignee together', async () => {
    const res = (
      await get('/api/cases?status=open,in_progress&priority=high&assignee=me&pageSize=100')
    ).json<CaseQueuePage>();
    expect(res.total).toBeGreaterThan(0);
    for (const c of res.items) {
      expect(['open', 'in_progress']).toContain(c.status);
      expect(c.priority).toBe('high');
      expect(c.assignee?.id).toBe(ME);
    }
  });

  it('filters overdue work and unassigned cases', async () => {
    const overdue = (await get('/api/cases?overdue=true&pageSize=100')).json<CaseQueuePage>();
    expect(overdue.total).toBeGreaterThan(0);
    expect(
      overdue.items.every((c) => c.overdueTaskCount > 0 && c.attention.some((a) => a.rule === 'overdue_task')),
    ).toBe(true);
    const unassigned = (await get('/api/cases?assignee=unassigned&pageSize=100')).json<CaseQueuePage>();
    expect(unassigned.items.every((c) => c.assignee === null)).toBe(true);
  });

  it('searches by member name and by case id, case-insensitively', async () => {
    const target = (await get('/api/cases?pageSize=1')).json<CaseQueuePage>().items[0]!;
    const lastName = target.member.displayName.split(' ').pop()!;
    const byName = (await get(`/api/cases?q=${lastName.toUpperCase()}&pageSize=100`)).json<CaseQueuePage>();
    expect(byName.items.map((c) => c.caseId)).toContain(target.caseId);
    const byId = (await get(`/api/cases?q=${target.caseId.toLowerCase()}`)).json<CaseQueuePage>();
    expect(byId.items.map((c) => c.caseId)).toEqual([target.caseId]);
  });

  it('treats search wildcards literally', async () => {
    expect((await get('/api/cases?q=%25')).json<CaseQueuePage>().total).toBe(0);
  });

  it('sorts by member name', async () => {
    const res = (await get('/api/cases?sort=memberName&pageSize=100')).json<CaseQueuePage>();
    const lasts = res.items.map((c) => c.member.displayName.split(' ').pop()!.toLowerCase());
    expect(lasts).toEqual([...lasts].sort());
  });

  it('rejects unknown filter values with a field error', async () => {
    const res = await get('/api/cases?status=bogus');
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'validation_failed', fieldErrors: { status: expect.any(String) } });
  });
});

describe('GET /api/cases/:id', () => {
  it('returns 404 with the standard error shape', async () => {
    const res = await get('/api/cases/CASE-99999');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ code: 'not_found', message: 'Case CASE-99999 was not found.' });
  });
});

describe('tasks', () => {
  it('creates a follow-up, records activity, and updates the queue and dashboard', async () => {
    const caseId = myOpenCase();
    const before = (await get('/api/dashboard/summary')).json<DashboardSummary>();
    const tomorrow = '2026-12-03';

    const res = await send('POST', '/api/tasks', { caseId, title: '  Call member about ride  ', dueDate: tomorrow });
    expect(res.statusCode).toBe(201);
    const task = res.json<TaskWithMember>();
    expect(task).toMatchObject({ caseId, title: 'Call member about ride', status: 'open', overdue: false, version: 1 });
    expect(task.assignee.id).toBe(ME);

    const activity = (await get(`/api/cases/${caseId}/activity`)).json<{
      items: { type: string; subject: { id: string } }[];
    }>();
    expect(activity.items[0]).toMatchObject({ type: 'task_created', subject: { id: task.id } });

    const after = (await get('/api/dashboard/summary')).json<DashboardSummary>();
    expect(after.metrics.upcomingFollowUps).toBe(before.metrics.upcomingFollowUps + 1);

    const detail = (await get(`/api/cases/${caseId}`)).json<{ openTaskCount: number }>();
    const tasks = (await get(`/api/cases/${caseId}/tasks`)).json<TaskPage>();
    expect(tasks.items.map((t) => t.id)).toContain(task.id);
    expect(detail.openTaskCount).toBe(
      tasks.items.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
    );
  });

  it('persists across app restarts on the same database', async () => {
    const caseId = myOpenCase();
    const task = (
      await send('POST', '/api/tasks', { caseId, title: 'Persist me', dueDate: '2026-12-10' })
    ).json<TaskWithMember>();
    const restarted = await buildApp({ db, clock });
    const res = await restarted.inject({
      method: 'GET',
      url: `/api/cases/${caseId}/tasks`,
      headers: { 'x-demo-user': ME },
    });
    expect(res.json<TaskPage>().items.map((t) => t.id)).toContain(task.id);
  });

  it('validates input: missing title, impossible date, blank title', async () => {
    const caseId = myOpenCase();
    const res = await send('POST', '/api/tasks', { caseId, dueDate: '2026-02-30' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'validation_failed' });
    const blank = await send('POST', '/api/tasks', { caseId, title: '   ', dueDate: '2026-12-03' });
    expect(blank.statusCode).toBe(400);
  });

  it('completes a task: completedAt set, activity recorded, version bumped', async () => {
    const caseId = myOpenCase();
    const t = (
      await send('POST', '/api/tasks', { caseId, title: 'Finish me', dueDate: '2026-12-01' })
    ).json<TaskWithMember>();
    expect(t.overdue).toBe(true);
    const done = (
      await send('PATCH', `/api/tasks/${t.id}`, { version: 1, status: 'completed' })
    ).json<TaskWithMember>();
    expect(done).toMatchObject({
      status: 'completed',
      completedAt: new Date(NOW).toISOString(),
      version: 2,
      overdue: false,
    });
    const activity = (await get(`/api/cases/${caseId}/activity`)).json<{ items: { type: string }[] }>();
    expect(activity.items[0]?.type).toBe('task_completed');
  });

  it('returns 409 with the current record when the version is stale', async () => {
    const caseId = myOpenCase();
    const t = (
      await send('POST', '/api/tasks', { caseId, title: 'Race', dueDate: '2026-12-05' })
    ).json<TaskWithMember>();
    await send('PATCH', `/api/tasks/${t.id}`, { version: 1, dueDate: '2026-12-06' });
    const stale = await send('PATCH', `/api/tasks/${t.id}`, { version: 1, dueDate: '2026-12-07' });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: 'conflict', current: { id: t.id, version: 2, dueDate: '2026-12-06' } });
  });

  it('enforces permissions on the server, not only in the UI', async () => {
    const caseId = myOpenCase();
    const other = await send(
      'POST',
      '/api/tasks',
      { caseId, title: 'Not mine', dueDate: '2026-12-05' },
      'USR-cm-okafor',
    );
    expect(other.statusCode).toBe(403);
    const admin = await send('POST', '/api/tasks', { caseId, title: 'Admin', dueDate: '2026-12-05' }, 'USR-adm-novak');
    expect(admin.statusCode).toBe(403);
    const supervisor = await send(
      'POST',
      '/api/tasks',
      { caseId, title: 'Supervisor', dueDate: '2026-12-05' },
      'USR-sup-reyes',
    );
    expect(supervisor.statusCode).toBe(201);
  });

  it("limits a supervisor to their own team's cases", async () => {
    const caseId = myOpenCase(); // Dana is on Community Support
    const otherSupervisor = await send(
      'POST',
      '/api/tasks',
      { caseId, title: 'Other team', dueDate: '2026-12-05' },
      'USR-sup-hargrove',
    );
    expect(otherSupervisor.statusCode).toBe(403);
    expect(otherSupervisor.json<{ message: string }>().message).toContain('Community Support');
  });

  it('returns 404 for a missing task', async () => {
    expect((await send('PATCH', '/api/tasks/TSK-999999', { version: 1, status: 'completed' })).statusCode).toBe(404);
  });
});

describe('dashboard', () => {
  it('derives every metric from the records', async () => {
    const d = (await get('/api/dashboard/summary')).json<DashboardSummary>();
    const mine = (
      await get('/api/cases?assignee=me&status=open,in_progress,on_hold&pageSize=100')
    ).json<CaseQueuePage>();
    expect(d.metrics.activeCases).toBe(mine.total);
    expect(d.metrics.needsAttention).toBe(mine.items.filter((c) => c.attention.length).length);
    const overdue = (await get('/api/tasks?assignee=me&overdue=true&pageSize=100')).json<TaskPage>();
    expect(d.metrics.overdueTasks).toBe(overdue.total);
    expect(d.today).toBe('2026-12-02');
  });

  it("scopes a supervisor's dashboard to their team, with each case manager's workload", async () => {
    const d = (await get('/api/dashboard/summary', 'USR-sup-reyes')).json<DashboardSummary>();
    expect(d.scope).toBe('team');
    expect(d.scopeLabel).toBe('Community Support team');
    const team = (
      await get('/api/cases?team=mine&status=open,in_progress,on_hold&pageSize=100', 'USR-sup-reyes')
    ).json<CaseQueuePage>();
    expect(d.metrics.activeCases).toBe(team.total);
    expect(d.workload.map((w) => w.user.displayName)).toEqual([
      'Chris Okafor',
      'Dana Alvarez',
      'Jamie Ferreira',
      'Sam Lindqvist',
    ]);
    // Assigned plus unassigned adds up to the team total.
    expect(d.workload.reduce((n, w) => n + w.activeCases, 0) + d.metrics.unassignedCases).toBe(team.total);
    expect(d.teams).toEqual([]);
  });

  it('gives the director the whole department, with a summary per team that adds up', async () => {
    const d = (await get('/api/dashboard/summary', 'USR-adm-novak')).json<DashboardSummary>();
    expect(d.scope).toBe('organization');
    expect(d.teams.map((t) => t.team.name)).toEqual(['Community Support', 'Care Transitions']);
    expect(d.teams.reduce((n, t) => n + t.activeCases, 0)).toBe(d.metrics.activeCases);
    expect(d.teams.reduce((n, t) => n + t.overdueTasks, 0)).toBe(d.metrics.overdueTasks);
    expect(d.workload).toHaveLength(7);
  });

  it("keeps a case manager's dashboard to their own caseload", async () => {
    const d = (await get('/api/dashboard/summary')).json<DashboardSummary>();
    expect(d.scope).toBe('mine');
    expect(d.workload).toEqual([]);
    expect(d.metrics.unassignedCases).toBe(0);
  });
});

describe('organization', () => {
  it('describes the reporting lines: director, supervisors, teams', async () => {
    const org = (await get('/api/organization', null)).json<Organization>();
    const people = (await get('/api/users', null)).json<StaffMember[]>();
    const director = people.find((p) => p.id === org.directorId)!;
    expect(director).toMatchObject({ role: 'administrator', teamId: null });
    for (const team of org.teams) {
      const supervisor = people.find((p) => p.id === team.supervisorId)!;
      expect(supervisor).toMatchObject({ role: 'supervisor', teamId: team.id });
      expect(people.filter((p) => p.role === 'case_manager' && p.teamId === team.id).length).toBeGreaterThan(0);
    }
    // Every case manager is on exactly one team.
    expect(people.filter((p) => p.role === 'case_manager').every((p) => org.teams.some((t) => t.id === p.teamId))).toBe(
      true,
    );
  });
});

describe('consistency between SQL and the shared rules', () => {
  it('SQL overdue filter agrees with isOverdue() for every task', async () => {
    const all = db.prepare('SELECT id, status, due_date AS dueDate FROM tasks').all() as {
      id: string;
      status: 'open';
      dueDate: string | null;
    }[];
    const expected = all
      .filter((t) => isOverdue(t, TODAY))
      .map((t) => t.id)
      .sort();
    const viaApi: string[] = [];
    for (let page = 1; ; page++) {
      const res = (await get(`/api/tasks?overdue=true&pageSize=100&page=${page}`)).json<TaskPage>();
      viaApi.push(...res.items.map((t) => t.id));
      if (viaApi.length >= res.total) break;
    }
    expect(viaApi.sort()).toEqual(expected);
  });
});
