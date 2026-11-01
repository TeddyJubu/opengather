import { hostname } from 'node:os';
import { PgBoss, fromDrizzle } from 'pg-boss';
import { createDb, sql, type Tx } from '@opengather/db';
import { DIAGNOSTIC_EMAIL_JOB, type SystemDeps } from '@opengather/domain';
import type { Config } from './config.ts';
import { createSmtpEmail } from './smtp-email.ts';

const QUEUES = [{ name: DIAGNOSTIC_EMAIL_JOB, options: { retryLimit: 3, retryBackoff: true } }];

export interface Runtime {
  config: Config;
  deps: SystemDeps;
  boss: PgBoss;
  /** Starts pg-boss (installing its own schema if needed) and ensures queues exist. Idempotent. */
  ready(): Promise<void>;
  /**
   * Runs fn in one database transaction. Jobs passed to `enqueue` are written by pg-boss inside that same transaction
   * (its supported `fromDrizzle` adapter), so they commit or roll back with the business rows: the job table is the
   * outbox (ADR-023).
   */
  transaction<T>(fn: (tx: Tx, enqueue: (name: string, data: object) => Promise<string>) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

// Composition root shared by web and worker so both run the same domain services against the same adapters.
export function createRuntime(config: Config, role: 'web' | 'worker'): Runtime {
  const { db, pool } = createDb(config.databaseUrl);
  // Only the worker runs pg-boss maintenance and cron; the web process just enqueues.
  const boss = new PgBoss({ connectionString: config.databaseUrl, supervise: role === 'worker', schedule: role === 'worker' });
  boss.on('error', (err) => console.error(`[pg-boss:${role}]`, err));

  let started: Promise<void> | undefined;
  const ready = () =>
    (started ??= (async () => {
      await boss.start();
      for (const q of QUEUES) if (!(await boss.getQueue(q.name))) await boss.createQueue(q.name, q.options);
    })().catch((err: unknown) => {
      started = undefined;
      throw err;
    }));

  const deps: SystemDeps = {
    db,
    email: createSmtpEmail(config.smtpUrl, config.mailFrom, config.mode === 'production'),
    mode: config.mode,
    now: () => new Date(),
    mail: { from: config.mailFrom, diagnosticRecipient: config.diagnosticRecipient },
    jobs: {
      async enqueue(name, data) {
        await ready();
        const id = await boss.send(name, data);
        if (!id) throw new Error(`Job was not enqueued: ${name}`);
        return id;
      },
    },
  };

  return {
    config,
    deps,
    boss,
    ready,
    async transaction(fn) {
      await ready();
      return db.transaction((tx) =>
        fn(tx, async (name, data) => {
          const id = await boss.send(name, data, { db: fromDrizzle(tx, sql) });
          if (!id) throw new Error(`Job was not enqueued: ${name}`);
          return id;
        }),
      );
    },
    async close() {
      try {
        await boss.stop({ graceful: true, timeout: 10_000 });
      } finally {
        await pool.end();
      }
    },
  };
}

export const workerId = () => `${hostname()}-${process.pid}`;
