import type { ActivityPage, CaseDetail, Note, NotePage } from 'contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { fixedClock, today } from '../src/clock.ts';
import { openDb, type Db } from '../src/db.ts';
import { DEFAULT_USER_ID, seed } from '../src/seed/seed.ts';

const clock = fixedClock('2026-12-02T15:00:00Z');
const TODAY = today(clock);
const ME = DEFAULT_USER_ID;
const OTHER_CM = 'USR-cm-okafor';
const DIRECTOR = 'USR-adm-novak';

let db: Db;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeEach(async () => {
  db = openDb(':memory:');
  seed(db, { now: clock.now(), today: TODAY });
  app = await buildApp({ db, clock });
});

const get = (url: string, user = ME) => app.inject({ method: 'GET', url, headers: { 'x-demo-user': user } });
const send = (method: 'POST' | 'PATCH', url: string, body: unknown, user = ME) =>
  app.inject({ method, url, payload: body as object, headers: { 'x-demo-user': user } });

const myOpenCase = () =>
  (
    db
      .prepare(
        `SELECT id FROM cases WHERE assigned_user_id = ? AND status IN ('open','in_progress') ORDER BY id LIMIT 1`,
      )
      .get(ME) as { id: string }
  ).id;
const draft = { type: 'follow_up_attempt', subject: 'Voicemail left', body: 'No answer; left a voicemail.' };

describe('seeded notes', () => {
  it('gives every case a story, and every on-hold case a reason', () => {
    const withoutNotes = db
      .prepare(`SELECT count(*) n FROM cases c WHERE NOT EXISTS (SELECT 1 FROM notes WHERE case_id = c.id)`)
      .get() as { n: number };
    expect(withoutNotes.n).toBe(0);
    const holds = db
      .prepare(`SELECT count(*) n, sum(hold_reason IS NOT NULL) r FROM cases WHERE status = 'on_hold'`)
      .get() as { n: number; r: number };
    expect(holds.n).toBeGreaterThan(0);
    expect(holds.r).toBe(holds.n);
  });

  it('makes the hold or closing note the latest word on the case', () => {
    const later = db
      .prepare(
        `SELECT count(*) n FROM notes h JOIN notes n ON n.case_id = h.case_id AND n.created_at > h.created_at
         WHERE h.subject IN ('Case placed on hold', 'Case closed') AND n.status = 'submitted'`,
      )
      .get() as { n: number };
    expect(later.n).toBe(0);
  });

  it('gives each on-hold case a reason that its own hold note explains', () => {
    const rows = db
      .prepare(
        `SELECT c.hold_reason, n.body FROM cases c JOIN notes n ON n.case_id = c.id AND n.subject = 'Case placed on hold'
         WHERE c.status = 'on_hold'`,
      )
      .all() as { hold_reason: string; body: string }[];
    expect(rows.length).toBe(
      (db.prepare(`SELECT count(*) n FROM cases WHERE status = 'on_hold'`).get() as { n: number }).n,
    );
    // Hold reasons tied to a provider name the same provider in the note.
    for (const r of rows)
      for (const org of ['Lakeshore', 'Harbor Street', 'Brightway', 'Riverside', 'Meadowlark'])
        if (r.hold_reason.includes(org)) expect(r.body).toContain(org);
  });

  it('never repeats a task title on one case', () => {
    const dupes = db
      .prepare(`SELECT count(*) n FROM (SELECT case_id, title FROM tasks GROUP BY case_id, title HAVING count(*) > 1)`)
      .get() as { n: number };
    expect(dupes.n).toBe(0);
  });

  it('records a new contact preference on the member when a note says so', () => {
    const mismatched = db
      .prepare(
        `SELECT count(*) n FROM notes n JOIN cases c ON c.id = n.case_id JOIN members m ON m.id = c.member_id
         WHERE n.subject = 'Member prefers texts in the afternoon' AND m.preferred_contact_method != 'text'`,
      )
      .get() as { n: number };
    expect(mismatched.n).toBe(0);
  });

  it('never dates a note after the demo clock', () => {
    const future = db.prepare('SELECT count(*) n FROM notes WHERE created_at > ?').get(clock.now().toISOString()) as {
      n: number;
    };
    expect(future.n).toBe(0);
  });

  it('shows the hold reason on an on-hold case and nowhere else', async () => {
    const held = (db.prepare(`SELECT id FROM cases WHERE status = 'on_hold' LIMIT 1`).get() as { id: string }).id;
    expect((await get(`/api/cases/${held}`)).json<CaseDetail>().holdReason).toMatch(/\w/);
    expect((await get(`/api/cases/${myOpenCase()}`)).json<CaseDetail>().holdReason).toBeNull();
  });
});

