import { describe, expect, it } from 'vitest';
import { formatDate, formatTimestamp, quickDueDates, relativeDue } from './dates';

describe('dates', () => {
  it('adds the year to a timestamp only when it is not the current year', () => {
    const tz = 'America/Chicago';
    expect(formatTimestamp('2026-12-01T17:05:00Z', tz, '2026-12-03')).toBe('Dec 1, 11:05 AM');
    expect(formatTimestamp('2025-12-13T17:44:00Z', tz, '2026-12-03')).toBe(
      'Dec 13, 2025, 11:44 AM',
    );
  });

  it('formats a calendar date without shifting it by timezone', () => {
    expect(formatDate('2026-12-03')).toBe('Thu, Dec 3, 2026');
    expect(formatDate(null)).toBe('None');
  });

  it('describes due dates in plain language', () => {
    const today = '2026-12-02';
    expect(relativeDue('2026-12-02', today)).toBe('Today');
    expect(relativeDue('2026-12-03', today)).toBe('Tomorrow');
    expect(relativeDue('2026-12-09', today)).toBe('In 7 days');
    expect(relativeDue('2026-12-01', today, { overdueWord: true })).toBe('1 day overdue');
    expect(relativeDue('2026-11-14', today, { overdueWord: true })).toBe('18 days overdue');
    expect(relativeDue('2026-11-30', today)).toBe('2 days ago');
  });

  it('offers quick due dates relative to the server today', () => {
    expect(quickDueDates('2026-12-30').map((q) => q.value)).toEqual([
      '2026-12-31',
      '2027-01-02',
      '2027-01-06',
    ]);
  });
});
