/**
 * Data access. SQL lives here and nowhere else. Every write records its ActivityEvent in the same
 * transaction, so the timeline can never disagree with the data (ADR 0004).
 *
 * The SQL "overdue" condition mirrors isOverdue() from contracts; test/consistency.test.ts checks
 * that the two agree on every seeded task.
 */
import {
  applyTaskStatus,
  attentionReasons,
  isOverdue,
  type ActivityEvent,
  type CaseDetail,
  type CasePatch,
  type Note,
  type NoteAmendmentCreate,
  type NoteCreate,
  type NotePatch,
  type NoteQuery,
  type NoteType,
  type CaseQueueQuery,
  type CaseQueueRow,
  type CaseSort,
  type CaseStatus,
  type DashboardScope,
  type DateOnly,
  type Organization,
  type Priority,
  type MemberHome,
  type Role,
  type TaskCreate,
  type TaskPatch,
  type TaskQuery,
  type TaskStatus,
  type TaskWithMember,
  type StaffMember,
  type Team,
  type TeamSummary,
  type User,
  type WorkloadRow,
  LABELS,
} from 'contracts';
import { nextId, type Db } from './db.ts';
import { conflict, forbidden, invalid, notFound } from './errors.ts';
import { toMemberHome } from './member-home.ts';

const ACTIVE = `status IN ('open','in_progress')`;

const CASE_BASE = `
WITH t AS (
  SELECT case_id,
    SUM(CASE WHEN ${ACTIVE} THEN 1 ELSE 0 END) AS open_count,
    SUM(CASE WHEN ${ACTIVE} AND due_date IS NOT NULL AND due_date < @today THEN 1 ELSE 0 END) AS overdue_count,
    MIN(CASE WHEN ${ACTIVE} THEN due_date END) AS next_follow_up
  FROM tasks GROUP BY case_id
),
a AS (SELECT case_id, MAX(occurred_at) AS last_activity FROM activity_events GROUP BY case_id)
SELECT c.id, c.member_id, c.team_id, tm.name AS team_name, c.assigned_user_id, c.status, c.priority, c.summary, c.hold_reason, c.opened_at, c.updated_at, c.version,
  m.first_name, m.last_name, m.preferred_name, m.preferred_contact_method, m.date_of_birth, m.created_at AS member_created_at,
  u.display_name AS assignee_name, u.role AS assignee_role,
  COALESCE(t.open_count, 0) AS open_count, COALESCE(t.overdue_count, 0) AS overdue_count, t.next_follow_up,
  COALESCE(a.last_activity, c.opened_at) AS last_activity
FROM cases c
JOIN members m ON m.id = c.member_id
JOIN teams tm ON tm.id = c.team_id
LEFT JOIN users u ON u.id = c.assigned_user_id
LEFT JOIN t ON t.case_id = c.id
LEFT JOIN a ON a.case_id = c.id`;

interface CaseSqlRow {
  id: string;
  member_id: string;
  team_id: string;
  team_name: string;
  assigned_user_id: string | null;
  status: CaseStatus;
  priority: Priority;
  summary: string;
  hold_reason: string | null;
  opened_at: string;
  updated_at: string;
  version: number;
  first_name: string;
  last_name: string;
  preferred_name: string | null;
  preferred_contact_method: CaseDetail['member']['preferredContactMethod'];
  date_of_birth: string;
  member_created_at: string;
  assignee_name: string | null;
  assignee_role: Role | null;
  open_count: number;
  overdue_count: number;
  next_follow_up: string | null;
  last_activity: string;
}

const SORT_SQL: Record<CaseSort, string> = {
  nextFollowUp: 'next_follow_up IS NULL, next_follow_up ASC',
  '-nextFollowUp': 'next_follow_up IS NULL, next_follow_up DESC',
  lastActivity: 'last_activity ASC',
  '-lastActivity': 'last_activity DESC',
  memberName: 'last_name COLLATE NOCASE ASC, first_name COLLATE NOCASE ASC',
  '-memberName': 'last_name COLLATE NOCASE DESC, first_name COLLATE NOCASE DESC',
};

export const displayName = (r: { first_name: string; last_name: string; preferred_name: string | null }) =>
  `${r.preferred_name ?? r.first_name} ${r.last_name}`;

const assigneeOf = (r: CaseSqlRow): User | null =>
  r.assigned_user_id
    ? { id: r.assigned_user_id, displayName: r.assignee_name ?? '', role: r.assignee_role ?? 'case_manager' }
    : null;

