import { inject, Pipe, PipeTransform } from '@angular/core';
import { addDays } from 'contracts/web';
import { DemoSession } from '../core/session';

/** Calendar date (YYYY-MM-DD) as "Thu, Dec 3, 2026". Parsed as UTC so it never shifts a day. */
export function formatDate(date: string | null | undefined): string {
  if (!date) return 'None';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Plain-language distance from today: "Today", "Tomorrow", "In 5 days", "3 days overdue". */
export function relativeDue(
  date: string | null | undefined,
  today: string,
  opts: { overdueWord?: boolean } = {},
): string {
  if (!date) return 'No due date';
  const days = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return opts.overdueWord ? '1 day overdue' : 'Yesterday';
  if (days > 1) return `In ${days} days`;
  return opts.overdueWord ? `${-days} days overdue` : `${-days} days ago`;
}

/**
 * Timestamp in the demo timezone: "Dec 1, 11:05 AM". The year is added when it differs from
 * the server's today, so last year's "Dec 13" can't read as a date still to come.
 */
export function formatTimestamp(iso: string, timeZone: string, today?: string): string {
  const date = new Date(iso);
  const year = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone }).format(date);
  const showYear = today !== undefined && year !== today.slice(0, 4);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(showYear ? { year: 'numeric' } : {}),
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(date);
}

export const quickDueDates = (today: string) => [
  { label: 'Tomorrow', value: addDays(today, 1) },
  { label: 'In 3 days', value: addDays(today, 3) },
  { label: 'In 1 week', value: addDays(today, 7) },
];

@Pipe({ name: 'date8601' })
export class DatePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatDate(value);
  }
}

@Pipe({ name: 'timestamp', pure: false })
export class TimestampPipe implements PipeTransform {
  private readonly session = inject(DemoSession);
  transform(value: string): string {
    return formatTimestamp(value, this.session.timeZone(), this.session.today());
  }
}

@Pipe({ name: 'relativeDue', pure: false })
export class RelativeDuePipe implements PipeTransform {
  private readonly session = inject(DemoSession);
  transform(value: string | null | undefined, overdueWord = true): string {
    return relativeDue(value, this.session.today(), { overdueWord });
  }
}
