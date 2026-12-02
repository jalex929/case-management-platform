/** Writes the OpenAPI document generated from the live route schemas: npm run openapi -w api */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildApp } from './app.ts';
import { fixedClock } from './clock.ts';
import { openDb } from './db.ts';

const app = await buildApp({ db: openDb(':memory:'), clock: fixedClock('2026-12-02T15:00:00Z') });
await app.ready();
const out = resolve(import.meta.dirname, '../../../docs/api/openapi.generated.json');
writeFileSync(out, JSON.stringify(app.swagger(), null, 2) + '\n');
console.log(`Wrote ${out}`);