function toQueueRow(r: CaseSqlRow): CaseQueueRow {
  return {
    caseId: r.id,
    member: { id: r.member_id, displayName: displayName(r) },
    assignee: assigneeOf(r),
    status: r.status,
    priority: r.priority,
    lastActivityAt: r.last_activity,
    nextFollowUp: r.next_follow_up,
    openTaskCount: r.open_count,
    overdueTaskCount: r.overdue_count,
    attention: attentionReasons({ overdueTaskCount: r.overdue_count }),
    version: r.version,
  };
}

function toCaseDetail(r: CaseSqlRow): CaseDetail {
  return {
    id: r.id,
    member: {
      id: r.member_id,
      firstName: r.first_name,
      lastName: r.last_name,
      preferredName: r.preferred_name,
      preferredContactMethod: r.preferred_contact_method,
      dateOfBirth: r.date_of_birth,
      createdAt: r.member_created_at,
    },
    assignee: assigneeOf(r),
    team: { id: r.team_id, name: r.team_name },
    status: r.status,
    priority: r.priority,
    summary: r.summary,
    holdReason: r.status === 'on_hold' ? r.hold_reason : null,
    openedAt: r.opened_at,
    updatedAt: r.updated_at,
    lastActivityAt: r.last_activity,
    nextFollowUp: r.next_follow_up,
    openTaskCount: r.open_count,
    overdueTaskCount: r.overdue_count,
    version: r.version,
    attention: attentionReasons({ overdueTaskCount: r.overdue_count }),
  };
}

