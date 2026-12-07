/**
 * Deterministic synthetic data. Same seed + same "today" = same database, so tests and screenshots
 * are repeatable. Every name is invented (surnames are made-up compounds) and every id is
 * obviously synthetic (MBR-, CASE-, TSK-). No real people, no real clinical content.
 */
import { addDays, type DateOnly } from 'contracts';
import { nextId, type Db } from '../db.ts';
import { seedNotes } from './notes.ts';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  'Avery',
  'Jordan',
  'Riley',
  'Morgan',
  'Casey',
  'Quinn',
  'Rowan',
  'Harper',
  'Emerson',
  'Sage',
  'Marisol',
  'Theo',
  'Imani',
  'Dmitri',
  'Lena',
  'Mateo',
  'Priya',
  'Owen',
  'Noor',
  'Calvin',
  'Beatrix',
  'Kenji',
  'Delia',
  'Hector',
  'Ines',
  'Tobias',
  'Wren',
  'Yusuf',
  'Odette',
  'Silas',
  'Lucia',
  'Bram',
  'Nadia',
  'Felix',
  'Ada',
  'Ruben',
  'Maeve',
  'Idris',
  'Clara',
  'Elio',
];
const SURNAME_A = [
  'Bright',
  'Fern',
  'Quill',
  'Marrow',
  'Ash',
  'Thistle',
  'Cobble',
  'Willow',
  'Hollow',
  'Lark',
  'Pebble',
  'Moss',
  'Amber',
  'Brook',
  'Copper',
  'Frost',
];
const SURNAME_B = ['water', 'by', 'stone', 'field', 'wick', 'more', 'dale', 'worth', 'ridge', 'hart', 'vale', 'combe'];
const PREFERRED = ['Avi', 'Jo', 'Ri', 'Mo', 'Cass', 'Q', 'Teddy', 'Lu'];
const CONTACT = ['phone', 'phone', 'phone', 'email', 'text', 'text', 'mail'] as const;

const SUMMARIES = [
  'Coordinating transportation for recurring appointments.',
  'Recently moved; updating contact details and appointment schedule.',
  'Follow-up on referral to community support services.',
  'Arranging home support visits and confirming schedule.',
  'Reviewing communication preferences after missed contacts.',
  'Supporting appointment coordination across two providers.',
  'Checking in after a change in daily living support needs.',
  'Confirming enrollment paperwork with the member.',
];
/** Tasks that fit each case's story (the same stories its notes tell). */
const TASKS_BY_SUMMARY: Record<string, string[]> = {
  'Coordinating transportation for recurring appointments.': [
    'Follow up on transportation request',
    'Confirm return ride times in writing',
    'Call member the evening before the next ride',
    'Review ride log with member',
    'Call member to confirm appointment',
  ],
  'Recently moved; updating contact details and appointment schedule.': [
    'Send updated contact form',
    'Confirm new address with scheduling offices',
    'Ask about closer appointment locations',
    'Mail appointment reminder letter',
    'Call member to confirm appointment',
  ],
  'Follow-up on referral to community support services.': [
    'Check referral status with community partner',
    'Arrange a ride for the first program visit',
    'Confirm intake call date',
    'Second contact attempt',
    'Call member after the first program visit',
  ],
  'Arranging home support visits and confirming schedule.': [
    'Confirm home visit schedule',
    'Ask agency to introduce the new support worker',
    'Confirm agency contact number with member',
    'Call member after the first visit',
    'Mail updated visit schedule',
  ],
  'Reviewing communication preferences after missed contacts.': [
    'Verify preferred contact method',
    'Second contact attempt',
    'Send text with office callback hours',
    'Update contact preferences in the case file',
    'Mail letter asking member to call the office',
  ],
  'Supporting appointment coordination across two providers.': [
    'Call member to confirm appointment',
    'Confirm records arrived at Riverside',
    'Book the next pair of visits',
    'Review appointment coordination notes',
    'Text appointment reminder the day before',
  ],
  'Checking in after a change in daily living support needs.': [
    'Follow up on errand program application',
    'Second contact attempt',
    'Share grocery delivery options with member',
    'Check bus route change with transit office',
    'Call member to confirm first errand visit',
  ],
  'Confirming enrollment paperwork with the member.': [
    'Check whether signed pages arrived',
    'Mail corrected page for member to date',
    'Send reminder letter with prepaid envelope',
    'Second contact attempt',
    'Confirm enrollment is complete',
  ],
};

/** The department: a director, and two teams that each serve a different group of members. */
export const ORGANIZATION = { name: 'Care Management department', directorId: 'USR-adm-novak' } as const;

export const TEAMS = [
  {
    id: 'TEAM-community',
    name: 'Community Support',
    focus: 'Members living at home who need help coordinating services and appointments.',
    supervisorId: 'USR-sup-reyes',
    caseloadTarget: 30,
  },
  {
    id: 'TEAM-transitions',
    name: 'Care Transitions',
    focus: 'Members moving between care settings, such as returning home after a hospital stay.',
    supervisorId: 'USR-sup-hargrove',
    caseloadTarget: 25,
  },
] as const;

