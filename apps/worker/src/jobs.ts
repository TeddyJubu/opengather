import type { Job, JobResult, Runtime } from '@opengather/adapters';
import {
  ACCOUNT_DELETE_JOB,
  AVATAR_JOB,
  DIAGNOSTIC_EMAIL_JOB,
  EVENT_EMAIL_JOB,
  EXPORT_JOB,
  SIGN_IN_CODE_JOB,
  WORKER,
  deliverDiagnosticEmail,
  deliverEventEmail,
  deliverSignInCode,
  processAvatar,
  processDeletion,
  processExport,
  type EventEmailKind,
} from '@opengather/domain';

// pg-boss's default worker takes one job per 2 s poll, so a person's sign-in code waited behind every code asked for
// just before it (20 sign-ins: about 40 s). Fetch in batches and keep fetching while batches come back full; settle
// each job on its own, so one failure is retried alone and never re-sends the rest of its batch.
const BURST = { batchSize: 10, burstWhenBatchFull: true, perJobResults: true } as const;

/** Runs each job in turn and reports each outcome. A failure stores only the error class and code (no message). */
async function settleEach<T>(jobs: Job<T>[], run: (job: Job<T>) => Promise<unknown>): Promise<JobResult[]> {
  const results: JobResult[] = [];
  for (const job of jobs) {
    try {
      await run(job);
      results.push({ id: job.id, status: 'completed' });
    } catch (err) {
      // A query error arrives wrapped by Drizzle, with the PostgreSQL code on its cause.
      const e = err as { name?: unknown; code?: unknown; cause?: { code?: unknown } };
      const output = { error: err instanceof Error ? err.name : 'unknown', code: e.code ?? e.cause?.code ?? null };
      results.push({ id: job.id, status: 'failed', output });
    }
  }
  return results;
}

export async function registerJobs(rt: Runtime): Promise<void> {
  await rt.ready();
  await rt.boss.work(DIAGNOSTIC_EMAIL_JOB, async (jobs) => {
    for (const job of jobs) await deliverDiagnosticEmail(rt.deps, WORKER, job.id);
  });
  await registerSignInCodeJob(rt);
  await registerAvatarJob(rt);
  await registerAccountDataJobs(rt);
  await registerEventEmailJob(rt);
}

export async function registerEventEmailJob(rt: Runtime): Promise<void> {
  await rt.boss.work<{ invitationId: string; kind: EventEmailKind }>(EVENT_EMAIL_JOB, BURST, (jobs) =>
    settleEach(jobs, (job) => deliverEventEmail(rt.deps, WORKER, job.data.invitationId, job.data.kind)),
  );
}

export async function registerSignInCodeJob(rt: Runtime): Promise<void> {
  await rt.boss.work<{ requestId: string }>(SIGN_IN_CODE_JOB, BURST, (jobs) =>
    settleEach(jobs, (job) => deliverSignInCode(rt.deps, WORKER, job.data.requestId)),
  );
}

export async function registerAvatarJob(rt: Runtime): Promise<void> {
  await rt.boss.work<{ assetId: string }>(AVATAR_JOB, BURST, (jobs) =>
    settleEach(jobs, (job) => processAvatar(rt.deps, WORKER, job.data.assetId)),
  );
}

export async function registerAccountDataJobs(rt: Runtime): Promise<void> {
  await rt.boss.work<{ exportId: string }>(EXPORT_JOB, BURST, (jobs) =>
    settleEach(jobs, (job) => processExport(rt.deps, WORKER, job.data.exportId)),
  );
  await rt.boss.work<{ deletionId: string }>(ACCOUNT_DELETE_JOB, BURST, (jobs) =>
    settleEach(jobs, (job) => processDeletion(rt.deps, WORKER, job.data.deletionId)),
  );
}
