import { desc, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { workerHeartbeats } from './schema.ts';

export async function ping(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}

export async function upsertWorkerHeartbeat(db: Db, workerId: string, startedAt: Date, seenAt: Date): Promise<void> {
  await db
    .insert(workerHeartbeats)
    .values({ workerId, startedAt, lastSeenAt: seenAt })
    .onConflictDoUpdate({ target: workerHeartbeats.workerId, set: { startedAt, lastSeenAt: seenAt } });
}

export async function latestWorkerHeartbeat(db: Db) {
  const [row] = await db.select().from(workerHeartbeats).orderBy(desc(workerHeartbeats.lastSeenAt)).limit(1);
  return row ?? null;
}
