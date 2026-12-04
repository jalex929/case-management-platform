import { buildApp } from './app.ts';
import { fixedClock, systemClock, today } from './clock.ts';
import { anthropicComplete, createSummarizer, DEFAULT_LIMITS } from './ai/summary.ts';
import {
  AI_DAILY_BUDGET_USD,
  AI_SUMMARY_MODEL,
  ANTHROPIC_API_KEY,
  CORS_ORIGIN,
  DB_FILE,
  DEMO_RESET_MINUTES,
  FIXED_NOW,
  HOST,
  PORT,
  STATIC_DIR,
} from './config.ts';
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
  trustProxy: !!STATIC_DIR, // production runs behind DigitalOcean's proxy
  ...(ANTHROPIC_API_KEY
    ? {
        summarizer: createSummarizer(anthropicComplete(ANTHROPIC_API_KEY, AI_SUMMARY_MODEL), {
          ...DEFAULT_LIMITS,
          dailyBudgetUsd: AI_DAILY_BUDGET_USD,
        }),
      }
    : {}),
});
app.log.info(ANTHROPIC_API_KEY ? `AI summaries on (${AI_SUMMARY_MODEL}).` : 'AI summaries off: no ANTHROPIC_API_KEY.');
if (DEMO_RESET_MINUTES) scheduleDemoReset(db, clock, DEMO_RESET_MINUTES, app.log);
await app.listen({ port: PORT, host: HOST });
