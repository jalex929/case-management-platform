/**
 * Business rules shared by the API and the web app. Pure functions only: no I/O, no clock.
 * "Today" is always passed in, so the rules are deterministic and testable (see ADR 0005).
 */
import type { AttentionReason, TaskStatus } from './schemas.ts';

/** A calendar date with no time or timezone: YYYY-MM-DD. */
export type DateOnly = string;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateOnly(value: string): boolean {
  const m = DATE_ONLY.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value;
}

/** The calendar date at `now` in `timeZone`. */
export function todayIn(now: Date, timeZone: string): DateOnly {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    now,
  );
}

export function addDays(date: DateOnly, days: number): DateOnly {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const ACTIVE: ReadonlySet<TaskStatus> = new Set(['open', 'in_progress']);

export function isActiveTask(task: { status: TaskStatus }): boolean {
  return ACTIVE.has(task.status);
}

/** Overdue is computed from status and due date. It is never stored. */
export function isOverdue(task: { status: TaskStatus; dueDate: DateOnly | null }, today: DateOnly): boolean {
  return isActiveTask(task) && task.dueDate !== null && task.dueDate < today;
}

export const UPCOMING_DAYS = 7;

/** Active and due from today through the next 7 days. */
export function isUpcoming(task: { status: TaskStatus; dueDate: DateOnly | null }, today: DateOnly): boolean {
  return (
    isActiveTask(task) && task.dueDate !== null && task.dueDate >= today && task.dueDate <= addDays(today, UPCOMING_DAYS)
  );
}

/** Change a task's status, keeping completedAt set if and only if the task is completed. */
export function applyTaskStatus(
  task: { status: TaskStatus; completedAt: string | null },
  next: TaskStatus,
  nowIso: string,
): { status: TaskStatus; completedAt: string | null } {
  if (next === 'completed') return { status: next, completedAt: task.completedAt ?? nowIso };
  return { status: next, completedAt: null };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * "Needs attention" rules. Each one is explicit, named and shown to the user. They are operational
 * reminders, not clinical risk predictions. More rules arrive with notes, assessments and care plans.
 */
export function attentionReasons(facts: { overdueTaskCount: number }): AttentionReason[] {
  const reasons: AttentionReason[] = [];
  if (facts.overdueTaskCount > 0) {
    reasons.push({ rule: 'overdue_task', label: plural(facts.overdueTaskCount, 'overdue task') });
  }
  return reasons;
}
