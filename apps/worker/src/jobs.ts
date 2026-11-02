import type { Runtime } from '@opengather/adapters';
import {
  AVATAR_JOB,
  DIAGNOSTIC_EMAIL_JOB,
  SIGN_IN_CODE_JOB,
  WORKER,
  deliverDiagnosticEmail,
  deliverSignInCode,
  processAvatar,
} from '@opengather/domain';

export async function registerJobs(rt: Runtime): Promise<void> {
  await rt.ready();
  await rt.boss.work(DIAGNOSTIC_EMAIL_JOB, async (jobs) => {
    for (const job of jobs) await deliverDiagnosticEmail(rt.deps, WORKER, job.id);
  });
  await registerSignInCodeJob(rt);
  await registerAvatarJob(rt);
}

export async function registerSignInCodeJob(rt: Runtime): Promise<void> {
  await rt.boss.work<{ requestId: string }>(SIGN_IN_CODE_JOB, async (jobs) => {
    for (const job of jobs) await deliverSignInCode(rt.deps, WORKER, job.data.requestId);
  });
}

export async function registerAvatarJob(rt: Runtime): Promise<void> {
  await rt.boss.work<{ assetId: string }>(AVATAR_JOB, async (jobs) => {
    for (const job of jobs) await processAvatar(rt.deps, WORKER, job.data.assetId);
  });
}
