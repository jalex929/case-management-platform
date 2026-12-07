/**
 * The REST contract. These TypeBox schemas validate requests in the API, generate the OpenAPI
 * document, and give the Angular app its types. One source, so the boundary cannot drift (ADR 0002).
 *
 * Conventions: timestamps are UTC ISO 8601 strings; date-only fields are YYYY-MM-DD.
 * Mutable records carry `version`; a PATCH must send the version it read, or it gets 409.
 */
import { Type, type Static, type TSchema } from 'typebox';

const DateOnly = (opts: { description?: string } = {}) => Type.String({ format: 'date', ...opts });
const Timestamp = () => Type.String({ format: 'date-time' });
const Nullable = <T extends TSchema>(t: T) => Type.Union([t, Type.Null()]);

export const Role = Type.Union([
  Type.Literal('case_manager'),
  Type.Literal('supervisor'),
  Type.Literal('administrator'),
  Type.Literal('member', {
    description: 'A member signed in to see their own case summary. Never a staff role; staff endpoints answer 403.',
  }),
]);
export const CaseStatus = Type.Union([
  Type.Literal('open'),
  Type.Literal('in_progress'),
  Type.Literal('on_hold'),
  Type.Literal('closed'),
]);
export const Priority = Type.Union([Type.Literal('low'), Type.Literal('normal'), Type.Literal('high')], {
  description: 'Operational priority set by people. Not a clinical risk score.',
});
export const TaskStatus = Type.Union([
  Type.Literal('open'),
  Type.Literal('in_progress'),
  Type.Literal('completed'),
  Type.Literal('cancelled'),
]);
export const ActivityType = Type.Union([
  Type.Literal('case_opened'),
  Type.Literal('task_created'),
  Type.Literal('task_updated'),
  Type.Literal('task_completed'),
  Type.Literal('task_cancelled'),
  Type.Literal('task_reopened'),
  Type.Literal('case_status_changed'),
  Type.Literal('case_assigned'),
  Type.Literal('case_reassigned'),
  Type.Literal('note_drafted'),
  Type.Literal('note_draft_updated'),
  Type.Literal('note_submitted'),
  Type.Literal('note_amended'),
  Type.Literal('assessment_submitted'),
  Type.Literal('care_plan_created'),
]);
export const AttentionRule = Type.Union([
  Type.Literal('overdue_task'),
  Type.Literal('stale_draft_assessment'),
  Type.Literal('plan_review_due'),
  Type.Literal('unsubmitted_note'),
]);

export const ApiError = Type.Object({
  code: Type.Union([
    Type.Literal('validation_failed'),
    Type.Literal('unauthorized'),
    Type.Literal('forbidden'),
    Type.Literal('not_found'),
    Type.Literal('conflict'),
    Type.Literal('rate_limited'),
    Type.Literal('unavailable'),
    Type.Literal('internal'),
  ]),
  message: Type.String({ description: 'Safe and human-readable. Never a stack trace.' }),
  fieldErrors: Type.Optional(Type.Record(Type.String(), Type.String())),
  current: Type.Optional(Type.Unknown({ description: 'On 409: the record as it is now.' })),
});

export const User = Type.Object({ id: Type.String(), displayName: Type.String(), role: Role });

/** A person in the organization: who they are, their job title and the team they belong to. */
export const StaffMember = Type.Object({
  ...User.properties,
  title: Type.String(),
  teamId: Nullable(Type.String({ description: 'Null for the department director' })),
});

export const Team = Type.Object({
  id: Type.String(),
  name: Type.String(),
  focus: Type.String({ description: 'Which members this team works with' }),
  supervisorId: Type.String(),
  caseloadTarget: Type.Integer({ description: 'Active cases a case manager on this team usually carries' }),
});

/** How the department is set up: a director, and teams each led by a supervisor. */
export const Organization = Type.Object({
  name: Type.String(),
  directorId: Type.String(),
  teams: Type.Array(Team),
});

export const Member = Type.Object({
  id: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
  preferredName: Nullable(Type.String()),
  preferredContactMethod: Nullable(
    Type.Union([Type.Literal('phone'), Type.Literal('email'), Type.Literal('text'), Type.Literal('mail')]),
  ),
  dateOfBirth: DateOnly(),
  createdAt: Timestamp(),
});

export const AttentionReason = Type.Object({ rule: AttentionRule, label: Type.String() });

