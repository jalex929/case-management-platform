import Database from 'better-sqlite3';

export type Db = Database.Database;

/** Schema. Overdue is deliberately not a column: it is computed from status and due_date. */
const SCHEMA = `
-- supervisor_id has no foreign key: teams and users point at each other, and teams are inserted first.
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  focus TEXT NOT NULL,
  supervisor_id TEXT NOT NULL,
  caseload_target INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('case_manager','supervisor','administrator')),
  title TEXT NOT NULL,
  team_id TEXT REFERENCES teams(id)
);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  preferred_name TEXT,
  preferred_contact_method TEXT CHECK (preferred_contact_method IN ('phone','email','text','mail')),
  date_of_birth TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id),
  team_id TEXT NOT NULL REFERENCES teams(id),
  assigned_user_id TEXT REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('open','in_progress','on_hold','closed')),
  priority TEXT NOT NULL CHECK (priority IN ('low','normal','high')),
  summary TEXT NOT NULL,
  hold_reason TEXT,
  opened_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id),
  assigned_user_id TEXT NOT NULL REFERENCES users(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('open','in_progress','completed','cancelled')),
  priority TEXT NOT NULL CHECK (priority IN ('low','normal','high')),
  due_date TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK ((status = 'completed') = (completed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS tasks_case ON tasks(case_id);
CREATE INDEX IF NOT EXISTS tasks_assignee ON tasks(assigned_user_id, status, due_date);
-- Submitted notes are never edited: corrections go in note_amendments (brief: notes and activity).
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  type TEXT NOT NULL CHECK (type IN ('phone_contact','appointment_coordination','general_update','follow_up_attempt','administrative')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft','submitted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  submitted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK ((status = 'submitted') = (submitted_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS notes_case ON notes(case_id, created_at);
CREATE TABLE IF NOT EXISTS note_amendments (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES notes(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS amendments_note ON note_amendments(note_id);
CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id),
  type TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id),
  occurred_at TEXT NOT NULL,
  subject_kind TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  summary TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_case ON activity_events(case_id, occurred_at);
CREATE INDEX IF NOT EXISTS cases_team ON cases(team_id, assigned_user_id);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
`;

/** Bump when SCHEMA changes. The data is synthetic, so an older file is dropped and reseeded, not migrated. */
const SCHEMA_VERSION = 3;
const ALL_TABLES = [
  'activity_events',
  'note_amendments',
  'notes',
  'tasks',
  'cases',
  'members',
  'users',
  'teams',
  'counters',
];

export function openDb(file: string): Db {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  if ((db.pragma('user_version', { simple: true }) as number) < SCHEMA_VERSION) {
    db.pragma('foreign_keys = OFF');
    for (const t of ALL_TABLES) db.exec(`DROP TABLE IF EXISTS ${t}`);
    db.pragma(`user_version = ${SCHEMA_VERSION}`);
  }
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

/** Next sequential id, e.g. nextId(db, 'task', 'TSK-', 6) -> TSK-000123. */
export function nextId(db: Db, name: string, prefix: string, width: number): string {
  const row = db
    .prepare(
      'INSERT INTO counters(name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value',
    )
    .get(name) as { value: number };
  return prefix + String(row.value).padStart(width, '0');
}

export function isEmpty(db: Db): boolean {
  return (db.prepare('SELECT count(*) AS n FROM users').get() as { n: number }).n === 0;
}
