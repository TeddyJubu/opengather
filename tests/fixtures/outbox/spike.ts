// Bounded P0 investigation 4: a business command and its job commit in one transaction, and a handler stays correct
// when a worker dies mid-job. Shared by tests/outbox-crash.int.test.ts and the crash child it spawns.
import { sql, type Db, type Tx } from '@cool-events/db';
import type { Runtime } from '@cool-events/adapters';

export const QUEUE = 'spike-outbox-confirmation';
// Short expiry so a job held by a dead worker becomes retryable within the test; production queues tune this per job.
export const QUEUE_OPTIONS = { expireInSeconds: 1, retryLimit: 3 };

export async function createSpikeTables(db: Db): Promise<void> {
  await db.execute(sql`create table if not exists spike_orders (id text primary key)`);
  // One row per handler attempt: proves the retry really happened.
  await db.execute(sql`create table if not exists spike_attempts (order_id text not null, worker text not null)`);
  // The idempotent side effect: at most one row per order, however many attempts run.
  await db.execute(sql`create table if not exists spike_effects (order_id text primary key)`);
}

/** Business command: the order row and its confirmation job commit together or not at all. */
export function placeOrder(rt: Runtime, orderId: string, beforeCommit: (tx: Tx) => Promise<void> = async () => {}) {
  return rt.transaction(async (tx, enqueue) => {
    await tx.execute(sql`insert into spike_orders (id) values (${orderId})`);
    const jobId = await enqueue(QUEUE, { orderId });
    await beforeCommit(tx);
    return jobId;
  });
}

/** Handler body. The effect is keyed by the business id, so a retry after a crash cannot apply it twice. */
export async function confirmOrder(db: Db, orderId: string, worker: string): Promise<void> {
  await db.execute(sql`insert into spike_attempts (order_id, worker) values (${orderId}, ${worker})`);
  await db.execute(sql`insert into spike_effects (order_id) values (${orderId}) on conflict do nothing`);
}