export const CaseQueueRow = Type.Object({
  caseId: Type.String(),
  member: Type.Object({ id: Type.String(), displayName: Type.String() }),
  assignee: Nullable(User),
  status: CaseStatus,
  priority: Priority,
  lastActivityAt: Timestamp(),
  nextFollowUp: Nullable(DateOnly()),
  openTaskCount: Type.Integer(),
  overdueTaskCount: Type.Integer(),
  attention: Type.Array(AttentionReason),
  /** Sent back on PATCH /cases/:id so a supervisor can assign straight from a list. */
  version: Type.Integer(),
});

const pageOf = <T extends TSchema>(item: T) =>
  Type.Object({ items: Type.Array(item), total: Type.Integer(), page: Type.Integer(), pageSize: Type.Integer() });

export const CaseQueuePage = pageOf(CaseQueueRow);

export const CASE_SORTS = [
  'nextFollowUp',
  '-nextFollowUp',
  'lastActivity',
  '-lastActivity',
  'memberName',
  '-memberName',
] as const;

export const CaseQueueQuery = Type.Object({
  q: Type.Optional(Type.String({ maxLength: 100 })),
  team: Type.Optional(Type.String({ description: "Team id, or 'mine' for the signed-in user's team" })),
  status: Type.Optional(Type.String({ description: 'Comma-separated CaseStatus values' })),
  priority: Type.Optional(Type.String({ description: 'Comma-separated Priority values' })),
  assignee: Type.Optional(Type.String({ description: "User id, 'me' or 'unassigned'" })),
  overdue: Type.Optional(Type.Boolean()),
  needsAttention: Type.Optional(Type.Boolean()),
  sort: Type.Optional(Type.Union(CASE_SORTS.map((s) => Type.Literal(s)))),
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 25 })),
});

export const CaseDetail = Type.Object({
  id: Type.String(),
  member: Member,
  assignee: Nullable(User),
  team: Type.Object({ id: Type.String(), name: Type.String() }),
  status: CaseStatus,
  priority: Priority,
  summary: Type.String(),
  holdReason: Nullable(Type.String({ description: 'Why the case is paused. Set only when status is on_hold.' })),
  openedAt: Timestamp(),
  updatedAt: Timestamp(),
  lastActivityAt: Timestamp(),
  nextFollowUp: Nullable(DateOnly()),
  openTaskCount: Type.Integer(),
  overdueTaskCount: Type.Integer(),
  version: Type.Integer(),
  attention: Type.Array(AttentionReason),
});

export const Task = Type.Object({
  id: Type.String(),
  caseId: Type.String(),
  assignee: User,
  title: Type.String(),
  description: Type.String(),
  status: TaskStatus,
  priority: Priority,
  dueDate: Nullable(DateOnly()),
  completedAt: Nullable(Timestamp()),
  createdAt: Timestamp(),
  updatedAt: Timestamp(),
  version: Type.Integer(),
  overdue: Type.Boolean({ description: 'Computed from status and due date. Never stored.' }),
});

export const TaskWithMember = Type.Intersect([Task, Type.Object({ memberDisplayName: Type.String() })]);

export const TaskCreate = Type.Object(
  {
    caseId: Type.String(),
    title: Type.String({ minLength: 1, maxLength: 120 }),
    description: Type.Optional(Type.String({ maxLength: 2000 })),
    assignedUserId: Type.Optional(Type.String({ description: 'Defaults to the current user' })),
    priority: Type.Optional(Priority),
    dueDate: DateOnly(),
  },
  { additionalProperties: false },
);

/** Supervisor assign or rebalance: the case's team supervisor picks one of the team's case managers. */
export const CasePatch = Type.Object(
  {
    version: Type.Integer(),
    assignedUserId: Type.String({ maxLength: 40 }),
  },
  { additionalProperties: false },
);

export const TaskPatch = Type.Object(
  {
    version: Type.Integer(),
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 120 })),
    description: Type.Optional(Type.String({ maxLength: 2000 })),
    assignedUserId: Type.Optional(Type.String()),
    priority: Type.Optional(Priority),
    dueDate: Type.Optional(Nullable(DateOnly())),
    status: Type.Optional(TaskStatus),
  },
  { additionalProperties: false },
);