type SeedUser = {
  id: string;
  displayName: string;
  role: 'case_manager' | 'supervisor' | 'administrator';
  title: string;
  teamId: string | null;
};

export const USERS: readonly SeedUser[] = [
  {
    id: 'USR-cm-alvarez',
    displayName: 'Dana Alvarez',
    role: 'case_manager',
    title: 'Case Manager',
    teamId: 'TEAM-community',
  },
  {
    id: 'USR-cm-okafor',
    displayName: 'Chris Okafor',
    role: 'case_manager',
    title: 'Senior Case Manager',
    teamId: 'TEAM-community',
  },
  {
    id: 'USR-cm-lindqvist',
    displayName: 'Sam Lindqvist',
    role: 'case_manager',
    title: 'Case Manager',
    teamId: 'TEAM-community',
  },
  {
    id: 'USR-cm-ferreira',
    displayName: 'Jamie Ferreira',
    role: 'case_manager',
    title: 'Case Manager',
    teamId: 'TEAM-community',
  },
  {
    id: 'USR-cm-moreau',
    displayName: 'Robin Moreau',
    role: 'case_manager',
    title: 'Senior Case Manager',
    teamId: 'TEAM-transitions',
  },
  {
    id: 'USR-cm-tanaka',
    displayName: 'Alex Tanaka',
    role: 'case_manager',
    title: 'Associate Case Manager',
    teamId: 'TEAM-transitions',
  },
  {
    id: 'USR-cm-brennan',
    displayName: 'Kai Brennan',
    role: 'case_manager',
    title: 'Case Manager',
    teamId: 'TEAM-transitions',
  },
  {
    id: 'USR-sup-reyes',
    displayName: 'Pat Reyes',
    role: 'supervisor',
    title: 'Case Management Supervisor',
    teamId: 'TEAM-community',
  },
  {
    id: 'USR-sup-hargrove',
    displayName: 'Lee Hargrove',
    role: 'supervisor',
    title: 'Case Management Supervisor',
    teamId: 'TEAM-transitions',
  },
  {
    id: 'USR-adm-novak',
    displayName: 'Jess Novak',
    role: 'administrator',
    title: 'Director of Care Management',
    teamId: null,
  },
];

export const DEFAULT_USER_ID = 'USR-cm-alvarez';
/**
 * The member the "View as: Member" option signs in as: Owen Copperdale, an active case of Dana's with
 * a follow-up coming up. The seed is deterministic, so this stays the same member after every reset.
 */
export const DEMO_MEMBER_ID = 'MBR-00071';
export const CASE_COUNT = 210;