function csv<T extends string>(value: string | undefined, allowed: readonly T[], field: string): T[] {
  if (!value) return [];
  const parts = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const bad = parts.filter((p) => !allowed.includes(p as T));
  if (bad.length) throw invalid(`Unknown ${field}: ${bad.join(', ')}`, { [field]: `Allowed: ${allowed.join(', ')}` });
  return parts as T[];
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export function createRepo(db: Db) {
  const userById = db.prepare('SELECT id, display_name AS displayName, role FROM users WHERE id = ?');

  function getUser(id: string): User | undefined {
    return userById.get(id) as User | undefined;
  }

  /** A member signing in to the member view: their own id, their name, the member role. */
  function getMemberUser(id: string): User | undefined {
    const r = db.prepare('SELECT id, first_name, last_name, preferred_name FROM members WHERE id = ?').get(id) as
      { id: string; first_name: string; last_name: string; preferred_name: string | null } | undefined;
    return r ? { id: r.id, displayName: displayName(r), role: 'member' } : undefined;
  }

  /** The member's own case in plain words. Their most recent case if they have more than one. */
  function memberHome(memberId: string, today: DateOnly): MemberHome {
    const c = db.prepare('SELECT id FROM cases WHERE member_id = ? ORDER BY opened_at DESC LIMIT 1').get(memberId) as
      { id: string } | undefined;
    const r = c ? caseRow(c.id, today) : undefined;
    if (!r) throw notFound('Your case');
    const cm = r.assigned_user_id
      ? (db.prepare('SELECT display_name AS displayName, title FROM users WHERE id = ?').get(r.assigned_user_id) as {
          displayName: string;
          title: string;
        })
      : null;
    const next = db
      .prepare(
        `SELECT MIN(due_date) AS d FROM tasks WHERE case_id = ? AND ${ACTIVE} AND due_date IS NOT NULL AND due_date >= ?`,
      )
      .get(r.id, today) as { d: string | null };
    return toMemberHome({
      caseId: r.id,
      firstName: r.preferred_name ?? r.first_name,
      status: r.status,
      holdReason: r.hold_reason,
      caseManager: cm,
      team: { id: r.team_id, name: r.team_name },
      nextDate: next.d,
      preferredContactMethod: r.preferred_contact_method,
    });
  }

  /** Everyone in the department, director first, then supervisors, then case managers. */
  function listUsers(): StaffMember[] {
    return db
      .prepare(
        `SELECT id, display_name AS displayName, role, title, team_id AS teamId FROM users
         ORDER BY CASE role WHEN 'administrator' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END, display_name`,
      )
      .all() as StaffMember[];
  }

  function listTeams(): Team[] {
    return db
      .prepare(
        'SELECT id, name, focus, supervisor_id AS supervisorId, caseload_target AS caseloadTarget FROM teams ORDER BY id',
      )
      .all() as Team[];
  }

  function getOrganization(): Organization {
    const director = db.prepare(`SELECT id FROM users WHERE role = 'administrator' ORDER BY id LIMIT 1`).get() as
      { id: string } | undefined;
    return { name: 'Care Management department', directorId: director?.id ?? '', teams: listTeams() };
  }

  /** The team a user belongs to (null for the director). */
  function teamOf(userId: string): string | null {
    return (
      (db.prepare('SELECT team_id FROM users WHERE id = ?').get(userId) as { team_id: string | null } | undefined)
        ?.team_id ?? null
    );
  }

  /** 'mine' means the signed-in user's team; a user without a team matches no cases. */
  const resolveTeam = (team: string, me: User) => (team === 'mine' ? (teamOf(me.id) ?? '__none__') : team);

  function caseRow(id: string, today: DateOnly): CaseSqlRow | undefined {
    return db.prepare(`SELECT * FROM (${CASE_BASE}) WHERE id = @id`).get({ today, id }) as CaseSqlRow | undefined;
  }

  function getCase(id: string, today: DateOnly): CaseDetail {
    const r = caseRow(id, today);
    if (!r) throw notFound(`Case ${id}`);
    return toCaseDetail(r);
  }

  function listCases(q: CaseQueueQuery, me: User, today: DateOnly) {
    const where: string[] = [];
    const params: Record<string, unknown> = { today };
    const statuses = csv(q.status, ['open', 'in_progress', 'on_hold', 'closed'] as const, 'status');
    const priorities = csv(q.priority, ['low', 'normal', 'high'] as const, 'priority');
    if (statuses.length) where.push(`status IN (${statuses.map((s) => `'${s}'`).join(',')})`);
    if (priorities.length) where.push(`priority IN (${priorities.map((s) => `'${s}'`).join(',')})`);
    if (q.assignee === 'unassigned') where.push('assigned_user_id IS NULL');
    else if (q.assignee) {
      where.push('assigned_user_id = @assignee');
      params['assignee'] = q.assignee === 'me' ? me.id : q.assignee;
    }
    if (q.team) {
      where.push('team_id = @team');
      params['team'] = resolveTeam(q.team, me);
    }
    if (q.overdue) where.push('overdue_count > 0');
    // Mirrors attentionReasons(): today the only rule is "has an overdue task".
    if (q.needsAttention) where.push(`overdue_count > 0 AND status <> 'closed'`);
    if (q.q?.trim()) {
      params['q'] = `%${likeEscape(q.q.trim().toLowerCase())}%`;
      where.push(
        `(lower(first_name || ' ' || last_name) LIKE @q ESCAPE '\\' OR lower(COALESCE(preferred_name,'') || ' ' || last_name) LIKE @q ESCAPE '\\'
          OR lower(member_id) LIKE @q ESCAPE '\\' OR lower(id) LIKE @q ESCAPE '\\')`,
      );
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const total = (db.prepare(`SELECT count(*) AS n FROM (${CASE_BASE}) ${whereSql}`).get(params) as { n: number }).n;
    const rows = db
      .prepare(
        `SELECT * FROM (${CASE_BASE}) ${whereSql} ORDER BY ${SORT_SQL[q.sort ?? 'nextFollowUp']}, id LIMIT @limit OFFSET @offset`,
      )
      .all({ ...params, limit: pageSize, offset: (page - 1) * pageSize }) as CaseSqlRow[];
    return { items: rows.map(toQueueRow), total, page, pageSize };
  }

  // ---------- tasks ----------
  interface TaskSqlRow {
    id: string;
    case_id: string;
    assigned_user_id: string;
    assignee_name: string;
    assignee_role: Role;
    title: string;
    description: string;
    status: TaskStatus;
    priority: Priority;
    due_date: string | null;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
    version: number;
    first_name: string;
    last_name: string;
    preferred_name: string | null;
  }
  const TASK_BASE = `SELECT t.*, u.display_name AS assignee_name, u.role AS assignee_role, m.first_name, m.last_name, m.preferred_name
    FROM tasks t JOIN users u ON u.id = t.assigned_user_id JOIN cases c ON c.id = t.case_id JOIN members m ON m.id = c.member_id`;

  const toTask = (r: TaskSqlRow, today: DateOnly): TaskWithMember => ({
    id: r.id,
    caseId: r.case_id,
    assignee: { id: r.assigned_user_id, displayName: r.assignee_name, role: r.assignee_role },
    title: r.title,
    description: r.description,
    status: r.status,
    priority: r.priority,
    dueDate: r.due_date,
    completedAt: r.completed_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version,
    overdue: isOverdue({ status: r.status, dueDate: r.due_date }, today),
    memberDisplayName: displayName(r),
  });

  function getTask(id: string, today: DateOnly): TaskWithMember {
    const r = db.prepare(`${TASK_BASE} WHERE t.id = ?`).get(id) as TaskSqlRow | undefined;
    if (!r) throw notFound(`Task ${id}`);
    return toTask(r, today);
  }

  function listTasks(q: TaskQuery, me: User, today: DateOnly) {
    const where: string[] = [];
    const params: Record<string, unknown> = { today };
    if (q.caseId) {
      where.push('t.case_id = @caseId');
      params['caseId'] = q.caseId;
    }
    if (q.team) {
      where.push('c.team_id = @team');
      params['team'] = resolveTeam(q.team, me);
    }
    if (q.assignee) {
      where.push('t.assigned_user_id = @assignee');
      params['assignee'] = q.assignee === 'me' ? me.id : q.assignee;
    }
    const statuses = csv(q.status, ['open', 'in_progress', 'completed', 'cancelled'] as const, 'status');
    if (statuses.length) where.push(`t.status IN (${statuses.map((s) => `'${s}'`).join(',')})`);
    if (q.overdue) where.push(`t.${ACTIVE} AND t.due_date IS NOT NULL AND t.due_date < @today`);
    if (q.upcoming) {
      where.push(`t.${ACTIVE} AND t.due_date >= @today AND t.due_date <= date(@today, '+7 days')`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const dir = q.sort === '-dueDate' ? 'DESC' : 'ASC';
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const total = (db.prepare(`SELECT count(*) AS n FROM (${TASK_BASE} ${whereSql})`).get(params) as { n: number }).n;
    const rows = db
      .prepare(
        `${TASK_BASE} ${whereSql} ORDER BY t.due_date IS NULL, t.due_date ${dir}, t.id LIMIT @limit OFFSET @offset`,
      )
      .all({ ...params, limit: pageSize, offset: (page - 1) * pageSize }) as TaskSqlRow[];
    return { items: rows.map((r) => toTask(r, today)), total, page, pageSize };
  }

  // ---------- permissions (enforced here, not just hidden in the UI) ----------
  function assertCanWriteCase(me: User, caseId: string, today: DateOnly) {
    const c = caseRow(caseId, today);
    if (!c) throw notFound(`Case ${caseId}`);
    if (me.role === 'supervisor' && c.team_id === teamOf(me.id)) return c;
    if (me.role === 'case_manager' && c.assigned_user_id === me.id) return c;
    throw forbidden(
      me.role === 'administrator'
        ? 'Administrators cannot change case work in this demo.'
        : me.role === 'supervisor'
          ? `This case belongs to the ${c.team_name} team. Only its supervisor can change it.`
          : 'Only the assigned case manager or their supervisor can change work on this case.',
    );
  }

  /** Tasks go to someone on the case's team: one of its case managers or its supervisor. */
  function assertAssignable(userId: string, caseTeamId: string): User {
    const u = getUser(userId);
    if (!u || u.role === 'administrator')
      throw invalid('Choose a case manager or supervisor.', { assignedUserId: 'Not assignable' });
    if (teamOf(u.id) !== caseTeamId)
      throw invalid(`${u.displayName} isn't on this case's team.`, { assignedUserId: 'Choose someone on the team' });
    return u;
  }

  const insEvent = db.prepare(
    'INSERT INTO activity_events(id, case_id, type, actor_id, occurred_at, subject_kind, subject_id, summary) VALUES (?,?,?,?,?,?,?,?)',
  );
  const recordEvent = (
    caseId: string,
    type: string,
    actor: User,
    when: string,
    kind: string,
    id: string,
    summary: string,
  ) => insEvent.run(nextId(db, 'event', 'EVT-', 7), caseId, type, actor.id, when, kind, id, summary);

  function createTask(input: TaskCreate, me: User, now: string, today: DateOnly): TaskWithMember {
    return db.transaction(() => {
      const c = assertCanWriteCase(me, input.caseId, today);
      if (c.status === 'closed') throw invalid('This case is closed. Reopen it before adding tasks.');
      const assignee = assertAssignable(input.assignedUserId ?? me.id, c.team_id);
      const id = nextId(db, 'task', 'TSK-', 6);
      const title = input.title.trim();
      if (!title) throw invalid('Enter a task title.', { title: 'Required' });
      db.prepare(
        `INSERT INTO tasks(id, case_id, assigned_user_id, created_by, title, description, status, priority, due_date, completed_at, created_at, updated_at, version)
         VALUES (?,?,?,?,?,?, 'open', ?, ?, NULL, ?, ?, 1)`,
      ).run(
        id,
        input.caseId,
        assignee.id,
        me.id,
        title,
        input.description?.trim() ?? '',
        input.priority ?? 'normal',
        input.dueDate,
        now,
        now,
      );
      recordEvent(input.caseId, 'task_created', me, now, 'task', id, `Task created: ${title} (due ${input.dueDate})`);
      return getTask(id, today);
    })();
  }

  function updateTask(id: string, patch: TaskPatch, me: User, now: string, today: DateOnly): TaskWithMember {
    return db.transaction(() => {
      const before = getTask(id, today);
      const c = assertCanWriteCase(me, before.caseId, today);
      if (patch.version !== before.version) throw conflict(before);

      const changes: string[] = [];
      let type = 'task_updated';
      const next = { ...before };
      if (patch.title !== undefined && patch.title.trim() !== before.title) {
        if (!patch.title.trim()) throw invalid('Enter a task title.', { title: 'Required' });
        next.title = patch.title.trim();
        changes.push('title');
      }
      if (patch.description !== undefined && patch.description !== before.description) {
        next.description = patch.description;
        changes.push('description');
      }
      if (patch.priority !== undefined && patch.priority !== before.priority) {
        next.priority = patch.priority;
        changes.push(`priority to ${LABELS.priority[patch.priority]}`);
      }
      if (patch.dueDate !== undefined && patch.dueDate !== before.dueDate) {
        next.dueDate = patch.dueDate;
        changes.push(`due date to ${patch.dueDate ?? 'none'}`);
      }
      if (patch.assignedUserId !== undefined && patch.assignedUserId !== before.assignee.id) {
        const u = assertAssignable(patch.assignedUserId, c.team_id);
        next.assignee = u;
        changes.push(`assignee to ${u.displayName}`);
      }
      if (patch.status !== undefined && patch.status !== before.status) {
        const s = applyTaskStatus(before, patch.status, now);
        next.status = s.status;
        next.completedAt = s.completedAt;
        type =
          s.status === 'completed'
            ? 'task_completed'
            : s.status === 'cancelled'
              ? 'task_cancelled'
              : before.status === 'completed' || before.status === 'cancelled'
                ? 'task_reopened'
                : 'task_updated';
        if (type === 'task_updated') changes.push(`status to ${LABELS.taskStatus[s.status]}`);
      }
      if (!changes.length && type === 'task_updated') return before; // nothing changed: no new version, no event

      db.prepare(
        `UPDATE tasks SET title=?, description=?, priority=?, due_date=?, assigned_user_id=?, status=?, completed_at=?, updated_at=?, version=version+1
         WHERE id=? AND version=?`,
      ).run(
        next.title,
        next.description,
        next.priority,
        next.dueDate,
        next.assignee.id,
        next.status,
        next.completedAt,
        now,
        id,
        before.version,
      );

      const verb =
        type === 'task_completed'
          ? 'Task completed'
          : type === 'task_cancelled'
            ? 'Task cancelled'
            : type === 'task_reopened'
              ? 'Task reopened'
              : 'Task updated';
      const detail = changes.length ? `: ${next.title} (${changes.join(', ')})` : `: ${next.title}`;
      recordEvent(before.caseId, type, me, now, 'task', id, verb + detail);
      return getTask(id, today);
    })();
  }

  // ---------- case assignment ----------
  /**
   * Supervisor assign (an unassigned case) or rebalance (an active case to another case manager).
   * Only the case's own team supervisor; the assignee must be a case manager on the case's team.
   */
  function assignCase(id: string, patch: CasePatch, me: User, now: string, today: DateOnly): CaseDetail {
    return db.transaction(() => {
      const c = caseRow(id, today);
      if (!c) throw notFound(`Case ${id}`);
      if (me.role !== 'supervisor' || c.team_id !== teamOf(me.id))
        throw forbidden(
          me.role === 'administrator'
            ? 'Administrators cannot change case work in this demo.'
            : me.role === 'supervisor'
              ? `This case belongs to the ${c.team_name} team. Only its supervisor can assign it.`
              : "Only the team's supervisor can assign or reassign cases.",
        );
      if (patch.version !== c.version) throw conflict(toCaseDetail(c));
      if (c.status === 'closed') throw invalid('This case is closed. Reopen it before assigning it.');
      const u = getUser(patch.assignedUserId);
      if (!u || u.role !== 'case_manager')
        throw invalid('Choose a case manager.', { assignedUserId: 'Choose a case manager' });
      if (teamOf(u.id) !== c.team_id)
        throw invalid(`${u.displayName} isn't on this case's team.`, {
          assignedUserId: 'Choose someone on the team',
        });
      if (u.id === c.assigned_user_id) return toCaseDetail(c); // nothing changed: no new version, no event

      db.prepare('UPDATE cases SET assigned_user_id=?, updated_at=?, version=version+1 WHERE id=? AND version=?').run(
        u.id,
        now,
        id,
        c.version,
      );
      const from = assigneeOf(c);
      recordEvent(
        id,
        from ? 'case_reassigned' : 'case_assigned',
        me,
        now,
        'case',
        id,
        from ? `Case reassigned from ${from.displayName} to ${u.displayName}` : `Case assigned to ${u.displayName}`,
      );
      return getCase(id, today);
    })();
  }

  // ---------- notes ----------
  interface NoteSqlRow {
    id: string;
    case_id: string;
    author_id: string;
    author_name: string;
    author_role: Role;
    type: NoteType;
    subject: string;
    body: string;
    status: 'draft' | 'submitted';
    created_at: string;
    updated_at: string;
    submitted_at: string | null;
    version: number;
  }
  const NOTE_BASE = `SELECT n.*, u.display_name AS author_name, u.role AS author_role FROM notes n JOIN users u ON u.id = n.author_id`;
  const amendmentsOf = db.prepare(
    `SELECT a.id, a.body, a.created_at, u.id AS author_id, u.display_name, u.role FROM note_amendments a
     JOIN users u ON u.id = a.author_id WHERE a.note_id = ? ORDER BY a.created_at, a.id`,
  );
  const toNote = (r: NoteSqlRow): Note => ({
    id: r.id,
    caseId: r.case_id,
    type: r.type,
    subject: r.subject,
    body: r.body,
    status: r.status,
    author: { id: r.author_id, displayName: r.author_name, role: r.author_role },
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    submittedAt: r.submitted_at,
    version: r.version,
    amendments: (
      amendmentsOf.all(r.id) as Array<{
        id: string;
        body: string;
        created_at: string;
        author_id: string;
        display_name: string;
        role: Role;
      }>
    ).map((a) => ({
      id: a.id,
      body: a.body,
      createdAt: a.created_at,
      author: { id: a.author_id, displayName: a.display_name, role: a.role },
    })),
  });

  /** A draft belongs to its author until submitted; everyone who can see the case sees submitted notes. */
  function getNote(id: string, me: User): Note {
    const r = db.prepare(`${NOTE_BASE} WHERE n.id = ?`).get(id) as NoteSqlRow | undefined;
    if (!r || (r.status === 'draft' && r.author_id !== me.id)) throw notFound(`Note ${id}`);
    return toNote(r);
  }

  function listNotes(caseId: string, q: NoteQuery, me: User) {
    const where = ['n.case_id = @caseId', `(n.status = 'submitted' OR n.author_id = @me)`];
    const params: Record<string, unknown> = { caseId, me: me.id };
    const types = csv(
      q.type,
      ['phone_contact', 'appointment_coordination', 'general_update', 'follow_up_attempt', 'administrative'] as const,
      'type',
    );
    if (types.length) where.push(`n.type IN (${types.map((t) => `'${t}'`).join(',')})`);
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 50;
    const total = (db.prepare(`SELECT count(*) AS n FROM notes n ${whereSql}`).get(params) as { n: number }).n;
    // Drafts first (they need finishing), then newest first.
    const rows = db
      .prepare(
        `${NOTE_BASE} ${whereSql} ORDER BY n.status = 'submitted', COALESCE(n.submitted_at, n.updated_at) DESC, n.id DESC LIMIT @limit OFFSET @offset`,
      )
      .all({ ...params, limit: pageSize, offset: (page - 1) * pageSize }) as NoteSqlRow[];
    return { items: rows.map(toNote), total, page, pageSize };
  }

  function createNote(input: NoteCreate, me: User, now: string, today: DateOnly): Note {
    return db.transaction(() => {
      const c = assertCanWriteCase(me, input.caseId, today);
      if (c.status === 'closed') throw invalid('This case is closed. Reopen it before adding notes.');
      const subject = input.subject.trim();
      const body = input.body.trim();
      if (!subject) throw invalid('Enter a subject.', { subject: 'Required' });
      if (!body) throw invalid('Enter the note.', { body: 'Required' });
      const id = nextId(db, 'note', 'NTE-', 6);
      const submit = input.submit === true;
      db.prepare(
        `INSERT INTO notes(id, case_id, author_id, type, subject, body, status, created_at, updated_at, submitted_at, version)
         VALUES (?,?,?,?,?,?,?,?,?,?,1)`,
      ).run(
        id,
        input.caseId,
        me.id,
        input.type,
        subject,
        body,
        submit ? 'submitted' : 'draft',
        now,
        now,
        submit ? now : null,
      );
      recordEvent(
        input.caseId,
        submit ? 'note_submitted' : 'note_drafted',
        me,
        now,
        'note',
        id,
        `${submit ? 'Note submitted' : 'Note draft saved'}: ${subject}`,
      );
      return getNote(id, me);
    })();
  }

  function updateNote(id: string, patch: NotePatch, me: User, now: string, today: DateOnly): Note {
    return db.transaction(() => {
      const before = getNote(id, me);
      assertCanWriteCase(me, before.caseId, today);
      if (before.status === 'submitted') throw invalid('Submitted notes can’t be changed. Add an amendment instead.');
      if (before.author.id !== me.id) throw forbidden('Only the author can change a draft.');
      if (patch.version !== before.version) throw conflict(before);
      const next = {
        type: patch.type ?? before.type,
        subject: patch.subject !== undefined ? patch.subject.trim() : before.subject,
        body: patch.body !== undefined ? patch.body.trim() : before.body,
      };
      if (!next.subject) throw invalid('Enter a subject.', { subject: 'Required' });
      if (!next.body) throw invalid('Enter the note.', { body: 'Required' });
      const submit = patch.status === 'submitted';
      db.prepare(
        `UPDATE notes SET type=?, subject=?, body=?, status=?, submitted_at=?, updated_at=?, version=version+1 WHERE id=? AND version=?`,
      ).run(
        next.type,
        next.subject,
        next.body,
        submit ? 'submitted' : 'draft',
        submit ? now : null,
        now,
        id,
        before.version,
      );
      recordEvent(
        before.caseId,
        submit ? 'note_submitted' : 'note_draft_updated',
        me,
        now,
        'note',
        id,
        `${submit ? 'Note submitted' : 'Note draft updated'}: ${next.subject}`,
      );
      return getNote(id, me);
    })();
  }

  function amendNote(id: string, input: NoteAmendmentCreate, me: User, now: string, today: DateOnly): Note {
    return db.transaction(() => {
      const note = getNote(id, me);
      assertCanWriteCase(me, note.caseId, today);
      if (note.status !== 'submitted')
        throw invalid('Drafts can be edited directly; amendments are for submitted notes.');
      const body = input.body.trim();
      if (!body) throw invalid('Enter the amendment.', { body: 'Required' });
      db.prepare('INSERT INTO note_amendments(id, note_id, author_id, body, created_at) VALUES (?,?,?,?,?)').run(
        nextId(db, 'amendment', 'AMD-', 6),
        id,
        me.id,
        body,
        now,
      );
      recordEvent(note.caseId, 'note_amended', me, now, 'note', id, `Note amended: ${note.subject}`);
      return getNote(id, me);
    })();
  }

  // ---------- activity ----------
  function listActivity(opts: { caseId?: string; assignee?: string; team?: string; page: number; pageSize: number }) {
    const where: string[] = [];
    const params: Record<string, unknown> = {};
    if (opts.caseId) {
      where.push('e.case_id = @caseId');
      params['caseId'] = opts.caseId;
    }
    if (opts.assignee) {
      where.push('c.assigned_user_id = @assignee');
      params['assignee'] = opts.assignee;
    }
    if (opts.team) {
      where.push('c.team_id = @team');
      params['team'] = opts.team;
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const from = `FROM activity_events e JOIN users u ON u.id = e.actor_id JOIN cases c ON c.id = e.case_id JOIN members m ON m.id = c.member_id ${whereSql}`;
    const total = (db.prepare(`SELECT count(*) AS n ${from}`).get(params) as { n: number }).n;
    const rows = db
      .prepare(
        `SELECT e.*, u.display_name, u.role, m.first_name, m.last_name, m.preferred_name ${from} ORDER BY e.occurred_at DESC, e.id DESC LIMIT @limit OFFSET @offset`,
      )
      .all({ ...params, limit: opts.pageSize, offset: (opts.page - 1) * opts.pageSize }) as Array<{
      id: string;
      case_id: string;
      type: ActivityEvent['type'];
      actor_id: string;
      display_name: string;
      role: Role;
      occurred_at: string;
      subject_kind: string;
      subject_id: string;
      summary: string;
      first_name: string;
      last_name: string;
      preferred_name: string | null;
    }>;
    const items: ActivityEvent[] = rows.map((r) => ({
      id: r.id,
      caseId: r.case_id,
      memberDisplayName: displayName(r),
      type: r.type,
      actor: { id: r.actor_id, displayName: r.display_name, role: r.role },
      occurredAt: r.occurred_at,
      subject: { kind: r.subject_kind, id: r.subject_id },
      summary: r.summary,
    }));
    return { items, total, page: opts.page, pageSize: opts.pageSize };
  }

  // ---------- dashboard ----------
  /**
   * One dashboard, scoped by role: a case manager sees their own caseload, a supervisor their team,
   * the director the whole department. Same metrics, so the numbers roll up and can be compared.
   */
  function dashboard(me: User, now: string, today: DateOnly) {
    const teams = listTeams();
    const myTeamId = teamOf(me.id);
    const scope: DashboardScope =
      me.role === 'administrator' ? 'organization' : me.role === 'supervisor' ? 'team' : 'mine';
    const scopeTeam = scope === 'team' ? (myTeamId ?? '__none__') : undefined;
    const caseFilter = scope === 'mine' ? { assignee: me.id } : scopeTeam ? { team: scopeTeam } : {};
    const taskFilter = scope === 'mine' ? { assignee: me.id } : scopeTeam ? { team: scopeTeam } : {};

    const active = listCases({ ...caseFilter, pageSize: 100_000 }, me, today).items.filter(
      (c) => c.status !== 'closed',
    );
    const overdue = listTasks({ ...taskFilter, overdue: true, pageSize: 1 }, me, today).total;
    const upcoming = listTasks({ ...taskFilter, upcoming: true, pageSize: 8 }, me, today);
    const priorityWork = active
      .filter((c) => c.attention.length)
      .sort(
        (a, b) => b.overdueTaskCount - a.overdueTaskCount || (a.nextFollowUp ?? '').localeCompare(b.nextFollowUp ?? ''),
      )
      .slice(0, 8)
      .flatMap((c) =>
        c.attention.map((reason) => ({
          caseId: c.caseId,
          memberDisplayName: c.member.displayName,
          assigneeName: c.assignee?.displayName ?? null,
          reason,
        })),
      );

    const staff = listUsers().filter(
      (u) => u.role === 'case_manager' && (scope === 'organization' || (scope === 'team' && u.teamId === myTeamId)),
    );
    const workload: WorkloadRow[] = staff.map((u) => {
      const theirs = active.filter((c) => c.assignee?.id === u.id);
      return {
        user: { id: u.id, displayName: u.displayName, role: u.role },
        teamId: u.teamId ?? '',
        activeCases: theirs.length,
        needsAttention: theirs.filter((c) => c.attention.length).length,
        overdueTasks: listTasks({ assignee: u.id, overdue: true, pageSize: 1 }, me, today).total,
        caseloadTarget: teams.find((t) => t.id === u.teamId)?.caseloadTarget ?? 0,
      };
    });

    const teamSummaries: TeamSummary[] =
      scope !== 'organization'
        ? []
        : teams.map((t) => {
            const theirs = listCases({ team: t.id, pageSize: 100_000 }, me, today).items.filter(
              (c) => c.status !== 'closed',
            );
            const supervisor = getUser(t.supervisorId);
            return {
              team: t,
              supervisor: supervisor ?? { id: t.supervisorId, displayName: '', role: 'supervisor' },
              caseManagers: staff.filter((u) => u.teamId === t.id).length,
              activeCases: theirs.length,
              needsAttention: theirs.filter((c) => c.attention.length).length,
              overdueTasks: listTasks({ team: t.id, overdue: true, pageSize: 1 }, me, today).total,
              unassignedCases: theirs.filter((c) => !c.assignee).length,
            };
          });

    const teamName = teams.find((t) => t.id === myTeamId)?.name;
    return {
      asOf: now,
      today,
      scope,
      scopeLabel:
        scope === 'organization'
          ? 'Care Management department'
          : scope === 'team'
            ? `${teamName} team`
            : 'Your caseload',
      metrics: {
        activeCases: active.length,
        needsAttention: active.filter((c) => c.attention.length).length,
        overdueTasks: overdue,
        upcomingFollowUps: upcoming.total,
        unassignedCases: active.filter((c) => !c.assignee).length,
      },
      priorityWork,
      upcomingTasks: upcoming.items,
      recentActivity: listActivity({
        ...(scope === 'mine' ? { assignee: me.id } : scopeTeam ? { team: scopeTeam } : {}),
        page: 1,
        pageSize: 8,
      }).items,
      workload,
      teams: teamSummaries,
    };
  }

  return {
    getUser,
    getMemberUser,
    memberHome,
    listUsers,
    listTeams,
    getOrganization,
    getCase,
    listCases,
    getTask,
    listTasks,
    createTask,
    updateTask,
    assignCase,
    getNote,
    listNotes,
    createNote,
    updateNote,
    amendNote,
    listActivity,
    dashboard,
  };
}

export type Repo = ReturnType<typeof createRepo>;
