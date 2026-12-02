import { describe, expect, it } from 'vitest';
import {
  addDays,
  applyTaskStatus,
  attentionReasons,
  isDateOnly,
  isOverdue,
  isUpcoming,
  todayIn,
} from './rules.ts';

describe('dates', () => {
  it('todayIn uses the demo timezone, not UTC', () => {
    // 03:00 UTC on Dec 2 is still Dec 1 in Chicago.
    expect(todayIn(new Date('2026-12-02T03:00:00Z'), 'America/Chicago')).toBe('2026-12-01');
    expect(todayIn(new Date('2026-12-02T15:00:00Z'), 'America/Chicago')).toBe('2026-12-02');
  });

  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('isDateOnly accepts real calendar dates only', () => {
    expect(isDateOnly('2026-12-02')).toBe(true);
    expect(isDateOnly('2026-02-30')).toBe(false);
    expect(isDateOnly('2026-12-02T00:00:00Z')).toBe(false);
  });
});

describe('isOverdue (computed, never stored)', () => {
  const today = '2026-12-02';
  it('is overdue when open or in progress and due before today', () => {
    expect(isOverdue({ status: 'open', dueDate: '2026-12-01' }, today)).toBe(true);
    expect(isOverdue({ status: 'in_progress', dueDate: '2026-11-01' }, today)).toBe(true);
  });
  it('is not overdue on the due date itself', () => {
    expect(isOverdue({ status: 'open', dueDate: today }, today)).toBe(false);
  });
  it('is never overdue once completed or cancelled, or with no due date', () => {
    expect(isOverdue({ status: 'completed', dueDate: '2026-01-01' }, today)).toBe(false);
    expect(isOverdue({ status: 'cancelled', dueDate: '2026-01-01' }, today)).toBe(false);
    expect(isOverdue({ status: 'open', dueDate: null }, today)).toBe(false);
  });
});

describe('isUpcoming', () => {
  const today = '2026-12-02';
  it('includes today through the next 7 days for active tasks', () => {
    expect(isUpcoming({ status: 'open', dueDate: today }, today)).toBe(true);
    expect(isUpcoming({ status: 'open', dueDate: '2026-12-09' }, today)).toBe(true);
    expect(isUpcoming({ status: 'open', dueDate: '2026-12-10' }, today)).toBe(false);
    expect(isUpcoming({ status: 'open', dueDate: '2026-12-01' }, today)).toBe(false);
    expect(isUpcoming({ status: 'completed', dueDate: today }, today)).toBe(false);
  });
});

describe('applyTaskStatus keeps completedAt consistent with status', () => {
  const now = '2026-12-02T16:00:00.000Z';
  it('sets completedAt when completing', () => {
    expect(applyTaskStatus({ status: 'open', completedAt: null }, 'completed', now)).toEqual({
      status: 'completed',
      completedAt: now,
    });
  });
  it('clears completedAt when reopening', () => {
    expect(applyTaskStatus({ status: 'completed', completedAt: now }, 'open', now)).toEqual({
      status: 'open',
      completedAt: null,
    });
  });
  it('keeps the original completedAt if already completed', () => {
    const earlier = '2026-11-01T10:00:00.000Z';
    expect(applyTaskStatus({ status: 'completed', completedAt: earlier }, 'completed', now).completedAt).toBe(
      earlier,
    );
  });
});

describe('attentionReasons (explicit operational rules, not risk scores)', () => {
  it('returns nothing for a case with no overdue work', () => {
    expect(attentionReasons({ overdueTaskCount: 0 })).toEqual([]);
  });
  it('labels overdue tasks with a readable count', () => {
    expect(attentionReasons({ overdueTaskCount: 1 })).toEqual([{ rule: 'overdue_task', label: '1 overdue task' }]);
    expect(attentionReasons({ overdueTaskCount: 3 })[0]?.label).toBe('3 overdue tasks');
  });
});
