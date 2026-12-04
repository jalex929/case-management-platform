import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Configuration comes from the environment. The only secret is ANTHROPIC_API_KEY, read in server.ts. */
export const DB_FILE = process.env['DB_FILE'] ?? resolve(here, '../data/dev.db');
mkdirSync(dirname(DB_FILE), { recursive: true });

export const PORT = Number(process.env['PORT'] ?? 3000);
export const HOST = process.env['HOST'] ?? '127.0.0.1';
/** Set FIXED_NOW (ISO timestamp) to freeze the clock, e.g. for E2E runs and screenshots. */
export const FIXED_NOW = process.env['FIXED_NOW'];
export const CORS_ORIGIN = process.env['CORS_ORIGIN'] ?? 'http://localhost:4200';
/** Shared public demo: reset the data every N minutes (DECISIONS 2026-12-02: 60 in production). Unset = never. */
export const DEMO_RESET_MINUTES = process.env['DEMO_RESET_MINUTES']
  ? Number(process.env['DEMO_RESET_MINUTES'])
  : undefined;
/** Production: serve the built web app from this folder (e.g. apps/web/dist/web/browser). */
export const STATIC_DIR = process.env['STATIC_DIR'];
/** AI summaries. The key stays on the server; unset = the feature is off. */
export const ANTHROPIC_API_KEY = process.env['ANTHROPIC_API_KEY'];
export const AI_SUMMARY_MODEL = process.env['AI_SUMMARY_MODEL'] ?? 'claude-opus-5-5';
/** Estimated dollars per UTC day across all visitors (DECISIONS 2026-12-03). */
export const AI_DAILY_BUDGET_USD = Number(process.env['AI_DAILY_BUDGET_USD'] ?? 0.25);
