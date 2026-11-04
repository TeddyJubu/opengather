import { hostname } from 'node:os';
import { PgBoss, fromDrizzle } from 'pg-boss';
import { createDb, sql, type Tx } from '@opengather/db';
import {
  ACCOUNT_DELETE_JOB,
  AVATAR_JOB,
  DIAGNOSTIC_EMAIL_JOB,
  EVENT_EMAIL_JOB,
  EXPORT_JOB,
  SIGN_IN_CODE_JOB,
  type SystemDeps,
} from '@opengather/domain';
import { createAuth, type Auth } from './auth.ts';
import type { Config } from './config.ts';
import { createFileStorage, createSharpImages } from './media.ts';
import { createSmtpEmail } from './smtp-email.ts';

const QUEUES = [
  { name: DIAGNOSTIC_EMAIL_JOB, options: { retryLimit: 3, retryBackoff: true } },
  // A code is useless after its lifetime, so stop retrying well within it; finished jobs are purged after an hour.
  { name: SIGN_IN_CODE_JOB, options: { retryLimit: 5, retryBackoff: true, expireInSeconds: 60, deleteAfterSeconds: 3600 } },
  // One avatar re-encode is bounded by its 40 MP limit: well under a minute. After the retries the photo shows as failed.
  { name: AVATAR_JOB, options: { retryLimit: 3, retryBackoff: true, expireInSeconds: 60, deleteAfterSeconds: 3600 } },
  // AUTH-008. Both handlers are idempotent, so retries are safe; a deletion keeps retrying longer because it must finish.
  { name: EXPORT_JOB, options: { retryLimit: 3, retryBackoff: true, expireInSeconds: 300, deleteAfterSeconds: 86400 } },
  { name: ACCOUNT_DELETE_JOB, options: { retryLimit: 10, retryBackoff: true, expireInSeconds: 300 } },
  // INV-003, EVT-013: one email per job; the handler rechecks state and blocks at send time, so retries are safe. The
  // worker takes 10 at a time and sends them in turn, each bounded by the SMTP timeouts (25 s), so the lease covers a
  // whole slow batch: a lease that ran out mid-batch would hand a still-sending email to another worker.
  { name: EVENT_EMAIL_JOB, options: { retryLimit: 5, retryBackoff: true, expireInSeconds: 300, deleteAfterSeconds: 86400 } },
];

export interface Runtime {
  config: Config;
  deps: SystemDeps;
  auth: Auth;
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

  const transaction: Runtime['transaction'] = async (fn) => {
    await ready();
    return db.transaction((tx) =>
      fn(tx, async (name, data) => {
        const id = await boss.send(name, data, { db: fromDrizzle(tx, sql) });
        if (!id) throw new Error(`Job was not enqueued: ${name}`);
        return id;
      }),
    );
  };

  // eslint-disable-next-line prefer-const -- deps and auth refer to each other; auth is assigned right after deps.
  let auth: Auth;
  const deps: SystemDeps = {
    db,
    email: createSmtpEmail(config.smtpUrl, config.mailFrom, config.mode === 'production'),
    mode: config.mode,
    now: () => new Date(),
    mail: { from: config.mailFrom, diagnosticRecipient: config.diagnosticRecipient, publicUrl: config.publicUrl },
    transaction,
    authLimits: config.authLimits,
    storage: createFileStorage(config.storageRoot),
    images: createSharpImages(),
    signInCodes: {
      async current(email) {
        const { otp } = await auth.api.getVerificationOTP({ query: { email, type: 'sign-in' } });
        return otp;
      },
    },
    jobs: {
      async enqueue(name, data) {
        await ready();
        const id = await boss.send(name, data);
        if (!id) throw new Error(`Job was not enqueued: ${name}`);
        return id;
      },
    },
  };

  auth = createAuth(config, deps, db);

  return {
    config,
    deps,
    auth,
    boss,
    ready,
    transaction,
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
