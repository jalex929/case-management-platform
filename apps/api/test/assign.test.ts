import type { ActivityPage, CaseDetail, DashboardSummary } from 'contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { fixedClock, today } from '../src/clock.ts';
import { openDb, type Db } from '../src/db.ts';
import { seed } from '../src/seed/seed.ts';

const clock = fixedClock('2026-12-02T15:00:00Z');
const TODAY = today(clock);
const PAT = 'USR-sup-reyes'; // Community Support supervisor
const LEE = 'USR-sup-hargrove'; // Care Transitions supervisor

let db: Db;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeEach(async () => {
  db = openDb(':memory:');
  seed(db, { now: clock.now(), today: TODAY });
  app = await buildApp({ db, clock });
});

const get = (url: string, user: string) => app.inject({ method: 'GET', url, headers: { 'x-demo-user': user } });
const patch = (caseId: string, body: unknown, user = PAT) =>
  app.inject({
    method: 'PATCH',
    url: `/api/cases/${caseId}`,
    payload: body as object,
    headers: { 'x-demo-user': user },
  });

function teamCase(where: string): { id: string; version: number; assigned_user_id: string | null } {
  return db
    .prepare(
      `SELECT id, version, assigned_user_id FROM cases WHERE team_id = (SELECT team_id FROM users WHERE id = ?)
       AND status <> 'closed' AND ${where} ORDER BY id LIMIT 1`,
    )
    .get(PAT) as { id: string; version: number; assigned_user_id: string | null };
}
const eventsOf = async (caseId: string) => (await get(`/api/cases/${caseId}/activity`, PAT)).json<ActivityPage>().items;

describe('PATCH /api/cases/:id (supervisor assign and rebalance)', () => {
  it('assigns an unassigned case, records case_assigned, and the dashboard follows', async () => {
    const c = teamCase('assigned_user_id IS NULL');
    const before = (await get('/api/dashboard/summary', PAT)).json<DashboardSummary>();
    const res = await patch(c.id, { version: c.version, assignedUserId: 'USR-cm-okafor' });
    expect(res.statusCode).toBe(200);
    const updated = res.json<CaseDetail>();
    expect(updated.assignee?.displayName).toBe('Chris Okafor');
    expect(updated.version).toBe(c.version + 1);
    const [latest] = await eventsOf(c.id);
    expect(latest?.type).toBe('case_assigned');
    expect(latest?.summary).toBe('Case assigned to Chris Okafor');
    expect(latest?.actor.id).toBe(PAT);

    const after = (await get('/api/dashboard/summary', PAT)).json<DashboardSummary>();
    expect(after.metrics.unassignedCases).toBe(before.metrics.unassignedCases - 1);
    const okafor = (d: DashboardSummary) => d.workload.find((w) => w.user.id === 'USR-cm-okafor')!.activeCases;
    expect(okafor(after)).toBe(okafor(before) + 1);
  });

  it('rebalances an active case to another case manager and records case_reassigned', async () => {
    const c = teamCase(`assigned_user_id = 'USR-cm-alvarez'`);
    const res = await patch(c.id, { version: c.version, assignedUserId: 'USR-cm-ferreira' });
    expect(res.statusCode).toBe(200);
    expect(res.json<CaseDetail>().assignee?.id).toBe('USR-cm-ferreira');
    const [latest] = await eventsOf(c.id);
    expect(latest?.type).toBe('case_reassigned');
    expect(latest?.summary).toBe('Case reassigned from Dana Alvarez to Jamie Ferreira');
  });

  it('returns 409 with the current case when the version is stale, and changes nothing', async () => {
    const c = teamCase('assigned_user_id IS NULL');
    const res = await patch(c.id, { version: c.version - 1, assignedUserId: 'USR-cm-okafor' });
    expect(res.statusCode).toBe(409);
    expect(res.json<{ current: CaseDetail }>().current.version).toBe(c.version);
    const row = db.prepare('SELECT assigned_user_id, version FROM cases WHERE id = ?').get(c.id);
    expect(row).toEqual({ assigned_user_id: null, version: c.version });
  });

  it("rejects an assignee who isn't a case manager on the case's team (400)", async () => {
    const c = teamCase('assigned_user_id IS NULL');
    const other = await patch(c.id, { version: c.version, assignedUserId: 'USR-cm-moreau' }); // Care Transitions
    expect(other.statusCode).toBe(400);
    expect(other.json<{ fieldErrors: Record<string, string> }>().fieldErrors['assignedUserId']).toBeTruthy();
    expect((await patch(c.id, { version: c.version, assignedUserId: PAT })).statusCode).toBe(400);
    expect((await patch(c.id, { version: c.version, assignedUserId: 'USR-nobody' })).statusCode).toBe(400);
  });

  it("forbids another team's supervisor, a case manager and the director (403), with no event written", async () => {
    const c = teamCase(`assigned_user_id = 'USR-cm-alvarez'`);
    const body = { version: c.version, assignedUserId: 'USR-cm-okafor' };
    const eventsBefore = (await eventsOf(c.id)).length;
    const lee = await patch(c.id, body, LEE);
    expect(lee.statusCode).toBe(403);
    expect(lee.json<{ message: string }>().message).toContain('Community Support');
    expect((await patch(c.id, body, 'USR-cm-alvarez')).statusCode).toBe(403);
    expect((await patch(c.id, body, 'USR-adm-novak')).statusCode).toBe(403);
    expect((await eventsOf(c.id)).length).toBe(eventsBefore);
  });

  it('returns 404 for a missing case and only ever changes the assignee', async () => {
    expect((await patch('CASE-9999', { version: 1, assignedUserId: 'USR-cm-okafor' })).statusCode).toBe(404);
    const c = teamCase('assigned_user_id IS NULL');
    const extra = await patch(c.id, { version: c.version, assignedUserId: 'USR-cm-okafor', status: 'closed' });
    // Fastify strips unknown fields (as for tasks), so a smuggled status change is ignored.
    expect(extra.statusCode).toBe(200);
    expect(extra.json<CaseDetail>().status).not.toBe('closed');
  });
});