describe('notes', () => {
  it('saves a draft only its author can see, then submits it and records both in the timeline', async () => {
    const caseId = myOpenCase();
    const created = await send('POST', '/api/notes', { caseId, ...draft });
    expect(created.statusCode).toBe(201);
    const note = created.json<Note>();
    expect(note.status).toBe('draft');
    expect(note.submittedAt).toBeNull();

    const supervisorView = (await get(`/api/cases/${caseId}/notes`, 'USR-sup-reyes')).json<NotePage>();
    expect(supervisorView.items.map((n) => n.id)).not.toContain(note.id);

    const submitted = await send('PATCH', `/api/notes/${note.id}`, { version: note.version, status: 'submitted' });
    expect(submitted.statusCode).toBe(200);
    expect(submitted.json<Note>().submittedAt).toBe(clock.now().toISOString());

    const activity = (await get(`/api/cases/${caseId}/activity`)).json<ActivityPage>();
    const types = activity.items.filter((e) => e.subject.id === note.id).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(['note_drafted', 'note_submitted']));
  });

  it('never changes a submitted note; a correction is an amendment', async () => {
    const caseId = myOpenCase();
    const note = (await send('POST', '/api/notes', { caseId, ...draft, submit: true })).json<Note>();
    const edit = await send('PATCH', `/api/notes/${note.id}`, { version: note.version, body: 'Changed' });
    expect(edit.statusCode).toBe(400);

    const amended = await send('POST', `/api/notes/${note.id}/amendments`, { body: 'Correction: it was the mobile.' });
    expect(amended.statusCode).toBe(201);
    const after = amended.json<Note>();
    expect(after.body).toBe(draft.body);
    expect(after.amendments.map((a) => a.body)).toEqual(['Correction: it was the mobile.']);
  });

  it('returns 409 with the current draft when the version is stale', async () => {
    const note = (await send('POST', '/api/notes', { caseId: myOpenCase(), ...draft })).json<Note>();
    await send('PATCH', `/api/notes/${note.id}`, { version: note.version, subject: 'Second try' });
    const stale = await send('PATCH', `/api/notes/${note.id}`, { version: note.version, subject: 'Third try' });
    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: Note }>().current.subject).toBe('Second try');
  });

  it('enforces who can write notes on the server', async () => {
    const caseId = myOpenCase();
    expect((await send('POST', '/api/notes', { caseId, ...draft }, OTHER_CM)).statusCode).toBe(403);
    expect((await send('POST', '/api/notes', { caseId, ...draft }, DIRECTOR)).statusCode).toBe(403);
    expect((await send('POST', '/api/notes', { caseId, ...draft }, 'USR-sup-reyes')).statusCode).toBe(201);
  });

  it('filters by type and validates input', async () => {
    const caseId = myOpenCase();
    const page = (await get(`/api/cases/${caseId}/notes?type=administrative`)).json<NotePage>();
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((n) => n.type === 'administrative')).toBe(true);
    expect((await get(`/api/cases/${caseId}/notes?type=diagnosis`)).statusCode).toBe(400);
    expect(
      (await send('POST', '/api/notes', { caseId, type: 'general_update', subject: ' ', body: 'x' })).statusCode,
    ).toBe(400);
  });
});
