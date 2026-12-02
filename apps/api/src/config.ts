import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Configuration comes from the environment (no secrets exist in this demo). */
export const DB_FILE = process.env['DB_FILE'] ?? resolve(here, '../data/dev.db');
mkdirSync(dirname(DB_FILE), { recursive: true });

export const PORT = Number(process.env['PORT'] ?? 3000);
export const HOST = process.env['HOST'] ?? '127.0.0.1';
/** Set FIXED_NOW (ISO timestamp) to freeze the clock, e.g. for E2E runs and screenshots. */
export const FIXED_NOW = process.env['FIXED_NOW'];
export const CORS_ORIGIN = process.env['CORS_ORIGIN'] ?? 'http://localhost:4200';
