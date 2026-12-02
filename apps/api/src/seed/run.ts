/** Reset the local database to fresh synthetic data: npm run seed */
import { rmSync } from 'node:fs';
import { systemClock, today } from '../clock.ts';
import { openDb } from '../db.ts';
import { DB_FILE } from '../config.ts';
import { seed } from './seed.ts';

for (const suffix of ['', '-wal', '-shm']) rmSync(DB_FILE + suffix, { force: true });
const clock = systemClock();
const db = openDb(DB_FILE);
seed(db, { now: clock.now(), today: today(clock) });
const n = db.prepare('SELECT (SELECT count(*) FROM cases) c, (SELECT count(*) FROM tasks) t').get() as {
  c: number;
  t: number;
};
console.log(`Seeded ${n.c} cases and ${n.t} tasks into ${DB_FILE}`);
db.close();