export const TaskQuery = Type.Object({
  caseId: Type.Optional(Type.String()),
  team: Type.Optional(Type.String({ description: "Team id, or 'mine'" })),
  assignee: Type.Optional(Type.String({ description: "User id or 'me'" })),
  status: Type.Optional(Type.String({ description: 'Comma-separated TaskStatus values' })),
  overdue: Type.Optional(Type.Boolean()),
  upcoming: Type.Optional(Type.Boolean()),
  sort: Type.Optional(Type.Union([Type.Literal('dueDate'), Type.Literal('-dueDate')])),
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 25 })),
});

export const TaskPage = pageOf(TaskWithMember);

export const NoteType = Type.Union([
  Type.Literal('phone_contact'),
  Type.Literal('appointment_coordination'),
  Type.Literal('general_update'),
  Type.Literal('follow_up_attempt'),
  Type.Literal('administrative'),
]);
export const NoteStatus = Type.Union([Type.Literal('draft'), Type.Literal('submitted')]);

/** A correction added to a submitted note. The note itself never changes once submitted. */
export const NoteAmendment = Type.Object({
  id: Type.String(),
  author: User,
  body: Type.String(),
  createdAt: Timestamp(),
});

export const Note = Type.Object({
  id: Type.String(),
  caseId: Type.String(),
  type: NoteType,
  subject: Type.String(),
  body: Type.String(),
  status: NoteStatus,
  author: User,
  createdAt: Timestamp(),
  updatedAt: Timestamp(),
  submittedAt: Nullable(Timestamp()),
  version: Type.Integer(),
  amendments: Type.Array(NoteAmendment),
});

/** An AI-generated summary of a case's submitted notes. Never saved to the case record. */
/**
 * What a signed-in member sees about their own case, in plain words. Deliberately small: no notes,
 * no drafts, no task titles, no priority, no other members. Operational wording only.
 */
export const MemberHome = Type.Object({
  firstName: Type.String({ description: 'Preferred name if the member has one' }),
  caseId: Type.String(),
  status: CaseStatus,
  statusText: Type.String({ description: 'The case status in plain words' }),
  holdText: Nullable(Type.String({ description: 'Why the case is paused, in plain words. Null unless on hold.' })),
  caseManager: Nullable(Type.Object({ displayName: Type.String(), title: Type.String() })),
  team: Type.Object({
    name: Type.String(),
    phone: Type.String({ description: 'Fictional demo number' }),
    email: Type.String({ description: 'Fictional demo address' }),
    hours: Type.String(),
  }),
  nextContact: Nullable(
    Type.Object({
      date: DateOnly({ description: 'Next date the team plans to be in touch' }),
      text: Type.String({ description: 'What happens next, in plain words' }),
    }),
  ),
  preferredContactMethod: Member.properties.preferredContactMethod,
});

export const CaseSummary = Type.Object({
  caseId: Type.String(),
  summary: Type.String(),
  noteCount: Type.Integer({ description: 'How many submitted notes the summary was written from.' }),
  generatedAt: Timestamp(),
  model: Type.String(),
});

export const NoteCreate = Type.Object(
  {
    caseId: Type.String(),
    type: NoteType,
    subject: Type.String({ minLength: 1, maxLength: 120 }),
    body: Type.String({ minLength: 1, maxLength: 4000 }),
    submit: Type.Optional(Type.Boolean({ description: 'Submit now instead of saving a draft' })),
  },
  { additionalProperties: false },
);

/** Drafts only, by their author. Sending status 'submitted' submits the draft. */
export const NotePatch = Type.Object(
  {
    version: Type.Integer(),
    type: Type.Optional(NoteType),
    subject: Type.Optional(Type.String({ minLength: 1, maxLength: 120 })),
    body: Type.Optional(Type.String({ minLength: 1, maxLength: 4000 })),
    status: Type.Optional(Type.Literal('submitted')),
  },
  { additionalProperties: false },
);

export const NoteAmendmentCreate = Type.Object(
  { body: Type.String({ minLength: 1, maxLength: 2000 }) },
  { additionalProperties: false },
);

export const NoteQuery = Type.Object({
  type: Type.Optional(Type.String({ description: 'Comma-separated NoteType values' })),
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 50 })),
});

export const NotePage = pageOf(Note);

export const ActivityEvent = Type.Object({
  id: Type.String(),
  caseId: Type.String(),
  memberDisplayName: Type.String(),
  type: ActivityType,
  actor: User,
  occurredAt: Timestamp(),
  subject: Type.Object({ kind: Type.String(), id: Type.String() }),
  summary: Type.String(),
});

