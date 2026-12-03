import { buildApp } from './app.ts';
import { fixedClock, systemClock, today } from './clock.ts';
import { CORS_ORIGIN, DB_FILE, DEMO_RESET_MINUTES, FIXED_NOW, HOST, PORT, STATIC_DIR } from './config.ts';
import { scheduleDemoReset } from './demo.ts';
import { isEmpty, openDb } from './db.ts';
import { seed } from './seed/seed.ts';

const clock = FIXED_NOW ? fixedClock(FIXED_NOW) : systemClock();
const db = openDb(DB_FILE);
if (isEmpty(db)) {
  seed(db, { now: clock.now(), today: today(clock) });
  console.log('Empty database: seeded synthetic data.');
}
const app = await buildApp({
  db,
  clock,
  logger: true,
  corsOrigin: CORS_ORIGIN,
  demoResetMinutes: DEMO_RESET_MINUTES,
  staticDir: STATIC_DIR,
});
if (DEMO_RESET_MINUTES) scheduleDemoReset(db, clock, DEMO_RESET_MINUTES, app.log);
await app.listen({ port: PORT, host: HOST });
