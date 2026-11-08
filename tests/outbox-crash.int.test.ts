// Bounded P0 investigation 4 (ADR-023): business commit + job in one transaction, and recovery after a worker crash.
// Real PostgreSQL, real pg-boss, real OS processes killed with SIGKILL. No mocks.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRuntime, loadConfig, type Runtime } from '@cool-events/adapters';
import { sql } from '@cool-events/db';
import { QUEUE, QUEUE_OPTIONS, confirmOrder, createSpikeTables, placeOrder } from './fixtures/outbox/spike.ts';
import { TEST_DATABASE_URL } from './env.ts';

const env = { COOL_EVENTS_MODE: 'test', DATABASE_URL: TEST_DATABASE_URL };
let rt: Runtime;

const count = async (table: 'spike_orders' | 'spike_attempts' | 'spike_effects', orderId: string) => {
  const col = table === 'spike_orders' ? sql.raw('id') : sql.raw('order_id');
  const { rows } = await rt.deps.db.execute<{ n: number }>(
    sql`select count(*)::int as n from ${sql.raw(table)} where ${col} = ${orderId}`,
  );
  return rows[0]!.n;
};
const jobsFor = (orderId: string) => rt.boss.findJobs<{ orderId: string }>(QUEUE, { data: { orderId } });

/** Runs the crash child and resolves with the signal that ended it. */
function crashChild(mode: 'in-transaction' | 'in-handler', orderId: string): Promise<NodeJS.Signals | null> {
  const child = spawn(process.execPath, [join(import.meta.dirname, 'fixtures/outbox/crash-child.ts'), mode, orderId], {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (_code, signal) => resolve(signal));
  });
}

beforeAll(async () => {
  rt = createRuntime(loadConfig(env), 'web');
  await rt.ready();
  if (!(await rt.boss.getQueue(QUEUE))) await rt.boss.createQueue(QUEUE, QUEUE_OPTIONS);
  await createSpikeTables(rt.deps.db);
});

afterAll(() => rt?.close());

describe('transactional enqueue (the pg-boss job table is the outbox)', () => {
  it('commits the business row and its job together', async () => {
    const jobId = await placeOrder(rt, 'order-commit');
    expect(await count('spike_orders', 'order-commit')).toBe(1);
    expect((await jobsFor('order-commit')).map((j) => j.id)).toEqual([jobId]);
    await rt.boss.deleteJob(QUEUE, jobId); // keep the queue holding only the crash test's job
  });

  it('rolls back the job when the business transaction fails', async () => {
    const failure = new Error('validation failed after enqueue');
    await expect(
      placeOrder(rt, 'order-rollback', async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(await count('spike_orders', 'order-rollback')).toBe(0);
    expect(await jobsFor('order-rollback')).toEqual([]);
  });

  it('leaves neither row nor job when the process dies before commit', async () => {
    expect(await crashChild('in-transaction', 'order-crash-commit')).toBe('SIGKILL');
    expect(await count('spike_orders', 'order-crash-commit')).toBe(0);
    expect(await jobsFor('order-crash-commit')).toEqual([]);
  });
});

describe('worker crash mid-job', () => {
  it('retries a job whose worker was killed, and the idempotent effect applies once', async () => {
    const orderId = 'order-crash-handler';
    const jobId = await placeOrder(rt, orderId);

    // The child claims the job, applies the effect, then dies before completing it.
    expect(await crashChild('in-handler', orderId)).toBe('SIGKILL');
    const [held] = await jobsFor(orderId);
    expect(held).toMatchObject({ id: jobId, state: 'active', retryCount: 0 });

    // A surviving worker: pg-boss supervision fails the expired claim into retry, then the job runs again.
    await new Promise((r) => setTimeout(r, (QUEUE_OPTIONS.expireInSeconds + 1) * 1000));
    await rt.boss.supervise(QUEUE);
    expect((await jobsFor(orderId))[0]).toMatchObject({ state: 'retry' });

    await rt.boss.work<{ orderId: string }>(QUEUE, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      await confirmOrder(rt.deps.db, job!.data.orderId, 'survivor');
    });
    await expect.poll(async () => (await jobsFor(orderId))[0]?.state, { timeout: 10_000 }).toBe('completed');
    expect((await jobsFor(orderId))[0]).toMatchObject({ id: jobId, retryCount: 1 });

    const { rows } = await rt.deps.db.execute<{ worker: string }>(
      sql`select worker from spike_attempts where order_id = ${orderId} order by worker`,
    );
    expect(rows.map((r) => r.worker)).toEqual(['crashed', 'survivor']); // at-least-once delivery: two attempts
    expect(await count('spike_effects', orderId)).toBe(1); // idempotent handler: one effect
  });
});
