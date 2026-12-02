import { todayIn } from 'contracts';

/** Injected clock (ADR 0005): tests and E2E runs use a fixed time so "overdue" is deterministic. */
export interface Clock {
  now(): Date;
  timeZone: string;
}

export const DEMO_TIME_ZONE = 'America/Chicago';

export function systemClock(timeZone = DEMO_TIME_ZONE): Clock {
  return { now: () => new Date(), timeZone };
}

export function fixedClock(iso: string, timeZone = DEMO_TIME_ZONE): Clock {
  const t = new Date(iso);
  return { now: () => new Date(t), timeZone };
}

export const today = (clock: Clock) => todayIn(clock.now(), clock.timeZone);
export const nowIso = (clock: Clock) => clock.now().toISOString();
