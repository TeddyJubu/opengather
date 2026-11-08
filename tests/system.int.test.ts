// AT-FND-001 / AT-FND-003: real PostgreSQL, real pg-boss, real SMTP into Mailpit. No mocked infrastructure on success paths.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDb } from '@cool-events/db';
import { createRuntime, createSmtpEmail, loadConfig, type Runtime } from '@cool-events/adapters';
import {
  ANONYMOUS,
  ForbiddenError,
  WORKER,
  WORKER_STALE_AFTER_MS,
  checkHealth,
  deliverDiagnosticEmail,
  getSystemStatus,
  recordWorkerHeartbeat,
  requestDiagnosticEmail,
  type SystemDeps,
} from '@cool-events/domain';
import { registerJobs } from '@cool-events/worker/jobs';
import { SMTP_URL, TEST_DATABASE_URL } from './env.ts';
import { waitForMessage } from './mailpit.ts';

const env = { COOL_EVENTS_MODE: 'test', DATABASE_URL: TEST_DATABASE_URL, SMTP_URL };
const at = (iso: string) => () => new Date(iso);

let web: Runtime;
let worker: Runtime;

beforeAll(async () => {
  web = createRuntime(loadConfig(env), 'web');
  worker = createRuntime(loadConfig(env), 'worker');
  await registerJobs(worker);
});

afterAll(async () => {
  await Promise.all([web?.close(), worker?.close()]);
});

describe('worker heartbeat (worker writes, web reads, same domain module)', () => {
  it('reports the worker running after a fresh heartbeat', async () => {
    const deps = { ...worker.deps, now: at('2026-10-31T12:00:00Z') };
    await recordWorkerHeartbeat(deps, WORKER, 'int-worker-fresh', new Date('2026-10-31T11:59:00Z'));

    const status = await getSystemStatus({ ...web.deps, now: at('2026-10-31T12:00:05Z') }, ANONYMOUS);

    expect(status).toMatchObject({ database: 'ok', email: 'ok', worker: { state: 'ok' } });
    expect(status.worker.lastSeenAt?.toISOString()).toBe('2026-10-31T12:00:00.000Z');
  });

  it('reports the worker down once the latest heartbeat is stale', async () => {
    const later = new Date(Date.parse('2026-10-31T12:00:00Z') + WORKER_STALE_AFTER_MS).toISOString();
    const status = await getSystemStatus({ ...web.deps, now: at(later) }, ANONYMOUS);
    expect(status.worker.state).toBe('down');
  });

  it('refuses heartbeats from a non-worker actor', async () => {
    await expect(recordWorkerHeartbeat(web.deps, ANONYMOUS, 'spoofed', new Date())).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('diagnostic email (web enqueues, worker delivers through SMTP)', () => {
  it('delivers a queued job to the local mail capture with a stable Message-ID', async () => {
    const { jobId } = await requestDiagnosticEmail(web.deps, ANONYMOUS);

    const message = await waitForMessage(`diagnostic-${jobId}@cool-events.invalid`);

    expect(message.Subject).toBe('Cool Events diagnostic email');
    expect(message.To.map((t) => t.Address)).toEqual(['diagnostics@cool-events.localhost']);
  });
});

describe('denied access in production mode', () => {
  const production = (): SystemDeps => ({
    ...web.deps,
    mode: 'production',
    jobs: { enqueue: vi.fn(async () => 'never') },
    email: { send: vi.fn(async () => {}), verify: async () => true },
  });

  it('hides diagnostics from anonymous visitors', async () => {
    await expect(getSystemStatus(production(), ANONYMOUS)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('enqueues nothing when the command is forbidden', async () => {
    const deps = production();
    await expect(requestDiagnosticEmail(deps, ANONYMOUS)).rejects.toBeInstanceOf(ForbiddenError);
    expect(deps.jobs.enqueue).not.toHaveBeenCalled();
  });

  it('re-checks policy when the worker executes, so a stale job sends nothing', async () => {
    const deps = production();
    await expect(deliverDiagnosticEmail(deps, WORKER, 'stale-job')).rejects.toBeInstanceOf(ForbiddenError);
    expect(deps.email.send).not.toHaveBeenCalled();
  });
});

describe('failure paths report state instead of crashing', () => {
  it('reports email capture down when SMTP refuses connections', async () => {
    const deps = { ...web.deps, email: createSmtpEmail('smtp://127.0.0.1:1', 'test@cool-events.localhost', false) };
    const status = await getSystemStatus(deps, ANONYMOUS);
    expect(status).toMatchObject({ database: 'ok', email: 'down' });
  });

  it('reports database down and worker unknown when PostgreSQL is unreachable', async () => {
    const { db, pool } = createDb('postgres://nobody:nothing@127.0.0.1:1/none', 1);
    try {
      const deps = { ...web.deps, db };
      expect(await checkHealth(deps)).toBe('degraded');
      expect(await getSystemStatus(deps, ANONYMOUS)).toMatchObject({ database: 'down', worker: { state: 'unknown' } });
    } finally {
      await pool.end();
    }
  });
});