/** Fill an empty database. `now` anchors every generated date (ADR 0005). */
export function seed(db: Db, opts: { now: Date; today: DateOnly; seed?: number }) {
  const rand = mulberry32(opts.seed ?? 20261202);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T;
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const at = (date: DateOnly, hour: number, minute = 0) =>
    `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`;
  const teams = TEAMS.map((t) => ({
    ...t,
    caseManagers: USERS.filter((u) => u.role === 'case_manager' && u.teamId === t.id),
  }));
  const staffCount = USERS.filter((u) => u.role === 'case_manager').length;

  const insTeam = db.prepare(
    'INSERT INTO teams(id, name, focus, supervisor_id, caseload_target) VALUES (?, ?, ?, ?, ?)',
  );
  const insUser = db.prepare('INSERT INTO users(id, display_name, role, title, team_id) VALUES (?, ?, ?, ?, ?)');
  const insMember = db.prepare(
    'INSERT INTO members(id, first_name, last_name, preferred_name, preferred_contact_method, date_of_birth, created_at) VALUES (?,?,?,?,?,?,?)',
  );
  const insCase = db.prepare(
    'INSERT INTO cases(id, member_id, team_id, assigned_user_id, status, priority, summary, opened_at, updated_at, version) VALUES (?,?,?,?,?,?,?,?,?,1)',
  );
  const insTask = db.prepare(
    `INSERT INTO tasks(id, case_id, assigned_user_id, created_by, title, description, status, priority, due_date, completed_at, created_at, updated_at, version)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)`,
  );
  const insEvent = db.prepare(
    'INSERT INTO activity_events(id, case_id, type, actor_id, occurred_at, subject_kind, subject_id, summary) VALUES (?,?,?,?,?,?,?,?)',
  );
  const event = (
    caseId: string,
    type: string,
    actor: string,
    when: string,
    kind: string,
    id: string,
    summary: string,
  ) => insEvent.run(nextId(db, 'event', 'EVT-', 7), caseId, type, actor, when, kind, id, summary);

  db.transaction(() => {
    for (const t of TEAMS) insTeam.run(t.id, t.name, t.focus, t.supervisorId, t.caseloadTarget);
    for (const u of USERS) insUser.run(u.id, u.displayName, u.role, u.title, u.teamId);

    for (let i = 0; i < CASE_COUNT; i++) {
      const memberId = nextId(db, 'member', 'MBR-', 5);
      const caseId = nextId(db, 'case', 'CASE-', 5);
      const first = pick(FIRST);
      const last = pick(SURNAME_A) + pick(SURNAME_B);
      const openedDate = addDays(opts.today, -int(10, 400));
      const opened = at(openedDate, int(14, 21), int(0, 59));
      insMember.run(
        memberId,
        first,
        last,
        rand() < 0.15 ? pick(PREFERRED) : null,
        pick(CONTACT),
        `${int(1940, 2006)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
        opened,
      );

      const r = rand();
      const status = r < 0.35 ? 'open' : r < 0.75 ? 'in_progress' : r < 0.85 ? 'on_hold' : 'closed';
      // Teams get cases in proportion to their size; about 1 in 20 is waiting for a case manager.
      const team = rand() < teams[0]!.caseManagers.length / staffCount ? teams[0]! : teams[1]!;
      const assignee = rand() < 0.05 && status !== 'closed' ? null : pick(team.caseManagers).id;
      const p = rand();
      const priority = p < 0.2 ? 'high' : p < 0.8 ? 'normal' : 'low';
      const opener = assignee ?? team.supervisorId;
      const summary = pick(SUMMARIES);
      insCase.run(caseId, memberId, team.id, assignee, status, priority, summary, opened, opened);
      event(caseId, 'case_opened', team.supervisorId, opened, 'case', caseId, `Case opened for ${first} ${last}`);

      // Edge cases on purpose: some active cases have no tasks (empty states).
      const taskCount = status === 'closed' ? int(1, 3) : rand() < 0.12 ? 0 : int(1, 5);
      const usedTitles = new Set<string>();
      for (let t = 0; t < taskCount; t++) {
        const taskId = nextId(db, 'task', 'TSK-', 6);
        const createdDate = addDays(
          opts.today,
          -int(1, Math.min(60, Math.max(2, daysBetween(openedDate, opts.today)))),
        );
        const created = at(createdDate, int(14, 22), int(0, 59));
        const due = addDays(opts.today, int(-20, 25));
        let tStatus: string;
        if (status === 'closed') tStatus = rand() < 0.8 ? 'completed' : 'cancelled';
        else if (due < opts.today) {
          // Past due dates are mostly done, as on a real caseload. About 1 in 7 is still open (overdue),
          // so a case manager sees a handful of overdue tasks, not most of their caseload.
          const s = rand();
          tStatus = s < 0.8 ? 'completed' : s < 0.86 ? 'cancelled' : s < 0.95 ? 'open' : 'in_progress';
        } else {
          const s = rand();
          tStatus = s < 0.6 ? 'open' : s < 0.9 ? 'in_progress' : s < 0.97 ? 'completed' : 'cancelled';
        }
        const owner = assignee ?? team.supervisorId;
        const completedAt =
          tStatus === 'completed' ? at(due < opts.today ? due : addDays(opts.today, -1), int(15, 22)) : null;
        const completedSafe = completedAt && completedAt < created ? created : completedAt;
        // Never the same task twice on one case: the next unused title from a random start.
        const titles = TASKS_BY_SUMMARY[summary]!;
        let ti = Math.floor(rand() * titles.length);
        while (usedTitles.has(titles[ti]!)) ti = (ti + 1) % titles.length;
        const title = titles[ti]!;
        usedTitles.add(title);
        insTask.run(
          taskId,
          caseId,
          owner,
          opener,
          title,
          '',
          tStatus,
          rand() < 0.2 ? 'high' : 'normal',
          due,
          completedSafe,
          created,
          completedSafe ?? created,
        );
        event(caseId, 'task_created', opener, created, 'task', taskId, `Task created: ${title}`);
        if (completedSafe)
          event(caseId, 'task_completed', owner, completedSafe, 'task', taskId, `Task completed: ${title}`);
      }

      // Supervisors hold a case review on some active cases, so they have work of their own.
      if (assignee && status !== 'closed' && rand() < 0.08) {
        const taskId = nextId(db, 'task', 'TSK-', 6);
        const cm = USERS.find((u) => u.id === assignee)!;
        const title = `Case review with ${cm.displayName.split(' ')[0]}`;
        const created = at(addDays(opts.today, -int(1, 10)), int(14, 20));
        insTask.run(
          taskId,
          caseId,
          team.supervisorId,
          team.supervisorId,
          title,
          '',
          'open',
          'normal',
          addDays(opts.today, int(0, 10)),
          null,
          created,
          created,
        );
        event(caseId, 'task_created', team.supervisorId, created, 'task', taskId, `Task created: ${title}`);
      }
    }

    seedNotes(db, { now: opts.now, today: opts.today, seed: opts.seed ?? 20261202 });
  })();
}

function daysBetween(a: DateOnly, b: DateOnly): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
