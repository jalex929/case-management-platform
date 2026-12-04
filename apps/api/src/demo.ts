/**
 * Shared public demo (DECISIONS.md 2026-12-02, Jay's): one set of synthetic data that every visitor
 * uses, reset to a fresh seed on a fixed schedule so whatever a visitor typed disappears quickly.
 */
import { today, type Clock } from './clock.ts';
import type { Db } from './db.ts';
import { seed } from './seed/seed.ts';

/** Children before parents, so foreign keys never block the delete. */
const TABLES = [
  'activity_events',
  'note_amendments',
  'notes',
  'tasks',
  'cases',
  'members',
  'users',
  'teams',
  'counters',
] as const;

/** Replace all data with a fresh seed, in one transaction: readers see the old data or the new, never half. */
export function resetDemoData(db: Db, clock: Clock): void {
  db.transaction(() => {
    for (const table of TABLES) db.prepare(`DELETE FROM ${table}`).run();
    seed(db, { now: clock.now(), today: today(clock) });
  })();
}

/** The next reset strictly after `now`, on an `everyMinutes` boundary (e.g. the top of the hour). */
export function nextResetAt(now: Date, everyMinutes: number): Date {
  const step = everyMinutes * 60_000;
  return new Date((Math.floor(now.getTime() / step) + 1) * step);
}

/** Reset on every boundary until stopped. Uses real time even when the data clock is frozen. */
export function scheduleDemoReset(
  db: Db,
  clock: Clock,
  everyMinutes: number,
  log: { info(msg: string): void; error(obj: object, msg: string): void },
): () => void {
  let timer: NodeJS.Timeout;
  const arm = () => {
    timer = setTimeout(
      () => {
        try {
          resetDemoData(db, clock);
          log.info('Shared demo: data reset to a fresh synthetic seed.');
        } catch (err) {
          log.error({ err: { message: (err as Error).message } }, 'Shared demo: reset failed');
        }
        arm();
      },
      nextResetAt(new Date(), everyMinutes).getTime() - Date.now(),
    );
    timer.unref();
  };
  arm();
  return () => clearTimeout(timer);
}
