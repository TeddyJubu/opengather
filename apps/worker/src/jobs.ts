import type { Runtime } from '@opengather/adapters';
import { DIAGNOSTIC_EMAIL_JOB, WORKER, deliverDiagnosticEmail } from '@opengather/domain';

export async function registerJobs(rt: Runtime): Promise<void> {
  await rt.ready();
  await rt.boss.work(DIAGNOSTIC_EMAIL_JOB, async (jobs) => {
    for (const job of jobs) await deliverDiagnosticEmail(rt.deps, WORKER, job.id);
  });
}