export const ActivityPage = pageOf(ActivityEvent);

/** Whose work the dashboard counts: a case manager's own, a supervisor's team, or the whole department. */
export const DashboardScope = Type.Union([Type.Literal('mine'), Type.Literal('team'), Type.Literal('organization')]);

export const WorkloadRow = Type.Object({
  user: User,
  teamId: Type.String(),
  activeCases: Type.Integer(),
  needsAttention: Type.Integer(),
  overdueTasks: Type.Integer(),
  caseloadTarget: Type.Integer(),
});

export const TeamSummary = Type.Object({
  team: Team,
  supervisor: User,
  caseManagers: Type.Integer(),
  activeCases: Type.Integer(),
  needsAttention: Type.Integer(),
  overdueTasks: Type.Integer(),
  unassignedCases: Type.Integer(),
});

export const DashboardSummary = Type.Object({
  asOf: Timestamp(),
  today: DateOnly(),
  scope: DashboardScope,
  scopeLabel: Type.String({ description: "e.g. 'Your caseload', 'Community Support team'" }),
  metrics: Type.Object({
    activeCases: Type.Integer(),
    needsAttention: Type.Integer(),
    overdueTasks: Type.Integer(),
    upcomingFollowUps: Type.Integer({ description: 'Active tasks due today through the next 7 days' }),
    unassignedCases: Type.Integer({ description: 'Active cases in scope with no case manager' }),
  }),
  priorityWork: Type.Array(
    Type.Object({
      caseId: Type.String(),
      memberDisplayName: Type.String(),
      assigneeName: Nullable(Type.String()),
      reason: AttentionReason,
    }),
  ),
  upcomingTasks: Type.Array(TaskWithMember),
  recentActivity: Type.Array(ActivityEvent),
  workload: Type.Array(WorkloadRow, { description: 'Per case manager. Team and organization scopes only.' }),
  teams: Type.Array(TeamSummary, { description: 'Per team. Organization scope only.' }),
});

export type Role = Static<typeof Role>;
export type CaseStatus = Static<typeof CaseStatus>;
export type Priority = Static<typeof Priority>;
export type TaskStatus = Static<typeof TaskStatus>;
export type ActivityType = Static<typeof ActivityType>;
export type ApiError = Static<typeof ApiError>;
export type User = Static<typeof User>;
export type StaffMember = Static<typeof StaffMember>;
export type Team = Static<typeof Team>;
export type Organization = Static<typeof Organization>;
export type DashboardScope = Static<typeof DashboardScope>;
export type WorkloadRow = Static<typeof WorkloadRow>;
export type TeamSummary = Static<typeof TeamSummary>;
export type Member = Static<typeof Member>;
export type AttentionReason = Static<typeof AttentionReason>;
export type CaseQueueRow = Static<typeof CaseQueueRow>;
export type CaseQueuePage = Static<typeof CaseQueuePage>;
export type CaseQueueQuery = Static<typeof CaseQueueQuery>;
export type CaseSort = (typeof CASE_SORTS)[number];
export type CaseDetail = Static<typeof CaseDetail>;
export type Task = Static<typeof Task>;
export type TaskWithMember = Static<typeof TaskWithMember>;
export type TaskCreate = Static<typeof TaskCreate>;
export type TaskPatch = Static<typeof TaskPatch>;
export type CasePatch = Static<typeof CasePatch>;
export type TaskQuery = Static<typeof TaskQuery>;
export type TaskPage = Static<typeof TaskPage>;
export type NoteType = Static<typeof NoteType>;
export type NoteStatus = Static<typeof NoteStatus>;
export type NoteAmendment = Static<typeof NoteAmendment>;
export type Note = Static<typeof Note>;
export type CaseSummary = Static<typeof CaseSummary>;
export type MemberHome = Static<typeof MemberHome>;
export type NoteCreate = Static<typeof NoteCreate>;
export type NotePatch = Static<typeof NotePatch>;
export type NoteAmendmentCreate = Static<typeof NoteAmendmentCreate>;
export type NoteQuery = Static<typeof NoteQuery>;
export type NotePage = Static<typeof NotePage>;
export type ActivityEvent = Static<typeof ActivityEvent>;
export type ActivityPage = Static<typeof ActivityPage>;
export type DashboardSummary = Static<typeof DashboardSummary>;

export { LABELS } from './labels';
